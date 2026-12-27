//! The updates of the app. Only the config of a release has their address and the key that signs them, so every
//! other build sends no request for one.

use std::env;
use std::error::Error as _;
use std::future::poll_fn;
use std::path::PathBuf;
use std::pin::pin;
use std::sync::PoisonError;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::task::Poll;
use std::time::{Duration, SystemTime};

use tauri::{AppHandle, Manager, Runtime};
use tauri_plugin_store::StoreExt;
use tauri_plugin_updater::{Error, Update, UpdaterExt};
use tokio::sync::{Mutex, Notify};
use tokio::time::sleep;

use crate::app_menu::UpdateStep;
use crate::sheet::{self, Answer, Sheet};
use crate::update_schedule::{TICK, UpdateSchedule};
use crate::update_sheets::{describe_error, describe_newest, describe_ready};
use crate::{app_menu, window};

/// The first check waits until a board had the time to open.
const LAUNCH_PAUSE: Duration = Duration::from_secs(20);

/// An address that sends nothing for this long counts as unreachable. A slow download goes on while its data comes.
const ANSWER_TIME: Duration = Duration::from_secs(15);

/// The manifest is one small file.
const MANIFEST_TIME: Duration = Duration::from_secs(30);

/// The app holds the file in memory. A release is about 35 MB, and 100 MB in half an hour is a very slow network.
const DOWNLOAD_LIMITS: DownloadLimits = DownloadLimits {
    bytes: 200 * 1024 * 1024,
    time: Duration::from_mins(30),
};

/// The version of the app in which the person read of each fault that keeps it from its updates.
const TOLD_FILE: &str = "updates.json";

struct DownloadLimits {
    bytes: usize,
    time: Duration,
}

#[derive(Default)]
struct PutOffVersion(std::sync::Mutex<Option<String>>);

impl PutOffVersion {
    fn save(&self, version: String) {
        *self.0.lock().unwrap_or_else(PoisonError::into_inner) = Some(version);
    }

    fn is(&self, version: &str) -> bool {
        self.0
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .as_deref()
            == Some(version)
    }
}

#[derive(Default)]
pub struct Updates {
    /// A check holds it, so one runs at a time.
    running: Mutex<()>,
    /// The version that the person put off, until the app starts again.
    put_off: PutOffVersion,
    /// Tells a sheet that waits that the person has the time for it.
    returned: Notify,
}

impl Updates {
    /// The person came back to a window of the app. A sheet that shows then takes no key that they press for a
    /// text.
    pub fn note_return(&self) {
        self.returned.notify_waiters();
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Check {
    /// The app checks by itself, and shows a sheet only when the person comes back to a window.
    Automatic,
    /// The person pressed the menu item or "Restart Now", and gets an answer each time.
    Asked,
}

/// How a check ends without a fault.
#[derive(Debug, PartialEq, Eq)]
enum CheckEnd {
    Installed,
    Newest,
    PutOff,
}

#[derive(Debug, PartialEq, Eq)]
pub enum UpdateError {
    /// The new app is not in place, and the old one is at this path now.
    AppMoved(PathBuf),
    /// The key of this app did not sign the file for the version.
    BadSignature,
    InstallFailed,
    NotInApplications,
    /// The address of the updates answers with something else.
    ServerFailed,
    Unreachable,
}

impl UpdateError {
    fn from_install(error: Error) -> Self {
        log::error!("The app did not install the update: {error}");

        match error {
            Error::PreviousAppNotRestored(path) => Self::AppMoved(path),
            _ => Self::InstallFailed,
        }
    }

    /// The name of a fault that no later check repairs by itself. The person has to know of it.
    const fn lasting_name(&self) -> Option<&'static str> {
        match self {
            Self::BadSignature => Some("badSignature"),
            Self::NotInApplications => Some("notInApplications"),
            _ => None,
        }
    }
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
            // A connection that breaks off is a fault of the decoder too, so only the text tells a bad answer.
            Error::Reqwest(error)
                if !error
                    .source()
                    .is_some_and(<dyn std::error::Error>::is::<serde_json::Error>) =>
            {
                Self::Unreachable
            }
            _ => Self::ServerFailed,
        }
    }
}

