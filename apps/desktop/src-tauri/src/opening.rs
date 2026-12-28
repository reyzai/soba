use std::time::Instant;

use serde::Deserialize;
use tauri::{AppHandle, Manager, Runtime, Url, WebviewWindow};

use crate::credentials::{self, SessionToken};
use crate::keychain_item::KeychainItem;
use crate::navigation::{BoardPages, Cooldown, OngoingNavigation};
use crate::open_error::OpenError;
use crate::server::Server;
use crate::server_check::{ServerInfo, check, read_info};
use crate::start_page::{self, Start};
use crate::{last_view, new_server, window};

#[derive(Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum BoardChoice {
    /// The board that the server shows first.
    First,
    /// The board, the page and the state that were open last.
    Last,
}

/// The last check of the sign-in at each server. A check sends requests and reads the Keychain.
#[derive(Default)]
pub struct SignInChecks(Cooldown);

/// The last time that the window of each server went back to its board.
#[derive(Default)]
pub struct BoardReturns(Cooldown);

/// Asks a server for the names of its boards, with the token of the last sign-in. It gives that token too.
pub async fn check_with_token<R: Runtime>(
    app: &AppHandle<R>,
    server: &Server,
) -> Result<(Option<Vec<String>>, Option<SessionToken>), OpenError> {
    let saved = credentials::read(app, server).await?;
    let boards = check(server, saved.as_ref().map(|saved| &saved.token)).await?;

    Ok((boards, saved))
}

/// Loads a board of the server behind the start page, or says why it cannot. A board that is open already
/// comes to the front as it is.
pub async fn open<R: Runtime>(
    app: &AppHandle<R>,
    server: &Server,
    board: BoardChoice,
) -> Result<(), OpenError> {
    let ongoing = app.state::<OngoingNavigation>();
    let navigation = ongoing.start();

    if window::return_to_board(app, server).map_err(|error| report_failed_load(&error))? {
        return Ok(());
    }

    let saved = credentials::read(app, server).await?;
    let token = saved.as_ref().map(|saved| &saved.token);

    let load = async {
        let boards = check(server, token).await?;

        let last = last_view::read(app, &server.address)
            .filter(|url| board == BoardChoice::Last && server.is_board(url));

        if let Some(board) = last.as_ref().and_then(|url| find_deleted(url, boards)) {
            return Err(OpenError::BoardDeleted { board });
        }

        let url = last.unwrap_or_else(|| server.address.clone());

        if ongoing.id() != navigation {
            return Ok(());
        }

        let board = window::open_board(app, server).map_err(|error| report_failed_load(&error))?;

        if let Some(saved) = &saved {
            credentials::set_cookies(app, server, saved).await?;
        }

        if ongoing.id() != navigation {
            return Ok(());
        }

        last_view::save(app, &server.address, url.clone());

        board
            .navigate(url)
            .map_err(|error| report_failed_load(&error))
    };

    // The load does not wait for the server to tell about itself, because that answer can be late.
    let (loaded, info) = tokio::join!(load, read_info(server, token));

    let Err(too_old) = follow_info(app, server, info) else {
        return loaded;
    };

    let is_shown = window::find_board(app, server)
        .is_some_and(|board| app.state::<BoardPages>().is_shown(board.label()));

    // The person can write a comment on a board that shows, so the next load tells of the update.
    if is_shown || ongoing.id() != navigation {
        return loaded;
    }

    window::close_board(app, &server.address);

    Err(too_old)
}

/// Takes the name that a server tells, and fails when the server needs a newer app. Without an answer, nothing
/// changes.
fn follow_info<R: Runtime>(
    app: &AppHandle<R>,
    server: &Server,
    info: Option<ServerInfo>,
) -> Result<(), OpenError> {
    let Some(info) = info else {
        return Ok(());
    };

    let newer = info.find_newer_app(&app.package_info().version);

    new_server::save_name(app, server, info.name);

    newer.map_or(Ok(()), |version| Err(OpenError::AppTooOld { version }))
}

fn report_failed_load(error: &tauri::Error) -> OpenError {
    log::error!("The app did not load the board: {error}");

    OpenError::Unreachable
}

