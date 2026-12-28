//! The programs of the agents on this Mac. Each one gets fixed arguments, and no shell reads them.

use std::ffi::OsString;
use std::io;
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::process::Stdio;

use tokio::process::Command;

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
    let nvm = home
        .join(NVM_VERSIONS)
        .read_dir()
        .into_iter()
        .flatten()
        .filter_map(Result::ok)
        .map(|version| version.path().join("bin"));

    HOME_FOLDERS
        .iter()
        .map(|folder| home.join(folder))
        .chain(SHARED_FOLDERS.iter().map(PathBuf::from))
        .chain(nvm)
        .collect()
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

    /// Runs a program, and answers with its standard output. It stops with the future.
    ///
    /// # Errors
    ///
    /// Fails when the program is not on this Mac, does not start or ends with an error.
    pub async fn run(&self, name: &str, arguments: &[&str]) -> io::Result<Vec<u8>> {
        let program = self.find(name).ok_or(io::ErrorKind::NotFound)?;

        let output = Command::new(program)
            .args(arguments)
            .env("PATH", self.write_path()?)
            // An agent reads the settings of the project in its folder, and this one has none.
            .current_dir("/")
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .kill_on_drop(true)
            .output()
            .await?;

        if output.status.success() {
            return Ok(output.stdout);
        }

        let message = String::from_utf8_lossy(&output.stderr);

        Err(io::Error::other(
            message.trim().lines().last().unwrap_or_default().to_owned(),
        ))
    }

    /// A program from npm is a script, and it looks for `node` on the path.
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
