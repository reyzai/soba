//! The plugin that the app gives to the agents: the skill, and the entry that starts the MCP server. It lies in a
//! folder with its own marketplace, because both agents take a plugin only from one.

use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use include_dir::{Dir, include_dir};
use serde_json::{Value, json};

/// The name keeps the plugin of the app apart from the one of the repository. An agent that knows another
/// marketplace of this name keeps that one.
pub const MARKETPLACE: &str = "soba-app";

/// The plugin in the lists of both agents.
pub const PLUGIN_ID: &str = "soba@soba-app";

/// The name of the plugin and of its server, also when it comes from somebody else.
pub const PLUGIN: &str = "soba";

/// The command that starts the MCP server. Node brings `npx`, and a Storybook needs Node too.
pub const SERVER_COMMAND: [&str; 4] = ["npx", "-y", "@reyzai/soba", "mcp"];

static SKILL: Dir<'_> = include_dir!("$CARGO_MANIFEST_DIR/../../../skills/soba");

const PLUGIN_MANIFEST: &str = include_str!("../../../../.claude-plugin/plugin.json");
const MARKETPLACE_MANIFEST: &str = include_str!("../../../../.claude-plugin/marketplace.json");

/// Where the plugin lies for one person. An agent reads it there in each session, so it stays when the app moves or
/// goes away.
pub fn find_folder(home: &Path) -> PathBuf {
    home.join(".soba/plugin")
}

/// Writes the plugin of this version of the app as a whole, in the place of an older one.
pub fn write(folder: &Path, version: &str) -> io::Result<()> {
    let next = folder.with_extension("next");
    let manifests = next.join(".claude-plugin");
    let skill = next.join("skills/soba");

    let mut plugin: Value = serde_json::from_str(PLUGIN_MANIFEST)?;
    let mut marketplace: Value = serde_json::from_str(MARKETPLACE_MANIFEST)?;
    let [command, arguments @ ..] = SERVER_COMMAND;

    plugin["version"] = version.into();
    plugin["mcpServers"] = json!({ PLUGIN: { "command": command, "args": arguments } });
    marketplace["name"] = MARKETPLACE.into();

    delete(&next)?;
    fs::create_dir_all(&manifests)?;
    fs::create_dir_all(&skill)?;
    fs::write(manifests.join("plugin.json"), plugin.to_string())?;
    fs::write(manifests.join("marketplace.json"), marketplace.to_string())?;
    SKILL.extract(&skill)?;
    delete(folder)?;

    fs::rename(next, folder)
}

pub fn delete(folder: &Path) -> io::Result<()> {
    match fs::remove_dir_all(folder) {
        Err(error) if error.kind() != io::ErrorKind::NotFound => Err(error),
        _ => Ok(()),
    }
}
