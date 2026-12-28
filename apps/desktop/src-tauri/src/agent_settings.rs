//! The settings of the agents in a board. Its page can only name an agent. The person answers in a sheet of the app
//! before anything changes, and before a board of a team sees anything.

use tauri::{AppHandle, Manager, Runtime, WebviewWindow};
use tauri_plugin_store::StoreExt;
use uuid::Uuid;

use crate::agent_sheets;
use crate::agents::{Agent, AgentState, AgentStates, Agents};
use crate::page_question::PageQuestion;
use crate::server::Server;

const FILE: &str = "agents.json";

/// The servers that may see the states of the agents. A server that comes back after its removal has a new ID.
const VIEWERS: &str = "viewers";

/// The states of the agents, or nothing for a board that may not see them.
pub async fn read<R: Runtime>(app: &AppHandle<R>, server: &Server) -> Option<AgentStates> {
    if !may_view(app, server) {
        return None;
    }

    Some(app.state::<Agents>().read().await)
}

/// Asks the person, and then installs or updates the plugin. It answers with `false` when the agent did not take it.
///
/// A board that may not see the states sends the same request for each of them. So the app shows what fits, and the
/// board may see them from then on.
pub async fn install<R: Runtime>(board: &WebviewWindow<R>, server: &Server, agent: Agent) -> bool {
    let app = board.app_handle();
    let host = server.address.host_str().unwrap_or_default();

    let Some(question) = PageQuestion::open(board).await else {
        return true;
    };

    let sheet = match app.state::<Agents>().read().await.find(agent) {
        AgentState::NotInstalled => Some(agent_sheets::describe_install(agent)),
        AgentState::Outdated => Some(agent_sheets::describe_update(agent)),
        _ => None,
    };

    let has_change = sheet.is_some();

    let sheet = match (sheet, may_view(app, server)) {
        (Some(sheet), true) => sheet,
        (Some(sheet), false) => agent_sheets::add_view(sheet, host),
        (None, true) => return true,
        (None, false) => agent_sheets::describe_view(host),
    };

    if !question.ask(sheet).await {
        return true;
    }

    drop(question);

    if let Err(error) = allow_view(app, server) {
        log::error!("The app did not save who may see the agents: {error}");
    }

    if !has_change {
        return true;
    }

    app.state::<Agents>()
        .install(agent)
        .await
        .inspect_err(|error| log::error!("{} did not install Soba: {error}", agent.name()))
        .is_ok()
}

/// Asks the person, and then removes the plugin of this app. It answers with `false` when the agent kept it.
pub async fn remove<R: Runtime>(board: &WebviewWindow<R>, server: &Server, agent: Agent) -> bool {
    let app = board.app_handle();

    if !may_view(app, server) {
        return false;
    }

    let Some(question) = PageQuestion::open(board).await else {
        return true;
    };

    let state = app.state::<Agents>().read().await.find(agent);

    if !matches!(state, AgentState::Installed | AgentState::Outdated)
        || !question.ask(agent_sheets::describe_removal(agent)).await
    {
        return true;
    }

    drop(question);

    app.state::<Agents>()
        .remove(agent)
        .await
        .inspect_err(|error| log::error!("{} did not remove Soba: {error}", agent.name()))
        .is_ok()
}

/// The board of this Mac runs from a program that the person started, so it could look by itself.
fn may_view<R: Runtime>(app: &AppHandle<R>, server: &Server) -> bool {
    server.is_this_mac() || read_viewers(app).contains(&server.id)
}

fn allow_view<R: Runtime>(app: &AppHandle<R>, server: &Server) -> tauri_plugin_store::Result<()> {
    if may_view(app, server) {
        return Ok(());
    }

    let mut viewers = read_viewers(app);
    let store = app.store(FILE)?;

    viewers.push(server.id);
    store.set(VIEWERS, serde_json::to_value(viewers)?);

    store.save()
}

