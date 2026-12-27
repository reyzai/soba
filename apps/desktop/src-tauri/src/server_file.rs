//! The file with the servers. It is the only trace of their tokens and web data, so no list gets lost: a write puts a
//! whole new file in the place of the old one, and a file with a fault stays as a backup.

use std::fs::{self, File};
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::{AppHandle, Manager, Runtime};

use crate::server::Server;

const FILE: &str = "servers.json";

#[derive(Serialize, Deserialize)]
struct Content<Entry> {
    servers: Vec<Entry>,
}

/// Reads each entry by itself, so a broken one does not take the others away.
pub fn read<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<Vec<Server>> {
    let path = find_path(app)?;

    let text = match fs::read(&path) {
        Err(error) if error.kind() == ErrorKind::NotFound => return Ok(Vec::new()),
        text => text?,
    };

    let mut servers = Vec::new();

    let content = serde_json::from_slice::<Content<Value>>(&text)
        .inspect_err(|error| log::error!("The app cannot read the saved servers: {error}"));

    let mut has_fault = content.is_err();

    for entry in content.map_or_else(|_| Vec::new(), |content| content.servers) {
        match read_entry(entry, &servers) {
            Some(server) => servers.push(server),
            None => has_fault = true,
        }
    }

    if has_fault {
        back_up(&path)?;
    }

    Ok(servers)
}

fn read_entry(entry: Value, earlier: &[Server]) -> Option<Server> {
    let mut server: Server = serde_json::from_value(entry)
        .inspect_err(|error| log::error!("The app cannot read a saved server: {error}"))
        .ok()?;

    let Some(address) = server.board_origin().and_then(|origin| origin.parse().ok()) else {
        log::error!("A saved server does not name one host: {}", server.address);

        return None;
    };

    server.address = address;

    // The person can add a server again before its removal ends.
    let is_repeated = earlier.iter().any(|known| {
        known.id == server.id
            || (known.address == server.address && !known.is_removed && !server.is_removed)
    });

    if is_repeated {
        log::error!("A saved server stands twice: {}", server.address);

        return None;
    }

    Some(server)
}

/// Copies the file before the next write takes its place. Each copy has a name of its own.
fn back_up(path: &Path) -> tauri::Result<()> {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default();

    let backup = path.with_extension(format!("backup-{}.json", now.as_millis()));

    fs::copy(path, &backup)?;
    log::error!(
        "The file of the servers had a fault. Its backup is {}",
        backup.display()
    );

    Ok(())
}

/// Writes the file when it changes. After a failure or a stop in the middle, the old one is still there.
pub fn write<R: Runtime>(app: &AppHandle<R>, servers: &[Server]) -> tauri::Result<()> {
    let path = find_path(app)?;
    let next = path.with_extension("next.json");

    let text = serde_json::to_vec_pretty(&Content {
        servers: servers.iter().collect(),
    })?;

    if fs::read(&path).is_ok_and(|saved| saved == text) {
        return Ok(());
    }

    if let Some(folder) = path.parent() {
        fs::create_dir_all(folder)?;
    }

    let mut file = File::create(&next)?;

    file.write_all(&text)?;
    file.sync_all()?;
    fs::rename(next, path)?;

    Ok(())
}

