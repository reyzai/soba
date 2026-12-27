//! The session of a person on the server of the open board.

use tauri::{AppHandle, Manager, Runtime};

use crate::open_error::OpenError;
use crate::server::Server;
use crate::server_check::ServerState;
use crate::sign_in::RunningSignIn;
use crate::start_page::{self, Start};
use crate::{credentials, opening, sign_in, window};

/// Starts another session for the open board, and leaves the board as it is.
pub async fn renew<R: Runtime>(app: &AppHandle<R>, server: &Server) -> Result<(), OpenError> {
    sign_in::sign_in(app, server).await?;

    let (state, saved) = opening::check_with_token(app, server).await;

    match state {
        ServerState::AccountRefused => return Err(OpenError::AccountRefused),
        ServerState::Failing { status } => return Err(OpenError::Failing { status }),
        ServerState::Ready { .. } => {}
        ServerState::SignedOut => return Err(OpenError::SignInFailed),
        ServerState::Unreachable => return Err(OpenError::Unreachable),
    }

    match saved {
        Some(saved) => credentials::set_cookies(app, server, &saved).await,
        None => Ok(()),
    }
}

/// Forgets the person on this Mac, closes the board and shows the servers. The browser keeps its own
/// session, and a token that somebody copied works until it ends.
///
/// # Errors
///
/// Fails while a part of the session is still there. The board stays then, and the person can try again.
pub async fn end<R: Runtime>(app: &AppHandle<R>, server: &Server) -> tauri::Result<()> {
    app.state::<RunningSignIn>().cancel().await;
    credentials::delete(app, server).await?;

    start_page::show(app, Start::Servers).await?;
    window::close_board(app, &server.address);

    Ok(())
}

#[cfg(test)]
mod tests {
    use std::future::ready;
    use std::time::Duration;

    use serde_json::json;
    use tauri::Manager;
    use tempfile::TempDir;
    use tokio::time::timeout;

    use super::end;
    use crate::access_token::AccessToken;
    use crate::access_token::tests::{AUDIENCE, protect, write_token};
    use crate::cloudflared::tests::{WAIT_FOR_BROWSER, install, wait_for_file};
    use crate::credentials::{self, SessionToken};
    use crate::keychain_item::tests::TestItem;
    use crate::open_error::OpenError;
    use crate::server::Server;
    use crate::sign_in::{RunningSignIn, save_token};
    use crate::start_page::Start;
    use crate::test_app::TestApp;

    async fn start_signed_in(server: &Server) -> (TestApp, TestItem) {
        let app = TestApp::start(&[server]);
        let item = TestItem::new(&app, server);

        item.0
            .write(&write_token(&json!(AUDIENCE)))
            .await
            .expect("saves the token");

        (app, item)
    }

    #[tokio::test]
    async fn ends_on_this_mac_and_leaves_the_board() {
        let server = protect("https://design.example.com");
        let (app, item) = start_signed_in(&server).await;
        app.open_board(&server, server.address.clone());

        end(app.handle(), &server).await.expect("signs out");

        assert!(item.0.read().await.is_none());
        assert_eq!(app.read_start().await, Start::Servers);
        assert_eq!(app.find_url(&server), None);
    }

    #[tokio::test]
    async fn goes_on_at_another_server() {
        let [server, other] = ["design.example.com", "design.other.com"]
            .map(|host| protect(&format!("https://{host}")));

        let app = TestApp::start(&[&server, &other]);
        let _item = TestItem::new(&app, &server);
        let other_item = TestItem::new(&app, &other);

        other_item
            .0
            .write(&write_token(&json!(AUDIENCE)))
            .await
            .expect("saves the token");

        app.show_board(&other, other.address.clone());
        app.show_board(&server, server.address.clone());
        end(app.handle(), &server).await.expect("signs out");

        assert_eq!(app.find_url(&server), None);
        assert_eq!(app.find_url(&other), Some(other.address.clone()));
        assert!(other_item.0.read().await.is_some());
    }

    #[tokio::test]
    async fn stays_ended_when_a_sign_in_brings_its_token_late() {
        let server = protect("https://design.example.com");
        let app = TestApp::start(&[&server]);
        let item = TestItem::new(&app, &server);
        let token = AccessToken::parse(&write_token(&json!(AUDIENCE))).expect("parses");
        let sign_outs = credentials::count_sign_outs(app.handle(), &server).await;
        let session = SessionToken { token, sign_outs };

        app.open_board(&server, server.address.clone());
        end(app.handle(), &server).await.expect("signs out");

        assert_eq!(
            credentials::save(app.handle(), &server, &session).await,
            Err(OpenError::SignedOut)
        );
        assert!(item.0.read().await.is_none());
    }

    #[tokio::test]
    async fn stays_ended_when_a_renewal_has_read_the_token_before() {
        let server = protect("https://design.example.com");
        let (app, item) = start_signed_in(&server).await;
        app.open_board(&server, server.address.clone());

        let saved = credentials::read(app.handle(), &server)
            .await
            .expect("reads the token");

        end(app.handle(), &server).await.expect("signs out");

        assert_eq!(
            credentials::set_cookies(app.handle(), &server, &saved).await,
            Err(OpenError::SignedOut)
        );
        assert!(item.0.read().await.is_none());
    }

    #[tokio::test]
    async fn ends_a_sign_in_that_waits_for_the_browser() {
        let folder = TempDir::new().expect("makes a folder");
        let started = folder.path().join("home/started");
        let server = protect("https://design.example.com");
        let app = TestApp::start(&[&server]);
        let item = TestItem::new(&app, &server);

        let cloudflared = install(&folder, WAIT_FOR_BROWSER);
        let running = app.handle().state::<RunningSignIn>();

        app.open_board(&server, server.address.clone());

        let sign_out = async {
            wait_for_file(&started).await;
            end(app.handle(), &server).await.expect("signs out");
        };

        let both = async {
            tokio::join!(
                save_token(
                    app.handle(),
                    &server,
                    running.run(ready(Ok(())), &cloudflared)
                ),
                sign_out
            )
        };
        let (signed_in, ()) = timeout(Duration::from_secs(5), both).await.expect("ends");

        assert_eq!(signed_in, Err(OpenError::SignedOut));
        assert!(item.0.read().await.is_none());
    }

    #[tokio::test]
    async fn tells_of_a_part_that_it_could_not_delete_and_can_be_tried_again() {
        let server = protect("https://design.example.com");
        let (app, item) = start_signed_in(&server).await;

        // No window is open, so nothing can reach the cookies.
        assert!(end(app.handle(), &server).await.is_err());

        app.open_board(&server, server.address.clone());
        assert!(end(app.handle(), &server).await.is_ok());
        assert!(item.0.read().await.is_none());
    }
}
