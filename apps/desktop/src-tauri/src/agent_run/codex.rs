//! Codex as a program: what it gets for a run, and what its lines say.

use std::io;

use serde::Deserialize;

use super::{Guard, News, Session, Task, describe_command, describe_file};
use crate::agent_program;
use crate::agent_runs::RunFault;
use crate::agents::Agent;

pub const PROGRAM: &str = "codex";

pub const GUARD: Guard = Guard {
    agent: Agent::Codex,
    program: PROGRAM,
    question: &["features", "list"],
    words: &["network_proxy"],
};

#[derive(Deserialize)]
#[serde(tag = "type")]
enum Line {
    #[serde(rename = "item.completed")]
    ItemCompleted { item: Item },
    #[serde(rename = "item.started")]
    ItemStarted { item: Item },
    #[serde(rename = "thread.started")]
    ThreadStarted { thread_id: String },
    #[serde(rename = "turn.completed")]
    TurnCompleted,
    #[serde(rename = "turn.failed")]
    TurnFailed { error: Failure },
    #[serde(other)]
    Other,
}

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum Item {
    AgentMessage {
        text: String,
    },
    CommandExecution {
        command: String,
    },
    FileChange {
        changes: Vec<Change>,
    },
    WebSearch,
    #[serde(other)]
    Other,
}

#[derive(Deserialize)]
struct Change {
    path: String,
}

#[derive(Deserialize)]
struct Failure {
    message: String,
}

#[derive(Deserialize)]
struct Server {
    name: String,
}

/// A plugin and an app of `ChatGPT` bring servers of their own.
const NO_PLUGINS: [&str; 4] = ["--disable", "plugins", "--disable", "apps"];

/// The person is signed in there, so an agent could push without a command.
const NO_BROWSER: [&str; 8] = [
    "--disable",
    "browser_use",
    "--disable",
    "browser_use_external",
    "--disable",
    "computer_use",
    "--disable",
    "in_app_browser",
];

/// The MCP servers of the settings, also of those in the project. No single option turns them off, and Codex refuses a
/// setting for a server of a plugin.
///
/// # Errors
///
/// Fails when the program gives no list. A run would start servers that the person turned off.
pub async fn list_servers(task: &Task<'_>) -> io::Result<Vec<String>> {
    // Codex reads the settings of the project in its folder too.
    let mut command = task.programs.prepare(&task.checkout.folder, PROGRAM)?;
    let list = agent_program::ask(command.args(["mcp", "list", "--json"]).args(NO_PLUGINS)).await?;

    let servers: Vec<Server> = serde_json::from_slice(&list)?;

    Ok(servers.into_iter().map(|server| server.name).collect())
}

/// The sandbox of Codex keeps `.git` from each write by itself. `approval_policy` makes a no of each question.
pub fn write_arguments(task: &Task<'_>, servers: &[String]) -> Vec<String> {
    let (command, session): (&[&str], &[&str]) = match task.session {
        Session::Earlier(id) => (&["exec", "resume"], &[id]),
        // Codex does not tell which sessions are open, so nobody asks for a copy of one.
        Session::New | Session::CopyOf(_) => (&["exec"], &[]),
    };

    let mut options = vec![
        r#"sandbox_mode="workspace-write""#.to_owned(),
        r#"approval_policy="never""#.to_owned(),
        format!(
            "sandbox_workspace_write.network_access={}",
            task.access.internet
        ),
        write_proxy(task),
    ];

    // This tool of Codex runs outside of the sandbox.
    if !task.access.internet {
        options.push(r#"web_search="disabled""#.to_owned());
    }

    // The settings take a name with no quotes. One that needs them stops Codex before it starts.
    options.extend(
        servers
            .iter()
            .map(|name| format!("mcp_servers.{name}.enabled=false")),
    );

    let plugins: &[&str] = if task.access.mcp_servers {
        &[]
    } else {
        &NO_PLUGINS
    };

    command
        .iter()
        .chain(&["--json"])
        .map(|&argument| argument.to_owned())
        .chain(
            options
                .into_iter()
                .flat_map(|option| ["-c".to_owned(), option]),
        )
        .chain(
            NO_BROWSER
                .iter()
                .chain(plugins)
                .chain(session)
                .chain(&["-"])
                .map(|&argument| argument.to_owned()),
        )
        .collect()
}

/// The proxy lets the commands reach each host but the ones of the remotes. It starts only with an open network.
fn write_proxy(task: &Task<'_>) -> String {
    let rules: Vec<_> = task
        .hosts
        .iter()
        .map(|host| format!(r#","**.{host}"="deny""#))
        .collect();

    format!(
        r#"features.network_proxy={{enabled={},domains={{"*"="allow"{}}}}}"#,
        task.access.internet,
        rules.concat()
    )
}

pub fn read_line(line: &str) -> Vec<News> {
    match serde_json::from_str(line).unwrap_or(Line::Other) {
        Line::ItemCompleted {
            item: Item::AgentMessage { text },
        } => vec![News::Answer(text)],
        Line::ItemStarted { item } | Line::ItemCompleted { item } => {
            read_step(item).into_iter().collect()
        }
        Line::ThreadStarted { thread_id } => vec![News::Session(thread_id)],
        Line::TurnCompleted => vec![News::End],
        Line::TurnFailed { error } => vec![News::Fault(find_fault(&error.message), None)],
        Line::Other => Vec::new(),
    }
}

fn read_step(item: Item) -> Option<News> {
    let step = match item {
        Item::CommandExecution { command } => describe_command(&command),
        Item::FileChange { changes } => describe_file("Edits", &changes.first()?.path),
        Item::WebSearch => "Searches the web".to_owned(),
        Item::AgentMessage { .. } | Item::Other => return None,
    };

    Some(News::Step(step))
}

/// Codex tells the kind of a failure only in its words.
fn find_fault(message: &str) -> RunFault {
    let message = message.to_lowercase();

    if message.contains("usage limit") {
        RunFault::Limit
    } else {
        RunFault::Error
    }
}
