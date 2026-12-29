//! The agents on this Mac, and the plugin of Soba in each of them. The app saves nothing about it: the agents know.

use std::cmp::Ordering;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use semver::Version;
use serde::{Deserialize, Serialize};
use tokio::sync::Mutex;

use crate::agent_lists::{self, ListedPlugin, Marketplace};
use crate::agent_plugin::{self, MARKETPLACE, PLUGIN, PLUGIN_ID, ServerCommand};
use crate::agent_program::{self, Programs};
use crate::agent_run;
use crate::agent_runs::RunAgent;
use crate::udon;

/// A page can ask without end, and each answer starts programs.
const READ_PAUSE: Duration = Duration::from_secs(1);

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum Agent {
    Udon,
    ClaudeCode,
    Codex,
}

/// An agent that takes Soba as a plugin from a marketplace.
#[derive(Clone, Copy, Debug)]
pub enum PluginAgent {
    ClaudeCode,
    Codex,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum AgentState {
    /// The person turned the plugin off.
    Disabled,
    /// The program of the agent gave no answer.
    Failing,
    Installed,
    /// Soba is there, and somebody else put it there.
    InstalledByOther,
    NotFound,
    NotInstalled,
    /// The plugin is older than the app, or starts the server in another way.
    Outdated,
    /// The agent still has a part of what this app installed.
    PartlyRemoved,
    /// The agent has no commands yet that install Soba.
    TooOld,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct AgentStates {
    udon: AgentState,
    claude_code: AgentState,
    codex: AgentState,
    /// Whether this Mac has a Node that the MCP server runs on.
    has_node: bool,
}

impl Agent {
    pub const fn name(self) -> &'static str {
        match self {
            Self::Udon => "Udon",
            Self::ClaudeCode => PluginAgent::ClaudeCode.name(),
            Self::Codex => PluginAgent::Codex.name(),
        }
    }
}

impl PluginAgent {
    const fn name(self) -> &'static str {
        match self {
            Self::ClaudeCode => "Claude Code",
            Self::Codex => "Codex",
        }
    }

    const fn program(self) -> &'static str {
        match self {
            Self::ClaudeCode => "claude",
            Self::Codex => "codex",
        }
    }

    /// The settings of the agent. They name the folder of each marketplace.
    const fn settings(self) -> &'static str {
        match self {
            Self::ClaudeCode => ".claude/settings.json",
            Self::Codex => ".codex/config.toml",
        }
    }

    const fn other(self) -> Self {
        match self {
            Self::ClaudeCode => Self::Codex,
            Self::Codex => Self::ClaudeCode,
        }
    }
}

impl AgentStates {
    pub const fn find(self, agent: Agent) -> AgentState {
        match agent {
            Agent::Udon => self.udon,
            Agent::ClaudeCode => self.claude_code,
            Agent::Codex => self.codex,
        }
    }
}

pub struct Agents {
    programs: Programs,
    home: PathBuf,
    plugin: PathBuf,
    version: Version,
    /// The lock also keeps a change apart from each read.
    last: LastAnswer<AgentStates>,
    last_runners: LastAnswer<Vec<RunAgent>>,
}

/// The last answer to a page, with its time.
type LastAnswer<Answer> = Mutex<Option<(Instant, Answer)>>;

/// Asks again only when the last answer is old. One question runs at a time.
async fn read_or_ask<Answer: Clone + Send>(
    last: &LastAnswer<Answer>,
    question: impl Future<Output = Answer> + Send,
) -> Answer {
    let mut last = last.lock().await;

    if let Some((time, answer)) = &*last
        && time.elapsed() < READ_PAUSE
    {
        return answer.clone();
    }

    let answer = question.await;

    *last = Some((Instant::now(), answer.clone()));
    drop(last);

    answer
}

impl Agents {
    pub fn new(home: &Path, programs: Programs, version: Version) -> Self {
        Self {
            programs,
            home: home.to_owned(),
            plugin: agent_plugin::find_folder(home),
            version,
            last: Mutex::default(),
            last_runners: Mutex::default(),
        }
    }

    pub const fn programs(&self) -> &Programs {
        &self.programs
    }

