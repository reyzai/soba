use objc2_web_kit::WKWebView;
use serde_json::Value;
use tauri::ipc::CapabilityBuilder;
use tauri::plugin::TauriPlugin;
use tauri::utils::config::WindowConfig;
use tauri::webview::{NewWindowResponse, PermissionResponse};
use tauri::window::{Effect, EffectState, EffectsBuilder};
use tauri::{
    AppHandle, Manager, Runtime, Url, Webview, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
    Window, Wry,
};

use crate::appearance::Appearance;
use crate::navigation::{BoardPage, NavigationPolicy, decide_policy};
use crate::page_zoom::PageZoom;
use crate::server::{Server, Servers};
use crate::window_frame::{Frame, center, fit};
use crate::{default_browser, opening, start_page, symbols};

/// The small window of the start page.
pub const START_LABEL: &str = "start";

/// The window of a board. The app saves its last place and size under this name.
const BOARD_LABEL: &str = "main";

/// The rights of a board page, and only at the exact origin of a server in the config. The page's title
/// bar can move the window, and zoom it on a double click. `WebKit` has no other way to do these from a
/// web page. It can also change the look of the app, to one of three, get the picture of a symbol, and
/// end or renew the session on its own server. No call names a server or gives a token to the page.
/// The pages in the frames get no right.
const BOARD_PERMISSIONS: [&str; 6] = [
    "core:window:allow-start-dragging",
    "core:window:allow-internal-toggle-maximize",
    "allow-draw-symbol",
    "allow-renew-session",
    "allow-set-appearance",
    "allow-sign-out",
];

pub fn find_start<R: Runtime>(app: &AppHandle<R>) -> Option<WebviewWindow<R>> {
    app.get_webview_window(START_LABEL)
}

/// The window of the board. It stays hidden, behind the start page, until the board loaded.
pub fn find_board<R: Runtime>(app: &AppHandle<R>) -> Option<WebviewWindow<R>> {
    app.get_webview_window(BOARD_LABEL)
}

/// Gives each board of the config its rights.
pub fn grant_board_permissions<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    let servers = app.state::<Servers>();

    let capability = servers.list().iter().fold(
        CapabilityBuilder::new("board")
            .local(false)
            .window(BOARD_LABEL),
        |capability, server| capability.remote(server.address.origin().ascii_serialization()),
    );

    app.add_capability(
        BOARD_PERMISSIONS
            .into_iter()
            .fold(capability, |capability, permission| {
                capability.permission(permission)
            }),
    )
}

/// Opens the window of the start page, and keeps it hidden. It stands in the middle of the display that
/// shows the board, or of the main one, and is no higher than that display.
pub fn open_start<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<WebviewWindow<R>> {
    let mut config = read_config(app, START_LABEL)?;

    config.height = start_page::find_height(app.state::<Servers>().list().len());

    let start = build(app, &config)?;

    if let Some(display) = find_board(app).and_then(|board| board.current_monitor().ok()?) {
        start.set_position(center(start.outer_size()?, *display.work_area()))?;
    }

    fit_to_displays(&start)?;

    Ok(start)
}

/// Loads a board in its window. A new one stays hidden, at the place and the size of the last time.
pub fn load_board<R: Runtime>(app: &AppHandle<R>, url: Url) -> tauri::Result<()> {
    app.state::<BoardPage>().load();

    if let Some(board) = find_board(app) {
        return board.navigate(url);
    }

    let mut config = read_config(app, BOARD_LABEL)?;

    config.url = WebviewUrl::External(url);

    let board = build(app, &config)?;

    fit_to_displays(&board)?;

    board.set_zoom(app.state::<PageZoom>().factor())
}

/// Shows the board that loaded, in place of the start page.
pub fn show_board<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    if let (Some(start), Some(board)) = (find_start(app), find_board(app)) {
        board.show()?;
        start.destroy()?;
    }

    Ok(())
}

/// Brings the open window to the front.
pub fn focus<R: Runtime>(app: &AppHandle<R>) {
    let Some(window) = find_start(app).or_else(|| find_board(app)) else {
        return;
    };

    let focused = window
        .show()
        .and_then(|()| window.unminimize())
        .and_then(|()| window.set_focus());

    if let Err(error) = focused {
        log::error!("The window did not come to the front: {error}");
    }
}

