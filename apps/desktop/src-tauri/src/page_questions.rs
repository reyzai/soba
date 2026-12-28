//! The sheets that a page can cause with no press of the person. A page that asks without end gets one at a time.

use std::collections::HashMap;
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

/// A sheet blocks its window. After each one, the person has this long to close the window of a page that asks
/// without end.
const QUESTION_PAUSE: Duration = Duration::from_secs(3);

/// The end of the last question in each board window. An open question has none yet.
#[derive(Default)]
pub struct PageQuestions(Mutex<HashMap<String, Option<Instant>>>);

impl PageQuestions {
    /// Answers with `false` while a question is open, and for a pause after it.
    pub fn open(&self, window: &str, now: Instant) -> bool {
        let mut questions = self.lock();

        let may_open = questions.get(window).is_none_or(|end| {
            end.is_some_and(|end| now.saturating_duration_since(end) >= QUESTION_PAUSE)
        });

        if may_open {
            questions.insert(window.to_owned(), None);
        }

        may_open
    }

    pub fn close(&self, window: &str, now: Instant) {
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

#[cfg(test)]
mod tests {
    use std::time::{Duration, Instant};

    use super::PageQuestions;

    #[test]
    fn asks_one_question_at_a_time_and_pauses_after_it() {
        let questions = PageQuestions::default();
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
        let questions = PageQuestions::default();
        let now = Instant::now();

        assert!(questions.open("first", now));
        questions.forget("first");
        assert!(questions.open("first", now));
    }
}
