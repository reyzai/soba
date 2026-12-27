//! The cookie in which Access reads the token, one for the boards of a server and one for their pages.

use tauri::webview::Cookie;
use tauri::webview::cookie::SameSite;
use tauri::{AppHandle, Runtime, Url};

use crate::access_token::AccessToken;
use crate::server::Server;
use crate::window;

/// Gives the token to the boards and to their pages, in the window of the server alone. A token for another server changes nothing.
pub fn set<R: Runtime>(
    app: &AppHandle<R>,
    server: &Server,
    token: &AccessToken,
) -> tauri::Result<()> {
    let Some(token) = token.expose(server) else {
        return Ok(());
    };

    let window = window::find_board(app, server).ok_or(tauri::Error::WindowNotFound)?;

    for cookie in build(server, token) {
        window.set_cookie(cookie)?;
    }

    Ok(())
}

pub fn delete<R: Runtime>(app: &AppHandle<R>, server: &Server) -> tauri::Result<()> {
    let window = window::find_board(app, server).ok_or(tauri::Error::WindowNotFound)?;

    for cookie in build(server, "") {
        window.delete_cookie(cookie)?;
    }

    Ok(())
}

/// The cookies have no end date, so `WebKit` keeps them in memory only.
fn build(server: &Server, token: &str) -> Vec<Cookie<'static>> {
    [Some(server.address.clone()), server.pages_address()]
        .iter()
        .flatten()
        .filter_map(Url::host_str)
        .map(|host| {
            Cookie::build(("CF_Authorization", token.to_owned()))
                .domain(host.to_owned())
                .path("/")
                .http_only(true)
                .secure(true)
                .same_site(SameSite::Lax)
                .build()
        })
        .collect()
}
