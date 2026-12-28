//! A proof of a run for a mention: it gives one comment to the person's own `claude`, in the checkout that has the
//! branch of the board, and prints each step and the answer. The app does not use it yet.
//!
//! `echo "<comment>" | cargo run --example mention_run -- <claude> <project> <board> <thread file> [<session>]`

mod agent_run;
mod checkout;

use std::env;
use std::io::{self, Read, Write};
use std::path::{Path, PathBuf};

use agent_run::{AgentRun, Mention, Session};
use checkout::find_checkout;
use uuid::Uuid;

#[tokio::main(flavor = "current_thread")]
async fn main() -> io::Result<()> {
    let mut arguments = env::args().skip(1);
    let mut read = |name: &'static str| arguments.next().ok_or_else(|| io::Error::other(name));
    let program = PathBuf::from(read("Name the program of Claude Code.")?);
    let project = PathBuf::from(read("Name the folder of the project.")?);
    let board = read("Name the board.")?;
    let thread = read("Name the file with the thread.")?;
    let earlier = arguments.next();
    let new = Uuid::new_v4().to_string();
    let mut comment = String::new();

    io::stdin().read_to_string(&mut comment)?;

    let checkout = find_checkout(&project, &board)
        .await?
        .ok_or_else(|| io::Error::other("No folder has the branch of this board."))?;

    let mention = Mention {
        comment: comment.trim(),
        thread: Path::new(&thread),
    };

    let session = earlier
        .as_deref()
        .map_or(Session::New(&new), Session::Earlier);

    let before = checkout.read_refs().await?;

    let answer = AgentRun::new(program, &checkout, session)
        .run(&mention, |step| {
            drop(writeln!(io::stdout(), "{step:?}"));
        })
        .await?;

    let after = checkout.read_refs().await?;

    writeln!(
        io::stdout(),
        "{}\n{answer:?}\nMoved: {:?}",
        checkout.folder.display(),
        after.list_moved_since(&before)
    )
}
