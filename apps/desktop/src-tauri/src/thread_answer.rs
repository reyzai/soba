//! The answer of an agent, as a comment in the thread of the mention. The app sends it in the name of the person.

use reqwest::header::CONTENT_TYPE;
use serde_json::json;
use tauri::{AppHandle, Runtime, Url};
use uuid::Uuid;

use crate::agents::Agent;
use crate::credentials;
use crate::server::Server;
use crate::server_check::build_client;

pub struct ThreadAnswer<'run> {
    pub board: &'run str,
    pub thread_id: u32,
    pub agent: Agent,
    /// The same ID makes no second comment, so the app can send the answer again after a failure.
    pub request_id: Uuid,
    pub text: &'run str,
}

/// # Errors
///
/// Fails when no comment is there: the server did not answer, or it refused.
pub async fn send<R: Runtime>(
    app: &AppHandle<R>,
    server: &Server,
    answer: &ThreadAnswer<'_>,
) -> Result<(), String> {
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

    let status = request
        .send()
        .await
        .map_err(|error| error.to_string())?
        .status();

    if status.is_success() {
        Ok(())
    } else {
        Err(format!("the server answered with {status}"))
    }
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
