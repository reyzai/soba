use serde::{Deserialize, Serialize};
use tauri::{Manager, Runtime, Url};

/// A place that serves boards: the hosted one, or a board that runs on this Mac.
#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Server {
    pub name: String,
    #[cfg_attr(test, ts(type = "string"))]
    pub address: Url,
    /// The command that starts a server on this Mac. The start page shows it when none answers.
    pub start_command: Option<String>,
    #[serde(skip_serializing)]
    #[cfg_attr(test, ts(skip))]
    access: Option<Access>,
}

/// The Cloudflare Access application in front of a server.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Access {
    /// The host of the team's sign-in page.
    pub team_host: String,
    /// The `aud` claim of each token that Access writes for the application.
    pub audience: String,
}

impl Server {
    /// A server without TLS has none, because a token would travel in the open.
    pub fn access(&self) -> Option<&Access> {
        self.access
            .as_ref()
            .filter(|_| self.address.scheme() == "https")
    }

    /// The origin of the boards, when it names one host alone. The rights of a page take a pattern, and the
    /// parser of an address lets a `*` pass. The settings of a team have the same rule.
    pub fn board_origin(&self) -> Option<String> {
        let host = self.address.host_str()?;

        let is_plain = host.split('.').all(|label| {
            !label.is_empty()
                && label
                    .bytes()
                    .all(|letter| letter.is_ascii_alphanumeric() || letter == b'-')
        });

        let is_allowed = match self.address.scheme() {
            "https" => is_plain,
            "http" => matches!(host, "127.0.0.1" | "localhost"),
            _ => false,
        };

        is_allowed.then(|| self.address.origin().ascii_serialization())
    }

    /// The origin of the product pages, which each board shows in its frames.
    pub fn pages_address(&self) -> Option<Url> {
        let mut address = self.address.clone();
        let host = format!("pages.{}", self.address.host_str()?);

        address.set_host(Some(&host)).ok()?;

        Some(address)
    }

    /// Whether the URL is on the origin of the boards.
    pub fn serves_board(&self, url: &Url) -> bool {
        url.origin() == self.address.origin()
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

#[derive(Clone, Debug, Default, Deserialize)]
pub struct Servers {
    servers: Vec<Server>,
}

impl Servers {
    /// Reads the section `plugins.boards`, which the settings of the team fill at the build.
    pub fn read<R: Runtime>(app: &impl Manager<R>) -> serde_json::Result<Self> {
        let section = app.config().plugins.0.get("boards");

        section.map_or_else(
            || Ok(Self::default()),
            |section| serde_json::from_value(section.clone()),
        )
    }

    pub fn list(&self) -> &[Server] {
        &self.servers
    }

    pub fn find(&self, address: &Url) -> Option<&Server> {
        self.servers
            .iter()
            .find(|server| server.address == *address)
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::{Server, Servers};
    use crate::test_app::read_team_section;

    fn find_origin(address: &str) -> Option<String> {
        let server: Server = serde_json::from_value(json!({ "name": "Team", "address": address }))
            .expect("reads the server");

        server.board_origin()
    }

    #[test]
    fn has_an_origin_only_for_an_address_that_names_one_host() {
        for origin in [
            "https://design.example.com",
            "https://design-2.example.com:8443",
            "http://localhost:6013",
            "http://127.0.0.1:6013",
        ] {
            assert_eq!(find_origin(origin).as_deref(), Some(origin));
        }

        for address in [
            "https://*.example.com",
            "https://*",
            "https://design*.example.com",
            "https://(.*).example.com",
            "https://{design.}?example.com",
            "https://design+.example.com",
            "https://[::1]",
            "http://*.localhost:6013",
            "http://design.example.com",
            "file:///etc/hosts",
            "tauri://localhost",
        ] {
            assert_eq!(find_origin(address), None, "{address}");
        }
    }

    #[test]
    fn reads_the_servers_that_the_settings_of_a_team_give() {
        let servers: Servers =
            serde_json::from_value(read_team_section()).expect("reads the servers");

        let read: Vec<_> = servers
            .list()
            .iter()
            .map(|server| {
                let access = server
                    .access()
                    .map(|access| (access.team_host.as_str(), access.audience.as_str()));

                (
                    server.name.as_str(),
                    server.start_command.as_deref(),
                    access,
                )
            })
            .collect();

        let access = ("acme.cloudflareaccess.com", "0123456789abcdef");

        assert_eq!(
            read,
            [
                ("Shop design", None, Some(access)),
                ("This Mac", Some("bun run start"), None),
            ]
        );
    }
}
