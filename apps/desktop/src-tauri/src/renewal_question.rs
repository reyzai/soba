use tauri::{Runtime, WebviewWindow};

use crate::page_question::PageQuestion;
use crate::server::Server;
use crate::sheet::Sheet;

/// Asks whether the browser may open for another sign-in on the server of this board.
pub async fn ask<R: Runtime>(board: &WebviewWindow<R>, server: &Server) -> bool {
    let Some(question) = PageQuestion::open(board).await else {
        return false;
    };

    let host = server.address.host_str().unwrap_or_default();

    question
        .ask(Sheet {
            title: format!("Sign in to {} again?", server.name()),
            text: format!("The sign-in of {host} opens in your browser."),
            confirm: "Sign In",
            cancel: Some("Cancel"),
        })
        .await
}
