//! The press of the person on a board, for a change that its page must not cause alone. It comes from the event that macOS
//! gave to the window of the board. `WebKit` cannot say it: it takes each script that the app runs in a page for a press,
//! and the code of the page runs inside of it.

use std::sync::{Mutex, MutexGuard, PoisonError};

use objc2::MainThreadMarker;
use objc2::rc::Retained;
use objc2_app_kit::{NSApplication, NSEvent, NSEventType};
use objc2_foundation::NSProcessInfo;
use tauri::{AppHandle, Manager, Runtime};

use crate::{native_window, window};

/// The page asks for the change right after the press. In seconds, as macOS counts the time of its events.
const PRESS_LIMIT: f64 = 2.0;

/// Return, Enter and Space, the keys that press a button.
const KEYS: [u16; 3] = [36, 76, 49];

#[derive(Default)]
struct Press {
    /// The label of the board that got it. A press on anything else has none, and a press that counted has none any more.
    board: Option<String>,
    /// The uptime of the Mac at the event. It never goes back, so no event counts again.
    time: f64,
}

/// The newest press that the app got.
#[derive(Default)]
pub struct LastPress(Mutex<Press>);

impl LastPress {
    pub fn save(&self, time: f64, board: Option<String>) {
        if self.is_new(time) {
            *self.lock() = Press { board, time };
        }
    }

    /// Takes the press on a board, so that it counts for one change alone.
    pub fn take(&self, board: &str) -> bool {
        let mut press = self.lock();

        press
            .board
            .take_if(|pressed| pressed == board)
            .is_some_and(|_| read_uptime() - press.time < PRESS_LIMIT)
    }

    /// Uses up each press until a time.
    fn clear(&self, time: f64) {
        let mut press = self.lock();

        press.board = None;
        press.time = press.time.max(time);
    }

    fn is_new(&self, time: f64) -> bool {
        time > self.lock().time
    }

    fn lock(&self) -> MutexGuard<'_, Press> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

/// Reads the event that the app handled just now. It runs on the main thread after each one, and an event stays the
/// current one until the next.
pub fn watch<R: Runtime>(app: &AppHandle<R>) {
    let last = app.state::<LastPress>();

    let Some((main, event)) = find_event() else {
        return;
    };

    if !is_press(&event) || !last.is_new(event.timestamp()) {
        return;
    }

    // A sheet is a window of its own, and a menu has none.
    let pressed = event.window(main);

    let board = window::find_boards(app)
        .into_iter()
        .map(|(_, board)| board)
        .find(|board| pressed.is_some() && native_window::find(board, main) == pressed)
        .map(|board| board.label().to_owned());

    last.save(event.timestamp(), board);
}

/// Uses up the press on an item of the menu bar, also by its keys. Such an item can run a script in a board.
pub fn use_up<R: Runtime>(app: &AppHandle<R>) {
    let time = find_event().map_or(0.0, |(_, event)| event.timestamp());

    app.state::<LastPress>().clear(time);
}

fn find_event() -> Option<(MainThreadMarker, Retained<NSEvent>)> {
    let main = MainThreadMarker::new()?;

    Some((main, NSApplication::sharedApplication(main).currentEvent()?))
}

/// The clock of the events.
pub fn read_uptime() -> f64 {
    NSProcessInfo::processInfo().systemUptime()
}

fn is_press(event: &NSEvent) -> bool {
    match event.r#type() {
        NSEventType::LeftMouseUp => true,
        NSEventType::KeyDown => KEYS.contains(&event.keyCode()),
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::{LastPress, read_uptime};

    const BOARD: &str = "board-1";

    fn press(last: &LastPress, time: f64) {
        last.save(time, Some(BOARD.to_owned()));
    }

    #[test]
    fn counts_an_event_once_also_after_an_older_one() {
        let last = LastPress::default();
        let now = read_uptime();

        press(&last, now);

        assert!(last.take(BOARD));

        // The older event is the current one again, and then the newer one.
        press(&last, now - 1.0);
        press(&last, now);

        assert!(!last.take(BOARD));
    }

    #[test]
    fn takes_no_event_from_long_ago() {
        let last = LastPress::default();

        press(&last, read_uptime() - 3.0);

        assert!(!last.take(BOARD));
    }

    #[test]
    fn counts_the_keys_of_a_menu_item_for_no_board() {
        let last = LastPress::default();
        let now = read_uptime();

        press(&last, now);
        last.clear(now);
        // The event stays the current one after the item ran.
        press(&last, now);

        assert!(!last.take(BOARD));
    }
}
