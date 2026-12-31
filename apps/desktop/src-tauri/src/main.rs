mod access_cookies;
mod access_metadata;
mod access_token;
mod agent_access;
mod agent_lists;
mod agent_plugin;
mod agent_program;
mod agent_run;
mod agent_runs;
mod agent_settings;
mod agent_socket;
mod agents;
mod app_menu;
mod appearance;
mod board_menu;
mod checkout;
mod clipboard;
mod closing;
mod cloudflared;
mod commands;
mod credentials;
mod deep_link;
mod default_browser;
mod folder;
mod inbox;
mod keychain_item;
mod last_view;
mod mention;
mod native_window;
mod navigation;
mod new_server;
mod notification;
mod open_error;
mod opening;
mod page_picture;
mod page_question;
mod page_zoom;
mod painter;
mod press;
mod project_folder;
mod removal;
mod renewal_question;
mod second_copy;
mod server;
mod server_check;
mod server_file;
mod server_list;
mod server_menu;
mod server_switch;
mod session;
mod sheet;
mod sign_in;
#[cfg(test)]
mod stand_in;
mod start_page;
mod switch_rows;
mod symbols;
#[cfg(test)]
mod test_app;
mod thread_answer;
mod udon;
mod update_schedule;
mod update_sheets;
mod updates;
mod window;
mod window_frame;

use tauri::webview::PageLoadEvent;
use tauri::{
    AppHandle, Builder, Context, Manager, RunEvent, Runtime, Url, Webview, Window, WindowEvent,
};
use tauri_plugin_log::log::LevelFilter;
use tauri_plugin_window_state::StateFlags;

use crate::agent_program::{Programs, list_folders};
use crate::agent_runs::AgentRuns;
use crate::agents::Agents;
use crate::credentials::SignOuts;
use crate::navigation::{BoardPages, OngoingNavigation};
use crate::new_server::{CheckedServer, NewServer};
use crate::opening::{BoardReturns, SignInChecks};
use crate::page_question::PageQuestions;
use crate::page_zoom::PageZoom;
use crate::press::{ButtonWatch, LastPress};
use crate::second_copy::SavedLink;
use crate::server_list::Servers;
use crate::server_menu::OpenServerMenu;
use crate::sign_in::RunningSignIn;
use crate::start_page::CurrentStart;
use crate::updates::Updates;

fn main() -> tauri::Result<()> {
    let mut app = add_commands(tauri::Builder::default())
        .plugin(
            tauri_plugin_log::Builder::new()
                .level(LevelFilter::Info)
                .build(),
        )
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(
            tauri_plugin_window_state::Builder::new()
                .with_state_flags(StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED)
                .with_denylist(&[window::START_LABEL])
                .map_label(window::name_frame)
                .build(),
        )
        .plugin(window::set_up_new_windows())
        .menu(app_menu::build)
        .on_menu_event(|app, event| {
            press::use_up(app);
            app_menu::run_item(app, &event);
        })
        .on_window_event(follow_window)
        .on_page_load(|webview, load| match load.event() {
            PageLoadEvent::Started => commit_load(webview, load.url()),
            PageLoadEvent::Finished => finish_load(webview, load.url()),
        })
        .setup(|app| {
            let app = app.handle().clone();

            if !second_copy::is_beside_another(&app) {
                return start(&app);
            }

            tauri::async_runtime::spawn(async move {
                second_copy::wait_for_link(&app).await;

                if let Err(error) = app.run_on_main_thread({
                    let app = app.clone();

                    move || start_late(&app)
                }) {
                    log::error!("The app did not start: {error}");
                }
            });

            Ok(())
        })
        .build(read_context())?;

    app.wry_plugin(ButtonWatch(app.handle().clone()));

    app.run(|app, event| match event {
        RunEvent::MainEventsCleared => press::watch(app),
        RunEvent::Opened { urls } => {
            if let Some(link) = urls.into_iter().next() {
                follow_link(app, link);
            }
        }
        // A quit of macOS sends no `ExitRequested`. The windows are still there now.
        RunEvent::Exit => {
            // A second copy can end before it read the servers.
            if app.try_state::<Servers>().is_some() {
                last_view::save_open(app);
                tauri::async_runtime::block_on(agent_runs::stop_all(app));
            }

            tauri::async_runtime::block_on(app.state::<RunningSignIn>().cancel_any());
        }
        _ => {}
    });

    Ok(())
}

