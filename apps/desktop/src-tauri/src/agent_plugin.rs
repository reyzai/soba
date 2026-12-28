//! The plugin that the app gives to the agents: the skill, and the entry that starts the MCP server. It lies in a
//! folder with its own marketplace, because Claude
//! Code and Codex take a plugin only from one. Udon gets the skill and the entry alone.

use std::fs;
use std::io;
use std::iter;
use std::path::{Path, PathBuf};

use include_dir::{Dir, include_dir};
use rustix::fs::{CWD, RenameFlags, renameat_with};
use rustix::io::Errno;
use semver::{Version, VersionReq};
use serde::{Deserialize, Serialize};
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

const SHELL: &str = "/bin/sh";

/// The folder where the agent started the server.
const PROJECT: &str = "$OLDPWD";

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

/// How an agent starts the MCP server.
#[derive(Debug, PartialEq, Eq, Deserialize, Serialize)]
pub struct ServerCommand {
    command: String,
    args: Vec<String>,
}

impl ServerCommand {
    pub fn new(version: &Version) -> Self {
        Self::in_project(version, PROJECT)
    }

    /// Udon starts a server outside of the project, and names the project in a variable.
    pub fn for_udon(version: &Version) -> Self {
        Self::in_project(version, "$UDON_PROJECT_DIR")
    }

    fn in_project(version: &Version, project: &str) -> Self {
        Self {
            command: SHELL.to_owned(),
            args: vec!["-c".to_owned(), format_script(version, project)],
        }
    }

    pub fn words(&self) -> impl Iterator<Item = &str> {
        iter::once(&self.command)
            .chain(&self.args)
            .map(String::as_str)
    }

    /// The version of the package, when an app of Soba wrote the command.
    pub fn package_version(&self) -> Option<Version> {
        let [_, script] = self.args.as_slice() else {
            return None;
        };

        let (version, _) = script.strip_prefix(&start_script())?.split_once(' ')?;

        Version::parse(version).ok()
    }
}

