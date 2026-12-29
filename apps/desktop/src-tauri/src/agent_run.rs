//! One run of the person's own agent in their checkout. The app chooses the program and each argument, and no shell reads
//! them. The words of the mention come through the standard input, because each program on the Mac can read an argument.

pub mod claude_code;
mod codex;
mod udon;

use std::collections::BTreeSet;
use std::io;
use std::path::Path;
use std::process::Stdio;
use std::time::Duration;

use rustix::process::Signal;
use tokio::io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader};
use tokio::process::{Child, ChildStdin, Command};
use tokio::time::timeout;

use crate::agent_access::Access;
use crate::agent_program::{ProcessGroup, Programs};
use crate::agent_runs::{RunAgent, RunFault};
use crate::agents::Agent;
use crate::checkout::Checkout;

/// How long an agent can take for its end.
pub const EXIT_LIMIT: Duration = Duration::from_secs(3);

/// The name of the file with the comments of a thread.
pub const THREAD_FILE: &str = "thread.json";

/// The ways to a push that do not stand in a file. Hooks run outside of a sandbox, and find them too.
const SIGN_INS: [&str; 5] = [
    "SSH_AUTH_SOCK",
    "GH_TOKEN",
    "GITHUB_TOKEN",
    "GH_ENTERPRISE_TOKEN",
    "GITHUB_ENTERPRISE_TOKEN",
];

/// Git asks nobody for a password, and `gh` finds no account.
const NO_SIGN_IN: [(&str, &str); 5] = [
    ("GH_CONFIG_DIR", "/var/empty"),
    ("GIT_TERMINAL_PROMPT", "0"),
    ("GIT_CONFIG_COUNT", "1"),
    ("GIT_CONFIG_KEY_0", "credential.helper"),
    ("GIT_CONFIG_VALUE_0", ""),
];

/// The conversation that a run goes on with.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Session {
    New,
    /// The one of an earlier run.
    Earlier(String),
    /// A copy of one that the person has open. The original stays as it is.
    CopyOf(String),
}

/// All that a run depends on.
pub struct Task<'run> {
    pub programs: &'run Programs,
    pub agent: Agent,
    pub checkout: &'run Checkout,
    /// The hosts of the Git remotes. They stay closed also with the internet.
    pub hosts: &'run BTreeSet<String>,
    pub access: Access,
    pub session: &'run Session,
    pub prompt: &'run str,
}

/// What an agent says while it works.
#[derive(Debug, PartialEq, Eq)]
pub enum News {
    /// The ID of its conversation.
    Session(String),
    Step(String),
    /// A part of a message.
    Text(String),
    TextEnd,
    /// A whole message. The last one is for the thread.
    Answer(String),
    /// With the second since 1970 in which a limit ends.
    Fault(RunFault, Option<i64>),
    /// It ended its work.
    End,
}

#[derive(Debug, PartialEq, Eq)]
pub enum RunEnd {
    Answered(String),
    Failed(RunFault, Option<i64>),
}

/// How to see whether the program of an agent knows each option that holds its commands. An older one could leave a
/// setting out and say nothing.
pub struct Guard {
    agent: Agent,
    program: &'static str,
    question: &'static [&'static str],
    words: &'static [&'static str],
}

impl Guard {
    /// Looks for the agent on this Mac. One that is not here is no agent of the list.
    async fn check(&self, programs: &Programs) -> Option<RunAgent> {
        programs.find(self.program)?;

        let is_known = programs
            .ask(self.program, self.question)
            .await
            .is_ok_and(|answer| {
                let answer = String::from_utf8_lossy(&answer);

                self.words.iter().all(|word| answer.contains(word))
            });

        Some(RunAgent {
            agent: self.agent,
            is_too_old: !is_known,
        })
    }
}

/// The agents on this Mac that can work for a mention, in the order of the list.
pub async fn list_agents(programs: &Programs) -> Vec<RunAgent> {
    let agents: [Option<RunAgent>; 3] = tokio::join!(
        udon::GUARD.check(programs),
        claude_code::GUARD.check(programs),
        codex::GUARD.check(programs),
    )
    .into();

    agents.into_iter().flatten().collect()
}