fn start<R: Runtime>(app: &AppHandle<R>) -> Result<(), Box<dyn std::error::Error>> {
    // A second copy would delete the files of a sign-in that runs in the first one, and would not know of its
    // sign-outs. So it ends here, before it reads or writes a file of the app.
    app.plugin(tauri_plugin_single_instance::init(|app, _, _| {
        answer_second_copy(app);
    }))?;

    let home = app.path().home_dir()?;

    app.manage(Agents::new(
        &home,
        Programs::new(list_folders(&home)),
        app.package_info().version.clone(),
    ));

    prepare(app)?;

    if let Err(error) = cloudflared::delete_files(app) {
        log::error!("The files of an earlier sign-in are still there: {error}");
    }

    let appearance = appearance::read(app);

    appearance::apply(app, appearance);
    app_menu::mark_appearance(app, appearance)?;
    app_menu::enable_acknowledgements(app)?;
    updates::start(app)?;
    inbox::watch(app);
    agent_socket::start(app);
    app_menu::list_servers(app, &app.state::<Servers>().list());
    start_page::launch(app)?;

    if let Some(link) = deep_link::take_waiting(app) {
        follow_link(app, link);
    }

    let app = app.clone();

    tauri::async_runtime::spawn(async move { removal::finish_all(&app).await });

    Ok(())
}

/// Starts a copy that had another one beside it. That one can be gone by now, as after an update.
fn start_late<R: Runtime>(app: &AppHandle<R>) {
    if let Err(error) = start(app) {
        log::error!("The app did not start: {error}");
        app.exit(1);
    }
}

/// Opens the link that a person pressed in another app. It can come before the app started.
fn follow_link<R: Runtime>(app: &AppHandle<R>, link: Url) {
    if app.try_state::<Servers>().is_none() {
        deep_link::save_waiting(app, &link);
        app.state::<SavedLink>().note();

        return;
    }

    let app = app.clone();

    tauri::async_runtime::spawn(async move {
        if let Err(error) = deep_link::open(&app, &link).await {
            log::error!("The link did not open: {error}");
        }
    });
}

/// Comes to the front in place of a second copy that ended, with the link that macOS gave to that one.
fn answer_second_copy<R: Runtime>(app: &AppHandle<R>) {
    window::focus(app);

    if let Some(link) = deep_link::take_waiting(app) {
        follow_link(app, link);
    }
}

/// The config, the icons and the access list of the build. The macro embeds a symbol, so it stands
/// only here.
fn read_context<R: Runtime>() -> Context<R> {
    tauri::generate_context!()
}

fn add_commands<R: Runtime>(builder: Builder<R>) -> Builder<R> {
    builder
        .invoke_handler(tauri::generate_handler![
            commands::add_server,
            commands::cancel_sign_in,
            commands::change_agent_run,
            commands::change_painter,
            commands::check_address,
            commands::check_server,
            commands::claim_agent_runs,
            commands::copy_invitation_link,
            commands::draw_symbol,
            commands::get_agent_runs,
            commands::get_agents,
            commands::get_run_agents,
            commands::get_start,
            commands::install_plugin,
            commands::move_server,
            commands::open_agent_access,
            commands::open_board,
            commands::remove_plugin,
            commands::remove_server,
            commands::rename_server,
            commands::renew_session,
            commands::restart_to_update,
            commands::set_appearance,
            commands::sign_in,
            commands::sign_out,
            commands::start_agent_runs,
        ])
        .manage(CheckedServer::default())
        .manage(CurrentStart::default())
        .manage(LastPress::default())
        .manage(NewServer::default())
        .manage(SignOuts::default())
        .manage(BoardPages::default())
        .manage(BoardReturns::default())
        .manage(OngoingNavigation::default())
        .manage(OpenServerMenu::default())
        .manage(PageQuestions::default())
        .manage(PageZoom::default())
        .manage(RunningSignIn::default())
        .manage(SavedLink::default())
        .manage(SignInChecks::default())
        .manage(Updates::default())
}