    pub async fn read(&self) -> AgentStates {
        read_or_ask(&self.last, async {
            let (udon, claude_code, codex) = tokio::join!(
                udon::read_state(&self.programs, &self.version),
                self.read_state(PluginAgent::ClaudeCode),
                self.read_state(PluginAgent::Codex)
            );

            AgentStates {
                udon,
                claude_code,
                codex,
                has_node: self.has_node().await,
            }
        })
        .await
    }

    /// The agents that can work for a mention.
    pub async fn list_runners(&self) -> Vec<RunAgent> {
        read_or_ask(&self.last_runners, agent_run::list_agents(&self.programs)).await
    }

    /// Installs Soba in an agent, or updates it.
    ///
    /// # Errors
    ///
    /// Fails when the agent refuses it, and when it has something else of the same name.
    pub async fn install(&self, agent: Agent) -> io::Result<()> {
        let mut last = self.last.lock().await;

        *last = None;

        let installed = match agent {
            Agent::Udon => udon::install(&self.programs, &self.version).await,
            Agent::ClaudeCode => self.install_plugin(PluginAgent::ClaudeCode).await,
            Agent::Codex => self.install_plugin(PluginAgent::Codex).await,
        };

        drop(last);

        installed
    }

    async fn install_plugin(&self, agent: PluginAgent) -> io::Result<()> {
        let marketplace = self.find_marketplace(agent).await?;
        let is_new = marketplace.is_none();

        // Claude Code would replace the other one without a question.
        if marketplace.is_some_and(|marketplace| !self.is_own(&marketplace)) {
            return Err(io::Error::other(format!(
                "{} has another marketplace with the name {MARKETPLACE}",
                agent.name()
            )));
        }

        let added = self.add_plugin(agent).await;

        if added.is_err()
            && is_new
            && let Err(error) = self.remove_marketplace(agent).await
        {
            log::warn!("{} kept a part of Soba: {error}", agent.name());
        }

        added
    }

    async fn add_plugin(&self, agent: PluginAgent) -> io::Result<()> {
        let folder = self.plugin.to_str().ok_or(io::ErrorKind::InvalidFilename)?;

        self.write_plugin()?;
        self.change(agent, &["plugin", "marketplace", "add", folder])
            .await?;

        match agent {
            PluginAgent::ClaudeCode => {
                self.change(agent, &["plugin", "install", PLUGIN_ID, "--scope", "user"])
                    .await?;

                // `install` leaves a plugin that is there at its version.
                self.change(agent, &["plugin", "update", PLUGIN_ID]).await
            }
            PluginAgent::Codex => self.change(agent, &["plugin", "add", PLUGIN_ID]).await,
        }
    }

    /// Removes what this app installed in an agent. It also ends a removal that stopped half way.
    ///
    /// # Errors
    ///
    /// Fails when the agent keeps a part of it.
    pub async fn remove(&self, agent: Agent) -> io::Result<()> {
        let mut last = self.last.lock().await;

        *last = None;

        let removed = match agent {
            Agent::Udon => udon::remove(&self.programs).await,
            Agent::ClaudeCode => self.remove_plugin(PluginAgent::ClaudeCode).await,
            Agent::Codex => self.remove_plugin(PluginAgent::Codex).await,
        };

        drop(last);

        removed
    }

    /// Removes the plugin of this app from an agent, and its folder with the last one.
    async fn remove_plugin(&self, agent: PluginAgent) -> io::Result<()> {
        if self.find_plugin(&self.list_plugins(agent).await?).is_some() {
            let arguments: &[&str] = match agent {
                PluginAgent::ClaudeCode => &["plugin", "uninstall", PLUGIN_ID, "--scope", "user"],
                PluginAgent::Codex => &["plugin", "remove", PLUGIN_ID],
            };

            self.change(agent, arguments).await?;
        }

        self.remove_marketplace(agent).await
    }

