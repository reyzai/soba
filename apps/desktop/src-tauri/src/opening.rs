use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};

use serde::Deserialize;
use tauri::{AppHandle, Manager, Runtime, Url};

use crate::credentials::{self, SessionToken};
use crate::keychain_item::KeychainItem;
use crate::navigation::{BoardPage, OngoingNavigation};
use crate::open_error::OpenError;
use crate::server::{Server, Servers};
use crate::server_check::{ServerState, check};
use crate::start_page::{self, Start};
use crate::{last_view, window};

#[derive(Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum BoardChoice {
    /// The board that the server shows first.
    First,
    /// The board, the page and the state that were open last.
    Last,
}

/// A page can navigate to the sign-in page without end, and each check sends requests and reads the Keychain.
const CHECK_PAUSE: Duration = Duration::from_secs(10);

/// The start of the last check of an open board.
#[derive(Default)]
pub struct SignInCheck(Mutex<Option<Instant>>);

impl SignInCheck {
    /// Answers with `false` for a pause after each start.
    fn start(&self, now: Instant) -> bool {
        let mut last = self.0.lock().unwrap_or_else(PoisonError::into_inner);

        let may_start = last.is_none_or(|last| now.duration_since(last) >= CHECK_PAUSE);

        if may_start {
            *last = Some(now);
        }

        may_start
    }
}

/// Asks a server for its state. When Access wants a sign-in, it tries the token of an earlier one.
pub async fn check_with_token<R: Runtime>(
    app: &AppHandle<R>,
    server: &Server,
) -> (ServerState, Option<SessionToken>) {
    let state = check(server, None).await;

    if state != ServerState::SignedOut {
        return (state, None);
    }

    let Some(saved) = credentials::read(app, server).await else {
        return (state, None);
    };

    (check(server, Some(&saved.token)).await, Some(saved))
}

/// Loads a board of the server behind the start page, or says why it cannot.
pub async fn open<R: Runtime>(
    app: &AppHandle<R>,
    server: &Server,
    board: BoardChoice,
) -> Result<(), OpenError> {
    let ongoing = app.state::<OngoingNavigation>();
    let navigation = ongoing.start();

    let (state, saved) = check_with_token(app, server).await;

    let boards = match state {
        ServerState::AccountRefused => return Err(OpenError::AccountRefused),
        ServerState::Failing { status } => return Err(OpenError::Failing { status }),
        ServerState::Ready { boards } => boards,
        ServerState::SignedOut => return Err(OpenError::SignedOut),
        ServerState::Unreachable => return Err(OpenError::Unreachable),
    };

    let last = last_view::read(app, &server.address)
        .filter(|url| board == BoardChoice::Last && server.serves_board(url));

    if let Some(board) = last.as_ref().and_then(|url| find_deleted(url, boards)) {
        return Err(OpenError::BoardDeleted { board });
    }

    let url = last.unwrap_or_else(|| server.address.clone());

    if ongoing.id() != navigation {
        return Ok(());
    }

    if let Some(saved) = saved {
        credentials::set_cookies(app, server, &saved).await?;
    }

    if ongoing.id() != navigation {
        return Ok(());
    }

    last_view::save(app, &server.address, url.clone());

    window::load_board(app, url).map_err(|error| {
        log::error!("The app did not load the board: {error}");

        OpenError::Unreachable
    })
}

