//! What the app asks before it changes an agent, or shows a board what the agents have.

use crate::agent_plugin::SERVER_COMMAND;
use crate::agents::Agent;
use crate::sheet::Sheet;

/// The parts of the plugin, as the sheets list them.
fn list_parts() -> String {
    format!(
        "• a skill, which teaches the agent to work with a board\n\
        • an MCP server, which starts with “{}”",
        SERVER_COMMAND.join(" ")
    )
}

pub fn describe_install(agent: Agent) -> Sheet {
    let name = agent.name();

    Sheet {
        title: format!("Install Soba in {name}?"),
        text: format!(
            "Soba writes the plugin “soba” to the folder .soba in your home folder, and adds it to your settings \
            of {name}. It holds:\n\n{}",
            list_parts()
        ),
        confirm: "Install",
        cancel: Some("Cancel"),
    }
}

pub fn describe_update(agent: Agent) -> Sheet {
    Sheet {
        title: format!("Update Soba in {}?", agent.name()),
        text: format!(
            "The plugin “soba” gets the version of this app. It holds:\n\n{}",
            list_parts()
        ),
        confirm: "Update",
        cancel: Some("Cancel"),
    }
}

pub fn describe_removal(agent: Agent) -> Sheet {
    let name = agent.name();

    Sheet {
        title: format!("Remove Soba from {name}?"),
        text: format!(
            "The plugin “soba” goes out of your settings of {name}, with its skill and its MCP server."
        ),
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