    /// Removes the marketplace of this app from an agent, and its folder when the other agent does not need it.
    async fn remove_marketplace(&self, agent: PluginAgent) -> io::Result<()> {
        if self.has_own_marketplace(agent).await? {
            self.change(agent, &["plugin", "marketplace", "remove", MARKETPLACE])
                .await?;
        }

        if self.may_need_folder(agent.other()).await {
            return Ok(());
        }

        agent_plugin::delete(&self.plugin)
    }

    /// Whether an agent can still read the folder of the plugin. Its program can be in a folder that this app does
    /// not know, and then its settings tell.
    async fn may_need_folder(&self, agent: PluginAgent) -> bool {
        if self.programs.find(agent.program()).is_none() {
            return self.is_in_settings(agent).unwrap_or(true);
        }

        self.has_own_marketplace(agent).await.unwrap_or(true)
    }

    /// Whether the settings of an agent name the folder of the plugin.
    fn is_in_settings(&self, agent: PluginAgent) -> io::Result<bool> {
        match fs::read_to_string(self.home.join(agent.settings())) {
            Ok(settings) => Ok(settings.contains(&*self.plugin.to_string_lossy())),
            Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(false),
            Err(error) => Err(error),
        }
    }

    fn write_plugin(&self) -> io::Result<()> {
        agent_plugin::write(&self.plugin, &self.version)
    }

    /// Whether `npx` can start the MCP server.
    async fn has_node(&self) -> bool {
        if self.programs.find(agent_plugin::SERVER_PROGRAM).is_none() {
            return false;
        }

        let Ok(version) = self.programs.ask("node", &["--version"]).await else {
            return false;
        };

        agent_program::read_version(&String::from_utf8_lossy(&version))
            .zip(agent_plugin::read_node_versions().ok())
            .is_some_and(|(version, needed)| needed.matches(&version))
    }

    async fn read_state(&self, agent: PluginAgent) -> AgentState {
        if self.programs.find(agent.program()).is_none() {
            return AgentState::NotFound;
        }

        self.find_state(agent).await.unwrap_or_else(|error| {
            log::warn!("{} did not list its plugins: {error}", agent.name());

            AgentState::Failing
        })
    }

    async fn find_state(&self, agent: PluginAgent) -> io::Result<AgentState> {
        let plugins = self.list_plugins(agent).await?;

        if let Some(own) = self.find_plugin(&plugins) {
            return Ok(if !own.is_on {
                AgentState::Disabled
            } else if self.is_outdated(agent, own).await {
                AgentState::Outdated
            } else {
                AgentState::Installed
            });
        }

        if self.has_own_marketplace(agent).await? {
            return Ok(AgentState::PartlyRemoved);
        }

        let has_plugin = plugins.iter().any(|plugin| {
            plugin
                .id
                .split_once('@')
                .is_some_and(|(name, _)| name == PLUGIN)
        });

        if has_plugin || self.has_server(agent).await? {
            return Ok(AgentState::InstalledByOther);
        }

        Ok(AgentState::NotInstalled)
    }

    async fn is_outdated(&self, agent: PluginAgent, own: &ListedPlugin) -> bool {
        let version = own
            .version
            .as_deref()
            .and_then(|version| Version::parse(version).ok());

        match version.map(|version| version.cmp(&self.version)) {
            _ if own.is_broken => true,
            Some(Ordering::Less) => true,
            Some(Ordering::Equal) => self.has_other_command(agent, own).await,
            Some(Ordering::Greater) | None => false,
        }
    }

    /// Whether a plugin of this version starts the server with another command than this app.
    async fn has_other_command(&self, agent: PluginAgent, own: &ListedPlugin) -> bool {
        let command = ServerCommand::new(&self.version);

        match agent {
            PluginAgent::ClaudeCode => own.server.as_ref().is_some_and(|server| *server != command),
            PluginAgent::Codex => self
                .ask(agent, &["mcp", "get", PLUGIN, "--json"])
                .await
                .and_then(|server| Ok(agent_lists::read_codex_server(&server)?))
                .is_ok_and(|server| server != command),
        }
    }

