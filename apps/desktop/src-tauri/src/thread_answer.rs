//! The answer of an agent, as a comment in the thread of the mention. The app sends it in the name of the person.

use reqwest::StatusCode;
use reqwest::header::CONTENT_TYPE;
use serde_json::json;
use tauri::{AppHandle, Runtime, Url};
use uuid::Uuid;

use crate::agents::Agent;
use crate::credentials;
use crate::server::Server;
use crate::server_check::build_client;

/// The refusals that say nothing about the answer itself.
const LATER: [StatusCode; 4] = [
    StatusCode::UNAUTHORIZED,
    StatusCode::FORBIDDEN,
    StatusCode::REQUEST_TIMEOUT,
    StatusCode::TOO_MANY_REQUESTS,
];

pub struct ThreadAnswer<'run> {
    pub board: &'run str,
    pub thread_id: u32,
    pub agent: Agent,
    /// The same ID makes no second comment, so the app can send the answer again after a failure.
    pub request_id: Uuid,
    pub text: &'run str,
}

/// Why no comment is there.
#[derive(Debug)]
pub enum SendError {
    /// A later try can work, such as after the next sign-in.
    Failed(String),
    /// The server will not take this answer, such as for a thread that is full or gone.
    Refused(StatusCode),
}

/// # Errors
///
/// Fails when no comment is there.
pub async fn send<R: Runtime>(
    app: &AppHandle<R>,
    server: &Server,
    answer: &ThreadAnswer<'_>,
) -> Result<(), SendError> {
    let status = post(app, server, answer).await.map_err(SendError::Failed)?;

    if status.is_success() {
        Ok(())
    } else if status.is_client_error() && !LATER.contains(&status) {
        Err(SendError::Refused(status))
    } else {
        Err(SendError::Failed(format!(
            "the server answered with {status}"
        )))
    }
}

async fn post<R: Runtime>(
    app: &AppHandle<R>,
    server: &Server,
    answer: &ThreadAnswer<'_>,
) -> Result<StatusCode, String> {
    let session = credentials::read(app, server)
        .await
        .map_err(|error| format!("{error:?}"))?;

    let token = session
        .as_ref()
        .and_then(|session| session.token.expose(server));

    let url = write_url(server, answer).ok_or("the address takes no path")?;

    let mut request = build_client()
        .map_err(|error| error.to_string())?
        .post(url)
        .header(CONTENT_TYPE, "application/json")
        .body(
            json!({
                "agentName": answer.agent.name(),
                "requestId": answer.request_id,
                "text": answer.text,
            })
            .to_string(),
        );

    // Access takes a token of `cloudflared` from this header, in place of the browser's cookie.
    if let Some(token) = token {
        request = request.header("cf-access-token", token);
    }

    request
        .send()
        .await
        .map(|answer| answer.status())
        .map_err(|error| error.to_string())
}

/// The name of a board can hold a slash, and it stays one part of the path.
fn write_url(server: &Server, answer: &ThreadAnswer<'_>) -> Option<Url> {
    let mut url = server.address.clone();

    url.path_segments_mut().ok()?.clear().extend([
        "api",
        "boards",
        answer.board,
        "threads",
        &answer.thread_id.to_string(),
        "comments",
    ]);

    Some(url)
}
