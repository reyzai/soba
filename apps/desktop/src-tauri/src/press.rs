//! The press of the person on a board, for a change that the page must not cause alone. `WebKit` counts it, and not what
//! it was on. So a page can still use a press that was on something else.

use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};

use tauri::Url;

use crate::board_key::BoardKey;

const SCHEME: &str = "soba-press";

/// The page asks for the change right after it shows the press.
const PRESS_LIMIT: Duration = Duration::from_secs(5);

/// The address of a window that a board opens to show a press.
pub fn write_address(key: &BoardKey) -> String {
    key.write_address(SCHEME)
}

pub fn is_press(key: &BoardKey, url: &Url) -> bool {
    key.is_in(url, SCHEME)
}

/// The last press that nobody used yet, with the label of its window.
#[derive(Default)]
pub struct LastPress(Mutex<Option<(String, Instant)>>);

impl LastPress {
    pub fn save(&self, label: &str) {
        self.0
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .replace((label.to_owned(), Instant::now()));
    }

    /// Takes the press of a window, so that it counts for one change alone.
    pub fn take(&self, label: &str) -> bool {
        self.0
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .take_if(|(pressed, _)| pressed == label)
            .is_some_and(|(_, time)| time.elapsed() < PRESS_LIMIT)
    }
}

#[cfg(test)]
mod tests {
    use super::{LastPress, is_press, write_address};
    use crate::board_key::BoardKey;

    #[test]
    fn knows_the_press_of_its_own_board_alone() {
        let key = BoardKey::new();
        let own = write_address(&key);

        for (address, is_known) in [
            (own.clone(), true),
            (write_address(&BoardKey::new()), false),
            ("soba-press:".to_owned(), false),
            (own.replace("soba-press:", "https://example.com/"), false),
        ] {
            let url = address.parse().expect("parses the address");

            assert_eq!(is_press(&key, &url), is_known, "{address}");
        }
    }

    #[test]
    fn counts_a_press_for_one_change_in_its_own_window() {
        let press = LastPress::default();

        press.save("board-1");

        assert!(!press.take("board-2"));
        assert!(press.take("board-1"));
        assert!(!press.take("board-1"));
    }
}
