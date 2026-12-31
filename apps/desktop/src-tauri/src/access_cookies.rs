//! The cookie in which Access reads the token, one for the boards of a server and one for their pages.

use std::cell::Cell;

use block2::RcBlock;
use objc2::rc::Retained;
use objc2::runtime::AnyObject;
use objc2_foundation::{
    NSDictionary, NSHTTPCookie, NSHTTPCookieDomain, NSHTTPCookieName, NSHTTPCookiePath,
    NSHTTPCookieSecure, NSHTTPCookieValue, NSString, ns_string,
};
use tauri::webview::Cookie;
use tauri::webview::cookie::SameSite;
use tauri::{AppHandle, Runtime, Url};
use tokio::sync::oneshot;

use crate::access_token::AccessToken;
use crate::page_picture::{find_data_store, run_on_main};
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

/// Gives the token to the pages of a server while no window of it is open.
pub async fn lend<R: Runtime>(app: &AppHandle<R>, server: &Server, token: &AccessToken) {
    if let Some(token) = token.expose(server) {
        for cookie in build(server, token) {
            change(app, server, Change::Set(cookie)).await;
        }
    }
}

/// Deletes the cookies of `lend`.
pub async fn take_back<R: Runtime>(app: &AppHandle<R>, server: &Server) {
    for cookie in build(server, "") {
        change(app, server, Change::Delete(cookie)).await;
    }
}

enum Change {
    Delete(Cookie<'static>),
    Set(Cookie<'static>),
}

#[expect(
    unsafe_code,
    reason = "Tauri changes the cookies only through an open window"
)]
async fn change<R: Runtime>(app: &AppHandle<R>, server: &Server, change: Change) {
    let (sender, receiver) = oneshot::channel();
    let server = server.clone();

    run_on_main(app, move |main| {
        let (Change::Delete(cookie) | Change::Set(cookie)) = &change;

        let Some(cookie) = write_native(cookie) else {
            return;
        };

        let sender = Cell::new(Some(sender));

        let done = RcBlock::new(move || {
            if let Some(sender) = sender.take() {
                // The request can be gone by now.
                let _ = sender.send(());
            }
        });

        // SAFETY: The marker proves that this is the main thread.
        unsafe {
            let cookies = find_data_store(main, &server).httpCookieStore();

            match change {
                Change::Delete(_) => cookies.deleteCookie_completionHandler(&cookie, Some(&done)),
                Change::Set(_) => cookies.setCookie_completionHandler(&cookie, Some(&done)),
            }
        }
    })
    .await;

    // Without a cookie, the sender is gone and this ends at once.
    let _ = receiver.await;
}

#[expect(
    unsafe_code,
    reason = "Foundation has no safe binding to the parts of a cookie"
)]
fn write_native(cookie: &Cookie<'_>) -> Option<Retained<NSHTTPCookie>> {
    let [name, value, path, domain] = [
        cookie.name(),
        cookie.value(),
        cookie.path()?,
        cookie.domain()?,
    ]
    .map(NSString::from_str);

    let parts: [&AnyObject; 7] = [
        &name,
        &value,
        &path,
        &domain,
        ns_string!("TRUE"),
        ns_string!("TRUE"),
        ns_string!("lax"),
    ];

    // SAFETY: Foundation sets the statics before any code of the app runs, and each value is a text, as it asks for.
    unsafe {
        let names = [
            NSHTTPCookieName,
            NSHTTPCookieValue,
            NSHTTPCookiePath,
            NSHTTPCookieDomain,
            NSHTTPCookieSecure,
            ns_string!("HttpOnly"),
            ns_string!("SameSite"),
        ];

        NSHTTPCookie::cookieWithProperties(&NSDictionary::from_slices(&names, &parts))
    }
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
