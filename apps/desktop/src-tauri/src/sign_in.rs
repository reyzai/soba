use tauri::{AppHandle, Manager, Runtime, WebviewWindow};
use tokio::sync::{Mutex, oneshot};

use crate::access_metadata::{self, MetadataError};
use crate::access_token::AccessToken;
use crate::cloudflared::Cloudflared;
use crate::credentials::{self, SessionToken};
use crate::default_browser;
use crate::open_error::OpenError;
use crate::server::{Access, Server};
use crate::server_list::Servers;

/// The one sign-in of the app that waits for the browser. It belongs to the window that asked for it, so no other
/// window can end it but with a sign-in of its own.
#[derive(Default)]
pub struct RunningSignIn(Mutex<Option<CancelHandle>>);

struct CancelHandle {
    window: String,
    cancel: oneshot::Sender<()>,
    ended: oneshot::Receiver<()>,
}

/// The side of a sign-in that runs it. The sign-in ends with it.
pub struct SignInRun {
    cancelled: oneshot::Receiver<()>,
    _end: oneshot::Sender<()>,
}

impl CancelHandle {
    /// Cancels the sign-in, and waits until its program is gone.
    async fn cancel(self) {
        drop(self.cancel);
        let _ = self.ended.await;
    }
}

impl RunningSignIn {
    /// Starts a sign-in in place of an earlier one. It holds the lock until that one is gone. A second press
    /// that waits for the same end then comes after this one, and cancels it.
    pub async fn start(&self, window: &str) -> SignInRun {
        let mut running = self.0.lock().await;

        if let Some(earlier) = running.take() {
            earlier.cancel().await;
        }

        let (cancel, cancelled) = oneshot::channel();
        let (end, ended) = oneshot::channel();

        *running = Some(CancelHandle {
            window: window.to_owned(),
            cancel,
            ended,
        });

        drop(running);

        SignInRun {
            cancelled,
            _end: end,
        }
    }

    /// Cancels the sign-in of a window, and waits until its program is gone.
    pub async fn cancel(&self, window: &str) {
        let mut running = self.0.lock().await;

        if let Some(own) = running.take_if(|running| running.window == window) {
            own.cancel().await;
        }
    }

    /// Cancels the sign-in of any window, and waits until its program is gone.
    pub async fn cancel_any(&self) {
        let running = self.0.lock().await.take();

        if let Some(running) = running {
            running.cancel().await;
        }
    }
}

impl SignInRun {
    /// Gets the token. The tool starts only after the check of the server.
    pub async fn finish(
        mut self,
        check: impl Future<Output = Result<(), OpenError>>,
        cloudflared: &Cloudflared,
    ) -> Result<AccessToken, OpenError> {
        tokio::select! {
            biased;

            _ = &mut self.cancelled => return Err(OpenError::SignedOut),
            checked = check => checked?,
        }

        cloudflared
            .sign_in(default_browser::open, self.cancelled)
            .await
    }
}

/// Signs the person in through the default browser and saves the token, or says why the person is
/// still signed out. The sign-in ends with the window that asked for it. It gives the server back as it is now.
pub async fn sign_in<R: Runtime>(
    window: &WebviewWindow<R>,
    server: &Server,
) -> Result<Server, OpenError> {
    let app = window.app_handle();

    let Some(access) = server.access() else {
        return Err(OpenError::SignInFailed);
    };

    let cloudflared = Cloudflared::find(app, server).map_err(|error| {
        log::error!("The sign-in did not start: {error}");

        OpenError::SignInFailed
    })?;

    let running = app.state::<RunningSignIn>();

    let token = async {
        let run = running.start(window.label()).await;
        let check = async {
            let answer = access_metadata::read(server.address.clone()).await;
            let current = confirm_access(answer, access)?;

            if current == *access {
                return Ok(());
            }

            app.state::<Servers>()
                .change(app, |servers| {
                    servers.edit(server.id, |server| server.change_access(current));
                })
                .map_err(|error| {
                    log::error!("The app did not save the new application: {error}");

                    OpenError::SignInFailed
                })
        };

        run.finish(check, &cloudflared).await
    };

    save_token(app, server, token).await
}

