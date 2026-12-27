//! The servers that the person sees, in the order of the person. They stand in a file of the app.

use std::sync::{Mutex, MutexGuard, PoisonError};

use serde::Deserialize;
use serde_json::Value;
use tauri::{AppHandle, Runtime, Url};
use tauri_plugin_store::StoreExt;
use uuid::Uuid;

use crate::server::Server;
use crate::{app_menu, window};

const FILE: &str = "servers.json";
const KEY: &str = "servers";

/// The section `plugins.boards`, which the settings of the team fill at the build.
#[derive(Default, Deserialize)]
#[serde(rename_all = "camelCase")]
struct BoardSection {
    this_mac: Option<ThisMac>,
}

/// The board that runs on this Mac.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ThisMac {
    address: Url,
    name: String,
    start_command: String,
}

/// Each server, also one whose removal did not end.
#[derive(Clone)]
pub struct ServerList(Vec<Server>);

pub struct Servers(Mutex<ServerList>);

type StoreResult<Value> = tauri_plugin_store::Result<Value>;

impl ServerList {
    /// Adds a server at the end, but in front of the board of this Mac when that one is the last.
    pub fn add(&mut self, server: Server) {
        let is_this_mac_last = self.0.last().is_some_and(Server::is_this_mac);

        self.0
            .insert(self.0.len() - usize::from(is_this_mac_last), server);
    }

    pub fn edit(&mut self, id: Uuid, edit: impl FnOnce(&mut Server)) {
        if let Some(server) = self.0.iter_mut().find(|server| server.id == id) {
            edit(server);
        }
    }

    /// Moves a server to a place among the ones that the person sees.
    pub fn move_to(&mut self, id: Uuid, place: usize) {
        let Some(from) = self.0.iter().position(|server| server.id == id) else {
            return;
        };

        let server = self.0.remove(from);

        let to = self
            .0
            .iter()
            .enumerate()
            .filter(|(_, server)| !server.is_removed)
            .map(|(index, _)| index)
            .nth(place)
            .unwrap_or(self.0.len());

        self.0.insert(to, server);
    }

    pub fn delete(&mut self, id: Uuid) {
        self.0.retain(|server| server.id != id);
    }
}

impl Servers {
    /// Reads the saved servers. The board of this Mac is always one of them, and is the last one at first.
    pub fn read<R: Runtime>(app: &AppHandle<R>) -> StoreResult<Self> {
        let mut servers = read_saved(app)?;

        let section: BoardSection = app.config().plugins.0.get("boards").map_or_else(
            || Ok(BoardSection::default()),
            |section| serde_json::from_value(section.clone()),
        )?;

        if let Some(this_mac) = section.this_mac {
            add_this_mac(&mut servers, this_mac);
        }

        write(app, &servers)?;

        Ok(Self(Mutex::new(ServerList(servers))))
    }

    pub fn list(&self) -> Vec<Server> {
        self.lock()
            .0
            .iter()
            .filter(|server| !server.is_removed)
            .cloned()
            .collect()
    }

    pub fn find(&self, address: &Url) -> Option<Server> {
        self.list()
            .into_iter()
            .find(|server| server.address == *address)
    }

    /// The servers whose removal did not end.
    pub fn list_removed(&self) -> Vec<Server> {
        self.lock()
            .0
            .iter()
            .filter(|server| server.is_removed)
            .cloned()
            .collect()
    }

    /// Changes the list and its file, or neither of them. The menu bar and the windows follow.
    pub fn change<R: Runtime>(
        &self,
        app: &AppHandle<R>,
        change: impl FnOnce(&mut ServerList),
    ) -> StoreResult<()> {
        let mut servers = self.lock();
        let mut changed = servers.clone();

        change(&mut changed);
        write(app, &changed.0)?;
        *servers = changed;
        drop(servers);

        let shown = self.list();

        app_menu::list_servers(app, &shown);
        window::fit_start(app, shown.len());
        window::write_titles(app);

        Ok(())
    }

