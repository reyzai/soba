//! What the agents say about their plugins and servers. Each one has a form of its own.

use std::path::PathBuf;

use serde::Deserialize;
use serde::de::IgnoredAny;
use serde_json::{Map, Result, Value};

use crate::agent_plugin::{PLUGIN, ServerCommand};
use crate::agents::PluginAgent;

/// A plugin in the list of an agent.
pub struct ListedPlugin {
    pub id: String,
    pub folder: Option<PathBuf>,
    pub is_broken: bool,
    pub is_on: bool,
    /// Codex tells it only when it is asked for the server.
    pub server: Option<ServerCommand>,
    pub version: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ClaudePlugin {
    id: String,
    scope: Option<String>,
    enabled: bool,
    version: Option<String>,
    /// Claude Code reads a plugin of this Mac from its own folder, which can hold another version than the list.
    folder_version: Option<String>,
    read_from_folder: Option<PathBuf>,
    #[serde(default)]
    mcp_servers: Map<String, Value>,
    #[serde(default)]
    errors: Vec<IgnoredAny>,
}

#[derive(Deserialize)]
struct CodexPlugins {
    installed: Vec<CodexPlugin>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct CodexPlugin {
    plugin_id: String,
    enabled: bool,
    version: Option<String>,
    source: CodexSource,
}

/// An MCP server of Codex, from a plugin or from the person.
#[derive(Deserialize)]
struct CodexServer {
    transport: ServerCommand,
}

#[derive(Deserialize)]
struct CodexSource {
    path: Option<PathBuf>,
}

/// The settings of Claude Code, with the MCP servers that the person added by hand.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ClaudeSettings {
    #[serde(default)]
    mcp_servers: Map<String, Value>,
}

#[derive(Deserialize)]
struct CodexMarketplaces {
    marketplaces: Vec<Marketplace>,
}

#[derive(Deserialize)]
pub struct Marketplace {
    pub name: String,
    /// Nothing for one that is not on this Mac.
    #[serde(alias = "root")]
    pub path: Option<PathBuf>,
}

impl From<ClaudePlugin> for ListedPlugin {
    fn from(mut plugin: ClaudePlugin) -> Self {
        Self {
            id: plugin.id,
            folder: plugin.read_from_folder,
            is_broken: !plugin.errors.is_empty(),
            is_on: plugin.enabled,
            server: plugin
                .mcp_servers
                .remove(PLUGIN)
                .and_then(|server| serde_json::from_value(server).ok()),
            version: plugin.folder_version.or(plugin.version),
        }
    }
}

impl From<CodexPlugin> for ListedPlugin {
    fn from(plugin: CodexPlugin) -> Self {
        Self {
            id: plugin.plugin_id,
            folder: plugin.source.path,
            is_broken: false,
            is_on: plugin.enabled,
            server: None,
            version: plugin.version,
        }
    }
}

pub fn read_plugins(agent: PluginAgent, list: &[u8]) -> Result<Vec<ListedPlugin>> {
    Ok(match agent {
        PluginAgent::ClaudeCode => serde_json::from_slice::<Vec<ClaudePlugin>>(list)?
            .into_iter()
            // The list also holds the plugins of single projects.
            .filter(|plugin| !matches!(plugin.scope.as_deref(), Some("project" | "local")))
            .map(ListedPlugin::from)
            .collect(),
        PluginAgent::Codex => serde_json::from_slice::<CodexPlugins>(list)?
            .installed
            .into_iter()
            .map(ListedPlugin::from)
            .collect(),
    })
}

pub fn read_marketplaces(agent: PluginAgent, list: &[u8]) -> Result<Vec<Marketplace>> {
    match agent {
        PluginAgent::ClaudeCode => serde_json::from_slice(list),
        PluginAgent::Codex => {
            serde_json::from_slice::<CodexMarketplaces>(list).map(|list| list.marketplaces)
        }
    }
}

pub fn read_codex_server(server: &[u8]) -> Result<ServerCommand> {
    serde_json::from_slice::<CodexServer>(server).map(|server| server.transport)
}

/// Whether the settings of Claude Code hold a server with the name of the plugin.
pub fn has_claude_server(settings: &[u8]) -> Result<bool> {
    let settings: ClaudeSettings = serde_json::from_slice(settings)?;

    Ok(settings.mcp_servers.contains_key(PLUGIN))
}