/// Reads the saved servers, and gives each board its rights.
fn prepare<R: Runtime>(app: &AppHandle<R>) -> Result<(), Box<dyn std::error::Error>> {
    let servers = Servers::read(app)?;

    for server in servers.list() {
        window::grant_board_permissions(app, &server)?;
    }

    app.manage(servers);
    app.manage(AgentRuns::read(app));

    Ok(())
}

fn follow_window<R: Runtime>(window: &Window<R>, event: &WindowEvent) {
    let app = window.app_handle();
    let board = window::find_labelled_board(app, window.label());

    match event {
        // Only the person closes a window this way. The app destroys its windows, and a quit closes none.
        WindowEvent::CloseRequested { api, .. } => {
            last_view::save_open(app);

            if window.label() == window::START_LABEL {
                app.state::<OngoingNavigation>().start();
                window::close_loading_boards(app);
            }

            if let Some((server, _)) = board {
                let app = app.clone();

                api.prevent_close();

                tauri::async_runtime::spawn(async move {
                    if let Err(error) = closing::close(&app, &server).await {
                        log::error!("The board did not close: {error}");
                    }
                });
            }
        }
        WindowEvent::Destroyed => {
            let window = window.clone();

            app.state::<BoardPages>().close(window.label());
            app.state::<PageQuestions>().forget(window.label());
            app.state::<AgentRuns>().forget_claims(window.label());

            // A sign-in that goes on would save a token for a person who no longer waits for it.
            tauri::async_runtime::spawn(async move {
                window.state::<RunningSignIn>().cancel(window.label()).await;
            });
        }
        WindowEvent::Focused(is_focused) => {
            last_view::save_open(app);

            if *is_focused {
                app.state::<Updates>().note_return();
                app_menu::enable_board_items(app, board.as_ref().map(|(server, _)| server));
            }

            if let Some((server, _)) = board.filter(|_| *is_focused) {
                last_view::save_server(app, &server.address);
            }
        }
        WindowEvent::Resized(_) => {
            if let Some((_, board)) = board {
                window::update_title_bar_area(&board);
            }
        }
        _ => {}
    }
}

/// The window of a board opens with an empty page, and gets its cookies there.
fn is_empty_page(url: &Url) -> bool {
    url.scheme() == "about"
}

/// The web view tells this only of the page of the window, and not of one in a frame.
fn commit_load<R: Runtime>(webview: &Webview<R>, url: &Url) {
    let app = webview.app_handle();
    let pages = app.state::<BoardPages>();

    let Some((server, board)) = window::find_labelled_board(app, webview.label()) else {
        return;
    };

    // A page that goes can no longer end its painter, and the next one opens its own.
    if let Err(error) = painter::close(&board) {
        log::error!("The painter of the last page did not end: {error}");
    }

    if server.is_board(url) {
        pages.commit(webview.label());
        app.state::<AgentRuns>().forget_claims(webview.label());

        return;
    }

    if !pages.is_committed(webview.label()) && is_empty_page(url) {
        return;
    }

    if let Err(error) = opening::leave_page(app, &server, &board) {
        log::error!("The window did not go back to its board: {error}");
    }
}

fn finish_load<R: Runtime>(webview: &Webview<R>, url: &Url) {
    let app = webview.app_handle();

    let Some((_, board)) = window::find_labelled_board(app, webview.label())
        .filter(|(server, _)| server.is_board(url))
    else {
        return;
    };

    window::update_title_bar_area(&board);
    window::update_appearance(&board, appearance::read(app));

    // A new page holds no version yet.
    if let Some(version) = app.state::<Updates>().ready_version() {
        window::update_ready_version(&board, Some(&version));
    }

    // An open board loads again under the start page too, and that page stays then.
    if app.state::<BoardPages>().finish(webview.label()) {
        server_switch::finish(&board);
    }
}

#[cfg(test)]
mod tests {
    use std::future::ready;
    use std::time::Duration;

    use serde_json::{Value, json};
    use tauri::ipc::{CallbackFn, InvokeBody};
    use tauri::test::{INVOKE_KEY, MockRuntime, get_ipc_response};
    use tauri::webview::InvokeRequest;
    use tauri::{App, Manager, WebviewWindow, WindowEvent};
    use tempfile::TempDir;
    use tokio::time::sleep;

