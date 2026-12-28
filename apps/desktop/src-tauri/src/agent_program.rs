//! The programs of the agents on this Mac. Each one gets fixed arguments, and no shell reads them.

use std::ffi::OsString;
use std::io;
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::time::Duration;

use rustix::process::{Pid, Signal, kill_process_group};
use semver::Version;
use tokio::process::{Child, Command};
use tokio::time::timeout;

/// An agent answers in about half a second. One that hangs must not hold the settings.
const READ_LIMIT: Duration = Duration::from_secs(10);
const CHANGE_LIMIT: Duration = Duration::from_secs(60);

/// An app starts with a short `PATH`, so these are the folders where the installers and the version managers put
/// a program for each person.
const HOME_FOLDERS: [&str; 9] = [
    ".local/bin",
    ".claude/local",
    ".bun/bin",
    ".volta/bin",
    ".npm-global/bin",
    ".asdf/shims",
    ".local/share/mise/shims",
    ".local/share/fnm/aliases/default/bin",
    "Library/pnpm",
];

const SHARED_FOLDERS: [&str; 2] = ["/opt/homebrew/bin", "/usr/local/bin"];
const SYSTEM_FOLDERS: [&str; 4] = ["/usr/bin", "/bin", "/usr/sbin", "/sbin"];

/// nvm has a folder for each version of Node, and no fixed name for the one in use.
const NVM_VERSIONS: &str = ".nvm/versions/node";

/// The folders where a program of this person can be.
pub fn list_folders(home: &Path) -> Vec<PathBuf> {
    let mut nvm: Vec<_> = home
        .join(NVM_VERSIONS)
        .read_dir()
        .into_iter()
        .flatten()
        .filter_map(Result::ok)
        .map(|folder| (read_version(&folder.file_name().to_string_lossy()), folder))
        .collect();

    nvm.sort_by(|(first, _), (second, _)| second.cmp(first));

    HOME_FOLDERS
        .iter()
        .map(|folder| home.join(folder))
        .chain(SHARED_FOLDERS.iter().map(PathBuf::from))
        .chain(nvm.into_iter().map(|(_, folder)| folder.path().join("bin")))
        .collect()
}

/// Reads a version as Node writes it, such as `v26.1.0`.
pub fn read_version(text: &str) -> Option<Version> {
    Version::parse(text.trim().trim_start_matches('v')).ok()
}

/// A program and all that it started. They end together when the value goes away.
pub struct ProcessGroup(Option<Pid>);

impl ProcessGroup {
    /// The child must lead a group of its own.
    pub fn new(child: &Child) -> Self {
        Self(
            child
                .id()
                .and_then(|id| i32::try_from(id).ok())
                .and_then(Pid::from_raw),
        )
    }

    pub fn send(&self, signal: Signal) {
        if let Some(group) = self.0 {
            // A group that ended already is gone.
            let _ = kill_process_group(group, signal);
        }
    }

    /// Leaves what goes on after the program itself ended.
    const fn release(&mut self) {
        self.0 = None;
    }
}

impl Drop for ProcessGroup {
    fn drop(&mut self) {
        self.send(Signal::KILL);
    }
}

pub struct Programs(Vec<PathBuf>);

impl Programs {
    pub const fn new(folders: Vec<PathBuf>) -> Self {
        Self(folders)
    }

    pub fn find(&self, name: &str) -> Option<PathBuf> {
        self.0
            .iter()
            .map(|folder| folder.join(name))
            .find(|program| {
                program
                    .metadata()
                    .is_ok_and(|file| file.is_file() && file.permissions().mode() & 0o111 != 0)
            })
    }

    /// Runs a program that only answers. An agent reads the settings of the project in its folder, and the root has
    /// none.
    pub async fn ask(&self, name: &str, arguments: &[&str]) -> io::Result<Vec<u8>> {
        ask(self.prepare(Path::new("/"), name)?.args(arguments)).await
    }

