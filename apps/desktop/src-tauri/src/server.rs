use serde::{Deserialize, Serialize};
use tauri::Url;
use uuid::Uuid;

/// The longest name that the app takes, from the person or from a server.
const LONGEST_NAME: usize = 40;

/// A place that serves boards: the server of a team, or a board that runs on this Mac.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Server {
    /// Names the window of the server and its web data. It is random. A server that comes back after its removal
    /// gets a new one, because the rights of the earlier window stay in memory.
    pub id: Uuid,
    pub address: Url,
    access: Option<Access>,
    /// The name that the person gave, on this Mac only.
    pub own_name: Option<String>,
    /// The name that the team gave. The server tells it after the first sign-in, and until then nothing proves that
    /// it is one of Soba.
    pub team_name: Option<String>,
    /// The app deletes what belongs to it, and the person no longer sees it.
    #[serde(default)]
    pub is_removed: bool,
    /// The command that starts a server on this Mac. The start page shows it when none answers.
    #[serde(skip)]
    pub start_command: Option<String>,
}

/// The Cloudflare Access application in front of a server.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Access {
    /// The host of the team's sign-in page.
    pub team_host: String,
    /// The `aud` claim of each token that Access writes for the application.
    pub audience: String,
}

impl Server {
    pub fn new(address: Url, access: Option<Access>) -> Self {
        Self {
            id: Uuid::new_v4(),
            address,
            access,
            own_name: None,
            team_name: None,
            is_removed: false,
            start_command: None,
        }
    }

    pub fn name(&self) -> String {
        self.own_name.clone().unwrap_or_else(|| self.default_name())
    }

    /// The name without one of the person.
    pub fn default_name(&self) -> String {
        self.team_name
            .clone()
            .unwrap_or_else(|| write_host(&self.address))
    }

    /// Gives the server another name on this Mac. Without one, it has the name of the team again.
    pub fn rename(&mut self, name: &str) {
        self.own_name = read_name(name).filter(|name| *name != self.default_name());
    }

    /// Whether it is the board of this Mac, which the app has from the start.
    pub const fn is_this_mac(&self) -> bool {
        self.start_command.is_some()
    }

    /// A server without TLS has none, because a token would travel in the open.
    pub fn access(&self) -> Option<&Access> {
        self.access
            .as_ref()
            .filter(|_| self.address.scheme() == "https")
    }

    pub fn change_access(&mut self, access: Access) {
        self.access = Some(access);
    }

    pub fn board_origin(&self) -> Option<String> {
        find_board_origin(&self.address)
    }

    pub fn pages_address(&self) -> Option<Url> {
        find_pages_address(&self.address)
    }

    /// Whether the URL is on the origin of the boards.
    pub fn serves_board(&self, url: &Url) -> bool {
        url.origin() == self.address.origin()
    }

    /// Whether the URL is the address of a board. The origin has other addresses too, such as those of its API.
    pub fn is_board(&self, url: &Url) -> bool {
        self.serves_board(url) && url.path() == self.address.path()
    }

    /// Whether the URL is on the origin of the product pages.
    pub fn serves_page(&self, url: &Url) -> bool {
        self.pages_address()
            .is_some_and(|pages| pages.origin() == url.origin())
    }

    /// Whether the URL is on the sign-in page of the server's team. Anybody can make another team.
    pub fn signs_in_at(&self, url: &Url) -> bool {
        let host = self.access().map(|access| access.team_host.as_str());

        url.scheme() == "https" && host.is_some() && url.host_str() == host
    }
}

/// Reads the address that a person typed or copied, and keeps its origin alone. A person writes no `https://`.
pub fn read_address(text: &str) -> Option<Url> {
    let text = text.trim();

    let address: Url = if text.contains("://") {
        text.parse().ok()?
    } else {
        format!("https://{text}").parse().ok()?
    };

    let has_account = !address.username().is_empty() || address.password().is_some();

    if address.scheme() != "https" || has_account {
        return None;
    }

    find_board_origin(&address)?.parse().ok()
}

/// The origin of the boards, when the address names one host alone. The rights of a page take a pattern, and the
/// parser of an address lets a `*` pass. The settings of a team have the same rule.
fn find_board_origin(address: &Url) -> Option<String> {
    let host = address.host_str()?;

    let is_plain = host.split('.').all(|label| {
        !label.is_empty()
            && label
                .bytes()
                .all(|letter| letter.is_ascii_alphanumeric() || letter == b'-')
    });

    let is_allowed = match address.scheme() {
        "https" => is_plain,
        "http" => matches!(host, "127.0.0.1" | "localhost"),
        _ => false,
    };

    is_allowed.then(|| address.origin().ascii_serialization())
}

/// The origin of the product pages, which each board shows in its frames.
pub fn find_pages_address(address: &Url) -> Option<Url> {
    let mut pages = address.clone();
    let host = format!("pages.{}", address.host_str()?);

    pages.set_host(Some(&host)).ok()?;

    Some(pages)
}