    /// The plugin of this app in the list of an agent. An older agent names no folder.
    fn find_plugin<'list>(&self, plugins: &'list [ListedPlugin]) -> Option<&'list ListedPlugin> {
        plugins.iter().find(|plugin| {
            plugin.id == PLUGIN_ID
                && plugin
                    .folder
                    .as_deref()
                    .is_none_or(|folder| self.is_own_folder(folder))
        })
    }

    async fn list_plugins(&self, agent: PluginAgent) -> io::Result<Vec<ListedPlugin>> {
        let arguments: &[&str] = match agent {
            PluginAgent::ClaudeCode => &["plugin", "list", "--json"],
            // With its remote plugins, Codex waits up to 30 seconds for its own server. The plugin of this app is never
            // one of them.
            PluginAgent::Codex => &["plugin", "list", "--disable", "remote_plugin", "--json"],
        };

        let list = self.list(agent, arguments).await?;

        Ok(agent_lists::read_plugins(agent, &list)?)
    }

    /// Whether the person added an MCP server of the same name by hand. The lists of both programs would contact each
    /// server of the person.
    async fn has_server(&self, agent: PluginAgent) -> io::Result<bool> {
        match agent {
            PluginAgent::ClaudeCode => match fs::read(self.home.join(".claude.json")) {
                Ok(settings) => Ok(agent_lists::has_claude_server(&settings)?),
                Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(false),
                Err(error) => Err(error),
            },
            // Codex has the same error for a server that it does not know as for each other fault. It gave its other
            // lists a moment before, so it works.
            PluginAgent::Codex => match self.ask(agent, &["mcp", "get", PLUGIN, "--json"]).await {
                Ok(_) => Ok(true),
                Err(error) if error.kind() == io::ErrorKind::Other => Ok(false),
                Err(error) => Err(error),
            },
        }
    }

    /// The marketplace of the name of this app, from whomever it is.
    async fn find_marketplace(&self, agent: PluginAgent) -> io::Result<Option<Marketplace>> {
        let list = self
            .list(agent, &["plugin", "marketplace", "list", "--json"])
            .await?;

        Ok(agent_lists::read_marketplaces(agent, &list)?
            .into_iter()
            .find(|marketplace| marketplace.name == MARKETPLACE))
    }

    async fn has_own_marketplace(&self, agent: PluginAgent) -> io::Result<bool> {
        let marketplace = self.find_marketplace(agent).await?;

        Ok(marketplace.is_some_and(|marketplace| self.is_own(&marketplace)))
    }

    fn is_own(&self, marketplace: &Marketplace) -> bool {
        marketplace
            .path
            .as_deref()
            .is_some_and(|path| self.is_own_folder(path))
    }

    /// Asks an agent for one of its lists. Codex gives none at all, also of the plugins of others, while the folder of
    /// one marketplace is gone. So the app first writes the folder again that the settings of the agent name.
    async fn list(&self, agent: PluginAgent, arguments: &[&str]) -> io::Result<Vec<u8>> {
        if !self.plugin.exists() && self.is_in_settings(agent)? {
            self.write_plugin()?;
        }

        self.ask(agent, arguments).await
    }

    fn is_own_folder(&self, folder: &Path) -> bool {
        folder == self.plugin
            || folder
                .canonicalize()
                .is_ok_and(|folder| self.plugin.canonicalize().is_ok_and(|own| own == folder))
    }

    async fn ask(&self, agent: PluginAgent, arguments: &[&str]) -> io::Result<Vec<u8>> {
        self.programs.ask(agent.program(), arguments).await
    }

    async fn change(&self, agent: PluginAgent, arguments: &[&str]) -> io::Result<()> {
        self.programs.change(agent.program(), arguments).await
    }
}

#[cfg(test)]
pub mod tests {
    use std::fs::{self, Permissions};
    use std::os::unix::fs::PermissionsExt;
    use std::path::Path;

    use semver::Version;
    use serde_json::{Value, json};
    use tempfile::TempDir;

    use super::{Agent, AgentState, Agents, PluginAgent};
    use crate::agent_program::Programs;

    const BOTH: [PluginAgent; 2] = [PluginAgent::ClaudeCode, PluginAgent::Codex];

    impl From<PluginAgent> for Agent {
        fn from(agent: PluginAgent) -> Self {
            match agent {
                PluginAgent::ClaudeCode => Self::ClaudeCode,
                PluginAgent::Codex => Self::Codex,
            }
        }
    }

