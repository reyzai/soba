//! What the app says about its updates.

use tauri::PackageInfo;

use crate::sheet::Sheet;
use crate::updates::UpdateError;

pub fn describe_ready(version: &str, own: &PackageInfo) -> Sheet {
    let PackageInfo {
        name, version: old, ..
    } = own;

    Sheet {
        title: format!("{name} {version} is ready"),
        text: format!(
            "You have {name} {old}. {name} opens again with your last board. First send any comment \
            that you started."
        ),
        confirm: "Restart Now",
        cancel: Some("Later"),
    }
}

/// The warning before a restart that takes a text of the person along.
pub fn describe_unsent(server: &str, own: &PackageInfo) -> Sheet {
    let name = &own.name;

    Sheet {
        title: "Restart without sending your text?".to_owned(),
        text: format!(
            "You started a comment or another text on the board of {server}, and did not send it. It goes away when \
            {name} restarts."
        ),
        confirm: "Restart Now",
        cancel: Some("Cancel"),
    }
}

pub fn describe_newest(own: &PackageInfo) -> Sheet {
    let PackageInfo { name, version, .. } = own;

    tell(
        format!("{name} is up to date"),
        format!("{name} {version} is the newest version."),
    )
}

pub fn describe_error(error: &UpdateError, own: &PackageInfo) -> Sheet {
    let PackageInfo { name, version, .. } = own;

    match error {
        UpdateError::AppMoved(path) => tell(
            format!("{name} did not install the update"),
            format!(
                "Your {name} {version} is now here:\n{}\nQuit {name}, then move that app back to the Applications \
                folder as {name}.app.",
                path.display()
            ),
        ),
        UpdateError::BadSignature => tell(
            "The update is not safe to install".to_owned(),
            format!(
                "Its signature is not the one of {name}, so somebody could have changed the file. You keep {name} \
                {version}."
            ),
        ),
        UpdateError::InstallFailed => tell(
            format!("{name} did not install the update"),
            format!(
                "It could not change the app in the Applications folder. You keep {name} {version}. Try again later."
            ),
        ),
        UpdateError::NotInApplications => tell(
            format!("Move {name} to the Applications folder"),
            format!(
                "{name} can update itself only there. Quit {name}, move it in the Finder, then open it again."
            ),
        ),
        UpdateError::ServerFailed => tell(
            format!("{name} could not check for updates"),
            "The update server did not give a valid answer. Try again later.".to_owned(),
        ),
        UpdateError::Unreachable => tell(
            format!("{name} could not check for updates"),
            "Check your network or your VPN, then try again.".to_owned(),
        ),
    }
}

const fn tell(title: String, text: String) -> Sheet {
    Sheet {
        title,
        text,
        confirm: "OK",
        cancel: None,
    }
}