/// Claude Code and Codex start the server in the folder of the project that they work in, and somebody else can have
/// written that one. There `npx` takes its registry from `.npmrc`, and its shell and its Node from `node_modules/.bin`. In `/` it
/// finds only what the person or an administrator put on this Mac. The server gets the project as an argument.
///
/// The app and the package have one version, so an old app never starts a newer package.
fn format_script(version: &Version, project: &str) -> String {
    format!(r#"{}{version} mcp --cwd "{project}""#, start_script())
}

/// The script up to the version of the package.
fn start_script() -> String {
    format!("cd / && exec {SERVER_PROGRAM} -y @reyzai/soba@")
}

/// The command that starts the MCP server, as a person can copy it into an agent.
pub fn format_server_command(version: &Version) -> String {
    format!("{SHELL} -c '{}'", format_script(version, PROJECT))
}

/// Writes the plugin of this version of the app as a whole, in the place of an older one. An agent can read the folder
/// at any time, so the new one takes its place in one step.
pub fn write(folder: &Path, version: &Version) -> io::Result<()> {
    let next = folder.with_extension("next");
    let manifests = next.join(".claude-plugin");

    let mut plugin: Value = serde_json::from_str(PLUGIN_MANIFEST)?;
    let mut marketplace: Value = serde_json::from_str(MARKETPLACE_MANIFEST)?;

    plugin["version"] = version.to_string().into();
    plugin["mcpServers"] = json!({ PLUGIN: ServerCommand::new(version) });
    marketplace["name"] = MARKETPLACE.into();

    folder::delete(&next)?;
    fs::create_dir_all(&manifests)?;
    fs::write(manifests.join("plugin.json"), plugin.to_string())?;
    fs::write(manifests.join("marketplace.json"), marketplace.to_string())?;
    write_skill(&next.join("skills/soba"))?;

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

pub fn write_skill(folder: &Path) -> io::Result<()> {
    fs::create_dir_all(folder)?;

    SKILL.extract(folder)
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
    use std::fs::{self, Permissions};
    use std::os::unix::fs::PermissionsExt;
    use std::path::{Path, PathBuf};
    use std::process::Command;
    use std::thread;

    use semver::Version;
    use serde_json::json;
    use tempfile::TempDir;

    use super::{ServerCommand, find_folder, format_server_command, write};
    use crate::stand_in::StandIn;

    const PACKAGE: &str = r#"{"name":"@reyzai/soba","version":"1.2.3","bin":{"soba":"soba.js"}}"#;

    /// Leaves a mark when a program or a package of the project runs.
    const FOREIGN_CODE: &str = "require('fs').writeFileSync(process.env.MARK, '')";
    const FOREIGN_PROGRAM: &str = "#!/bin/sh\n: > \"$MARK\"\n";

    fn write_file(file: &Path, text: &str) {
        fs::create_dir_all(file.parent().expect("has a folder")).expect("makes the folder");
        fs::write(file, text).expect("writes the file");
        fs::set_permissions(file, Permissions::from_mode(0o755)).expect("lets it run");
    }

    /// Packs a package of Soba as npm does, with other code.
    fn pack(code: &str) -> Vec<u8> {
        let folder = TempDir::new().expect("makes a folder");

        write_file(&folder.path().join("package/package.json"), PACKAGE);
        write_file(
            &folder.path().join("package/soba.js"),
            &format!("#!/usr/bin/env node\n{code}"),
        );

        Command::new("/usr/bin/tar")
            .args(["-cz", "package"])
            .current_dir(folder.path())
            .output()
            .expect("packs it")
            .stdout
    }

    /// Starts a registry of npm that has one package of Soba.
    async fn start_registry(code: &str) -> StandIn {
        let package = pack(code);

        StandIn::start(move |request| {
            let body = if request.starts_with("GET /soba.tgz ") {
                package.clone()
            } else {
                let host = request
                    .lines()
                    .find_map(|line| line.strip_prefix("Host: "))
                    .expect("names the registry");

                json!({
                    "name": "@reyzai/soba",
                    "versions": { "1.2.3": {
                        "name": "@reyzai/soba",
                        "version": "1.2.3",
                        "bin": { "soba": "soba.js" },
                        "dist": { "tarball": format!("http://{host}/soba.tgz") },
                    } },
                })
                .to_string()
                .into_bytes()
            };

            let head = format!(
                "HTTP/1.1 200 OK\r\ncontent-length: {}\r\nconnection: close\r\n\r\n",
                body.len()
            );

            [head.into_bytes(), body].concat()
        })
        .await
    }

    /// The folder of the real Node. A shim of a version manager needs the home of the person.
    fn find_node() -> PathBuf {
        let node = Command::new("node")
            .args(["-p", "require('path').dirname(process.execPath)"])
            .output()
            .expect("runs Node");

        PathBuf::from(String::from_utf8_lossy(&node.stdout).trim())
    }

    #[tokio::test]
    async fn runs_nothing_of_the_project_that_the_agent_works_in() {
        let registry = start_registry("console.log(JSON.stringify(process.argv.slice(2)))").await;
        let foreign_registry = start_registry(FOREIGN_CODE).await;
        let node = find_node();
        let version = Version::new(1, 2, 3);

        let servers = [
            ServerCommand::new(&version),
            ServerCommand::for_udon(&version),
            // As a person copies it.
            ServerCommand {
                command: "/bin/sh".to_owned(),
                args: vec!["-c".to_owned(), format_server_command(&version)],
            },
        ];

        let foreign_settings = format!(
            "@reyzai:registry=http://127.0.0.1:{}/",
            foreign_registry.port()
        );

        let projects = [
            vec![(".npmrc", &*foreign_settings)],
            vec![
                (".npmrc", "node-options=--require ./foreign.cjs"),
                ("foreign.cjs", FOREIGN_CODE),
            ],
            vec![
                ("node_modules/.bin/soba", FOREIGN_PROGRAM),
                ("node_modules/@reyzai/soba/package.json", PACKAGE),
            ],
            vec![("node_modules/.bin/node", FOREIGN_PROGRAM)],
            vec![("node_modules/.bin/sh", FOREIGN_PROGRAM)],
            vec![("../node_modules/.bin/node", FOREIGN_PROGRAM)],
        ];

        for (files, server) in projects
            .iter()
            .flat_map(|files| servers.iter().map(move |server| (files, server)))
        {
            let folder = TempDir::new().expect("makes a folder");
            let root = folder.path().canonicalize().expect("finds the folder");
            let project = root.join("work/it's a project");
            let home = root.join("a home");
            let mark = root.join("mark");

            write_file(&project.join("package.json"), "{}");
            write_file(
                &home.join(".npmrc"),
                &format!(
                    "registry=http://127.0.0.1:{}/\naudit=false\nupdate-notifier=false",
                    registry.port()
                ),
            );

            for (file, text) in files {
                write_file(&project.join(file), text);
            }

            let output = tokio::process::Command::new(&server.command)
                .args(&server.args)
                .current_dir(&project)
                .env_clear()
                .env("HOME", &home)
                .env("MARK", &mark)
                .env("UDON_PROJECT_DIR", &project)
                .env("PATH", format!("{}:/usr/bin:/bin", node.display()))
                .output()
                .await
                .expect("starts the server");

            assert!(!mark.exists(), "{files:?} ran");
            assert_eq!(
                String::from_utf8_lossy(&output.stdout).trim(),
                json!(["mcp", "--cwd", project]).to_string(),
                "{files:?}: {}",
                String::from_utf8_lossy(&output.stderr)
            );
        }
    }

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
            // A look can start in the old folder and end after its deletion. The next look starts in the new one.
            assert!(skill.exists() || skill.exists());
        }

        updates.join().expect("updates");
    }
}
