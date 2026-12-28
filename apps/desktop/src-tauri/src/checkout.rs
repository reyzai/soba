//! The checkout that has the branch of a board. The app compares the name of the board with the branches of the
//! person's own folders, so a server cannot choose a folder.

use std::collections::BTreeSet;
use std::io;
use std::iter;
use std::path::{Path, PathBuf};
use std::process::Stdio;

use sha2::{Digest, Sha256};
use tauri::Url;
use tokio::process::Command;

const GIT: &str = "/usr/bin/git";
const SSH: &str = "/usr/bin/ssh";
const BRANCH: &str = "branch";
const LIVE: &str = "live";

/// The names under which the SSH servers of a host can stand beside it, such as `ssh.github.com`.
const SSH_LABELS: [&str; 2] = ["ssh.", "altssh."];

/// A folder with a branch, and the data of its repository, which all worktrees share.
#[derive(Clone)]
pub struct Checkout {
    pub folder: PathBuf,
    pub git: PathBuf,
}

/// Where each branch and each tag stood at one moment, and what the folder had checked out. A commit moves one, and so
/// does the person in another folder.
#[derive(PartialEq, Eq)]
pub struct Refs(Vec<String>);

impl Checkout {
    /// Finds the checkout that a folder is in.
    ///
    /// # Errors
    ///
    /// Fails when the folder is not in Git.
    pub async fn open(folder: &Path) -> io::Result<Self> {
        let places = run_git(
            folder,
            &[
                "rev-parse",
                "--path-format=absolute",
                "--show-toplevel",
                "--git-common-dir",
            ],
        )
        .await?;

        let (folder, git) = places
            .trim_end()
            .split_once('\n')
            .ok_or(io::ErrorKind::InvalidData)?;

        Ok(Self {
            folder: PathBuf::from(folder),
            git: PathBuf::from(git),
        })
    }

    /// The hosts that a push can go to. The settings of Git can write another address in the place of the one of a
    /// remote, and the ones of SSH another host.
    ///
    /// # Errors
    ///
    /// Fails when Git does not read the folder.
    pub async fn list_remote_hosts(&self) -> io::Result<BTreeSet<String>> {
        let mut hosts = BTreeSet::new();

        for remote in run_git(&self.folder, &["remote"]).await?.lines() {
            for direction in [&["--all"][..], &["--all", "--push"]] {
                let arguments = [&["remote", "get-url"], direction, &[remote]].concat();

                for address in run_git(&self.folder, &arguments).await?.lines() {
                    let Some(host) = find_host(address) else {
                        continue;
                    };

                    let real = find_ssh_host(&host).await.unwrap_or_default();

                    hosts.extend(
                        [host, real]
                            .iter()
                            .map(|host| drop_ssh_label(host))
                            .filter(|host| !host.is_empty())
                            .map(str::to_owned),
                    );
                }
            }
        }

        Ok(hosts)
    }

    /// # Errors
    ///
    /// Fails when Git does not read the folder, or when nothing is committed yet.
    pub async fn read_refs(&self) -> io::Result<Refs> {
        let head = run_git(&self.folder, &["rev-parse", "HEAD"]).await?;

        let refs = run_git(
            &self.folder,
            // An editor fetches by itself, so the branches of a remote say nothing about the run.
            &[
                "for-each-ref",
                "--format=%(objectname) %(refname)",
                "refs/heads",
                "refs/tags",
            ],
        )
        .await?;

        Ok(Refs(
            iter::once(format!("{} HEAD", head.trim_end()))
                .chain(refs.lines().map(str::to_owned))
                .collect(),
        ))
    }
}

/// Looks through all worktrees of the repository. Gives nothing when no folder has the branch of the board.
///
/// # Errors
///
/// Fails when the project is not in Git.
pub async fn find_checkout(project: &Path, board: &str) -> io::Result<Option<Checkout>> {
    let list = run_git(project, &["worktree", "list", "--porcelain", "-z"]).await?;
    let mut folder = None;

    for line in list.split('\0') {
        if let Some(path) = line.strip_prefix("worktree ") {
            folder = Some(PathBuf::from(path));
        } else if let Some(branch) = line.strip_prefix("branch refs/heads/")
            && is_board_of(branch, board)
        {
            break;
        } else if line.is_empty() {
            folder = None;
        }
    }

    match folder {
        Some(folder) => Checkout::open(&folder).await.map(Some),
        None => Ok(None),
    }
}