/// The last display can be gone or smaller now.
fn fit_to_displays<R: Runtime>(window: &WebviewWindow<R>) -> tauri::Result<()> {
    let frame = Frame {
        position: window.outer_position()?,
        size: window.outer_size()?,
    };

    let displays: Vec<_> = window
        .available_monitors()?
        .iter()
        .map(|display| *display.work_area())
        .collect();

    let fitted = fit(frame, &displays);

    if fitted.size != frame.size {
        window.set_size(fitted.size)?;
    }

    if fitted.position != frame.position {
        window.set_position(fitted.position)?;
    }

    Ok(())
}

fn read_config<R: Runtime>(app: &AppHandle<R>, label: &str) -> tauri::Result<WindowConfig> {
    app.config()
        .app
        .windows
        .iter()
        .find(|window| window.label == label)
        .cloned()
        .ok_or(tauri::Error::WindowNotFound)
}

/// Builds a window. The start page and the boards get the symbols, the version of the app and the size of
/// the title bar. A product page gets none of them, in a frame or alone in the window.
fn build<R: Runtime>(app: &AppHandle<R>, config: &WindowConfig) -> tauri::Result<WebviewWindow<R>> {
    let navigating = app.clone();
    let name = app.package_info().name.clone();

    // The config sets the place of the traffic lights on the window too. The builder sets it on the
    // web view alone, and the lights then jump back with each new title.
    WebviewWindowBuilder::from_config(app, config)?
        .title(&name)
        .initialization_script(write_page_script(
            &app.state::<Servers>(),
            &app.package_info().version.to_string(),
        ))
        .initialization_script_for_all_frames(write_call(
            include_str!("../scripts/apply-frame-rules.js"),
            "",
        ))
        .on_navigation(move |url| follow(&navigating, url))
        .on_new_window(|url, _| {
            default_browser::open(&url);

            NewWindowResponse::Deny
        })
        .on_permission_request(|_, _| PermissionResponse::Deny)
        // A page can start a download with no press of the person, and the board has none.
        .on_download(|_, _| false)
        .on_document_title_changed(move |window, title| {
            let title = if title.is_empty() { &name } else { &title };

            if let Err(error) = window.set_title(title) {
                log::warn!("The window did not take the title: {error}");
            }
        })
        .build()
}

/// Gives each new window what Tauri's config has no option for.
pub fn set_up_new_windows() -> TauriPlugin<Wry> {
    tauri::plugin::Builder::new("window-setup")
        .on_webview_ready(|webview| {
            let set_up = require_press_for_new_windows(&webview)
                .and_then(|()| add_material(&webview.window()));

            if let Err(error) = set_up {
                log::error!("The window is not set up: {error}");
            }
        })
        .build()
}

/// Lets a page open a window only after a press of the person. `WebKit` counts the press itself, so
/// no script can fake one. macOS asks for none by default.
#[expect(
    unsafe_code,
    reason = "Tauri and wry have no option for it, and WebKit has no safe binding to a web view's preferences"
)]
fn require_press_for_new_windows(webview: &Webview) -> tauri::Result<()> {
    webview.with_webview(|webview| {
        // SAFETY: Tauri runs this on the main thread, with the `WKWebView` of the open window.
        unsafe {
            let webview = &*webview.inner().cast::<WKWebView>();

            webview
                .configuration()
                .preferences()
                .setJavaScriptCanOpenWindowsAutomatically(false);
        }
    })
}

/// Writes the script that the start page and the boards run before their own code.
fn write_page_script(servers: &Servers, version: &str) -> String {
    format!(
        "if (!{}) {{ {} {} {} {} document.documentElement.dataset.appVersion = {}; }}",
        write_product_page_test(servers),
        write_call(include_str!("../scripts/describe-title-bar.js"), ""),
        write_call(
            include_str!("../scripts/forward-appearance.js"),
            "appearance => __TAURI_INTERNALS__.invoke('set_appearance', { appearance })",
        ),
        write_call(
            include_str!("../scripts/forward-session.js"),
            "(onAnswer, onFail) => __TAURI_INTERNALS__.invoke('renew_session').then(onAnswer, onFail), \
            (onAnswer, onFail) => __TAURI_INTERNALS__.invoke('sign_out').then(onAnswer, onFail)",
        ),
        write_call(
            include_str!("../scripts/add-symbols.js"),
            &format!(
                "{}, (name, onDraw) => __TAURI_INTERNALS__.invoke('draw_symbol', {{ name }}).then(onDraw)",
                Value::from(symbols::SYMBOL_RULE.as_str())
            ),
        ),
        Value::from(version),
    )
}

