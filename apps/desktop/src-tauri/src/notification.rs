//! The notifications of macOS. They need the bundle of the app, so a build without one shows none.

use std::time::Duration;

use mac_usernotifications::{Error, request_auth};
#[cfg(test)]
use tauri::Manager;
use tauri::{AppHandle, Runtime};

#[cfg(test)]
use crate::test_app::NotificationAnswers;

/// A notification leaves the notification centre after this time. The package looks for its end two times a second when it
/// has none.
const LONGEST_STAY: Duration = Duration::from_hours(24);

pub struct Notification {
    pub title: String,
    pub text: String,
}

/// Shows a notification, and answers whether the person pressed it. macOS asks the person for the permission before the
/// first one.
pub async fn show<R: Runtime>(app: &AppHandle<R>, notification: Notification) -> bool {
    #[cfg(test)]
    if let Some(answers) = app.try_state::<NotificationAnswers>() {
        return answers.answer(&notification);
    }

    match wait_for_press(notification).await {
        Ok(is_pressed) => is_pressed,
        Err(error) => {
            log::warn!(
                "{} did not show a notification: {error}",
                app.package_info().name
            );

            false
        }
    }
}

async fn wait_for_press(Notification { title, text }: Notification) -> Result<bool, Error> {
    if !request_auth().await? {
        return Ok(false);
    }

    let response = mac_usernotifications::Notification::new()
        .title(title)
        .message(text)
        .default_sound()
        .timeout(LONGEST_STAY)
        .send()
        .await?
        .response()
        .await?;

    Ok(response.is_default_action())
}
