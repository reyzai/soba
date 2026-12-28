//! A second copy of the app, which macOS can start for a link. Its link goes to the first copy, and it ends.

use std::time::Duration;

use objc2_app_kit::NSRunningApplication;
use objc2_foundation::NSString;
use tauri::{AppHandle, Manager, Runtime};
use tokio::sync::Notify;
use tokio::time::timeout;

/// macOS gives the link right after the setup. A person who opens the second copy by hand has no link, and waits
/// this long for the first copy.
const LINK_WAIT: Duration = Duration::from_secs(2);

/// Tells that the link of this copy is saved.
#[derive(Default)]
pub struct SavedLink(Notify);

impl SavedLink {
    pub fn note(&self) {
        self.0.notify_one();
    }
}

/// Whether macOS runs another copy of the app. It knows only a copy that is a bundle, so not `bun run start`.
pub fn is_beside_another<R: Runtime>(app: &AppHandle<R>) -> bool {
    let identifier = NSString::from_str(&app.config().identifier);

    NSRunningApplication::runningApplicationsWithBundleIdentifier(&identifier).len() > 1
}

/// Ends when the link of this copy is saved, or when none came.
pub async fn wait_for_link<R: Runtime>(app: &AppHandle<R>) {
    if timeout(LINK_WAIT, app.state::<SavedLink>().0.notified())
        .await
        .is_err()
    {
        log::info!("This copy started without a link");
    }
}

#[cfg(test)]
mod tests {
    use super::wait_for_link;
    use crate::test_app::{TestApp, end_soon};

    #[tokio::test]
    async fn waits_no_longer_for_a_link_that_does_not_come() {
        let app = TestApp::start(&[]);

        end_soon(wait_for_link(app.handle())).await;
    }
}
