//! The folder of a project on this Mac. The person chooses it or confirms it in a sheet of the app, so neither a page
//! nor a server can choose one.

use std::path::{Path, PathBuf};

use serde::Deserialize;
use tauri::{AppHandle, Manager, Runtime, Url, WebviewWindow};

use crate::agent_access::{self, Access, ProjectKey};
use crate::agent_runs::{RunFault, RunProject};
use crate::checkout::Checkout;
use crate::page_question::PageQuestion;
use crate::server::Server;
use crate::server_check::build_client;
use crate::server_list::Servers;
use crate::sheet::{self, Answer, Sheet};
use crate::window;

/// The file of a project that uses Soba.
const SETTINGS_FILE: &str = "soba.config.json";

/// Where a board that runs on this Mac tells the folder of its settings.
const SERVED_FOLDER: &str = "settings-folder.json";

#[derive(Deserialize)]
struct ServedFolder {
    folder: PathBuf,
}

/// What the file of a project says about its server.
#[derive(Default, Deserialize)]
struct Settings {
    project: Option<String>,
    server: Option<SettingsServer>,
}

#[derive(Deserialize)]
struct SettingsServer {
    address: Option<Url>,
}

impl Settings {
    fn read(folder: &Path) -> Self {
        std::fs::read(folder.join(SETTINGS_FILE))
            .ok()
            .and_then(|text| serde_json::from_slice(&text).ok())
            .unwrap_or_default()
    }

    fn address(&self) -> Option<&Url> {
        self.server.as_ref()?.address.as_ref()
    }

    fn is_for(&self, server: &Server, project: &RunProject) -> bool {
        self.project == project.id
            && self
                .address()
                .is_some_and(|address| address.origin() == server.address.origin())
    }

    /// A folder without the file, or with one that names no server, can be the right one.
    fn is_for_another(&self, server: &Server, project: &RunProject) -> bool {
        let is_other_project = self.project.is_some() && self.project != project.id;

        let is_other_server = self
            .address()
            .is_some_and(|address| address.origin() != server.address.origin());

        is_other_project || is_other_server
    }
}

/// Finds the folder where the agents work for a project. The first time, the person allows it.
///
/// # Errors
///
/// The fault of the runs when there is no folder.
pub async fn find<R: Runtime>(
    app: &AppHandle<R>,
    server: &Server,
    project: &RunProject,
) -> Result<PathBuf, RunFault> {
    let key = ProjectKey::new(server, project);
    let allowed = agent_access::find_folder(app, &key);

    // Another project can run at the same port later, and the person allowed only the first one.
    let offered = if server.is_this_mac() {
        let folder = read_served_folder(server).await.ok_or(RunFault::Error)?;
        let folder = find_top(&folder).await.ok_or(RunFault::Error)?;

        if allowed.as_ref() == Some(&folder) {
            return Ok(folder);
        }

        Some(folder)
    } else if let Some(folder) = allowed.filter(|folder| folder.is_dir()) {
        return Ok(folder);
    } else {
        find_running_project(app, server, project).await
    };

    let board = window::find_board(app, server).ok_or(RunFault::NoFolder)?;

    let question = FolderQuestion {
        board: &board,
        server,
        project,
        access: agent_access::read(app, &key),
    };

    let folder = PageQuestion::new(&board)
        .hold(async {
            match offered {
                Some(folder) => question.offer(folder).await,
                None => question.ask().await,
            }
        })
        .await
        .unwrap_or(Err(RunFault::NoFolder))?;

    agent_access::allow(app, key, folder.clone()).map_err(|error| {
        log::error!("The app did not save the folder of the agents: {error}");

        RunFault::Error
    })?;

    Ok(folder)
}

/// The folder of the board that runs on this Mac, when its settings name this project on this server.
async fn find_running_project<R: Runtime>(
    app: &AppHandle<R>,
    server: &Server,
    project: &RunProject,
) -> Option<PathBuf> {
    let this_mac = app
        .state::<Servers>()
        .list()
        .into_iter()
        .find(Server::is_this_mac)?;

    let folder = read_served_folder(&this_mac)
        .await
        .filter(|folder| Settings::read(folder).is_for(server, project))?;

    find_top(&folder).await
}

/// The folder that the agents get: the whole checkout around a folder of the project.
async fn find_top(folder: &Path) -> Option<PathBuf> {
    Some(Checkout::open(folder).await.ok()?.folder)
}

async fn read_served_folder(this_mac: &Server) -> Option<PathBuf> {
    let answer = build_client()
        .ok()?
        .get(this_mac.address.join(SERVED_FOLDER).ok()?)
        .send()
        .await
        .ok()?
        .error_for_status()
        .ok()?;

    let served: ServedFolder = serde_json::from_slice(&answer.bytes().await.ok()?).ok()?;

    Some(served.folder)
}

