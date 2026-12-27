//! The ID of each server, which names its window and the web data of that window.
//!
//! An ID is random. A server that comes back after a removal gets another one, because the rights of a window
//! last until the app ends.

use std::collections::HashMap;

use tauri::{AppHandle, Runtime, Url};
use tauri_plugin_store::StoreExt;
use uuid::Uuid;

use crate::server::{Server, Servers};

const FILE: &str = "servers.json";
const KEY: &str = "ids";

pub struct ServerIds(HashMap<Url, Uuid>);

impl ServerIds {
    /// Reads the IDs of the earlier starts, and gives one to each new server.
    pub fn read<R: Runtime>(
        app: &AppHandle<R>,
        servers: &Servers,
    ) -> tauri_plugin_store::Result<Self> {
        let store = app.store(FILE)?;

        let mut ids: HashMap<Url, Uuid> = store
            .get(KEY)
            .and_then(|ids| serde_json::from_value(ids).ok())
            .unwrap_or_default();

        for server in servers.list() {
            ids.entry(server.address.clone())
                .or_insert_with(Uuid::new_v4);
        }

        store.set(KEY, serde_json::to_value(&ids)?);
        store.save()?;

        Ok(Self(ids))
    }

    pub fn find(&self, server: &Server) -> Option<Uuid> {
        self.0.get(&server.address).copied()
    }
}

#[cfg(test)]
mod tests {
    use tauri::Manager;

    use super::ServerIds;
    use crate::stand_in::StandIn;
    use crate::test_app::TestApp;

    #[test]
    fn keeps_one_id_per_server_over_the_starts() {
        let servers = [1, 2].map(StandIn::name_server);
        let app = TestApp::start(&servers.each_ref());

        let read = |app: &TestApp| {
            servers
                .each_ref()
                .map(|server| app.handle().state::<ServerIds>().find(server))
        };

        let ids = read(&app);

        assert!(ids[0].is_some());
        assert_ne!(ids[0], ids[1]);
        assert_eq!(read(&app.restart()), ids);
    }
}