/// Loads the page of the open window again, or shows the start page with the reason why it cannot.
pub async fn reload<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    if let Some(start) = window::find_start(app) {
        return start.reload();
    }

    let Some(window) = window::find_board(app) else {
        return Ok(());
    };

    let url = window.url()?;

    let Some(server) = app.state::<Servers>().find_by_board(&url).cloned() else {
        return window.reload();
    };

    let ongoing = app.state::<OngoingNavigation>();
    let navigation = ongoing.start();

    let (state, saved) = check_with_token(app, &server).await;

    if ongoing.id() != navigation {
        return Ok(());
    }

    let ServerState::Ready { boards } = state else {
        return start_page::show(app, Start::Server(server.address)).await;
    };

    if let Some(board) = find_deleted(&url, boards) {
        let error = OpenError::BoardDeleted { board };

        return start_page::show(app, Start::Error(server.address, error)).await;
    }

    if let Some(saved) = saved {
        match credentials::set_cookies(app, &server, &saved).await {
            Ok(()) => {}
            // The sign-out shows its own page.
            Err(OpenError::SignedOut) => return Ok(()),
            Err(error) => {
                return start_page::show(app, Start::Error(server.address, error)).await;
            }
        }
    }

    if ongoing.id() != navigation {
        return Ok(());
    }

    window.reload()
}

/// Answers a navigation to the sign-in page of Access. Before the page of the board is there, only the
/// board itself navigates, and it did not open. After that a page in a frame can navigate too, and an open
/// board stays, because it can hold a comment that nobody sent.
pub async fn check_sign_in<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    let servers = app.state::<Servers>();
    let navigation = app.state::<OngoingNavigation>().id();
    let is_board_open = app.state::<BoardPage>().is_committed();
    let last = last_view::read_server(app).and_then(|address| servers.find(&address));

    let Some(server) = last.filter(|server| server.access().is_some()) else {
        return Ok(());
    };

    if is_board_open && !app.state::<SignInCheck>().start(Instant::now()) {
        return Ok(());
    }

    let check = async { check_with_token(app, server).await.0 };

    let has_left = || app.state::<OngoingNavigation>().id() != navigation;

    if is_board_open {
        return if has_session_ended(app, server, check).await && !has_left() {
            window::tell_session_end(app)
        } else {
            Ok(())
        };
    }

    let state = check.await;

    if has_left() {
        return Ok(());
    }

    start_page::show(app, find_start_after_sign_in_page(server, &state)).await
}

/// Whether the server no longer knows the person. The answer is about the token from before the check, so
/// it says nothing about a sign-in that ended meanwhile.
async fn has_session_ended<R: Runtime>(
    app: &AppHandle<R>,
    server: &Server,
    check: impl Future<Output = ServerState>,
) -> bool {
    let keychain_item = KeychainItem::new(app, server);
    let token = keychain_item.read().await;
    let state = check.await;

    matches!(state, ServerState::AccountRefused | ServerState::SignedOut)
        && keychain_item.read().await == token
}

/// What the start page shows when the board that it opened wants a sign-in.
fn find_start_after_sign_in_page(server: &Server, state: &ServerState) -> Start {
    // The app has just opened the board with this token, and Access did not take it as a cookie.
    if matches!(state, ServerState::Ready { .. }) {
        return Start::Error(server.address.clone(), OpenError::AccountRefused);
    }

    Start::Server(server.address.clone())
}

/// The name of the board in the URL, when the server no longer lists it.
fn find_deleted(url: &Url, boards: Option<Vec<String>>) -> Option<String> {
    let boards = boards?;

    url.query_pairs()
        .find(|(name, _)| name == "board")
        .map(|(_, board)| board.into_owned())
        .filter(|board| !boards.contains(board))
}

#[cfg(test)]
mod tests {
    use std::time::{Duration, Instant};

    use serde_json::json;
    use tauri::{AppHandle, Runtime, Url};

    use super::{
        BoardChoice, SignInCheck, check_sign_in, find_start_after_sign_in_page, has_session_ended,
        open, reload,
    };
    use crate::access_token::tests::{AUDIENCE, protect, write_token};
    use crate::keychain_item::tests::TestItem;
    use crate::last_view;
    use crate::open_error::OpenError;
    use crate::server::Server;
    use crate::server_check::ServerState;
    use crate::stand_in::{StandIn, write_answer};
    use crate::start_page::{self, Start};
    use crate::test_app::TestApp;
    use crate::window;

    const TWO_BOARDS: &str = r#"{"boards":[{"name":"main"},{"name":"cards"}]}"#;