struct FolderQuestion<'run, R: Runtime> {
    board: &'run WebviewWindow<R>,
    server: &'run Server,
    project: &'run RunProject,
    access: Access,
}

impl<R: Runtime> FolderQuestion<'_, R> {
    /// Asks whether the agents can work in a folder that the app found.
    async fn offer(&self, folder: PathBuf) -> Result<PathBuf, RunFault> {
        let sheet = Sheet {
            title: format!(
                "Let your agents work in the folder “{}”?",
                read_name(&folder)
            ),
            text: format!(
                "{}\n\n{}",
                write_folder(self.board, &folder),
                self.write_rights()
            ),
            confirm: "Allow",
            cancel: Some("Don’t Allow"),
        };

        if sheet::show(self.board, sheet).await == Answer::Confirmed {
            Ok(folder)
        } else {
            Err(RunFault::NotAllowed)
        }
    }

    /// Asks for the folder.
    async fn ask(&self) -> Result<PathBuf, RunFault> {
        let sheet = Sheet {
            title: format!(
                "Where is the code of {} on this Mac?",
                self.project.read_name(self.server)
            ),
            text: format!(
                "Your agents work in this folder.\n\n{}",
                self.write_rights()
            ),
            confirm: "Choose Folder…",
            cancel: Some("Cancel"),
        };

        if sheet::show(self.board, sheet).await != Answer::Confirmed {
            return Err(RunFault::NoFolder);
        }

        let folder = sheet::choose_folder(
            self.board,
            "Choose the folder with the code of the project.",
        )
        .await
        .ok_or(RunFault::NoFolder)?;

        let problem = match find_top(&folder).await {
            None => "It is in no Git repository. Choose the folder of a repository.",
            Some(_) if Settings::read(&folder).is_for_another(self.server, self.project) => {
                "Its soba.config.json names another project or another server."
            }
            Some(top) if folder.canonicalize().is_ok_and(|folder| folder == top) => return Ok(top),
            // The person chose a part of the checkout, and the agents get all of it.
            Some(top) => return self.offer(top).await,
        };

        let message = Sheet {
            title: format!(
                "Your agents cannot work in the folder “{}”",
                read_name(&folder)
            ),
            text: problem.to_owned(),
            confirm: "OK",
            cancel: None,
        };

        sheet::show(self.board, message).await;

        Err(RunFault::NoFolder)
    }

    /// What the person allows, in the words of each sheet that asks for it.
    fn write_rights(&self) -> String {
        let extras = match (self.access.internet, self.access.mcp_servers) {
            (false, false) => "Internet and your MCP servers are off for it.",
            (true, false) => "Internet is on for it, and your MCP servers are off.",
            (false, true) => "Your MCP servers are on for it, and Internet is off.",
            (true, true) => "Internet and your MCP servers are on for it.",
        };

        let place = if self.server.is_this_mac() {
            "This holds for the board that runs on this Mac.".to_owned()
        } else {
            format!(
                "This holds for {}. Allow it only for a server that you trust.",
                self.server.address.host_str().unwrap_or_default()
            )
        };

        format!(
            "An agent starts when you mention it in a comment. It can read and change the files of this project, and \
            run its commands. Its commands cannot commit or push.\n\n\
            It can also read your other files on this Mac, your open conversation with it in this folder, and its \
            memory of this project. Its answer goes to everybody on the board.\n\n\
            {extras} You can change that in Settings > Agents.\n\n\
            {place}"
        )
    }
}

fn read_name(folder: &Path) -> String {
    folder
        .file_name()
        .unwrap_or(folder.as_os_str())
        .to_string_lossy()
        .into_owned()
}

