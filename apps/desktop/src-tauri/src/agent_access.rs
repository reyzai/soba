//! What the person allowed the agents of a project. It stays on this Mac, and no page can read it or change it.

use std::path::PathBuf;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, Runtime, WebviewWindow};
use tauri_plugin_store::StoreExt;
use uuid::Uuid;

use crate::agent_runs::RunProject;
use crate::page_question::PageQuestion;
use crate::server::Server;
use crate::sheet::{self, Sheet};
use crate::switch_rows::Switch;

const FILE: &str = "agent-projects.json";
const PROJECTS: &str = "projects";

const INTERNET: &str = "Internet";
const MCP_SERVERS: &str = "MCP servers";

/// What the agents of a project can use beside its files. Both are off at the start.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Access {
    pub internet: bool,
    pub mcp_servers: bool,
}

/// A project on one server. The same ID on another server is another project.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectKey {
    server: Uuid,
    project: Option<String>,
}

impl ProjectKey {
    pub fn new(server: &Server, project: &RunProject) -> Self {
        Self {
            server: server.id,
            project: project.id.clone(),
        }
    }
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct AllowedProject {
    key: ProjectKey,
    /// Nothing while the person chose only the access.
    folder: Option<PathBuf>,
    access: Access,
}

/// The folder where the person allowed the agents of a project.
pub fn find_folder<R: Runtime>(app: &AppHandle<R>, key: &ProjectKey) -> Option<PathBuf> {
    find(app, key)?.folder
}

pub fn read<R: Runtime>(app: &AppHandle<R>, key: &ProjectKey) -> Access {
    find(app, key)
        .map(|allowed| allowed.access)
        .unwrap_or_default()
}

/// Allows the agents in a folder. What they can use there is off again, unless it is the same folder.
///
/// # Errors
///
/// Fails when the app cannot save it.
pub fn allow<R: Runtime>(
    app: &AppHandle<R>,
    key: ProjectKey,
    folder: PathBuf,
) -> tauri_plugin_store::Result<()> {
    let access = find(app, &key)
        .filter(|allowed| {
            allowed
                .folder
                .as_ref()
                .is_none_or(|earlier| *earlier == folder)
        })
        .map(|allowed| allowed.access)
        .unwrap_or_default();

    save(
        app,
        AllowedProject {
            key,
            folder: Some(folder),
            access,
        },
    )
}

/// Shows the switches of a project. Its page can ask for them, and gets no answer.
pub async fn ask<R: Runtime>(board: &WebviewWindow<R>, server: &Server, project: &RunProject) {
    let app = board.app_handle();
    let key = ProjectKey::new(server, project);
    let access = read(app, &key);

    let sheet = Sheet {
        title: format!(
            "What can your agents use in {}?",
            project.read_name(server)
        ),
        text: "This counts for the runs that you start with a mention. Their commands cannot commit or push in \
            either case."
            .to_owned(),
        confirm: "Save",
        cancel: Some("Cancel"),
    };

    let switches = vec![
        Switch {
            title: INTERNET,
            text: "Commands can install a package. They can also send text of the project out.",
            is_on: access.internet,
        },
        Switch {
            title: MCP_SERVERS,
            text: "Such as Linear. They work outside of the limits, with your rights. One for GitHub could change a \
                repository.",
            is_on: access.mcp_servers,
        },
    ];

    let answer = PageQuestion::new(board)
        .hold(sheet::show_switches(board, sheet, switches))
        .await
        .flatten();

    let Some(&[internet, mcp_servers]) = answer.as_deref() else {
        return;
    };

    let folder = find_folder(app, &key);

    let changed = save(
        app,
        AllowedProject {
            key,
            folder,
            access: Access {
                internet,
                mcp_servers,
            },
        },
    );

    if let Err(error) = changed {
        log::error!("The app did not save what the agents can use: {error}");
    }
}

/// Forgets the projects of a server that the person removed.
///
/// # Errors
///
/// Fails when the app cannot save it.
pub fn forget<R: Runtime>(app: &AppHandle<R>, server: Uuid) -> tauri_plugin_store::Result<()> {
    let mut projects = read_all(app);

    projects.retain(|allowed| allowed.key.server != server);

    write(app, &projects)
}

fn save<R: Runtime>(app: &AppHandle<R>, project: AllowedProject) -> tauri_plugin_store::Result<()> {
    let mut projects = read_all(app);

    projects.retain(|allowed| allowed.key != project.key);
    projects.push(project);

    write(app, &projects)
}

fn find<R: Runtime>(app: &AppHandle<R>, key: &ProjectKey) -> Option<AllowedProject> {
    read_all(app)
        .into_iter()
        .find(|allowed| allowed.key == *key)
}

fn read_all<R: Runtime>(app: &AppHandle<R>) -> Vec<AllowedProject> {
    app.store(FILE)
        .ok()
        .and_then(|store| store.get(PROJECTS))
        .and_then(|projects| serde_json::from_value(projects).ok())
        .unwrap_or_default()
}

fn write<R: Runtime>(
    app: &AppHandle<R>,
    projects: &[AllowedProject],
) -> tauri_plugin_store::Result<()> {
    let store = app.store(FILE)?;

    store.set(PROJECTS, serde_json::to_value(projects)?);

    store.save()
}

#[cfg(test)]
mod tests {
    use std::path::PathBuf;

