use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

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
    /// The page is ready, and the hidden window waits for the place of the open board.
    Finished,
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

    /// Notes the end of a load. Only the first one of a hidden window answers with `true`.
    pub fn finish(&self, label: &str) -> bool {
        let mut pages = self.lock();

        let is_first = matches!(
            pages.get(label),
            Some(BoardPage::Loading | BoardPage::Committed)
        );

        if is_first {
            pages.insert(label.to_owned(), BoardPage::Finished);
        }

        is_first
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

    /// Whether the hidden window waits for the place of the open board.
    pub fn is_waiting(&self, label: &str) -> bool {
        self.lock().get(label) == Some(&BoardPage::Finished)
    }

    pub fn has_finished(&self, label: &str) -> bool {
        self.is_waiting(label) || self.is_shown(label)
    }

    pub fn is_shown(&self, label: &str) -> bool {
        self.lock().get(label) == Some(&BoardPage::Shown)
    }

    fn lock(&self) -> MutexGuard<'_, HashMap<String, BoardPage>> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

/// A page can navigate without end, so what the app does about it starts at most once in this time for each server.
const PAUSE: Duration = Duration::from_secs(10);

/// The last start of one action, for each server.
#[derive(Default)]
pub struct Cooldown(Mutex<HashMap<Url, Instant>>);

impl Cooldown {
    /// Answers with `false` for a pause after each start.
    pub fn start(&self, server: &Server, now: Instant) -> bool {
        let mut starts = self.0.lock().unwrap_or_else(PoisonError::into_inner);

        let may_start = starts
            .get(&server.address)
            .is_none_or(|last| now.duration_since(*last) >= PAUSE);

        if may_start {
            starts.insert(server.address.clone(), now);
        }

        may_start
    }
}

/// Decides a navigation of any frame in the window of a server. A cancelled one opens nothing, because a
/// page can start it with no press of the person. The web view does not say which frame navigates, so a product
/// page may load here in place of the board too. `opening::leave_page` then goes back.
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
    use std::time::{Duration, Instant};

    use tauri::Url;

    use super::{Cooldown, NavigationPolicy, decide_policy, is_start_page};
    use crate::access_token::tests::protect;
    use crate::stand_in::StandIn;

    fn parse(url: &str) -> Url {
        url.parse().expect("parses the URL")
    }

    fn decide(url: &str) -> NavigationPolicy {
        let server = protect("https://design.example.com");

        decide_policy(&parse(url), &server)
    }

    #[test]
    fn answers_a_page_that_keeps_navigating_only_after_a_pause() {
        let cooldown = Cooldown::default();
        let start = Instant::now();
        let [first, second] = [1, 2].map(StandIn::name_server);

        let may_start = [0, 1, 9, 10, 11, 20]
            .map(|second| cooldown.start(&first, start + Duration::from_secs(second)));

        assert_eq!(may_start, [true, false, false, true, false, true]);
        assert!(cooldown.start(&second, start + Duration::from_secs(21)));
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