/// Gives the application of the host when it still belongs to the team that the app knows. A team can make its
/// application again, which gives it another audience. A host can also go to another owner, and a sign-in there
/// would name the person to a stranger.
fn confirm_access(
    answer: Result<Access, MetadataError>,
    known: &Access,
) -> Result<Access, OpenError> {
    match answer {
        Ok(access) if access.team_host == known.team_host => Ok(access),
        Ok(Access { team_host, .. }) => {
            log::error!("The server now has the team {team_host}");

            Err(OpenError::TeamChanged { team_host })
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
) -> Result<Server, OpenError> {
    let sign_outs = credentials::count_sign_outs(app, server).await;
    let token = sign_in.await?;

    // The sign-in can have saved another audience, and the person can have removed the server.
    let server = app
        .state::<Servers>()
        .find(&server.address)
        .ok_or(OpenError::SignedOut)?;

    credentials::save(app, &server, &SessionToken { token, sign_outs }).await?;

    Ok(server)
}

#[cfg(test)]
mod tests {
    use std::future::{pending, ready};

    use serde_json::json;
    use tauri::Manager;
    use tempfile::TempDir;

    use super::{RunningSignIn, confirm_access, save_token, sign_in};
    use crate::access_metadata::MetadataError;
    use crate::access_token::AccessToken;
    use crate::access_token::tests::{AUDIENCE, protect, write_token};
    use crate::cloudflared::Cloudflared;
    use crate::cloudflared::tests::{WAIT_FOR_BROWSER, install, wait_for_file};
    use crate::keychain_item::tests::TestItem;
    use crate::open_error::OpenError;
    use crate::server::Access;
    use crate::start_page::{self, Start};
    use crate::test_app::{TestApp, end_soon};
    use crate::window::{self, START_LABEL};

    /// Runs a sign-in of the start page, for a server that passes the check.
    async fn run(
        running: &RunningSignIn,
        cloudflared: &Cloudflared,
    ) -> Result<AccessToken, OpenError> {
        let run = running.start(START_LABEL).await;

        run.finish(ready(Ok(())), cloudflared).await
    }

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
            save_token(app.handle(), &server, run(&running, &other))
                .await
                .err(),
            Some(OpenError::SignInFailed)
        );
        assert!(item.0.read().await.is_none());

        let own = install(&folder, &format!("echo {token}"));

        save_token(app.handle(), &server, run(&running, &own))
            .await
            .expect("saves the token");

        let saved = item.0.read().await.expect("reads the token");

        assert_eq!(saved.expose(&server), Some(token.as_str()));
    }

    #[tokio::test]
    async fn starts_no_tool_for_a_server_that_fails_the_check() {
        let folder = TempDir::new().expect("makes a folder");
        let started = folder.path().join("home/started");
        let running = RunningSignIn::default();
        let cloudflared = install(&folder, WAIT_FOR_BROWSER);

        let failed = running
            .start(START_LABEL)
            .await
            .finish(ready(Err(OpenError::Unreachable)), &cloudflared);

        assert_eq!(failed.await.err(), Some(OpenError::Unreachable));

        let waiting = running.start(START_LABEL).await;

        let cancelled = async {
            tokio::join!(
                waiting.finish(pending(), &cloudflared),
                running.cancel(START_LABEL)
            )
        };
        let (cancelled, ()) = end_soon(cancelled).await;

        assert_eq!(cancelled.err(), Some(OpenError::SignedOut));
        assert!(!started.exists());
    }

    #[tokio::test]
    async fn lets_a_window_cancel_only_its_own_sign_in() {
        let running = RunningSignIn::default();
        let mut run = running.start("first").await;

        // A cancel waits for the end of the run.
        end_soon(running.cancel("second")).await;

        let end = async {
            let end = (&mut run.cancelled).await;

            drop(run);

            end
        };

        let own = async { tokio::join!(running.cancel("first"), end) };
        let ((), end) = end_soon(own).await;

        assert!(end.is_err());
    }

    #[test]
    fn goes_on_only_with_the_team_that_it_knows() {
        let name = |team_host: &str, audience: &str| Access {
            team_host: team_host.to_owned(),
            audience: audience.to_owned(),
        };

        let known = name("acme.cloudflareaccess.com", "one");
        let confirm = |answer| confirm_access(answer, &known);

        for audience in ["one", "two"] {
            let access = name("acme.cloudflareaccess.com", audience);

            assert_eq!(confirm(Ok(access.clone())), Ok(access));
        }

        assert_eq!(
            confirm(Ok(name("other.cloudflareaccess.com", "one"))),
            Err(OpenError::TeamChanged {
                team_host: "other.cloudflareaccess.com".to_owned()
            })
        );

        for error in [MetadataError::Invalid, MetadataError::NotProtected] {
            assert_eq!(confirm(Err(error)), Err(OpenError::SignInFailed));
        }

        assert_eq!(
            confirm(Err(MetadataError::Unreachable)),
            Err(OpenError::Unreachable)
        );
    }

    #[tokio::test]
    async fn asks_access_before_a_sign_in() {
        let server = protect("https://localhost:1");
        let app = TestApp::start(&[&server]);
        let start = window::open_start(app.handle()).expect("opens the start page");

        assert_eq!(
            sign_in(&start, &server).await.err(),
            Some(OpenError::Unreachable)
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

            tokio::join!(run(&running, &second), run(&running, &newest))
        };

        let all = async { tokio::join!(run(&running, &first), press_twice) };
        let (first, (second, newest)) = end_soon(all).await;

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

        let both = async { tokio::join!(run(&running, &cloudflared), show_servers) };
        let (end, ()) = end_soon(both).await;

        assert_eq!(end.err(), Some(OpenError::SignedOut));
    }
}
