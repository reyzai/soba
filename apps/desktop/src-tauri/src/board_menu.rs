use serde::Deserialize;
use serde_json::{Value, json};
use tauri::menu::{HELP_SUBMENU_ID, MenuItem, MenuItemBuilder, Submenu, SubmenuBuilder};
use tauri::{AppHandle, Runtime, WebviewWindow};

use crate::window::write_call;

/// Marks the items that the board runs. The rest of the ID is the name of the command.
const ID_PREFIX: &str = "board:";
const SIZE_PREFIX: &str = "board:size:";

/// A size of a page on the canvas, by the name that the board has for it.
#[derive(Clone, Debug, Deserialize)]
struct PageSize {
    label: String,
    name: String,
}

#[derive(Clone, Debug, Deserialize)]
struct BoardMenu {
    sizes: Vec<PageSize>,
}

/// The items that only a board runs, and the menus that hold them.
pub struct BoardMenus<R: Runtime> {
    pub settings: MenuItem<R>,
    pub board: Submenu<R>,
    pub help: Submenu<R>,
    pub items: Vec<MenuItem<R>>,
}

/// Builds the items that the board of the window runs. A board has more keys, and the page takes them
/// itself, so an item shows a key only when macOS has one for it.
pub fn build<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<BoardMenus<R>> {
    let build_item = |command: &str, title: &str, key: Option<&str>| {
        let item = MenuItemBuilder::with_id(format!("{ID_PREFIX}{command}"), title).enabled(false);

        match key {
            Some(key) => item.accelerator(key),
            None => item,
        }
        .build(app)
    };

    let settings = build_item("settings", "Settings…", Some("CmdOrCtrl+,"))?;
    let search = build_item("search", "Search", None)?;
    let sidebar = build_item("sidebar", "Show or Hide Sidebar", Some("Cmd+Ctrl+S"))?;
    let present = build_item("present", "Present", None)?;
    let comments = build_item("comments", "Comments", None)?;
    let full_height = build_item("full-height", "Full Height", None)?;
    let shortcuts = build_item("shortcuts", "Keyboard Shortcuts", None)?;

    let board = SubmenuBuilder::new(app, "Board")
        .item(&search)
        .item(&sidebar)
        .item(&comments)
        .item(&present)
        .separator()
        .build()?;

    let mut items = vec![
        settings.clone(),
        search,
        sidebar,
        present,
        comments,
        full_height.clone(),
        shortcuts.clone(),
    ];

    for size in read_sizes(app)? {
        let item = MenuItemBuilder::with_id(format!("{SIZE_PREFIX}{}", size.name), size.label)
            .enabled(false)
            .build(app)?;

        board.append(&item)?;
        items.push(item);
    }

    board.append(&full_height)?;

    let help = SubmenuBuilder::with_id(app, HELP_SUBMENU_ID, "Help")
        .item(&shortcuts)
        .build()?;

    Ok(BoardMenus {
        settings,
        board,
        help,
        items,
    })
}

/// Reads the sizes of `plugins.boards`, which the settings of the team fill at the build.
fn read_sizes<R: Runtime>(app: &AppHandle<R>) -> serde_json::Result<Vec<PageSize>> {
    let section = app.config().plugins.0.get("boards");

    section.map_or_else(
        || Ok(Vec::new()),
        |section| {
            serde_json::from_value::<BoardMenu>(section.clone()).map(|BoardMenu { sizes }| sizes)
        },
    )
}

/// Tells the board which of its items the person pressed. The page gets an event, and answers nothing.
/// Another item has no such ID.
pub fn send_command<R: Runtime>(window: &WebviewWindow<R>, id: &str) -> tauri::Result<()> {
    let detail: Value = if let Some(size) = id.strip_prefix(SIZE_PREFIX) {
        json!({ "command": "size", "size": size })
    } else if let Some(command) = id.strip_prefix(ID_PREFIX) {
        json!({ "command": command })
    } else {
        return Ok(());
    };

    window.eval(write_call(
        include_str!("../scripts/send-menu-command.js"),
        &detail.to_string(),
    ))
}

#[cfg(test)]
mod tests {
    use super::BoardMenu;
    use crate::test_app::read_team_section;

    #[test]
    fn reads_the_sizes_that_the_settings_of_a_team_give() {
        let BoardMenu { sizes } =
            serde_json::from_value(read_team_section()).expect("reads the sizes");

        let names: Vec<_> = sizes
            .iter()
            .map(|size| (size.name.as_str(), size.label.as_str()))
            .collect();

        assert_eq!(names, [("phone", "Phone")]);
    }
}
