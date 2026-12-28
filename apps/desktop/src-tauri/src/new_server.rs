//! A server that a person adds: the check of its address, and its name after the first sign-in.

use std::sync::{Mutex, PoisonError};

use serde::Serialize;
use tauri::{AppHandle, Manager, Runtime, Url};
use uuid::Uuid;

use crate::access_metadata::MetadataError;
use crate::access_token::AccessToken;
use crate::open_error::OpenError;
use crate::server::{Access, Server, read_address};
use crate::server_check::{self, NameError};
use crate::server_list::Servers;
use crate::{credentials, removal, window};

/// The server that the person sees before the press on Add. The page gives its address alone back, so the team is
/// the one that Access proved.
#[derive(Default)]
pub struct CheckedServer(Mutex<Option<Server>>);

/// The server that the last press on Add made, until it answers for the first time. The app can take back this one
/// alone.
#[derive(Default)]
pub struct NewServer(Mutex<Option<Uuid>>);

/// What the app found at an address. The page has a sentence for each.
#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub enum AddressCheck {
    InvalidAddress,
    /// Access protects the host, but not as it protects a server of Soba.
    InvalidSignIn,
    Known {
        #[cfg_attr(test, ts(type = "string"))]
        address: Url,
    },
    New {
        #[cfg_attr(test, ts(type = "string"))]
        address: Url,
        team_host: String,
    },
    NotProtected,
    Unreachable {
        #[cfg_attr(test, ts(type = "string"))]
        address: Url,
    },
}

/// Checks the address that a person typed. It adds nothing, and asks for no sign-in.
pub async fn check<R: Runtime, Answer: Future<Output = Result<Access, MetadataError>>>(
    app: &AppHandle<R>,
    text: &str,
    read_access: impl FnOnce(Url) -> Answer,
) -> AddressCheck {
    let Some(address) = read_address(text) else {
        return AddressCheck::InvalidAddress;
    };

    if app.state::<Servers>().find(&address).is_some() {
        return AddressCheck::Known { address };
    }

    match read_access(address.clone()).await {
        Ok(access) => {
            let team_host = access.team_host.clone();

            app.state::<CheckedServer>()
                .save(Server::new(address.clone(), Some(access)));

            AddressCheck::New { address, team_host }
        }
        Err(MetadataError::Invalid) => AddressCheck::InvalidSignIn,
        Err(MetadataError::NotProtected) => AddressCheck::NotProtected,
        Err(MetadataError::Unreachable) => AddressCheck::Unreachable { address },
    }
}

impl CheckedServer {
    fn save(&self, server: Server) {
        *self.0.lock().unwrap_or_else(PoisonError::into_inner) = Some(server);
    }

    fn take(&self, address: &Url) -> Option<Server> {
        self.0
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .take_if(|server| server.address == *address)
    }
}

impl NewServer {
    fn save(&self, id: Uuid) {
        *self.0.lock().unwrap_or_else(PoisonError::into_inner) = Some(id);
    }

    /// Answers with `true` once for the server that the last press on Add made.
    fn take(&self, id: Uuid) -> bool {
        self.0
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .take_if(|new| *new == id)
            .is_some()
    }
}

/// Adds the server that the last check found at the address. After a failure, the person can press again.
pub fn add<R: Runtime>(app: &AppHandle<R>, address: &Url) -> tauri::Result<()> {
    let Some(server) = app.state::<CheckedServer>().take(address) else {
        return Ok(());
    };

    window::grant_board_permissions(app, &server)?;

    app.state::<Servers>()
        .change(app, |servers| servers.add(server.clone()))
        .inspect_err(|_| app.state::<CheckedServer>().save(server.clone()))?;

    app.state::<NewServer>().save(server.id);

    Ok(())
}

/// Reads the name of a server after a sign-in. A new server that is a website of something else goes out of the
/// list again. One that the person had before stays, because its fault can pass.
///
/// # Errors
///
/// `NotSoba` for such a website. It also fails when the app has no token for the server.
pub async fn confirm<R: Runtime>(app: &AppHandle<R>, server: &Server) -> Result<(), OpenError> {
    let saved = credentials::read(app, server).await?;
    let is_new = app.state::<NewServer>().take(server.id);
    let token = saved.as_ref().map(|saved| &saved.token);
    let named = update_name(app, server, token).await;

    if !is_new || named != Err(NameError::NotSoba) {
        return Ok(());
    }

    if let Err(error) = removal::start(app, server).await {
        log::error!("The app did not remove the website: {error}");
    }

    removal::finish_all(app).await;

    Err(OpenError::NotSoba)
}