/// The branch in the name of a board. The board of a person holds only a hash of it.
pub fn read_branch(board: &str) -> Option<&str> {
    drop_project(board)
        .split_once(':')
        .filter(|(kind, _)| *kind == BRANCH)
        .map(|(_, branch)| branch)
}

/// Reads the host of `https://host/path` and of `user@host:path`. A path on this Mac has none.
fn find_host(address: &str) -> Option<String> {
    if address.contains("://") {
        return Url::parse(address).ok()?.host_str().map(str::to_owned);
    }

    let (place, _) = address
        .split_once(':')
        .filter(|(place, _)| !place.contains('/'))?;

    Some(
        place
            .rsplit_once('@')
            .map_or(place, |(_, host)| host)
            .to_lowercase(),
    )
}

/// The host behind a name of the SSH settings of the person.
async fn find_ssh_host(name: &str) -> Option<String> {
    let output = Command::new(SSH)
        // A name with a minus in front would be an option.
        .args(["-G", "--", name])
        .stdin(Stdio::null())
        .output()
        .await
        .ok()?;

    String::from_utf8_lossy(&output.stdout)
        .lines()
        .find_map(|line| line.strip_prefix("hostname "))
        .map(str::to_owned)
}

fn drop_ssh_label(host: &str) -> &str {
    SSH_LABELS
        .iter()
        .find_map(|label| host.strip_prefix(label))
        .unwrap_or(host)
}

async fn run_git(folder: &Path, arguments: &[&str]) -> io::Result<String> {
    let output = Command::new(GIT)
        .args(arguments)
        .current_dir(folder)
        .stdin(Stdio::null())
        .output()
        .await?;

    if !output.status.success() {
        return Err(io::Error::other(
            String::from_utf8_lossy(&output.stderr).trim().to_owned(),
        ));
    }

    Ok(String::from_utf8_lossy(&output.stdout).into_owned())
}

fn is_board_of(branch: &str, board: &str) -> bool {
    match drop_project(board).split_once(':') {
        Some((BRANCH, name)) => name == branch,

        Some((LIVE, name)) => name
            .split_once(':')
            .is_some_and(|(person, hash)| hash == hash_branch(person, branch)),

        _ => false,
    }
}

/// The name of a board can start with the ID of its project.
fn drop_project(board: &str) -> &str {
    match board.split_once(':') {
        Some((project, name)) if project != BRANCH && project != LIVE => name,
        _ => board,
    }
}

/// The same hash as in `server/live-board.ts`: the first 8 bytes, as 16 characters.
fn hash_branch(person: &str, branch: &str) -> String {
    let start = Sha256::digest(format!("{person}:{branch}"))
        .iter()
        .take(8)
        .fold(0_u64, |start, byte| (start << 8) | u64::from(*byte));

    format!("{start:016x}")
}

#[cfg(test)]
pub mod tests {
    use std::path::Path;
    use std::process::Command;

    use tempfile::TempDir;

    use super::{Checkout, find_checkout, read_branch};

    pub fn git(folder: &Path, arguments: &[&str]) {
        let status = Command::new("/usr/bin/git")
            // The settings of the person can sign each commit.
            .envs([
                ("GIT_CONFIG_GLOBAL", "/dev/null"),
                ("GIT_CONFIG_SYSTEM", "/dev/null"),
            ])
            .args([
                "-c",
                "user.name=Trial",
                "-c",
                "user.email=trial@example.invalid",
            ])
            .args(arguments)
            .current_dir(folder)
            .status()
            .expect("starts Git");

        assert!(status.success(), "{arguments:?}");
    }

    /// `main` in one folder, and `feat/word` in another.
    pub fn make_project() -> TempDir {
        let root = TempDir::new().expect("makes a folder");
        let project = root.path().join("project");

        git(root.path(), &["init", "--quiet", "-b", "main", "project"]);
        git(
            &project,
            &["commit", "--quiet", "--allow-empty", "-m", "start"],
        );
        git(
            &project,
            &["worktree", "add", "--quiet", "../a tree", "-b", "feat/word"],
        );

        root
    }