/// Where this app runs, and where it can update itself.
struct Installation {
    executable: PathBuf,
    applications: PathBuf,
}

impl Installation {
    fn find() -> Self {
        Self {
            executable: env::current_exe().unwrap_or_default(),
            applications: PathBuf::from("/Applications"),
        }
    }

    /// macOS starts an app that nobody moved yet from a folder that no app can change.
    fn is_in_applications(&self) -> bool {
        self.executable.starts_with(&self.applications)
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
        let mut schedule = UpdateSchedule::default();

        sleep(LAUNCH_PAUSE).await;

        loop {
            if schedule.is_due(SystemTime::now()) {
                let error = check(&app, Check::Automatic).await;

                schedule.note_check(SystemTime::now(), error.as_ref());
            }

            sleep(TICK).await;
        }
    });

    Ok(())
}

/// Looks for a newer version, and installs it when the person says yes. It answers with the fault that stopped it.
pub async fn check<R: Runtime>(app: &AppHandle<R>, check: Check) -> Option<UpdateError> {
    let end = check_installation(app, &Installation::find(), check).await;

    if end == Ok(CheckEnd::Installed) {
        app.request_restart();
    }

    end.err()
}

/// Checks one installation, and tells the person how it ended. While another check runs, it only shows the sheet of
/// that one.
async fn check_installation<R: Runtime>(
    app: &AppHandle<R>,
    installation: &Installation,
    mut check: Check,
) -> Result<CheckEnd, UpdateError> {
    let updates = app.state::<Updates>();

    let Ok(_running) = updates.running.try_lock() else {
        updates.note_return();

        return Ok(CheckEnd::PutOff);
    };

    let end = update(app, installation, &mut check).await;

    app_menu::show_update_step(app, UpdateStep::Idle);

    match &end {
        Ok(CheckEnd::Newest) if check == Check::Asked => {
            show(app, check, describe_newest(app.package_info())).await;
        }
        Ok(_) => {}
        Err(error) => tell(app, check, error).await,
    }

    end
}

/// The person who presses "Restart Now" takes part in the check from then on.
async fn update<R: Runtime>(
    app: &AppHandle<R>,
    installation: &Installation,
    check: &mut Check,
) -> Result<CheckEnd, UpdateError> {
    if !installation.is_in_applications() {
        return Err(UpdateError::NotInApplications);
    }

    let put_off = &app.state::<Updates>().inner().put_off;

    loop {
        app_menu::show_update_step(app, UpdateStep::Checking);

        let Some(mut update) = find(app, installation).await? else {
            return Ok(CheckEnd::Newest);
        };

        if *check == Check::Automatic && put_off.is(&update.version) {
            return Ok(CheckEnd::PutOff);
        }

        app_menu::show_update_step(app, UpdateStep::Downloading);

        let file = download(&mut update, &DOWNLOAD_LIMITS).await?;

        app_menu::show_update_step(app, UpdateStep::Idle);

        if !ask(app, *check, &update.version).await {
            put_off.save(update.version);

            return Ok(CheckEnd::PutOff);
        }

        *check = Check::Asked;
        app_menu::show_update_step(app, UpdateStep::Checking);

        // The question can wait for days, and a person can withdraw the release meanwhile.
        let Some(offered) = find(app, installation).await? else {
            return Ok(CheckEnd::Newest);
        };

        let is_same_file =
            offered.version == update.version && offered.signature == update.signature;

        if is_same_file {
            install(offered, file).await?;

            return Ok(CheckEnd::Installed);
        }
    }
}

