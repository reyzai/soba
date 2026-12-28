//! The switch from the open board to the one of another server. Each server keeps its web data in a store of its own,
//! and `WebKit` binds a web view to its store for good. So the next board gets a new window, and the two windows change
//! places when it loaded.

use std::time::Duration;

use objc2_app_kit::NSWindowAnimationBehavior;
use tauri::{AppHandle, Manager, Runtime, WebviewWindow};
use tokio::time::sleep;

use crate::navigation::{BoardPages, OngoingNavigation};
use crate::opening::{self, BoardChoice, Opening};
use crate::server::Server;
use crate::sheet::{self, Answer, Sheet};
use crate::start_page::{self, Start};
use crate::{last_view, native_window, window};

/// After this time the start page says which server opens. Earlier, it would only flash over the open board.
const SWITCH_TIME: Duration = Duration::from_secs(5);

/// macOS slides to a window that fills the screen, and can refuse that while another such window closes.
const FULL_SCREEN_TIME: Duration = Duration::from_millis(1500);

/// Opens another server behind the open board. The start page shows only when the switch fails or takes long.
pub async fn start<R: Runtime>(app: &AppHandle<R>, server: &Server) -> tauri::Result<()> {
    let ongoing = app.state::<OngoingNavigation>();
    let navigation = ongoing.start();

    tauri::async_runtime::spawn({
        let app = app.clone();
        let server = server.clone();

        async move {
            sleep(SWITCH_TIME).await;

            if let Err(error) = show_progress(&app, &server, navigation).await {
                log::error!("The start page did not show: {error}");
            }
        }
    });

    let opening = Opening {
        board: BoardChoice::Last,
        navigation,
    };

    match opening::load(app, server, opening).await {
        Err(error) if ongoing.id() == navigation => {
            start_page::show(app, Start::Error(server.address.clone(), error)).await
        }
        Ok(()) | Err(_) => Ok(()),
    }
}

/// Opens the server from the start page when its board has not loaded yet.
async fn show_progress<R: Runtime>(
    app: &AppHandle<R>,
    server: &Server,
    navigation: u64,
) -> tauri::Result<()> {
    let has_loaded = window::find_board(app, server)
        .is_some_and(|board| app.state::<BoardPages>().has_finished(board.label()));

    if has_loaded || app.state::<OngoingNavigation>().id() != navigation {
        return Ok(());
    }

    start_page::show(app, Start::Server(server.address.clone())).await
}

/// Shows the board that loaded. It takes the place of the start page, and of the open board.
pub fn finish<R: Runtime>(board: &WebviewWindow<R>) {
    if window::find_open_board(board.app_handle()).is_none() {
        report(window::show_board(board));

        return;
    }

    let board = board.clone();

    tauri::async_runtime::spawn(async move { report(replace_open_board(&board).await) });
}

fn report(shown: tauri::Result<()>) {
    if let Err(error) = shown {
        log::error!("The board did not show: {error}");
    }
}

async fn replace_open_board<R: Runtime>(board: &WebviewWindow<R>) -> tauri::Result<()> {
    let app = board.app_handle();
    let pages = app.state::<BoardPages>();

    if let Some((server, open)) = window::find_unsent_text(app).await
        && !may_lose_text(&server, &open).await?
    {
        app.state::<OngoingNavigation>().start();
        window::close_loading_boards(app);
        last_view::save_server(app, &server.address);

        return Ok(());
    }

    // The person can go on to another server while the app asks.
    if !pages.is_waiting(board.label()) {
        return Ok(());
    }

    let Some((_, open)) = window::find_open_board(app) else {
        return window::show_board(board);
    };

    let is_full_screen = open.is_fullscreen()?;

    last_view::save_open(app);

    // macOS zooms and fades a window that opens or closes, and the person would see two windows.
    for window in [board, &open] {
        native_window::set_animation(window, NSWindowAnimationBehavior::None)?;
    }

    if is_full_screen {
        window::center_on_display_of(board, &open)?;
        board.set_fullscreen(true)?;
    } else {
        take_frame(board, &open)?;
    }

    window::show_board(board)?;

    if is_full_screen {
        sleep(FULL_SCREEN_TIME).await;
    }

    if pages.is_shown(board.label()) {
        window::close_other_boards(board);
    }

    native_window::set_animation(board, NSWindowAnimationBehavior::Default)
}

