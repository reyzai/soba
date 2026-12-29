//! The comments that call this person, on each board of each server. The app asks for them while it runs, and tells of
//! each new one with a notification.

use std::collections::{HashMap, HashSet};
use std::time::Duration;

use serde::Deserialize;
use tauri::{AppHandle, Manager, Runtime, Url};
use tokio::time::sleep;
use uuid::Uuid;

use crate::notification::{self, Notification};
use crate::open_error::OpenError;
use crate::server::Server;
use crate::server_list::Servers;
use crate::{credentials, deep_link, server_check};

const PAUSE: Duration = Duration::from_mins(1);

/// The most notifications of one answer. The rest waits in the Inbox.
const MAX_NOTIFICATIONS: usize = 10;

#[derive(Deserialize)]
struct Inbox {
    items: Vec<Item>,
}

/// The newest comment for this person in a thread that they did not look at.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Item {
    author: Author,
    board: String,
    comment_id: u64,
    /// In UTC and always as long, so the order of the texts is the order of the times.
    created_at: String,
    reason: Reason,
    text: String,
    thread_id: u64,
}

/// A comment of CI has no name.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Author {
    agent_name: Option<String>,
    name: Option<String>,
}

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase")]
enum Reason {
    Mention,
    Reply,
    /// A comment on the person's own board, or a reason of a newer server. It waits in the Inbox of the board.
    #[serde(other)]
    Other,
}

impl Item {
    fn write_notification(&self) -> Option<Notification> {
        let deed = match self.reason {
            Reason::Mention => "mentioned you",
            Reason::Reply => "replied",
            Reason::Other => return None,
        };

        let Author { agent_name, name } = &self.author;
        let author = agent_name
            .as_ref()
            .or(name.as_ref())
            .map_or("CI", |name| name);

        Some(Notification {
            title: format!("{author} {deed}"),
            text: self.text.clone(),
        })
    }

    /// The address of the comment. The board opens its page there.
    fn find_view(&self, server: &Server) -> Url {
        let mut view = server.address.clone();

        view.query_pairs_mut().append_pair("board", &self.board);
        view.set_fragment(Some(&format!("comment={}", self.thread_id)));

        view
    }
}

/// The comments that the app knows of a server.
struct KnownServer {
    ids: HashSet<(String, u64)>,
    /// The time of the newest comment in the first answer. An older one can come later, because the Inbox of a server
    /// has a limit and gets the next one when the person reads a newer one.
    first_time: String,
}

#[derive(Default)]
struct KnownComments(HashMap<Uuid, KnownServer>);

impl KnownComments {
    /// Asks a server, and gives the comments that are new since the last time. The first answer has no new one, because
    /// the person finds those in the Inbox.
    async fn read_new<R: Runtime>(&mut self, app: &AppHandle<R>, server: &Server) -> Vec<Item> {
        let session = match credentials::read(app, server).await {
            Ok(session) => session,
            Err(OpenError::SignedOut) => {
                // Another person can sign in next.
                self.0.remove(&server.id);

                return Vec::new();
            }
            Err(_) => return Vec::new(),
        };

        let token = session.as_ref().map(|session| &session.token);

        // A server from before the Inbox has no answer.
        let Some(Inbox { items }) = server_check::read_answer(server, "api/inbox", token)
            .await
            .and_then(|body| serde_json::from_slice(&body).ok())
        else {
            return Vec::new();
        };

        let known = self.0.entry(server.id).or_insert_with(|| KnownServer {
            ids: HashSet::new(),
            first_time: items
                .iter()
                .map(|item| item.created_at.clone())
                .max()
                .unwrap_or_default(),
        });

        items
            .into_iter()
            .filter(|item| {
                item.created_at > known.first_time
                    && known.ids.insert((item.board.clone(), item.comment_id))
            })
            .collect()
    }
}

/// Asks each server again and again, until the app ends.
pub fn watch<R: Runtime>(app: &AppHandle<R>) {
    let app = app.clone();

    tauri::async_runtime::spawn(async move {
        let mut known = KnownComments::default();

        loop {
            tell_of_new_comments(&app, &mut known).await;
            sleep(PAUSE).await;
        }
    });
}

async fn tell_of_new_comments<R: Runtime>(app: &AppHandle<R>, known: &mut KnownComments) {
    let servers = app.state::<Servers>().list();

    // The board of this Mac has no other person.
    for server in servers.iter().filter(|server| !server.is_this_mac()) {
        let items = known.read_new(app, server).await;

        let notifications = items
            .iter()
            .filter_map(|item| Some((item.write_notification()?, item.find_view(server))))
            .take(MAX_NOTIFICATIONS);

        for (notification, view) in notifications {
            let app = app.clone();
            let address = server.address.clone();

            tauri::async_runtime::spawn(async move {
                if notification::show(&app, notification).await {
                    open_comment(&app, &address, view).await;
                }
            });
        }
    }
}

