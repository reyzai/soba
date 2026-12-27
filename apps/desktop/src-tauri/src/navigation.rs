use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, MutexGuard, PoisonError};

use tauri::Url;

use crate::server::Server;

/// What happens with a navigation, in the terms of `WKNavigationActionPolicy`.
#[derive(Debug, PartialEq, Eq)]
pub enum NavigationPolicy {
    Allow,
    Cancel,
    /// Access wants a sign-in. Google refuses one in a web view, so it goes to the default browser.
    SignIn,
}

/// The navigation that the person asked for last. An earlier one that still waits for its server
/// ends without an effect.
#[derive(Default)]
pub struct OngoingNavigation(AtomicU64);

impl OngoingNavigation {
    /// Starts a navigation in place of the ongoing one, and gives its ID.
    pub fn start(&self) -> u64 {
        self.0.fetch_add(1, Ordering::SeqCst) + 1
    }

    pub fn id(&self) -> u64 {
        self.0.load(Ordering::SeqCst)
    }
}

/// How far the window of a board is. The web view does not tell which frame navigates, but before the
/// commit there is no frame.
#[derive(Clone, Copy, PartialEq, Eq)]
enum BoardPage {
    /// The hidden window waits for the page.
    Loading,
    /// The page is there, and the window still hidden. `WebKit` calls that a committed navigation.
    Committed,
    Shown,
}

/// The page of each board window, by the label of the window. A window that closes has none.
#[derive(Default)]
pub struct BoardPages(Mutex<HashMap<String, BoardPage>>);

impl BoardPages {
    pub fn load(&self, label: &str) {
        self.lock().insert(label.to_owned(), BoardPage::Loading);
    }

    pub fn commit(&self, label: &str) {
        if let Some(page @ BoardPage::Loading) = self.lock().get_mut(label) {
            *page = BoardPage::Committed;
        }
    }

    pub fn show(&self, label: &str) {
        if let Some(page) = self.lock().get_mut(label) {
            *page = BoardPage::Shown;
        }
    }

    pub fn close(&self, label: &str) {
        self.lock().remove(label);
    }

    pub fn is_open(&self, label: &str) -> bool {
        self.lock().contains_key(label)
    }

    /// Whether the window has a page, and so can have frames.
    pub fn is_committed(&self, label: &str) -> bool {
        self.lock()
            .get(label)
            .is_some_and(|page| *page != BoardPage::Loading)
    }

    pub fn is_shown(&self, label: &str) -> bool {
        self.lock().get(label) == Some(&BoardPage::Shown)
    }

    fn lock(&self) -> MutexGuard<'_, HashMap<String, BoardPage>> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

/// Decides a navigation of any frame in the window of a server. A cancelled one opens nothing, because a
/// page can start it with no press of the person.
pub fn decide_policy(url: &Url, server: &Server) -> NavigationPolicy {
    if url.scheme() == "about" || server.serves_board(url) || server.serves_page(url) {
        NavigationPolicy::Allow
    } else if server.signs_in_at(url) {
        NavigationPolicy::SignIn
    } else {
        NavigationPolicy::Cancel
    }
}

/// Whether the URL is on the start page. `Url::origin` gives each `tauri:` URL an origin of its own, so it
/// cannot compare them.
pub fn is_start_page(url: &Url, start_page: &Url) -> bool {
    url.scheme() == start_page.scheme()
        && url.host_str() == start_page.host_str()
        && url.port_or_known_default() == start_page.port_or_known_default()
}

#[cfg(test)]
mod tests {
    use serde_json::json;
    use tauri::Url;

    use super::{NavigationPolicy, decide_policy, is_start_page};
    use crate::server::Server;
    use crate::stand_in::StandIn;

    fn parse(url: &str) -> Url {
        url.parse().expect("parses the URL")
    }

    fn decide(url: &str) -> NavigationPolicy {
        let server: Server = serde_json::from_value(json!({
            "name": "Team",
            "address": "https://design.example.com",
            "access": { "teamHost": "team.cloudflareaccess.com", "audience": "a" },
        }))
        .expect("reads the server");

        decide_policy(&parse(url), &server)
    }

    #[test]
    fn allows_the_boards_and_their_pages() {
        for url in [
            "https://design.example.com/?board=main#screen=Home",
            "https://pages.design.example.com/app/iframe.html",
            "about:blank",
            "about:srcdoc",
            "blob:https://pages.design.example.com/0b1f",
        ] {
            assert_eq!(decide(url), NavigationPolicy::Allow, "{url}");
        }

        assert_eq!(
            decide_policy(
                &parse("http://127.0.0.1:6013/"),
                &StandIn::name_server(6013)
            ),
            NavigationPolicy::Allow
        );
    }

    #[test]
    fn cancels_every_other_origin() {
        for url in [
            "tauri://localhost/index.html",
            "http://localhost:6013/",
            "http://pages.localhost:6013/app/iframe.html",
            "https://other-team.example.com/",
            "https://example.com/",
            "https://design.example.com.evil.test/",
            "https://evil.design.example.com/",
            "https://pages.pages.design.example.com/",
            "http://design.example.com/",
            "https://design.example.com:8443/",
            "http://localhost:6014/",
            "blob:https://example.com/0b1f",
            "data:text/html,hello",
            "file:///etc/hosts",
            "cloudflareaccess.com:443",
        ] {
            assert_eq!(decide(url), NavigationPolicy::Cancel, "{url}");
        }
    }

    #[test]
    fn signs_in_only_at_the_team_of_the_server() {
        assert_eq!(
            decide("https://team.cloudflareaccess.com/cdn-cgi/access/login/design"),
            NavigationPolicy::SignIn
        );

        for url in [
            "https://another-team.cloudflareaccess.com/cdn-cgi/access/login/design",
            "https://evil.team.cloudflareaccess.com/",
            "https://team.cloudflareaccess.com.evil.test/",
            "http://team.cloudflareaccess.com/",
        ] {
            assert_eq!(decide(url), NavigationPolicy::Cancel, "{url}");
        }
    }

    #[test]
    fn knows_the_start_page_from_each_other_page() {
        let start_page = parse("tauri://localhost");

        assert!(is_start_page(
            &parse("tauri://localhost/index.html"),
            &start_page
        ));

        for url in [
            "about:blank",
            "https://design.example.com/",
            "http://localhost/",
            "tauri://evil/",
        ] {
            assert!(!is_start_page(&parse(url), &start_page), "{url}");
        }
    }
}