    async fn find(board: &str) -> Option<String> {
        let root = make_project();

        find_checkout(&root.path().join("project"), board)
            .await
            .expect("asks Git")
            .and_then(|checkout| Some(checkout.folder.file_name()?.to_string_lossy().into_owned()))
    }

    #[tokio::test]
    async fn finds_the_worktree_of_a_branch() {
        assert_eq!(find("branch:feat/word").await.as_deref(), Some("a tree"));
        assert_eq!(find("shop:branch:main").await.as_deref(), Some("project"));
    }

    #[tokio::test]
    async fn finds_the_worktree_of_a_live_board() {
        // The server writes these names, in `server/live-board.ts`, for the branch `feat/word` of `person-1`.
        for board in [
            "live:person-1:bd54b305c862b04d",
            "shop:live:person-1:bd54b305c862b04d",
        ] {
            assert_eq!(find(board).await.as_deref(), Some("a tree"), "{board}");
        }
    }

    #[tokio::test]
    async fn finds_nothing_for_a_branch_without_a_folder() {
        for board in [
            "branch:other",
            "live:person-2:bd54b305c862b04d",
            "live:",
            "../a tree",
            "",
        ] {
            assert_eq!(find(board).await, None, "{board}");
        }
    }

    #[tokio::test]
    async fn knows_the_data_that_all_worktrees_share() {
        let root = make_project();
        let project = root.path().join("project");

        for board in ["branch:main", "branch:feat/word"] {
            let checkout = find_checkout(&project, board)
                .await
                .expect("asks Git")
                .expect("has the folder");

            assert_eq!(
                checkout.git,
                project.join(".git").canonicalize().expect("finds the data"),
                "{board}"
            );
        }
    }

    #[tokio::test]
    async fn sees_a_commit_and_nothing_else() {
        let root = make_project();

        let checkout = find_checkout(&root.path().join("project"), "branch:feat/word")
            .await
            .expect("asks Git")
            .expect("has the folder");

        let before = checkout.read_refs().await.expect("reads the start");

        std::fs::write(checkout.folder.join("new.txt"), "text").expect("writes a file");

        assert!(checkout.read_refs().await.expect("reads again") == before);

        git(
            &checkout.folder,
            &["commit", "--quiet", "--allow-empty", "-m", "next"],
        );

        assert!(checkout.read_refs().await.expect("reads the end") != before);
    }

    #[tokio::test]
    async fn opens_the_whole_checkout_for_a_folder_inside_of_it() {
        let root = make_project();
        let project = root
            .path()
            .canonicalize()
            .expect("finds the folder")
            .join("project");
        let app = project.join("apps/shop");

        std::fs::create_dir_all(&app).expect("makes the folder");

        let checkout = Checkout::open(&app).await.expect("asks Git");

        assert_eq!(checkout.folder, project);
        assert_eq!(checkout.git, project.join(".git"));
        assert!(Checkout::open(root.path()).await.is_err());
    }

    #[tokio::test]
    async fn knows_each_host_that_a_push_can_go_to() {
        let root = make_project();
        let project = root.path().join("project");

        for (name, address) in [
            ("origin", "https://code.example.com/shop.git"),
            ("mirror", "git@mirror.example.com:shop.git"),
            ("port", "ssh://git@ssh.port.example.com:443/shop.git"),
            ("short", "work:shop.git"),
            ("here", "/srv/shop.git"),
            ("bundle", "./a:b.bundle"),
        ] {
            git(&project, &["remote", "add", name, address]);
        }

        for (name, value) in [
            ("url.https://long.example.com/.insteadOf", "work:"),
            ("remote.origin.pushurl", "https://push.example.com/shop.git"),
        ] {
            git(&project, &["config", name, value]);
        }

        let hosts = Checkout::open(&project)
            .await
            .expect("asks Git")
            .list_remote_hosts()
            .await
            .expect("reads the remotes");

        assert_eq!(
            hosts.iter().map(String::as_str).collect::<Vec<_>>(),
            [
                "code.example.com",
                "long.example.com",
                "mirror.example.com",
                "port.example.com",
                "push.example.com",
            ]
        );
    }

    #[test]
    fn names_the_branch_only_when_the_board_does() {
        assert_eq!(read_branch("shop:branch:feat/word"), Some("feat/word"));
        assert_eq!(read_branch("live:person-1:bd54b305c862b04d"), None);
        assert_eq!(read_branch("this-mac"), None);
    }
}