    use super::{
        answer_second_copy, deep_link, follow_link, follow_window, new_server, second_copy, window,
    };
    use crate::access_token::tests::protect;
    use crate::cloudflared::tests::{WAIT_FOR_BROWSER, install, wait_for_file};
    use crate::navigation::BoardPages;
    use crate::open_error::OpenError;
    use crate::server::Server;
    use crate::server_list::Servers;
    use crate::sign_in::RunningSignIn;
    use crate::start_page::Start;
    use crate::test_app::{TestApp, build_app, end_soon, read_team_section};

    const APP_COMMANDS: [&str; 11] = [
        "add_server",
        "cancel_sign_in",
        "check_address",
        "check_server",
        "copy_invitation_link",
        "get_start",
        "move_server",
        "open_board",
        "remove_server",
        "rename_server",
        "sign_in",
    ];

    const BOARD_COMMANDS: [&str; 16] = [
        "plugin:window|start_dragging",
        "plugin:window|internal_toggle_maximize",
        "draw_symbol",
        "set_appearance",
        "renew_session",
        "restart_to_update",
        "sign_out",
        "get_agents",
        "install_plugin",
        "remove_plugin",
        "change_agent_run",
        "claim_agent_runs",
        "get_agent_runs",
        "get_run_agents",
        "open_agent_access",
        "start_agent_runs",
    ];

    const TEAM: &str = "https://design.example.com/";
    const THIS_MAC: &str = "http://localhost:6013/";

    struct TestWindows {
        app: App<MockRuntime>,
        _folder: TempDir,
        start: WebviewWindow<MockRuntime>,
        team: WebviewWindow<MockRuntime>,
        this_mac: WebviewWindow<MockRuntime>,
    }

    fn open_windows() -> TestWindows {
        let folder = TempDir::new().expect("makes a folder");

        let team = Server::new(TEAM.parse().expect("parses the address"), None);
        let app = build_app(folder.path(), Some(&json!([team])), &read_team_section());

        let start = window::open_start(app.handle()).expect("opens the start page");
        let servers = app.state::<Servers>().list();

        let [team, this_mac] = [0, 1].map(|index| {
            let board = window::open_board(app.handle(), &servers[index]).expect("opens a board");

            app.state::<BoardPages>().show(board.label());

            board
        });

        TestWindows {
            app,
            _folder: folder,
            start,
            team,
            this_mac,
        }
    }

    /// Whether the access list lets a frame at the URL call the command.
    fn may_call(window: &WebviewWindow<MockRuntime>, url: &str, command: &str) -> bool {
        let answer = get_ipc_response(
            window,
            InvokeRequest {
                cmd: command.to_owned(),
                callback: CallbackFn(0),
                error: CallbackFn(1),
                url: url.parse().expect("parses the URL"),
                body: InvokeBody::default(),
                headers: tauri::http::HeaderMap::default(),
                invoke_key: INVOKE_KEY.to_owned(),
            },
        );

        match answer {
            Err(Value::String(reason)) => !reason.contains("not allowed"),
            Ok(_) | Err(_) => true,
        }
    }

    #[test]
    fn lets_only_the_start_page_call_the_app() {
        let windows = open_windows();
        let TestWindows {
            app,
            start,
            team,
            this_mac,
            ..
        } = &windows;
        let start_page = super::start_page::find_address(app.handle());

        assert!(may_call(start, start_page.as_str(), "get_start"));

        for url in [
            "https://design.example.com/",
            "https://pages.design.example.com/app/iframe.html",
            "http://localhost:6013/",
            "http://pages.localhost:6013/app/iframe.html",
            "https://example.com/",
        ] {
            for command in APP_COMMANDS {
                for window in [start, team, this_mac] {
                    assert!(!may_call(window, url, command), "{url} calls {command}");
                }
            }
        }

        for command in APP_COMMANDS {
            for board in [team, this_mac] {
                assert!(!may_call(board, start_page.as_str(), command), "{command}");
            }
        }

        for command in &BOARD_COMMANDS[2..] {
            for window in [start, team, this_mac] {
                assert!(!may_call(window, start_page.as_str(), command), "{command}");
            }
        }
    }