    use tauri::Manager;

    use super::{Access, INTERNET, MCP_SERVERS, ProjectKey, allow, ask, read};
    use crate::access_token::tests::protect;
    use crate::agent_runs::RunProject;
    use crate::sheet::Answer;
    use crate::test_app::{SheetAnswers, TestApp};
    use crate::window;

    const NOTHING: Access = Access {
        internet: false,
        mcp_servers: false,
    };

    fn name_project(id: &str) -> RunProject {
        RunProject {
            id: Some(id.to_owned()),
            name: "Shop".to_owned(),
        }
    }

    #[tokio::test]
    async fn gives_the_agents_of_one_project_what_the_person_turned_on() {
        let server = protect("https://design.example.com");
        let app = TestApp::start(&[&server]);
        let board = window::open_board(app.handle(), &server).expect("opens the board");
        let sheets = SheetAnswers::new(&[Answer::Confirmed]);
        let shop = name_project("shop");

        sheets.turn_on(&[INTERNET]);
        app.handle().manage(sheets);

        assert_eq!(
            read(app.handle(), &ProjectKey::new(&server, &shop)),
            NOTHING
        );

        ask(&board, &server, &shop).await;

        let app = app.restart();

        assert_eq!(
            read(app.handle(), &ProjectKey::new(&server, &shop)),
            Access {
                internet: true,
                mcp_servers: false,
            }
        );
        assert_eq!(
            read(
                app.handle(),
                &ProjectKey::new(&server, &name_project("cards"))
            ),
            NOTHING
        );
    }

    #[tokio::test]
    async fn changes_nothing_when_the_person_cancels() {
        let server = protect("https://design.example.com");
        let app = TestApp::start(&[&server]);
        let board = window::open_board(app.handle(), &server).expect("opens the board");
        let sheets = SheetAnswers::new(&[Answer::Cancelled]);
        let shop = name_project("shop");

        sheets.turn_on(&[INTERNET, MCP_SERVERS]);
        app.handle().manage(sheets);
        ask(&board, &server, &shop).await;

        assert_eq!(
            read(app.handle(), &ProjectKey::new(&server, &shop)),
            NOTHING
        );
    }

    #[tokio::test]
    async fn turns_everything_off_for_another_folder() {
        let server = protect("https://design.example.com");
        let app = TestApp::start(&[&server]);
        let board = window::open_board(app.handle(), &server).expect("opens the board");
        let sheets = SheetAnswers::new(&[Answer::Confirmed]);
        let shop = name_project("shop");

        let allow = |folder| {
            allow(
                app.handle(),
                ProjectKey::new(&server, &shop),
                PathBuf::from(folder),
            )
            .expect("saves the folder");
        };

        sheets.turn_on(&[INTERNET, MCP_SERVERS]);
        app.handle().manage(sheets);
        allow("/code/shop");
        ask(&board, &server, &shop).await;
        allow("/code/shop");

        assert!(read(app.handle(), &ProjectKey::new(&server, &shop)).internet);

        allow("/code/other");

        assert_eq!(
            read(app.handle(), &ProjectKey::new(&server, &shop)),
            NOTHING
        );
    }
}
