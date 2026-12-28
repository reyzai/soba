//! The way of one run: the folder, the turn in it, the agent, and the answer in the thread.

use std::fs::{self, Permissions};
use std::io;
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use serde_json::json;
use tauri::{AppHandle, Manager, Runtime};
use tempfile::TempDir;
use time::OffsetDateTime;
use time::format_description::well_known::Rfc3339;
use tokio::process::{Child, Command};
use tokio::sync::{OwnedMutexGuard, oneshot};
use tokio::time::sleep;
use uuid::Uuid;

use super::{
    AgentRuns, BoardHost, Conversation, Mention, RunFault, RunProject, RunStatus, RunThread,
    SavedRun, Start, Traces, WaitingAnswer, finish, save, tell_traces, update,
};
use crate::agent_access::{self, ProjectKey};
use crate::agent_run::claude_code::{self, OpenSession};
use crate::agent_run::{self, News, RunEnd, Session, THREAD_FILE, Task};
use crate::agents::{Agent, Agents};
use crate::checkout::{self, Checkout};
use crate::server::Server;
use crate::thread_answer::{self, SendError, ThreadAnswer};
use crate::{mention, project_folder};

/// How often a run that waits looks at the open sessions of the person.
const BUSY_PAUSE: Duration = Duration::from_secs(5);

const CAFFEINATE: &str = "/usr/bin/caffeinate";

/// Why a run ends without an answer in the thread.
struct Failure {
    fault: RunFault,
    branch: Option<String>,
    until: Option<i64>,
}

impl From<RunFault> for Failure {
    fn from(fault: RunFault) -> Self {
        Self {
            fault,
            branch: None,
            until: None,
        }
    }
}

impl From<io::Error> for Failure {
    fn from(error: io::Error) -> Self {
        log::error!("The run of an agent failed: {error}");

        RunFault::Error.into()
    }
}

/// Runs of one project that start together. The person answers one question for all of them.
pub struct Batch {
    pub server: Server,
    pub project: RunProject,
    pub starts: Vec<Start>,
}

impl Batch {
    pub fn spawn<R: Runtime>(self, app: &AppHandle<R>) {
        let app = app.clone();

        tauri::async_runtime::spawn(async move {
            let folder = project_folder::find(&app, &self.server, &self.project).await;

            for start in self.starts {
                let run = Run {
                    app: app.clone(),
                    server: self.server.clone(),
                    start,
                };

                let folder = folder.clone();

                tauri::async_runtime::spawn(async move { run.follow(folder).await });
            }
        });
    }
}

struct Run<R: Runtime> {
    app: AppHandle<R>,
    server: Server,
    start: Start,
}

impl<R: Runtime> Run<R> {
    /// Works until the end or until the person stops it.
    async fn follow(self, folder: Result<PathBuf, RunFault>) {
        let run = Arc::new(self);

        let end = tokio::select! {
            biased;
            () = run.start.attempt.stop.notified() => return,
            end = Self::work(&run, folder) => end,
        };

        if let Err(Failure {
            fault,
            branch,
            until,
        }) = end
        {
            run.update(|saved| {
                saved.set_status(RunStatus::Failed);

                if fault == RunFault::AnswerRefused {
                    saved.run.answer = saved.answer.as_ref().map(|answer| answer.text.clone());
                }

                saved.run.fault = Some(fault);
                saved.run.branch = branch;
                saved.run.until = until.and_then(write_time);
            });
        }
    }

    async fn work(run: &Arc<Self>, folder: Result<PathBuf, RunFault>) -> Result<(), Failure> {
        let Some(saved) = run.read() else {
            return Ok(());
        };

        // The agent did its work, and only the thread does not know it.
        if let Some(answer) = &saved.answer {
            return run.send(&saved, answer).await;
        }

        let desk = Desk {
            checkout: run.find_checkout(&saved, &folder?).await?,
            run: Arc::clone(run),
            saved: saved.clone(),
        };

        let answer = Arc::new(desk).work().await?;

        run.update(|saved| saved.answer = Some(answer.clone()));
        run.send(&saved, &answer).await
    }

    fn read(&self) -> Option<SavedRun> {
        self.app
            .state::<AgentRuns>()
            .lock()
            .find(&self.start)
            .map(|saved| saved.clone())
    }

    fn update(&self, change: impl FnOnce(&mut SavedRun)) {
        update(&self.app, &self.start, change);
    }

    async fn find_checkout(&self, saved: &SavedRun, folder: &Path) -> Result<Checkout, Failure> {
        // The board of this Mac shows the files of the folder itself, on any branch.
        if self.server.is_this_mac() {
            return Ok(Checkout::open(folder).await?);
        }

        let board = &saved.run.board;

        checkout::find_checkout(folder, board)
            .await?
            .ok_or_else(|| write_no_branch(board))
    }

