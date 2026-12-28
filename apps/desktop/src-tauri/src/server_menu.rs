//! The menu of the servers over the page of a board. The page only asks for it. The app draws it and lists the
//! servers, so the page learns no name and no address of another one, and not what the person chose.

use std::sync::{Mutex, MutexGuard, TryLockError};

use tauri::{AppHandle, LogicalPosition, LogicalSize, Manager, Runtime, Url};
use uuid::Uuid;

use crate::page_zoom::PageZoom;
use crate::{app_menu, window};

/// No app of macOS opens this scheme, and the default browser never gets it.
const SCHEME: &str = "soba-server-menu";

/// The address of a window that a board opens to ask for the menu. `WebKit` opens a window only after a press of the
/// person, and counts the press itself, so a call that arrives here had one. A page in a frame can open a window
/// too, but `WebKit` does not tell who asked. So the address holds a key that only the script in the board knows.
pub struct MenuAddress(Uuid);

impl MenuAddress {
    pub fn new() -> Self {
        Self(Uuid::new_v4())
    }

    /// The address without the place, which the script of the page adds.
    pub fn write(&self) -> String {
        format!("{SCHEME}:?key={}", self.0)
    }

    /// The place of the menu in the page, when a window with this URL asks for the menu.
    pub fn read_place(&self, url: &Url) -> Option<LogicalPosition<f64>> {
        let read = |name: &str| {
            url.query_pairs()
                .find(|(key, _)| key == name)
                .map(|(_, value)| value.into_owned())
        };

        if url.scheme() != SCHEME || read("key")? != self.0.to_string() {
            return None;
        }

        let read_length = |name| {
            read(name)?
                .parse()
                .ok()
                .filter(|length: &f64| length.is_finite())
        };

        Some(LogicalPosition::new(read_length("x")?, read_length("y")?))
    }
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

    use super::{MenuAddress, OpenServerMenu, find_place};

    fn parse(url: &str) -> Url {
        url.parse().expect("parses the URL")
    }

    #[test]
    fn reads_the_place_from_the_address_of_its_own_board_alone() {
        let address = MenuAddress::new();
        let own = address.write();
        let other = MenuAddress::new().write();
        let place = Some(LogicalPosition::new(8.0, 104.5));

        assert_eq!(
            address.read_place(&parse(&format!("{own}&x=8&y=104.5"))),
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
            assert_eq!(address.read_place(&parse(&refused)), None, "{refused}");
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
