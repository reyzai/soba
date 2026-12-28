use serde::Serialize;

/// Why no board shows. The start page has one calm state for each.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum OpenError {
    /// The server needs a newer app.
    AppTooOld {
        version: String,
    },
    /// The server knows who the person is, and lets the person in no further.
    AccountRefused,
    BoardDeleted {
        board: String,
    },
    Failing {
        status: u16,
    },
    /// Access no longer protects the host, or not as it protects a server of Soba.
    NotProtected,
    /// Access let the person in, and the website behind it is none of Soba.
    NotSoba,
    SignInFailed,
    SignedOut,
    /// The host now has the Access of another team. Its owner can be another one too.
    #[serde(rename_all = "camelCase")]
    TeamChanged {
        team_host: String,
    },
    Unreachable,
}
