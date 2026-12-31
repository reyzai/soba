//! The credentials of a person on this Mac: the token in the Keychain, and the cookies of the web view.
//!
//! A sign-in, an open and a reload wait for the browser, the Keychain or the server, and the person can
//! sign out meanwhile. So each server has one lock that counts its sign-outs. A write takes the lock and
//! drops its token when the count is no longer the one from its start.

use std::collections::HashMap;
use std::sync::Arc;

use tauri::{AppHandle, Manager, Runtime, Url};
use tokio::sync::Mutex;

use crate::access_cookies;
use crate::access_metadata::{self, MetadataError, confirm_access};
use crate::access_token::AccessToken;
use crate::agent_runs;
use crate::keychain_item::KeychainItem;
use crate::open_error::OpenError;
use crate::server::{Access, Server};

/// The number of sign-outs of each server since the app started.
#[derive(Default)]
pub struct SignOuts(Mutex<HashMap<Url, Arc<Mutex<u64>>>>);

/// A token, with the number of sign-outs from before the app got it.
pub struct SessionToken {
    pub token: AccessToken,
    pub sign_outs: u64,
}

async fn find_lock<R: Runtime>(app: &AppHandle<R>, server: &Server) -> Arc<Mutex<u64>> {
    let locks = app.state::<SignOuts>();
    let mut locks = locks.0.lock().await;

    Arc::clone(locks.entry(server.address.clone()).or_default())
}

/// The number for the `SessionToken` of a sign-in. Read it before the sign-in starts.
pub async fn count_sign_outs<R: Runtime>(app: &AppHandle<R>, server: &Server) -> u64 {
    *find_lock(app, server).await.lock().await
}

/// Reads the token for a request to a server, or nothing for a server without Access.
///
/// # Errors
///
/// Fails when Access no longer protects the host for the team that the app knows, so no other owner of the host gets
/// a token. `SignedOut` when there is none.
pub async fn read<R: Runtime>(
    app: &AppHandle<R>,
    server: &Server,
) -> Result<Option<SessionToken>, OpenError> {
    let answer = access_metadata::read(server.address.clone());

    read_for_team(app, server, answer).await
}

async fn read_for_team<R: Runtime>(
    app: &AppHandle<R>,
    server: &Server,
    answer: impl Future<Output = Result<Access, MetadataError>>,
) -> Result<Option<SessionToken>, OpenError> {
    let Some(access) = server.access() else {
        return Ok(None);
    };

    confirm_access(answer.await, access)?;

    let sign_outs = count_sign_outs(app, server).await;

    let token = KeychainItem::new(app, server)
        .read()
        .await
        .ok_or(OpenError::SignedOut)?;

    Ok(Some(SessionToken { token, sign_outs }))
}

/// Saves the token of a sign-in in the Keychain. The runs of the agents stay only for the person of the token before it.
///
/// # Errors
///
/// `SignedOut` when the person signed out since the sign-in began.
pub async fn save<R: Runtime>(
    app: &AppHandle<R>,
    server: &Server,
    session: &SessionToken,
) -> Result<(), OpenError> {
    let token = session
        .token
        .expose(server)
        .ok_or(OpenError::SignInFailed)?;

    let lock = find_lock(app, server).await;
    let sign_outs = lock.lock().await;

    if *sign_outs != session.sign_outs {
        return Err(OpenError::SignedOut);
    }

    let item = KeychainItem::new(app, server);

    let is_same_person = item
        .read()
        .await
        .is_some_and(|earlier| earlier.has_same_person(&session.token));

    // It comes before the write, so no run of the earlier person finds the new token.
    if !is_same_person {
        agent_runs::forget_person(app, server.id);
    }

    let written = item.write(token).await;

    drop(sign_outs);

    written.map_err(|error| report_failed_save(&error))
}

