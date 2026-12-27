//! The removal of a server from this Mac. The server itself, its boards and its comments stay.
//!
//! The entry of the server goes last. When the app ends before that, the next start goes on.

use std::time::Duration;

use tauri::{AppHandle, Manager, Runtime};
use tokio::time::sleep;
use uuid::Uuid;

use crate::navigation::OngoingNavigation;
use crate::server::Server;
use crate::server_list::Servers;
use crate::{credentials, last_view, window};

/// `WebKit` keeps the web data while the closed window goes away, which takes a moment.
const DATA_ATTEMPTS: u8 = 10;
const DATA_PAUSE: Duration = Duration::from_millis(200);

/// Closes the window of a server and takes the server out of the list. `finish_all` deletes the rest.
pub fn mark<R: Runtime>(app: &AppHandle<R>, server: &Server) -> tauri_plugin_store::Result<()> {
    // A board that is about to open stays closed.
    app.state::<OngoingNavigation>().start();
    window::close_board(app, &server.address);

    app.state::<Servers>().change(app, |servers| {
        servers.edit(server.id, |server| server.is_removed = true);
    })
}

/// Deletes what belongs to each server that is out of the list. A failed part waits for the next start.
pub async fn finish_all<R: Runtime>(app: &AppHandle<R>) {
    for server in app.state::<Servers>().list_removed() {
        if let Err(error) = finish(app, &server).await {
            log::error!("The removal of a server did not end: {error}");
        }
    }
}

async fn finish<R: Runtime>(app: &AppHandle<R>, server: &Server) -> tauri::Result<()> {
    let servers = app.state::<Servers>();

    // The token and the last view belong to the address, and the person can have added it again.
    if servers.find(&server.address).is_none() {
        credentials::delete_token(app, server).await?;
        last_view::delete(app, &server.address);
    }

    delete_web_data(app, server.id).await?;

    servers
        .change(app, |servers| servers.delete(server.id))
        .map_err(|error| tauri::Error::Anyhow(error.into()))
}

/// Deletes the cookies and the storage of a server. One whose board never opened has none.
async fn delete_web_data<R: Runtime>(app: &AppHandle<R>, id: Uuid) -> tauri::Result<()> {
    // The windows of the tests have no web data, and their runtime panics at the question.
    if cfg!(test) {
        return Ok(());
    }

    let mut attempts = 0;

    loop {
        if !app
            .fetch_data_store_identifiers()
            .await?
            .contains(id.as_bytes())
        {
            return Ok(());
        }

        attempts += 1;

        match app.remove_data_store(id.into_bytes()).await {
            Ok(()) => return Ok(()),
            Err(error) if attempts == DATA_ATTEMPTS => return Err(error),
            Err(_) => sleep(DATA_PAUSE).await,
        }
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;
    use tauri::Manager;

    use super::{finish_all, mark};
    use crate::access_token::tests::{AUDIENCE, protect, write_token};
    use crate::keychain_item::tests::TestItem;
    use crate::last_view;
    use crate::server::Server;
    use crate::server_list::Servers;
    use crate::test_app::TestApp;

    /// Starts with an open board and a token of the server.
    async fn start_with_board(server: &Server) -> (TestApp, TestItem) {
        let app = TestApp::start(&[server]);
        let item = TestItem::new(&app, server);

        item.0
            .write(&write_token(&json!(AUDIENCE)))
            .await
            .expect("saves the token");

        app.show_board(server, server.address.clone());
        last_view::save(app.handle(), &server.address, server.address.clone());

        (app, item)
    }

    fn assert_nothing_is_left(app: &TestApp, server: &Server) {
        let servers = app.handle().state::<Servers>();

        assert!(servers.list().is_empty());
        assert!(servers.list_removed().is_empty());
        assert_eq!(app.find_url(server), None);
        assert_eq!(last_view::read(app.handle(), &server.address), None);
        assert_eq!(last_view::read_server(app.handle()), None);
    }

    #[tokio::test]
    async fn leaves_nothing_of_the_server_on_this_mac() {
        let server = protect("https://design.example.com");
        let (app, item) = start_with_board(&server).await;

        mark(app.handle(), &server).expect("marks the server");
        assert!(app.handle().state::<Servers>().list().is_empty());
        finish_all(app.handle()).await;

        assert!(item.0.read().await.is_none());
        assert_nothing_is_left(&app, &server);
    }

    #[tokio::test]
    async fn goes_on_at_the_next_start_after_a_stop_in_the_middle() {
        let server = protect("https://design.example.com");
        let (app, item) = start_with_board(&server).await;

        mark(app.handle(), &server).expect("marks the server");

        let app = app.restart();

        assert!(app.handle().state::<Servers>().list().is_empty());
        finish_all(app.handle()).await;

        assert!(item.0.read().await.is_none());
        assert_nothing_is_left(&app, &server);
    }

    #[tokio::test]
    async fn keeps_the_token_of_a_server_that_the_person_added_again() {
        let server = protect("https://design.example.com");
        let again = protect("https://design.example.com");
        let (app, item) = start_with_board(&server).await;
        let servers = app.handle().state::<Servers>();

        servers
            .change(app.handle(), |servers| {
                servers.edit(server.id, |server| server.is_removed = true);
                servers.add(again.clone());
            })
            .expect("changes the servers");

        finish_all(app.handle()).await;

        assert_eq!(servers.list()[0].id, again.id);
        assert!(servers.list_removed().is_empty());
        assert!(item.0.read().await.is_some());
    }
}
