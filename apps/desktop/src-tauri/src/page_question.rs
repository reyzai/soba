//! The questions that a page can cause. A page needs no press of the person for its request, so the person answers
//! in a sheet of the app, which no page can press.

use std::collections::HashMap;
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use tauri::{Manager, Runtime, State, WebviewWindow};

use crate::sheet::{self, Answer, Sheet};

/// A sheet blocks its window. After each one, the person has this long to close the window of a page that asks
/// without end.
const QUESTION_PAUSE: Duration = Duration::from_secs(3);

/// The end of the last question in each board window. An open question has none yet.
#[derive(Default)]
pub struct PageQuestions(Mutex<HashMap<String, Option<Instant>>>);

impl PageQuestions {
    /// Takes the window for a question, and answers how long the pause after the last one still is. It answers
    /// with nothing while another question has the window.
    fn open(&self, window: &str, now: Instant) -> Option<Duration> {
        let mut questions = self.lock();

        let pause = match questions.get(window) {
            Some(None) => return None,
            Some(Some(end)) => QUESTION_PAUSE.saturating_sub(now.saturating_duration_since(*end)),
            None => Duration::ZERO,
        };

        questions.insert(window.to_owned(), None);
        drop(questions);

        Some(pause)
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

/// The one question of a board window. The pause after it starts when it goes away.
pub struct PageQuestion<'board, R: Runtime> {
    board: &'board WebviewWindow<R>,
    questions: State<'board, PageQuestions>,
}

impl<'board, R: Runtime> PageQuestion<'board, R> {
    /// Waits for the end of the pause. It answers with nothing while another question has the window.
    pub async fn open(board: &'board WebviewWindow<R>) -> Option<Self> {
        let questions = board.state::<PageQuestions>();
        let pause = questions.open(board.label(), Instant::now())?;
        let question = Self { board, questions };

        tokio::time::sleep(pause).await;

        Some(question)
    }

    /// Answers whether the person pressed the default button.
    pub async fn ask(&self, sheet: Sheet) -> bool {
        sheet::show(self.board, sheet).await == Answer::Confirmed
    }
}

impl<R: Runtime> Drop for PageQuestion<'_, R> {
    fn drop(&mut self) {
        self.questions.close(self.board.label(), Instant::now());
    }
}

#[cfg(test)]
mod tests {
    use std::time::{Duration, Instant};

    use super::PageQuestions;

    #[test]
    fn asks_one_question_at_a_time_and_pauses_after_it() {
        let questions = PageQuestions::default();
        let start = Instant::now();
        let after = |seconds| start + Duration::from_secs(seconds);

        assert_eq!(questions.open("first", start), Some(Duration::ZERO));
        assert_eq!(questions.open("first", after(60)), None);
        assert_eq!(questions.open("second", after(60)), Some(Duration::ZERO));

        questions.close("first", after(60));

        assert_eq!(
            questions.open("first", after(61)),
            Some(Duration::from_secs(2))
        );
        assert_eq!(questions.open("first", after(90)), None);
    }

    #[test]
    fn asks_again_in_a_window_that_closed_with_its_question() {
        let questions = PageQuestions::default();
        let now = Instant::now();

        assert!(questions.open("first", now).is_some());
        questions.forget("first");
        assert!(questions.open("first", now).is_some());
    }
}