    async fn serve_two_boards() -> StandIn {
        StandIn::start(|_| write_answer("200 OK", TWO_BOARDS)).await
    }

    fn name_board(stand_in: &StandIn, board: &str) -> Url {
        let mut url = stand_in.server().address;

        url.set_query(Some(&format!("board={board}")));

        url
    }

    #[tokio::test]
    async fn opens_the_last_view_or_the_first_board() {
        let stand_in = serve_two_boards().await;
        let app = TestApp::start(&[&stand_in.server()]);
        let server = stand_in.server();
        let cards = name_board(&stand_in, "cards");

        last_view::save(app.handle(), &server.address, cards.clone());

        assert_eq!(open(app.handle(), &server, BoardChoice::Last).await, Ok(()));
        assert_eq!(app.board_url(), Some(cards));

        assert_eq!(
            open(app.handle(), &server, BoardChoice::First).await,
            Ok(())
        );
        assert_eq!(app.board_url(), Some(server.address.clone()));
        assert_eq!(last_view::read_server(app.handle()), Some(server.address));
    }

    #[tokio::test]
    async fn opens_no_deleted_board() {
        let stand_in = serve_two_boards().await;
        let app = TestApp::start(&[&stand_in.server()]);
        let server = stand_in.server();

        last_view::save(
            app.handle(),
            &server.address,
            name_board(&stand_in, "checkout"),
        );

        assert_eq!(
            open(app.handle(), &server, BoardChoice::Last).await,
            Err(OpenError::BoardDeleted {
                board: "checkout".to_owned()
            })
        );
        assert_eq!(app.board_url(), None);
    }

    #[tokio::test]
    async fn says_why_a_server_shows_no_board() {
        let failing = StandIn::start(|_| write_answer("502 Bad Gateway", "")).await;
        let app = TestApp::start(&[&failing.server()]);

        assert_eq!(
            open(app.handle(), &failing.server(), BoardChoice::Last).await,
            Err(OpenError::Failing { status: 502 })
        );
        assert_eq!(
            open(app.handle(), &StandIn::name_server(1), BoardChoice::Last).await,
            Err(OpenError::Unreachable)
        );
        assert_eq!(app.board_url(), None);
    }

    #[tokio::test]
    async fn shows_the_last_choice_when_an_earlier_server_answers_late() {
        let slow = StandIn::start_slow(|_| write_answer("200 OK", TWO_BOARDS)).await;
        let quick = serve_two_boards().await;
        let app = TestApp::start(&[&slow.server(), &quick.server()]);
        let handle = app.handle().clone();
        let server = slow.server();
        let late = tokio::spawn(async move { open(&handle, &server, BoardChoice::Last).await });

        slow.wait_for_request().await;
        start_page::show(app.handle(), Start::Servers)
            .await
            .expect("shows the servers");
        open(app.handle(), &quick.server(), BoardChoice::Last)
            .await
            .expect("opens the quick server");
        slow.answer();
        late.await.expect("ends").expect("ends with no error");

        assert_eq!(app.board_url(), Some(quick.server().address));
        assert_eq!(
            last_view::read_server(app.handle()),
            Some(quick.server().address)
        );
    }

    #[tokio::test]
    async fn stays_on_the_last_choice_when_a_reload_ends_late() {
        let slow = StandIn::start_slow(|_| write_answer("502 Bad Gateway", "")).await;
        let app = TestApp::start(&[&slow.server()]);

        app.open_board(slow.server().address);

        let handle = app.handle().clone();
        let late = tokio::spawn(async move { reload(&handle).await });

        slow.wait_for_request().await;
        start_page::show(app.handle(), Start::Servers)
            .await
            .expect("shows the servers");
        slow.answer();
        late.await.expect("ends").expect("ends with no error");

        assert_eq!(app.read_start().await, Start::Servers);
    }