    /// Puts the answer in the thread. A run that ended well then leaves the list.
    async fn send(&self, saved: &SavedRun, answer: &WaitingAnswer) -> Result<(), Failure> {
        let comment = ThreadAnswer {
            board: &saved.run.board,
            thread_id: saved.run.thread_id,
            agent: saved.run.agent,
            request_id: answer.request_id,
            text: &answer.text,
        };

        // Another folder of this Mac can have a thread of the same number.
        if BoardHost::read(&self.app, &self.server).await.as_ref() != Some(&saved.host) {
            log::warn!("The board of an answer is not open on this Mac");

            return Err(RunFault::Error.into());
        }

        thread_answer::send(&self.app, &self.server, &comment)
            .await
            .map_err(|error| match error {
                SendError::Failed(reason) => {
                    log::error!("The answer of an agent did not reach its thread: {reason}");

                    RunFault::Error
                }
                SendError::Refused(status) => {
                    log::error!("The server refused the answer of an agent with {status}");

                    RunFault::AnswerRefused
                }
            })?;

        if !answer.has_moved_branch && answer.missing.is_none() {
            finish(&self.app, &self.start);

            return Ok(());
        }

        self.update(|saved| {
            saved.answer = None;

            if answer.has_moved_branch {
                saved.set_status(RunStatus::BranchMoved);
            } else {
                saved.set_status(RunStatus::Limited);
                saved.run.missing = answer.missing;
            }
        });

        Ok(())
    }
}

/// A run in the folder where its agent works.
struct Desk<R: Runtime> {
    run: Arc<Run<R>>,
    saved: SavedRun,
    checkout: Checkout,
}

impl<R: Runtime> Desk<R> {
    /// Waits for its turn, lets the agent work, and answers with its words.
    async fn work(self: Arc<Self>) -> Result<WaitingAnswer, Failure> {
        let turn = self.take_turn().await;

        if self.saved.run.agent == Agent::ClaudeCode {
            self.wait_for_sessions().await;
        }

        let refs = self.checkout.read_refs().await?;
        let changed_files = self.checkout.read_changed_files().await?;
        let repositories = self.checkout.read_nested_repositories().await?;

        self.check_branch().await?;

        self.run
            .update(|saved| saved.set_status(RunStatus::Working));

        // The program is a task of its own. It stops when nobody waits for it, and saves its conversation then. It keeps
        // its turn in the folder until that is done.
        let (waiting, stopped) = oneshot::channel::<()>();
        let desk = Arc::clone(&self);

        let program = tauri::async_runtime::spawn(async move {
            let end = desk
                .run_program(async {
                    let _ = stopped.await;
                })
                .await;

            // The agent is gone, so it changes nothing after this. The person can have stopped it.
            let traces = Traces {
                has_changes: desk
                    .checkout
                    .read_changed_files()
                    .await
                    .inspect_err(|error| log::error!("The app did not look for changes: {error}"))
                    .is_ok_and(|now| now != changed_files),
                repository: desk
                    .checkout
                    .read_nested_repositories()
                    .await
                    .inspect_err(|error| {
                        log::error!("The app did not look for repositories: {error}");
                    })
                    .ok()
                    .and_then(|now| now.find_change(&repositories)),
            };

            tell_traces(&desk.run.app, &desk.run.start, &traces);

            drop(turn);

            end
        });

        let end = program
            .await
            .map_err(|error| io::Error::other(error.to_string()))??;

        drop(waiting);

        match end {
            Some(RunEnd::Answered(text)) => {
                let home = self.run.app.path().home_dir().unwrap_or_default();
                let answer = mention::read_answer(&text, &self.checkout.folder, &home);

                Ok(WaitingAnswer {
                    text: answer.text,
                    request_id: Uuid::new_v4(),
                    missing: answer.missing,
                    has_moved_branch: self.checkout.read_refs().await? != refs,
                })
            }
            Some(RunEnd::Failed(fault, until)) => Err(Failure {
                until,
                ..fault.into()
            }),
            None => Err(RunFault::Error.into()),
        }
    }

    /// The person can switch the branch of the folder while a run waits.
    async fn check_branch(&self) -> Result<(), Failure> {
        let folder = &self.checkout.folder;
        let now = self.run.find_checkout(&self.saved, folder).await?;

        if now.folder == *folder {
            Ok(())
        } else {
            Err(write_no_branch(&self.saved.run.board))
        }
    }

    /// Waits until no other run works in the folder.
    async fn take_turn(&self) -> OwnedMutexGuard<()> {
        let folder = self
            .run
            .app
            .state::<AgentRuns>()
            .find_folder_lock(&self.checkout.folder);

        if let Ok(turn) = Arc::clone(&folder).try_lock_owned() {
            return turn;
        }

        self.run.update(|saved| saved.set_status(RunStatus::Queued));

        folder.lock_owned().await
    }

    /// Waits until no session of the person works in the folder, or until the person says to start.
    async fn wait_for_sessions(&self) {
        while self.list_sessions().await.iter().any(OpenSession::is_busy) {
            self.run.update(|saved| {
                if saved.run.status != RunStatus::Busy {
                    saved.set_status(RunStatus::Busy);
                }
            });

            tokio::select! {
                () = self.run.start.attempt.start_now.notified() => return,
                () = sleep(BUSY_PAUSE) => {}
            }
        }
    }

