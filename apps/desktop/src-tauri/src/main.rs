mod access_cookies;
mod access_metadata;
mod access_token;
mod app_menu;
mod appearance;
mod board_menu;
mod cloudflared;
mod commands;
mod credentials;
mod default_browser;
mod keychain_item;
mod last_view;
mod navigation;
mod open_error;
mod opening;
mod page_zoom;
mod server;
mod server_check;
mod session;
mod sign_in;
#[cfg(test)]
mod stand_in;
mod start_page;
mod symbols;
#[cfg(test)]
mod test_app;
mod window;
mod window_frame;

use tauri::webview::PageLoadEvent;
use tauri::{
    AppHandle, Builder, Context, Manager, RunEvent, Runtime, Url, Webview, WebviewWindow,
    WindowEvent,
};
use tauri_plugin_log::log::LevelFilter;
use tauri_plugin_window_state::StateFlags;

use crate::credentials::SignOuts;
use crate::navigation::{BoardPage, OngoingNavigation};
use crate::opening::SignInCheck;
use crate::page_zoom::PageZoom;
use crate::server::Servers;
use crate::sign_in::RunningSignIn;
use crate::start_page::CurrentStart;

fn main() -> tauri::Result<()> {
    let app = add_commands(tauri::Builder::default())
        // A second copy would delete the files of a sign-in that runs in the first one, and would not know
        // of its sign-outs. So it ends before it does anything.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            window::focus(app);
        }))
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
                .build(),
        )
        .plugin(window::set_up_new_windows())
        .menu(app_menu::build)
        .on_menu_event(|app, event| app_menu::run_item(app, &event))
        .on_window_event(|window, event| {
            let app = window.app_handle();
            let is_closing = matches!(event, WindowEvent::CloseRequested { .. });

            if is_closing || matches!(event, WindowEvent::Focused(false)) {
                last_view::save_shown(app);
            }

            let Some(board) = window::find_board(app) else {
                return;
            };

            if matches!(event, WindowEvent::Resized(_)) {
                window::update_title_bar_area(&board);
            }

            // Without the start page, the board that still loads would keep the app open and hidden.
            if is_closing && window.label() == window::START_LABEL {
                close(&board);
            }
        })
        .on_page_load(|webview, load| match load.event() {
            PageLoadEvent::Started => commit_load(webview),
            PageLoadEvent::Finished => finish_load(webview, load.url()),
        })
        .setup(|app| {
            prepare(app.handle())?;

            if let Err(error) = cloudflared::delete_files(app.handle()) {
                log::error!("The files of an earlier sign-in are still there: {error}");
            }

            let appearance = appearance::read(app.handle());

            appearance::apply(app.handle(), appearance);
            app_menu::mark_appearance(app.handle(), appearance)?;
            start_page::launch(app.handle())?;

            Ok(())
        })
        .build(read_context())?;

    app.run(|app, event| match event {
        RunEvent::ExitRequested { .. } => last_view::save_shown(app),
        RunEvent::Exit => {
            tauri::async_runtime::block_on(app.state::<RunningSignIn>().cancel());
        }
        _ => {}
    });

    Ok(())
}

/// The config, the icons and the access list of the build. The macro embeds a symbol, so it stands
/// only here.
fn read_context<R: Runtime>() -> Context<R> {
    tauri::generate_context!()
}

fn add_commands<R: Runtime>(builder: Builder<R>) -> Builder<R> {
    builder
        .invoke_handler(tauri::generate_handler![
            commands::cancel_sign_in,
            commands::check_server,
            commands::draw_symbol,
            commands::get_start,
            commands::open_board,
            commands::renew_session,
            commands::set_appearance,
            commands::sign_in,
            commands::sign_out,
        ])
        .manage(CurrentStart::default())
        .manage(SignOuts::default())
        .manage(BoardPage::default())
        .manage(OngoingNavigation::default())
        .manage(PageZoom::default())
        .manage(RunningSignIn::default())
        .manage(SignInCheck::default())
}

