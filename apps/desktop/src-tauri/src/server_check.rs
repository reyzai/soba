use std::time::Duration;

use reqwest::redirect::Policy;
use reqwest::{Client, Request, Response, StatusCode};
use semver::Version;
use serde::Deserialize;
use tauri::Url;

use crate::access_token::AccessToken;
use crate::open_error::OpenError;
use crate::server::{self, Server};

/// The app holds an answer in memory. A list of boards and the keys of a team are far smaller.
const MAX_BODY_BYTES: usize = 1024 * 1024;

/// Why a server gave no name.
#[derive(Debug, PartialEq, Eq)]
pub enum NameError {
    /// Something answered that is no server of Soba.
    NotSoba,
    /// The server fails, does not answer, refuses the person or is from before the name.
    Unknown,
}

/// What a server tells about itself.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerInfo {
    pub name: String,
    /// The oldest app that can show its boards. A server from before this field has none.
    lowest_app_version: Option<String>,
}

impl ServerInfo {
    /// The version that the server needs, when this app is older.
    pub fn find_newer_app(&self, own: &Version) -> Option<String> {
        let lowest: Version = self.lowest_app_version.as_deref()?.parse().ok()?;

        (lowest > *own).then(|| lowest.to_string())
    }
}

#[derive(Deserialize)]
struct BoardList {
    boards: Vec<Board>,
}

#[derive(Deserialize)]
struct Board {
    name: String,
}

/// Builds the client of each request to a server. It follows no redirect, so no other host gets an answer or a token.
pub fn build_client() -> reqwest::Result<Client> {
    Client::builder()
        .redirect(Policy::none())
        // A server on another continent answers in well under a second.
        .timeout(Duration::from_secs(8))
        .build()
}

/// Asks the server for the names of its boards. A board that runs on this Mac lists none. The web view reports no
/// failed load, so the app asks first.
pub async fn check(
    server: &Server,
    token: Option<&AccessToken>,
) -> Result<Option<Vec<String>>, OpenError> {
    let token = token.and_then(|token| token.expose(server));

    let answer = send(server, "api/boards", token)
        .await
        .ok_or(OpenError::Unreachable)?;

    if let Some(refusal) = read_refusal(server, token, answer.status()) {
        return Err(refusal);
    }

    let body = read_body(answer)
        .await
        .map_err(|_| OpenError::Unreachable)?;

    Ok(body.and_then(|body| read_boards(&body)))
}

/// Asks the server for the name that its team gave it. A server from before the name still lists its boards.
pub async fn read_name(server: &Server, token: Option<&AccessToken>) -> Result<String, NameError> {
    let answer = send(
        server,
        "api/server",
        token.and_then(|token| token.expose(server)),
    )
    .await
    .ok_or(NameError::Unknown)?;

    if answer.status().is_success() {
        let body = read_body(answer).await.map_err(|_| NameError::Unknown)?;

        if let Some(info) = body.and_then(|body| parse_info(&body)) {
            return Ok(info.name);
        }
    } else if answer.status() != StatusCode::NOT_FOUND {
        return Err(NameError::Unknown);
    }

    match check(server, token).await {
        Ok(None) => Err(NameError::NotSoba),
        Ok(Some(_)) | Err(_) => Err(NameError::Unknown),
    }
}

/// Asks the server what it tells about itself. One that fails, or is from before this answer, gives nothing.
pub async fn read_info(server: &Server, token: Option<&AccessToken>) -> Option<ServerInfo> {
    parse_info(&read_answer(server, "api/server", token).await?)
}

/// Reads what the server answers at a path, or nothing when it does not serve it to this person.
pub async fn read_answer(
    server: &Server,
    path: &str,
    token: Option<&AccessToken>,
) -> Option<Vec<u8>> {
    let token = token.and_then(|token| token.expose(server));

    let answer = send(server, path, token)
        .await
        .filter(|answer| answer.status().is_success())?;

    read_body(answer).await.ok()?
}

fn parse_info(body: &[u8]) -> Option<ServerInfo> {
    let info: ServerInfo = serde_json::from_slice(body).ok()?;
    let name = server::read_name(&info.name)?;

    Some(ServerInfo { name, ..info })
}

/// Sends a request, or gives nothing when no answer comes back.
async fn send(server: &Server, path: &str, token: Option<&str>) -> Option<Response> {
    let client = build_client().ok()?;
    let request = build_request(&client, server.address.join(path).ok()?, token)?;

    client.execute(request).await.ok()
}

fn build_request(client: &Client, url: Url, token: Option<&str>) -> Option<Request> {
    let mut request = client.get(url);

    // Access takes a token of `cloudflared` from this header, in place of the browser's cookie.
    if let Some(token) = token {
        request = request.header("cf-access-token", token);
    }

    request.build().ok()
}

/// The error that a status stands for, unless the server lets the person in.
fn read_refusal(server: &Server, token: Option<&str>, status: StatusCode) -> Option<OpenError> {
    let is_forbidden = matches!(status, StatusCode::UNAUTHORIZED | StatusCode::FORBIDDEN);
    let is_refused = is_forbidden || status.is_redirection();

    if is_refused && server.access().is_some() {
        return Some(if is_forbidden && token.is_some() {
            OpenError::AccountRefused
        } else {
            OpenError::SignedOut
        });
    }

    (is_refused || is_fault(status)).then_some(OpenError::Failing {
        status: status.as_u16(),
    })
}

/// Whether the server fails or limits the requests, so its answer says nothing about what it is.
pub fn is_fault(status: StatusCode) -> bool {
    status.is_server_error() || status == StatusCode::TOO_MANY_REQUESTS
}

