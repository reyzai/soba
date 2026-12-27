use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};

use tauri::Url;

use crate::server::Servers;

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

/// Whether the page of the board is there. `WebKit` calls that a committed navigation. The web view does not
/// tell which frame navigates, but before the commit there is no frame.
#[derive(Default)]
pub struct BoardPage(AtomicBool);

impl BoardPage {
    pub fn load(&self) {
        self.0.store(false, Ordering::SeqCst);
    }

    pub fn commit(&self) {
        self.0.store(true, Ordering::SeqCst);
    }

    pub fn is_committed(&self) -> bool {
        self.0.load(Ordering::SeqCst)
    }
}

/// Decides a navigation of any frame. A cancelled one opens nothing, because a page can start it
/// with no press of the person.
pub fn decide_policy(url: &Url, start_page: &Url, servers: &Servers) -> NavigationPolicy {
    let is_own = url.scheme() == "about"
        || is_same_origin(url, start_page)
        || servers
            .list()
            .iter()
            .any(|server| server.serves_board(url) || server.serves_page(url));

    if is_own {
        return NavigationPolicy::Allow;
    }

    if servers.list().iter().any(|server| server.signs_in_at(url)) {
        NavigationPolicy::SignIn
    } else {
        NavigationPolicy::Cancel
    }
}

/// `Url::origin` gives each `tauri:` URL an origin of its own, so it cannot compare them.
fn is_same_origin(url: &Url, start_page: &Url) -> bool {
    url.scheme() == start_page.scheme()
        && url.host_str() == start_page.host_str()
        && url.port_or_known_default() == start_page.port_or_known_default()
}

#[cfg(test)]
mod tests {
    use serde_json::json;
    use tauri::Url;

    use super::{NavigationPolicy, decide_policy};
    use crate::server::Servers;

    fn parse(url: &str) -> Url {
        url.parse().expect("parses the URL")
    }

    fn decide(url: &str) -> NavigationPolicy {
        let servers: Servers = serde_json::from_value(json!({
            "servers": [
                {
                    "name": "Team",
                    "address": "https://design.example.com",
                    "access": { "teamHost": "team.cloudflareaccess.com", "audience": "a" },
                },
                { "name": "This Mac", "address": "http://localhost:6013" },
            ],
        }))
        .expect("reads the servers");

        decide_policy(&parse(url), &parse("tauri://localhost"), &servers)
    }

    #[test]
    fn allows_the_start_page_the_boards_and_their_pages() {
        for url in [
            "tauri://localhost/index.html",
            "https://design.example.com/?board=main#screen=Home",
            "https://pages.design.example.com/app/iframe.html",
            "http://localhost:6013/",
            "http://pages.localhost:6013/app/iframe.html",
            "about:blank",
            "about:srcdoc",
            "blob:https://pages.design.example.com/0b1f",
        ] {
            assert_eq!(decide(url), NavigationPolicy::Allow, "{url}");
        }
    }

    #[test]
    fn cancels_every_other_origin() {
        for url in [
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
    fn signs_in_only_at_the_team_of_a_server() {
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
}