    #[test]
    fn lets_a_board_use_its_own_commands_alone() {
        let windows = open_windows();

        for (board, url) in [(&windows.team, TEAM), (&windows.this_mac, THIS_MAC)] {
            for command in BOARD_COMMANDS {
                assert!(may_call(board, url, command), "{url} calls {command}");
            }

            for command in [
                "plugin:window|close",
                "plugin:window|set_position",
                "plugin:window|set_theme",
                "plugin:webview|create_webview",
                "plugin:event|listen",
                "plugin:app|version",
                "plugin:path|resolve_directory",
                "plugin:updater|check",
                "plugin:updater|download_and_install",
            ] {
                assert!(!may_call(board, url, command), "{url} calls {command}");
            }
        }
    }

    #[tokio::test]
    async fn lets_the_board_of_a_new_server_use_its_commands_at_once() {
        let folder = TempDir::new().expect("makes a folder");
        let app = build_app(folder.path(), None, &json!({}));
        let address = TEAM.parse().expect("parses the address");

        let access = protect(TEAM).access().expect("has an application").clone();

        new_server::check(app.handle(), TEAM, |_| ready(Ok(access))).await;
        new_server::add(app.handle(), &address).expect("adds the server");

        let servers = app.state::<Servers>().list();
        let board = window::open_board(app.handle(), &servers[0]).expect("opens the board");

        app.state::<BoardPages>().show(board.label());

        for command in BOARD_COMMANDS {
            assert!(may_call(&board, TEAM, command), "{command}");
        }
    }

    #[test]
    fn gives_a_server_no_right_in_the_window_of_another_one() {
        let windows = open_windows();

        for (window, url) in [
            (&windows.team, THIS_MAC),
            (&windows.this_mac, TEAM),
            (&windows.start, TEAM),
            (&windows.start, THIS_MAC),
        ] {
            for command in BOARD_COMMANDS {
                assert!(!may_call(window, url, command), "{url} calls {command}");
            }
        }
    }

    #[test]
    fn gives_the_pages_in_the_frames_no_right() {
        let windows = open_windows();

        for url in [
            "https://pages.design.example.com/app/iframe.html",
            "http://pages.localhost:6013/app/iframe.html",
            "http://localhost:6014/",
            "http://design.example.com/",
            "https://design.example.com.evil.test/",
        ] {
            for command in BOARD_COMMANDS {
                for board in [&windows.team, &windows.this_mac] {
                    assert!(!may_call(board, url, command), "{url} calls {command}");
                }
            }
        }
    }

    #[tokio::test]
    async fn opens_the_link_of_a_second_copy_in_the_first_one() {
        let first = TestApp::start(&[]);
        let second = first.start_second_copy();
        let link = "soba://design.example.com/?board=cards";

        // macOS gives a link after the setup. The second copy ends when its wait is over.
        let end_second = async {
            second_copy::wait_for_link(second.handle()).await;
            answer_second_copy(first.handle());
        };

        let give_link = async {
            sleep(Duration::from_millis(20)).await;
            follow_link(second.handle(), link.parse().expect("parses the link"));
        };

        tokio::join!(end_second, give_link);

        let start = end_soon(async {
            loop {
                match first.read_start().await {
                    Start::Servers => sleep(Duration::from_millis(5)).await,
                    start => return start,
                }
            }
        })
        .await;

        let view = "https://design.example.com/?board=cards";

        assert_eq!(
            start,
            Start::Invitation(view.parse().expect("parses the view"))
        );
        assert_eq!(deep_link::take_waiting(first.handle()), None);
    }

    #[tokio::test]
    async fn ends_a_sign_in_with_the_window_that_asked_for_it() {
        let windows = open_windows();
        let running = windows.app.state::<RunningSignIn>();
        let folder = TempDir::new().expect("makes a folder");
        let started = folder.path().join("home/started");
        let cloudflared = install(&folder, WAIT_FOR_BROWSER);
        let run = running.start(windows.start.label()).await;

        let close_windows = async {
            wait_for_file(&started).await;

            for window in [&windows.team, &windows.start] {
                follow_window(&window.as_ref().window(), &WindowEvent::Destroyed);
            }
        };

        let both = async { tokio::join!(run.finish(ready(Ok(())), &cloudflared), close_windows) };

        let (end, ()) = end_soon(both).await;

        assert_eq!(end.err(), Some(OpenError::SignedOut));
    }
}
