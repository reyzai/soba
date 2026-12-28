use std::path::PathBuf;

use tauri::menu::{
    AboutMetadata, CheckMenuItem, CheckMenuItemBuilder, Menu, MenuBuilder, MenuEvent, MenuItem,
    MenuItemBuilder, PredefinedMenuItem, Submenu, SubmenuBuilder, WINDOW_SUBMENU_ID,
};
use tauri::path::BaseDirectory;
use tauri::{AppHandle, Manager, Runtime, Url, WebviewWindow, Wry};
use tauri_plugin_opener::open_path;

use crate::appearance::{self, Appearance};
use crate::page_zoom::{ZoomStep, zoom};
use crate::server::Server;
use crate::server_list::Servers;
use crate::start_page::{self, Start};
use crate::updates::{self, Check};
use crate::{board_menu, clipboard, default_browser, opening, window};

const SHOW_SERVERS: &str = "show-servers";
const ADD_SERVER: &str = "add-server";
const CHECK_FOR_UPDATES: &str = "check-for-updates";
const SHOW_ACKNOWLEDGEMENTS: &str = "show-acknowledgements";

/// The licenses of the packages in the app. The build writes the file.
const NOTICES_FILE: &str = "THIRD-PARTY-NOTICES.txt";

/// The rest of the ID is the address of the server.
const OPEN_SERVER_PREFIX: &str = "open-server:";

const OPEN_IN_BROWSER: &str = "open-in-browser";
const COPY_LINK: &str = "copy-link";
const COPY_INVITATION_LINK: &str = "copy-invitation-link";
const RELOAD: &str = "reload";
const ACTUAL_SIZE: &str = "actual-size";
const ZOOM_IN: &str = "zoom-in";
const ZOOM_OUT: &str = "zoom-out";
const SYSTEM_APPEARANCE: &str = "system-appearance";
const LIGHT_APPEARANCE: &str = "light-appearance";
const DARK_APPEARANCE: &str = "dark-appearance";

struct AcknowledgementsItem<R: Runtime>(MenuItem<R>);

/// Only a build that knows an address of updates has the item.
struct UpdateItem<R: Runtime>(MenuItem<R>);

/// The menu with one item per server.
struct ServerMenu<R: Runtime>(Submenu<R>);

/// The items that need an open board.
struct BoardItems<R: Runtime>(Vec<MenuItem<R>>);

/// The item that needs the open board of a server. Nobody else can open the board of this Mac.
struct InvitationItem<R: Runtime>(MenuItem<R>);

/// One item per appearance. The current one has the check mark.
struct AppearanceItems<R: Runtime>(Vec<(Appearance, CheckMenuItem<R>)>);

/// The menu bar of macOS. The canvas of a board has the keys with no Command, and Command-K, so no
/// item takes one of them.
pub fn build<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<Menu<R>> {
    let board_menus = board_menu::build(app)?;

    let app_menu = build_app_menu(app, &board_menus.settings)?;

    let open_in_browser = MenuItemBuilder::with_id(OPEN_IN_BROWSER, "Open in Default Browser")
        .accelerator("CmdOrCtrl+Shift+B")
        .enabled(false)
        .build(app)?;

    let copy_link = MenuItemBuilder::with_id(COPY_LINK, "Copy Link to This View")
        .accelerator("CmdOrCtrl+Shift+C")
        .enabled(false)
        .build(app)?;

    let copy_invitation_link =
        MenuItemBuilder::with_id(COPY_INVITATION_LINK, "Copy Invitation Link")
            .enabled(false)
            .build(app)?;

    let servers = SubmenuBuilder::new(app, "Open Server").build()?;

    app.manage(ServerMenu(servers.clone()));

    let file = SubmenuBuilder::new(app, "File")
        .item(&build_show_servers(app)?)
        .item(&servers)
        .item(&build_add_server(app)?)
        .item(&open_in_browser)
        .separator()
        .item(&copy_invitation_link)
        .separator()
        .close_window()
        .build()?;

    let edit = SubmenuBuilder::new(app, "Edit")
        .undo()
        .redo()
        .separator()
        .cut()
        .copy()
        .item(&copy_link)
        .paste()
        .select_all()
        .build()?;

    let actual_size = MenuItemBuilder::with_id(ACTUAL_SIZE, "Actual Size")
        .accelerator("CmdOrCtrl+0")
        .enabled(false)
        .build(app)?;

    let zoom_in = MenuItemBuilder::with_id(ZOOM_IN, "Zoom In")
        .accelerator("CmdOrCtrl++")
        .enabled(false)
        .build(app)?;

    let zoom_out = MenuItemBuilder::with_id(ZOOM_OUT, "Zoom Out")
        .accelerator("CmdOrCtrl+-")
        .enabled(false)
        .build(app)?;

    let view = SubmenuBuilder::new(app, "View")
        .item(
            &MenuItemBuilder::with_id(RELOAD, "Reload")
                .accelerator("CmdOrCtrl+R")
                .build(app)?,
        )
        .separator()
        .items(&[&actual_size, &zoom_in, &zoom_out])
        .separator()
        .item(&build_appearance_menu(app)?)
        .separator()
        .fullscreen()
        .build()?;

    let window = SubmenuBuilder::with_id(app, WINDOW_SUBMENU_ID, "Window")
        .minimize()
        .maximize_with_text("Zoom")
        .separator()
        .item(&PredefinedMenuItem::bring_all_to_front(app, None)?)
        .build()?;

    append_acknowledgements(app, &board_menus.help)?;

    let mut board_items = board_menus.items;

    board_items.extend([open_in_browser, copy_link, actual_size, zoom_in, zoom_out]);
    app.manage(BoardItems(board_items));
    app.manage(InvitationItem(copy_invitation_link));

    MenuBuilder::new(app)
        .items(&[
            &app_menu,
            &file,
            &edit,
            &view,
            &board_menus.board,
            &window,
            &board_menus.help,
        ])
        .build()
}

