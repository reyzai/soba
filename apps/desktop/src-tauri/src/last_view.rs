//! What the person saw last on each server: the board, the page and its state.

use std::collections::HashMap;

use tauri::{AppHandle, Manager, Runtime, Url};
use tauri_plugin_store::StoreExt;

use crate::server::Servers;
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

pub fn save<R: Runtime>(app: &AppHandle<R>, server: &Url, view: Url) {
    if let Err(error) = write(app, server, view) {
        log::warn!("The app did not save the last view: {error}");
    }
}

/// Saves the view of the open board.
pub fn save_shown<R: Runtime>(app: &AppHandle<R>) {
    let Some(url) = window::find_board(app).and_then(|board| board.url().ok()) else {
        return;
    };

    if let Some(server) = app.state::<Servers>().find_by_board(&url) {
        save(app, &server.address, url);
    }
}

fn write<R: Runtime>(
    app: &AppHandle<R>,
    server: &Url,
    view: Url,
) -> tauri_plugin_store::Result<()> {
    let store = app.store(FILE)?;
    let mut views = read_all(app);

    views.insert(server.to_string(), view);
    store.set(LAST_SERVER, server.as_str());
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
