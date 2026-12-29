//! The commands of the pages. `BOARD_PERMISSIONS` of `window.rs` names the ones that a board can call, and
//! the start page can call the others.

use serde::Serialize;
use tauri::{AppHandle, Manager, Runtime, Url, WebviewWindow};
use uuid::Uuid;

use crate::agent_runs::{self, AgentRun, RunAction, RunAgent, RunProject, RunThread};
use crate::agent_settings::Change;
use crate::agents::{Agent, AgentStates, Agents};
use crate::appearance::Appearance;
use crate::new_server::{self, AddressCheck};
use crate::open_error::OpenError;
use crate::opening::{self, BoardChoice};
use crate::server::Server;
use crate::server_list::{ServerList, Servers};
use crate::sign_in::{self, RunningSignIn};
use crate::start_page::{CurrentStart, ROW_HEIGHT, Start};
use crate::{
    access_metadata, agent_access, agent_settings, app_menu, clipboard, last_view, painter, press,
    removal, renewal_question, session, symbols, updates, window,
};

/// A server in the list of the start page.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
#[cfg_attr(test, ts(rename = "Server"))]
pub struct ListedServer {
    name: String,
    /// The name without one of the person.
    default_name: String,
    #[cfg_attr(test, ts(type = "string"))]
    address: Url,
    /// The command that starts the board of this Mac. No other server has one.
    start_command: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct StartState {
    app_name: String,
    row_height: u32,
    servers: Vec<ListedServer>,
    /// The server that the page opens at once, or the one that `error` is about.
    #[cfg_attr(test, ts(type = "string | null"))]
    address: Option<Url>,
    error: Option<OpenError>,
    /// The address of a new server, from a link. The page asks it only after a press.
    #[cfg_attr(test, ts(type = "string | null"))]
    invitation: Option<Url>,
    /// Whether the page starts with the empty form of a new server.
    is_adding: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum ServerStatus {
    AccountRefused,
    Failing,
    NotProtected,
    Ready,
    SignedOut,
    TeamChanged,
    Unreachable,
}

impl From<OpenError> for ServerStatus {
    fn from(error: OpenError) -> Self {
        match error {
            OpenError::AccountRefused => Self::AccountRefused,
            OpenError::Failing { .. } => Self::Failing,
            OpenError::NotProtected => Self::NotProtected,
            OpenError::SignInFailed | OpenError::SignedOut => Self::SignedOut,
            OpenError::TeamChanged { .. } => Self::TeamChanged,
            OpenError::AppTooOld { .. }
            | OpenError::BoardDeleted { .. }
            | OpenError::NotSoba
            | OpenError::Unreachable => Self::Unreachable,
        }
    }
}

impl From<Server> for ListedServer {
    fn from(server: Server) -> Self {
        Self {
            name: server.name(),
            default_name: server.default_name(),
            address: server.address,
            start_command: server.start_command,
        }
    }
}

#[tauri::command]
pub async fn get_start<R: Runtime>(app: AppHandle<R>) -> StartState {
    let start = app.state::<CurrentStart>().read().await;
    let is_adding = start == Start::NewServer;

    let (address, error, invitation) = match start {
        Start::Servers | Start::NewServer => (None, None, None),
        Start::Server(address) => (Some(address), None, None),
        Start::Error(address, error) => (Some(address), Some(error), None),
        Start::Invitation(view) => (None, None, Some(view)),
    };

    StartState {
        app_name: app.package_info().name.clone(),
        row_height: ROW_HEIGHT,
        servers: app
            .state::<Servers>()
            .list()
            .into_iter()
            .map(ListedServer::from)
            .collect(),
        address,
        error,
        invitation,
        is_adding,
    }
}

#[tauri::command]
pub async fn check_server<R: Runtime>(app: AppHandle<R>, address: Url) -> ServerStatus {
    let Some(server) = app.state::<Servers>().find(&address) else {
        return ServerStatus::Unreachable;
    };

    opening::check_with_token(&app, &server)
        .await
        .map_or_else(ServerStatus::from, |_| ServerStatus::Ready)
}

/// Loads a board behind this page, or answers why it cannot. The board takes the place of the page.
#[tauri::command]
pub async fn open_board<R: Runtime>(
    app: AppHandle<R>,
    address: Url,
    board: BoardChoice,
) -> Option<OpenError> {
    let Some(server) = app.state::<Servers>().find(&address) else {
        return Some(OpenError::Unreachable);
    };

    opening::open(&app, &server, board).await.err()
}

#[tauri::command]
pub async fn sign_in<R: Runtime>(window: WebviewWindow<R>, address: Url) -> Option<OpenError> {
    let Some(server) = window.state::<Servers>().find(&address) else {
        return Some(OpenError::Unreachable);
    };

    match sign_in::sign_in(&window, &server).await {
        Ok(server) => new_server::confirm(window.app_handle(), &server)
            .await
            .err(),
        Err(error) => Some(error),
    }
}

/// Checks the address of a new server, and changes nothing.
#[tauri::command]
pub async fn check_address<R: Runtime>(app: AppHandle<R>, address: String) -> AddressCheck {
    new_server::check(&app, &address, access_metadata::read).await
}

/// Adds the server that the last check found, or answers with `false` when the app cannot save it. The server of an
/// invitation opens at the view of its link.
#[tauri::command]
pub async fn add_server<R: Runtime>(app: AppHandle<R>, address: Url) -> bool {
    if let Err(error) = new_server::add(&app, &address) {
        log::error!("The app did not add the server: {error}");

        return false;
    }

    if let Start::Invitation(view) = app.state::<CurrentStart>().read().await
        && view.origin() == address.origin()
    {
        last_view::save(&app, &address, view);
    }

    true
}

/// Gives a server another name, or answers with `false` when the app cannot save it.
#[tauri::command]
pub async fn rename_server<R: Runtime>(app: AppHandle<R>, address: Url, name: String) -> bool {
    change_server(&app, &address, |servers, id| {
        servers.edit(id, |server| server.rename(&name));
    })
    .inspect_err(|error| log::error!("The app did not rename the server: {error}"))
    .is_ok()
}

/// Moves a server to a place in the list, where 0 is the first one.
#[tauri::command]
pub async fn move_server<R: Runtime>(app: AppHandle<R>, address: Url, place: usize) {
    let moved = change_server(&app, &address, |servers, id| servers.move_to(id, place));

    if let Err(error) = moved {
        log::error!("The app did not move the server: {error}");
    }
}

fn change_server<R: Runtime>(
    app: &AppHandle<R>,
    address: &Url,
    change: impl FnOnce(&mut ServerList, Uuid),
) -> tauri::Result<()> {
    let servers = app.state::<Servers>();

    servers.find(address).map_or(Ok(()), |server| {
        servers.change(app, |servers| change(servers, server.id))
    })
}

/// Puts the web address of a server on the clipboard. It holds no secret, and gives no right.
#[tauri::command]
pub async fn copy_invitation_link<R: Runtime>(app: AppHandle<R>, address: Url) {
    let Some(server) = app.state::<Servers>().find(&address) else {
        return;
    };

    if let Err(error) = clipboard::copy(&server.address) {
        log::error!("The app did not copy the invitation link: {error}");
    }
}

/// Removes a server from this Mac, or answers with `false` when it is still in the list. The board of this Mac stays,
/// because the app has it from the start.
#[tauri::command]
pub async fn remove_server<R: Runtime>(app: AppHandle<R>, address: Url) -> bool {
    let Some(server) = app.state::<Servers>().find(&address) else {
        return true;
    };

    if server.is_this_mac() {
        return false;
    }

    if let Err(error) = removal::start(&app, &server).await {
        log::error!("The app did not remove the server: {error}");
    }

    // When only the delete of its token failed, the server is out of the list, and `finish_all` tries again.
    let is_removed = app.state::<Servers>().find(&address).is_none();

    tauri::async_runtime::spawn(async move { removal::finish_all(&app).await });

    is_removed
}

#[tauri::command]
pub async fn cancel_sign_in<R: Runtime>(window: WebviewWindow<R>) {
    window.state::<RunningSignIn>().cancel(window.label()).await;
}

/// Signs the person in again on the server of this board, after a press in the window of the app itself. The
/// board stays as it is.
#[tauri::command]
pub async fn renew_session<R: Runtime>(window: WebviewWindow<R>) -> Option<OpenError> {
    let Some(server) = find_server(&window) else {
        return Some(OpenError::Unreachable);
    };

    let question = renewal_question::ask(&window, &server);

    session::renew(&window, &server, question).await.err()
}

/// Restarts the app into the update that it checked itself, or answers with `false` when the app goes on.
#[tauri::command]
pub async fn restart_to_update<R: Runtime>(window: WebviewWindow<R>) -> bool {
    updates::restart(&window).await
}

/// Ends the session on the server of this board, or answers with `false` when it goes on.
#[tauri::command]
pub async fn sign_out<R: Runtime>(window: WebviewWindow<R>) -> bool {
    let Some(server) = find_server(&window) else {
        return false;
    };

    let ended = session::end(window.app_handle(), &server).await;

    if let Err(error) = &ended {
        log::error!("The session did not end: {error}");
    }

    ended.is_ok()
}

/// The plugin of Soba in the agents of this Mac, or nothing for a window that holds no board any more.
#[tauri::command]
pub async fn get_agents<R: Runtime>(window: WebviewWindow<R>) -> Option<AgentStates> {
    find_server(&window)?;

    Some(window.state::<Agents>().read().await)
}

/// Installs the plugin in an agent after a press, or answers with `false` when the agent did not take it.
#[tauri::command]
pub async fn install_plugin<R: Runtime>(window: WebviewWindow<R>, agent: Agent) -> bool {
    find_server(&window).is_some() && agent_settings::change(&window, agent, Change::Install).await
}

/// Removes the plugin after a press, or answers with `false` when the agent kept it.
#[tauri::command]
pub async fn remove_plugin<R: Runtime>(window: WebviewWindow<R>, agent: Agent) -> bool {
    find_server(&window).is_some() && agent_settings::change(&window, agent, Change::Remove).await
}

/// The agents of this Mac that can work for a mention.
#[tauri::command]
pub async fn get_run_agents<R: Runtime>(window: WebviewWindow<R>) -> Vec<RunAgent> {
    if find_server(&window).is_none() {
        return Vec::new();
    }

    window.state::<Agents>().list_runners().await
}

/// The runs of this person on the server of this board.
#[tauri::command]
pub async fn get_agent_runs<R: Runtime>(window: WebviewWindow<R>) -> Vec<AgentRun> {
    match find_server(&window) {
        Some(server) => agent_runs::list(window.app_handle(), &server).await,
        None => Vec::new(),
    }
}

/// Takes the press for a mention, or answers with nothing when no agent starts.
#[tauri::command]
pub async fn claim_agent_runs<R: Runtime>(
    window: WebviewWindow<R>,
    agents: Vec<Agent>,
    text: String,
) -> Option<Uuid> {
    find_server(&window)?;

    agent_runs::claim(&window, &agents, text).await
}

/// Starts the agents of a claim, or answers with `false` for one that does not count any more.
#[tauri::command]
pub async fn start_agent_runs<R: Runtime>(
    window: WebviewWindow<R>,
    claim: Uuid,
    thread: RunThread,
) -> bool {
    agent_runs::start(&window, claim, thread).await
}

#[tauri::command]
pub async fn change_agent_run<R: Runtime>(
    window: WebviewWindow<R>,
    run_id: Uuid,
    action: RunAction,
) -> bool {
    agent_runs::change(&window, run_id, action).await
}

/// Shows what the agents of a project can use. The page gets no answer, because it is no concern of a page.
#[tauri::command]
pub async fn open_agent_access<R: Runtime>(window: WebviewWindow<R>, project: RunProject) {
    let Some(server) = find_server(&window) else {
        return;
    };

    if press::take(window.app_handle(), window.label()).await {
        agent_access::ask(&window, &server, &project).await;
    }
}

fn find_server<R: Runtime>(board: &WebviewWindow<R>) -> Option<Server> {
    window::find_labelled_board(board.app_handle(), board.label()).map(|(server, _)| server)
}

/// Opens a new painter behind the board, or ends the open one.
#[tauri::command]
pub async fn change_painter<R: Runtime>(window: WebviewWindow<R>, is_open: bool) {
    let Some(server) = find_server(&window) else {
        return;
    };

    let changed = if is_open {
        painter::open(&window, &server)
    } else {
        painter::close(&window)
    };

    if let Err(error) = changed {
        log::error!("The painter of the board did not change: {error}");
    }
}

/// Answers with a CSS image, or with nothing when macOS has no such symbol or Apple restricts it.
#[tauri::command]
pub async fn draw_symbol(name: String) -> Option<String> {
    symbols::draw_named(&name)
}

#[tauri::command]
pub async fn set_appearance<R: Runtime>(app: AppHandle<R>, appearance: Appearance) {
    if let Err(error) = app_menu::change_appearance(&app, appearance) {
        log::error!("The appearance did not change: {error}");
    }
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::future::ready;
    use std::path::Path;

    use serde_json::json;
    use tauri::async_runtime::block_on;
    use tauri::{Manager, Url};
    use ts_rs::TS;

    use super::{
        ListedServer, ServerStatus, StartState, add_server, get_run_agents, get_start,
        remove_server, rename_server,
    };
    use crate::access_token::tests::protect;
    use crate::agent_runs::{
        AgentAccess, AgentRun, RunAction, RunAgent, RunComment, RunFault, RunProject, RunStatus,
        RunThread,
    };
    use crate::agents::tests::write_program;
    use crate::agents::{Agent, AgentState, AgentStates};
    use crate::last_view;
    use crate::new_server::{self, AddressCheck};
    use crate::open_error::OpenError;
    use crate::opening::BoardChoice;
    use crate::server_list::Servers;
    use crate::stand_in::StandIn;
    use crate::start_page::{self, Start};
    use crate::test_app::{TestApp, read_team_section};
    use crate::window;

    const TEAM: &str = "https://design.example.com/";
    const OTHER_TEAM: &str = "https://boards.example.com/";

    /// `UPDATE_SHELL_TYPES=1` writes the file again.
    #[test]
    fn keeps_the_types_of_the_start_page_in_step() {
        let path = Path::new(env!("CARGO_MANIFEST_DIR")).join("../src/shell.gen.ts");
        let config = ts_rs::Config::default();

        let declarations = [
            ListedServer::decl(&config),
            OpenError::decl(&config),
            Agent::decl(&config),
            AgentState::decl(&config),
            AgentStates::decl(&config),
            RunAgent::decl(&config),
            RunStatus::decl(&config),
            RunFault::decl(&config),
            AgentAccess::decl(&config),
            AgentRun::decl(&config),
            RunAction::decl(&config),
            RunProject::decl(&config),
            RunComment::decl(&config),
            RunThread::decl(&config),
            ServerStatus::decl(&config),
            AddressCheck::decl(&config),
            BoardChoice::decl(&config),
            StartState::decl(&config),
        ]
        .map(|declaration| format!("export {declaration}"))
        .join("\n\n");

        let types = format!(
            "// This file was generated by [ts-rs](https://github.com/Aleph-Alpha/ts-rs). Do not edit this file manually.\n\n{declarations}\n"
        );

        if std::env::var_os("UPDATE_SHELL_TYPES").is_some() {
            fs::write(&path, &types).expect("writes the types");
        }

        assert_eq!(
            fs::read_to_string(&path).expect("reads the types"),
            types,
            "run `UPDATE_SHELL_TYPES=1 cargo test -p soba-desktop` to write the types again"
        );
    }

    #[test]
    fn answers_whether_a_change_of_the_list_was_saved() {
        let server = StandIn::name_server(1);
        let app = TestApp::start(&[&server]);

        let rename = || {
            let name = "Our design".to_owned();

            block_on(rename_server(
                app.handle().clone(),
                server.address.clone(),
                name,
            ))
        };

        let remove = || block_on(remove_server(app.handle().clone(), server.address.clone()));

        app.lock_data_folder(|| {
            assert!(!rename());
            assert!(!remove());
        });

        assert!(rename());
        assert!(remove());
    }

    #[tokio::test]
    async fn starts_the_programs_of_the_agents_once_for_many_questions_of_a_page() {
        let server = protect(TEAM);
        let app = TestApp::start(&[&server]);

        let notes = app.folder().join("asked");

        write_program(
            app.folder(),
            "codex",
            &format!("echo network_proxy; echo x >> '{}'", notes.display()),
        );
        app.show_board(&server, server.address.clone());

        let board = window::find_board(app.handle(), &server).expect("finds the board");

        for _ in 0..3 {
            let agents = get_run_agents(board.clone()).await;

            assert_eq!(agents.len(), 1);
        }

        let asked = fs::read_to_string(notes).expect("reads the notes");

        assert_eq!(asked.lines().count(), 1);
    }

    #[tokio::test]
    async fn starts_with_the_empty_form_only_for_a_new_server() {
        let app = TestApp::start(&[]);

        for (start, is_adding) in [(Start::NewServer, true), (Start::Servers, false)] {
            start_page::show(app.handle(), start)
                .await
                .expect("shows the start page");

            assert_eq!(get_start(app.handle().clone()).await.is_adding, is_adding);
        }
    }

    #[tokio::test]
    async fn opens_a_new_server_at_the_view_of_its_invitation() {
        let app = TestApp::start(&[]);
        let access = protect(TEAM).access().expect("has an application").clone();
        let view: Url = format!("{TEAM}?board=cards#screen=Cart")
            .parse()
            .expect("parses the view");

        start_page::show(app.handle(), Start::Invitation(view.clone()))
            .await
            .expect("shows the invitation");

        for address in [OTHER_TEAM, TEAM] {
            new_server::check(app.handle(), address, |_| ready(Ok(access.clone()))).await;

            let address = address.parse().expect("parses the address");

            assert!(add_server(app.handle().clone(), address).await);
        }

        let read_view = |address: &str| {
            last_view::read(app.handle(), &address.parse().expect("parses the address"))
        };

        assert_eq!(read_view(TEAM), Some(view));
        assert_eq!(read_view(OTHER_TEAM), None);
    }

    #[tokio::test]
    async fn never_removes_the_board_of_this_mac() {
        let app = TestApp::start_with(&json!([]), &read_team_section());
        let servers = app.handle().state::<Servers>();
        let address = servers.list()[0].address.clone();

        assert!(!remove_server(app.handle().clone(), address.clone()).await);
        assert!(servers.find(&address).is_some());
    }
}
