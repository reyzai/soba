use std::fs::{self, DirBuilder};
use std::io;
use std::os::unix::fs::DirBuilderExt;
use std::path::{Path, PathBuf};
use std::process::Stdio;

use tauri::{AppHandle, Manager, Runtime, Url};
use tokio::io::{AsyncBufReadExt, AsyncReadExt, BufReader};
use tokio::process::Command;
use tokio::sync::oneshot;

use crate::access_token::AccessToken;
use crate::open_error::OpenError;
use crate::server::Server;

/// The command line tool of Cloudflare, which stands beside the app's own program in its bundle.
///
/// It writes its tokens to files in its home folder, and one of them opens each application of the
/// team. So it gets a home folder of its own, and the app deletes the folder with the end of the
/// sign-in. The person's own `~/.cloudflared` stays untouched.
pub struct Cloudflared {
    program: PathBuf,
    address: Url,
    home: PathBuf,
}

/// The home folder of one sign-in. It goes away with its value, also when the sign-in is cancelled.
struct ToolHome<'path>(&'path Path);

impl<'path> ToolHome<'path> {
    fn create(path: &'path Path) -> io::Result<Self> {
        delete_folder(path)?;
        DirBuilder::new().recursive(true).mode(0o700).create(path)?;

        Ok(Self(path))
    }
}

impl Drop for ToolHome<'_> {
    fn drop(&mut self) {
        if let Err(error) = delete_folder(self.0) {
            log::error!("The files of cloudflared are still there: {error}");
        }
    }
}

impl Cloudflared {
    /// # Errors
    ///
    /// Fails when the app does not know its own folders.
    pub fn find<R: Runtime>(app: &AppHandle<R>, server: &Server) -> tauri::Result<Self> {
        Ok(Self {
            program: std::env::current_exe()?.with_file_name("cloudflared"),
            address: server.address.clone(),
            home: find_home(app)?,
        })
    }

    /// Signs in through the page that `open_page` opens, and waits until the sign-in ends.
    ///
    /// # Errors
    ///
    /// `SignedOut` after a cancel, and `SignInFailed` when the tool gives no token.
    pub async fn sign_in(
        &self,
        open_page: impl Fn(&Url),
        cancelled: oneshot::Receiver<()>,
    ) -> Result<AccessToken, OpenError> {
        tokio::select! {
            biased;

            _ = cancelled => Err(OpenError::SignedOut),
            token = self.log_in(open_page) => match token {
                Ok(token) => token.ok_or(OpenError::SignInFailed),
                Err(error) => {
                    log::warn!("cloudflared did not run: {error}");

                    Err(OpenError::SignInFailed)
                }
            },
        }
    }

    async fn log_in(&self, open_page: impl Fn(&Url)) -> io::Result<Option<AccessToken>> {
        let _home = ToolHome::create(&self.home)?;

        // With no `PATH`, the tool finds no `open` and only prints the address of its page. `open`
        // would give the changed `HOME` to a browser that it starts.
        let mut login = Command::new(&self.program)
            .args(["access", "login", "--no-verbose", "--auto-close"])
            .arg(self.address.as_str())
            .env("HOME", &self.home)
            .env("PATH", "")
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .kill_on_drop(true)
            .spawn()?;

        if let Some(messages) = login.stderr.take() {
            let mut lines = BufReader::new(messages).lines();

            while let Some(line) = lines.next_line().await? {
                let page = line.trim().parse::<Url>();

                if let Some(page) = page
                    .ok()
                    .filter(|page| page.origin() == self.address.origin())
                {
                    open_page(&page);
                }
            }
        }

        // One token fits in the buffer of the pipe, so the tool never waits for this read.
        let mut answer = String::new();

        if let Some(mut output) = login.stdout.take() {
            output.read_to_string(&mut answer).await?;
        }

        let has_ended_well = login.wait().await?.success();

        Ok(has_ended_well
            .then(|| AccessToken::parse(answer.trim()))
            .flatten())
    }
}

fn find_home<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<PathBuf> {
    Ok(app.path().app_data_dir()?.join("cloudflared"))
}

/// Deletes the files of a sign-in that the app did not end. Earlier versions of the app kept their
/// tokens there.
pub fn delete_files<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    delete_folder(&find_home(app)?)?;

    Ok(())
}

fn delete_folder(folder: &Path) -> io::Result<()> {
    match fs::remove_dir_all(folder) {
        Err(error) if error.kind() != io::ErrorKind::NotFound => Err(error),
        _ => Ok(()),
    }
}

#[cfg(test)]
pub mod tests {
    use std::cell::RefCell;
    use std::fs;
    use std::os::unix::fs::PermissionsExt;
    use std::path::Path;
    use std::process::Stdio;
    use std::time::Duration;

    use serde_json::json;
    use tauri::Url;
    use tempfile::TempDir;
    use tokio::sync::oneshot;
    use tokio::time::timeout;

    use super::Cloudflared;
    use crate::access_token::AccessToken;
    use crate::access_token::tests::{AUDIENCE, protect, write_token};
    use crate::open_error::OpenError;

