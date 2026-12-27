//! The updates of the app. Only the config of a release has their address and the key that signs them, so every
//! other build sends no request for one.

use std::env;
use std::path::Path;
use std::time::Duration;

use tauri::{AppHandle, Manager, Runtime};
use tauri_plugin_updater::{Error, Update, UpdaterExt};
use tokio::sync::{Mutex, Notify};
use tokio::time::sleep;

use crate::app_menu::UpdateStep;
use crate::sheet::{self, Sheet};
use crate::update_sheets::{describe_error, describe_newest, describe_ready};
use crate::{app_menu, window};

/// The first check waits until a board had the time to open.
const LAUNCH_PAUSE: Duration = Duration::from_secs(20);

const CHECK_PAUSE: Duration = Duration::from_hours(24);

/// An address that sends nothing for this long counts as unreachable. A slow download goes on while its data comes.
const ANSWER_TIME: Duration = Duration::from_secs(15);

#[derive(Default)]
pub struct Updates {
    /// The version that the person put off, until the app starts again. A check holds the lock, so one runs at a
    /// time.
    put_off: Mutex<Option<String>>,
    /// Tells a question that waits that the person has the time for it.
    returned: Notify,
}

impl Updates {
    /// The person came back to a window of the app. A question that shows then takes no key that they press for a
    /// text.
    pub fn note_return(&self) {
        self.returned.notify_waiters();
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Check {
    /// The app checks by itself, and tells the person only of an update that is ready.
    Automatic,
    /// The person pressed the menu item, and gets an answer each time.
    Asked,
}

/// How a check ends without a fault.
enum CheckEnd {
    Installed,
    Newest,
    PutOff,
}

#[derive(Debug, PartialEq, Eq)]
pub enum UpdateError {
    /// The key of this app did not sign the file for the version.
    BadSignature,
    InstallFailed,
    NotInApplications,
    /// The address of the updates answers with something else.
    ServerFailed,
    Unreachable,
}

impl From<Error> for UpdateError {
    fn from(error: Error) -> Self {
        log::warn!("The app got no update: {error}");

        match error {
            Error::Base64(_)
            | Error::Minisign(_)
            | Error::MissingSignedVersion
            | Error::SignatureUtf8(_)
            | Error::SignedVersionMismatch { .. } => Self::BadSignature,
            Error::Reqwest(error) if !error.is_decode() => Self::Unreachable,
            _ => Self::ServerFailed,
        }
    }
}

/// Whether this build knows an address of updates.
pub fn has_address<R: Runtime>(app: &AppHandle<R>) -> bool {
    app.config().plugins.0.contains_key("updater")
}

/// Checks soon after the start, and then once a day.
pub fn start<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    if !has_address(app) {
        return Ok(());
    }

    app.plugin(tauri_plugin_updater::Builder::new().build())?;

    let app = app.clone();

    tauri::async_runtime::spawn(async move {
        sleep(LAUNCH_PAUSE).await;

        loop {
            check(&app, Check::Automatic).await;
            sleep(CHECK_PAUSE).await;
        }
    });

    Ok(())
}

/// Looks for a newer version, and installs it when the person says yes. While another check runs, it only shows the
/// question of that one.
pub async fn check<R: Runtime>(app: &AppHandle<R>, check: Check) {
    let updates = app.state::<Updates>();

    let Ok(mut put_off) = updates.put_off.try_lock() else {
        updates.note_return();

        return;
    };

    let end = update(app, check, &mut put_off).await;

    app_menu::show_update_step(app, UpdateStep::Idle);

    let own = app.package_info();

    let (message, has_agreed) = match end {
        Ok(CheckEnd::Installed) => {
            app.request_restart();

            return;
        }
        Ok(CheckEnd::PutOff) => return,
        Ok(CheckEnd::Newest) => (describe_newest(own), false),
        Err(error) => (
            describe_error(&error, own),
            error == UpdateError::InstallFailed,
        ),
    };

    if check == Check::Asked || has_agreed {
        show(app, message).await;
    }
}

async fn update<R: Runtime>(
    app: &AppHandle<R>,
    check: Check,
    put_off: &mut Option<String>,
) -> Result<CheckEnd, UpdateError> {
    let executable = env::current_exe().map_err(|_| UpdateError::NotInApplications)?;

    if !is_in_applications(&executable) {
        return Err(UpdateError::NotInApplications);
    }

    app_menu::show_update_step(app, UpdateStep::Checking);

    let Some(update) = find(app, &executable).await? else {
        return Ok(CheckEnd::Newest);
    };

    if check == Check::Automatic && put_off.as_ref() == Some(&update.version) {
        return Ok(CheckEnd::PutOff);
    }

    app_menu::show_update_step(app, UpdateStep::Downloading);

    let file = download(&update).await?;

    app_menu::show_update_step(app, UpdateStep::Idle);

    if check == Check::Automatic {
        app.state::<Updates>().returned.notified().await;
    }

    if !show(app, describe_ready(&update.version, app.package_info())).await {
        *put_off = Some(update.version);

        return Ok(CheckEnd::PutOff);
    }

    install(update, file).await?;

    Ok(CheckEnd::Installed)
}

/// macOS starts an app that nobody moved yet from a folder that no app can change.
fn is_in_applications(executable: &Path) -> bool {
    executable.starts_with("/Applications")
}

/// Asks the address of the updates for a version that is newer than this app.
async fn find<R: Runtime>(
    app: &AppHandle<R>,
    executable: &Path,
) -> Result<Option<Update>, UpdateError> {
    let updater = app
        .updater_builder()
        .executable_path(executable)
        .configure_client(|client| {
            client
                .connect_timeout(ANSWER_TIME)
                .read_timeout(ANSWER_TIME)
        })
        .build()?;

    Ok(updater.check().await?)
}

/// Loads the file of an update into the memory, and checks its signature.
async fn download(update: &Update) -> Result<Vec<u8>, UpdateError> {
    Ok(update.download(|_, _| {}, || {}).await?)
}

/// Puts the new app in the place of this one. It runs after a restart.
async fn install(update: Update, file: Vec<u8>) -> Result<(), UpdateError> {
    let installed = tauri::async_runtime::spawn_blocking(move || update.install(file)).await;

    match installed {
        Ok(Ok(())) => Ok(()),
        Ok(Err(error)) => {
            log::error!("The app did not install the update: {error}");

            Err(UpdateError::InstallFailed)
        }
        Err(error) => {
            log::error!("The installation of the update stopped: {error}");

            Err(UpdateError::InstallFailed)
        }
    }
}

/// Shows a sheet on the window that the person uses, and answers whether they pressed its default button.
async fn show<R: Runtime>(app: &AppHandle<R>, sheet: Sheet) -> bool {
    let Some(window) = window::find_front(app) else {
        return false;
    };

    sheet::show(&window, sheet).await
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::path::{Path, PathBuf};

    use base64::Engine;
    use base64::engine::general_purpose::STANDARD;
    use serde::Deserialize;
    use serde_json::json;
    use tauri::App;
    use tauri::test::MockRuntime;
    use tempfile::TempDir;
    use tokio::net::TcpListener;

    use super::{UpdateError, download, find, has_address, install, is_in_applications};
    use crate::stand_in::{StandIn, write_answer};
    use crate::test_app::{TestApp, build_app_with_updates};

    /// An app that a key signed for the version 99.0.0. Nobody has that key any more.
    #[derive(Deserialize)]
    struct SignedApp {
        archive: String,
        pubkey: String,
        signature: String,
    }

    impl SignedApp {
        fn read() -> Self {
            serde_json::from_str(include_str!("updates.fixture.json")).expect("parses the fixture")
        }

        fn archive(&self) -> Vec<u8> {
            STANDARD.decode(&self.archive).expect("decodes the archive")
        }
    }

    /// Answers with an update to the version, and with the file.
    async fn serve_update(version: &str, file: Vec<u8>) -> StandIn {
        let signature = SignedApp::read().signature;
        let version = version.to_owned();

        StandIn::start(move |request| {
            if request.starts_with("GET /Soba.app.tar.gz ") {
                let head = format!(
                    "HTTP/1.1 200 OK\r\ncontent-length: {}\r\nconnection: close\r\n\r\n",
                    file.len()
                );

                return [head.as_bytes(), &file].concat();
            }

            let host = request
                .lines()
                .find_map(|line| line.strip_prefix("host: "))
                .expect("names the host");

            let platform = json!({
                "signature": signature,
                "url": format!("http://{host}/Soba.app.tar.gz"),
            });

            let manifest = json!({
                "version": version,
                "platforms": { "darwin-aarch64": platform, "darwin-x86_64": platform },
            });

            write_answer("200 OK", &manifest.to_string()).into_bytes()
        })
        .await
    }

    struct InstalledApp {
        app: App<MockRuntime>,
        folder: TempDir,
    }

    impl InstalledApp {
        fn new(port: u16) -> Self {
            let folder = TempDir::new().expect("makes a folder");
            let app = build_app_with_updates(folder.path(), port, &SignedApp::read().pubkey);
            let installed = Self { app, folder };
            let executable = installed.executable();

            fs::create_dir_all(executable.parent().expect("has a folder")).expect("makes the app");
            fs::write(&executable, "old\n").expect("writes the app");

            installed
        }

        fn executable(&self) -> PathBuf {
            self.folder
                .path()
                .join("Soba.app/Contents/MacOS/soba-desktop")
        }

        fn update(&self) -> impl Future<Output = Result<bool, UpdateError>> {
            let app = self.app.handle().clone();
            let executable = self.executable();

            async move {
                let Some(update) = find(&app, &executable).await? else {
                    return Ok(false);
                };

                let file = download(&update).await?;

                install(update, file).await?;

                Ok(true)
            }
        }

        fn read(&self) -> String {
            fs::read_to_string(self.executable()).expect("reads the app")
        }
    }

    #[tokio::test]
    async fn installs_a_newer_version_that_its_key_signed() {
        let stand_in = serve_update("99.0.0", SignedApp::read().archive()).await;
        let installed = InstalledApp::new(stand_in.port());

        assert_eq!(installed.update().await, Ok(true));
        assert_eq!(installed.read(), "new\n");
    }

    #[tokio::test]
    async fn keeps_the_app_when_there_is_no_newer_version() {
        let stand_in = serve_update("0.0.1", SignedApp::read().archive()).await;
        let installed = InstalledApp::new(stand_in.port());

        assert_eq!(installed.update().await, Ok(false));
        assert_eq!(stand_in.requests().len(), 1);
        assert_eq!(installed.read(), "old\n");
    }

    #[tokio::test]
    async fn refuses_a_file_that_its_key_did_not_sign_for_the_version() {
        let mut changed = SignedApp::read().archive();

        changed.push(0);

        // The second one is the real file of 99.0.0 under the number of a later version.
        for (version, file) in [("99.0.0", changed), ("99.1.0", SignedApp::read().archive())] {
            let stand_in = serve_update(version, file).await;
            let installed = InstalledApp::new(stand_in.port());

            assert_eq!(
                installed.update().await,
                Err(UpdateError::BadSignature),
                "{version}"
            );
            assert_eq!(installed.read(), "old\n");
        }
    }

    #[tokio::test]
    async fn tells_a_missing_network_from_a_server_that_fails() {
        let listener = TcpListener::bind("127.0.0.1:0")
            .await
            .expect("binds a port");
        let port = listener.local_addr().expect("reads the port").port();

        drop(listener);

        assert_eq!(
            InstalledApp::new(port).update().await,
            Err(UpdateError::Unreachable)
        );

        for (status, body) in [
            ("404 Not Found", ""),
            ("200 OK", "<html>"),
            ("200 OK", "{}"),
        ] {
            let failing = StandIn::start(move |_| write_answer(status, body)).await;

            assert_eq!(
                InstalledApp::new(failing.port()).update().await,
                Err(UpdateError::ServerFailed),
                "{status} {body}"
            );
        }
    }

    #[test]
    fn updates_only_an_app_in_the_applications_folder() {
        for (path, is_in) in [
            ("/Applications/Soba.app/Contents/MacOS/soba-desktop", true),
            (
                "/Applications/Work/Soba.app/Contents/MacOS/soba-desktop",
                true,
            ),
            (
                "/ApplicationsOld/Soba.app/Contents/MacOS/soba-desktop",
                false,
            ),
            (
                "/Users/ada/Downloads/Soba.app/Contents/MacOS/soba-desktop",
                false,
            ),
            ("/Volumes/Soba/Soba.app/Contents/MacOS/soba-desktop", false),
            (
                "/private/var/folders/x/AppTranslocation/1/d/Soba.app/Contents/MacOS/soba-desktop",
                false,
            ),
        ] {
            assert_eq!(is_in_applications(Path::new(path)), is_in, "{path}");
        }
    }

    #[test]
    fn has_no_updates_without_their_address() {
        assert!(!has_address(TestApp::start(&[]).handle()));
        assert!(has_address(InstalledApp::new(1).app.handle()));
    }
}