/// Asks on the open board, so the start page goes away first.
async fn may_lose_text<R: Runtime>(
    server: &Server,
    open: &WebviewWindow<R>,
) -> tauri::Result<bool> {
    window::close_start(open.app_handle())?;
    window::focus_window(open)?;

    Ok(sheet::show(open, describe_unsent(&server.name())).await == Answer::Confirmed)
}

fn describe_unsent(server: &str) -> Sheet {
    Sheet {
        title: "Switch servers without sending your text?".to_owned(),
        text: sheet::write_unsent_text(server, "the other server opens"),
        confirm: "Switch",
        cancel: Some("Cancel"),
    }
}

/// Puts a hidden window exactly over another one. A pixel of one display can have another size on the next one, so the
/// frame is in points.
fn take_frame<R: Runtime>(
    window: &WebviewWindow<R>,
    other: &WebviewWindow<R>,
) -> tauri::Result<()> {
    let scale = other.scale_factor()?;

    window.set_size(other.inner_size()?.to_logical::<f64>(scale))?;

    window.set_position(other.outer_position()?.to_logical::<f64>(scale))
}

#[cfg(test)]
mod tests {
    use tauri::{Manager, Url};

    use super::show_progress;
    use crate::last_view;
    use crate::navigation::OngoingNavigation;
    use crate::open_error::OpenError;
    use crate::opening::{self, BoardChoice};
    use crate::server::Server;
    use crate::sheet::Answer;
    use crate::stand_in::{StandIn, write_answer};
    use crate::start_page::{self, Start};
    use crate::test_app::{SheetAnswers, TestApp};
    use crate::window;

    const NOT_SENT: &str = "Switch servers without sending your text?";

