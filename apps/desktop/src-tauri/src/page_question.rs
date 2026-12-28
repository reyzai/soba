//! The questions that a page can cause. A page needs no press of the person for its request, so the person answers
//! in a sheet of the app, which no page can press.

use std::collections::HashMap;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use tauri::{Manager, Runtime, WebviewWindow};

use crate::sheet::{self, Answer, Sheet};

/// A sheet blocks its window. After each one, the person has this long to close the window of a page that asks
/// without end.
const QUESTION_PAUSE: Duration = Duration::from_secs(3);

/// Whether a window can take a question.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
enum Turn {
    #[default]
    Free,
    Asking,
    /// Free again, with a pause since then.
    Asked(Instant),
    /// The window closed. A later window of the same label has a turn of its own.
    Closed,
}

/// The turn of each open board window.
#[derive(Default)]
pub struct PageQuestions(Mutex<HashMap<String, Arc<Mutex<Turn>>>>);

impl PageQuestions {
    fn find_turn(&self, window: &str) -> Arc<Mutex<Turn>> {
        Arc::clone(lock(&self.0).entry(window.to_owned()).or_default())
    }

    /// Forgets a window that closed. Its sheet went with it, and gives no answer.
    pub fn forget(&self, window: &str) {
        let turn = lock(&self.0).remove(window);

        if let Some(turn) = turn {
            *lock(&turn) = Turn::Closed;
        }
    }
}

fn lock<Value>(value: &Mutex<Value>) -> MutexGuard<'_, Value> {
    value.lock().unwrap_or_else(PoisonError::into_inner)
}

/// The place for a question in the window that is open now. Make it before the first wait, because the window can
/// close in the meantime.
pub struct PageQuestion<'board, R: Runtime> {
    board: &'board WebviewWindow<R>,
    turn: Arc<Mutex<Turn>>,
}

impl<'board, R: Runtime> PageQuestion<'board, R> {
    pub fn new(board: &'board WebviewWindow<R>) -> Self {
        Self {
            board,
            turn: board.state::<PageQuestions>().find_turn(board.label()),
        }
    }

    /// Asks after the pause of the last question, and answers whether the person said yes.
    pub async fn ask(&self, sheet: Sheet) -> bool {
        self.hold(sheet::show(self.board, sheet)).await == Some(Answer::Confirmed)
    }

    /// Runs a task that shows sheets, after the pause of the last question. The task is one question, with each of
    /// its sheets. It has no answer while another question has the window, and after the window closed.
    pub async fn hold<Output>(&self, task: impl Future<Output = Output>) -> Option<Output> {
        let pause = self.start()?;

        tokio::time::sleep(pause).await;

        if *lock(&self.turn) == Turn::Closed {
            return None;
        }

        let answer = task.await;

        self.end().then_some(answer)
    }

    /// Takes the window, and answers how long the pause after the last question still is.
    fn start(&self) -> Option<Duration> {
        let mut turn = lock(&self.turn);

        let pause = match *turn {
            Turn::Free => Duration::ZERO,
            Turn::Asked(end) => QUESTION_PAUSE.saturating_sub(end.elapsed()),
            Turn::Asking | Turn::Closed => return None,
        };

        *turn = Turn::Asking;
        drop(turn);

        Some(pause)
    }

    /// Gives the window back, or answers with `false` when it closed.
    fn end(&self) -> bool {
        let mut turn = lock(&self.turn);
        let is_open = *turn != Turn::Closed;

        if is_open {
            *turn = Turn::Asked(Instant::now());
        }

        drop(turn);

        is_open
    }
}

#[cfg(test)]
mod tests {
    use std::time::Duration;

    use serde_json::json;
    use tauri::Manager;
    use tokio::time::timeout;

    use super::{PageQuestion, PageQuestions};
    use crate::access_token::tests::protect;
    use crate::server::Server;
    use crate::sheet::{Answer, Sheet};
    use crate::test_app::{SheetAnswers, TestApp};
    use crate::window;

    fn start(answers: &[Answer]) -> (TestApp, Server) {
        let server = protect("https://design.example.com");
        let app = TestApp::start_with(&json!([server]), &json!({}));

        app.handle().manage(SheetAnswers::new(answers));

        (app, server)
    }

    fn write_sheet() -> Sheet {
        Sheet {
            title: "Go on?".to_owned(),
            text: String::new(),
            confirm: "Go On",
            cancel: Some("Cancel"),
        }
    }

    fn count_sheets(app: &TestApp) -> usize {
        app.handle().state::<SheetAnswers>().titles().len()
    }

    #[tokio::test]
    async fn pauses_between_two_questions() {
        let (app, server) = start(&[Answer::Confirmed, Answer::Confirmed]);
        let board = window::open_board(app.handle(), &server).expect("opens the board");
        let question = PageQuestion::new(&board);

        assert!(question.ask(write_sheet()).await);

        timeout(Duration::from_secs(1), question.ask(write_sheet()))
            .await
            .expect_err("waits for the end of the pause");

        assert_eq!(count_sheets(&app), 1);
    }

    #[tokio::test]
    async fn asks_nothing_for_a_window_that_closed_in_the_meantime() {
        let (app, server) = start(&[Answer::Confirmed, Answer::Confirmed]);
        let board = window::open_board(app.handle(), &server).expect("opens the board");
        let before = PageQuestion::new(&board);

        assert!(before.ask(write_sheet()).await);

        let (is_confirmed, ()) = tokio::join!(before.ask(write_sheet()), async {
            app.handle().state::<PageQuestions>().forget(board.label());
        });

        assert!(!is_confirmed);
        assert_eq!(count_sheets(&app), 1);

        // A new window of the same server has a turn of its own, and the old question takes none of it.
        assert!(PageQuestion::new(&board).ask(write_sheet()).await);
        assert!(!before.ask(write_sheet()).await);
        assert_eq!(count_sheets(&app), 2);
    }
}