    /// Runs a program that changes something, and has more time for it.
    pub async fn change(&self, name: &str, arguments: &[&str]) -> io::Result<()> {
        let mut command = self.prepare(Path::new("/"), name)?;

        timeout(CHANGE_LIMIT, run(command.args(arguments)))
            .await?
            .map(drop)
    }

    /// Prepares a program of this Mac, in a group of its own. A program from npm is a script that starts the real one,
    /// and it looks for `node` on the path.
    ///
    /// # Errors
    ///
    /// Fails when the program is not on this Mac.
    pub fn prepare(&self, folder: &Path, name: &str) -> io::Result<Command> {
        let program = self.find(name).ok_or(io::ErrorKind::NotFound)?;
        let mut command = Command::new(program);

        command
            .env("PATH", self.write_path()?)
            .current_dir(folder)
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .process_group(0);

        Ok(command)
    }

    fn write_path(&self) -> io::Result<OsString> {
        std::env::join_paths(
            self.0
                .iter()
                .cloned()
                .chain(SYSTEM_FOLDERS.iter().map(PathBuf::from)),
        )
        .map_err(io::Error::other)
    }
}

/// Runs a prepared program that only answers.
pub async fn ask(command: &mut Command) -> io::Result<Vec<u8>> {
    timeout(READ_LIMIT, run(command)).await?
}

/// Runs a prepared program, and answers with its standard output. It stops with the future, and with it all that it
/// started.
///
/// # Errors
///
/// Fails when the program does not start or ends with an error.
async fn run(command: &mut Command) -> io::Result<Vec<u8>> {
    let child = command.kill_on_drop(true).spawn()?;
    let mut group = ProcessGroup::new(&child);
    let output = child.wait_with_output().await?;

    group.release();

    if output.status.success() {
        return Ok(output.stdout);
    }

    let message = String::from_utf8_lossy(&output.stderr);

    Err(io::Error::other(
        message.trim().lines().last().unwrap_or_default().to_owned(),
    ))
}

#[cfg(test)]
mod tests {
    use std::fs::{self, Permissions};
    use std::os::unix::fs::PermissionsExt;

    use rustix::process::{Pid, test_kill_process};
    use tempfile::TempDir;
    use tokio::task::yield_now;

    use super::{Programs, list_folders};
    use crate::cloudflared::tests::wait_for_file;
    use crate::test_app::end_soon;

    #[tokio::test]
    async fn ends_all_that_a_program_started() {
        let home = TempDir::new().expect("makes a home");
        let program = home.path().join("codex");
        let started = home.path().join("started");

        // The first process waits for the real one, as the script of a program from npm does.
        let body = format!(
            "#!/bin/sh\n/usr/bin/tail -f /dev/null &\necho $! > {0}.next\nmv {0}.next {0}\nwait\n",
            started.display()
        );

        fs::write(&program, body).expect("writes the program");
        fs::set_permissions(&program, Permissions::from_mode(0o755)).expect("lets it run");

        let programs = Programs::new(vec![home.path().to_owned()]);

        tokio::select! {
            _ = programs.change("codex", &[]) => panic!("the program ended"),
            () = end_soon(wait_for_file(&started)) => {}
        }

        let id = fs::read_to_string(started).expect("reads the process");
        let process = Pid::from_raw(id.trim().parse().expect("has a number")).expect("has an ID");

        end_soon(async {
            while test_kill_process(process).is_ok() {
                yield_now().await;
            }
        })
        .await;
    }

    #[test]
    fn looks_first_in_the_newest_node_of_nvm() {
        let home = TempDir::new().expect("makes a home");
        let versions = home.path().join(".nvm/versions/node");

        for version in ["v9.11.2", "v26.1.0", "v24.3.0"] {
            fs::create_dir_all(versions.join(version)).expect("makes the folder");
        }

        let folders = list_folders(home.path());

        assert!(folders.ends_with(
            &["v26.1.0", "v24.3.0", "v9.11.2"].map(|version| versions.join(version).join("bin"))
        ));
    }
}