/// Tells the news of a run, and answers with its end. It has none when `stopped` comes first: a signal then lets the
/// agent save its conversation. Nothing that the program started goes on after the run.
///
/// # Errors
///
/// Fails when the program does not start, and when it ends without a word about it.
pub async fn run(
    task: &Task<'_>,
    on_news: impl Fn(News),
    stopped: impl Future<Output = ()>,
) -> io::Result<Option<RunEnd>> {
    let Task {
        programs, agent, ..
    } = *task;

    let (program, arguments, read_line) = match agent {
        Agent::Udon => (
            udon::PROGRAM,
            udon::write_arguments(task),
            udon::read_line as fn(&str) -> Vec<News>,
        ),
        Agent::ClaudeCode => (
            claude_code::PROGRAM,
            claude_code::write_arguments(task),
            claude_code::read_line as fn(&str) -> Vec<News>,
        ),
        Agent::Codex => {
            let servers = if task.access.mcp_servers {
                Vec::new()
            } else {
                codex::list_servers(task).await?
            };

            (
                codex::PROGRAM,
                codex::write_arguments(task, &servers),
                codex::read_line as fn(&str) -> Vec<News>,
            )
        }
    };

    let mut command = programs.prepare(&task.checkout.folder, program)?;
    let mut process = close_sign_ins(&mut command)
        .args(arguments)
        .stdin(Stdio::piped())
        .spawn()?;

    let group = ProcessGroup::new(&process);
    let input = process.stdin.take().ok_or(io::ErrorKind::BrokenPipe)?;
    let output = process.stdout.take().ok_or(io::ErrorKind::BrokenPipe)?;
    let messages = process.stderr.take().ok_or(io::ErrorKind::BrokenPipe)?;

    // It reads beside the rest, so a full pipe never stops the program.
    let errors = tokio::spawn(read_text(messages));

    let talking = async {
        tokio::join!(
            write_prompt(input, task.prompt),
            read_end(BufReader::new(output), read_line, on_news),
        )
        .1
    };

    let end = tokio::select! {
        () = stopped => {
            group.send(Signal::TERM);
            wait_for_exit(&mut process).await;

            return Ok(None);
        }
        end = talking => end?,
    };

    wait_for_exit(&mut process).await;
    drop(group);

    match end {
        None | Some(RunEnd::Failed(RunFault::Error, _)) if is_signed_out(programs, agent).await => {
            Ok(Some(RunEnd::Failed(RunFault::SignedOut, None)))
        }
        Some(end) => Ok(Some(end)),
        None => {
            let errors = errors.await.unwrap_or_default();

            Err(io::Error::other(
                errors.trim().lines().last().unwrap_or_default().to_owned(),
            ))
        }
    }
}

/// An agent saves its conversation at its end. One that hangs there ends with its group.
async fn wait_for_exit(process: &mut Child) {
    if timeout(EXIT_LIMIT, process.wait()).await.is_err() {
        log::warn!("The agent did not end in time");
    }
}

/// Asks the agent itself after a failure, because not each one names this reason. Udon has no such question.
async fn is_signed_out(programs: &Programs, agent: Agent) -> bool {
    let answer = match agent {
        Agent::Udon => return false,
        Agent::ClaudeCode => {
            programs
                .ask(claude_code::PROGRAM, &["auth", "status"])
                .await
        }
        Agent::Codex => programs.ask(codex::PROGRAM, &["login", "status"]).await,
    };

    // The other kinds mean that the program gave no answer.
    answer.is_err_and(|error| error.kind() == io::ErrorKind::Other)
}

fn close_sign_ins(command: &mut Command) -> &mut Command {
    for name in SIGN_INS {
        command.env_remove(name);
    }

    command.envs(NO_SIGN_IN)
}

/// A program that ended before it read the prompt tells its reason in its own output.
async fn write_prompt(mut input: ChildStdin, prompt: &str) {
    input.write_all(prompt.as_bytes()).await.ok();
}

/// Reads to the end of the work, or gives nothing when the agent told no end. A later version can write a line that Soba
/// does not know. A program that the agent left behind can hold the output open, so nothing after the end counts.
async fn read_end(
    output: impl AsyncBufReadExt + Unpin,
    read_line: fn(&str) -> Vec<News>,
    on_news: impl Fn(News),
) -> io::Result<Option<RunEnd>> {
    let mut lines = output.lines();
    let mut text = String::new();
    let mut answer = String::new();
    let mut fault: Option<(RunFault, Option<i64>)> = None;

    while let Some(line) = lines.next_line().await? {
        for news in read_line(&line) {
            match news {
                News::Text(part) => text.push_str(&part),
                News::TextEnd => answer = std::mem::take(&mut text),
                News::Answer(whole) => answer = whole,
                // The first reason is the exact one. A general failure follows it.
                News::Fault(kind, until) => {
                    fault.get_or_insert((kind, until));
                }
                News::End if !answer.trim().is_empty() => {
                    return Ok(Some(RunEnd::Answered(answer)));
                }
                News::End => {}
                News::Session(_) | News::Step(_) => on_news(news),
            }
        }
    }

    Ok(fault.map(|(kind, until)| RunEnd::Failed(kind, until)))
}