/// Reads the body of an answer, or nothing when it is too large.
///
/// # Errors
///
/// Fails when the body breaks off.
pub async fn read_body(mut answer: Response) -> reqwest::Result<Option<Vec<u8>>> {
    let mut body = Vec::new();

    while let Some(chunk) = answer.chunk().await? {
        if body.len() + chunk.len() > MAX_BODY_BYTES {
            return Ok(None);
        }

        body.extend_from_slice(&chunk);
    }

    Ok(Some(body))
}

fn read_boards(body: &[u8]) -> Option<Vec<String>> {
    let list: BoardList = serde_json::from_slice(body).ok()?;

    Some(list.boards.into_iter().map(|board| board.name).collect())
}

#[cfg(test)]
mod tests {
    use reqwest::{Client, StatusCode};
    use serde_json::json;
    use tokio::net::TcpListener;

    use super::{MAX_BODY_BYTES, build_request, check, read_refusal};
    use crate::access_token::AccessToken;
    use crate::access_token::tests::{AUDIENCE, protect, write_token};
    use crate::open_error::OpenError;
    use crate::stand_in::{StandIn, break_off, write_answer};

    #[tokio::test]
    async fn names_the_boards_of_a_ready_server() {
        let stand_in = StandIn::start(|_| {
            write_answer(
                "200 OK",
                r#"{"boards":[{"name":"main","owner":"a@example.com"},{"name":"cards"}]}"#,
            )
        })
        .await;

        assert_eq!(
            check(&stand_in.server(), None).await,
            Ok(Some(vec!["main".to_owned(), "cards".to_owned()]))
        );

        let requests = stand_in.requests();

        assert!(requests[0].starts_with("GET /api/boards "));
    }

    #[tokio::test]
    async fn takes_a_server_with_no_board_list_as_ready() {
        let stand_in = StandIn::start(|_| write_answer("404 Not Found", "")).await;

        assert_eq!(check(&stand_in.server(), None).await, Ok(None));
    }

    #[tokio::test]
    async fn is_unreachable_when_the_answer_breaks_off() {
        let stand_in = StandIn::start(|_| break_off(r#"{"boards":[{"name":"#)).await;

        assert_eq!(
            check(&stand_in.server(), None).await,
            Err(OpenError::Unreachable)
        );
    }

    #[tokio::test]
    async fn reads_no_answer_without_end() {
        let write_list = |size: usize| {
            let start = r#"{"boards":[],"more":""#;
            let rest = "a".repeat(size - start.len() - 2);

            format!("{start}{rest}\"}}")
        };

        for (size, boards) in [(MAX_BODY_BYTES, Some(vec![])), (MAX_BODY_BYTES + 1, None)] {
            let list = write_list(size);
            let stand_in = StandIn::start(move |_| write_answer("200 OK", &list)).await;

            assert_eq!(check(&stand_in.server(), None).await, Ok(boards));
        }
    }

    #[tokio::test]
    async fn keeps_the_token_from_a_program_on_this_mac_that_acts_as_access() {
        let stand_in = StandIn::start(|_| {
            write_answer(
                "302 Found\r\nlocation: https://team.cloudflareaccess.com/cdn-cgi/access/login",
                "",
            )
        })
        .await;
        let token = AccessToken::parse(&write_token(&json!(AUDIENCE))).expect("parses the token");

        check(&protect(stand_in.server().address.as_str()), Some(&token))
            .await
            .expect_err("refuses");

        let requests = stand_in.requests();

        assert_eq!(requests.len(), 1);
        assert!(!requests[0].contains("cf-access-token"));
    }

    #[test]
    fn gives_the_token_to_the_server_that_access_protects() {
        let server = protect("https://design.example.com");

        let request =
            build_request(&Client::new(), server.address, Some("a.valid.token")).expect("builds");

        assert_eq!(request.headers()["cf-access-token"], "a.valid.token");
    }

    #[test]
    fn is_signed_out_until_access_gets_a_token() {
        let server = protect("https://design.example.com");

        for status in [
            StatusCode::FOUND,
            StatusCode::UNAUTHORIZED,
            StatusCode::FORBIDDEN,
        ] {
            assert_eq!(
                read_refusal(&server, None, status),
                Some(OpenError::SignedOut)
            );
        }
    }

    #[test]
    fn refuses_the_account_when_a_token_does_not_help() {
        let server = protect("https://design.example.com");

        for status in [StatusCode::UNAUTHORIZED, StatusCode::FORBIDDEN] {
            assert_eq!(
                read_refusal(&server, Some("a.valid.token"), status),
                Some(OpenError::AccountRefused)
            );
        }
    }

    #[tokio::test]
    async fn asks_for_no_sign_in_when_the_server_has_none() {
        for status in ["302 Found", "401 Unauthorized", "403 Forbidden"] {
            let stand_in = StandIn::start(move |_| write_answer(status, "")).await;
            let state = check(&stand_in.server(), None).await;

            assert!(matches!(state, Err(OpenError::Failing { .. })), "{status}");
        }
    }

    #[tokio::test]
    async fn reports_the_status_of_a_failing_server() {
        for (answer, status) in [("429 Too Many Requests", 429), ("502 Bad Gateway", 502)] {
            let stand_in = StandIn::start(move |_| write_answer(answer, "")).await;

            assert_eq!(
                check(&stand_in.server(), None).await,
                Err(OpenError::Failing { status })
            );
        }
    }

    #[tokio::test]
    async fn is_unreachable_when_nothing_listens() {
        let listener = TcpListener::bind("127.0.0.1:0")
            .await
            .expect("binds a port");

        let port = listener.local_addr().expect("reads the port").port();

        drop(listener);

        assert_eq!(
            check(&StandIn::name_server(port), None).await,
            Err(OpenError::Unreachable)
        );
    }
}
