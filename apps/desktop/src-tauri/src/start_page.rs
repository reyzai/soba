use std::time::Duration;

use tauri::{AppHandle, Manager, Runtime, Url};
use tokio::sync::Mutex;
use tokio::time::sleep;

use crate::navigation::OngoingNavigation;
use crate::open_error::OpenError;
use crate::server_list::Servers;
use crate::sign_in::RunningSignIn;
use crate::{last_view, server_switch, window};

/// The height of a server in the list. The page gets it with its first state.
pub const ROW_HEIGHT: u32 = 60;

/// The rest of the page: the icon, the name, the row that adds a server, and an even space above and below. With
/// one server, there is room for the longest notice and for the form of a new server.
const HEIGHT_WITHOUT_ROWS: u32 = 404;

/// A board takes about this long to open. The start page would only flash before it.
const OPENING_TIME: Duration = Duration::from_millis(1200);

/// What the start page shows first.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub enum Start {
    #[default]
    Servers,
    /// It opens the board of this server at once.
    Server(Url),
    Error(Url, OpenError),
    /// The empty form of a new server.
    NewServer,
    /// The form of a new server, for the view that a link names.
    Invitation(Url),
}

#[derive(Default)]
pub struct CurrentStart(Mutex<Start>);

impl CurrentStart {
    pub async fn set(&self, start: Start) {
        *self.0.lock().await = start;
    }

    pub async fn read(&self) -> Start {
        self.0.lock().await.clone()
    }
}

/// Starts with the server of the last time, or with the list of the servers.
pub fn launch<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    let Some(address) = last_view::read_server(app) else {
        return window::open_start(app)?.show();
    };

    tauri::async_runtime::block_on(app.state::<CurrentStart>().set(Start::Server(address)));
    window::open_start(app)?;

    let app = app.clone();

    tauri::async_runtime::spawn(async move {
        sleep(OPENING_TIME).await;

        if let Some(Err(error)) = window::find_start(&app).map(|start| start.show()) {
            log::error!("The start page did not show: {error}");
        }
    });

    Ok(())
}

/// Shows the board of a server. One that is open comes to the front as it is. Another one stays until the board of this
/// server loaded, and no start page shows over it.
pub async fn open_server<R: Runtime>(app: &AppHandle<R>, address: &Url) -> tauri::Result<()> {
    let Some(server) = app.state::<Servers>().find(address) else {
        return Ok(());
    };

    if window::return_to_board(app, &server)? {
        return Ok(());
    }

    if window::find_start(app).is_none() && window::find_open_board(app).is_some() {
        return server_switch::start(app, &server).await;
    }

    show(app, Start::Server(server.address)).await
}

/// Shows the start page. A sign-in that the page started ends, and so does a board that still loads. The open
/// board stays with its own sign-in, unless the page is about its server.
pub async fn show<R: Runtime>(app: &AppHandle<R>, start: Start) -> tauri::Result<()> {
    last_view::save_open(app);
    app.state::<OngoingNavigation>().start();
    app.state::<RunningSignIn>()
        .cancel(window::START_LABEL)
        .await;
    app.state::<CurrentStart>().set(start.clone()).await;

    let page = if let Some(page) = window::find_start(app) {
        page.navigate(find_address(app))?;

        page
    } else {
        window::open_start(app)?
    };

    page.show()?;

    // The app ends with its last window, so a board closes after the start page is there.
    window::close_loading_boards(app);

    if let Start::Server(address) | Start::Error(address, _) = &start {
        window::close_board(app, address);
    }

    Ok(())
}

/// The height of the window for a number of servers. On a smaller display the list scrolls.
pub fn find_height(servers: usize) -> f64 {
    let rows = u32::try_from(servers).unwrap_or(u32::MAX).max(1);
    let height = rows
        .saturating_mul(ROW_HEIGHT)
        .saturating_add(HEIGHT_WITHOUT_ROWS);

    f64::from(height)
}

/// The address of the page: Vite's in `tauri dev`, and the bundled file in a build.
pub fn find_address<R: Runtime>(app: &AppHandle<R>) -> Url {
    let bundled = Url::parse("tauri://localhost").ok();
    let dev = app.config().build.dev_url.clone();
    let address = if tauri::is_dev() { dev } else { bundled };

    address.unwrap_or_else(|| unreachable!("the address of the start page is a constant"))
}

#[cfg(test)]
mod tests {
    use super::find_height;

    #[test]
    fn has_room_for_each_server_and_for_a_notice_without_one() {
        let [none, one, two, ten] = [0, 1, 2, 10].map(find_height);

        assert!(none.total_cmp(&one).is_eq());
        assert!(one < two && two < ten);
    }
}
