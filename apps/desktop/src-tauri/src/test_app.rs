//! The app of the tests, with windows that load nothing and a data folder of its own.

use std::error::Error;
use std::fs;
use std::path::Path;
use std::time::Duration;

use serde_json::{Value, json};
use tauri::test::{MockRuntime, mock_builder};
use tauri::utils::config::AppDirectoriesOverride;
use tauri::{App, AppHandle, Context, Manager, Url};
use tempfile::TempDir;
use tokio::time::timeout;

use crate::navigation::BoardPages;
use crate::server::{Server, Servers};
use crate::start_page::{CurrentStart, Start};
use crate::{add_commands, finish_load, prepare, read_context, window};

pub struct TestApp {
    app: App<MockRuntime>,
    folder: TempDir,
}

/// Reads the config of the app, and keeps the app away from the files and the Keychain items of the
/// person's own one.
fn read_test_context(folder: &Path) -> Context<MockRuntime> {
    let mut context = read_context();
    let config = context.config_mut();

    config.identifier = format!("ai.reyz.soba.test{}", folder.display());
    config.app.app_directories_override = Some(AppDirectoriesOverride::Root(folder.to_owned()));

    context
}

/// Writes a server as in the config of the build. Its own JSON is for the start page, which gets no `access`.
fn write_config(server: &Server) -> Value {
    let access = server
        .access()
        .map(|access| json!({ "teamHost": access.team_host, "audience": access.audience }));

    json!({
        "name": server.name,
        "address": server.address,
        "startCommand": server.start_command,
        "access": access,
    })
}

/// Builds the app with the servers, as `plugins.boards` lists them.
///
/// # Errors
///
/// Fails as the start of the app does.
pub fn build_app(folder: &Path, servers: &Value) -> Result<App<MockRuntime>, Box<dyn Error>> {
    let mut context = read_test_context(folder);

    context
        .config_mut()
        .plugins
        .0
        .insert("boards".to_owned(), json!({ "servers": servers }));

    let app = add_commands(mock_builder())
        .plugin(tauri_plugin_store::Builder::new().build())
        .build(context)?;

    prepare(app.handle())?;

    Ok(app)
}

/// Reads the section `plugins.boards` that `write:config` writes for a team. The test of that script checks
/// the same file.
pub fn read_team_section() -> Value {
    let path = Path::new(env!("CARGO_MANIFEST_DIR")).join("../scripts/team.conf.fixture.json");
    let text = fs::read_to_string(path).expect("reads the config of a team");
    let config: Value = serde_json::from_str(&text).expect("parses the config of a team");

    config["plugins"]["boards"].clone()
}

/// Waits for a future that ends soon, so a test that hangs fails.
pub async fn end_soon<End>(future: impl Future<Output = End>) -> End {
    timeout(Duration::from_secs(5), future).await.expect("ends")
}

impl TestApp {
    pub fn start(servers: &[&Server]) -> Self {
        Self::start_in(TempDir::new().expect("makes a folder"), servers)
    }

    /// Ends the app and starts it again with the same servers and the same data folder.
    pub fn restart(self) -> Self {
        let servers = self.handle().state::<Servers>().inner().clone();
        let folder = self.folder;

        Self::start_in(folder, &servers.list().iter().collect::<Vec<_>>())
    }

    fn start_in(folder: TempDir, servers: &[&Server]) -> Self {
        let servers: Value = servers.iter().copied().map(write_config).collect();
        let app = build_app(folder.path(), &servers).expect("starts the app");

        Self { app, folder }
    }

    pub fn handle(&self) -> &AppHandle<MockRuntime> {
        self.app.handle()
    }

    /// Opens a board whose page is there. Its window is still hidden.
    pub fn open_board(&self, server: &Server, url: Url) {
        let board = window::open_board(self.handle(), server).expect("opens the window");

        board.navigate(url).expect("loads the board");
        self.handle().state::<BoardPages>().commit(board.label());
    }

    /// Opens a board and shows its window.
    pub fn show_board(&self, server: &Server, url: Url) {
        self.open_board(server, url);
        self.finish_load(server);
    }

    /// Ends the load of a board, as the web view tells it. The windows of the tests load nothing.
    pub fn finish_load(&self, server: &Server) {
        let board = window::find_board(self.handle(), server).expect("finds the board");
        let url = board.url().expect("reads the URL");

        finish_load(board.as_ref(), &url);
    }

    /// The view of the server's board, when one is open or loads.
    pub fn find_url(&self, server: &Server) -> Option<Url> {
        let board = window::find_board(self.handle(), server)?;

        Some(board.url().expect("reads the URL"))
    }

    pub fn read_start(&self) -> impl Future<Output = Start> + use<> {
        let app = self.handle().clone();

        async move { app.state::<CurrentStart>().read().await }
    }
}