/// Gives a token to the web view.
///
/// # Errors
///
/// `SignedOut` when the person signed out since the read.
pub async fn set_cookies<R: Runtime>(
    app: &AppHandle<R>,
    server: &Server,
    session: &SessionToken,
) -> Result<(), OpenError> {
    let lock = find_lock(app, server).await;
    let sign_outs = lock.lock().await;

    if *sign_outs != session.sign_outs {
        return Err(OpenError::SignedOut);
    }

    let set = access_cookies::set(app, server, &session.token);

    drop(sign_outs);

    set.map_err(|error| report_failed_save(&error))
}

/// Gives a token to the pages of a server for a picture, also while no window of the server is open.
///
/// # Errors
///
/// `SignedOut` when the person signed out since the read.
pub async fn lend_cookies<R: Runtime>(
    app: &AppHandle<R>,
    server: &Server,
    session: &SessionToken,
) -> Result<(), OpenError> {
    let lock = find_lock(app, server).await;
    let sign_outs = lock.lock().await;

    if *sign_outs != session.sign_outs {
        return Err(OpenError::SignedOut);
    }

    access_cookies::lend(app, server, &session.token).await;

    drop(sign_outs);

    Ok(())
}

/// Deletes the credentials. After a failure, a second call deletes what is still there.
pub async fn delete<R: Runtime>(app: &AppHandle<R>, server: &Server) -> tauri::Result<()> {
    delete_token(app, server).await?;

    access_cookies::delete(app, server)
}

/// Deletes the token in the Keychain. After that, only a new sign-in brings a part of the session back.
pub async fn delete_token<R: Runtime>(app: &AppHandle<R>, server: &Server) -> tauri::Result<()> {
    let lock = find_lock(app, server).await;
    let mut sign_outs = lock.lock().await;

    // It counts before the first delete, so no write that waits for the lock brings a part back.
    *sign_outs += 1;

    let deleted = KeychainItem::new(app, server).delete().await;

    drop(sign_outs);

    deleted
}

fn report_failed_save(error: &tauri::Error) -> OpenError {
    log::error!("The sign-in was not saved: {error}");

    OpenError::SignInFailed
}

#[cfg(test)]
mod tests {
    use std::future::ready;

    use super::read_for_team;
    use crate::access_metadata::MetadataError;
    use crate::access_token::tests::protect;
    use crate::keychain_item::tests::TestItem;
    use crate::open_error::OpenError;
    use crate::server::Access;
    use crate::stand_in::StandIn;
    use crate::test_app::TestApp;

    #[tokio::test]
    async fn gives_the_token_only_while_the_host_belongs_to_the_team_that_the_app_knows() {
        let server = protect("https://design.example.com");
        let app = TestApp::start(&[&server]);
        let item = TestItem::new(&app, &server);
        let known = server.access().expect("has an application");

        let stranger = Access {
            team_host: "other.cloudflareaccess.com".to_owned(),
            ..known.clone()
        };

        let read = async |answer| {
            read_for_team(app.handle(), &server, ready(answer))
                .await
                .map(|session| session.is_some())
        };

        assert_eq!(read(Ok(known.clone())).await, Err(OpenError::SignedOut));

        item.save_token().await;

        assert_eq!(read(Ok(known.clone())).await, Ok(true));

        for (answer, error) in [
            (
                Ok(stranger),
                OpenError::TeamChanged {
                    team_host: "other.cloudflareaccess.com".to_owned(),
                },
            ),
            (Err(MetadataError::NotProtected), OpenError::NotProtected),
            (Err(MetadataError::Invalid), OpenError::NotProtected),
            (Err(MetadataError::Unreachable), OpenError::Unreachable),
        ] {
            assert_eq!(read(answer).await, Err(error));
        }
    }

    #[tokio::test]
    async fn reads_no_token_for_a_server_without_access() {
        let server = StandIn::name_server(1);
        let app = TestApp::start(&[&server]);
        let answer = ready(Err(MetadataError::NotProtected));

        let session = read_for_team(app.handle(), &server, answer).await;

        assert_eq!(session.map(|session| session.is_some()), Ok(false));
    }
}