/// Asks the address of the updates for a version that is newer than this app.
async fn find<R: Runtime>(
    app: &AppHandle<R>,
    installation: &Installation,
) -> Result<Option<Update>, UpdateError> {
    let updater = app
        .updater_builder()
        .executable_path(&installation.executable)
        .timeout(MANIFEST_TIME)
        .configure_client(|client| {
            client
                .connect_timeout(ANSWER_TIME)
                .read_timeout(ANSWER_TIME)
        })
        .build()?;

    Ok(updater.check().await?)
}

/// Loads the file of an update into the memory, and checks its signature.
async fn download(update: &mut Update, limits: &DownloadLimits) -> Result<Vec<u8>, UpdateError> {
    update.timeout = Some(limits.time);

    let loaded = AtomicUsize::new(0);

    let count = |bytes, _| {
        loaded.fetch_add(bytes, Ordering::Relaxed);
    };

    let mut download = pin!(update.download(count, || {}));

    let file = poll_fn(|context| {
        let file = download.as_mut().poll(context);

        // The end of this future drops the connection and what came so far.
        if loaded.load(Ordering::Relaxed) > limits.bytes {
            Poll::Ready(None)
        } else {
            file.map(Some)
        }
    })
    .await;

    let Some(file) = file else {
        log::warn!(
            "The app got no update: the file is larger than {} bytes",
            limits.bytes
        );

        return Err(UpdateError::ServerFailed);
    };

    Ok(file?)
}

/// Asks whether the app may install the version and start again. A window that closes takes the question along, so
/// it shows once more when the person comes back to another one.
async fn ask<R: Runtime>(app: &AppHandle<R>, check: Check, version: &str) -> bool {
    let own = app.package_info();
    let mut answer = show(app, check, describe_ready(version, own)).await;

    while answer == Answer::Closed {
        answer = show(app, Check::Automatic, describe_ready(version, own)).await;
    }

    answer == Answer::Confirmed
}

/// Puts the new app in the place of this one. It runs after a restart.
async fn install(update: Update, file: Vec<u8>) -> Result<(), UpdateError> {
    let installed = tauri::async_runtime::spawn_blocking(move || update.install(file)).await;

    match installed {
        Ok(installed) => installed.map_err(UpdateError::from_install),
        Err(error) => {
            log::error!("The installation of the update stopped: {error}");

            Err(UpdateError::InstallFailed)
        }
    }
}

/// Tells the person why there is no update. By itself, the app tells only of a fault that lasts, and once in each
/// of its versions.
async fn tell<R: Runtime>(app: &AppHandle<R>, check: Check, error: &UpdateError) {
    let name = error.lasting_name();

    if check == Check::Automatic && name.is_none_or(|name| is_told(app, name)) {
        return;
    }

    let answer = show(app, check, describe_error(error, app.package_info())).await;

    if let Some(name) = name.filter(|_| answer != Answer::Closed) {
        save_told(app, name);
    }
}

fn is_told<R: Runtime>(app: &AppHandle<R>, fault: &str) -> bool {
    app.store(TOLD_FILE)
        .ok()
        .and_then(|store| store.get(fault))
        .is_some_and(|version| version == app.package_info().version.to_string())
}

fn save_told<R: Runtime>(app: &AppHandle<R>, fault: &str) {
    let saved = app.store(TOLD_FILE).and_then(|store| {
        store.set(fault, app.package_info().version.to_string());

        store.save()
    });

    if let Err(error) = saved {
        log::warn!("The app did not save that it told of a fault: {error}");
    }
}