    /// The sessions of Claude Code that are open in the folder. Without a list, the run starts all the same.
    async fn list_sessions(&self) -> Vec<OpenSession> {
        let agents = self.run.app.state::<Agents>();

        claude_code::list_sessions(agents.programs(), &self.checkout)
            .await
            .inspect_err(|error| log::warn!("Claude Code gave no list of its sessions: {error}"))
            .unwrap_or_default()
    }

    /// The conversation about the thread, else a copy of the one that the person has open, else a new one.
    async fn choose_session(&self) -> Session {
        let place = self.saved.place();

        let earlier = self
            .run
            .app
            .state::<AgentRuns>()
            .lock()
            .conversations
            .iter()
            .find(|kept| kept.place == place && kept.folder == self.checkout.folder)
            .map(|kept| kept.id.clone());

        if let Some(id) = earlier {
            return Session::Earlier(id);
        }

        if self.saved.run.agent != Agent::ClaudeCode {
            return Session::New;
        }

        // The last turn of a busy session is not complete, so nobody copies it.
        self.list_sessions()
            .await
            .into_iter()
            .filter(|session| !session.is_busy())
            .max_by_key(|session| session.started_at)
            .map_or(Session::New, |session| Session::CopyOf(session.session_id))
    }

    async fn run_program(&self, stopped: impl Future<Output = ()>) -> io::Result<Option<RunEnd>> {
        let app = &self.run.app;
        let agents = app.state::<Agents>();
        let Mention { comment, thread } = &self.saved.mention;
        let access = agent_access::read(app, &ProjectKey::new(&self.run.server, &thread.project));
        let session = self.choose_session().await;
        let hosts = self.checkout.list_remote_hosts().await?;
        let folder = write_thread(thread)?;

        // An earlier conversation of the thread can lack this mention, when the run stopped before its agent began.
        let goes_on = self.run.start.attempt.goes_on
            && self.saved.has_conversation
            && matches!(session, Session::Earlier(_));

        let prompt = if goes_on {
            mention::write_next_prompt(access)
        } else {
            mention::write_prompt(comment, &folder.path().join(THREAD_FILE), access)
        };

        let task = Task {
            programs: agents.programs(),
            agent: self.saved.run.agent,
            checkout: &self.checkout,
            hosts: &hosts,
            access,
            session: &session,
            prompt: &prompt,
        };

        // The Mac stays awake during the work. A closed lid still lets it sleep.
        let _awake = keep_awake();
        let has_started = AtomicBool::new(false);

        let end = agent_run::run(
            &task,
            |news| match news {
                News::Session(id) => {
                    has_started.store(true, Ordering::Relaxed);
                    self.keep_conversation(id);
                }
                News::Step(step) => self.run.update(|saved| saved.run.step = Some(step)),
                _ => {}
            },
            stopped,
        )
        .await;

        // The agent can have lost the conversation. The next start then makes a new one.
        if !has_started.into_inner() && !matches!(end, Ok(None)) {
            app.state::<AgentRuns>()
                .lock()
                .forget_conversation(&self.saved.place());
        }

        end
    }

    fn keep_conversation(&self, id: String) {
        let runs = self.run.app.state::<AgentRuns>();
        let mut state = runs.lock();

        // After a stop, the person can have signed out.
        let Some(saved) = state.find(&self.run.start) else {
            return;
        };

        saved.has_conversation = true;

        state.keep_conversation(Conversation {
            place: self.saved.place(),
            folder: self.checkout.folder.clone(),
            id,
        });

        save(&self.run.app, &state);
        drop(state);
    }
}

fn write_no_branch(board: &str) -> Failure {
    Failure {
        branch: checkout::read_branch(board).map(str::to_owned),
        ..RunFault::NoBranch.into()
    }
}

/// Writes the thread in a folder that only this person can read. It goes away with the value.
fn write_thread(thread: &RunThread) -> io::Result<TempDir> {
    let folder = tempfile::Builder::new()
        .prefix("soba-run-")
        .permissions(Permissions::from_mode(0o700))
        .tempdir()?;

    let text = serde_json::to_vec_pretty(&json!({
        "about": thread.place,
        "comments": thread.comments,
    }))?;

    fs::write(folder.path().join(THREAD_FILE), text)?;

    Ok(folder)
}

/// Without it, the run still works while the person uses the Mac.
fn keep_awake() -> Option<Child> {
    Command::new(CAFFEINATE)
        .arg("-i")
        .stdin(Stdio::null())
        .kill_on_drop(true)
        .spawn()
        .inspect_err(|error| log::warn!("The Mac can sleep during a run: {error}"))
        .ok()
}

/// Writes seconds since 1970 as ISO 8601.
fn write_time(seconds: i64) -> Option<String> {
    OffsetDateTime::from_unix_timestamp(seconds)
        .ok()?
        .format(&Rfc3339)
        .ok()
}