/// The menu with the name of the app.
fn build_app_menu<R: Runtime>(
    app: &AppHandle<R>,
    settings: &MenuItem<R>,
) -> tauri::Result<Submenu<R>> {
    let name = app.package_info().name.as_str();

    let about = AboutMetadata {
        name: Some(name.to_owned()),
        version: Some(app.package_info().version.to_string()),
        // macOS puts the build number in parentheses after the version, unless it is empty.
        short_version: Some(String::new()),
        ..AboutMetadata::default()
    };

    let mut menu =
        SubmenuBuilder::new(app, name).about_with_text(format!("About {name}"), Some(about));

    if updates::has_address(app) {
        let item =
            MenuItemBuilder::with_id(CHECK_FOR_UPDATES, UpdateStep::Idle.label()).build(app)?;

        menu = menu.item(&item);
        app.manage(UpdateItem(item));
    }

    menu.separator()
        .item(settings)
        .separator()
        .services()
        .separator()
        .hide_with_text(format!("Hide {name}"))
        .hide_others()
        .show_all()
        .separator()
        .quit_with_text(format!("Quit {name}"))
        .build()
}

fn append_acknowledgements<R: Runtime>(app: &AppHandle<R>, help: &Submenu<R>) -> tauri::Result<()> {
    let item = MenuItemBuilder::with_id(SHOW_ACKNOWLEDGEMENTS, "Acknowledgements")
        .enabled(false)
        .build(app)?;

    help.append(&PredefinedMenuItem::separator(app)?)?;
    help.append(&item)?;
    app.manage(AcknowledgementsItem(item));

    Ok(())
}

/// Turns the item on in an app that has the file. The app of a developer has none, because only the build of the
/// bundle writes it. The menu exists before the app knows its resources, so this comes later.
pub fn enable_acknowledgements<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    let Some(item) = app.try_state::<AcknowledgementsItem<R>>() else {
        return Ok(());
    };

    item.0.set_enabled(find_notices(app)?.exists())
}

fn find_notices<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<PathBuf> {
    app.path().resolve(NOTICES_FILE, BaseDirectory::Resource)
}

fn show_acknowledgements<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    open_path(find_notices(app)?, None::<&str>).map_err(|error| tauri::Error::Anyhow(error.into()))
}

/// What the app does about its updates. The item tells it, and is off while a check runs.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum UpdateStep {
    Idle,
    Checking,
    Downloading,
    /// An update waits for a restart.
    Ready,
    /// The question about that restart is open.
    Asking,
}

impl UpdateStep {
    const fn label(self) -> &'static str {
        match self {
            Self::Idle => "Check for Updates…",
            Self::Checking => "Checking for Updates…",
            Self::Downloading => "Downloading Update…",
            Self::Ready | Self::Asking => "Restart to Update…",
        }
    }
}

