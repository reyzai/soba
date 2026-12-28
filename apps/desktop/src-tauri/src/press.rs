//! The press of the person on a board, for a change that its page must not cause alone. macOS itself says when the last
//! press was. `WebKit` cannot say it: it takes each script that the app runs in a page for a press, and the code of the
//! page runs inside of it.

use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};

use objc2_core_graphics::{CGEventSource, CGEventSourceStateID, CGEventType};
#[cfg(test)]
use tauri::Manager;
use tauri::{Runtime, WebviewWindow};

#[cfg(test)]
use crate::test_app::PressedBoard;

/// The page asks for the change right after the press.
const PRESS_LIMIT: Duration = Duration::from_secs(2);

/// The end of a click, and a key. `VoiceOver` presses a button after a key too.
const PRESSES: [CGEventType; 2] = [CGEventType::LeftMouseUp, CGEventType::KeyDown];

/// When a press last counted for something. A later change needs a later press.
#[derive(Default)]
pub struct LastUse(Mutex<Option<Instant>>);

impl LastUse {
    /// Uses up each press until now.
    pub fn save(&self) {
        self.0
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .replace(Instant::now());
    }

    /// Whether the person pressed on this board a moment ago. The press then counts for this one change alone.
    pub fn take_press<R: Runtime>(&self, board: &WebviewWindow<R>) -> bool {
        // The time comes first, so the press never looks newer than it is.
        let now = Instant::now();

        let Some(pressed) = measure_press(board)
            .filter(|age| *age < PRESS_LIMIT)
            .and_then(|age| now.checked_sub(age))
        else {
            return false;
        };

        let mut last = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        let is_new = last.is_none_or(|last| last < pressed);

        *last = Some(Instant::now());
        drop(last);

        is_new
    }
}

/// How long ago the person pressed something, when this board has the focus. A click on a window gives it the focus.
fn measure_press<R: Runtime>(board: &WebviewWindow<R>) -> Option<Duration> {
    // Nobody presses on the windows of the tests, and they have no focus.
    #[cfg(test)]
    if let Some(pressed) = board.try_state::<PressedBoard>() {
        return pressed.measure(board.label());
    }

    if !board.is_focused().unwrap_or(false) {
        return None;
    }

    PRESSES
        .into_iter()
        .filter_map(|press| {
            let age = CGEventSource::seconds_since_last_event_type(
                CGEventSourceStateID::CombinedSessionState,
                press,
            );

            Duration::try_from_secs_f64(age).ok()
        })
        .min()
}
