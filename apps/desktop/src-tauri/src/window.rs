use std::sync::{Mutex, PoisonError};
use std::time::Duration;

use objc2_web_kit::WKWebView;
use semver::Version;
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
use tokio::sync::oneshot;
use tokio::time::timeout;
use uuid::Uuid;

use crate::agent_runs::AgentRun;
use crate::appearance::Appearance;
use crate::navigation::{BoardPages, NavigationPolicy, decide_policy, is_start_page};
use crate::page_zoom::PageZoom;
use crate::server::Server;
use crate::server_list::Servers;
use crate::server_menu::{self, MenuAddress};
#[cfg(test)]
use crate::test_app::{BoardScripts, UnsentText};
use crate::window_frame::{Frame, center, fit};
use crate::{agent_plugin, default_browser, last_view, opening, press, start_page, symbols};

/// The small window of the start page.
pub const START_LABEL: &str = "start";

/// The entry of the config that each board window starts from. It is no label of a window.
const BOARD_TEMPLATE: &str = "board";

const BOARD_LABEL_PREFIX: &str = "board-";

/// A page answers at once, unless its code hangs.
const PAGE_ANSWER_TIME: Duration = Duration::from_secs(1);

/// The rights of a board page, and only at the exact origin of its own server. The page's title
/// bar can move the window, and zoom it on a double click. `WebKit` has no other way to do these from a
/// web page. It can also change the look of the app, to one of three, get the picture of a symbol, end or
/// renew the session on its own server, and restart the app into the update that the app checked. It can read
/// which agents have the plugin, and install or remove it after a press of the person. It can read the runs of the
/// agents for its own server, stop one, and start one after a press. It can open and close its painter. No call names a server, an update, a plugin, a
/// folder or a program, or gives a token to the page. The pages in the frames get no right.
///
/// The menu of the servers needs no right here, because `server_menu.rs` takes the request with a new window.
const BOARD_PERMISSIONS: [&str; 17] = [
    "core:window:allow-start-dragging",
    "core:window:allow-internal-toggle-maximize",
    "allow-change-agent-run",
    "allow-change-painter",
    "allow-claim-agent-runs",
    "allow-draw-symbol",
    "allow-get-agent-runs",
    "allow-get-agents",
    "allow-get-run-agents",
    "allow-install-plugin",
    "allow-open-agent-access",
    "allow-remove-plugin",
    "allow-renew-session",
    "allow-restart-to-update",
    "allow-set-appearance",
    "allow-sign-out",
    "allow-start-agent-runs",
];

/// The agents that a board can name. A board of a later version can know more of them, and shows only these.
const AGENTS: &str = "udon claudeCode codex";

pub fn find_start<R: Runtime>(app: &AppHandle<R>) -> Option<WebviewWindow<R>> {
    app.get_webview_window(START_LABEL)
}

/// The windows of the boards, with their servers: the open one, and a hidden one whose board still loads.
pub fn find_boards<R: Runtime>(app: &AppHandle<R>) -> Vec<(Server, WebviewWindow<R>)> {
    app.state::<Servers>()
        .list()
        .into_iter()
        .filter_map(|server| {
            let board = find_board(app, &server)?;

            Some((server, board))
        })
        .collect()
}

pub fn find_board<R: Runtime>(app: &AppHandle<R>, server: &Server) -> Option<WebviewWindow<R>> {
    let label = write_label(server.id);

    app.get_webview_window(&label)
        .filter(|_| app.state::<BoardPages>().is_open(&label))
}

/// The server and the window of a label. The start page has none.
pub fn find_labelled_board<R: Runtime>(
    app: &AppHandle<R>,
    label: &str,
) -> Option<(Server, WebviewWindow<R>)> {
    find_boards(app)
        .into_iter()
        .find(|(_, board)| board.label() == label)
}

/// The board that has the focus. The menu bar belongs to it.
pub fn find_focused_board<R: Runtime>(app: &AppHandle<R>) -> Option<(Server, WebviewWindow<R>)> {
    find_boards(app)
        .into_iter()
        .find(|(_, board)| board.is_focused().unwrap_or(false))
}

