//! What the app asks before it changes an agent, or shows a board what the agents have.

use crate::agent_plugin::SERVER_COMMAND;
use crate::agents::Agent;
use crate::sheet::Sheet;

/// What the plugin puts into an agent. The command has a line of its own, so the person can read it as a whole.
fn list_parts() -> String {
    format!(
        "• A skill that explains the board\n\
        • An MCP server that runs\n   {}\n\n\
        The plugin is in the folder ~/.soba.",
        SERVER_COMMAND.join(" ")
    )
}

pub fn describe_install(agent: Agent) -> Sheet {
    let name = agent.name();

    Sheet {
        title: format!("Install Soba in {name}?"),
        text: format!("This adds the plugin “soba” to {name}:\n\n{}", list_parts()),
        confirm: "Install",
        cancel: Some("Cancel"),
    }
}

pub fn describe_update(agent: Agent) -> Sheet {
    let name = agent.name();

    Sheet {
        title: format!("Update Soba in {name}?"),
        text: format!(
            "This updates the plugin “soba” in {name}:\n\n{}",
            list_parts()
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

/// A board of a team sees nothing about the agents before the person says yes.
pub fn describe_view(host: &str) -> Sheet {
    Sheet {
        title: format!("Show your agents to {host}?"),
        text: format!("{} It changes nothing on this Mac.", write_view(host)),
        confirm: "Show",
        cancel: Some("Cancel"),
    }
}

/// Adds what the board sees after this press.
pub fn add_view(sheet: Sheet, host: &str) -> Sheet {
    Sheet {
        text: format!("{}\n\n{}", sheet.text, write_view(host)),
        ..sheet
    }
}

fn write_view(host: &str) -> String {
    format!(
        "The board of {host} then sees whether Claude Code and Codex are on this Mac, and whether they have Soba."
    )
}
