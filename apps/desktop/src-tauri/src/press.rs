//! The press of the person on a board, for a change that its page must not cause alone. It comes from the event that macOS
//! gave to the window of the board. `WebKit` cannot say it: it takes each script that the app runs in a page for a press,
//! and the code of the page runs inside of it.

use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};

use objc2::MainThreadMarker;
use objc2_app_kit::{NSApplication, NSEvent, NSEventType};
use tauri::{AppHandle, Manager, Runtime};

use crate::{native_window, window};

/// The page asks for the change right after the press.
const PRESS_LIMIT: Duration = Duration::from_secs(2);

/// Return, Enter and Space, the keys that press a button.
const KEYS: [u16; 3] = [36, 76, 49];

/// The last press that nobody used yet, with the label of its board. A press on anything else takes its place.
#[derive(Default)]
pub struct LastPress {
    press: Mutex<Option<(String, Instant)>>,
    /// The time of the last event that `watch` read.
    event: Mutex<f64>,
}

impl LastPress {
    pub fn save(&self, board: Option<String>) {
        *self.press.lock().unwrap_or_else(PoisonError::into_inner) =
            board.map(|board| (board, Instant::now()));
    }

    /// Takes the press on a board, so that it counts for one change alone.
    pub fn take(&self, board: &str) -> bool {
        self.press
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .take_if(|(pressed, _)| pressed == board)
            .is_some_and(|(_, time)| time.elapsed() < PRESS_LIMIT)
    }

    /// An event stays the current one until the next.
    fn is_new(&self, event: &NSEvent) -> bool {
        let mut last = self.event.lock().unwrap_or_else(PoisonError::into_inner);
        let time = event.timestamp();
        let is_new = time > *last;

        *last = time;
        drop(last);

        is_new
    }
}

/// Reads the event that the app handled just now. It runs on the main thread after each one.
pub fn watch<R: Runtime>(app: &AppHandle<R>) {
    let last = app.state::<LastPress>();

    let Some(main) = MainThreadMarker::new() else {
        return;
    };

    let Some(event) = NSApplication::sharedApplication(main)
        .currentEvent()
        .filter(|event| is_press(event) && last.is_new(event))
    else {
        return;
    };

    // A sheet is a window of its own, and a menu has none.
    let pressed = event.window(main);

    let board = window::find_boards(app)
        .into_iter()
        .map(|(_, board)| board)
        .find(|board| pressed.is_some() && native_window::find(board, main) == pressed)
        .map(|board| board.label().to_owned());

    last.save(board);
}

fn is_press(event: &NSEvent) -> bool {
    match event.r#type() {
        NSEventType::LeftMouseUp => true,
        NSEventType::KeyDown => KEYS.contains(&event.keyCode()),
        _ => false,
    }
}