async fn read_text(mut messages: impl AsyncReadExt + Unpin) -> String {
    let mut text = Vec::new();

    // A part of the text is enough to say what went wrong.
    messages.read_to_end(&mut text).await.ok();

    String::from_utf8_lossy(&text).into_owned()
}

fn describe_file(verb: &str, path: &str) -> String {
    let name = Path::new(path)
        .file_name()
        .unwrap_or_default()
        .to_string_lossy();

    if name == THREAD_FILE {
        "Reads the thread".to_owned()
    } else {
        format!("{verb} {name}")
    }
}

/// Names the program alone, because the rest of a command can hold a secret.
fn describe_command(command: &str) -> String {
    // Codex names the shell that runs the command.
    let command = command
        .split_once(" -lc ")
        .map_or(command, |(_, command)| command)
        .trim_matches(['\'', '"']);

    if command
        .split(|letter: char| !letter.is_ascii_alphanumeric())
        .any(|word| matches!(word, "test" | "tests" | "vitest" | "pytest"))
    {
        return "Runs the tests".to_owned();
    }

    let program = command
        .split("&&")
        .map(str::trim)
        .find(|part| !part.starts_with("cd "))
        .and_then(|part| part.split_whitespace().next())
        .and_then(|program| program.rsplit('/').next())
        .filter(|program| {
            program
                .chars()
                .all(|letter| letter.is_ascii_alphanumeric() || "-_.".contains(letter))
        });

    program.map_or_else(
        || "Runs a command".to_owned(),
        |program| format!("Runs {program}"),
    )
}

#[cfg(test)]
pub mod tests {
    use std::collections::BTreeSet;
    use std::fs;
    use std::future::pending;
    use std::io;
    use std::iter;
    use std::path::{Path, PathBuf};
    use std::sync::Mutex;

    use serde_json::{Value, json};
    use tempfile::TempDir;
    use tokio::sync::oneshot;

    use super::{News, RunEnd, Session, Task, list_agents, run};
    use crate::agent_access::Access;
    use crate::agent_program::Programs;
    use crate::agent_runs::{RunAgent, RunFault};
    use crate::agents::Agent;
    use crate::agents::tests::write_program;
    use crate::checkout::Checkout;
    use crate::test_app::end_soon;

    const PROMPT: &str = "make the button larger; $(touch hacked)";

    const ALL: Access = Access {
        internet: true,
        mcp_servers: true,
    };

    /// What the programs say about the options that hold their commands.
    const GUARD_WORDS: &str = "in-place --mode --no-services --allow-internet --deny-host \
        --permission-prompts network_proxy";

    /// The lines of a run that edits a file and answers, as each agent writes them.
    pub const CLAUDE_LINES: &str = r#"{"type":"system","subtype":"init","session_id":"one"}
{"type":"a kind of a later version"}
{"type":"assistant","message":{"content":[{"type":"text","text":"I read the thread."},{"type":"tool_use","name":"Read","input":{"file_path":"/tmp/x/thread.json"}}]}}
{"type":"assistant","message":{"content":[{"type":"tool_use","name":"Edit","input":{"file_path":"/shop/src/cart.tsx"}}]}}
{"type":"assistant","message":{"content":[{"type":"tool_use","name":"Bash","input":{"command":"cd app && TOKEN=x bun run test"}}]}}
{"type":"assistant","message":{"content":[{"type":"tool_use","name":"Bash","input":{"command":"curl https://user:secret@example.com"}}]}}
{"type":"result","is_error":false,"result":"The button is larger.","session_id":"one"}"#;

