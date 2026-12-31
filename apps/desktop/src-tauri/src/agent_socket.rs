//! The way of an agent into the app: a socket in the data folder, which only the programs of the person can open. The MCP
//! server of Soba asks there for a view in the app and for the picture of a page.
//!
//! An agent names only a server that the person added. It gets a picture and never a token.

use std::fs::{self, Permissions};
use std::io;
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};

use base64::Engine;
use base64::prelude::BASE64_STANDARD;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, Runtime, Url};
use tokio::io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader};
use tokio::net::{UnixListener, UnixStream};

use crate::credentials::SessionToken;
use crate::deep_link::LONGEST_LINK;
use crate::open_error::OpenError;
use crate::page_picture::{self, PageErrors, PageView};
use crate::server::Server;
use crate::server_list::Servers;
use crate::{access_cookies, credentials, deep_link, server_check, window};

const FILE: &str = "agents.sock";

/// Only the person can read and write.
const OWN_MODE: u32 = 0o600;

const LONGEST_REQUEST: u64 = 16 * 1024;

/// The settings of a team allow no larger screen.
const LONGEST_SCREEN: u16 = 10_000;

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
enum Request {
    Open { view: Url },
    TakePicture(PageView),
}

#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(tag = "type", rename_all = "camelCase")]
enum Answer {
    Opened,
    Picture {
        /// A PNG file in Base64.
        data: String,
        #[serde(flatten)]
        errors: PageErrors,
    },
    Failed {
        reason: Failure,
    },
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
enum Failure {
    /// The app does not know the request, such as one of a newer MCP server.
    BadRequest,
    /// `WebKit` gave no picture, or no window opened.
    NotShown,
    SignedOut,
    /// The person has no such server in the app.
    UnknownServer,
    Unreachable,
}

/// Listens until the app ends. Only the first copy of the app comes here, so a file that is there belongs to an earlier
/// run.
pub fn start<R: Runtime>(app: &AppHandle<R>) {
    let app = app.clone();

    tauri::async_runtime::spawn(async move {
        let listener = find_file(&app)
            .map_err(io::Error::other)
            .and_then(|file| bind(&file));

        match listener {
            Ok(listener) => serve(&app, &listener).await,
            Err(error) => log::error!("No agent can reach the app: {error}"),
        }
    });
}

fn find_file<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<PathBuf> {
    Ok(app.path().app_data_dir()?.join(FILE))
}

fn bind(file: &Path) -> io::Result<UnixListener> {
    if let Some(folder) = file.parent() {
        fs::create_dir_all(folder)?;
    }

    match fs::remove_file(file) {
        Err(error) if error.kind() != io::ErrorKind::NotFound => return Err(error),
        Ok(()) | Err(_) => {}
    }

    let listener = UnixListener::bind(file)?;

    fs::set_permissions(file, Permissions::from_mode(OWN_MODE))?;

    Ok(listener)
}

async fn serve<R: Runtime>(app: &AppHandle<R>, listener: &UnixListener) {
    loop {
        match listener.accept().await {
            Ok((connection, _)) => {
                let app = app.clone();

                tauri::async_runtime::spawn(async move {
                    if let Err(error) = answer(&app, connection).await {
                        log::warn!("An agent got no answer: {error}");
                    }
                });
            }
            Err(error) => {
                log::error!("The app no longer listens to the agents: {error}");

                return;
            }
        }
    }
}

/// Each connection carries one request and one answer, as one line of JSON each.
async fn answer<R: Runtime>(app: &AppHandle<R>, mut connection: UnixStream) -> io::Result<()> {
    let (reader, mut writer) = connection.split();
    let mut request = String::new();

    BufReader::new(reader.take(LONGEST_REQUEST))
        .read_line(&mut request)
        .await?;

    let answer = match serde_json::from_str(&request) {
        Ok(request) => run(app, request)
            .await
            .unwrap_or_else(|reason| Answer::Failed { reason }),
        Err(_) => Answer::Failed {
            reason: Failure::BadRequest,
        },
    };

    let mut line = serde_json::to_vec(&answer)?;

    line.push(b'\n');
    writer.write_all(&line).await?;

    writer.shutdown().await
}

async fn run<R: Runtime>(app: &AppHandle<R>, request: Request) -> Result<Answer, Failure> {
    match request {
        Request::Open { view } => open(app, view).await,
        Request::TakePicture(view) => take_picture(app, view).await,
    }
}

async fn open<R: Runtime>(app: &AppHandle<R>, view: Url) -> Result<Answer, Failure> {
    if view.as_str().len() > LONGEST_LINK {
        return Err(Failure::BadRequest);
    }

    let server = app
        .state::<Servers>()
        .list()
        .into_iter()
        .find(|server| server.is_board(&view))
        .ok_or(Failure::UnknownServer)?;

    deep_link::open_view(app, &server, view)
        .await
        .map_err(|error| {
            log::error!("The view of an agent did not open: {error}");

            Failure::NotShown
        })?;

    window::focus(app);

    Ok(Answer::Opened)
}

async fn take_picture<R: Runtime>(app: &AppHandle<R>, view: PageView) -> Result<Answer, Failure> {
    let sides = 1..=LONGEST_SCREEN;

    if !sides.contains(&view.width) || !sides.contains(&view.height) {
        return Err(Failure::BadRequest);
    }

    let server =
        find_page_server(&app.state::<Servers>(), &view.page).ok_or(Failure::UnknownServer)?;

    // It comes before the token, so no cookie waits for a turn.
    let turn = page_picture::wait_for_turn()
        .await
        .ok_or(Failure::NotShown)?;

    let session = credentials::read(app, &server)
        .await
        .map_err(|error| read_failure(&error))?;

    let token = session.as_ref().map(|session| &session.token);

    server_check::check(&server, token)
        .await
        .map_err(|error| read_failure(&error))?;

    if let Some(session) = &session {
        let still_signed_in = credentials::lock_session(app, &server, session)
            .await
            .map_err(|error| read_failure(&error))?;

        access_cookies::lend(app, &server, &session.token).await;
        drop(still_signed_in);
    }

    let picture = page_picture::take(app, &server, view).await;

    if let Some(session) = &session {
        take_cookies_back(app, &server, session).await;
    }

    drop(turn);

    let picture = picture.ok_or(Failure::NotShown)?;

    Ok(Answer::Picture {
        data: BASE64_STANDARD.encode(picture.png),
        errors: picture.errors,
    })
}

/// The server of a page. Each worktree can run its own board on this Mac, at a port that is not in the list.
fn find_page_server(servers: &Servers, page: &Url) -> Option<Server> {
    let servers = servers.list();

    if let Some(server) = servers.iter().find(|server| server.serves_page(page)) {
        return Some(server.clone());
    }

    let mut this_mac = servers.into_iter().find(Server::is_this_mac)?;

    this_mac.address.set_port(page.port()).ok()?;

    this_mac.serves_page(page).then_some(this_mac)
}

/// An open board has the same cookies, and keeps them until the person signs out.
async fn take_cookies_back<R: Runtime>(
    app: &AppHandle<R>,
    server: &Server,
    session: &SessionToken,
) {
    let has_signed_out = credentials::count_sign_outs(app, server).await != session.sign_outs;

    if has_signed_out || window::find_board(app, server).is_none() {
        access_cookies::take_back(app, server).await;
    }
}

const fn read_failure(error: &OpenError) -> Failure {
    match error {
        OpenError::SignedOut | OpenError::AccountRefused | OpenError::SignInFailed => {
            Failure::SignedOut
        }
        _ => Failure::Unreachable,
    }
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::os::unix::fs::PermissionsExt;

    use serde_json::{Value, json};
    use tauri::test::MockRuntime;
    use tauri::{AppHandle, Manager};
    use tempfile::TempDir;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    use tokio::net::UnixStream;

    use super::{bind, find_page_server, serve};
    use crate::access_token::tests::protect;
    use crate::server_list::Servers;
    use crate::start_page::Start;
    use crate::test_app::{TestApp, end_soon};

    /// Sends one request to the socket of an app, as the MCP server does.
    async fn ask(app: &AppHandle<MockRuntime>, request: &str) -> Value {
        let folder = TempDir::new().expect("makes a folder");
        let file = folder.path().join("agents.sock");
        let listener = bind(&file).expect("listens");
        let app = app.clone();
        let serving = tokio::spawn(async move { serve(&app, &listener).await });

        let answer = end_soon(async {
            let mut connection = UnixStream::connect(&file).await.expect("connects");
            let mut answer = String::new();

            connection
                .write_all(format!("{request}\n").as_bytes())
                .await
                .expect("asks");
            connection
                .read_to_string(&mut answer)
                .await
                .expect("reads the answer");

            answer
        })
        .await;

        serving.abort();

        serde_json::from_str(&answer).expect("parses the answer")
    }

    fn write_open(view: &str) -> String {
        json!({ "type": "open", "view": view }).to_string()
    }

    fn write_picture(page: &str, width: u32) -> String {
        json!({ "type": "takePicture", "page": page, "width": width, "height": 844, "theme": "light" })
            .to_string()
    }

    #[tokio::test]
    async fn opens_a_view_of_a_server_that_the_person_has() {
        let team = protect("https://design.example.com");
        let app = TestApp::start(&[&team]);

        app.show_board(&team, team.address.clone());

        let view = "https://design.example.com/?board=main#screen=Cart";

        assert_eq!(
            ask(app.handle(), &write_open(view)).await,
            json!({ "type": "opened" })
        );

        let scripts = app.read_board_scripts();

        assert!(scripts.iter().any(|script| script.contains(view)));
    }

    #[tokio::test]
    async fn opens_no_other_address() {
        let team = protect("https://design.example.com");
        let app = TestApp::start(&[&team]);

        for view in [
            "https://design.example.com.evil.test/",
            "https://design.example.com/api/boards",
            "https://pages.design.example.com/web/iframe.html",
            "file:///etc/hosts",
        ] {
            assert_eq!(
                ask(app.handle(), &write_open(view)).await,
                json!({ "type": "failed", "reason": "unknownServer" }),
                "{view}"
            );
        }

        assert_eq!(app.read_start().await, Start::Servers);
    }

    #[tokio::test]
    async fn draws_only_a_page_of_a_server_that_the_person_has() {
        let team = protect("https://design.example.com");
        let app = TestApp::start(&[&team]);

        for page in [
            "https://example.org/",
            "https://design.example.com/",
            "file:///etc/hosts",
        ] {
            assert_eq!(
                ask(app.handle(), &write_picture(page, 390)).await,
                json!({ "type": "failed", "reason": "unknownServer" }),
                "{page}"
            );
        }
    }

    #[tokio::test]
    async fn says_that_it_does_not_know_a_request() {
        let app = TestApp::start(&[]);

        for request in [
            "",
            "{}",
            r#"{ "type": "readToken" }"#,
            &write_picture("http://pages.localhost:6013/", 60_000),
        ] {
            assert_eq!(
                ask(app.handle(), request).await,
                json!({ "type": "failed", "reason": "badRequest" }),
                "{request}"
            );
        }
    }

    #[tokio::test]
    async fn finds_the_board_of_another_worktree_on_this_mac() {
        let section = json!({
            "thisMac": {
                "address": "http://localhost:6013",
                "name": "This Mac",
                "startCommand": "bun run start",
            },
        });
        let app = TestApp::start_with(&json!([]), &section);
        let servers = app.handle().state::<Servers>();

        let find = |page: &str| {
            find_page_server(&servers, &page.parse().expect("parses the page"))
                .map(|server| server.address.to_string())
        };

        assert_eq!(
            find("http://pages.localhost:6015/web/iframe.html").as_deref(),
            Some("http://localhost:6015/")
        );
        assert_eq!(find("http://localhost:6015/"), None);
        assert_eq!(find("http://pages.example.org:6015/"), None);
    }

    #[tokio::test]
    async fn takes_the_place_of_an_earlier_socket_and_lets_nobody_else_in() {
        let folder = TempDir::new().expect("makes a folder");
        let file = folder.path().join("data/agents.sock");

        drop(bind(&file).expect("listens"));
        assert!(file.exists());

        let _listener = bind(&file).expect("listens again");
        let mode = fs::metadata(&file)
            .expect("reads the file")
            .permissions()
            .mode();

        assert_eq!(mode & 0o777, 0o600);
    }
}
