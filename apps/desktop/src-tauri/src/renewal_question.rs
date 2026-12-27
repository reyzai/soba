//! The question before the app opens the browser for a board. A page can ask for another sign-in with no press
//! of the person, so the person answers in a sheet of the app, which no page can press.

use std::collections::HashMap;
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use rfd::{AsyncMessageDialog, MessageButtons, MessageDialogResult};
use tauri::{Manager, Runtime, WebviewWindow};
use tokio::sync::oneshot;

use crate::server::Server;

/// A sheet blocks its window. After each one, the person has this long to close the window of a page that asks
/// without end.
const QUESTION_PAUSE: Duration = Duration::from_secs(3);

const CONFIRM_BUTTON: &str = "Sign In";

/// The end of the last question in each board window. An open question has none yet.
#[derive(Default)]
pub struct RenewalQuestions(Mutex<HashMap<String, Option<Instant>>>);

impl RenewalQuestions {
    /// Answers with `false` while a question is open, and for a pause after it.
    fn open(&self, window: &str, now: Instant) -> bool {
        let mut questions = self.lock();

        let may_open = questions.get(window).is_none_or(|end| {
            end.is_some_and(|end| now.saturating_duration_since(end) >= QUESTION_PAUSE)
        });

        if may_open {
            questions.insert(window.to_owned(), None);
        }

        may_open
    }

    fn close(&self, window: &str, now: Instant) {
        self.lock().insert(window.to_owned(), Some(now));
    }

    /// Forgets a window that closed. Its sheet went with it, and gives no answer.
    pub fn forget(&self, window: &str) {
        self.lock().remove(window);
    }

    fn lock(&self) -> MutexGuard<'_, HashMap<String, Option<Instant>>> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

/// Asks whether the browser may open for another sign-in on the server of this board.
pub async fn ask<R: Runtime>(board: &WebviewWindow<R>, server: &Server) -> bool {
    let questions = board.state::<RenewalQuestions>();

    if !questions.open(board.label(), Instant::now()) {
        return false;
    }

    let is_confirmed = show_sheet(board, server).await;

    questions.close(board.label(), Instant::now());

    is_confirmed
}

async fn show_sheet<R: Runtime>(board: &WebviewWindow<R>, server: &Server) -> bool {
    // The windows of the tests have no view that can carry a sheet.
    if cfg!(test) {
        return false;
    }

    let (answer, answered) = oneshot::channel();
    let parent = board.clone();
    let title = format!("Sign in to {} again?", server.name);
    let host = server.address.host_str().unwrap_or_default();
    let text = format!("Your browser opens for the sign-in of {host}. The board stays as it is.");

    // AppKit gives the window of a view on the main thread alone.
    let shown = board.run_on_main_thread(move || {
        let sheet = AsyncMessageDialog::new()
            .set_parent(&parent)
            .set_title(title)
            .set_description(text)
            .set_buttons(MessageButtons::OkCancelCustom(
                CONFIRM_BUTTON.to_owned(),
                "Cancel".to_owned(),
            ))
            .show();

        tauri::async_runtime::spawn(async move {
            // Nobody waits any more when the window closed.
            let _ = answer.send(sheet.await);
        });
    });

    if let Err(error) = shown {
        log::error!("The question for the sign-in did not show: {error}");
    }

    answered.await == Ok(MessageDialogResult::Custom(CONFIRM_BUTTON.to_owned()))
}

#[cfg(test)]
mod tests {
    use std::time::{Duration, Instant};

    use super::RenewalQuestions;

    #[test]
    fn asks_one_question_at_a_time_and_pauses_after_it() {
        let questions = RenewalQuestions::default();
        let start = Instant::now();
        let after = |seconds| start + Duration::from_secs(seconds);

        assert!(questions.open("first", start));
        assert!(!questions.open("first", after(60)));
        assert!(questions.open("second", after(60)));

        questions.close("first", after(60));

        assert!(!questions.open("first", after(62)));
        assert!(questions.open("first", after(63)));
    }

    #[test]
    fn asks_again_in_a_window_that_closed_with_its_question() {
        let questions = RenewalQuestions::default();
        let now = Instant::now();

        assert!(questions.open("first", now));
        questions.forget("first");
        assert!(questions.open("first", now));
    }
}
