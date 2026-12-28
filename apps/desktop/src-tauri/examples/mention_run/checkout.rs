//! The checkout that has the branch of a board. The app compares the name of the board with the branches of the
//! person's own folders, so a server cannot choose a folder.

use std::io;
use std::path::{Path, PathBuf};
use std::process::Stdio;

use sha2::{Digest, Sha256};
use tokio::process::Command;

const GIT: &str = "/usr/bin/git";
const BRANCH: &str = "branch";
const LIVE: &str = "live";

/// Looks through all worktrees of the repository. Gives nothing when no folder has the branch of the board.
///
/// # Errors
///
/// Fails when the project is not in Git.
pub async fn find_checkout(project: &Path, board: &str) -> io::Result<Option<PathBuf>> {
    let output = Command::new(GIT)
        .args(["worktree", "list", "--porcelain", "-z"])
        .current_dir(project)
        .stdin(Stdio::null())
        .output()
        .await?;

    if !output.status.success() {
        return Err(io::Error::other(
            String::from_utf8_lossy(&output.stderr).trim().to_owned(),
        ));
    }

    let list = String::from_utf8_lossy(&output.stdout);
    let mut folder = None;

    for line in list.split('\0') {
        if let Some(path) = line.strip_prefix("worktree ") {
            folder = Some(PathBuf::from(path));
        } else if let Some(branch) = line.strip_prefix("branch refs/heads/")
            && is_board_of(branch, board)
        {
            return Ok(folder);
        }
    }

    Ok(None)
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
mod tests {
    use std::path::Path;
    use std::process::Command;

    use tempfile::TempDir;

    use super::find_checkout;

    fn git(folder: &Path, arguments: &[&str]) {
        let status = Command::new("/usr/bin/git")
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
    fn make_project() -> TempDir {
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
            .and_then(|folder| Some(folder.file_name()?.to_string_lossy().into_owned()))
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
}
