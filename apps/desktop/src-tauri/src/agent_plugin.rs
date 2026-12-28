//! The plugin that the app gives to the agents: the skill, and the entry that starts the MCP server. It lies in a
//! folder with its own marketplace, because both agents take a plugin only from one.

use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use include_dir::{Dir, include_dir};
use rustix::fs::{CWD, RenameFlags, renameat_with};
use rustix::io::Errno;
use semver::{Version, VersionReq};
use serde_json::{Value, json};

use crate::folder;

/// The name keeps the plugin of the app apart from the one of the repository. An agent that knows another
/// marketplace of this name keeps that one.
pub const MARKETPLACE: &str = "soba-app";

/// The plugin in the lists of both agents.
pub const PLUGIN_ID: &str = "soba@soba-app";

/// The name of the plugin and of its server, also when it comes from somebody else.
pub const PLUGIN: &str = "soba";

/// The program that starts the MCP server. Node brings it, and a Storybook needs Node too.
pub const SERVER_PROGRAM: &str = "npx";

/// The versions of Node that run the package.
const PACKAGE_MANIFEST: &str = include_str!("../../../../package.json");

static SKILL: Dir<'_> = include_dir!("$CARGO_MANIFEST_DIR/../../../skills/soba");

const PLUGIN_MANIFEST: &str = include_str!("../../../../.claude-plugin/plugin.json");
const MARKETPLACE_MANIFEST: &str = include_str!("../../../../.claude-plugin/marketplace.json");

/// Where the plugin lies for one person. An agent reads it there in each session, so it stays when the app moves or
/// goes away.
pub fn find_folder(home: &Path) -> PathBuf {
    home.join(".soba/plugin")
}

/// The command that starts the MCP server. The app and the package have one version, so an old app never starts a newer
/// package.
pub fn format_server_command(version: &Version) -> String {
    format!("{SERVER_PROGRAM} -y @reyzai/soba@{version} mcp")
}

/// Writes the plugin of this version of the app as a whole, in the place of an older one. An agent can read the folder
/// at any time, so the new one takes its place in one step.
pub fn write(folder: &Path, version: &Version) -> io::Result<()> {
    let next = folder.with_extension("next");
    let manifests = next.join(".claude-plugin");
    let skill = next.join("skills/soba");

    let mut plugin: Value = serde_json::from_str(PLUGIN_MANIFEST)?;
    let mut marketplace: Value = serde_json::from_str(MARKETPLACE_MANIFEST)?;

    let command = format_server_command(version);
    let arguments: Vec<&str> = command.split(' ').skip(1).collect();

    plugin["version"] = version.to_string().into();
    plugin["mcpServers"] = json!({ PLUGIN: { "command": SERVER_PROGRAM, "args": arguments } });
    marketplace["name"] = MARKETPLACE.into();

    folder::delete(&next)?;
    fs::create_dir_all(&manifests)?;
    fs::create_dir_all(&skill)?;
    fs::write(manifests.join("plugin.json"), plugin.to_string())?;
    fs::write(manifests.join("marketplace.json"), marketplace.to_string())?;
    SKILL.extract(&skill)?;

    match renameat_with(CWD, &next, CWD, folder, RenameFlags::EXCHANGE) {
        Ok(()) => folder::delete(&next),
        // There is no older one, or the disk cannot exchange two folders.
        Err(Errno::NOENT | Errno::NOTSUP) => {
            folder::delete(folder)?;

            fs::rename(next, folder)
        }
        Err(error) => Err(error.into()),
    }
}

/// Deletes the plugin, and the folder around it when that one is empty then.
pub fn delete(folder: &Path) -> io::Result<()> {
    folder::delete(folder)?;

    if let Some(parent) = folder.parent() {
        // Another program can keep a file there.
        let _ = fs::remove_dir(parent);
    }

    Ok(())
}

/// The versions of Node that the MCP server runs on.
pub fn read_node_versions() -> serde_json::Result<VersionReq> {
    let manifest: Value = serde_json::from_str(PACKAGE_MANIFEST)?;

    serde_json::from_value(manifest["engines"]["node"].clone())
}

#[cfg(test)]
mod tests {
    use std::thread;

    use semver::Version;
    use tempfile::TempDir;

    use super::{find_folder, write};

    #[test]
    fn stays_there_for_an_agent_that_reads_it_during_an_update() {
        let home = TempDir::new().expect("makes a home");
        let folder = find_folder(home.path());
        let skill = folder.join("skills/soba/SKILL.md");

        write(&folder, &Version::new(1, 0, 0)).expect("writes the plugin");

        let updates = thread::spawn(move || {
            for _ in 0..100 {
                write(&folder, &Version::new(1, 0, 1)).expect("writes the plugin again");
            }
        });

        while !updates.is_finished() {
            assert!(skill.exists());
        }

        updates.join().expect("updates");
    }
}