fn find_path<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<PathBuf> {
    Ok(app.path().app_data_dir()?.join(FILE))
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::os::unix::fs::MetadataExt;

    use serde_json::{Value, json};
    use tauri::{Manager, Url};
    use uuid::Uuid;

    use super::{find_path, read};
    use crate::server::Server;
    use crate::server_list::Servers;
    use crate::stand_in::StandIn;
    use crate::test_app::TestApp;

    fn list_ids(app: &TestApp) -> Vec<Uuid> {
        let servers = app.handle().state::<Servers>().list();

        servers.iter().map(|server| server.id).collect()
    }

    fn write_entry(server: &Server) -> Value {
        serde_json::to_value(server).expect("writes the server")
    }

    /// The text of each backup.
    fn read_backups(app: &TestApp) -> Vec<String> {
        let path = find_path(app.handle()).expect("finds the file");
        let folder = fs::read_dir(path.parent().expect("has a folder")).expect("reads the folder");

        folder
            .map(|entry| entry.expect("reads the entry").path())
            .filter(|path| path.to_string_lossy().contains(".backup-"))
            .map(|path| fs::read_to_string(path).expect("reads the backup"))
            .collect()
    }

    #[test]
    fn keeps_a_backup_of_a_file_that_a_stop_cut_off() {
        let app = TestApp::start(&[&StandIn::name_server(1)]);
        let path = find_path(app.handle()).expect("finds the file");
        let whole = fs::read_to_string(&path).expect("reads the file");
        let half = &whole[..whole.len() / 2];

        assert_eq!(read_backups(&app), Vec::<String>::new());
        fs::write(&path, half).expect("cuts the file off");

        let app = app.restart();

        assert_eq!(list_ids(&app), Vec::<Uuid>::new());
        assert_eq!(read_backups(&app), [half]);
    }

    #[test]
    fn leaves_out_an_entry_with_a_fault_and_keeps_a_backup() {
        let good = StandIn::name_server(1);
        let mut pattern = write_entry(&StandIn::name_server(2));
        let mut same_id = write_entry(&StandIn::name_server(3));
        let mut same_address = write_entry(&StandIn::name_server(4));

        pattern["address"] = json!("https://*.example.com");
        same_id["id"] = json!(good.id);
        same_address["address"] = json!(good.address);

        for entry in [
            json!({ "address": "https://design.example.com" }),
            pattern,
            same_id,
            same_address,
        ] {
            let app = TestApp::start_with(&json!([good, entry]), &json!({}));

            assert_eq!(list_ids(&app), [good.id], "{entry}");
            assert_eq!(read_backups(&app).len(), 1, "{entry}");
        }
    }

    #[test]
    fn keeps_a_server_that_came_back_before_its_removal_ended() {
        let again = StandIn::name_server(1);
        let mut removed = StandIn::name_server(2);

        removed.address = again.address.clone();
        removed.is_removed = true;

        let app = TestApp::start(&[&removed, &again]);

        assert_eq!(list_ids(&app), [again.id]);
        assert_eq!(read(app.handle()).expect("reads the file").len(), 2);
        assert_eq!(read_backups(&app), Vec::<String>::new());
    }

    #[test]
    fn reduces_an_address_to_its_origin() {
        let mut server = StandIn::name_server(1);

        server.address = "https://design.example.com/a/page?board=main"
            .parse()
            .expect("parses the address");

        let app = TestApp::start(&[&server]);
        let origin: Url = "https://design.example.com".parse().expect("parses");

        let servers = app.handle().state::<Servers>().list();

        assert_eq!(servers[0].address, origin);
    }

    #[test]
    fn starts_when_it_can_save_no_file() {
        let server = StandIn::name_server(1);
        let app = TestApp::start(&[&server]);
        let path = find_path(app.handle()).expect("finds the file");
        let text = json!({ "servers": [server] }).to_string();

        fs::write(&path, text).expect("writes the file in another form");

        app.lock_data_folder(|| {
            let servers = Servers::read(app.handle()).expect("reads the servers");

            assert_eq!(servers.list().len(), 1);
        });
    }

    #[test]
    fn writes_no_file_when_nothing_changed() {
        let app = TestApp::start(&[&StandIn::name_server(1)]);
        let path = find_path(app.handle()).expect("finds the file");

        // Each write makes a new file.
        let read_id = || fs::metadata(&path).expect("finds the file").ino();
        let id = read_id();

        let _app = app.restart();

        assert_eq!(read_id(), id);
    }

    #[test]
    fn keeps_the_list_and_the_file_when_a_change_cannot_be_saved() {
        let server = StandIn::name_server(1);
        let app = TestApp::start(&[&server]);

        app.lock_data_folder(|| {
            let changed = app
                .handle()
                .state::<Servers>()
                .change(app.handle(), |servers| servers.add(StandIn::name_server(2)));

            assert!(changed.is_err());
        });

        assert_eq!(list_ids(&app), [server.id]);
        assert_eq!(list_ids(&app.restart()), [server.id]);
    }
}
