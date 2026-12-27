//! The light or dark look of the whole app: the window, its material, the menus and each page in it.

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Runtime, Theme};
use tauri_plugin_store::StoreExt;

const FILE: &str = "settings.json";
const KEY: &str = "appearance";

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Appearance {
    /// It follows macOS, also when macOS changes while the app is open.
    #[default]
    System,
    Light,
    Dark,
}

/// The appearance that the person chose last.
pub fn read<R: Runtime>(app: &AppHandle<R>) -> Appearance {
    app.store(FILE)
        .ok()
        .and_then(|store| store.get(KEY))
        .and_then(|appearance| serde_json::from_value(appearance).ok())
        .unwrap_or_default()
}

pub fn save<R: Runtime>(app: &AppHandle<R>, appearance: Appearance) {
    if let Err(error) = write(app, appearance) {
        log::warn!("The app did not save the appearance: {error}");
    }
}

/// `WebKit` gives the look to each page as `prefers-color-scheme`.
pub fn apply<R: Runtime>(app: &AppHandle<R>, appearance: Appearance) {
    app.set_theme(match appearance {
        Appearance::System => None,
        Appearance::Light => Some(Theme::Light),
        Appearance::Dark => Some(Theme::Dark),
    });
}

fn write<R: Runtime>(app: &AppHandle<R>, appearance: Appearance) -> tauri_plugin_store::Result<()> {
    let store = app.store(FILE)?;

    store.set(KEY, serde_json::to_value(appearance)?);

    store.save()
}

#[cfg(test)]
mod tests {
    use super::{Appearance, read, save};
    use crate::test_app::TestApp;

    #[test]
    fn follows_macos_until_the_person_chooses() {
        let app = TestApp::start(&[]);

        assert_eq!(read(app.handle()), Appearance::System);
    }

    #[test]
    fn keeps_the_choice_for_the_next_start() {
        let mut app = TestApp::start(&[]);

        for appearance in [Appearance::Dark, Appearance::Light, Appearance::System] {
            save(app.handle(), appearance);
            app = app.restart();

            assert_eq!(read(app.handle()), appearance);
        }
    }
}