/// Writes the JavaScript expression that tells whether a page is one of the product.
fn write_product_page_test(servers: &Servers) -> String {
    let origins: Vec<String> = servers
        .list()
        .iter()
        .filter_map(Server::pages_address)
        .map(|address| address.origin().ascii_serialization())
        .collect();

    format!("{}.includes(location.origin)", Value::from(origins))
}

/// Writes a call of the one function that a script file exports. The web view runs a classic script,
/// which knows no `export`.
pub fn write_call(module: &str, argument: &str) -> String {
    let function = module.replacen("export ", "", 1);

    format!("({function})({argument});")
}

/// The sidebar material of macOS. It takes a trace of the colour behind the window, where Liquid Glass
/// takes the whole colour. The system makes it solid when the person reduces transparency.
fn add_material(window: &Window) -> tauri::Result<()> {
    let material = EffectsBuilder::new()
        .effect(Effect::Sidebar)
        .state(EffectState::FollowsWindowActiveState)
        .build();

    window.set_effects(material)
}

/// Gives the page what its title bar area depends on: the zoom of the page, and whether the window
/// fills the screen, where the traffic lights hide.
pub fn update_title_bar_area<R: Runtime>(window: &WebviewWindow<R>) {
    let zoom = window.state::<PageZoom>().factor();

    let updated = window.is_fullscreen().and_then(|is_full_screen| {
        window.eval(format!(
            "document.documentElement.dataset.pageZoom = '{zoom}';
            document.documentElement.toggleAttribute('data-full-screen', {is_full_screen});"
        ))
    });

    if let Err(error) = updated {
        log::warn!("The title bar area did not change: {error}");
    }
}

/// Tells the settings of the board which look the app has.
pub fn update_appearance<R: Runtime>(window: &WebviewWindow<R>, appearance: Appearance) {
    let updated = serde_json::to_value(appearance)
        .map_err(tauri::Error::from)
        .and_then(|appearance| {
            window.eval(write_call(
                include_str!("../scripts/write-appearance.js"),
                &appearance.to_string(),
            ))
        });

    if let Err(error) = updated {
        log::warn!("The board did not take the appearance: {error}");
    }
}

/// Tells the open board that the server no longer knows the person.
pub fn tell_session_end<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    find_board(app).map_or(Ok(()), |board| {
        board.eval(write_call(
            include_str!("../scripts/send-session-end.js"),
            "",
        ))
    })
}

/// Answers whether the web view follows the URL.
fn follow<R: Runtime>(app: &AppHandle<R>, url: &Url) -> bool {
    let start_page = start_page::find_address(app);
    let policy = decide_policy(url, &start_page, &app.state::<Servers>());

    if policy == NavigationPolicy::Cancel {
        log::warn!(
            "The app refused a navigation to {}",
            url.origin().ascii_serialization()
        );
    }

    if policy == NavigationPolicy::SignIn {
        let app = app.clone();

        // A new navigation inside this callback would end in the refused one.
        tauri::async_runtime::spawn(async move {
            if let Err(error) = opening::check_sign_in(&app).await {
                log::error!("The start page did not open for a sign-in: {error}");
            }
        });
    }

    policy == NavigationPolicy::Allow
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::{BOARD_PERMISSIONS, write_page_script};

    #[test]
    fn calls_only_the_commands_that_a_board_may_call() {
        let servers = serde_json::from_value(json!({ "servers": [] })).expect("reads the servers");
        let script = write_page_script(&servers, "1.0.0");

        let mut calls: Vec<String> = script
            .split("invoke('")
            .skip(1)
            .filter_map(|call| call.split('\'').next())
            .map(|command| format!("allow-{}", command.replace('_', "-")))
            .collect();

        calls.sort();

        assert_eq!(calls, BOARD_PERMISSIONS[2..]);
    }
}
