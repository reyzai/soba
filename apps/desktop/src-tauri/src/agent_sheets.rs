//! What the app asks before it changes an agent, or shows a board what the agents have.

use semver::Version;

use crate::agent_plugin;
use crate::agents::Agent;
use crate::sheet::Sheet;

/// What the plugin puts into an agent. The command has a line of its own, so the person can read it as a whole.
fn list_parts(version: &Version) -> String {
    format!(
        "• A skill that explains the board\n\
        • An MCP server that runs\n{}\n\n\
        The plugin is in the folder ~/.soba.",
        agent_plugin::format_server_command(version)
    )
}

pub fn describe_install(agent: Agent, version: &Version) -> Sheet {
    let name = agent.name();

    Sheet {
        title: format!("Install Soba in {name}?"),
        text: format!(
            "This adds the plugin “soba” to {name}:\n\n{}",
            list_parts(version)
        ),
        confirm: "Install",
        cancel: Some("Cancel"),
    }
}

pub fn describe_update(agent: Agent, version: &Version) -> Sheet {
    let name = agent.name();

    Sheet {
        title: format!("Update Soba in {name}?"),
        text: format!(
            "This updates the plugin “soba” in {name}:\n\n{}",
            list_parts(version)
        ),
        confirm: "Update",
        cancel: Some("Cancel"),
    }
}

pub fn describe_removal(agent: Agent) -> Sheet {
    Sheet {
        title: format!("Remove Soba from {}?", agent.name()),
        text: "This removes the plugin “soba” with its skill and its MCP server.".to_owned(),
        confirm: "Remove",
        cancel: Some("Cancel"),
    }
}

/// A board of a team sees nothing about the agents before the person says yes. The app has not looked for them yet,
/// so this question tells the board nothing.
pub fn describe_view(host: &str) -> Sheet {
    Sheet {
        title: format!("Show your agents to {host}?"),
        text: format!(
            "The board of {host} then sees whether Claude Code and Codex are on this Mac, and whether they have \
            Soba. It changes nothing on this Mac."
        ),
        confirm: "Show",
        cancel: Some("Cancel"),
    }
}

#[cfg(test)]
mod tests {
    use semver::Version;

    use super::{describe_install, describe_update};
    use crate::agents::Agent;

    #[test]
    fn show_the_whole_command_that_the_agent_runs() {
        let version = Version::new(1, 2, 3);
        let line = "\n/bin/sh -c 'cd / && exec npx -y @reyzai/soba@1.2.3 mcp --cwd \"$OLDPWD\"'\n";

        for describe in [describe_install, describe_update] {
            let text = describe(Agent::Codex, &version).text;

            assert!(text.contains(line), "{text}");
        }
    }
}
