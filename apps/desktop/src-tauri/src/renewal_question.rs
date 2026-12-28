//! The question before the app opens the browser for a board. A page can ask for another sign-in with no press
//! of the person, so the person answers in a sheet of the app, which no page can press.

use std::time::Instant;

use tauri::{Manager, Runtime, WebviewWindow};

use crate::page_questions::PageQuestions;
use crate::server::Server;
use crate::sheet::{self, Answer, Sheet};

/// Asks whether the browser may open for another sign-in on the server of this board.
pub async fn ask<R: Runtime>(board: &WebviewWindow<R>, server: &Server) -> bool {
    let questions = board.state::<PageQuestions>();

    if !questions.open(board.label(), Instant::now()) {
        return false;
    }

    let host = server.address.host_str().unwrap_or_default();

    let question = Sheet {
        title: format!("Sign in to {} again?", server.name()),
        text: format!("The sign-in of {host} opens in your browser."),
        confirm: "Sign In",
        cancel: Some("Cancel"),
    };

    let answer = sheet::show(board, question).await;

    questions.close(board.label(), Instant::now());

    answer == Answer::Confirmed
}
