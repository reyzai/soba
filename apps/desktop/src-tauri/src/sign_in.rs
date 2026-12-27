use tauri::{AppHandle, Manager, Runtime};
use tokio::sync::{Mutex, oneshot};

use crate::access_metadata::{self, MetadataError};
use crate::access_token::AccessToken;
use crate::cloudflared::Cloudflared;
use crate::credentials::{self, SessionToken};
use crate::default_browser;
use crate::open_error::OpenError;
use crate::server::{Access, Server};

/// The sign-in that waits for the browser.
#[derive(Default)]
pub struct RunningSignIn(Mutex<Option<CancelHandle>>);

struct CancelHandle {
    cancel: oneshot::Sender<()>,
    ended: oneshot::Receiver<()>,
}

impl CancelHandle {
    /// Cancels the sign-in, and waits until its program is gone.
    async fn cancel(self) {
        drop(self.cancel);
        let _ = self.ended.await;
    }
}

impl RunningSignIn {
    /// Cancels the sign-in, and waits until its program is gone.
    pub async fn cancel(&self) {
        self.replace(None).await;
    }

    /// Runs the sign-in in place of an earlier one. The tool starts only after the check of the server.
    pub async fn run(
        &self,
        check: impl Future<Output = Result<(), OpenError>>,
        cloudflared: &Cloudflared,
    ) -> Result<AccessToken, OpenError> {
        let (cancel, mut cancelled) = oneshot::channel();
        let (_end, ended) = oneshot::channel();

        self.replace(Some(CancelHandle { cancel, ended })).await;

        tokio::select! {
            biased;

            _ = &mut cancelled => return Err(OpenError::SignedOut),
            checked = check => checked?,
        }

        cloudflared.sign_in(default_browser::open, cancelled).await
    }

    /// Holds the lock until the earlier sign-in is gone. A second press that waits for the same end then
    /// comes after this one, and cancels it.
    async fn replace(&self, next: Option<CancelHandle>) {
        let mut running = self.0.lock().await;

        if let Some(earlier) = running.take() {
            earlier.cancel().await;
        }

        *running = next;
    }
}

/// Signs the person in through the default browser and saves the token, or says why the person is
/// still signed out.
pub async fn sign_in<R: Runtime>(app: &AppHandle<R>, server: &Server) -> Result<(), OpenError> {
    let Some(access) = server.access() else {
        return Err(OpenError::SignInFailed);
    };

    let cloudflared = Cloudflared::find(app, server).map_err(|error| {
        log::error!("The sign-in did not start: {error}");

        OpenError::SignInFailed
    })?;

    let running = app.state::<RunningSignIn>();
    let token = running.run(confirm_access(server, access), &cloudflared);

    save_token(app, server, token).await
}

/// Asks Access whether the host still has the team and the audience that the app knows. A host can go to
/// another owner, and a sign-in there would name the person to a stranger.
async fn confirm_access(server: &Server, known: &Access) -> Result<(), OpenError> {
    match access_metadata::read(server).await {
        Ok(access) if access == *known => Ok(()),
        Ok(Access {
            team_host,
            audience,
        }) => {
            log::error!("The server now has the team {team_host} and the audience {audience}");

            Err(OpenError::SignInFailed)
        }
        Err(MetadataError::Unreachable) => Err(OpenError::Unreachable),
        Err(error) => {
            log::error!("Access did not prove the application of the server: {error:?}");

            Err(OpenError::SignInFailed)
        }
    }
}

/// Runs a sign-in and saves its token. A sign-out that comes meanwhile wins.
pub async fn save_token<R: Runtime>(
    app: &AppHandle<R>,
    server: &Server,
    sign_in: impl Future<Output = Result<AccessToken, OpenError>>,
) -> Result<(), OpenError> {
    let sign_outs = credentials::count_sign_outs(app, server).await;
    let token = sign_in.await?;

    credentials::save(app, server, &SessionToken { token, sign_outs }).await
}

#[cfg(test)]
mod tests {
    use std::future::{pending, ready};
    use std::time::Duration;

    use serde_json::json;
    use tauri::Manager;
    use tempfile::TempDir;
    use tokio::time::timeout;

