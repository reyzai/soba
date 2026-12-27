use std::time::Duration;

use reqwest::redirect::Policy;
use reqwest::{Client, Request, Response, StatusCode};
use serde::Deserialize;
use tauri::Url;

use crate::access_token::AccessToken;
use crate::server::{self, Server};

/// The app holds an answer in memory. A list of boards and the keys of a team are far smaller.
const MAX_BODY_BYTES: usize = 1024 * 1024;

#[derive(Debug, PartialEq, Eq)]
pub enum ServerState {
    AccountRefused,
    Failing {
        status: u16,
    },
    /// `boards` holds the names of the boards. A board that runs on this Mac lists none.
    Ready {
        boards: Option<Vec<String>>,
    },
    SignedOut,
    Unreachable,
}

/// Why a server gave no name.
#[derive(Debug, PartialEq, Eq)]
pub enum NameError {
    /// Something answered that is no server of Soba.
    NotSoba,
    /// The server fails, does not answer or refuses the person, so it says nothing about itself.
    Unknown,
}

#[derive(Deserialize)]
struct ServerInfo {
    name: String,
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

/// Asks the server for its boards. The web view reports no failed load, so the app asks first.
pub async fn check(server: &Server, token: Option<&AccessToken>) -> ServerState {
    let token = token.and_then(|token| token.expose(server));

    let Ok(client) = build_client() else {
        return ServerState::Unreachable;
    };

    let request = server
        .address
        .join("api/boards")
        .ok()
        .and_then(|url| build_request(&client, url, token));

    let Some(request) = request else {
        return ServerState::Unreachable;
    };

    let Ok(answer) = client.execute(request).await else {
        return ServerState::Unreachable;
    };

    if let Some(refusal) = read_refusal(server, token, answer.status()) {
        return refusal;
    }

    ServerState::Ready {
        boards: read_boards(answer).await,
    }
}

/// Asks the server for the name that its team gave it.
pub async fn read_name(server: &Server, token: Option<&AccessToken>) -> Result<String, NameError> {
    let token = token.and_then(|token| token.expose(server));
    let client = build_client().map_err(|_| NameError::Unknown)?;
    let url = server
        .address
        .join("api/server")
        .map_err(|_| NameError::Unknown)?;

    let request = build_request(&client, url, token).ok_or(NameError::Unknown)?;

    let answer = client
        .execute(request)
        .await
        .map_err(|_| NameError::Unknown)?;

    if answer.status() == StatusCode::NOT_FOUND {
        return Err(NameError::NotSoba);
    }

    if !answer.status().is_success() {
        return Err(NameError::Unknown);
    }

    let body = read_body(answer).await.ok_or(NameError::NotSoba)?;

    serde_json::from_slice(&body)
        .ok()
        .and_then(|ServerInfo { name }| server::read_name(&name))
        .ok_or(NameError::NotSoba)
}

fn build_request(client: &Client, url: Url, token: Option<&str>) -> Option<Request> {
    let mut request = client.get(url);

    // Access takes a token of `cloudflared` from this header, in place of the browser's cookie.
    if let Some(token) = token {
        request = request.header("cf-access-token", token);
    }

    request.build().ok()
}

/// The state that a status stands for, unless the server lets the person in.
fn read_refusal(server: &Server, token: Option<&str>, status: StatusCode) -> Option<ServerState> {
    let is_forbidden = matches!(status, StatusCode::UNAUTHORIZED | StatusCode::FORBIDDEN);
    let is_refused = is_forbidden || status.is_redirection();

    if is_refused && server.access().is_some() {
        return Some(if is_forbidden && token.is_some() {
            ServerState::AccountRefused
        } else {
            ServerState::SignedOut
        });
    }

    (is_refused || status.is_server_error()).then_some(ServerState::Failing {
        status: status.as_u16(),
    })
}

/// Reads the body of an answer, or nothing when it breaks off or is too large.
pub async fn read_body(mut answer: Response) -> Option<Vec<u8>> {
    let mut body = Vec::new();

    while let Some(chunk) = answer.chunk().await.ok()? {
        if body.len() + chunk.len() > MAX_BODY_BYTES {
            return None;
        }

        body.extend_from_slice(&chunk);
    }

    Some(body)
}

async fn read_boards(answer: Response) -> Option<Vec<String>> {
    let body = read_body(answer).await?;
    let list: BoardList = serde_json::from_slice(&body).ok()?;

    Some(list.boards.into_iter().map(|board| board.name).collect())
}

#[cfg(test)]
mod tests {
    use reqwest::{Client, StatusCode};
    use serde_json::json;
    use tokio::net::TcpListener;

    use super::{MAX_BODY_BYTES, ServerState, build_request, check, read_refusal};
    use crate::access_token::AccessToken;
    use crate::access_token::tests::{AUDIENCE, protect, write_token};
    use crate::stand_in::{StandIn, write_answer};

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
            ServerState::Ready {
                boards: Some(vec!["main".to_owned(), "cards".to_owned()])
            }
        );

        let requests = stand_in.requests();

        assert!(requests[0].starts_with("GET /api/boards "));
    }

    #[tokio::test]
    async fn takes_a_server_with_no_board_list_as_ready() {
        let stand_in = StandIn::start(|_| write_answer("404 Not Found", "")).await;

        assert_eq!(
            check(&stand_in.server(), None).await,
            ServerState::Ready { boards: None }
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

            assert_eq!(
                check(&stand_in.server(), None).await,
                ServerState::Ready { boards }
            );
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

        check(&protect(stand_in.server().address.as_str()), Some(&token)).await;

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
                Some(ServerState::SignedOut)
            );
        }
    }

    #[test]
    fn refuses_the_account_when_a_token_does_not_help() {
        let server = protect("https://design.example.com");

        for status in [StatusCode::UNAUTHORIZED, StatusCode::FORBIDDEN] {
            assert_eq!(
                read_refusal(&server, Some("a.valid.token"), status),
                Some(ServerState::AccountRefused)
            );
        }
    }

    #[tokio::test]
    async fn asks_for_no_sign_in_when_the_server_has_none() {
        for status in ["302 Found", "401 Unauthorized", "403 Forbidden"] {
            let stand_in = StandIn::start(move |_| write_answer(status, "")).await;
            let state = check(&stand_in.server(), None).await;

            assert!(matches!(state, ServerState::Failing { .. }), "{status}");
        }
    }

    #[tokio::test]
    async fn reports_the_status_of_a_failing_server() {
        let stand_in = StandIn::start(|_| write_answer("502 Bad Gateway", "")).await;

        assert_eq!(
            check(&stand_in.server(), None).await,
            ServerState::Failing { status: 502 }
        );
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
            ServerState::Unreachable
        );
    }
}