/// Goes back to the board when its window shows another page. A story can do that again and again, so the second time
/// in a short while closes the board and shows the list of the servers.
pub fn leave_page<R: Runtime>(
    app: &AppHandle<R>,
    server: &Server,
    board: &WebviewWindow<R>,
) -> tauri::Result<()> {
    if app.state::<BoardReturns>().0.start(server, Instant::now()) {
        return window::restore_board(server, board);
    }

    log::warn!("A page took the place of its board again, so the board closes");

    let app = app.clone();
    let address = server.address.clone();

    tauri::async_runtime::spawn(async move {
        if let Err(error) = start_page::show(&app, Start::Servers).await {
            log::error!("The start page did not show: {error}");
        }

        // The app ends with its last window, so the board closes after the start page is there.
        window::close_board(&app, &address);
    });

    Ok(())
}

/// Asks a server whether the view in its open board can load again, and gives the token of the last sign-in.
async fn check_before_reload<R: Runtime>(
    app: &AppHandle<R>,
    server: &Server,
    url: &Url,
) -> Result<Option<SessionToken>, OpenError> {
    let saved = credentials::read(app, server).await?;
    let token = saved.as_ref().map(|saved| &saved.token);
    let (boards, info) = tokio::join!(check(server, token), read_info(server, token));

    follow_info(app, server, info)?;

    find_deleted(url, boards?).map_or(Ok(saved), |board| Err(OpenError::BoardDeleted { board }))
}

/// Loads the open board of a server again, or shows the start page with the reason why it cannot. A window that
/// shows anything else goes back to the board.
pub async fn reload<R: Runtime>(app: &AppHandle<R>, server: &Server) -> tauri::Result<()> {
    let Some(board) = window::find_board(app, server) else {
        return Ok(());
    };

    let shown = board.url().ok().filter(|url| server.is_board(url));
    let url = shown
        .clone()
        .unwrap_or_else(|| last_view::find_board(app, server));

    // The person can go on to another server meanwhile. The board still loads again, but its problem shows
    // no start page over that server.
    let ongoing = app.state::<OngoingNavigation>();
    let navigation = ongoing.id();

    let saved = match check_before_reload(app, server, &url).await {
        Ok(saved) => saved,
        Err(error) if ongoing.id() == navigation => {
            return start_page::show(app, Start::Error(server.address.clone(), error)).await;
        }
        Err(_) => return Ok(()),
    };

    if let Some(saved) = saved {
        match credentials::set_cookies(app, server, &saved).await {
            Ok(()) => {}
            // The sign-out shows its own page.
            Err(OpenError::SignedOut) => return Ok(()),
            Err(error) => {
                return start_page::show(app, Start::Error(server.address.clone(), error)).await;
            }
        }
    }

    if shown.is_some() {
        board.reload()
    } else {
        board.navigate(url)
    }
}

/// Answers a navigation to the sign-in page of Access in the window of a server. Before the page of the board
/// is there, only the board itself navigates, and it did not open. After that a page in a frame can navigate
/// too, and an open board stays, because it can hold a comment that nobody sent.
pub async fn check_sign_in<R: Runtime>(app: &AppHandle<R>, server: &Server) -> tauri::Result<()> {
    let navigation = app.state::<OngoingNavigation>().id();

    let Some(board) = window::find_board(app, server).filter(|_| server.access().is_some()) else {
        return Ok(());
    };

    let check = async { check_with_token(app, server).await.err() };

    if app.state::<BoardPages>().is_committed(board.label()) {
        let may_check = app.state::<SignInChecks>().0.start(server, Instant::now());

        return if may_check && has_session_ended(app, server, check).await {
            window::tell_session_end(app, server)
        } else {
            Ok(())
        };
    }

    let error = check.await;

    if app.state::<OngoingNavigation>().id() != navigation {
        return Ok(());
    }

    start_page::show(app, find_start_after_sign_in_page(server, error.as_ref())).await
}

/// Whether the server no longer knows the person. The answer is about the token from before the check, so
/// it says nothing about a sign-in that ended meanwhile.
async fn has_session_ended<R: Runtime>(
    app: &AppHandle<R>,
    server: &Server,
    check: impl Future<Output = Option<OpenError>>,
) -> bool {
    let keychain_item = KeychainItem::new(app, server);
    let token = keychain_item.read().await;
    let error = check.await;

    matches!(
        error,
        Some(OpenError::AccountRefused | OpenError::SignedOut)
    ) && keychain_item.read().await == token
}

