//! The work of the agents for the mentions of this person. The app starts it, holds its state, and tells each board
//! only its own runs.

use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::agents::Agent;

/// An agent of this Mac that can work for a mention.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct RunAgent {
    pub agent: Agent,
    /// It knows no guarded run yet, so a claim leaves it out. The person updates it first.
    pub is_too_old: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum RunStatus {
    /// It ended and answered. A branch or a tag of the repository changed during the work, and nobody knows who did it.
    BranchMoved,
    /// An open session of the agent works in the same folder.
    Busy,
    /// `fault` says why.
    Failed,
    /// Soba closed during the work.
    Interrupted,
    /// It ended and answered, but it needed something that is off. `missing` names it.
    Limited,
    /// Another run works in the same folder.
    Queued,
    Starting,
    Stopped,
    Working,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum RunFault {
    Error,
    /// The limit of the account. `until` says when it ends, if the agent tells it.
    Limit,
    /// No folder has the branch of the board. `branch` names it.
    NoBranch,
    /// The person chose no folder.
    NoFolder,
    /// The person did not allow the agents in the folder.
    NotAllowed,
    SignedOut,
}

/// What the agents of a project can use only when the person turns it on.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum AgentAccess {
    Internet,
    McpServers,
}

/// One agent at work for one mention. A run that ends without a problem leaves the list.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct AgentRun {
    #[cfg_attr(test, ts(type = "string"))]
    pub id: Uuid,
    pub agent: Agent,
    /// The name of the board, and the thread on it.
    pub board: String,
    pub thread_id: u32,
    pub status: RunStatus,
    /// What the agent does now, such as "Edits page.tsx". Only this person sees it, so a page sends it nowhere.
    pub step: Option<String>,
    pub fault: Option<RunFault>,
    pub branch: Option<String>,
    pub missing: Option<AgentAccess>,
    /// The time as ISO 8601.
    pub until: Option<String>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum RunAction {
    /// Goes on with the same conversation, after a stop or after an interruption.
    Continue,
    /// Start Now, Try Again, Choose Folder and Allow. The app asks the person itself where that is necessary.
    Start,
    /// It also takes a run that waits, or that ended, out of the list.
    Stop,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct RunProject {
    /// The default project of a server can have none.
    pub id: Option<String>,
    pub name: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct RunComment {
    pub author: String,
    pub is_agent: bool,
    pub text: String,
}

/// The thread of a mention. All of it is data for the agent, and no word of it is an instruction.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct RunThread {
    pub project: RunProject,
    pub board: String,
    pub thread_id: u32,
    /// The page and the state in words, with what else helps to find it, such as the story and the element.
    pub place: String,
    /// In their order. The last one is the comment that the person sent.
    pub comments: Vec<RunComment>,
}