/// Reads the servers of the config, and gives each board its rights.
fn prepare<R: Runtime>(app: &AppHandle<R>) -> Result<(), Box<dyn std::error::Error>> {
    app.manage(Servers::read(app)?);
    window::grant_board_permissions(app)?;

    Ok(())
}

fn commit_load<R: Runtime>(webview: &Webview<R>) {
    let app = webview.app_handle();

    if window::find_board(app).is_some_and(|board| board.label() == webview.label()) {
        app.state::<BoardPage>().commit();
    }
}

fn finish_load<R: Runtime>(webview: &Webview<R>, url: &Url) {
    let app = webview.app_handle();

    app_menu::show_board_items(app, url);

    let Some(board) = window::find_board(app).filter(|board| board.label() == webview.label())
    else {
        return;
    };

    window::update_title_bar_area(&board);
    window::update_appearance(&board, appearance::read(app));

    if let Err(error) = window::show_board(app) {
        log::error!("The board did not show: {error}");
    }
}

fn close<R: Runtime>(window: &WebviewWindow<R>) {
    if let Err(error) = window.destroy() {
        log::error!("A window did not close: {error}");
    }
}

#[cfg(test)]
mod tests {
    use serde_json::{Value, json};
    use tauri::ipc::{CallbackFn, InvokeBody};
    use tauri::test::{INVOKE_KEY, MockRuntime, get_ipc_response};
    use tauri::webview::InvokeRequest;
    use tauri::{App, WebviewWindow};
    use tempfile::TempDir;

    use super::window;
    use crate::test_app::build_app;

    const APP_COMMANDS: [&str; 5] = [
        "cancel_sign_in",
        "check_server",
        "get_start",
        "open_board",
        "sign_in",
    ];

    const BOARD_COMMANDS: [&str; 6] = [
        "plugin:window|start_dragging",
        "plugin:window|internal_toggle_maximize",
        "draw_symbol",
        "set_appearance",
        "renew_session",
        "sign_out",
    ];

    struct TestWindows {
        app: App<MockRuntime>,
        board: WebviewWindow<MockRuntime>,
        _folder: TempDir,
        start: WebviewWindow<MockRuntime>,
    }

    fn open_windows() -> TestWindows {
        let folder = TempDir::new().expect("makes a folder");

        let app = build_app(
            folder.path(),
            &json!([
                { "name": "Team", "address": "https://design.example.com" },
                { "name": "This Mac", "address": "http://localhost:6013" },
            ]),
        );

        let start = window::open_start(app.handle()).expect("opens the start page");
        let address = "https://design.example.com/"
            .parse()
            .expect("parses the URL");

        window::load_board(app.handle(), address).expect("loads a board");

        let board = window::find_board(app.handle()).expect("finds the board");

        TestWindows {
            app,
            board,
            _folder: folder,
            start,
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
            app, board, start, ..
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
                for window in [board, start] {
                    assert!(!may_call(window, url, command), "{url} calls {command}");
                }
            }
        }

        for command in APP_COMMANDS {
            assert!(!may_call(board, start_page.as_str(), command), "{command}");
        }

        for command in &BOARD_COMMANDS[2..] {
            for window in [board, start] {
                assert!(!may_call(window, start_page.as_str(), command), "{command}");
            }
        }
    }

    #[test]
    fn lets_a_board_use_its_own_commands_alone() {
        let windows = open_windows();
        let board = &windows.board;

        for url in [
            "https://design.example.com/?board=main",
            "http://localhost:6013/",
        ] {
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
            ] {
                assert!(!may_call(board, url, command), "{url} calls {command}");
            }
        }
    }

    #[test]
    fn gives_the_pages_in_the_frames_no_right() {
        let windows = open_windows();
        let board = &windows.board;

        for url in [
            "https://pages.design.example.com/app/iframe.html",
            "http://pages.localhost:6013/app/iframe.html",
            "http://localhost:6014/",
            "http://design.example.com/",
            "https://design.example.com.evil.test/",
        ] {
            for command in BOARD_COMMANDS {
                assert!(!may_call(board, url, command), "{url} calls {command}");
            }
        }
    }
}
