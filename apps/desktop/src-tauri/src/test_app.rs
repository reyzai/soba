//! The app of the tests, with windows that load nothing and a data folder of its own.

use std::collections::VecDeque;
use std::fs::{self, Permissions};
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Duration;

use serde_json::{Value, json};
use tauri::test::{MockRuntime, mock_builder};
use tauri::utils::config::AppDirectoriesOverride;
use tauri::{App, AppHandle, Context, Manager, Url, WebviewWindow};
use tempfile::TempDir;
use tokio::time::{sleep, timeout};

use crate::agent_program::Programs;
use crate::agents::Agents;
use crate::navigation::BoardPages;
use crate::notification::Notification;
use crate::server::Server;
use crate::server_list::Servers;
use crate::sheet::{Answer, Sheet};
use crate::start_page::{CurrentStart, Start};
use crate::switch_rows::Switch;
use crate::{add_commands, commit_load, finish_load, prepare, read_context, updates, window};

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

/// The scripts that the app ran in the open boards.
#[derive(Default)]
pub struct BoardScripts(Mutex<Vec<String>>);

impl BoardScripts {
    pub fn keep(&self, script: &str) {
        self.0
            .lock()
            .expect("keeps the script")
            .push(script.to_owned());
    }
}

/// The label of a board with a comment that the person did not send. The windows of the tests hold no page.
#[derive(Default)]
pub struct UnsentText(Mutex<Option<String>>);

impl UnsentText {
    pub fn is_in(&self, label: &str) -> bool {
        self.0.lock().expect("reads the label").as_deref() == Some(label)
    }
}

fn build(context: Context<MockRuntime>, folder: &Path) -> App<MockRuntime> {
    let app = add_commands(mock_builder())
        .manage(BoardScripts::default())
        .manage(UnsentText::default())
        .plugin(tauri_plugin_store::Builder::new().build())
        .build(context)
        .expect("builds the app");

    // The agents of the person stay out of the tests.
    app.manage(Agents::new(
        folder,
        Programs::new(vec![folder.join("bin")]),
        app.package_info().version.clone(),
    ));

    app
}

fn save_servers(app: &App<MockRuntime>, servers: &Value) {
    let folder = app.path().app_data_dir().expect("finds the folder");
    let text = json!({ "servers": servers }).to_string();

    fs::create_dir_all(&folder).expect("makes the folder");
    fs::write(folder.join("servers.json"), text).expect("saves the servers");
}

/// Builds the app with the section `plugins.boards`, and with the servers that an earlier start saved. Without
/// them, the app reads its own file.
pub fn build_app(folder: &Path, saved: Option<&Value>, section: &Value) -> App<MockRuntime> {
    let mut context = read_test_context(folder);

    context
        .config_mut()
        .plugins
        .0
        .insert("boards".to_owned(), section.clone());

    let app = build(context, folder);

    if let Some(saved) = saved {
        save_servers(&app, saved);
    }

    prepare(app.handle()).expect("starts the app");

    app
}

