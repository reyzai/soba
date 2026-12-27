use serde::Serialize;

/// Why no board shows. The start page has one calm state for each.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum OpenError {
    /// The server knows who the person is, and lets the person in no further.
    AccountRefused,
    BoardDeleted {
        board: String,
    },
    Failing {
        status: u16,
    },
    SignInFailed,
    SignedOut,
    Unreachable,
}
