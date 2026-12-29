use std::time::{SystemTime, UNIX_EPOCH};

use base64::Engine;
use base64::prelude::BASE64_URL_SAFE_NO_PAD;
use serde::Deserialize;

use crate::server::Server;

/// A token of Cloudflare Access. It has no `Debug`, so no log line can hold it.
#[derive(PartialEq, Eq)]
pub struct AccessToken(String);

#[derive(Deserialize)]
struct Claims {
    aud: Audience,
    /// The second since 1970 in which the token ends.
    exp: u64,
    /// The ID that Access gives each email address of the team. A token of a service has an empty one.
    sub: Option<String>,
}

#[derive(Deserialize)]
#[serde(untagged)]
enum Audience {
    One(String),
    Several(Vec<String>),
}

impl AccessToken {
    /// Takes a JSON Web Token. `cloudflared` can print a sentence in its place.
    pub fn parse(text: &str) -> Option<Self> {
        let is_token = text.split('.').count() == 3 && !text.contains(char::is_whitespace);

        is_token.then(|| Self(text.to_owned()))
    }

    /// Gives the text of the token to a request or a cookie, and there is no other way to it. Only a
    /// server that Access protects gets it, only the server that the token was made for, and only until
    /// the token ends.
    pub fn expose(&self, server: &Server) -> Option<&str> {
        let audience = &server.access()?.audience;
        let Claims { aud, exp, .. } = self.read_claims()?;
        let now = SystemTime::now().duration_since(UNIX_EPOCH).ok()?;

        let is_made_for_server = match aud {
            Audience::One(name) => name == *audience,
            Audience::Several(names) => names.contains(audience),
        };

        (is_made_for_server && now.as_secs() < exp).then_some(self.0.as_str())
    }

    /// Whether both tokens name the same person, also after their end. A token that names nobody has no same person.
    pub fn has_same_person(&self, other: &Self) -> bool {
        let person = self.read_person();

        person.is_some() && person == other.read_person()
    }

    fn read_person(&self) -> Option<String> {
        self.read_claims()?.sub.filter(|person| !person.is_empty())
    }

    fn read_claims(&self) -> Option<Claims> {
        let payload = self.0.split('.').nth(1)?;
        let payload = BASE64_URL_SAFE_NO_PAD.decode(payload).ok()?;

        serde_json::from_slice(&payload).ok()
    }
}

#[cfg(test)]
pub mod tests {
    use base64::Engine;
    use base64::prelude::BASE64_URL_SAFE_NO_PAD;
    use serde_json::{Value, json};

    use super::AccessToken;
    use crate::server::{Access, Server};

    pub const AUDIENCE: &str = "the-audience-of-the-team";

    const YEAR_2100: u64 = 4_102_444_800;

    pub fn write_token(audience: &Value) -> String {
        write_claims(&json!({ "aud": audience, "exp": YEAR_2100 }))
    }

    /// Writes a token that names a person by the ID that Access gave them, or names nobody.
    pub fn write_token_of(person: Option<&str>) -> String {
        write_claims(&json!({ "aud": AUDIENCE, "exp": YEAR_2100, "sub": person }))
    }

    fn write_claims(claims: &Value) -> String {
        let payload = BASE64_URL_SAFE_NO_PAD.encode(claims.to_string());

        format!("header.{payload}.signature")
    }

    pub fn protect(address: &str) -> Server {
        let access = Access {
            team_host: "team.cloudflareaccess.com".to_owned(),
            audience: AUDIENCE.to_owned(),
        };

        Server::new(address.parse().expect("parses the address"), Some(access))
    }

    fn parse(audience: &Value) -> AccessToken {
        AccessToken::parse(&write_token(audience)).expect("parses the token")
    }

    #[test]
    fn reaches_the_server_that_it_was_made_for() {
        let server = protect("https://design.example.com");

        for audience in [json!(AUDIENCE), json!(["another", AUDIENCE])] {
            let text = write_token(&audience);

            assert_eq!(parse(&audience).expose(&server), Some(text.as_str()));
        }
    }

    #[test]
    fn reaches_no_server_without_tls() {
        let token = parse(&json!(AUDIENCE));

        for address in ["http://localhost:6013", "http://design.example.com"] {
            assert_eq!(token.expose(&protect(address)), None, "{address}");
        }
    }

    #[test]
    fn reaches_no_server_without_access() {
        let address = "https://design.example.com".parse();
        let server = Server::new(address.expect("parses the address"), None);

        assert_eq!(parse(&json!(AUDIENCE)).expose(&server), None);
    }

    #[test]
    fn reaches_no_server_when_it_was_made_for_another_one() {
        let server = protect("https://design.example.com");

        assert_eq!(parse(&json!("another")).expose(&server), None);
        assert_eq!(parse(&json!(["another"])).expose(&server), None);

        let unreadable = AccessToken::parse("a.valid.token").expect("parses the token");

        assert_eq!(unreadable.expose(&server), None);
    }

    #[test]
    fn reaches_no_server_after_its_end() {
        let ended = json!({ "aud": AUDIENCE, "exp": 1_700_000_000 });
        let endless = json!({ "aud": AUDIENCE });

        for claims in [ended, endless] {
            let token = AccessToken::parse(&write_claims(&claims)).expect("parses the token");

            assert_eq!(token.expose(&protect("https://design.example.com")), None);
        }
    }

    #[test]
    fn is_no_sentence_of_cloudflared() {
        assert!(AccessToken::parse("Unable to find token for provided application.").is_none());
        assert!(AccessToken::parse("").is_none());
    }
}