/// The window that the person uses, or used last. A sheet of the app itself stands on it.
pub fn find_front<R: Runtime>(app: &AppHandle<R>) -> Option<WebviewWindow<R>> {
    find_focused_board(app)
        .map(|(_, board)| board)
        .or_else(|| find_start(app).filter(|start| start.is_visible().unwrap_or(false)))
        .or_else(|| find_open_board(app).map(|(_, board)| board))
}

/// The board that the person sees. During a switch in full screen there are two for a moment, and the one that the
/// person used last counts.
pub fn find_open_board<R: Runtime>(app: &AppHandle<R>) -> Option<(Server, WebviewWindow<R>)> {
    let last = last_view::read_server(app);

    find_boards(app)
        .into_iter()
        .filter(|(_, board)| app.state::<BoardPages>().is_shown(board.label()))
        .max_by_key(|(server, _)| Some(&server.address) == last.as_ref())
}

/// The label of the board window of a server.
fn write_label(id: Uuid) -> String {
    format!("{BOARD_LABEL_PREFIX}{}", id.simple())
}

/// The name under which the app saves the frame of a window. The boards share one, because they take turns in one place.
pub fn name_frame(label: &str) -> &str {
    if label.starts_with(BOARD_LABEL_PREFIX) {
        BOARD_TEMPLATE
    } else {
        label
    }
}

/// Gives the board of a server its rights: in its own window, and at its own origin.
///
/// # Errors
///
/// Fails when the address does not name one host. As a pattern, it would give the rights to every host that fits.
pub fn grant_board_permissions<R: Runtime>(
    app: &AppHandle<R>,
    server: &Server,
) -> tauri::Result<()> {
    let origin = server
        .board_origin()
        .ok_or(tauri::Error::InvalidWebviewUrl(
            "the address of a server names one host",
        ))?;

    let label = write_label(server.id);

    let capability = CapabilityBuilder::new(&label)
        .local(false)
        .window(&label)
        .remote(origin);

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

    let start = build(app, &config, None)?;

    if let Some((_, board)) = find_open_board(app) {
        center_on_display_of(&start, &board)?;
    }

    fit_to_displays(&start)?;

    Ok(start)
}

/// Puts a window in the middle of the display that shows another one.
pub fn center_on_display_of<R: Runtime>(
    window: &WebviewWindow<R>,
    other: &WebviewWindow<R>,
) -> tauri::Result<()> {
    other.current_monitor()?.map_or(Ok(()), |display| {
        window.set_position(center(window.outer_size()?, *display.work_area()))
    })
}

/// Gives the window of a server the name of the server. The menu bar shows it.
pub fn write_titles<R: Runtime>(app: &AppHandle<R>) {
    for (server, board) in find_boards(app) {
        if let Err(error) = board.set_title(&server.name()) {
            log::warn!("The window did not take the name of its server: {error}");
        }
    }
}

/// Gives the start window the height for a number of servers.
pub fn fit_start<R: Runtime>(app: &AppHandle<R>, servers: usize) {
    let Some(start) = find_start(app) else {
        return;
    };

    let fitted = start
        .scale_factor()
        .and_then(|scale| {
            let mut size = start.inner_size()?.to_logical::<f64>(scale);

            size.height = start_page::find_height(servers);

            start.set_size(size)
        })
        .and_then(|()| fit_to_displays(&start));

    if let Err(error) = fitted {
        log::warn!("The start window did not change its height: {error}");
    }
}

/// Opens the window of a server with no page yet, so it can get its cookies first. It stays hidden, at the
/// place and the size of the last board. A board of another server that still loads closes.
pub fn open_board<R: Runtime>(
    app: &AppHandle<R>,
    server: &Server,
) -> tauri::Result<WebviewWindow<R>> {
    let label = write_label(server.id);
    let open = find_board(app, server);

    close_hidden_boards(app, |hidden| hidden.address != server.address);
    app.state::<BoardPages>().load(&label);

    if let Some(board) = open {
        return Ok(board);
    }

    let config = write_board_config(read_config(app, BOARD_TEMPLATE)?, server.id)?;
    let board = build(app, &config, Some(server))?;

    fit_to_displays(&board)?;
    board.set_zoom(app.state::<PageZoom>().factor(&config.label))?;

    Ok(board)
}