/// Reads the config of a release for its updates, but it asks a port of this Mac.
fn read_updater_section(port: u16, key: &str) -> Value {
    let release: Value = serde_json::from_str(include_str!("../tauri.release.conf.json"))
        .expect("parses the config of a release");

    let mut updater = release["plugins"]["updater"].clone();

    updater["dangerousInsecureTransportProtocol"] = json!(true);
    updater["endpoints"] = json!([format!("http://127.0.0.1:{port}/latest.json")]);
    updater["pubkey"] = json!(key);

    updater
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

/// Answers the sheets of an app in place of a person, and keeps them. With no answer left, the window closes.
#[derive(Default)]
pub struct SheetAnswers {
    answers: Mutex<VecDeque<Answer>>,
    /// The folder that the person chooses, and the switches that they turn on.
    folder: Mutex<Option<PathBuf>>,
    switched_on: Mutex<Vec<&'static str>>,
    shown: Mutex<Vec<Sheet>>,
}

impl SheetAnswers {
    pub fn new(answers: &[Answer]) -> Self {
        Self {
            answers: Mutex::new(answers.iter().copied().collect()),
            ..Self::default()
        }
    }

    pub fn answer_folder(&self, folder: &Path) {
        *self.folder.lock().expect("writes the folder") = Some(folder.to_owned());
    }

    pub fn choose_folder(&self) -> Option<PathBuf> {
        self.folder.lock().expect("reads the folder").clone()
    }

    pub fn turn_on(&self, titles: &[&'static str]) {
        *self.switched_on.lock().expect("writes the switches") = titles.to_vec();
    }

    pub fn answer_switches(&self, sheet: Sheet, switches: &[Switch]) -> Option<Vec<bool>> {
        if self.answer(sheet) != Answer::Confirmed {
            return None;
        }

        let on = self.switched_on.lock().expect("reads the switches");

        Some(
            switches
                .iter()
                .map(|switch| on.contains(&switch.title))
                .collect(),
        )
    }

    pub fn answer(&self, sheet: Sheet) -> Answer {
        self.shown.lock().expect("keeps the sheet").push(sheet);

        self.answers
            .lock()
            .expect("reads the answer")
            .pop_front()
            .unwrap_or(Answer::Closed)
    }

    pub fn texts(&self) -> Vec<String> {
        self.shown
            .lock()
            .expect("reads the sheets")
            .iter()
            .map(|sheet| sheet.text.clone())
            .collect()
    }

    pub fn titles(&self) -> Vec<String> {
        self.shown
            .lock()
            .expect("reads the sheets")
            .iter()
            .map(|sheet| sheet.title.clone())
            .collect()
    }
}

/// Takes the notifications of an app in place of macOS.
#[derive(Default)]
pub struct NotificationAnswers {
    is_pressed: bool,
    texts: Mutex<Vec<String>>,
}

impl NotificationAnswers {
    /// The person presses each one.
    pub fn press_each() -> Self {
        Self {
            is_pressed: true,
            ..Self::default()
        }
    }

    pub fn answer(&self, Notification { title, text }: &Notification) -> bool {
        self.texts
            .lock()
            .expect("keeps the text")
            .push(format!("{title}: {text}"));

        self.is_pressed
    }

    pub fn texts(&self) -> Vec<String> {
        self.texts.lock().expect("reads the texts").clone()
    }
}

impl TestApp {
    pub fn start(servers: &[&Server]) -> Self {
        Self::start_with(&json!(servers), &json!({}))
    }

    /// Starts with a team, and with a board of this Mac at a port. It also gives the server of that board.
    pub fn start_at_this_mac(team: &Server, port: u16) -> (Self, Server) {
        let section = json!({
            "thisMac": {
                "address": format!("http://127.0.0.1:{port}"),
                "name": "This Mac",
                "startCommand": "bun run start",
            },
        });

        let app = Self::start_with(&json!([team]), &section);

        let this_mac = app
            .handle()
            .state::<Servers>()
            .list()
            .into_iter()
            .find(Server::is_this_mac)
            .expect("has the board of this Mac");

        (app, this_mac)
    }

    /// Starts with the text of the file of the servers, and with the section `plugins.boards`.
    pub fn start_with(saved: &Value, section: &Value) -> Self {
        let folder = TempDir::new().expect("makes a folder");
        let app = build_app(folder.path(), Some(saved), section);

        Self { app, folder }
    }

    /// Starts an app that takes its updates from a port of this Mac.
    pub fn start_with_updates(servers: &[&Server], port: u16, key: &str) -> Self {
        let folder = TempDir::new().expect("makes a folder");
        let mut context = read_test_context(folder.path());

        context
            .config_mut()
            .plugins
            .0
            .insert("updater".to_owned(), read_updater_section(port, key));

        let app = build(context, folder.path());

        save_servers(&app, &json!(servers));
        prepare(app.handle()).expect("starts the app");
        updates::start(app.handle()).expect("starts the updates");

        Self { app, folder }
    }

    /// Ends the app and starts it again with the same data folder.
    pub fn restart(self) -> Self {
        let folder = self.folder;
        let app = build_app(folder.path(), None, &json!({}));

        Self { app, folder }
    }

    /// Starts a second copy of the app, which is not set up yet.
    pub fn start_second_copy(&self) -> App<MockRuntime> {
        build(read_test_context(self.folder.path()), self.folder.path())
    }

    /// Runs an action while the app can save no file.
    pub fn lock_data_folder(&self, action: impl FnOnce()) {
        let folder = self
            .handle()
            .path()
            .app_data_dir()
            .expect("finds the folder");

        let set_mode = |mode| {
            fs::set_permissions(&folder, Permissions::from_mode(mode)).expect("sets the mode");
        };

        set_mode(0o500);
        action();
        set_mode(0o700);
    }

    /// The home folder of the person, and the place of `bin`, the one folder with programs.
    pub fn folder(&self) -> &Path {
        self.folder.path()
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

    /// Shows another page in place of a board, as a link to the parent of its frame does.
    pub fn leave_board(&self, server: &Server, page: &str) {
        let board = self.navigate(server, page);
        let url = board.url().expect("reads the URL");

        commit_load(board.as_ref(), &url);
    }

    /// Shows a page in the window of a server, and does not tell the app. The page can be a path of the server.
    pub fn navigate(&self, server: &Server, page: &str) -> WebviewWindow<MockRuntime> {
        let board = window::find_board(self.handle(), server).expect("finds the board");
        let url = server.address.join(page).expect("parses the URL");

        board.navigate(url).expect("loads the page");

        board
    }

    /// The person starts a comment on the board of a server.
    pub fn write_comment(&self, server: &Server) {
        let board = window::find_board(self.handle(), server).expect("finds the board");

        self.handle()
            .state::<UnsentText>()
            .0
            .lock()
            .expect("writes the label")
            .replace(board.label().to_owned());
    }

    /// Waits until the board of a server is gone. The app closes one by itself, after a load or an answer.
    pub fn wait_for_close(&self, server: &Server) -> impl Future<Output = ()> + use<> {
        let app = self.handle().clone();
        let server = server.clone();

        end_soon(async move {
            while window::find_board(&app, &server).is_some() {
                sleep(Duration::from_millis(5)).await;
            }
        })
    }

    /// The view of the server's board, when one is open or loads.
    pub fn find_url(&self, server: &Server) -> Option<Url> {
        let board = window::find_board(self.handle(), server)?;

        Some(board.url().expect("reads the URL"))
    }

    pub fn read_board_scripts(&self) -> Vec<String> {
        self.handle()
            .state::<BoardScripts>()
            .0
            .lock()
            .expect("reads the scripts")
            .clone()
    }

    pub fn read_start(&self) -> impl Future<Output = Start> + use<> {
        let app = self.handle().clone();

        async move { app.state::<CurrentStart>().read().await }
    }
}