    use super::{RunningSignIn, save_token, sign_in};
    use crate::access_token::tests::{AUDIENCE, protect, write_token};
    use crate::cloudflared::tests::{WAIT_FOR_BROWSER, install, wait_for_file};
    use crate::keychain_item::tests::TestItem;
    use crate::open_error::OpenError;
    use crate::start_page::{self, Start};
    use crate::test_app::TestApp;

    #[tokio::test]
    async fn saves_a_token_for_its_own_server_only() {
        let folder = TempDir::new().expect("makes a folder");
        let server = protect("https://design.example.com");
        let app = TestApp::start(&[&server]);
        let item = TestItem::new(&app, &server);
        let token = write_token(&json!(AUDIENCE));
        let running = app.handle().state::<RunningSignIn>();

        let other = install(&folder, &format!("echo {}", write_token(&json!("another"))));

        assert_eq!(
            save_token(app.handle(), &server, running.run(ready(Ok(())), &other)).await,
            Err(OpenError::SignInFailed)
        );
        assert!(item.0.read().await.is_none());

        let own = install(&folder, &format!("echo {token}"));

        assert_eq!(
            save_token(app.handle(), &server, running.run(ready(Ok(())), &own)).await,
            Ok(())
        );

        let saved = item.0.read().await.expect("reads the token");

        assert_eq!(saved.expose(&server), Some(token.as_str()));
    }

    #[tokio::test]
    async fn starts_no_tool_for_a_server_that_fails_the_check() {
        let folder = TempDir::new().expect("makes a folder");
        let started = folder.path().join("home/started");
        let app = TestApp::start(&[]);
        let running = app.handle().state::<RunningSignIn>();
        let cloudflared = install(&folder, WAIT_FOR_BROWSER);

        let failed = running.run(ready(Err(OpenError::Unreachable)), &cloudflared);

        assert_eq!(failed.await.err(), Some(OpenError::Unreachable));

        let cancelled =
            async { tokio::join!(running.run(pending(), &cloudflared), running.cancel()) };
        let (cancelled, ()) = timeout(Duration::from_secs(5), cancelled)
            .await
            .expect("ends");

        assert_eq!(cancelled.err(), Some(OpenError::SignedOut));
        assert!(!started.exists());
    }

    #[tokio::test]
    async fn asks_access_before_a_sign_in() {
        let server = protect("https://localhost:1");
        let app = TestApp::start(&[&server]);

        assert_eq!(
            sign_in(app.handle(), &server).await,
            Err(OpenError::Unreachable)
        );
    }

    #[tokio::test]
    async fn runs_the_newest_of_three_fast_presses() {
        let folders = [(); 3].map(|()| TempDir::new().expect("makes a folder"));
        let started = folders[0].path().join("home/started");
        let app = TestApp::start(&[]);
        let running = app.handle().state::<RunningSignIn>();
        let first = install(&folders[0], WAIT_FOR_BROWSER);
        let second = install(&folders[1], WAIT_FOR_BROWSER);
        let newest = install(
            &folders[2],
            &format!("echo {}", write_token(&json!(AUDIENCE))),
        );

        let press_twice = async {
            wait_for_file(&started).await;

            tokio::join!(
                running.run(ready(Ok(())), &second),
                running.run(ready(Ok(())), &newest)
            )
        };

        let all = async { tokio::join!(running.run(ready(Ok(())), &first), press_twice) };
        let (first, (second, newest)) = timeout(Duration::from_secs(5), all).await.expect("ends");

        assert_eq!(first.err(), Some(OpenError::SignedOut));
        assert_eq!(second.err(), Some(OpenError::SignedOut));
        assert_eq!(newest.err(), None);
    }

    #[tokio::test]
    async fn ends_when_the_person_shows_the_servers() {
        let folder = TempDir::new().expect("makes a folder");
        let started = folder.path().join("home/started");
        let app = TestApp::start(&[]);
        let running = app.handle().state::<RunningSignIn>();

        let cloudflared = install(&folder, WAIT_FOR_BROWSER);

        let show_servers = async {
            wait_for_file(&started).await;

            start_page::show(app.handle(), Start::Servers)
                .await
                .expect("shows the servers");
        };

        let both = async { tokio::join!(running.run(ready(Ok(())), &cloudflared), show_servers) };
        let (end, ()) = timeout(Duration::from_secs(5), both).await.expect("ends");

        assert_eq!(end.err(), Some(OpenError::SignedOut));
    }
}