fn read_viewers<R: Runtime>(app: &AppHandle<R>) -> Vec<Uuid> {
    app.store(FILE)
        .ok()
        .and_then(|store| store.get(VIEWERS))
        .and_then(|viewers| serde_json::from_value(viewers).ok())
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use std::fs;

    use serde_json::json;
    use tauri::test::MockRuntime;
    use tauri::{Manager, WebviewWindow};

    use super::{install, read, remove};
    use crate::access_token::tests::protect;
    use crate::agents::tests::{add_programs, read_changes};
    use crate::agents::{Agent, AgentState, Agents};
    use crate::server::Server;
    use crate::server_list::Servers;
    use crate::sheet::Answer;
    use crate::test_app::{SheetAnswers, TestApp, read_team_section};
    use crate::window;

    const TEAM: &str = "https://design.example.com";
    const OTHER: &str = "https://design.other.com";

    /// Starts with the server of a team, another server and the board of this Mac.
    fn start(answers: &[Answer]) -> (TestApp, [Server; 3]) {
        let app = TestApp::start_with(&json!([TEAM, OTHER].map(protect)), &read_team_section());

        app.handle().manage(SheetAnswers::new(answers));

        let servers = app.handle().state::<Servers>().list();

        (app, servers.try_into().expect("has three servers"))
    }

    fn open(app: &TestApp, server: &Server) -> WebviewWindow<MockRuntime> {
        window::open_board(app.handle(), server).expect("opens the board")
    }

    fn read_titles(app: &TestApp) -> Vec<String> {
        app.handle().state::<SheetAnswers>().titles()
    }

    #[tokio::test]
    async fn changes_nothing_before_the_person_agrees() {
        let (app, servers) = start(&[Answer::Cancelled, Answer::Closed, Answer::Cancelled]);

        add_programs(app.folder());

        for server in &servers {
            assert!(install(&open(&app, server), server, Agent::ClaudeCode).await);
        }

        assert_eq!(read_titles(&app), ["Install Soba in Claude Code?"; 3]);
        assert_eq!(
            read_changes(app.folder(), Agent::ClaudeCode),
            Vec::<String>::new()
        );
        assert!(!app.folder().join(".soba").exists());
    }

    #[tokio::test]
    async fn installs_the_plugin_and_shows_it_to_the_server_that_asked() {
        let (app, [team, other, _]) = start(&[Answer::Confirmed]);

        add_programs(app.folder());

        assert_eq!(read(app.handle(), &team).await, None);
        assert!(install(&open(&app, &team), &team, Agent::Codex).await);

        let states = read(app.handle(), &team).await.expect("sees the agents");

        assert_eq!(states.find(Agent::Codex), AgentState::Installed);
        assert_eq!(states.find(Agent::ClaudeCode), AgentState::NotInstalled);
        assert_eq!(read(app.handle(), &other).await, None);

        let app = app.restart();

        assert!(read(app.handle(), &team).await.is_some());
    }

    #[tokio::test]
    async fn keeps_a_server_blind_when_the_person_cancels() {
        let (app, [team, ..]) = start(&[Answer::Cancelled]);

        add_programs(app.folder());
        install(&open(&app, &team), &team, Agent::Codex).await;

        assert_eq!(read(app.handle(), &team).await, None);
    }

    #[tokio::test]
    async fn asks_a_server_only_for_the_view_when_there_is_nothing_to_install() {
        let (app, [team, ..]) = start(&[Answer::Confirmed]);

        assert!(install(&open(&app, &team), &team, Agent::Codex).await);

        assert_eq!(
            read_titles(&app),
            ["Show your agents to design.example.com?"]
        );
        assert!(read(app.handle(), &team).await.is_some());
    }

    #[tokio::test]
    async fn tells_the_board_that_the_agent_refused_the_plugin() {
        let (app, [.., this_mac]) = start(&[Answer::Confirmed]);

        add_programs(app.folder());
        fs::write(app.folder().join("codex/refuses"), "").expect("writes the file");

        assert!(!install(&open(&app, &this_mac), &this_mac, Agent::Codex).await);
    }

    #[tokio::test]
    async fn removes_the_plugin_only_after_a_press() {
        let (app, [team, other, this_mac]) = start(&[Answer::Cancelled, Answer::Confirmed]);
        let agents = app.handle().state::<Agents>();

        add_programs(app.folder());
        agents.install(Agent::Codex).await.expect("installs");

        // A server that may not see the agents hears nothing about them, and causes no sheet.
        assert!(!remove(&open(&app, &team), &team, Agent::Codex).await);
        assert_eq!(read_titles(&app), Vec::<String>::new());

        super::allow_view(app.handle(), &other).expect("saves the answer");
        assert!(remove(&open(&app, &other), &other, Agent::Codex).await);
        assert_eq!(
            agents.read().await.find(Agent::Codex),
            AgentState::Installed
        );

        assert!(remove(&open(&app, &this_mac), &this_mac, Agent::Codex).await);
        assert_eq!(
            agents.read().await.find(Agent::Codex),
            AgentState::NotInstalled
        );
    }
}
