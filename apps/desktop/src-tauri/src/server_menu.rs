//! The menu of the servers over the page of a board. The page only asks for it. The app draws it and lists the
//! servers, so the page learns no name and no address of another one, and not what the person chose.

use std::sync::{Mutex, MutexGuard, TryLockError};

use tauri::{AppHandle, LogicalPosition, LogicalSize, Manager, Runtime, Url};

use crate::board_key::{BoardKey, read_value};
use crate::page_zoom::PageZoom;
use crate::{app_menu, window};

const SCHEME: &str = "soba-server-menu";

/// The address of a window that a board opens to ask for the menu, without the place. The script of the page adds it.
pub fn write_address(key: &BoardKey) -> String {
    key.write_address(SCHEME)
}

/// The place of the menu in the page, when a window with this URL asks for the menu.
pub fn read_place(key: &BoardKey, url: &Url) -> Option<LogicalPosition<f64>> {
    let read_length = |name| {
        read_value(url, name)?
            .parse()
            .ok()
            .filter(|length: &f64| length.is_finite())
    };

    if !key.is_in(url, SCHEME) {
        return None;
    }

    Some(LogicalPosition::new(read_length("x")?, read_length("y")?))
}

/// Held while a menu is open.
#[derive(Default)]
pub struct OpenServerMenu(Mutex<()>);

impl OpenServerMenu {
    fn claim(&self) -> Option<MutexGuard<'_, ()>> {
        match self.0.try_lock() {
            Ok(claim) => Some(claim),
            Err(TryLockError::Poisoned(claim)) => Some(claim.into_inner()),
            Err(TryLockError::WouldBlock) => None,
        }
    }
}

/// Shows the menu over a board, unless one is open. macOS keeps the thread of the call until the menu closes, and the
/// web view waits for the end of its own call, so the menu gets another thread.
pub fn show<R: Runtime>(app: &AppHandle<R>, label: &str, place: LogicalPosition<f64>) {
    let app = app.clone();
    let label = label.to_owned();

    tauri::async_runtime::spawn_blocking(move || {
        let menu = app.state::<OpenServerMenu>();

        let Some(_claim) = menu.claim() else {
            return;
        };

        if let Err(error) = open(&app, &label, place) {
            log::error!("The menu of the servers did not open: {error}");
        }
    });
}

fn open<R: Runtime>(
    app: &AppHandle<R>,
    label: &str,
    place: LogicalPosition<f64>,
) -> tauri::Result<()> {
    let Some((server, board)) = window::find_labelled_board(app, label) else {
        return Ok(());
    };

    let size = board.inner_size()?.to_logical(board.scale_factor()?);
    let zoom = app.state::<PageZoom>().factor(label);

    board.popup_menu_at(
        &app_menu::build_server_menu(app, &server)?,
        find_place(place, zoom, size),
    )
}

/// Turns a place in the page into one in the window. A page can name any place, and the menu stays in the window of
/// that page.
fn find_place(
    place: LogicalPosition<f64>,
    zoom: f64,
    window: LogicalSize<f64>,
) -> LogicalPosition<f64> {
    LogicalPosition::new(
        (place.x * zoom).clamp(0.0, window.width),
        (place.y * zoom).clamp(0.0, window.height),
    )
}

#[cfg(test)]
mod tests {
    use tauri::{LogicalPosition, LogicalSize, Url};

    use super::{OpenServerMenu, find_place, read_place, write_address};
    use crate::board_key::BoardKey;

    fn parse(url: &str) -> Url {
        url.parse().expect("parses the URL")
    }

    #[test]
    fn reads_the_place_from_the_address_of_its_own_board_alone() {
        let key = BoardKey::new();
        let own = write_address(&key);
        let other = write_address(&BoardKey::new());
        let place = Some(LogicalPosition::new(8.0, 104.5));

        assert_eq!(
            read_place(&key, &parse(&format!("{own}&x=8&y=104.5"))),
            place
        );

        for refused in [
            format!("{other}&x=8&y=104.5"),
            "soba-server-menu:?x=8&y=104.5".to_owned(),
            own.replace("soba-server-menu:", "https://example.com/") + "&x=8&y=104.5",
            format!("{own}&x=8"),
            format!("{own}&x=NaN&y=1"),
            format!("{own}&x=inf&y=1"),
            format!("{own}&x=here&y=there"),
        ] {
            assert_eq!(read_place(&key, &parse(&refused)), None, "{refused}");
        }
    }

    #[test]
    fn keeps_the_menu_in_the_window_of_a_zoomed_page() {
        let window = LogicalSize::new(820.0, 560.0);

        for (place, zoom, expected) in [
            ((8.0, 104.0), 1.0, (8.0, 104.0)),
            ((8.0, 104.0), 1.5, (12.0, 156.0)),
            ((-4000.0, -1.0), 1.0, (0.0, 0.0)),
            ((4000.0, 559.0), 2.0, (820.0, 560.0)),
        ] {
            assert_eq!(
                find_place(LogicalPosition::from(place), zoom, window),
                LogicalPosition::from(expected)
            );
        }
    }

    #[test]
    fn opens_one_menu_at_a_time() {
        let menu = OpenServerMenu::default();
        let claim = menu.claim();

        assert!(claim.is_some());
        assert!(menu.claim().is_none());

        drop(claim);

        assert!(menu.claim().is_some());
    }
}