    /// A tool that waits for a person who never comes. It writes the file `started` in its home first.
    pub const WAIT_FOR_BROWSER: &str = r#": > "$HOME/started"
        exec /usr/bin/tail -f /dev/null"#;

    pub async fn wait_for_file(path: &Path) {
        while fs::metadata(path).is_err() {
            tokio::task::yield_now().await;
        }
    }

    fn write_program(folder: &Path, body: &str) {
        let program = folder.join("cloudflared");

        fs::write(&program, format!("#!/bin/sh\n{body}\n")).expect("writes the program");
        fs::set_permissions(&program, fs::Permissions::from_mode(0o755))
            .expect("lets the program run");
    }

    pub fn install(folder: &TempDir, body: &str) -> Cloudflared {
        write_program(folder.path(), body);

        Cloudflared {
            program: folder.path().join("cloudflared"),
            address: "https://design.example.com".parse().expect("parses"),
            home: folder.path().join("home"),
        }
    }

    fn is_running(program: &str) -> bool {
        std::process::Command::new("/bin/kill")
            .args(["-0", program])
            .stderr(Stdio::null())
            .status()
            .expect("asks for the program")
            .success()
    }

    async fn sign_in(cloudflared: &Cloudflared) -> Result<AccessToken, OpenError> {
        let (_cancel, cancelled) = oneshot::channel();

        cloudflared.sign_in(|_| {}, cancelled).await
    }

    #[tokio::test]
    async fn gives_the_token_and_leaves_no_file_of_the_tool() {
        let folder = TempDir::new().expect("makes a folder");
        let text = write_token(&json!(AUDIENCE));

        let cloudflared = install(
            &folder,
            &format!(
                r#"[ "$*" = "access login --no-verbose --auto-close https://design.example.com/" ] || exit 1
                echo {text} > "$HOME/team-token"
                echo {text}"#
            ),
        );

        let token = sign_in(&cloudflared).await.expect("signs in");

        assert_eq!(
            token.expose(&protect("https://design.example.com")),
            Some(text.as_str())
        );
        assert!(!cloudflared.home.exists());
    }

    #[tokio::test]
    async fn starts_with_no_file_of_a_sign_in_that_the_app_did_not_end() {
        let folder = TempDir::new().expect("makes a folder");
        let text = write_token(&json!(AUDIENCE));

        let cloudflared = install(
            &folder,
            &format!(r#"[ ! -e "$HOME/team-token" ] && echo {text}"#),
        );

        fs::create_dir(&cloudflared.home).expect("makes the home folder");
        fs::write(cloudflared.home.join("team-token"), "").expect("leaves a token");

        assert!(sign_in(&cloudflared).await.is_ok());
    }

    #[tokio::test]
    async fn opens_only_a_page_of_the_server() {
        let folder = TempDir::new().expect("makes a folder");
        let opened = RefCell::new(Vec::new());
        let (_cancel, cancelled) = oneshot::channel();

        let text = write_token(&json!(AUDIENCE));

        let cloudflared = install(
            &folder,
            &format!(
                r#"echo "Please open the following URL and log in with your Cloudflare account:" >&2
                echo "https://design.example.com/cdn-cgi/access/cli?token=a" >&2
                echo "https://example.com/" >&2
                echo {text}"#
            ),
        );

        let end = cloudflared
            .sign_in(
                |page: &Url| opened.borrow_mut().push(page.to_string()),
                cancelled,
            )
            .await;

        assert!(end.is_ok());
        assert_eq!(
            opened.into_inner(),
            ["https://design.example.com/cdn-cgi/access/cli?token=a"]
        );
    }

    #[tokio::test]
    async fn runs_no_longer_than_the_sign_in() {
        let folder = TempDir::new().expect("makes a folder");
        let (cancel, cancelled) = oneshot::channel();

        let cloudflared = install(
            &folder,
            r#"echo "https://design.example.com/$$" >&2
            exec /usr/bin/tail -f /dev/null"#,
        );

        let cancel = RefCell::new(Some(cancel));
        let program = RefCell::new(String::new());

        let end = cloudflared
            .sign_in(
                |page: &Url| {
                    page.path()[1..].clone_into(&mut program.borrow_mut());
                    cancel.borrow_mut().take();
                },
                cancelled,
            )
            .await;

        assert_eq!(end.err(), Some(OpenError::SignedOut));
        assert!(!cloudflared.home.exists());

        timeout(Duration::from_secs(5), async {
            while is_running(&program.borrow()) {
                tokio::task::yield_now().await;
            }
        })
        .await
        .expect("ends the program");
    }

    #[tokio::test]
    async fn fails_when_the_tool_gives_no_token() {
        let folder = TempDir::new().expect("makes a folder");

        for body in ["exit 1", "echo 'Unable to find token'"] {
            assert_eq!(
                sign_in(&install(&folder, body)).await.err(),
                Some(OpenError::SignInFailed)
            );
        }
    }
}