async fn open_comment<R: Runtime>(app: &AppHandle<R>, address: &Url, view: Url) {
    // The person can remove the server while the notification waits.
    let Some(server) = app.state::<Servers>().find(address) else {
        return;
    };

    if let Err(error) = deep_link::open_view(app, &server, view).await {
        log::error!("The comment did not open: {error}");
    }
}

#[cfg(test)]
mod tests {
    use std::sync::{Arc, Mutex};

    use serde_json::{Value, json};
    use tauri::Manager;
    use tokio::time::{Duration, sleep};

    use super::{KnownComments, tell_of_new_comments};
    use crate::last_view;
    use crate::stand_in::{StandIn, write_answer};
    use crate::test_app::{NotificationAnswers, TestApp, end_soon};

    fn write_item(comment_id: u64, reason: &str, author: &Value) -> Value {
        json!({
            "author": author,
            "board": "live:alice:1",
            "commentId": comment_id,
            "createdAt": format!("2026-12-29T10:00:0{comment_id}.000Z"),
            "reason": reason,
            "text": "Too low?",
            "threadId": 7,
        })
    }

    async fn start_server(items: &Arc<Mutex<Vec<Value>>>) -> StandIn {
        let items = Arc::clone(items);

        StandIn::start(move |_| {
            let items = items.lock().expect("reads the items").clone();

            write_answer("200 OK", &json!({ "items": items }).to_string())
        })
        .await
    }

    #[tokio::test]
    async fn tells_once_of_each_new_comment_that_calls_the_person() {
        let bob = json!({ "id": "bob", "isAgent": false, "kind": "person", "name": "Bob Brown" });
        let udon = json!({
            "agentName": "Udon",
            "id": "bob",
            "isAgent": true,
            "kind": "person",
            "name": "Bob Brown",
        });

        let items = Arc::new(Mutex::new(vec![write_item(2, "mention", &bob)]));
        let stand_in = start_server(&items).await;

        let app = TestApp::start(&[&stand_in.server()]);

        app.handle().manage(NotificationAnswers::default());

        let answers = app.handle().state::<NotificationAnswers>();
        let mut known = KnownComments::default();

        // The person finds an earlier comment in the Inbox.
        tell_of_new_comments(app.handle(), &mut known).await;

        items.lock().expect("adds the items").extend([
            // The person read a newer comment, and this one took its place in the full Inbox.
            write_item(1, "mention", &bob),
            write_item(3, "mention", &bob),
            write_item(4, "reply", &udon),
            write_item(5, "comment", &bob),
            write_item(6, "a-newer-reason", &bob),
            write_item(7, "reply", &json!({ "kind": "ci" })),
        ]);

        for _ in 0..2 {
            tell_of_new_comments(app.handle(), &mut known).await;
        }

        end_soon(async {
            while answers.texts().len() < 3 {
                sleep(Duration::from_millis(5)).await;
            }
        })
        .await;

        let mut texts = answers.texts();

        texts.sort();

        assert_eq!(
            texts,
            [
                "Bob Brown mentioned you: Too low?",
                "CI replied: Too low?",
                "Udon replied: Too low?",
            ]
        );
    }

    #[tokio::test]
    async fn opens_the_comment_after_a_press() {
        let bob = json!({ "id": "bob", "isAgent": false, "kind": "person", "name": "Bob Brown" });
        let items = Arc::new(Mutex::new(Vec::new()));
        let stand_in = start_server(&items).await;

        let server = stand_in.server();
        let app = TestApp::start(&[&server]);

        app.handle().manage(NotificationAnswers::press_each());
        app.show_board(&server, server.address.clone());

        let mut known = KnownComments::default();

        tell_of_new_comments(app.handle(), &mut known).await;
        items
            .lock()
            .expect("adds the item")
            .push(write_item(2, "mention", &bob));
        tell_of_new_comments(app.handle(), &mut known).await;

        let view = format!("{}?board=live%3Aalice%3A1#comment=7", server.address);

        end_soon(async {
            while app.read_board_scripts().is_empty() {
                sleep(Duration::from_millis(5)).await;
            }
        })
        .await;

        assert_eq!(
            last_view::read(app.handle(), &server.address).map(String::from),
            Some(view)
        );
    }

    #[tokio::test]
    async fn stays_quiet_with_a_server_from_before_the_inbox() {
        let stand_in = StandIn::start(|_| write_answer("404 Not Found", "{}")).await;
        let app = TestApp::start(&[&stand_in.server()]);

        app.handle().manage(NotificationAnswers::default());

        let mut known = KnownComments::default();

        for _ in 0..2 {
            tell_of_new_comments(app.handle(), &mut known).await;
        }

        assert_eq!(
            app.handle().state::<NotificationAnswers>().texts(),
            Vec::<String>::new()
        );
    }
}
