//! Soba in Udon. Udon has no plugins: it takes the MCP server and the skill each with a command of its own, and this app
//! writes no file of it. An Udon without these commands takes `mcp list` for a message and starts to work on it. So the
//! app first asks for the help of the command, which such an Udon refuses.

use std::cmp::Ordering;
use std::io;

use semver::Version;
use serde::Deserialize;
use tempfile::TempDir;

use crate::agent_plugin::{self, PLUGIN, ServerCommand};
use crate::agent_program::Programs;
use crate::agents::AgentState;

const PROGRAM: &str = "udon";

/// A service in the file of the person. One with an address has no command.
#[derive(Deserialize)]
struct Service {
    name: String,
    #[serde(flatten)]
    server: Option<ServerCommand>,
}

#[derive(Deserialize)]
struct Skill {
    name: String,
}

pub async fn read_state(programs: &Programs, version: &Version) -> AgentState {
    if programs.find(PROGRAM).is_none() {
        return AgentState::NotFound;
    }

    find_state(programs, version).await.unwrap_or_else(|error| {
        log::warn!("Udon did not list its services and skills: {error}");

        AgentState::Failing
    })
}

/// Adds the server and the skill of this app, or updates them.
pub async fn install(programs: &Programs, version: &Version) -> io::Result<()> {
    let state = find_state(programs, version).await?;

    if !matches!(state, AgentState::NotInstalled | AgentState::Outdated) {
        return Err(refuse(state));
    }

    let server = ServerCommand::for_udon(version);
    let mut arguments = vec!["mcp", "add", PLUGIN, "--"];

    arguments.extend(server.words());
    programs.change(PROGRAM, &arguments).await?;

    let added = add_skill(programs).await;

    if added.is_err()
        && state == AgentState::NotInstalled
        && let Err(error) = remove_service(programs).await
    {
        log::warn!("Udon kept a part of Soba: {error}");
    }

    added
}

/// Removes the skill and then the server. The command of the server shows that this app installed both, so it goes last.
pub async fn remove(programs: &Programs) -> io::Result<()> {
    if !has_commands(programs).await? {
        return Err(refuse(AgentState::TooOld));
    }

    if has_skill(programs).await? {
        programs
            .change(PROGRAM, &["skill", "remove", PLUGIN])
            .await?;
    }

    remove_service(programs).await
}

fn refuse(state: AgentState) -> io::Error {
    io::Error::other(format!("Udon is not ready for it: {state:?}"))
}

async fn find_state(programs: &Programs, version: &Version) -> io::Result<AgentState> {
    if !has_commands(programs).await? {
        return Ok(AgentState::TooOld);
    }

    let has_skill = has_skill(programs).await?;

    let Some(service) = find_service(programs).await? else {
        return Ok(if has_skill {
            AgentState::InstalledByOther
        } else {
            AgentState::NotInstalled
        });
    };

    let own = service
        .server
        .and_then(|server| Some((server.package_version()?, server)));

    Ok(match own {
        None => AgentState::InstalledByOther,
        Some((own, server)) => match own.cmp(version) {
            Ordering::Less => AgentState::Outdated,
            Ordering::Equal if server != ServerCommand::for_udon(version) => AgentState::Outdated,
            _ if !has_skill => AgentState::PartlyRemoved,
            Ordering::Equal | Ordering::Greater => AgentState::Installed,
        },
    })
}

/// Whether this Udon has the commands that install Soba.
async fn has_commands(programs: &Programs) -> io::Result<bool> {
    if programs.ask(PROGRAM, &["help", "mcp"]).await.is_ok() {
        return Ok(true);
    }

    // A broken Udon does not tell its version either.
    programs.ask(PROGRAM, &["--version"]).await?;

    Ok(false)
}

async fn find_service(programs: &Programs) -> io::Result<Option<Service>> {
    let list = programs.ask(PROGRAM, &["mcp", "list", "--json"]).await?;
    let services: Vec<Service> = serde_json::from_slice(&list)?;

    Ok(services.into_iter().find(|service| service.name == PLUGIN))
}

