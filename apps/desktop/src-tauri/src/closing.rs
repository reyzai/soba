//! The close of the board by the person. The app goes back to its start page and does not end.

use tauri::{AppHandle, Runtime};

use crate::server::Server;
use crate::sheet::{self, Answer, Sheet};
use crate::start_page::{self, Start};
use crate::{last_view, window};

/// Closes the board of a server in favour of the list of the servers. The next start of the app shows that list too. A
/// start page that is there stays as it is.
pub async fn close<R: Runtime>(app: &AppHandle<R>, server: &Server) -> tauri::Result<()> {
    if let Some((unsent, board)) = window::find_unsent_text(app).await
        && unsent.address == server.address
        && sheet::show(&board, describe_unsent(&server.name())).await != Answer::Confirmed
    {
        return Ok(());
    }

    // The app ends with its last window, so the start page opens first.
    if window::find_start(app).is_none() {
        start_page::show(app, Start::Servers).await?;
    }

    window::close_board(app, &server.address);
    last_view::forget_server(app);

    Ok(())
}

fn describe_unsent(server: &str) -> Sheet {
    Sheet {
        title: "Close the board without sending your text?".to_owned(),
        text: sheet::write_unsent_text(server, "the board closes"),
        confirm: "Close",
        cancel: Some("Cancel"),
    }
}

#[cfg(test)]
mod tests {
    use tauri::Manager;

    use super::close;
    use crate::last_view;
    use crate::server::Server;
    use crate::sheet::Answer;
    use crate::stand_in::StandIn;
    use crate::start_page::{self, Start};
    use crate::test_app::{SheetAnswers, TestApp};
    use crate::window;

    fn show_board() -> (TestApp, Server) {
        let server = StandIn::name_server(1);
        let app = TestApp::start(&[&server]);

        app.show_board(&server, server.address.clone());

        (app, server)
    }

    /// Whether the board and the start page are there.
    fn have_windows(app: &TestApp, server: &Server) -> [bool; 2] {
        [
            app.find_url(server).is_some(),
            window::find_start(app.handle()).is_some(),
        ]
    }

    #[tokio::test]
    async fn goes_back_to_the_list_of_the_servers() {
        let (app, server) = show_board();
        let view = server
            .address
            .join("?board=main#screen=Cart")
            .expect("parses the view");

        last_view::save(app.handle(), &server.address, server.address.clone());
        app.navigate(&server, view.as_str());
        close(app.handle(), &server).await.expect("closes");

        assert_eq!(have_windows(&app, &server), [false, true]);
        assert_eq!(app.read_start().await, Start::Servers);
        assert_eq!(last_view::read(app.handle(), &server.address), Some(view));

        // The next start of the app shows the list too.
        assert_eq!(last_view::read_server(app.handle()), None);
    }

    #[tokio::test]
    async fn asks_before_it_takes_a_text_along() {
        let (app, server) = show_board();
        let answers = SheetAnswers::new(&[Answer::Cancelled, Answer::Confirmed]);

        app.write_comment(&server);
        app.handle().manage(answers);

        close(app.handle(), &server).await.expect("stays");

        assert_eq!(have_windows(&app, &server), [true, false]);

        close(app.handle(), &server).await.expect("closes");

        assert_eq!(have_windows(&app, &server), [false, true]);
        assert_eq!(
            app.handle().state::<SheetAnswers>().titles(),
            ["Close the board without sending your text?"; 2]
        );
    }

    #[tokio::test]
    async fn leaves_the_start_page_as_it_is() {
        let (app, server) = show_board();

        start_page::show(app.handle(), Start::NewServer)
            .await
            .expect("shows the form");
        close(app.handle(), &server).await.expect("closes");

        assert_eq!(app.find_url(&server), None);
        assert_eq!(app.read_start().await, Start::NewServer);
    }
}