    /// A stand-in for the program of an agent, with the answers and the errors of the real one. It writes each call
    /// to `calls`, and keeps the marketplace and the plugin as files beside itself. With the file `waits`, the server
    /// of Codex does not answer.
    const PROGRAM: &str = r#"
        cd "$(dirname "$0")/../$(basename "$0")" || exit 1
        echo "$*" >> calls

        case "$(basename "$0")" in
            claude) settings=../.claude/settings.json ;;
            codex) settings=../.codex/config.toml ;;
        esac

        folder() { cat marketplace 2>/dev/null; }
        read_server() { sed 's/.*"mcpServers":{"soba":\({[^}]*}\)}.*/\1/' "$(folder)/.claude-plugin/plugin.json"; }
        read_version() { sed 's/.*"version":"\([^"]*\)".*/\1/' "$(folder)/.claude-plugin/plugin.json"; }

        case "$(basename "$0") $*" in
            "codex plugin list "* | "codex plugin marketplace list --json")
                if [ -f marketplace ] && [ ! -f "$(folder)/.claude-plugin/marketplace.json" ]; then
                    echo "Error: failed to load marketplace(s):" >&2
                    exit 1
                fi ;;
        esac

        case "$(basename "$0") $*" in
            "claude plugin list --json")
                [ -f plugin ] || { cat others 2>/dev/null || echo "[]"; exit; }
                printf '[{"id":"soba@soba-app","scope":"user","enabled":%s,"version":"0.0.1","folderVersion":"%s","readFromFolder":"%s","mcpServers":{"soba":%s}}]' \
                    "$(cat plugin)" "$(read_version)" "$(folder)" "$(read_server)" ;;
            "codex plugin list "*)
                [ ! -f waits ] || [ "$*" != "plugin list --json" ] || exec /usr/bin/tail -f /dev/null
                [ -f plugin ] || { cat others 2>/dev/null || echo '{"installed":[]}'; exit; }
                echo "{\"installed\":[{\"pluginId\":\"soba@soba-app\",\"enabled\":$(cat plugin),\"version\":\"$(cat version)\",\"source\":{\"path\":\"$(folder)\"}}]}" ;;
            "claude plugin marketplace list --json")
                [ -f marketplace ] || { echo "[]"; exit; }
                echo "[{\"name\":\"soba-app\",\"path\":\"$(folder)\"}]" ;;
            "codex plugin marketplace list --json")
                [ -f marketplace ] || { echo '{"marketplaces":[]}'; exit; }
                echo "{\"marketplaces\":[{\"name\":\"soba-app\",\"root\":\"$(folder)\"}]}" ;;
            "codex mcp get soba --json")
                [ ! -f plugin ] || { printf '{"name":"soba","transport":%s}' "$(cat transport)"; exit; }
                [ -f server ] || { echo "Error: No MCP server named 'soba' found." >&2; exit 1; } ;;
            *" plugin marketplace add "*)
                printf %s "$4" > marketplace
                echo "$4" > "$settings" ;;
            *" plugin marketplace remove soba-app")
                [ ! -f keeps ] || { echo "busy" >&2; exit 1; }
                rm marketplace "$settings" ;;
            "claude plugin install soba@soba-app --scope user" | "codex plugin add soba@soba-app")
                [ ! -f refuses ] || { echo "no room" >&2; exit 1; }
                [ -f marketplace ] || exit 1
                read_version > version
                read_server > transport
                printf true > plugin ;;
            "claude plugin update soba@soba-app") [ -f plugin ] ;;
            "claude plugin uninstall soba@soba-app --scope user" | "codex plugin remove soba@soba-app") rm plugin ;;
            *) exit 2 ;;
        esac"#;

    pub fn write_program(home: &Path, name: &str, body: &str) {
        let program = home.join("bin").join(name);

        fs::create_dir_all(home.join("bin")).expect("makes the folder of the programs");
        fs::create_dir_all(home.join(name)).expect("makes the folder of the agent");
        fs::write(&program, format!("#!/bin/sh\n{body}\n")).expect("writes the program");
        fs::set_permissions(program, Permissions::from_mode(0o755)).expect("lets it run");
    }

    /// Puts both agents in the folder `bin` of a home.
    pub fn add_programs(home: &Path) {
        for agent in BOTH {
            let settings = home.join(agent.settings());

            write_program(home, agent.program(), PROGRAM);
            fs::create_dir_all(settings.parent().expect("has a folder")).expect("makes the folder");
        }
    }

    /// The calls that change an agent.
    pub fn read_changes(home: &Path, agent: PluginAgent) -> Vec<String> {
        fs::read_to_string(home.join(agent.program()).join("calls"))
            .unwrap_or_default()
            .lines()
            .filter(|call| !call.ends_with("--json"))
            .map(str::to_owned)
            .collect()
    }

    pub fn start(home: &TempDir, version: &str) -> Agents {
        Agents::new(
            home.path(),
            Programs::new(vec![home.path().join("bin")]),
            Version::parse(version).expect("parses the version"),
        )
    }

    fn start_with_programs() -> (TempDir, Agents) {
        let home = TempDir::new().expect("makes a home");

        add_programs(home.path());

        let agents = start(&home, "1.0.0");

        (home, agents)
    }

    /// Asks the agents as a new app does, without the last answer.
    pub async fn read_state(home: &TempDir, agent: impl Into<Agent>) -> AgentState {
        start(home, "1.0.0").read().await.find(agent.into())
    }

    /// Writes a file of an agent, such as `codex/servers`.
    pub fn write_file(home: &TempDir, name: &str, text: &str) {
        fs::write(home.path().join(name), text).expect("writes the file");
    }

    fn read_plugin(home: &TempDir) -> Option<Value> {
        let text = fs::read(home.path().join(".soba/plugin/.claude-plugin/plugin.json")).ok()?;

        Some(serde_json::from_slice(&text).expect("parses the plugin"))
    }

    #[tokio::test]
    async fn finds_no_agent_and_no_node() {
        let home = TempDir::new().expect("makes a home");
        let states = start(&home, "1.0.0").read().await;

        assert_eq!(states.find(Agent::ClaudeCode), AgentState::NotFound);
        assert_eq!(states.find(Agent::Codex), AgentState::NotFound);
        assert!(!states.has_node);
    }

    #[tokio::test]
    async fn finds_a_node_that_runs_the_server() {
        let (home, _agents) = start_with_programs();

        write_program(home.path(), "npx", "exit 1");

        for (version, has_node) in [("v26.0.0", true), ("v28.1.0", true), ("v24.9.0", false)] {
            write_program(home.path(), "node", &format!("echo {version}"));

            assert_eq!(start(&home, "1.0.0").read().await.has_node, has_node);
        }
    }

    #[tokio::test]
    async fn installs_and_removes_the_plugin() {
        for agent in BOTH {
            let (home, agents) = start_with_programs();

            assert_eq!(
                agents.read().await.find(agent.into()),
                AgentState::NotInstalled
            );

            agents.install(agent.into()).await.expect("installs");

            let states = agents.read().await;

            assert_eq!(states.find(agent.into()), AgentState::Installed);
            assert_eq!(states.find(agent.other().into()), AgentState::NotInstalled);

            agents.remove(agent.into()).await.expect("removes");

            assert_eq!(
                agents.read().await.find(agent.into()),
                AgentState::NotInstalled
            );
            assert!(!home.path().join(".soba").exists());
        }
    }

    #[tokio::test]
    async fn gives_the_agent_the_skill_and_the_command_of_the_server() {
        let (home, agents) = start_with_programs();

        agents.install(Agent::Codex).await.expect("installs");

        let plugin = read_plugin(&home).expect("has a plugin");

        assert_eq!(plugin["name"], "soba");
        assert_eq!(plugin["version"], "1.0.0");
        assert_eq!(
            plugin["mcpServers"]["soba"],
            json!({
                "command": "/bin/sh",
                "args": ["-c", r#"cd / && exec npx -y @reyzai/soba@1.0.0 mcp --cwd "$OLDPWD""#],
            })
        );
        assert_eq!(
            fs::read(home.path().join(".soba/plugin/skills/soba/SKILL.md")).expect("has a skill"),
            include_bytes!("../../../../skills/soba/SKILL.md")
        );
    }

    #[tokio::test]
    async fn keeps_the_folder_while_the_other_agent_uses_it() {
        let (home, agents) = start_with_programs();

        for agent in BOTH {
            agents.install(agent.into()).await.expect("installs");
        }

        agents.remove(Agent::ClaudeCode).await.expect("removes");

        assert!(read_plugin(&home).is_some());
        assert_eq!(read_state(&home, Agent::Codex).await, AgentState::Installed);
    }

    /// Expects an outdated plugin, and updates it.
    async fn expect_update(home: &TempDir, agent: PluginAgent) {
        assert_eq!(read_state(home, agent).await, AgentState::Outdated);

        start(home, "1.0.0")
            .install(agent.into())
            .await
            .expect("updates");

        assert_eq!(read_state(home, agent).await, AgentState::Installed);
    }

    #[tokio::test]
    async fn updates_the_plugin_of_an_older_app() {
        for agent in BOTH {
            let (home, _agents) = start_with_programs();

            start(&home, "0.9.0")
                .install(agent.into())
                .await
                .expect("installs");

            expect_update(&home, agent).await;
        }
    }

    #[tokio::test]
    async fn updates_a_plugin_that_starts_the_server_in_another_way() {
        for agent in BOTH {
            let (home, agents) = start_with_programs();

            agents.install(agent.into()).await.expect("installs");

            let mut plugin = read_plugin(&home).expect("has a plugin");
            let server = json!({ "command": "npx", "args": ["-y", "@reyzai/soba@1.0.0", "mcp"] });

            write_file(&home, "codex/transport", &server.to_string());
            plugin["mcpServers"]["soba"] = server;
            write_file(
                &home,
                ".soba/plugin/.claude-plugin/plugin.json",
                &plugin.to_string(),
            );

            expect_update(&home, agent).await;
        }
    }

    #[tokio::test]
    async fn removes_what_the_person_turned_off() {
        for agent in BOTH {
            let (home, agents) = start_with_programs();

            agents.install(agent.into()).await.expect("installs");
            write_file(&home, &format!("{}/plugin", agent.program()), "false");

            assert_eq!(read_state(&home, agent).await, AgentState::Disabled);

            agents.remove(agent.into()).await.expect("removes");

            assert_eq!(read_state(&home, agent).await, AgentState::NotInstalled);
        }
    }

    #[tokio::test]
    async fn leaves_the_plugin_of_somebody_else() {
        let (home, _agents) = start_with_programs();

        write_file(
            &home,
            "claude/others",
            r#"[{"id":"soba@soba","scope":"user","enabled":true}]"#,
        );
        write_file(
            &home,
            "codex/others",
            r#"{"installed":[{"pluginId":"soba@soba","enabled":true,"source":{"path":"/tmp/soba"}}]}"#,
        );

        for agent in BOTH {
            assert_eq!(
                read_state(&home, agent).await,
                AgentState::InstalledByOther,
                "{agent:?}"
            );
        }
    }

    #[tokio::test]
    async fn leaves_a_server_that_the_person_added_by_hand() {
        let (home, _agents) = start_with_programs();

        write_file(
            &home,
            ".claude.json",
            r#"{"mcpServers":{"soba":{"command":"node"}},"projects":{}}"#,
        );
        write_file(&home, "codex/server", "");

        for agent in BOTH {
            assert_eq!(
                read_state(&home, agent).await,
                AgentState::InstalledByOther,
                "{agent:?}"
            );
        }
    }

    #[tokio::test]
    async fn takes_no_plugin_of_a_single_project_for_its_own() {
        let (home, _agents) = start_with_programs();

        write_file(
            &home,
            "claude/others",
            r#"[{"id":"soba@soba","scope":"project","enabled":true}]"#,
        );

        assert_eq!(
            read_state(&home, Agent::ClaudeCode).await,
            AgentState::NotInstalled
        );
    }

    #[tokio::test]
    async fn keeps_a_marketplace_of_the_same_name() {
        for agent in BOTH {
            let (home, agents) = start_with_programs();

            let another = home.path().join("another");

            fs::create_dir_all(another.join(".claude-plugin")).expect("makes the folder");
            write_file(&home, "another/.claude-plugin/marketplace.json", "{}");
            write_file(
                &home,
                &format!("{}/marketplace", agent.program()),
                &another.display().to_string(),
            );
            agents
                .install(agent.into())
                .await
                .expect_err("installs nothing");

            assert_eq!(read_changes(home.path(), agent), Vec::<String>::new());
        }
    }

    #[tokio::test]
    async fn takes_its_marketplace_back_when_the_agent_refuses_the_plugin() {
        for agent in BOTH {
            let (home, agents) = start_with_programs();

            write_file(&home, &format!("{}/refuses", agent.program()), "");
            agents
                .install(agent.into())
                .await
                .expect_err("installs nothing");

            assert!(!home.path().join(".soba").exists());
            assert_eq!(read_state(&home, agent).await, AgentState::NotInstalled);
        }
    }

    #[tokio::test]
    async fn ends_a_removal_that_stopped_half_way() {
        for agent in BOTH {
            let (home, agents) = start_with_programs();
            let keeps = format!("{}/keeps", agent.program());

            agents.install(agent.into()).await.expect("installs");
            write_file(&home, &keeps, "");
            agents.remove(agent.into()).await.expect_err("keeps a part");

            assert_eq!(read_state(&home, agent).await, AgentState::PartlyRemoved);

            fs::remove_file(home.path().join(&keeps)).expect("lets it go");
            agents.remove(agent.into()).await.expect("removes the rest");

            assert_eq!(read_state(&home, agent).await, AgentState::NotInstalled);
            assert!(!home.path().join(".soba").exists());
        }
    }

    #[tokio::test]
    async fn writes_its_folder_again_when_it_is_gone() {
        for agent in BOTH {
            let (home, agents) = start_with_programs();

            agents.install(agent.into()).await.expect("installs");
            fs::remove_dir_all(home.path().join(".soba")).expect("deletes the folder");

            assert_eq!(read_state(&home, agent).await, AgentState::Installed);
            assert!(read_plugin(&home).is_some());
        }
    }

    #[tokio::test]
    async fn writes_nothing_for_a_fault_of_the_agent() {
        let (home, _agents) = start_with_programs();

        write_file(&home, "codex/marketplace", "/tmp/another");

        assert_eq!(read_state(&home, Agent::Codex).await, AgentState::Failing);
        assert!(!home.path().join(".soba").exists());
    }

    #[tokio::test]
    async fn keeps_the_folder_for_an_agent_whose_program_it_does_not_find() {
        for agent in BOTH {
            let (home, agents) = start_with_programs();

            for agent in BOTH {
                agents.install(agent.into()).await.expect("installs");
            }

            fs::remove_file(home.path().join("bin").join(agent.program())).expect("hides it");
            agents.remove(agent.other().into()).await.expect("removes");

            assert!(read_plugin(&home).is_some());
        }
    }

    #[tokio::test]
    async fn tells_that_an_agent_does_not_answer() {
        let (home, _agents) = start_with_programs();

        write_program(home.path(), "claude", "echo broken >&2; exit 1");
        write_program(home.path(), "codex", "echo no list");

        for agent in BOTH {
            assert_eq!(read_state(&home, agent).await, AgentState::Failing);
        }
    }

    #[tokio::test]
    async fn reads_codex_while_its_server_does_not_answer() {
        let (home, agents) = start_with_programs();

        write_file(&home, "codex/waits", "");
        agents.install(Agent::Codex).await.expect("installs");

        assert_eq!(read_state(&home, Agent::Codex).await, AgentState::Installed);
    }

    #[tokio::test(start_paused = true)]
    async fn stops_an_agent_that_hangs() {
        let (home, _agents) = start_with_programs();

        write_program(home.path(), "claude", "exec /usr/bin/tail -f /dev/null");

        assert_eq!(
            read_state(&home, Agent::ClaudeCode).await,
            AgentState::Failing
        );
    }
}