/// Asks a server for the name that its team gave it, and saves the name.
async fn update_name<R: Runtime>(
    app: &AppHandle<R>,
    server: &Server,
    token: Option<&AccessToken>,
) -> Result<(), NameError> {
    let name = server_check::read_name(server, token)
        .await
        .inspect_err(|error| log::warn!("The server gave no name: {error:?}"))?;

    save_name(app, server, name);

    Ok(())
}

/// Saves the name that the team gave to a server. The board of this Mac keeps its own, from the settings of the app.
pub fn save_name<R: Runtime>(app: &AppHandle<R>, server: &Server, name: String) {
    if server.is_this_mac() || server.team_name.as_ref() == Some(&name) {
        return;
    }

    let saved = app.state::<Servers>().change(app, |servers| {
        servers.edit(server.id, |server| server.team_name = Some(name));
    });

    if let Err(error) = saved {
        log::error!("The app did not save the name of the server: {error}");
    }
}

#[cfg(test)]
mod tests {
    use std::future::ready;
    use std::sync::Arc;
    use std::sync::atomic::{AtomicBool, Ordering};

    use tauri::{Manager, Url};

    use super::{AddressCheck, CheckedServer, add, check, confirm};
    use crate::access_metadata::MetadataError;
    use crate::access_token::tests::protect;
    use crate::open_error::OpenError;
    use crate::server::{Access, Server};
    use crate::server_list::Servers;
    use crate::stand_in::{StandIn, break_off, write_answer};
    use crate::test_app::TestApp;

    const TEAM_HOST: &str = "acme.cloudflareaccess.com";

    fn parse(address: &str) -> Url {
        address.parse().expect("parses the address")
    }

    fn name_access() -> Access {
        Access {
            team_host: TEAM_HOST.to_owned(),
            audience: "one".to_owned(),
        }
    }

    fn list(app: &TestApp) -> Vec<Server> {
        app.handle().state::<Servers>().list()
    }

    #[tokio::test]
    async fn adds_the_server_that_access_proved_only_after_the_press() {
        let app = TestApp::start(&[]);
        let address = parse("https://design.example.com");

        let found = check(app.handle(), "design.example.com", |asked| {
            assert_eq!(asked, parse("https://design.example.com"));

            ready(Ok(name_access()))
        })
        .await;

        assert_eq!(
            found,
            AddressCheck::New {
                address: address.clone(),
                team_host: TEAM_HOST.to_owned(),
            }
        );
        assert!(list(&app).is_empty());

        add(app.handle(), &parse("https://other.example.com")).expect("adds nothing");
        assert!(list(&app).is_empty());

        // A second press adds no second server.
        for _ in 0..2 {
            add(app.handle(), &address).expect("adds the server");
        }

        let servers = list(&app);

        assert_eq!(servers.len(), 1);
        assert_eq!(servers[0].address, address);
        assert_eq!(servers[0].access(), Some(&name_access()));

        let known = check(app.handle(), "https://design.example.com/", |_| {
            ready(Err(MetadataError::Invalid))
        });

        assert_eq!(known.await, AddressCheck::Known { address });
    }

    #[tokio::test]
    async fn adds_the_server_at_the_next_press_after_a_failed_save() {
        let app = TestApp::start(&[]);
        let address = parse("https://design.example.com");

        check(app.handle(), "design.example.com", |_| {
            ready(Ok(name_access()))
        })
        .await;

        app.lock_data_folder(|| {
            assert!(add(app.handle(), &address).is_err());
        });

        assert!(list(&app).is_empty());

        add(app.handle(), &address).expect("adds the server");

        assert_eq!(list(&app).len(), 1);
    }

    #[tokio::test]
    async fn says_why_an_address_is_no_server() {
        let app = TestApp::start(&[]);
        let address = parse("https://design.example.com");

        for (error, answer) in [
            (MetadataError::Invalid, AddressCheck::InvalidSignIn),
            (MetadataError::NotProtected, AddressCheck::NotProtected),
            (
                MetadataError::Unreachable,
                AddressCheck::Unreachable {
                    address: address.clone(),
                },
            ),
        ] {
            let found = check(app.handle(), "design.example.com", |_| ready(Err(error)));

            assert_eq!(found.await, answer);
            add(app.handle(), &address).expect("adds nothing");
        }

        let invalid = check(app.handle(), "*.example.com", |_| ready(Ok(name_access())));

        assert_eq!(invalid.await, AddressCheck::InvalidAddress);
        assert!(list(&app).is_empty());
    }

