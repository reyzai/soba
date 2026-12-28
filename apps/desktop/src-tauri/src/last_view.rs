//! What the person saw last on each server: the board, the page and its state.

use std::collections::HashMap;

use tauri::{AppHandle, Runtime, Url};
use tauri_plugin_store::StoreExt;

use crate::server::Server;
use crate::window;

const FILE: &str = "boards.json";
const LAST_SERVER: &str = "lastServer";
const VIEWS: &str = "views";

/// The server that was open last.
pub fn read_server<R: Runtime>(app: &AppHandle<R>) -> Option<Url> {
    let address = app.store(FILE).ok()?.get(LAST_SERVER)?;

    serde_json::from_value(address).ok()
}

pub fn read<R: Runtime>(app: &AppHandle<R>, server: &Url) -> Option<Url> {
    read_all(app).remove(server.as_str())
}

/// The board that the window of a server goes back to.
pub fn find_board<R: Runtime>(app: &AppHandle<R>, server: &Server) -> Url {
    read(app, &server.address)
        .filter(|url| server.is_board(url))
        .unwrap_or_else(|| server.address.clone())
}

pub fn save<R: Runtime>(app: &AppHandle<R>, server: &Url, view: Url) {
    let mut views = read_all(app);

    views.insert(server.to_string(), view);

    if let Err(error) = write(app, Some(server), &views) {
        log::warn!("The app did not save the last view: {error}");
    }
}

/// Saves the view of each open board. The last server stays the same.
pub fn save_open<R: Runtime>(app: &AppHandle<R>) {
    let mut views = read_all(app);

    for (server, board) in window::find_boards(app) {
        if let Some(url) = board.url().ok().filter(|url| server.is_board(url)) {
            views.insert(server.address.to_string(), url);
        }
    }

    if let Err(error) = write(app, None, &views) {
        log::warn!("The app did not save the open views: {error}");
    }
}

/// Forgets a server that the person removed.
pub fn delete<R: Runtime>(app: &AppHandle<R>, server: &Url) {
    let mut views = read_all(app);

    views.remove(server.as_str());

    let deleted = app.store(FILE).and_then(|store| {
        if read_server(app).as_ref() == Some(server) {
            store.delete(LAST_SERVER);
        }

        write(app, None, &views)
    });

    if let Err(error) = deleted {
        log::warn!("The app did not delete the last view: {error}");
    }
}

/// Saves the server whose window the person uses now.
pub fn save_server<R: Runtime>(app: &AppHandle<R>, server: &Url) {
    if let Err(error) = write(app, Some(server), &read_all(app)) {
        log::warn!("The app did not save the last server: {error}");
    }
}

/// The next start of the app then shows the list of the servers.
pub fn forget_server<R: Runtime>(app: &AppHandle<R>) {
    let forgotten = app.store(FILE).and_then(|store| {
        store.delete(LAST_SERVER);

        store.save()
    });

    if let Err(error) = forgotten {
        log::warn!("The app did not forget the last server: {error}");
    }
}

fn write<R: Runtime>(
    app: &AppHandle<R>,
    server: Option<&Url>,
    views: &HashMap<String, Url>,
) -> tauri_plugin_store::Result<()> {
    let store = app.store(FILE)?;

    if let Some(server) = server {
        store.set(LAST_SERVER, server.as_str());
    }

    store.set(VIEWS, serde_json::to_value(views)?);

    store.save()
}

fn read_all<R: Runtime>(app: &AppHandle<R>) -> HashMap<String, Url> {
    app.store(FILE)
        .ok()
        .and_then(|store| store.get(VIEWS))
        .and_then(|views| serde_json::from_value(views).ok())
        .unwrap_or_default()
}