pub fn show_update_step<R: Runtime>(app: &AppHandle<R>, step: UpdateStep) {
    let Some(item) = app.try_state::<UpdateItem<R>>() else {
        return;
    };

    let shown = item.0.set_text(step.label()).and_then(|()| {
        item.0
            .set_enabled(matches!(step, UpdateStep::Idle | UpdateStep::Ready))
    });

    if let Err(error) = shown {
        log::warn!("A menu item did not change: {error}");
    }
}

/// Writes the menu of the servers again. Command-1 to Command-9 open the first ones.
pub fn list_servers<R: Runtime>(app: &AppHandle<R>, servers: &[Server]) {
    let Some(menu) = app.try_state::<ServerMenu<R>>() else {
        return;
    };

    if let Err(error) = write_server_items(app, &menu.0, servers) {
        log::warn!("The menu of the servers did not change: {error}");
    }
}

fn write_server_items<R: Runtime>(
    app: &AppHandle<R>,
    menu: &Submenu<R>,
    servers: &[Server],
) -> tauri::Result<()> {
    while menu.remove_at(0)?.is_some() {}

    for (place, server) in servers.iter().enumerate() {
        let mut item =
            MenuItemBuilder::with_id(write_server_id(server), write_item_text(&server.name()));

        if let Some(shortcut) = write_server_shortcut(place) {
            item = item.accelerator(shortcut);
        }

        menu.append(&item.build(app)?)?;
    }

    Ok(())
}

fn write_server_id(server: &Server) -> String {
    format!("{OPEN_SERVER_PREFIX}{}", server.address)
}

/// Command-1 to Command-9, by the place of the server in the list.
fn write_server_shortcut(place: usize) -> Option<String> {
    let number = place + 1;

    (number <= 9).then(|| format!("CmdOrCtrl+{number}"))
}

fn build_show_servers<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<MenuItem<R>> {
    MenuItemBuilder::with_id(SHOW_SERVERS, "Show All Servers")
        .accelerator("CmdOrCtrl+O")
        .build(app)
}

fn build_add_server<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<MenuItem<R>> {
    MenuItemBuilder::with_id(ADD_SERVER, "Add Server…").build(app)
}

/// The menu of the servers over a board. Each item does the same as the one in the File menu. The server of the board
/// has the check mark.
pub fn build_server_menu<R: Runtime>(
    app: &AppHandle<R>,
    current: &Server,
) -> tauri::Result<Menu<R>> {
    let mut menu = MenuBuilder::new(app);

    for (place, server) in app.state::<Servers>().list().iter().enumerate() {
        let mut item =
            CheckMenuItemBuilder::with_id(write_server_id(server), write_item_text(&server.name()))
                .checked(server.id == current.id);

        if let Some(shortcut) = write_server_shortcut(place) {
            item = item.accelerator(shortcut);
        }

        menu = menu.item(&item.build(app)?);
    }

    menu.separator()
        .item(&build_add_server(app)?)
        .item(&build_show_servers(app)?)
        .build()
}

/// The text of an item reads one `&` as the mark of a key, and drops it.
fn write_item_text(name: &str) -> String {
    name.replace('&', "&&")
}

fn build_appearance_menu<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<Submenu<R>> {
    let menu = SubmenuBuilder::new(app, "Appearance").build()?;
    let mut items = Vec::new();

    for (appearance, id, title) in [
        (Appearance::System, SYSTEM_APPEARANCE, "System"),
        (Appearance::Light, LIGHT_APPEARANCE, "Light"),
        (Appearance::Dark, DARK_APPEARANCE, "Dark"),
    ] {
        let item = CheckMenuItemBuilder::with_id(id, title).build(app)?;

        menu.append(&item)?;
        items.push((appearance, item));
    }

    app.manage(AppearanceItems(items));

    Ok(menu)
}

/// Puts the check mark on the current appearance alone. macOS changes only the item of the press.
pub fn mark_appearance<R: Runtime>(app: &AppHandle<R>, current: Appearance) -> tauri::Result<()> {
    let Some(items) = app.try_state::<AppearanceItems<R>>() else {
        return Ok(());
    };

    items
        .0
        .iter()
        .try_for_each(|(appearance, item)| item.set_checked(*appearance == current))
}

/// Turns the items that need a board on or off, by the server whose board has the focus.
pub fn enable_board_items<R: Runtime>(app: &AppHandle<R>, server: Option<&Server>) {
    let (Some(items), Some(invitation)) = (
        app.try_state::<BoardItems<R>>(),
        app.try_state::<InvitationItem<R>>(),
    ) else {
        return;
    };

    let has_invitation = server.is_some_and(|server| !server.is_this_mac());

    let enabled = items
        .0
        .iter()
        .try_for_each(|item| item.set_enabled(server.is_some()))
        .and_then(|()| invitation.0.set_enabled(has_invitation));

    if let Err(error) = enabled {
        log::warn!("A menu item did not change: {error}");
    }
}