/// Shows a sheet on the window that the person uses. A check that the app started waits until they come back to one.
async fn show<R: Runtime>(app: &AppHandle<R>, check: Check, sheet: Sheet) -> Answer {
    if check == Check::Automatic {
        app.state::<Updates>().returned.notified().await;
    }

    let Some(window) = window::find_front(app) else {
        return Answer::Closed;
    };

    sheet::show(&window, sheet).await
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::path::PathBuf;
    use std::sync::atomic::{AtomicUsize, Ordering};
    use std::time::Duration;

    use base64::Engine;
    use base64::engine::general_purpose::STANDARD;
    use serde::Deserialize;
    use serde_json::json;
    use tauri::test::MockRuntime;
    use tauri::{App, Manager};
    use tauri_plugin_store::StoreExt;
    use tauri_plugin_updater::Error;
    use tempfile::TempDir;
    use tokio::net::TcpListener;
    use tokio::time::{sleep, timeout};

    use super::{
        Check, CheckEnd, DownloadLimits, Installation, TOLD_FILE, UpdateError, Updates,
        check_installation, download, find, has_address,
    };
    use crate::sheet::Answer;
    use crate::stand_in::{StandIn, break_off, write_answer};
    use crate::test_app::{SheetAnswers, TestApp, build_app_with_updates, end_soon};
    use crate::update_sheets::describe_error;
    use crate::window;

    const READY: &str = "Soba 99.0.0 is ready";
    const UP_TO_DATE: &str = "Soba is up to date";

    /// An app that a key signed for the version 99.0.0. Nobody has that key any more.
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct SignedApp {
        archive: String,
        pubkey: String,
        signature: String,
        /// The signature of the same file, from a tool that signs no version.
        unversioned_signature: String,
    }

    impl SignedApp {
        fn read() -> Self {
            serde_json::from_str(include_str!("updates.fixture.json")).expect("parses the fixture")
        }

        fn archive(&self) -> Vec<u8> {
            STANDARD.decode(&self.archive).expect("decodes the archive")
        }

        fn changed_archive(&self) -> Vec<u8> {
            [self.archive(), vec![0]].concat()
        }
    }

    fn is_for_manifest(request: &str) -> bool {
        request.starts_with("GET /latest.json ")
    }

    /// Writes the answer with an update to the version, whose file is on the host of the request.
    fn write_manifest(version: &str, signature: &str, request: &str) -> Vec<u8> {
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
    }

    fn write_file(file: &[u8]) -> Vec<u8> {
        let head = format!(
            "HTTP/1.1 200 OK\r\ncontent-length: {}\r\nconnection: close\r\n\r\n",
            file.len()
        );

        [head.as_bytes(), file].concat()
    }

    /// Answers with an update to the version, and with the file.
    async fn serve_update(version: &str, file: Vec<u8>) -> StandIn {
        let version = version.to_owned();
        let signature = SignedApp::read().signature;

        StandIn::start(move |request| {
            if is_for_manifest(request) {
                write_manifest(&version, &signature, request)
            } else {
                write_file(&file)
            }
        })
        .await
    }

    /// Offers the version 99.0.0, and another manifest from the second request for one on.
    async fn serve_update_once(version: &str, signature: String) -> StandIn {
        let app = SignedApp::read();
        let version = version.to_owned();
        let manifests = AtomicUsize::new(0);

        StandIn::start(move |request| {
            if !is_for_manifest(request) {
                return write_file(&app.archive());
            }

            if manifests.fetch_add(1, Ordering::Relaxed) == 0 {
                write_manifest("99.0.0", &app.signature, request)
            } else {
                write_manifest(&version, &signature, request)
            }
        })
        .await
    }

    /// An app of a release that lies in the folder of the applications, with a person who answers its sheets.
    struct InstalledApp {
        app: App<MockRuntime>,
        folder: TempDir,
    }

    impl InstalledApp {
        fn new(port: u16, answers: &[Answer]) -> Self {
            let folder = TempDir::new().expect("makes a folder");
            let app = build_app_with_updates(folder.path(), port, &SignedApp::read().pubkey);

            app.manage(SheetAnswers::new(answers));
            window::open_start(app.handle()).expect("opens a window");

            let installed = Self { app, folder };
            let Installation { executable, .. } = installed.installation();

            fs::create_dir_all(executable.parent().expect("has a folder")).expect("makes the app");
            fs::write(&executable, "old\n").expect("writes the app");

            installed
        }

        fn installation(&self) -> Installation {
            Installation {
                executable: self
                    .folder
                    .path()
                    .join("Soba.app/Contents/MacOS/soba-desktop"),
                applications: self.folder.path().to_owned(),
            }
        }

        fn check(
            &self,
            check: Check,
        ) -> impl Future<Output = Result<CheckEnd, UpdateError>> + use<> {
            self.check_at(self.installation(), check)
        }

        /// Checks while the person often goes to another app and comes back.
        fn check_at(
            &self,
            installation: Installation,
            check: Check,
        ) -> impl Future<Output = Result<CheckEnd, UpdateError>> + use<> {
            let app = self.app.handle().clone();

            end_soon(async move {
                let come_back = async {
                    loop {
                        sleep(Duration::from_millis(5)).await;
                        app.state::<Updates>().note_return();
                    }
                };

                tokio::select! {
                    end = check_installation(&app, &installation, check) => end,
                    () = come_back => unreachable!("the person always comes back"),
                }
            })
        }

        fn download(
            &self,
            limits: DownloadLimits,
        ) -> impl Future<Output = Result<Vec<u8>, UpdateError>> + use<> {
            let app = self.app.handle().clone();
            let installation = self.installation();

            async move {
                let mut update = find(&app, &installation).await?.expect("finds the update");

                download(&mut update, &limits).await
            }
        }

        fn read(&self) -> String {
            fs::read_to_string(self.installation().executable).expect("reads the app")
        }

        fn titles(&self) -> Vec<String> {
            self.app.state::<SheetAnswers>().titles()
        }
    }

    #[tokio::test]
    async fn installs_a_signed_version_only_after_the_person_agrees() {
        let stand_in = serve_update("99.0.0", SignedApp::read().archive()).await;
        let installed = InstalledApp::new(stand_in.port(), &[Answer::Cancelled, Answer::Confirmed]);

        assert_eq!(
            installed.check(Check::Automatic).await,
            Ok(CheckEnd::PutOff)
        );
        assert_eq!(installed.titles(), [READY]);
        assert_eq!(installed.read(), "old\n");

        // "Later" holds for each check of the app itself, but not for one that the person asks for.
        assert_eq!(
            installed.check(Check::Automatic).await,
            Ok(CheckEnd::PutOff)
        );
        assert_eq!(installed.titles(), [READY]);

        assert_eq!(installed.check(Check::Asked).await, Ok(CheckEnd::Installed));
        assert_eq!(installed.titles(), [READY; 2]);
        assert_eq!(installed.read(), "new\n");
    }

    #[tokio::test]
    async fn asks_by_itself_only_when_the_person_comes_back() {
        let stand_in = serve_update("99.0.0", SignedApp::read().archive()).await;
        let installed = InstalledApp::new(stand_in.port(), &[Answer::Confirmed]);
        let installation = installed.installation();
        let check = check_installation(installed.app.handle(), &installation, Check::Automatic);

        timeout(Duration::from_millis(500), check)
            .await
            .expect_err("waits for the person");

        assert_eq!(stand_in.requests().len(), 2);
        assert_eq!(installed.titles(), Vec::<String>::new());
    }

    #[tokio::test]
    async fn asks_again_after_a_window_closed_with_the_question() {
        for check in [Check::Automatic, Check::Asked] {
            let stand_in = serve_update("99.0.0", SignedApp::read().archive()).await;
            let installed =
                InstalledApp::new(stand_in.port(), &[Answer::Closed, Answer::Confirmed]);

            assert_eq!(installed.check(check).await, Ok(CheckEnd::Installed));
            assert_eq!(installed.titles(), [READY; 2]);
        }
    }

    #[tokio::test]
    async fn keeps_the_app_when_the_release_is_gone_at_the_answer() {
        let stand_in = serve_update_once("0.0.1", SignedApp::read().signature).await;
        let installed = InstalledApp::new(stand_in.port(), &[Answer::Confirmed, Answer::Confirmed]);

        assert_eq!(
            installed.check(Check::Automatic).await,
            Ok(CheckEnd::Newest)
        );
        assert_eq!(installed.titles(), [READY, UP_TO_DATE]);
        assert_eq!(installed.read(), "old\n");
    }

    #[tokio::test]
    async fn loads_the_file_again_when_the_release_has_another_one_at_the_answer() {
        let stand_in = serve_update_once("99.1.0", SignedApp::read().signature).await;
        let installed = InstalledApp::new(stand_in.port(), &[Answer::Confirmed, Answer::Confirmed]);

        // The stand-in has one signed file, and it is not the one of 99.1.0.
        assert_eq!(
            installed.check(Check::Automatic).await,
            Err(UpdateError::BadSignature)
        );
        assert_eq!(installed.read(), "old\n");
    }

    #[tokio::test]
    async fn answers_the_person_when_there_is_no_newer_version() {
        let stand_in = serve_update("0.0.1", SignedApp::read().archive()).await;
        let installed = InstalledApp::new(stand_in.port(), &[Answer::Confirmed]);

        assert_eq!(
            installed.check(Check::Automatic).await,
            Ok(CheckEnd::Newest)
        );
        assert_eq!(installed.titles(), Vec::<String>::new());

        assert_eq!(installed.check(Check::Asked).await, Ok(CheckEnd::Newest));
        assert_eq!(installed.titles(), [UP_TO_DATE]);
        assert_eq!(stand_in.requests().len(), 2);
    }

    #[tokio::test]
    async fn refuses_a_file_that_its_key_did_not_sign_for_the_version() {
        let app = SignedApp::read();

        for (version, signature, file) in [
            ("99.0.0", &app.signature, app.changed_archive()),
            // The real file of 99.0.0 under the number of a later version.
            ("99.1.0", &app.signature, app.archive()),
            ("99.0.0", &app.unversioned_signature, app.archive()),
        ] {
            let signature = signature.clone();

            let stand_in = StandIn::start(move |request| {
                if is_for_manifest(request) {
                    write_manifest(version, &signature, request)
                } else {
                    write_file(&file)
                }
            })
            .await;

            let installed = InstalledApp::new(stand_in.port(), &[Answer::Confirmed]);

            assert_eq!(
                installed.check(Check::Asked).await,
                Err(UpdateError::BadSignature),
                "{version}"
            );
            assert_eq!(installed.read(), "old\n");
        }
    }

    #[tokio::test]
    async fn tells_once_in_each_version_of_a_fault_that_lasts() {
        let stand_in = serve_update("99.0.0", SignedApp::read().changed_archive()).await;

        for (applications, error, name, title) in [
            (
                "/",
                UpdateError::BadSignature,
                "badSignature",
                "The update is not safe to install",
            ),
            (
                "/Applications",
                UpdateError::NotInApplications,
                "notInApplications",
                "Move Soba to the Applications folder",
            ),
        ] {
            let installed = InstalledApp::new(
                stand_in.port(),
                &[Answer::Closed, Answer::Confirmed, Answer::Confirmed],
            );

            let check = || {
                let installation = Installation {
                    applications: PathBuf::from(applications),
                    ..installed.installation()
                };

                installed.check_at(installation, Check::Automatic)
            };

            // The first sheet closed with its window, so the person did not read it.
            for shown in [1, 2, 2] {
                let end = check().await;

                assert_eq!(end.as_ref(), Err(&error));
                assert_eq!(installed.titles(), vec![title; shown]);
            }

            installed
                .app
                .store(TOLD_FILE)
                .expect("opens the file")
                .set(name, "0.0.1");

            let end = check().await;

            assert_eq!(end.as_ref(), Err(&error));
            assert_eq!(installed.titles(), [title; 3]);
        }
    }

    #[tokio::test]
    async fn stays_quiet_about_a_missing_network_unless_the_person_asks() {
        let listener = TcpListener::bind("127.0.0.1:0")
            .await
            .expect("binds a port");
        let port = listener.local_addr().expect("reads the port").port();

        drop(listener);

        let installed = InstalledApp::new(port, &[Answer::Confirmed]);

        for (check, shown) in [(Check::Automatic, 0), (Check::Asked, 1)] {
            assert_eq!(installed.check(check).await, Err(UpdateError::Unreachable));
            assert_eq!(installed.titles().len(), shown);
        }
    }

    #[tokio::test]
    async fn tells_a_server_that_fails_from_a_network_that_breaks_off() {
        for (status, body) in [
            ("404 Not Found", ""),
            ("200 OK", "<html>"),
            ("200 OK", "{}"),
        ] {
            let failing = StandIn::start(move |_| write_answer(status, body)).await;
            let installed = InstalledApp::new(failing.port(), &[]);

            assert_eq!(
                installed.check(Check::Automatic).await,
                Err(UpdateError::ServerFailed),
                "{status} {body}"
            );
        }

        let manifest = StandIn::start(|_| break_off(r#"{"version":"#)).await;
        let signature = SignedApp::read().signature;

        let file = StandIn::start(move |request| {
            if is_for_manifest(request) {
                write_manifest("99.0.0", &signature, request)
            } else {
                break_off("half a file").into_bytes()
            }
        })
        .await;

        for breaking in [manifest, file] {
            let installed = InstalledApp::new(breaking.port(), &[]);

            assert_eq!(
                installed.check(Check::Automatic).await,
                Err(UpdateError::Unreachable)
            );
        }
    }

    #[tokio::test]
    async fn stops_a_download_that_is_too_large_or_too_slow() {
        let large = serve_update("99.0.0", SignedApp::read().archive()).await;
        let bytes = SignedApp::read().archive().len();
        let time = Duration::from_secs(3);
        let installed = InstalledApp::new(large.port(), &[]);

        let exact = installed.download(DownloadLimits { bytes, time }).await;

        let larger = installed
            .download(DownloadLimits {
                bytes: bytes - 1,
                time,
            })
            .await;

        assert_eq!(exact.map(|file| file.len()), Ok(bytes));
        assert_eq!(larger, Err(UpdateError::ServerFailed));

        let silent = StandIn::start_slow(|_| "").await;
        let signature = SignedApp::read().signature;
        let port = silent.port();

        let manifest = StandIn::start(move |_| {
            write_manifest("99.0.0", &signature, &format!("host: 127.0.0.1:{port}"))
        })
        .await;

        let slow = InstalledApp::new(manifest.port(), &[]);

        let limits = DownloadLimits {
            bytes,
            time: Duration::from_millis(200),
        };

        assert_eq!(
            end_soon(slow.download(limits)).await,
            Err(UpdateError::Unreachable)
        );
    }

    #[test]
    fn names_the_new_place_of_the_app_when_an_install_did_not_put_it_back() {
        let kept = "/Applications/Soba (previous version).app";
        let error = UpdateError::from_install(Error::PreviousAppNotRestored(PathBuf::from(kept)));
        let app = TestApp::start(&[]);
        let text = describe_error(&error, app.handle().package_info()).text;

        assert!(text.contains(kept), "{text}");
        assert!(!text.contains("You keep"), "{text}");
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
            let installation = Installation {
                executable: PathBuf::from(path),
                ..Installation::find()
            };

            assert_eq!(installation.is_in_applications(), is_in, "{path}");
        }
    }

    #[test]
    fn has_no_updates_without_their_address() {
        assert!(!has_address(TestApp::start(&[]).handle()));
        assert!(has_address(InstalledApp::new(1, &[]).app.handle()));
    }
}
