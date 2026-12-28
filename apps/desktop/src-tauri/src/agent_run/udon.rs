//! Udon as a program: what it gets for a run, and what its lines say.

use serde::Deserialize;

use super::{Guard, News, Session, Task, describe_command, describe_file};
use crate::agent_runs::RunFault;
use crate::agents::Agent;

pub const PROGRAM: &str = "udon";

pub const GUARD: Guard = Guard {
    agent: Agent::Udon,
    program: PROGRAM,
    question: &["help", "run"],
    words: &[
        "in-place",
        "--mode",
        "--no-services",
        "--allow-internet",
        "--deny-host",
    ],
};

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum Line {
    #[serde(rename_all = "camelCase")]
    SessionOpened {
        session_id: String,
    },
    Text {
        delta: String,
    },
    TextEnded,
    ToolStarted {
        target: String,
        tool: String,
    },
    TurnEnded {
        outcome: String,
    },
    #[serde(other)]
    Other,
}

/// Udon closes the hosts of the remotes by itself too. It keeps no option from an earlier run but the sandbox.
pub fn write_arguments(task: &Task<'_>) -> Vec<String> {
    let place: &[&str] = match task.session {
        Session::Earlier(id) => &["--resume", id],
        // Udon does not tell which sessions are open, so nobody asks for a copy of one.
        Session::New | Session::CopyOf(_) => &["--sandbox", "in-place"],
    };

    let services: &[&str] = if task.access.mcp_servers {
        &[]
    } else {
        &["--no-services"]
    };

    let internet: &[&str] = if task.access.internet {
        &["--allow-internet"]
    } else {
        &[]
    };

    ["run", "--json", "--mode", "auto"]
        .iter()
        .chain(place)
        .chain(services)
        .chain(internet)
        .copied()
        .chain(
            task.hosts
                .iter()
                .flat_map(|host| ["--deny-host", host.as_str()]),
        )
        .chain(["-"])
        .map(str::to_owned)
        .collect()
}

pub fn read_line(line: &str) -> Vec<News> {
    match serde_json::from_str(line).unwrap_or(Line::Other) {
        Line::SessionOpened { session_id } => vec![News::Session(session_id)],
        Line::Text { delta } => vec![News::Text(delta)],
        Line::TextEnded => vec![News::TextEnd],
        Line::ToolStarted { target, tool } => read_step(&tool, &target)
            .map(News::Step)
            .into_iter()
            .collect(),
        Line::TurnEnded { outcome } if outcome == "done" => vec![News::End],
        Line::TurnEnded { .. } => vec![News::Fault(RunFault::Error, None)],
        Line::Other => Vec::new(),
    }
}

fn read_step(tool: &str, target: &str) -> Option<String> {
    match tool {
        "bash" => Some(describe_command(target)),
        "edit" | "write" => Some(describe_file("Edits", target)),
        "read" => Some(describe_file("Reads", target)),
        "search" => Some("Searches the code".to_owned()),
        "web" => Some("Searches the web".to_owned()),
        _ => None,
    }
}