pub fn run_item(app: &AppHandle<Wry>, event: &MenuEvent) {
    let app = app.clone();

    let ran = match event.id().as_ref() {
        SHOW_SERVERS => {
            show_start(app, Start::Servers);

            Ok(())
        }
        ADD_SERVER => {
            show_start(app, Start::NewServer);

            Ok(())
        }
        RELOAD => {
            tauri::async_runtime::spawn(async move {
                if let Err(error) = reload(&app).await {
                    log::error!("The page did not load again: {error}");
                }
            });

            Ok(())
        }
        CHECK_FOR_UPDATES => {
            tauri::async_runtime::spawn(async move { updates::check(&app, Check::Asked).await });

            Ok(())
        }
        SHOW_ACKNOWLEDGEMENTS => show_acknowledgements(&app),
        SYSTEM_APPEARANCE => change_appearance(&app, Appearance::System),
        LIGHT_APPEARANCE => change_appearance(&app, Appearance::Light),
        DARK_APPEARANCE => change_appearance(&app, Appearance::Dark),
        id if id.starts_with(OPEN_SERVER_PREFIX) => {
            open_server(app, id);

            Ok(())
        }
        id => window::find_focused_board(&app).map_or(Ok(()), |(server, board)| {
            run_board_item(&server, &board, id)
        }),
    };

    if let Err(error) = ran {
        log::error!("The menu item {} failed: {error}", event.id().as_ref());
    }
}

fn show_start(app: AppHandle<Wry>, start: Start) {
    tauri::async_runtime::spawn(async move {
        if let Err(error) = start_page::show(&app, start).await {
            log::error!("The start page did not open: {error}");
        }
    });
}

fn open_server(app: AppHandle<Wry>, id: &str) {
    let Some(address) = id
        .strip_prefix(OPEN_SERVER_PREFIX)
        .and_then(|address| address.parse::<Url>().ok())
    else {
        return;
    };

    tauri::async_runtime::spawn(async move {
        if let Err(error) = start_page::open_server(&app, &address).await {
            log::error!("The server did not open: {error}");
        }
    });
}

async fn reload(app: &AppHandle<Wry>) -> tauri::Result<()> {
    if let Some((server, _)) = window::find_focused_board(app) {
        return opening::reload(app, &server).await;
    }

    window::find_start(app).map_or(Ok(()), |start| start.reload())
}

fn run_board_item(server: &Server, board: &WebviewWindow, id: &str) -> tauri::Result<()> {
    match id {
        OPEN_IN_BROWSER => board.url().map(|url| default_browser::open(&url)),
        COPY_LINK => Ok(clipboard::copy(&board.url()?)?),
        COPY_INVITATION_LINK => Ok(clipboard::copy(&server.address)?),
        ACTUAL_SIZE => change_zoom(board, &ZoomStep::ActualSize),
        ZOOM_IN => change_zoom(board, &ZoomStep::In),
        ZOOM_OUT => change_zoom(board, &ZoomStep::Out),
        id => board_menu::send_command(board, id),
    }
}

fn change_zoom(window: &WebviewWindow, step: &ZoomStep) -> tauri::Result<()> {
    zoom(window, step)?;
    window::update_title_bar_area(window);

    Ok(())
}

/// Gives the whole app another look: the windows, each page in them, the menu and the settings of the boards.
pub fn change_appearance<R: Runtime>(
    app: &AppHandle<R>,
    appearance: Appearance,
) -> tauri::Result<()> {
    appearance::apply(app, appearance);
    appearance::save(app, appearance);

    for (_, board) in window::find_boards(app) {
        window::update_appearance(&board, appearance);
    }

    mark_appearance(app, appearance)
}

#[cfg(test)]
mod tests {
    use super::{write_item_text, write_server_shortcut};

    #[test]
    fn keeps_each_sign_of_a_name() {
        assert_eq!(write_item_text("Design & Build"), "Design && Build");
    }

    #[test]
    fn has_a_shortcut_for_the_first_nine_servers() {
        let shortcuts = [0, 8, 9].map(write_server_shortcut);

        assert_eq!(
            shortcuts,
            [
                Some("CmdOrCtrl+1".to_owned()),
                Some("CmdOrCtrl+9".to_owned()),
                None
            ]
        );
    }
}