    pub const CODEX_LINES: &str = r#"{"type":"thread.started","thread_id":"one"}
{"type":"item.completed","item":{"type":"error","message":"a warning"}}
{"type":"item.completed","item":{"type":"agent_message","text":"I read the thread."}}
{"type":"item.started","item":{"type":"command_execution","command":"/bin/zsh -lc 'cat /tmp/x/thread.json'"}}
{"type":"item.started","item":{"type":"file_change","changes":[{"path":"/shop/src/cart.tsx","kind":"update"}]}}
{"type":"item.completed","item":{"type":"agent_message","text":"The button is larger."}}
{"type":"turn.completed","usage":{}}"#;

    const UDON_LINES: &str = r#"{"type":"session_opened","sessionId":"one"}
{"type":"text","delta":"I read the thread."}
{"type":"text_ended"}
{"type":"tool_started","tool":"edit","target":"src/cart.tsx"}
{"type":"text","delta":"The button "}
{"type":"text","delta":"is larger."}
{"type":"text_ended"}
{"type":"turn_ended","outcome":"done"}"#;

    /// Writes a program that keeps what it gets, and writes some lines.
    pub fn write_agent(home: &Path, name: &str, lines: &str) {
        let body = format!(
            r#"case "$*" in
"help run" | "--help" | "features list") echo '{GUARD_WORDS}'; exit ;;
"mcp list --json --disable plugins --disable apps")
    echo '[{{"name":"linear"}},{{"name":"code_host"}}]'; exit ;;
"mcp list --json"*) echo '[{{"name":"linear"}},{{"name":"code_host"}},{{"name":"of_a_plugin"}}]'; exit ;;
"agents --json"*) echo '[]'; exit ;;
"auth status" | "login status") [ ! -f signed-out ]; exit ;;
esac
printf '%s\n' "$@" > arguments
/usr/bin/env > environment
cat > input
cat <<'END'
{lines}
END"#
        );

        write_program(home, name, &body);
    }

    struct Call {
        agent: Agent,
        name: &'static str,
        home: TempDir,
        hosts: BTreeSet<String>,
    }

    impl Call {
        fn new(agent: Agent, lines: &str) -> Self {
            let home = TempDir::new().expect("makes a home");
            let (name, _) = find_stand_in(agent);

            write_agent(home.path(), name, lines);

            Self {
                agent,
                name,
                home,
                hosts: BTreeSet::from(["code.example.com".to_owned()]),
            }
        }

        fn programs(&self) -> Programs {
            Programs::new(vec![self.home.path().join("bin")])
        }

        async fn run(&self, session: &Session, access: Access) -> (io::Result<RunEnd>, Vec<News>) {
            let checkout = Checkout {
                folder: self.home.path().to_owned(),
                git: PathBuf::from("/shop/.git"),
            };

            let programs = self.programs();

            let task = Task {
                programs: &programs,
                agent: self.agent,
                checkout: &checkout,
                hosts: &self.hosts,
                access,
                session,
                prompt: PROMPT,
            };

            let news = Mutex::new(Vec::new());

            let end = run(
                &task,
                |one| news.lock().expect("keeps the news").push(one),
                pending(),
            )
            .await
            .map(|end| end.expect("goes on to its end"));

            (end, news.into_inner().expect("has the news"))
        }

        fn read(&self, name: &str) -> String {
            fs::read_to_string(self.home.path().join(name)).expect("reads the file")
        }

        fn arguments(&self) -> Vec<String> {
            self.read("arguments").lines().map(str::to_owned).collect()
        }
    }

    async fn read_arguments(agent: Agent, session: &Session, access: Access) -> Vec<String> {
        let (_, lines) = find_stand_in(agent);
        let call = Call::new(agent, lines);

        call.run(session, access)
            .await
            .0
            .expect("ends with an answer");

        call.arguments()
    }

    const fn find_stand_in(agent: Agent) -> (&'static str, &'static str) {
        match agent {
            Agent::Udon => ("udon", UDON_LINES),
            Agent::ClaudeCode => ("claude", CLAUDE_LINES),
            Agent::Codex => ("codex", CODEX_LINES),
        }
    }

    fn has_words(arguments: &[String], words: &[&str]) -> bool {
        arguments.windows(words.len()).any(|found| found == words)
    }

    #[tokio::test]
    async fn tells_the_steps_and_ends_with_the_last_message() {
        for (agent, steps) in [
            (Agent::Udon, &["Edits cart.tsx"][..]),
            (
                Agent::ClaudeCode,
                &[
                    "Reads the thread",
                    "Edits cart.tsx",
                    "Runs the tests",
                    "Runs curl",
                ],
            ),
            (Agent::Codex, &["Runs cat", "Edits cart.tsx"]),
        ] {
            let (name, lines) = find_stand_in(agent);

            let (end, news) = Call::new(agent, lines)
                .run(&Session::New, Access::default())
                .await;

            let expected: Vec<_> = iter::once(News::Session("one".to_owned()))
                .chain(steps.iter().map(|&step| News::Step(step.to_owned())))
                .collect();

            assert_eq!(news, expected, "{name}");
            assert_eq!(
                end.expect("ends"),
                RunEnd::Answered("The button is larger.".to_owned()),
                "{name}"
            );
        }
    }

    #[tokio::test]
    async fn gives_the_words_of_the_person_as_input_alone() {
        for agent in [Agent::Udon, Agent::ClaudeCode, Agent::Codex] {
            let (name, lines) = find_stand_in(agent);
            let call = Call::new(agent, lines);

            call.run(&Session::New, Access::default())
                .await
                .0
                .expect("ends");

            assert_eq!(call.read("input"), PROMPT);
            assert!(!call.arguments().concat().contains("button"), "{name}");
            assert!(!call.home.path().join("hacked").exists(), "{name}");
        }
    }

    #[tokio::test]
    async fn keeps_the_repository_and_its_hosts_from_the_commands_of_claude_code() {
        for access in [Access::default(), ALL] {
            let arguments = read_arguments(Agent::ClaudeCode, &Session::New, access).await;
            let place = arguments.iter().position(|word| word == "--settings");
            let settings = &arguments[place.expect("has settings") + 1];
            let settings: Value = serde_json::from_str(settings).expect("is JSON");
            let sandbox = &settings["sandbox"];

            assert!(has_words(&arguments, &["--permission-mode", "auto"]));
            assert!(has_words(&arguments, &["--permission-prompts", "none"]));
            assert_eq!(sandbox["enabled"], true);
            assert_eq!(sandbox["failIfUnavailable"], true);
            assert_eq!(sandbox["allowUnsandboxedCommands"], false);
            assert_eq!(sandbox["filesystem"]["denyWrite"][0], "/shop/.git");
            assert_eq!(
                sandbox["network"],
                json!({
                    "deniedDomains": ["code.example.com", "*.code.example.com"],
                    "strictAllowlist": !access.internet,
                })
            );
            assert_eq!(
                settings["permissions"]["blockWritesOutsideWorkingDirectories"],
                true
            );
            assert_eq!(
                arguments.iter().any(|word| word == "--strict-mcp-config"),
                !access.mcp_servers
            );
        }
    }

    /// The browser of the person is signed in at the host of the repository.
    #[tokio::test]
    async fn never_gives_an_agent_the_browser_of_the_person() {
        for access in [Access::default(), ALL] {
            assert!(has_words(
                &read_arguments(Agent::ClaudeCode, &Session::New, access).await,
                &["--no-chrome"]
            ));

            let arguments = read_arguments(Agent::Codex, &Session::New, access).await;

            for feature in [
                "browser_use",
                "browser_use_external",
                "computer_use",
                "in_app_browser",
            ] {
                assert!(has_words(&arguments, &["--disable", feature]), "{feature}");
            }
        }
    }

    /// The rules for the tools of Claude Code, which run outside of the sandbox.
    async fn read_denied_tools(access: Access) -> (PathBuf, Vec<String>) {
        let call = Call::new(Agent::ClaudeCode, CLAUDE_LINES);

        call.run(&Session::New, access)
            .await
            .0
            .expect("ends with an answer");

        let arguments = call.arguments();
        let place = arguments.iter().position(|word| word == "--settings");
        let settings: Value =
            serde_json::from_str(&arguments[place.expect("has settings") + 1]).expect("is JSON");

        let denied = serde_json::from_value(settings["permissions"]["deny"].clone())
            .expect("is a list of rules");

        (call.home.path().to_owned(), denied)
    }

    #[tokio::test]
    async fn keeps_the_web_tools_of_claude_code_from_a_closed_internet_and_from_the_repository() {
        let (_, closed) = read_denied_tools(Access::default()).await;
        let (_, open) = read_denied_tools(ALL).await;
        let has = |rules: &[String], rule: &str| rules.iter().any(|found| found == rule);

        for tool in ["WebFetch", "WebSearch"] {
            assert!(has(&closed, tool), "{tool}");
            assert!(!has(&open, tool), "{tool}");
        }

        for host in ["code.example.com", "*.code.example.com"] {
            assert!(has(&open, &format!("WebFetch(domain:{host})")), "{host}");
        }
    }

    #[tokio::test]
    async fn keeps_the_link_of_a_worktree_to_its_repository_from_the_file_tools() {
        for access in [Access::default(), ALL] {
            let (folder, denied) = read_denied_tools(access).await;
            let folder = folder.display();

            for rule in [
                "Edit(//shop/.git)".to_owned(),
                "Edit(//shop/.git/**)".to_owned(),
                format!("Edit(/{folder}/.git)"),
                format!("Edit(/{folder}/.git/**)"),
            ] {
                assert!(denied.contains(&rule), "{rule}");
            }
        }
    }

    #[tokio::test]
    async fn keeps_the_hosts_of_the_repository_from_the_commands_of_codex() {
        for access in [Access::default(), ALL] {
            let arguments = read_arguments(Agent::Codex, &Session::New, access).await;
            let internet = access.internet;

            for setting in [
                r#"sandbox_mode="workspace-write""#.to_owned(),
                r#"approval_policy="never""#.to_owned(),
                format!("sandbox_workspace_write.network_access={internet}"),
                format!(
                    r#"features.network_proxy={{enabled={internet},domains={{"*"="allow","**.code.example.com"="deny"}}}}"#
                ),
            ] {
                assert!(has_words(&arguments, &["-c", &setting]), "{setting}");
            }

            // Codex refuses a setting for a server that is not in its settings.
            assert!(!arguments.concat().contains("of_a_plugin"));

            assert_eq!(
                has_words(&arguments, &["-c", r#"web_search="disabled""#]),
                !internet
            );

            for words in [
                &["-c", "mcp_servers.linear.enabled=false"],
                &["-c", "mcp_servers.code_host.enabled=false"],
                &["--disable", "plugins"],
                &["--disable", "apps"],
            ] {
                assert_eq!(
                    has_words(&arguments, words),
                    !access.mcp_servers,
                    "{words:?}"
                );
            }
        }
    }

    #[tokio::test]
    async fn gives_udon_its_wall_and_only_what_the_person_turned_on() {
        assert_eq!(
            read_arguments(Agent::Udon, &Session::New, Access::default())
                .await
                .join(" "),
            "run --json --mode auto --sandbox in-place --no-services --deny-host code.example.com -"
        );
        assert_eq!(
            read_arguments(Agent::Udon, &Session::New, ALL)
                .await
                .join(" "),
            "run --json --mode auto --sandbox in-place --allow-internet --deny-host \
            code.example.com -"
        );
    }

    #[tokio::test]
    async fn goes_on_with_a_conversation_and_copies_an_open_one() {
        let earlier = Session::Earlier("one".to_owned());
        let copy = Session::CopyOf("one".to_owned());

        for (agent, session, words) in [
            (Agent::Udon, &earlier, &["--resume", "one"][..]),
            (Agent::ClaudeCode, &earlier, &["--resume", "one"]),
            (
                Agent::ClaudeCode,
                &copy,
                &["--resume", "one", "--fork-session"],
            ),
            (Agent::Codex, &earlier, &["exec", "resume"]),
            (Agent::Codex, &earlier, &["one", "-"]),
        ] {
            let arguments = read_arguments(agent, session, Access::default()).await;

            assert!(has_words(&arguments, words), "{words:?}");
        }
    }

    #[tokio::test]
    async fn gives_the_program_no_sign_in_for_a_push() {
        let call = Call::new(Agent::ClaudeCode, CLAUDE_LINES);

        call.run(&Session::New, ALL).await.0.expect("ends");

        let environment = call.read("environment");

        for name in ["SSH_AUTH_SOCK", "GH_TOKEN", "GITHUB_TOKEN"] {
            assert!(!environment.contains(&format!("{name}=")), "{name}");
        }

        for line in [
            "GH_CONFIG_DIR=/var/empty",
            "GIT_CONFIG_KEY_0=credential.helper",
            "GIT_CONFIG_VALUE_0=",
        ] {
            assert!(environment.lines().any(|found| found == line), "{line}");
        }
    }

    #[tokio::test]
    async fn names_the_reason_of_a_run_without_an_answer() {
        let limit = r#"{"type":"rate_limit_event","rate_limit_info":{"status":"rejected","resetsAt":1798504200}}
{"type":"result","is_error":true,"result":"Limit reached"}"#;

        let signed_out = r#"{"type":"assistant","error":"authentication_failed","message":{"content":[]}}
{"type":"result","is_error":true,"result":"Please run /login"}"#;

        for (agent, lines, fault, until) in [
            (
                Agent::ClaudeCode,
                limit,
                RunFault::Limit,
                Some(1_798_504_200),
            ),
            (Agent::ClaudeCode, signed_out, RunFault::SignedOut, None),
            (
                Agent::ClaudeCode,
                r#"{"type":"result","is_error":true}"#,
                RunFault::Error,
                None,
            ),
            (
                Agent::Codex,
                r#"{"type":"turn.failed","error":{"message":"You've hit your usage limit."}}"#,
                RunFault::Limit,
                None,
            ),
            (
                Agent::Udon,
                r#"{"type":"turn_ended","outcome":"failed","reason":"no model"}"#,
                RunFault::Error,
                None,
            ),
        ] {
            let (end, _) = Call::new(agent, lines)
                .run(&Session::New, Access::default())
                .await;

            assert_eq!(end.expect("ends"), RunEnd::Failed(fault, until), "{lines}");
        }
    }

    #[tokio::test]
    async fn asks_the_agent_for_its_sign_in_after_a_failure_without_a_reason() {
        for agent in [Agent::ClaudeCode, Agent::Codex] {
            let call = Call::new(agent, "");

            let (end, _) = call.run(&Session::New, Access::default()).await;

            end.expect_err("has no reason");

            write_program(call.home.path(), call.name, "exit 1");

            let (end, _) = call.run(&Session::New, ALL).await;

            assert_eq!(
                end.expect("ends"),
                RunEnd::Failed(RunFault::SignedOut, None)
            );
        }
    }

    #[tokio::test]
    async fn lets_the_program_save_its_session_when_the_run_stops() {
        let call = Call::new(Agent::ClaudeCode, "");

        write_program(
            call.home.path(),
            "claude",
            r#"trap 'echo saved > session.next; mv session.next session; exit 143' TERM
            echo '{"type":"system","subtype":"init","session_id":"one"}'
            /usr/bin/tail -f /dev/null &
            wait"#,
        );

        let checkout = Checkout {
            folder: call.home.path().to_owned(),
            git: PathBuf::from("/shop/.git"),
        };

        let programs = call.programs();

        let task = Task {
            programs: &programs,
            agent: Agent::ClaudeCode,
            checkout: &checkout,
            hosts: &call.hosts,
            access: ALL,
            session: &Session::New,
            prompt: PROMPT,
        };

        let (tell, told) = oneshot::channel();
        let tell = Mutex::new(Some(tell));

        let end = end_soon(run(
            &task,
            |_| {
                let tell = tell.lock().expect("reads the sender").take();

                if let Some(tell) = tell {
                    tell.send(()).expect("tells the start");
                }
            },
            async { told.await.expect("starts") },
        ))
        .await;

        assert_eq!(end.expect("stops"), None);
        assert_eq!(call.read("session"), "saved\n");
    }

    #[tokio::test]
    async fn ends_with_the_agent_also_when_a_program_of_it_goes_on() {
        let call = Call::new(Agent::ClaudeCode, "");
        let body = format!("/usr/bin/tail -f /dev/null &\ncat <<'END'\n{CLAUDE_LINES}\nEND");

        write_program(call.home.path(), "claude", &body);

        let (end, _) = end_soon(call.run(&Session::New, Access::default())).await;

        assert_eq!(
            end.expect("ends"),
            RunEnd::Answered("The button is larger.".to_owned())
        );
    }

    #[tokio::test]
    async fn lists_the_agents_and_knows_one_that_cannot_hold_its_commands() {
        let home = TempDir::new().expect("makes a home");
        let programs = Programs::new(vec![home.path().join("bin")]);

        assert_eq!(list_agents(&programs).await, []);

        for (name, lines) in [("codex", ""), ("claude", ""), ("udon", "")] {
            write_agent(home.path(), name, lines);
        }

        let list = |is_too_old| {
            [Agent::Udon, Agent::ClaudeCode, Agent::Codex]
                .map(|agent| RunAgent { agent, is_too_old })
        };

        assert_eq!(list_agents(&programs).await, list(false));

        for name in ["codex", "claude", "udon"] {
            write_program(home.path(), name, "echo 'in-place --mode'");
        }

        assert_eq!(list_agents(&programs).await, list(true));
    }
}