fn write_folder<R: Runtime>(board: &WebviewWindow<R>, folder: &Path) -> String {
    board
        .path()
        .home_dir()
        .ok()
        .and_then(|home| folder.strip_prefix(home).ok())
        .map_or_else(
            || folder.display().to_string(),
            |rest| format!("~/{}", rest.display()),
        )
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::path::{Path, PathBuf};

    use serde_json::{Value, json};
    use tauri::test::MockRuntime;
    use tauri::{AppHandle, Manager};
    use tempfile::TempDir;

    use super::find;
    use crate::access_token::tests::protect;
    use crate::agent_runs::{RunFault, RunProject};
    use crate::checkout::tests::make_project;
    use crate::server::Server;
    use crate::server_list::Servers;
    use crate::sheet::Answer;
    use crate::stand_in::{StandIn, write_answer};
    use crate::test_app::{SheetAnswers, TestApp};
    use crate::window;

    const TEAM: &str = "https://design.example.com/";

    /// A team, and a board of this Mac that serves the folder of a project.
    struct Desk {
        app: AppHandle<MockRuntime>,
        root: TempDir,
        _this_mac: StandIn,
    }

    async fn open_desk(answers: &[Answer]) -> (TestApp, Desk) {
        let root = make_project();
        let folder = root.path().join("project");
        let served = json!({ "folder": folder }).to_string();
        let this_mac = StandIn::start(move |_| write_answer("200 OK", &served)).await;

        let section = json!({
            "thisMac": {
                "address": format!("http://127.0.0.1:{}", this_mac.port()),
                "name": "This Mac",
                "startCommand": "bun run start",
            },
        });

        let app = TestApp::start_with(&json!([protect(TEAM)]), &section);
        let sheets = SheetAnswers::new(answers);

        sheets.answer_folder(&folder);
        app.handle().manage(sheets);

        let desk = Desk {
            app: app.handle().clone(),
            root,
            _this_mac: this_mac,
        };

        (app, desk)
    }

    impl Desk {
        fn folder(&self) -> PathBuf {
            self.root
                .path()
                .canonicalize()
                .expect("finds the folder")
                .join("project")
        }

        fn write_settings(&self, settings: &Value) {
            fs::write(self.folder().join("soba.config.json"), settings.to_string())
                .expect("writes the settings");
        }

        fn servers(&self) -> Vec<Server> {
            self.app.state::<Servers>().list()
        }

        fn sheets(&self) -> Vec<String> {
            self.app.state::<SheetAnswers>().titles()
        }

        async fn find(&self, server: &Server) -> Result<PathBuf, RunFault> {
            window::open_board(&self.app, server).expect("opens the board");

            let project = RunProject {
                id: Some("shop".to_owned()),
                name: "Shop".to_owned(),
            };

            find(&self.app, server, &project).await
        }

        async fn find_for_team(&self) -> Result<PathBuf, RunFault> {
            self.find(&self.servers()[0]).await
        }
    }

    fn name(folder: &Path) -> String {
        format!("Let your agents work in the folder “{}”?", folder.display())
    }

    #[tokio::test]
    async fn asks_once_before_the_agents_work_in_the_folder_of_the_board_of_this_mac() {
        let (_app, desk) = open_desk(&[Answer::Confirmed]).await;
        let this_mac = desk
            .servers()
            .into_iter()
            .find(Server::is_this_mac)
            .expect("has a board of this Mac");

        assert_eq!(desk.find(&this_mac).await, Ok(desk.folder()));
        assert_eq!(desk.find(&this_mac).await, Ok(desk.folder()));
        assert_eq!(desk.sheets(), [name(Path::new("project"))]);
    }

    /// The files of the project stand in a folder of the repository, and the agents get all of it.
    #[tokio::test]
    async fn lets_the_person_allow_the_whole_repository_that_the_agents_get() {
        let (_app, desk) = open_desk(&[Answer::Confirmed, Answer::Confirmed]).await;
        let inside = desk.folder().join("apps/shop");

        fs::create_dir_all(&inside).expect("makes a folder");
        desk.app.state::<SheetAnswers>().answer_folder(&inside);

        assert_eq!(desk.find_for_team().await, Ok(desk.folder()));
        assert_eq!(
            desk.sheets(),
            [
                "Where is the code of Shop on this Mac?".to_owned(),
                name(Path::new("project")),
            ]
        );
        assert!(
            desk.app
                .state::<SheetAnswers>()
                .texts()
                .iter()
                .any(|text| text.starts_with(&desk.folder().display().to_string()))
        );
    }

    #[tokio::test]
    async fn says_what_the_agent_can_read_and_who_gets_its_answer() {
        let (_app, desk) = open_desk(&[Answer::Cancelled]).await;

        assert_eq!(desk.find_for_team().await, Err(RunFault::NoFolder));

        let texts = desk.app.state::<SheetAnswers>().texts();

        for words in [
            "your other files on this Mac",
            "your open conversation",
            "memory of this project",
            "goes to everybody on the board",
        ] {
            assert!(texts[0].contains(words), "{words}");
        }
    }

    #[tokio::test]
    async fn offers_the_running_project_when_its_settings_name_the_server() {
        let (_app, desk) = open_desk(&[Answer::Cancelled]).await;

        desk.write_settings(&json!({ "project": "shop", "server": { "address": TEAM } }));

        assert_eq!(desk.find_for_team().await, Err(RunFault::NotAllowed));
        assert_eq!(desk.sheets(), [name(Path::new("project"))]);
    }

    #[tokio::test]
    async fn takes_no_folder_whose_settings_name_another_project_or_server() {
        for settings in [
            json!({ "project": "cards" }),
            json!({ "project": "shop", "server": { "address": "https://other.example.com" } }),
        ] {
            let (_app, desk) = open_desk(&[Answer::Confirmed, Answer::Confirmed]).await;

            desk.write_settings(&settings);

            assert_eq!(desk.find_for_team().await, Err(RunFault::NoFolder));
            assert_eq!(
                desk.sheets(),
                [
                    "Where is the code of Shop on this Mac?",
                    "Your agents cannot work in the folder “project”",
                ]
            );
        }
    }
}