/// What the start page shows when the board that it opened wants a sign-in.
fn find_start_after_sign_in_page(server: &Server, error: Option<&OpenError>) -> Start {
    // The app has just opened the board with this token, and Access did not take it as a cookie.
    if error.is_none() {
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
    use std::time::Duration;

    use serde_json::json;
    use tauri::{Manager, Url};
    use tokio::time::sleep;

    use super::{
        BoardChoice, check_sign_in, find_start_after_sign_in_page, has_session_ended, open, reload,
    };
    use crate::access_token::tests::{AUDIENCE, protect, write_token};
    use crate::keychain_item::tests::TestItem;
    use crate::last_view;
    use crate::open_error::OpenError;
    use crate::server::Server;
    use crate::server_list::Servers;
    use crate::stand_in::{StandIn, write_answer};
    use crate::start_page::{self, Start};
    use crate::test_app::{TestApp, end_soon};
    use crate::window;

    const TWO_BOARDS: &str = r#"{"boards":[{"name":"main"},{"name":"cards"}]}"#;

    async fn serve_two_boards() -> StandIn {
        StandIn::start(|_| write_answer("200 OK", TWO_BOARDS)).await
    }

    /// Answers with two boards, and with what the server says about itself.
    fn answer_info(status: &'static str, info: &str) -> impl Fn(&str) -> String + use<> {
        let info = info.to_owned();

        move |request| {
            if request.starts_with("GET /api/server ") {
                write_answer(status, &info)
            } else {
                write_answer("200 OK", TWO_BOARDS)
            }
        }
    }

    async fn serve_info(info: &str) -> StandIn {
        StandIn::start(answer_info("200 OK", info)).await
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
        assert_eq!(app.find_url(&server), Some(cards));

        assert_eq!(
            open(app.handle(), &server, BoardChoice::First).await,
            Ok(())
        );
        assert_eq!(app.find_url(&server), Some(server.address.clone()));
        assert_eq!(last_view::read_server(app.handle()), Some(server.address));
    }

    /// The server as an earlier start saved it, with a name of the team from that time.
    fn name_earlier(stand_in: &StandIn) -> Server {
        let mut server = stand_in.server();

        server.team_name = Some("Soba".to_owned());

        server
    }

    fn find_name(app: &TestApp, server: &Server) -> String {
        let servers = app.handle().state::<Servers>();

        servers
            .find(&server.address)
            .expect("finds the server")
            .name()
    }

    /// A server that the app knows from an earlier start, and that tells about itself now.
    async fn start_earlier(status: &'static str, info: &str) -> (TestApp, Server) {
        let stand_in = StandIn::start(answer_info(status, info)).await;
        let server = name_earlier(&stand_in);

        (TestApp::start(&[&server]), server)
    }

    /// A server that tells about itself only after `answer`.
    async fn serve_late_info(info: &str) -> (TestApp, Server, StandIn) {
        let stand_in = StandIn::start_slow_at("/api/server", answer_info("200 OK", info)).await;
        let server = name_earlier(&stand_in);

        (TestApp::start(&[&server]), server, stand_in)
    }

    /// Waits until the board of a server loads.
    fn wait_for_load(app: &TestApp, server: &Server) -> impl Future<Output = ()> + use<> {
        let app = app.handle().clone();
        let server = server.clone();

        end_soon(async move {
            while window::find_board(&app, &server).and_then(|board| board.url().ok())
                != Some(server.address.clone())
            {
                sleep(Duration::from_millis(5)).await;
            }
        })
    }

    #[tokio::test]
    async fn takes_the_name_of_the_team_again_at_an_open() {
        let (app, server) = start_earlier("200 OK", r#"{"name":"Acme"}"#).await;

        assert_eq!(open(app.handle(), &server, BoardChoice::Last).await, Ok(()));
        assert_eq!(find_name(&app, &server), "Acme");
    }

    #[tokio::test]
    async fn takes_the_name_of_the_team_again_at_a_reload() {
        let (app, server) = start_earlier("200 OK", r#"{"name":"Acme"}"#).await;

        app.open_board(&server, server.address.clone());
        reload(app.handle(), &server).await.expect("reloads");

        assert_eq!(find_name(&app, &server), "Acme");
    }

    #[tokio::test]
    async fn keeps_the_name_that_the_person_gave() {
        let stand_in = serve_info(r#"{"name":"Acme"}"#).await;
        let mut server = name_earlier(&stand_in);

        server.rename("Mine");

        let app = TestApp::start(&[&server]);

        assert_eq!(open(app.handle(), &server, BoardChoice::Last).await, Ok(()));
        assert_eq!(find_name(&app, &server), "Mine");
    }

    #[tokio::test]
    async fn keeps_the_name_of_this_mac() {
        let stand_in = serve_info(r#"{"name":"Acme"}"#).await;
        let address = stand_in.server().address;

        let app = TestApp::start_with(
            &json!([]),
            &json!({ "thisMac": { "address": address, "name": "This Mac", "startCommand": "bun run start" } }),
        );

        let this_mac = app.handle().state::<Servers>().list().remove(0);

        assert_eq!(
            open(app.handle(), &this_mac, BoardChoice::Last).await,
            Ok(())
        );
        assert_eq!(find_name(&app, &this_mac), "This Mac");
    }

    #[tokio::test]
    async fn keeps_the_earlier_name_when_the_server_gives_none() {
        for (status, info) in [
            ("404 Not Found", r#"{"name":"Not Found"}"#),
            ("502 Bad Gateway", ""),
            ("200 OK", r#"{"name":" "}"#),
        ] {
            let (app, server) = start_earlier(status, info).await;

            assert_eq!(open(app.handle(), &server, BoardChoice::Last).await, Ok(()));
            assert_eq!(app.find_url(&server), Some(server.address.clone()));
            assert_eq!(find_name(&app, &server), "Soba", "{status}");
        }
    }

    #[tokio::test]
    async fn opens_the_board_before_a_late_name() {
        let (app, server, stand_in) = serve_late_info(r#"{"name":"Acme"}"#).await;

        let show = async {
            wait_for_load(&app, &server).await;
            app.finish_load(&server);
            assert_eq!(find_name(&app, &server), "Soba");
            stand_in.answer();
        };

        let (opened, ()) = tokio::join!(open(app.handle(), &server, BoardChoice::Last), show);

        assert_eq!(opened, Ok(()));
        assert_eq!(find_name(&app, &server), "Acme");
        assert_eq!(app.find_url(&server), Some(server.address));
    }

    #[tokio::test]
    async fn closes_a_board_that_needs_a_newer_app_only_before_it_shows() {
        let too_old = Err(OpenError::AppTooOld {
            version: "99.1.0".to_owned(),
        });

        for (is_shown, answer) in [(false, too_old), (true, Ok(()))] {
            let (app, server, stand_in) =
                serve_late_info(r#"{"name":"Acme","lowestAppVersion":"99.1.0"}"#).await;

            let show = async {
                wait_for_load(&app, &server).await;

                // From now on the person can write a comment.
                if is_shown {
                    app.finish_load(&server);
                }

                stand_in.answer();
            };

            let (opened, ()) = tokio::join!(open(app.handle(), &server, BoardChoice::Last), show);

            assert_eq!(opened, answer);
            assert_eq!(app.find_url(&server).is_some(), is_shown);
        }
    }

    #[tokio::test]
    async fn asks_for_an_update_when_the_server_needs_a_newer_app() {
        for (lowest, answer) in [
            ("0.0.1", Ok(())),
            (
                "99.1.0",
                Err(OpenError::AppTooOld {
                    version: "99.1.0".to_owned(),
                }),
            ),
            ("not a version", Ok(())),
        ] {
            let info = format!(r#"{{"name":"Acme","lowestAppVersion":"{lowest}"}}"#);
            let stand_in = serve_info(&info).await;
            let server = stand_in.server();
            let app = TestApp::start(&[&server]);

            assert_eq!(
                open(app.handle(), &server, BoardChoice::Last).await,
                answer,
                "{lowest}"
            );
        }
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
        assert_eq!(app.find_url(&server), None);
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
        assert_eq!(app.find_url(&failing.server()), None);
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

        assert_eq!(app.find_url(&quick.server()), Some(quick.server().address));
        assert_eq!(app.find_url(&slow.server()), None);
        assert_eq!(
            last_view::read_server(app.handle()),
            Some(quick.server().address)
        );
    }

    #[tokio::test]
    async fn opens_two_servers_side_by_side() {
        let stand_ins = [serve_two_boards().await, serve_two_boards().await];
        let [first, second] = stand_ins.each_ref().map(StandIn::server);
        let app = TestApp::start(&[&first, &second]);
        let cards = name_board(&stand_ins[0], "cards");

        app.show_board(&first, cards.clone());
        start_page::show(app.handle(), Start::Servers)
            .await
            .expect("shows the servers");
        open(app.handle(), &second, BoardChoice::Last)
            .await
            .expect("opens the second server");
        app.finish_load(&second);

        assert_eq!(app.find_url(&first), Some(cards.clone()));
        assert_eq!(app.find_url(&second), Some(second.address.clone()));
        assert_eq!(
            last_view::read(app.handle(), &first.address),
            Some(cards.clone())
        );

        let requests = stand_ins[0].requests().len();

        // It comes to the front as it is, so it keeps a comment that nobody sent.
        open(app.handle(), &first, BoardChoice::Last)
            .await
            .expect("goes back to the first server");

        assert_eq!(app.find_url(&first), Some(cards));
        assert_eq!(stand_ins[0].requests().len(), requests);
    }

    #[tokio::test]
    async fn leaves_no_hidden_board_when_the_person_goes_back_to_an_open_one() {
        let stand_ins = [serve_two_boards().await, serve_two_boards().await];
        let [first, second] = stand_ins.each_ref().map(StandIn::server);
        let app = TestApp::start(&[&first, &second]);

        app.show_board(&first, first.address.clone());
        window::open_start(app.handle()).expect("opens the start page");

        for server in [&second, &first] {
            open(app.handle(), server, BoardChoice::Last)
                .await
                .expect("opens the server");
        }

        assert_eq!(app.find_url(&first), Some(first.address.clone()));
        assert_eq!(app.find_url(&second), None);
    }

    #[tokio::test]
    async fn closes_only_the_board_that_has_the_problem() {
        let [good, bad] = [
            serve_two_boards().await,
            StandIn::start(|_| write_answer("502 Bad Gateway", "")).await,
        ];
        let app = TestApp::start(&[&good.server(), &bad.server()]);

        app.show_board(&good.server(), good.server().address);
        app.show_board(&bad.server(), bad.server().address);
        reload(app.handle(), &bad.server()).await.expect("reloads");

        assert_eq!(
            app.read_start().await,
            Start::Error(bad.server().address, OpenError::Failing { status: 502 })
        );
        assert_eq!(app.find_url(&bad.server()), None);
        assert_eq!(app.find_url(&good.server()), Some(good.server().address));
    }

    #[tokio::test]
    async fn leaves_no_hidden_board_when_the_person_goes_on_to_another_server() {
        let stand_ins = [serve_two_boards().await, serve_two_boards().await];
        let [first, second] = stand_ins.each_ref().map(StandIn::server);
        let app = TestApp::start(&[&first, &second]);

        for server in [&first, &second] {
            open(app.handle(), server, BoardChoice::Last)
                .await
                .expect("opens the server");
        }

        assert_eq!(app.find_url(&first), None);

        start_page::show(app.handle(), Start::Servers)
            .await
            .expect("shows the servers");

        assert_eq!(app.find_url(&second), None);
    }

    #[tokio::test]
    async fn stays_on_the_last_choice_when_a_reload_ends_late() {
        let slow = StandIn::start_slow(|_| write_answer("502 Bad Gateway", "")).await;
        let app = TestApp::start(&[&slow.server()]);

        app.open_board(&slow.server(), slow.server().address);

        let handle = app.handle().clone();
        let server = slow.server();
        let late = tokio::spawn(async move { reload(&handle, &server).await });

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

        app.open_board(&stand_in.server(), name_board(&stand_in, "checkout"));
        reload(app.handle(), &stand_in.server())
            .await
            .expect("reloads");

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
    async fn asks_for_an_update_at_a_reload_too() {
        let info = r#"{"name":"Acme","lowestAppVersion":"99.1.0"}"#;
        let stand_in = serve_info(info).await;
        let server = stand_in.server();
        let app = TestApp::start(&[&server]);

        app.open_board(&server, server.address.clone());
        reload(app.handle(), &server).await.expect("reloads");

        assert_eq!(
            app.read_start().await,
            Start::Error(
                server.address,
                OpenError::AppTooOld {
                    version: "99.1.0".to_owned()
                }
            )
        );
    }

    /// Shows the second board of a server, and saves it as the last view.
    async fn show_cards() -> (TestApp, Server, Url) {
        let stand_in = serve_two_boards().await;
        let server = stand_in.server();
        let app = TestApp::start(&[&server]);
        let cards = name_board(&stand_in, "cards");

        app.show_board(&server, cards.clone());
        last_view::save_open(app.handle());

        (app, server, cards)
    }

    #[tokio::test]
    async fn goes_back_to_the_last_view_when_a_page_takes_the_place_of_the_board() {
        for page in [
            "http://pages.localhost/shop/iframe.html#product",
            "about:blank",
            "/api/server",
        ] {
            let (app, server, cards) = show_cards().await;

            app.leave_board(&server, page);

            assert_eq!(app.find_url(&server), Some(cards), "{page}");
        }
    }

    #[tokio::test]
    async fn closes_a_board_whose_story_takes_its_place_again_and_again() {
        let [first, second] = [1, 2].map(StandIn::name_server);
        let app = TestApp::start(&[&first, &second]);

        for server in [&first, &second] {
            app.show_board(server, server.address.clone());
            app.leave_board(server, "about:blank");
        }

        assert_eq!(app.find_url(&first), Some(first.address.clone()));

        app.leave_board(&first, "about:blank");

        end_soon(async {
            while app.find_url(&first).is_some() {
                sleep(Duration::from_millis(5)).await;
            }
        })
        .await;

        assert_eq!(app.read_start().await, Start::Servers);
        assert!(window::find_start(app.handle()).is_some());
        assert_eq!(app.find_url(&second), Some(second.address));
    }

    #[tokio::test]
    async fn brings_the_board_back_at_a_reload() {
        let (app, server, cards) = show_cards().await;

        // The app did not notice this page.
        app.navigate(&server, "about:blank");
        reload(app.handle(), &server).await.expect("reloads");

        assert_eq!(app.find_url(&server), Some(cards));
    }

    #[tokio::test]
    async fn brings_the_board_back_from_the_list_of_the_servers() {
        let (app, server, cards) = show_cards().await;

        app.navigate(&server, "about:blank");
        start_page::open_server(app.handle(), &server.address)
            .await
            .expect("opens the server");

        assert_eq!(app.find_url(&server), Some(cards));
    }

    #[tokio::test]
    async fn keeps_the_board_of_a_server_without_access_when_a_frame_asks_for_a_sign_in() {
        let stand_in = serve_two_boards().await;
        let app = TestApp::start(&[&stand_in.server()]);
        let board = name_board(&stand_in, "main");

        app.open_board(&stand_in.server(), board.clone());
        check_sign_in(app.handle(), &stand_in.server())
            .await
            .expect("checks");

        assert_eq!(app.find_url(&stand_in.server()), Some(board));
        assert_eq!(stand_in.requests(), Vec::<String>::new());
    }

    #[tokio::test]
    async fn keeps_the_open_board_of_a_server_with_access_too() {
        let server = protect("https://localhost:1");
        let app = TestApp::start(&[&server]);

        app.open_board(&server, server.address.clone());
        check_sign_in(app.handle(), &server).await.expect("checks");

        assert!(window::find_start(app.handle()).is_none());
    }

    #[tokio::test]
    async fn tells_the_end_of_a_session_but_not_of_the_one_that_began_during_the_check() {
        let server = protect("https://design.example.com");
        let app = TestApp::start(&[&server]);
        let item = TestItem::new(&app, &server);

        assert!(
            has_session_ended(app.handle(), &server, async { Some(OpenError::SignedOut) }).await
        );

        let sign_in_during_check = async {
            item.0
                .write(&write_token(&json!(AUDIENCE)))
                .await
                .expect("saves the token");

            Some(OpenError::SignedOut)
        };

        assert!(!has_session_ended(app.handle(), &server, sign_in_during_check).await);
        assert!(
            has_session_ended(app.handle(), &server, async {
                Some(OpenError::AccountRefused)
            })
            .await
        );
    }

    #[tokio::test]
    async fn leaves_the_page_of_a_board_that_a_story_navigates_during_the_load() {
        let server = protect("https://localhost:1");
        let app = TestApp::start(&[&server]);

        window::open_start(app.handle()).expect("opens the start page");
        app.open_board(&server, server.address.clone());
        check_sign_in(app.handle(), &server).await.expect("checks");

        assert_eq!(app.read_start().await, Start::Servers);
    }

    #[tokio::test]
    async fn goes_back_to_the_start_page_when_the_board_itself_needs_a_sign_in() {
        let server = protect("https://localhost:1");
        let app = TestApp::start(&[&server]);

        window::open_board(app.handle(), &server).expect("opens the window");
        check_sign_in(app.handle(), &server).await.expect("checks");

        assert_eq!(app.read_start().await, Start::Server(server.address));
    }

    #[test]
    fn opens_the_board_again_after_a_sign_in_page_or_asks_for_another_account() {
        let server = protect("https://design.example.com");

        for error in [OpenError::SignedOut, OpenError::AccountRefused] {
            assert_eq!(
                find_start_after_sign_in_page(&server, Some(&error)),
                Start::Server(server.address.clone())
            );
        }

        assert_eq!(
            find_start_after_sign_in_page(&server, None),
            Start::Error(server.address.clone(), OpenError::AccountRefused)
        );
    }
}
