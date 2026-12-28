//! Claude Code as a program: what it gets for a run, and what its lines say.

use std::io;
use std::path::PathBuf;

use serde::Deserialize;
use serde_json::{Value, json};

use super::{Guard, News, Session, Task, describe_command, describe_file};
use crate::agent_program::Programs;
use crate::agent_runs::RunFault;
use crate::agents::Agent;
use crate::checkout::Checkout;

pub const PROGRAM: &str = "claude";

pub const GUARD: Guard = Guard {
    agent: Agent::ClaudeCode,
    program: PROGRAM,
    question: &["--help"],
    words: &["--permission-prompts"],
};

/// The rules, the memory and the hooks of the person stay on. Nobody is there to answer, so a question gets a no. The
/// browser stays off, because the person is signed in there.
const ARGUMENTS: [&str; 13] = [
    "-p",
    "--permission-mode",
    "auto",
    "--permission-prompts",
    "none",
    "--disallowedTools",
    "Bash(git commit *),Bash(git push *),Bash(gh pr *)",
    "--no-chrome",
    "--max-turns",
    "60",
    "--output-format",
    "stream-json",
    "--verbose",
];

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum Line {
    Assistant {
        message: Message,
        error: Option<String>,
    },
    RateLimitEvent {
        rate_limit_info: Limit,
    },
    Result {
        #[serde(default)]
        result: String,
        is_error: bool,
    },
    System {
        subtype: String,
        session_id: Option<String>,
    },
    #[serde(other)]
    Other,
}

#[derive(Deserialize)]
struct Message {
    content: Vec<Content>,
}

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum Content {
    ToolUse {
        name: String,
        input: Value,
    },
    #[serde(other)]
    Other,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Limit {
    status: String,
    resets_at: Option<i64>,
}

/// A session of Claude Code that is open somewhere on this Mac.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenSession {
    pub session_id: String,
    cwd: PathBuf,
    status: Option<String>,
    /// In milliseconds since 1970.
    #[serde(default)]
    pub started_at: u64,
}

impl OpenSession {
    pub fn is_busy(&self) -> bool {
        self.status.as_deref() == Some("busy")
    }
}

/// The sessions that are open in a checkout now, and not in a folder inside of it. Such a folder can be another project.
///
/// # Errors
///
/// Fails when the program gives no list.
pub async fn list_sessions(
    programs: &Programs,
    checkout: &Checkout,
) -> io::Result<Vec<OpenSession>> {
    let folder = checkout.folder.to_string_lossy();

    let list = programs
        .ask(PROGRAM, &["agents", "--json", "--cwd", &folder])
        .await?;

    let mut sessions: Vec<OpenSession> = serde_json::from_slice(&list)?;

    sessions.retain(|session| {
        session
            .cwd
            .canonicalize()
            .is_ok_and(|open| open == checkout.folder)
    });

    Ok(sessions)
}

pub fn write_arguments(task: &Task<'_>) -> Vec<String> {
    let session: &[&str] = match task.session {
        Session::New => &[],
        Session::Earlier(id) => &["--resume", id],
        Session::CopyOf(id) => &["--resume", id, "--fork-session"],
    };

    // A server of MCP works outside of the sandbox.
    let servers: &[&str] = if task.access.mcp_servers {
        &[]
    } else {
        &["--strict-mcp-config"]
    };

    let settings = write_settings(task);

    ARGUMENTS
        .iter()
        .chain(servers)
        .chain(&["--settings", settings.as_str()])
        .chain(session)
        .map(|&argument| argument.to_owned())
        .collect()
}

/// The commands of the agent can only read the repository, and reach no host of its remotes. So a commit and a push fail
/// in each form. The tools of Claude Code run outside of the sandbox, and the rules hold them.
fn write_settings(task: &Task<'_>) -> String {
    let Checkout { folder, git } = task.checkout;
    // In a worktree, it is a file that leads to the repository.
    let link = folder.join(".git");

    let hosts: Vec<_> = task
        .hosts
        .iter()
        .flat_map(|host| [host.clone(), format!("*.{host}")])
        .collect();

    // A rule for `Edit` holds each tool that writes a file.
    let files = [git, &link]
        .into_iter()
        .flat_map(|path| ["", "/**"].map(|rest| format!("Edit(/{}{rest})", path.display())));

    let web: Vec<_> = if task.access.internet {
        hosts
            .iter()
            .map(|host| format!("WebFetch(domain:{host})"))
            .collect()
    } else {
        ["WebFetch", "WebSearch"].map(str::to_owned).to_vec()
    };

    json!({
        "permissions": {
            "blockWritesOutsideWorkingDirectories": true,
            "deny": files.chain(web).collect::<Vec<_>>(),
        },
        "sandbox": {
            "allowUnsandboxedCommands": false,
            "enabled": true,
            "failIfUnavailable": true,
            "filesystem": { "denyWrite": [git, &link] },
            // Without the strict list, the auto mode judges each host that a command names.
            "network": { "deniedDomains": hosts, "strictAllowlist": !task.access.internet },
        },
    })
    .to_string()
}

pub fn read_line(line: &str) -> Vec<News> {
    match serde_json::from_str(line).unwrap_or(Line::Other) {
        Line::Assistant { message, error } => error
            .and_then(|error| read_error(&error))
            .into_iter()
            .chain(message.content.into_iter().filter_map(read_content))
            .collect(),
        Line::RateLimitEvent { rate_limit_info } if rate_limit_info.status == "rejected" => {
            vec![News::Fault(RunFault::Limit, rate_limit_info.resets_at)]
        }
        Line::Result { is_error: true, .. } => vec![News::Fault(RunFault::Error, None)],
        Line::Result { result, .. } => vec![News::Answer(result), News::End],
        Line::System {
            subtype,
            session_id: Some(id),
        } if subtype == "init" => vec![News::Session(id)],
        Line::RateLimitEvent { .. } | Line::System { .. } | Line::Other => Vec::new(),
    }
}

fn read_error(error: &str) -> Option<News> {
    match error {
        "authentication_failed" => Some(News::Fault(RunFault::SignedOut, None)),
        "rate_limit" => Some(News::Fault(RunFault::Limit, None)),
        _ => None,
    }
}

fn read_content(content: Content) -> Option<News> {
    let Content::ToolUse { name, input } = content else {
        return None;
    };

    let read = |key: &str| input[key].as_str();

    let step = match name.as_str() {
        "Bash" => describe_command(read("command")?),
        "Edit" | "Write" => describe_file("Edits", read("file_path")?),
        "Read" => describe_file("Reads", read("file_path")?),
        "Glob" | "Grep" => "Searches the code".to_owned(),
        "WebFetch" | "WebSearch" => "Searches the web".to_owned(),
        _ => return None,
    };

    Some(News::Step(step))
}