    fn lock(&self) -> MutexGuard<'_, ServerList> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

/// Reads each entry by itself, so a broken one does not take the others away.
fn read_saved<R: Runtime>(app: &AppHandle<R>) -> StoreResult<Vec<Server>> {
    let saved = app.store(FILE)?.get(KEY);
    let entries = saved.as_ref().and_then(Value::as_array);

    Ok(entries
        .into_iter()
        .flatten()
        .filter_map(|entry| read_entry(entry.clone()))
        .collect())
}

fn read_entry(entry: Value) -> Option<Server> {
    let server: Server = serde_json::from_value(entry)
        .inspect_err(|error| log::error!("The app cannot read a saved server: {error}"))
        .ok()?;

    if server.board_origin().is_none() {
        log::error!("A saved server does not name one host: {}", server.address);

        return None;
    }

    Some(server)
}

fn add_this_mac(servers: &mut Vec<Server>, this_mac: ThisMac) {
    let index = servers
        .iter()
        .position(|server| server.address == this_mac.address)
        .unwrap_or_else(|| {
            servers.push(Server::new(this_mac.address, None));

            servers.len() - 1
        });

    servers[index].team_name = Some(this_mac.name);
    servers[index].start_command = Some(this_mac.start_command);
}

fn write<R: Runtime>(app: &AppHandle<R>, servers: &[Server]) -> StoreResult<()> {
    let store = app.store(FILE)?;

    store.set(KEY, serde_json::to_value(servers)?);

    store.save()
}

#[cfg(test)]
mod tests {
    use serde_json::json;
    use tauri::Manager;

    use super::Servers;
    use crate::server::Server;
    use crate::stand_in::StandIn;
    use crate::test_app::{TestApp, read_team_section};

    fn list<Item>(app: &TestApp, read: impl Fn(&Server) -> Item) -> Vec<Item> {
        let servers = app.handle().state::<Servers>().list();

        servers.iter().map(read).collect()
    }

    #[test]
    fn has_the_board_of_this_mac_from_the_first_start() {
        let app = TestApp::start_with(&json!([]), &read_team_section());

        let this_mac = list(&app, |server| {
            (
                server.name(),
                server.start_command.clone(),
                server.access().is_some(),
            )
        });

        let command = Some("bun run start".to_owned());

        assert_eq!(this_mac, [("This Mac".to_owned(), command, false)]);
    }

    #[test]
    fn keeps_the_servers_their_names_and_their_order_over_the_starts() {
        let [first, second, third] = [1, 2, 3].map(StandIn::name_server);
        let app = TestApp::start(&[&first, &second]);
        let servers = app.handle().state::<Servers>();

        servers
            .change(app.handle(), |servers| {
                servers.add(third.clone());
                servers.edit(first.id, |server| {
                    server.team_name = Some("Acme".to_owned());
                });
                servers.edit(second.id, |server| server.rename(" Our design "));
                servers.move_to(third.id, 0);
            })
            .expect("changes the servers");

        let names = ["127.0.0.1:3", "Acme", "Our design"];

        assert_eq!(list(&app, Server::name), names);

        let app = app.restart();

        assert_eq!(list(&app, Server::name), names);
        assert_eq!(
            list(&app, |server| server.id),
            [third.id, first.id, second.id]
        );
    }

    #[test]
    fn puts_a_new_server_in_front_of_this_mac() {
        let app = TestApp::start_with(&json!([]), &read_team_section());
        let servers = app.handle().state::<Servers>();

        servers
            .change(app.handle(), |servers| {
                for port in [1, 2] {
                    servers.add(StandIn::name_server(port));
                }
            })
            .expect("adds the servers");

        assert_eq!(
            list(&app, Server::name),
            ["127.0.0.1:1", "127.0.0.1:2", "This Mac"]
        );
    }

    #[test]
    fn moves_a_server_to_the_place_that_the_person_sees() {
        let [removed, first, second, third] = [1, 2, 3, 4].map(StandIn::name_server);
        let app = TestApp::start(&[&removed, &first, &second, &third]);

        app.handle()
            .state::<Servers>()
            .change(app.handle(), |servers| {
                servers.edit(removed.id, |server| server.is_removed = true);
                servers.move_to(third.id, 1);
            })
            .expect("moves the server");

        assert_eq!(
            list(&app, |server| server.id),
            [first.id, third.id, second.id]
        );
    }

    #[test]
    fn starts_without_a_saved_server_that_it_cannot_take() {
        let good = StandIn::name_server(1);
        let mut pattern = serde_json::to_value(&good).expect("writes the server");

        pattern["address"] = json!("https://*.example.com");

        let saved = json!([pattern, { "address": "https://design.example.com" }, good]);
        let app = TestApp::start_with(&saved, &json!({}));

        assert_eq!(list(&app, Server::name), ["127.0.0.1:1"]);
    }
}