    #[tokio::test]
    async fn tells_of_a_deleted_board_at_a_reload() {
        let stand_in = serve_two_boards().await;
        let app = TestApp::start(&[&stand_in.server()]);

        app.open_board(name_board(&stand_in, "checkout"));
        reload(app.handle()).await.expect("reloads");

        assert_eq!(
            app.read_start().await,
            Start::Error(
                stand_in.server().address,
                OpenError::BoardDeleted {
                    board: "checkout".to_owned()
                }
            )
        );
    }

    #[tokio::test]
    async fn keeps_the_board_of_a_server_without_access_when_a_frame_asks_for_a_sign_in() {
        let stand_in = serve_two_boards().await;
        let app = TestApp::start(&[&stand_in.server()]);
        let board = name_board(&stand_in, "main");

        app.open_board(board.clone());
        check_sign_in(app.handle()).await.expect("checks");

        assert_eq!(app.board_url(), Some(board));
        assert_eq!(stand_in.requests(), Vec::<String>::new());
    }

    async fn ask_for_sign_in<R: Runtime>(app: &AppHandle<R>, server: &Server) {
        last_view::save(app, &server.address, server.address.clone());
        check_sign_in(app).await.expect("checks");
    }

    #[tokio::test]
    async fn keeps_the_open_board_of_a_server_with_access_too() {
        let server = protect("https://localhost:1");
        let app = TestApp::start(&[&server]);

        app.open_board(server.address.clone());
        ask_for_sign_in(app.handle(), &server).await;

        assert!(window::find_start(app.handle()).is_none());
    }

    #[tokio::test]
    async fn tells_the_end_of_a_session_but_not_of_the_one_that_began_during_the_check() {
        let server = protect("https://design.example.com");
        let app = TestApp::start(&[&server]);
        let item = TestItem::new(&app, &server);

        assert!(has_session_ended(app.handle(), &server, async { ServerState::SignedOut }).await);

        let sign_in_during_check = async {
            item.0
                .write(&write_token(&json!(AUDIENCE)))
                .await
                .expect("saves the token");

            ServerState::SignedOut
        };

        assert!(!has_session_ended(app.handle(), &server, sign_in_during_check).await);
        assert!(
            has_session_ended(app.handle(), &server, async { ServerState::AccountRefused }).await
        );
    }

    #[test]
    fn checks_a_page_that_keeps_navigating_only_after_a_pause() {
        let check = SignInCheck::default();
        let start = Instant::now();

        let may_start =
            [0, 1, 9, 10, 11, 20].map(|second| check.start(start + Duration::from_secs(second)));

        assert_eq!(may_start, [true, false, false, true, false, true]);
    }

    #[tokio::test]
    async fn leaves_the_page_of_a_board_that_a_story_navigates_during_the_load() {
        let server = protect("https://localhost:1");
        let app = TestApp::start(&[&server]);

        window::open_start(app.handle()).expect("opens the start page");
        app.open_board(server.address.clone());
        ask_for_sign_in(app.handle(), &server).await;

        assert_eq!(app.read_start().await, Start::Servers);
    }

    #[tokio::test]
    async fn goes_back_to_the_start_page_when_the_board_itself_needs_a_sign_in() {
        let server = protect("https://localhost:1");
        let app = TestApp::start(&[&server]);

        window::load_board(app.handle(), server.address.clone()).expect("loads the board");
        ask_for_sign_in(app.handle(), &server).await;

        assert_eq!(app.read_start().await, Start::Server(server.address));
    }

    #[test]
    fn opens_the_board_again_after_a_sign_in_page_or_asks_for_another_account() {
        let server = protect("https://design.example.com");

        for state in [ServerState::SignedOut, ServerState::AccountRefused] {
            assert_eq!(
                find_start_after_sign_in_page(&server, &state),
                Start::Server(server.address.clone())
            );
        }

        assert_eq!(
            find_start_after_sign_in_page(&server, &ServerState::Ready { boards: None }),
            Start::Error(server.address.clone(), OpenError::AccountRefused)
        );
    }
}