/// The config of the window of a server. Its data store keeps the cookies and the storage away from every other
/// server.
fn write_board_config(template: WindowConfig, id: Uuid) -> tauri::Result<WindowConfig> {
    Ok(WindowConfig {
        label: write_label(id),
        url: WebviewUrl::External("about:blank".parse().map_err(tauri::Error::InvalidUrl)?),
        data_store_identifier: Some(id.into_bytes()),
        ..template
    })
}

/// Shows the board that loaded, in place of the start page.
pub fn show_board<R: Runtime>(board: &WebviewWindow<R>) -> tauri::Result<()> {
    board.show()?;
    board.state::<BoardPages>().show(board.label());

    close_start(board.app_handle())
}

pub fn close_start<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    find_start(app).map_or(Ok(()), |start| start.destroy())
}

/// Brings the board of a server to the front in place of the start page, or answers with `false` when it is
/// not open. A window that shows another page loads its board again. Every other board closes.
pub fn return_to_board<R: Runtime>(app: &AppHandle<R>, server: &Server) -> tauri::Result<bool> {
    let Some(board) =
        find_board(app, server).filter(|board| app.state::<BoardPages>().is_shown(board.label()))
    else {
        return Ok(false);
    };

    restore_board(server, &board)?;
    focus_window(&board)?;
    close_other_boards(&board);
    close_start(app)?;

    Ok(true)
}

/// Loads the board in its window again when another page is there. An open board stays as it is.
pub fn restore_board<R: Runtime>(server: &Server, board: &WebviewWindow<R>) -> tauri::Result<()> {
    if board.url().is_ok_and(|url| server.is_board(&url)) {
        return Ok(());
    }

    board.navigate(last_view::find_board(board.app_handle(), server))
}

/// Shows a view in the open board of a server. Without one, it does nothing.
pub fn open_view<R: Runtime>(app: &AppHandle<R>, server: &Server, view: &Url) -> tauri::Result<()> {
    find_board(app, server).map_or(Ok(()), |board| {
        let script = write_call(
            include_str!("../scripts/open-view.js"),
            &Value::from(view.as_str()).to_string(),
        );

        run_script(&board, script)
    })
}

fn run_script<R: Runtime>(board: &WebviewWindow<R>, script: String) -> tauri::Result<()> {
    // The web views of the tests run no script.
    #[cfg(test)]
    board.state::<BoardScripts>().keep(&script);

    board.eval(script)
}

/// Closes the boards that still load. Without the start page, they would keep the app open and hidden.
pub fn close_loading_boards<R: Runtime>(app: &AppHandle<R>) {
    close_hidden_boards(app, |_| true);
}

/// Leaves a board as the only one.
pub fn close_other_boards<R: Runtime>(board: &WebviewWindow<R>) {
    for (_, other) in find_boards(board.app_handle()) {
        if other.label() != board.label() {
            close(&other);
        }
    }
}

fn close_hidden_boards<R: Runtime>(app: &AppHandle<R>, matches: impl Fn(&Server) -> bool) {
    for (server, board) in find_boards(app) {
        if !app.state::<BoardPages>().is_shown(board.label()) && matches(&server) {
            close(&board);
        }
    }
}

pub fn close_board<R: Runtime>(app: &AppHandle<R>, server: &Url) {
    for (open, board) in find_boards(app) {
        if open.address == *server {
            close(&board);
        }
    }
}

fn close<R: Runtime>(board: &WebviewWindow<R>) {
    board.state::<BoardPages>().close(board.label());

    if let Err(error) = board.destroy() {
        log::error!("A window did not close: {error}");
    }
}

