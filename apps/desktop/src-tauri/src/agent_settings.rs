//! The settings of the agents in a board. Its page can only name an agent, and the app changes one only after a press
//! of the person. It installs its own plugin and nothing else.

use tauri::{Manager, Runtime, WebviewWindow};

use crate::agents::{Agent, AgentState, Agents};
use crate::press::LastPress;

#[derive(Clone, Copy, Debug)]
pub enum Change {
    /// It also updates the plugin.
    Install,
    Remove,
}

impl Change {
    /// Whether the change does something to an agent in this state.
    const fn fits(self, state: AgentState) -> bool {
        match self {
            Self::Install => matches!(state, AgentState::NotInstalled | AgentState::Outdated),
            Self::Remove => matches!(
                state,
                AgentState::Disabled
                    | AgentState::Installed
                    | AgentState::Outdated
                    | AgentState::PartlyRemoved
            ),
        }
    }
}

/// Changes the plugin of this app in an agent. It answers with `false` without a press, and when the agent refused.
pub async fn change<R: Runtime>(board: &WebviewWindow<R>, agent: Agent, change: Change) -> bool {
    if !board.state::<LastPress>().take(board.label()) {
        return false;
    }

    let agents = board.state::<Agents>();

    if !change.fits(agents.read().await.find(agent)) {
        return true;
    }

    let changed = match change {
        Change::Install => agents.install(agent).await,
        Change::Remove => agents.remove(agent).await,
    };

    changed
        .inspect_err(|error| log::error!("{change:?} failed in {}: {error}", agent.name()))
        .is_ok()
}

#[cfg(test)]
mod tests {
    use std::fs;

    use serde_json::json;
    use tauri::test::MockRuntime;
    use tauri::{Manager, WebviewWindow};

    use super::{Change, change};
    use crate::access_token::tests::protect;
    use crate::agents::tests::{add_programs, read_changes};
    use crate::agents::{Agent, AgentState, Agents, PluginAgent};
    use crate::press::{LastPress, read_uptime};
    use crate::server_list::Servers;
    use crate::test_app::{TestApp, read_team_section};
    use crate::window;

    /// Starts with the board of a team and the one of this Mac.
    fn start() -> (TestApp, [WebviewWindow<MockRuntime>; 2]) {
        let app = TestApp::start_with(
            &json!([protect("https://design.example.com")]),
            &read_team_section(),
        );

        let boards = app
            .handle()
            .state::<Servers>()
            .list()
            .iter()
            .map(|server| window::open_board(app.handle(), server).expect("opens the board"))
            .collect::<Vec<_>>();

        add_programs(app.folder());

        (app, boards.try_into().expect("has two boards"))
    }

    async fn read_codex(board: &WebviewWindow<MockRuntime>) -> AgentState {
        board.state::<Agents>().read().await.find(Agent::Codex)
    }

    fn press(board: &WebviewWindow<MockRuntime>) {
        board
            .state::<LastPress>()
            .save(read_uptime(), Some(board.label().to_owned()));
    }

    #[tokio::test]
    async fn installs_and_removes_the_plugin_with_one_press_each() {
        let (_app, boards) = start();

        for board in &boards {
            press(board);
            assert!(change(board, Agent::Codex, Change::Install).await);
            assert_eq!(read_codex(board).await, AgentState::Installed);

            press(board);
            assert!(change(board, Agent::Codex, Change::Remove).await);
            assert_eq!(read_codex(board).await, AgentState::NotInstalled);
        }
    }

    #[tokio::test]
    async fn changes_nothing_for_a_page_without_a_press() {
        let (app, [team, this_mac]) = start();

        // The press on another board counts there alone.
        press(&this_mac);

        assert!(!change(&team, Agent::Codex, Change::Install).await);
        assert_eq!(
            read_changes(app.folder(), PluginAgent::Codex),
            Vec::<String>::new()
        );

        press(&team);
        assert!(change(&team, Agent::Codex, Change::Install).await);
        assert!(!change(&team, Agent::Codex, Change::Remove).await);
        assert_eq!(read_codex(&team).await, AgentState::Installed);
    }

    #[tokio::test]
    async fn takes_no_press_on_a_sheet_or_another_window_for_one_on_the_board() {
        let (_app, [team, _]) = start();

        press(&team);
        team.state::<LastPress>().save(read_uptime(), None);

        assert!(!change(&team, Agent::Codex, Change::Install).await);
        assert_eq!(read_codex(&team).await, AgentState::NotInstalled);
    }

    #[tokio::test]
    async fn tells_the_board_that_the_agent_refused_the_plugin() {
        let (app, [team, _]) = start();

        fs::write(app.folder().join("codex/refuses"), "").expect("writes the file");
        press(&team);

        assert!(!change(&team, Agent::Codex, Change::Install).await);
    }
}
