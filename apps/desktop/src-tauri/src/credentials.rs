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
use crate::access_token::AccessToken;
use crate::keychain_item::KeychainItem;
use crate::open_error::OpenError;
use crate::server::Server;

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

pub async fn read<R: Runtime>(app: &AppHandle<R>, server: &Server) -> Option<SessionToken> {
    let sign_outs = count_sign_outs(app, server).await;
    let token = KeychainItem::new(app, server).read().await?;

    Some(SessionToken { token, sign_outs })
}

/// Saves the token of a sign-in in the Keychain.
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

    let written = KeychainItem::new(app, server).write(token).await;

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