/// Brings the open window to the front.
pub fn focus<R: Runtime>(app: &AppHandle<R>) {
    let Some(window) = find_front(app).or_else(|| find_start(app)) else {
        return;
    };

    if let Err(error) = focus_window(&window) {
        log::error!("The window did not come to the front: {error}");
    }
}

pub fn focus_window<R: Runtime>(window: &WebviewWindow<R>) -> tauri::Result<()> {
    window.show()?;
    window.unminimize()?;

    window.set_focus()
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
///
/// A board window belongs to one server, and shows nothing else. Its title is the name of the server. The window hides
/// it, and the Window menu and Mission Control show it.
fn build<R: Runtime>(
    app: &AppHandle<R>,
    config: &WindowConfig,
    server: Option<&Server>,
) -> tauri::Result<WebviewWindow<R>> {
    let navigating = app.clone();
    let own_server = server.cloned();
    let label = config.label.clone();
    let menu_address = MenuAddress::new();
    let script = write_page_script(server, &app.package_info().version, &menu_address);
    let asking = app.clone();
    let title = server.map_or_else(|| app.package_info().name.clone(), Server::name);

    // The config sets the place of the traffic lights on the window too. The builder sets it on the
    // web view alone, and the lights then jump back with each new title.
    WebviewWindowBuilder::from_config(app, config)?
        .title(title)
        .initialization_script(script)
        .initialization_script_for_all_frames(write_call(
            include_str!("../scripts/apply-frame-rules.js"),
            "",
        ))
        .on_navigation(move |url| follow(&navigating, own_server.as_ref(), url))
        .on_new_window(move |url, _| {
            let place = menu_address.read_place(&url);
            let app = asking.clone();
            let window = label.clone();

            press::run_after_press(&asking, &label, move || {
                if let Some(place) = place {
                    server_menu::show(&app, &window, place);
                } else {
                    default_browser::open(&url);
                }
            });

            NewWindowResponse::Deny
        })
        .on_permission_request(|_, _| PermissionResponse::Deny)
        // A page can start a download with no press of the person, and the board has none.
        .on_download(|_, _| false)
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

/// Lets a page ask for a window only after a press of the person. macOS asks for none by default. `WebKit` also takes a
/// script of the app for a press, so `press.rs` decides.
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
fn write_page_script(
    server: Option<&Server>,
    version: &Version,
    menu_address: &MenuAddress,
) -> String {
    let pages = server
        .and_then(Server::pages_address)
        .map(|pages| pages.origin().ascii_serialization());

    // The start page has no settings, and lists the servers itself. A board shows the agents in its settings only with
    // the command, and offers the menu of the servers only with its mark.
    let board = server.map_or_else(String::new, |_| {
        let script = write_call(
            include_str!("../scripts/forward-agents.js"),
            "(onAnswer, onFail) => __TAURI_INTERNALS__.invoke('get_agents').then(onAnswer, onFail), \
            (agent, onAnswer, onFail) => __TAURI_INTERNALS__.invoke('install_plugin', { agent }).then(onAnswer, onFail), \
            (agent, onAnswer, onFail) => __TAURI_INTERNALS__.invoke('remove_plugin', { agent }).then(onAnswer, onFail)",
        );

        let runs = write_call(
            include_str!("../scripts/forward-agent-runs.js"),
            "{ \
            changeRun: ({ runId, action }, onAnswer, onFail) => __TAURI_INTERNALS__.invoke('change_agent_run', { runId, action }).then(onAnswer, onFail), \
            claimRuns: ({ agents, text }, onAnswer, onFail) => __TAURI_INTERNALS__.invoke('claim_agent_runs', { agents, text }).then(onAnswer, onFail), \
            getRunAgents: (onAnswer, onFail) => __TAURI_INTERNALS__.invoke('get_run_agents').then(onAnswer, onFail), \
            getRuns: (onAnswer, onFail) => __TAURI_INTERNALS__.invoke('get_agent_runs').then(onAnswer, onFail), \
            openAccess: project => __TAURI_INTERNALS__.invoke('open_agent_access', { project }), \
            startRuns: ({ claim, thread }, onAnswer, onFail) => __TAURI_INTERNALS__.invoke('start_agent_runs', { claim, thread }).then(onAnswer, onFail) \
            }",
        );

        let painter = write_call(
            include_str!("../scripts/forward-painter.js"),
            "isOpen => __TAURI_INTERNALS__.invoke('change_painter', { isOpen })",
        );

        let command = Value::from(agent_plugin::format_server_command(version));

        // The page has not run yet, so this is the function of the web view itself.
        let menu = write_call(
            include_str!("../scripts/forward-server-menu.js"),
            &format!(
                "(open => ({{ x, y }}) => open(`${{{}}}&x=${{x}}&y=${{y}}`))(globalThis.open.bind(globalThis))",
                Value::from(menu_address.write())
            ),
        );

        format!(
            "{script} {runs} document.documentElement.dataset.agentRuns = ''; \
            document.documentElement.dataset.agents = '{AGENTS}'; \
            document.documentElement.dataset.agentServerCommand = {command}; \
            {painter} document.documentElement.dataset.painter = ''; \
            {menu} document.documentElement.dataset.serverMenu = '';"
        )
    });

    format!(
        "if (location.origin !== {}) {{ {} {} {} {} {} {} document.documentElement.dataset.appVersion = {}; }}",
        Value::from(pages),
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
            include_str!("../scripts/forward-restart.js"),
            "(onAnswer, onFail) => __TAURI_INTERNALS__.invoke('restart_to_update').then(onAnswer, onFail)",
        ),
        write_call(
            include_str!("../scripts/add-symbols.js"),
            &format!(
                "{}, (name, onDraw) => __TAURI_INTERNALS__.invoke('draw_symbol', {{ name }}).then(onDraw)",
                Value::from(symbols::SYMBOL_RULE.as_str())
            ),
        ),
        board,
        Value::from(version.to_string()),
    )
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
    let zoom = window.state::<PageZoom>().factor(window.label());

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

/// Tells the board which version a restart installs, or that there is none.
pub fn update_ready_version<R: Runtime>(board: &WebviewWindow<R>, version: Option<&str>) {
    let script = write_call(
        include_str!("../scripts/write-ready-version.js"),
        &Value::from(version).to_string(),
    );

    if let Err(error) = run_script(board, script) {
        log::warn!("The board did not take the version of the update: {error}");
    }
}

/// Gives the board of a server the runs of its agents, when it is open.
pub fn send_agent_runs<R: Runtime>(app: &AppHandle<R>, server: Uuid, runs: &[AgentRun]) {
    let Some(board) = app.get_webview_window(&write_label(server)) else {
        return;
    };

    let sent = serde_json::to_string(runs)
        .map_err(tauri::Error::from)
        .and_then(|runs| {
            let script = write_call(include_str!("../scripts/send-agent-runs.js"), &runs);

            run_script(&board, script)
        });

    if let Err(error) = sent {
        log::warn!("The board did not take the runs: {error}");
    }
}

/// The open board, when it holds a comment or another text that the person did not send.
pub async fn find_unsent_text<R: Runtime>(
    app: &AppHandle<R>,
) -> Option<(Server, WebviewWindow<R>)> {
    let (server, board) = find_open_board(app)?;

    has_unsent_text(&board).await.then_some((server, board))
}

/// A page that gives no answer in time could hold a text too.
async fn has_unsent_text<R: Runtime>(board: &WebviewWindow<R>) -> bool {
    // The web views of the tests give no answer.
    #[cfg(test)]
    if let Some(unsent) = board.try_state::<UnsentText>() {
        return unsent.is_in(board.label());
    }

    let (answer, answered) = oneshot::channel();
    let answer = Mutex::new(Some(answer));

    let asked = board.eval_with_callback(
        write_call(include_str!("../scripts/ask-to-leave.js"), ""),
        move |may_leave| {
            let answer = answer.lock().unwrap_or_else(PoisonError::into_inner).take();

            if let Some(answer) = answer {
                let _ = answer.send(may_leave);
            }
        },
    );

    if let Err(error) = asked {
        log::warn!("The board did not say whether it holds a text: {error}");
    }

    // The answer is the JSON of a boolean.
    !matches!(timeout(PAGE_ANSWER_TIME, answered).await, Ok(Ok(may_leave)) if may_leave == "true")
}

/// Tells the open board of a server that the server no longer knows the person.
pub fn tell_session_end<R: Runtime>(app: &AppHandle<R>, server: &Server) -> tauri::Result<()> {
    find_board(app, server).map_or(Ok(()), |board| {
        board.eval(write_call(
            include_str!("../scripts/send-session-end.js"),
            "",
        ))
    })
}

/// Answers whether the web view follows the URL. The window of the start page has no server.
fn follow<R: Runtime>(app: &AppHandle<R>, server: Option<&Server>, url: &Url) -> bool {
    let Some(server) = server else {
        return is_start_page(url, &start_page::find_address(app));
    };

    let policy = decide_policy(url, server);

    if policy == NavigationPolicy::Cancel {
        log::warn!(
            "The app refused a navigation to {}",
            url.origin().ascii_serialization()
        );
    }

    if policy == NavigationPolicy::SignIn {
        let app = app.clone();
        let server = server.clone();

        // A new navigation inside this callback would end in the refused one.
        tauri::async_runtime::spawn(async move {
            if let Err(error) = opening::check_sign_in(&app, &server).await {
                log::error!("The start page did not open for a sign-in: {error}");
            }
        });
    }

    policy == NavigationPolicy::Allow
}

#[cfg(test)]
mod tests {
    use tauri::utils::config::WindowConfig;
    use uuid::Uuid;

    use semver::Version;

    use super::{
        AGENTS, BOARD_PERMISSIONS, START_LABEL, name_frame, write_board_config, write_label,
        write_page_script,
    };
    use crate::access_token::tests::protect;
    use crate::agents::Agent;
    use crate::server_menu::MenuAddress;

    #[test]
    fn gives_each_server_a_data_store_of_its_own() {
        let ids = [(); 2].map(|()| Uuid::new_v4());

        let stores = ids.map(|id| {
            write_board_config(WindowConfig::default(), id)
                .expect("writes the config")
                .data_store_identifier
        });

        assert_eq!(stores, ids.map(|id| Some(id.into_bytes())));
    }

    #[test]
    fn saves_one_frame_for_the_boards_of_all_servers() {
        let [first, second] = [(); 2].map(|()| write_label(Uuid::new_v4()));

        assert_eq!(name_frame(&first), name_frame(&second));
        assert_ne!(name_frame(&first), name_frame(START_LABEL));
    }

    #[test]
    fn gives_a_board_the_server_command_of_its_own_version() {
        let server = protect("https://design.example.com");
        let script = write_page_script(Some(&server), &Version::new(1, 2, 3), &MenuAddress::new());

        assert!(script.contains("exec npx -y @reyzai/soba@1.2.3 mcp"));
    }

    #[test]
    fn tells_a_board_only_agents_that_it_can_change() {
        for agent in AGENTS.split(' ') {
            serde_json::from_value::<Agent>(agent.into()).expect("names an agent");
        }
    }

    #[test]
    fn gives_the_key_of_the_server_menu_to_a_board_alone() {
        let server = protect("https://design.example.com");
        let version = Version::new(1, 0, 0);
        let address = MenuAddress::new();

        let has_key =
            |server| write_page_script(server, &version, &address).contains(&address.write());

        assert!(has_key(Some(&server)));
        assert!(!has_key(None));
    }

    #[test]
    fn calls_only_the_commands_that_a_board_may_call() {
        let server = protect("https://design.example.com");
        let script = write_page_script(Some(&server), &Version::new(1, 0, 0), &MenuAddress::new());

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