    #[tokio::test]
    async fn takes_the_name_that_the_server_gives_after_the_sign_in() {
        let stand_in =
            StandIn::start(|_| write_answer("200 OK", r#"{"name":"Acme","version":"1.0.0"}"#))
                .await;

        let app = TestApp::start(&[&stand_in.server()]);

        assert_eq!(confirm(app.handle(), &stand_in.server()).await, Ok(()));
        assert_eq!(list(&app)[0].name(), "Acme");
        assert!(stand_in.requests()[0].starts_with("GET /api/server "));
    }

    /// Adds a server as the press on Add does. The check of an address takes `https` alone.
    fn add_checked(app: &TestApp, server: Server) {
        let address = server.address.clone();

        app.handle().state::<CheckedServer>().save(server);
        add(app.handle(), &address).expect("adds the server");
    }

    #[tokio::test]
    async fn removes_a_website_that_is_not_soba_right_after_the_first_sign_in() {
        for (status, body) in [("404 Not Found", ""), ("200 OK", "<!doctype html>")] {
            let website = StandIn::start(move |_| write_answer(status, body)).await;
            let app = TestApp::start(&[]);

            add_checked(&app, website.server());

            assert_eq!(
                confirm(app.handle(), &website.server()).await,
                Err(OpenError::NotSoba)
            );
            assert!(list(&app).is_empty());
        }
    }

    #[tokio::test]
    async fn never_removes_a_server_that_the_person_already_had() {
        let is_older = Arc::new(AtomicBool::new(true));
        let still_older = Arc::clone(&is_older);

        let changing = StandIn::start(move |request| {
            if still_older.load(Ordering::Relaxed) && request.starts_with("GET /api/boards ") {
                write_answer("200 OK", r#"{"boards":[{"name":"main"}]}"#)
            } else {
                write_answer("404 Not Found", "")
            }
        })
        .await;

        let app = TestApp::start(&[]);

        add_checked(&app, changing.server());

        for is_soba in [true, false] {
            is_older.store(is_soba, Ordering::Relaxed);

            assert_eq!(confirm(app.handle(), &changing.server()).await, Ok(()));
            assert_eq!(list(&app).len(), 1);
        }

        let website = StandIn::start(|_| write_answer("404 Not Found", "")).await;
        let app = TestApp::start(&[&website.server()]);

        assert_eq!(confirm(app.handle(), &website.server()).await, Ok(()));
        assert_eq!(list(&app).len(), 1);
    }

    #[tokio::test]
    async fn keeps_a_new_server_that_shows_no_sign_of_another_website() {
        let older = |request: &str| {
            if request.starts_with("GET /api/boards ") {
                write_answer("200 OK", r#"{"boards":[{"name":"main"}]}"#)
            } else {
                // Only a success can give the name.
                write_answer("404 Not Found", r#"{"name":"Not Found"}"#)
            }
        };
        let broken_off = |request: &str| {
            if request.starts_with("GET /api/boards ") {
                break_off(r#"{"boards":["#)
            } else {
                write_answer("404 Not Found", "")
            }
        };

        for stand_in in [
            StandIn::start(older).await,
            StandIn::start(broken_off).await,
            StandIn::start(|_| break_off(r#"{"name":"#)).await,
            StandIn::start(|_| write_answer("502 Bad Gateway", "")).await,
        ] {
            let app = TestApp::start(&[]);

            add_checked(&app, stand_in.server());

            assert_eq!(confirm(app.handle(), &stand_in.server()).await, Ok(()));

            let servers = list(&app);

            assert_eq!(servers.len(), 1);
            assert_eq!(servers[0].team_name, None);
        }
    }

    #[tokio::test]
    async fn asks_no_server_for_its_name_without_access() {
        let server = protect("https://localhost:1");
        let app = TestApp::start(&[&server]);

        assert_eq!(
            confirm(app.handle(), &server).await,
            Err(OpenError::Unreachable)
        );
        assert_eq!(list(&app).len(), 1);
    }
}