async fn has_skill(programs: &Programs) -> io::Result<bool> {
    let list = programs.ask(PROGRAM, &["skill", "list", "--json"]).await?;
    let skills: Vec<Skill> = serde_json::from_slice(&list)?;

    Ok(skills.iter().any(|skill| skill.name == PLUGIN))
}

/// Udon copies the skill, so the folder is there for the command alone.
async fn add_skill(programs: &Programs) -> io::Result<()> {
    let folder = TempDir::new()?;
    let skill = folder.path().join(PLUGIN);

    agent_plugin::write_skill(&skill)?;

    let skill = skill.to_str().ok_or(io::ErrorKind::InvalidFilename)?;

    programs.change(PROGRAM, &["skill", "add", skill]).await
}

async fn remove_service(programs: &Programs) -> io::Result<()> {
    programs.change(PROGRAM, &["mcp", "remove", PLUGIN]).await
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::path::Path;

    use serde_json::json;
    use tempfile::TempDir;

    use crate::agents::tests::{read_state, start, write_file, write_program};
    use crate::agents::{Agent, AgentState, Agents};

    /// A stand-in for Udon, with the answers of the real one. It writes each call to `calls`. An older Udon takes
    /// words that it does not know for a message, and starts to work on it.
    const PROGRAM: &str = r#"
        cd "$(dirname "$0")/../udon" || exit 1
        echo "$*" >> calls

        quote() { printf '"%s"' "$(printf %s "$1" | sed 's/"/\\"/g')"; }

        case "$*" in
            "--version") echo 1.0.0; exit ;;
            "help mcp") [ ! -f old ] || { echo "error: unknown command 'mcp'" >&2; exit 1; }; exit ;;
        esac

        [ ! -f old ] || { : > message; exit; }

        case "$*" in
            "mcp list --json") cat services 2>/dev/null || echo "[]" ;;
            "mcp add soba -- "*)
                printf '[{"args":[%s,%s],"command":%s,"name":"soba"}]' \
                    "$(quote "$6")" "$(quote "$7")" "$(quote "$5")" > services ;;
            "mcp remove soba")
                [ ! -f keeps ] || { echo "busy" >&2; exit 1; }
                rm services ;;
            "skill list --json") [ ! -f skill ] && echo "[]" || echo '[{"description":"","name":"soba"}]' ;;
            "skill add "*/soba)
                [ ! -f refuses ] || { echo "no room" >&2; exit 1; }
                cp "$3/SKILL.md" skill ;;
            "skill remove soba") rm skill ;;
            *) exit 2 ;;
        esac"#;

    fn start_with_udon() -> (TempDir, Agents) {
        let home = TempDir::new().expect("makes a home");

        write_program(home.path(), "udon", PROGRAM);

        let agents = start(&home, "1.0.0");

        (home, agents)
    }

    fn read_calls(home: &Path) -> String {
        fs::read_to_string(home.join("udon/calls")).expect("reads the calls")
    }

    #[tokio::test]
    async fn installs_the_server_and_the_skill_and_removes_them() {
        let (home, agents) = start_with_udon();

        assert_eq!(
            read_state(&home, Agent::Udon).await,
            AgentState::NotInstalled
        );

        agents.install(Agent::Udon).await.expect("installs");

        let services = fs::read(home.path().join("udon/services")).expect("has a service");

        // Udon starts it outside of the project, and names the project in a variable.
        assert_eq!(
            serde_json::from_slice::<serde_json::Value>(&services).expect("parses the services"),
            json!([{
                "name": "soba",
                "command": "/bin/sh",
                "args": ["-c", r#"cd / && exec npx -y @reyzai/soba@1.0.0 mcp --cwd "$UDON_PROJECT_DIR""#],
            }])
        );
        assert_eq!(
            fs::read(home.path().join("udon/skill")).expect("has a skill"),
            include_bytes!("../../../../skills/soba/SKILL.md")
        );
        assert_eq!(read_state(&home, Agent::Udon).await, AgentState::Installed);
        assert!(!home.path().join(".soba").exists());

        agents.remove(Agent::Udon).await.expect("removes");

        assert_eq!(
            read_state(&home, Agent::Udon).await,
            AgentState::NotInstalled
        );
    }

    #[tokio::test]
    async fn sends_no_message_to_an_udon_without_the_commands() {
        let (home, agents) = start_with_udon();

        write_file(&home, "udon/old", "");

        assert_eq!(read_state(&home, Agent::Udon).await, AgentState::TooOld);

        agents
            .install(Agent::Udon)
            .await
            .expect_err("installs nothing");
        agents
            .remove(Agent::Udon)
            .await
            .expect_err("removes nothing");

        assert!(
            !home.path().join("udon/message").exists(),
            "{}",
            read_calls(home.path())
        );
    }

    #[tokio::test]
    async fn tells_that_a_broken_udon_does_not_answer() {
        let (home, _agents) = start_with_udon();

        write_program(home.path(), "udon", "echo broken >&2; exit 1");

        assert_eq!(read_state(&home, Agent::Udon).await, AgentState::Failing);
    }

    #[tokio::test]
    async fn updates_the_server_of_an_older_app_and_one_with_another_command() {
        let copied = r#"[{"args":["-c","cd / && exec npx -y @reyzai/soba@1.0.0 mcp --cwd \"$OLDPWD\""],"command":"/bin/sh","name":"soba"}]"#;

        for has_older in [true, false] {
            let (home, agents) = start_with_udon();

            if has_older {
                start(&home, "0.9.0")
                    .install(Agent::Udon)
                    .await
                    .expect("installs");
            } else {
                write_file(&home, "udon/services", copied);
            }

            assert_eq!(read_state(&home, Agent::Udon).await, AgentState::Outdated);

            agents.install(Agent::Udon).await.expect("updates");

            assert_eq!(read_state(&home, Agent::Udon).await, AgentState::Installed);
        }
    }

    #[tokio::test]
    async fn leaves_what_somebody_else_added() {
        for (file, text) in [
            (
                "udon/services",
                r#"[{"name":"soba","command":"node","args":["mcp.js"]}]"#,
            ),
            (
                "udon/services",
                r#"[{"name":"soba","url":"https://example.com/mcp"}]"#,
            ),
            ("udon/skill", "of the person"),
        ] {
            let (home, agents) = start_with_udon();

            write_file(&home, file, text);

            assert_eq!(
                read_state(&home, Agent::Udon).await,
                AgentState::InstalledByOther
            );

            agents
                .install(Agent::Udon)
                .await
                .expect_err("installs nothing");

            assert_eq!(
                fs::read_to_string(home.path().join(file)).expect("reads the file"),
                text
            );
        }
    }

    #[tokio::test]
    async fn takes_the_server_back_when_udon_refuses_the_skill() {
        let (home, agents) = start_with_udon();

        write_file(&home, "udon/refuses", "");
        agents
            .install(Agent::Udon)
            .await
            .expect_err("installs nothing");

        assert_eq!(
            read_state(&home, Agent::Udon).await,
            AgentState::NotInstalled
        );
    }

    #[tokio::test]
    async fn ends_a_removal_that_stopped_half_way() {
        let (home, agents) = start_with_udon();

        agents.install(Agent::Udon).await.expect("installs");
        write_file(&home, "udon/keeps", "");
        agents
            .remove(Agent::Udon)
            .await
            .expect_err("keeps the server");

        assert_eq!(
            read_state(&home, Agent::Udon).await,
            AgentState::PartlyRemoved
        );

        fs::remove_file(home.path().join("udon/keeps")).expect("lets it go");
        agents.remove(Agent::Udon).await.expect("removes the rest");

        assert_eq!(
            read_state(&home, Agent::Udon).await,
            AgentState::NotInstalled
        );
    }
}