    async fn serve_board() -> StandIn {
        StandIn::start(|_| write_answer("200 OK", r#"{"boards":[{"name":"main"}]}"#)).await
    }

    /// Two servers, with the board of the first one open.
    struct TwoServers {
        app: TestApp,
        open: Server,
        other: Server,
        _stand_ins: [StandIn; 2],
    }

    impl TwoServers {
        async fn start() -> Self {
            Self::start_with(serve_board().await).await
        }

        async fn start_with(other: StandIn) -> Self {
            let stand_ins = [serve_board().await, other];
            let [open, other] = stand_ins.each_ref().map(StandIn::server);
            let app = TestApp::start(&[&open, &other]);

            app.show_board(&open, open.address.clone());

            Self {
                app,
                open,
                other,
                _stand_ins: stand_ins,
            }
        }

        /// The person picks the other server in a menu.
        fn pick_other(&self) -> impl Future<Output = ()> + use<> {
            let app = self.app.handle().clone();
            let address = self.other.address.clone();

            async move {
                start_page::open_server(&app, &address)
                    .await
                    .expect("opens the server");
            }
        }

        /// The person wrote a comment on the open board, and answers the question of the app.
        fn write_comment(&self, answer: Answer) {
            self.app.write_comment(&self.open);
            self.app.handle().manage(SheetAnswers::new(&[answer]));
        }

        fn read_questions(&self) -> Vec<String> {
            self.app.handle().state::<SheetAnswers>().titles()
        }

        fn has_start_page(&self) -> bool {
            window::find_start(self.app.handle()).is_some()
        }

        /// Whether the board of each of the two servers is there, also a hidden one.
        fn have_boards(&self) -> [bool; 2] {
            [&self.open, &self.other].map(|server| self.app.find_url(server).is_some())
        }

        fn navigation(&self) -> u64 {
            self.app.handle().state::<OngoingNavigation>().id()
        }

        /// The time for a switch is over.
        fn show_progress(&self, navigation: u64) -> impl Future<Output = ()> + use<> {
            let app = self.app.handle().clone();
            let other = self.other.clone();

            async move {
                show_progress(&app, &other, navigation)
                    .await
                    .expect("shows the start page");
            }
        }
    }

    #[tokio::test]
    async fn keeps_the_open_board_until_the_next_one_loaded() {
        let servers = TwoServers::start().await;

        servers.pick_other().await;

        assert_eq!(servers.have_boards(), [true, true]);
        assert!(!servers.has_start_page());

        servers.app.finish_load(&servers.other);
        servers.app.wait_for_close(&servers.open).await;

        assert_eq!(servers.have_boards(), [false, true]);
        assert!(!servers.has_start_page());
    }

    #[tokio::test]
    async fn switches_the_board_under_the_start_page_too() {
        let servers = TwoServers::start().await;
        let other = &servers.other;

        start_page::show(servers.app.handle(), Start::Servers)
            .await
            .expect("shows the servers");
        servers.app.show_board(other, other.address.clone());
        servers.app.wait_for_close(&servers.open).await;

        assert_eq!(servers.have_boards(), [false, true]);
    }

    #[tokio::test]
    async fn saves_the_last_view_of_the_server_that_it_leaves() {
        let servers = TwoServers::start().await;
        let address = &servers.open.address;
        let view: Url = address
            .join("?board=main#screen=Cart")
            .expect("parses the view");

        servers.app.navigate(&servers.open, view.as_str());
        servers.pick_other().await;
        servers.app.finish_load(&servers.other);
        servers.app.wait_for_close(&servers.open).await;

        assert_eq!(last_view::read(servers.app.handle(), address), Some(view));
    }

    #[tokio::test]
    async fn keeps_the_open_board_and_says_why_the_next_one_fails() {
        let failing = StandIn::start(|_| write_answer("502 Bad Gateway", "")).await;
        let servers = TwoServers::start_with(failing).await;

        servers.pick_other().await;

        assert_eq!(servers.have_boards(), [true, false]);
        assert!(servers.has_start_page());
        assert_eq!(
            servers.app.read_start().await,
            Start::Error(
                servers.other.address.clone(),
                OpenError::Failing { status: 502 }
            )
        );
    }

    #[tokio::test]
    async fn says_which_server_opens_only_when_its_board_loads_for_long() {
        for has_loaded in [false, true] {
            let servers = TwoServers::start().await;

            servers.pick_other().await;

            if has_loaded {
                servers.app.finish_load(&servers.other);
            }

            servers.show_progress(servers.navigation()).await;

            assert_eq!(servers.has_start_page(), !has_loaded);
        }
    }

    #[tokio::test]
    async fn stays_quiet_about_a_server_that_the_person_left() {
        let servers = TwoServers::start().await;

        servers.pick_other().await;

        let navigation = servers.navigation();

        opening::open(servers.app.handle(), &servers.open, BoardChoice::Last)
            .await
            .expect("goes back to the first server");
        servers.show_progress(navigation).await;

        assert_eq!(servers.have_boards(), [true, false]);
        assert!(!servers.has_start_page());
    }

    #[tokio::test]
    async fn keeps_the_open_board_with_a_text_that_the_person_wants_to_send() {
        let servers = TwoServers::start().await;

        servers.write_comment(Answer::Cancelled);
        servers.pick_other().await;
        servers.app.finish_load(&servers.other);
        servers.app.wait_for_close(&servers.other).await;

        assert_eq!(servers.have_boards(), [true, false]);
        assert!(!servers.has_start_page());
        assert_eq!(servers.read_questions(), [NOT_SENT]);
        assert_eq!(
            last_view::read_server(servers.app.handle()),
            Some(servers.open.address.clone())
        );
    }

    #[tokio::test]
    async fn asks_once_before_it_takes_a_text_along() {
        let servers = TwoServers::start().await;

        servers.write_comment(Answer::Confirmed);
        servers.pick_other().await;

        assert_eq!(servers.read_questions(), Vec::<String>::new());

        // A page can finish more than one load.
        for _ in 0..2 {
            servers.app.finish_load(&servers.other);
        }

        servers.app.wait_for_close(&servers.open).await;

        assert_eq!(servers.have_boards(), [false, true]);
        assert_eq!(servers.read_questions(), [NOT_SENT]);
    }
}