/// The host of an address, with the port when it has one of its own.
fn write_host(address: &Url) -> String {
    let host = address.host_str().unwrap_or_default();

    address
        .port()
        .map_or_else(|| host.to_owned(), |port| format!("{host}:{port}"))
}

/// Reads a name for the list, or nothing when no letter is left. A server can send any text.
pub fn read_name(text: &str) -> Option<String> {
    let visible: String = text
        .chars()
        .filter(|letter| !letter.is_control() && !is_invisible(*letter))
        .collect();

    let name: String = visible.trim().chars().take(LONGEST_NAME).collect();

    (!name.is_empty()).then_some(name)
}

/// Whether a sign has no picture of its own, or changes the direction of the text around it. A name with one could look
/// like another name.
const fn is_invisible(letter: char) -> bool {
    matches!(
        letter,
        '\u{ad}'
            | '\u{200b}'..='\u{200f}'
            | '\u{2028}'..='\u{202e}'
            | '\u{2060}'..='\u{2069}'
            | '\u{feff}'
    )
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::path::Path;

    use serde::Deserialize;
    use tauri::Url;

    use super::{Server, find_board_origin, read_address, read_name};

    /// The test of `packages/config` checks its own rule with the same file.
    #[derive(Deserialize)]
    struct Addresses {
        allowed: Vec<String>,
        refused: Vec<String>,
    }

    fn read_addresses() -> Addresses {
        let path = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../../packages/config/src/server-addresses.fixture.json");

        let text = fs::read_to_string(path).expect("reads the addresses");

        serde_json::from_str(&text).expect("parses the addresses")
    }

    fn parse(address: &str) -> Url {
        address.parse().expect("parses the address")
    }

    #[test]
    fn has_an_origin_only_for_an_address_that_names_one_host() {
        let Addresses { allowed, refused } = read_addresses();

        for address in allowed {
            assert_eq!(find_board_origin(&parse(&address)), Some(address));
        }

        for address in refused {
            assert_eq!(
                address.parse().ok().as_ref().and_then(find_board_origin),
                None,
                "{address}"
            );
        }
    }

    #[test]
    fn reads_the_address_that_a_person_types_or_copies() {
        for text in [
            "design.example.com",
            "  Design.Example.com/ ",
            "https://design.example.com",
            "https://design.example.com/?board=main&state=empty#note",
        ] {
            assert_eq!(
                read_address(text),
                Some(parse("https://design.example.com")),
                "{text}"
            );
        }
    }

    #[test]
    fn reads_no_address_that_is_not_one_host_with_tls() {
        for text in [
            "",
            "the server of our team",
            "http://design.example.com",
            "http://localhost:6013",
            "file:///etc/hosts",
            "https://alice@design.example.com",
            "https://alice:secret@design.example.com",
            "*.example.com",
        ] {
            assert_eq!(read_address(text), None, "{text}");
        }
    }

    #[test]
    fn knows_the_address_of_a_board_from_every_other_one() {
        let server = Server::new(parse("https://design.example.com"), None);

        for url in [
            "https://design.example.com/",
            "https://design.example.com/?board=cards#screen=Cart&state=Empty",
        ] {
            assert!(server.is_board(&parse(url)), "{url}");
        }

        for url in [
            "about:blank",
            "blob:https://design.example.com/0b1f",
            "https://design.example.com/api/server",
            "https://design.example.com/cdn-cgi/access/logout",
            "https://pages.design.example.com/",
            "https://pages.design.example.com/shop/iframe.html?id=shop-products--all-products#product",
        ] {
            assert!(!server.is_board(&parse(url)), "{url}");
        }
    }

    #[test]
    fn has_the_name_of_the_person_then_of_the_team_then_its_host() {
        let mut server = Server::new(parse("https://design.example.com:8443"), None);

        assert_eq!(server.name(), "design.example.com:8443");

        server.team_name = Some("Acme".to_owned());

        for (name, shown) in [("Mine", "Mine"), ("  ", "Acme")] {
            server.rename(name);

            assert_eq!(server.name(), shown);
        }
    }

    #[test]
    fn keeps_a_name_short_and_on_one_line() {
        assert_eq!(read_name(" Acme\n design "), Some("Acme design".to_owned()));
        assert_eq!(read_name(&"é".repeat(100)), Some("é".repeat(40)));
        assert_eq!(read_name(" \n "), None);
    }

    #[test]
    fn takes_no_sign_that_makes_a_name_look_like_another_one() {
        assert_eq!(
            read_name("\u{202e}Acme\u{ad} \u{2066}design\u{2069}\u{200b}"),
            Some("Acme design".to_owned())
        );

        for sign in [
            '\u{ad}', '\u{200b}', '\u{200f}', '\u{2028}', '\u{202e}', '\u{2060}', '\u{2069}',
            '\u{feff}',
        ] {
            assert_eq!(read_name(&format!(" {sign} ")), None, "{sign:?}");
        }

        assert_eq!(read_name("Çığ 設計"), Some("Çığ 設計".to_owned()));
    }
}
