//! The commands of the pages. A board can call `draw_symbol`, `renew_session`, `set_appearance` and `sign_out`,
//! and the start page the others.

use serde::Serialize;
use tauri::{AppHandle, Manager, Runtime, Url, WebviewWindow};

use crate::app_menu;
use crate::appearance::Appearance;
use crate::open_error::OpenError;
use crate::opening::{self, BoardChoice};
use crate::server::{Server, Servers};
use crate::server_check::ServerState;
use crate::sign_in::{self, RunningSignIn};
use crate::start_page::{CurrentStart, ROW_HEIGHT, Start};
use crate::{renewal_question, session, symbols, window};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct StartState {
    app_name: String,
    row_height: u32,
    servers: Vec<Server>,
    /// The server that the page opens at once, or the one that `error` is about.
    #[cfg_attr(test, ts(type = "string | null"))]
    address: Option<Url>,
    error: Option<OpenError>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum ServerStatus {
    AccountRefused,
    Failing,
    Ready,
    SignedOut,
    Unreachable,
}

#[tauri::command]
pub async fn get_start<R: Runtime>(app: AppHandle<R>) -> StartState {
    let (address, error) = match app.state::<CurrentStart>().read().await {
        Start::Servers => (None, None),
        Start::Server(address) => (Some(address), None),
        Start::Error(address, error) => (Some(address), Some(error)),
    };

    StartState {
        app_name: app.package_info().name.clone(),
        row_height: ROW_HEIGHT,
        servers: app.state::<Servers>().list().to_vec(),
        address,
        error,
    }
}

#[tauri::command]
pub async fn check_server<R: Runtime>(app: AppHandle<R>, address: Url) -> ServerStatus {
    let servers = app.state::<Servers>();

    let Some(server) = servers.find(&address) else {
        return ServerStatus::Unreachable;
    };

    let (state, _) = opening::check_with_token(&app, server).await;

    match state {
        ServerState::AccountRefused => ServerStatus::AccountRefused,
        ServerState::Failing { .. } => ServerStatus::Failing,
        ServerState::Ready { .. } => ServerStatus::Ready,
        ServerState::SignedOut => ServerStatus::SignedOut,
        ServerState::Unreachable => ServerStatus::Unreachable,
    }
}

/// Loads a board behind this page, or answers why it cannot. The board takes the place of the page.
#[tauri::command]
pub async fn open_board<R: Runtime>(
    app: AppHandle<R>,
    address: Url,
    board: BoardChoice,
) -> Option<OpenError> {
    let servers = app.state::<Servers>();

    let Some(server) = servers.find(&address) else {
        return Some(OpenError::Unreachable);
    };

    opening::open(&app, server, board).await.err()
}

#[tauri::command]
pub async fn sign_in<R: Runtime>(window: WebviewWindow<R>, address: Url) -> Option<OpenError> {
    let servers = window.state::<Servers>();

    let Some(server) = servers.find(&address) else {
        return Some(OpenError::Unreachable);
    };

    sign_in::sign_in(&window, server).await.err()
}

#[tauri::command]
pub async fn cancel_sign_in<R: Runtime>(window: WebviewWindow<R>) {
    window.state::<RunningSignIn>().cancel(window.label()).await;
}

/// Signs the person in again on the server of this board, after a press in the window of the app itself. The
/// board stays as it is.
#[tauri::command]
pub async fn renew_session<R: Runtime>(window: WebviewWindow<R>) -> Option<OpenError> {
    let Some(server) = find_server(&window) else {
        return Some(OpenError::Unreachable);
    };

    let question = renewal_question::ask(&window, &server);

    session::renew(&window, &server, question).await.err()
}

/// Ends the session on the server of this board, or answers with `false` when it goes on.
#[tauri::command]
pub async fn sign_out<R: Runtime>(window: WebviewWindow<R>) -> bool {
    let Some(server) = find_server(&window) else {
        return false;
    };

    let ended = session::end(window.app_handle(), &server).await;

    if let Err(error) = &ended {
        log::error!("The session did not end: {error}");
    }

    ended.is_ok()
}

fn find_server<R: Runtime>(board: &WebviewWindow<R>) -> Option<Server> {
    window::find_labelled_board(board.app_handle(), board.label()).map(|(server, _)| server)
}

/// Answers with a CSS image, or with nothing when macOS has no such symbol.
#[tauri::command]
pub async fn draw_symbol(name: String) -> Option<String> {
    symbols::draw_named(&name)
}

#[tauri::command]
pub async fn set_appearance<R: Runtime>(app: AppHandle<R>, appearance: Appearance) {
    if let Err(error) = app_menu::change_appearance(&app, appearance) {
        log::error!("The appearance did not change: {error}");
    }
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::path::Path;

    use ts_rs::TS;

    use super::{ServerStatus, StartState};
    use crate::open_error::OpenError;
    use crate::opening::BoardChoice;
    use crate::server::Server;

    /// `UPDATE_SHELL_TYPES=1` writes the file again.
    #[test]
    fn keeps_the_types_of_the_start_page_in_step() {
        let path = Path::new(env!("CARGO_MANIFEST_DIR")).join("../src/shell.gen.ts");
        let config = ts_rs::Config::default();

        let declarations = [
            Server::decl(&config),
            OpenError::decl(&config),
            ServerStatus::decl(&config),
            BoardChoice::decl(&config),
            StartState::decl(&config),
        ]
        .map(|declaration| format!("export {declaration}"))
        .join("\n\n");

        let types = format!(
            "// This file was generated by [ts-rs](https://github.com/Aleph-Alpha/ts-rs). Do not edit this file manually.\n\n{declarations}\n"
        );

        if std::env::var_os("UPDATE_SHELL_TYPES").is_some() {
            fs::write(&path, &types).expect("writes the types");
        }

        assert_eq!(
            fs::read_to_string(&path).expect("reads the types"),
            types,
            "run `UPDATE_SHELL_TYPES=1 cargo test -p soba-desktop` to write the types again"
        );
    }
}
