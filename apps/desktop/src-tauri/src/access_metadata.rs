//! What Cloudflare Access says about the application in front of a host: its team and its audience tag.
//!
//! Access answers before the sign-in, and signs the answer with a key of the team. The redirect to the
//! sign-in page names both values too, but nobody signs it, so a false server could name another team there.

use std::time::{SystemTime, UNIX_EPOCH};

use jsonwebtoken::dangerous::insecure_decode_claims;
use jsonwebtoken::jwk::JwkSet;
use jsonwebtoken::{Algorithm, DecodingKey, Validation, decode, decode_header};
use reqwest::Client;
use serde::Deserialize;
use tauri::Url;

use crate::open_error::OpenError;
use crate::server::{Access, find_pages_address};
use crate::server_check::{build_client, is_fault, read_body};

const TEAM_DOMAIN: &str = ".cloudflareaccess.com";

/// Access signs a new answer for each request. A short age keeps an earlier owner's answer from a host that went to
/// another one, and still lets a Mac pass whose clock is a few minutes wrong.
const MAX_AGE_SECONDS: u64 = 10 * 60;
const CLOCK_SKEW_SECONDS: u64 = 5 * 60;

#[derive(Debug, PartialEq, Eq)]
pub enum MetadataError {
    /// The answer is not one that Access made for this host.
    Invalid,
    NotProtected,
    Unreachable,
}

#[derive(Deserialize)]
struct Claims {
    aud: String,
    auth_domain: String,
    /// The host that the app asked. It ties the answer to the address.
    hostname: String,
    /// The second since 1970 in which Access wrote the answer.
    iat: u64,
    #[serde(rename = "type")]
    kind: String,
}

/// Gives the application of the host when it still belongs to the team that the app knows. A team can make its
/// application again, which gives it another audience. A host can also go to another owner, and a sign-in or a
/// token there would name the person to a stranger.
pub fn confirm_access(
    answer: Result<Access, MetadataError>,
    known: &Access,
) -> Result<Access, OpenError> {
    match answer {
        Ok(access) if access.team_host == known.team_host => Ok(access),
        Ok(Access { team_host, .. }) => {
            log::error!("The server now has the team {team_host}");

            Err(OpenError::TeamChanged { team_host })
        }
        Err(MetadataError::Unreachable) => Err(OpenError::Unreachable),
        Err(error) => {
            log::error!("Access did not prove the application of the server: {error:?}");

            Err(OpenError::NotProtected)
        }
    }
}

/// Reads the application that protects the boards at an address and their pages.
pub async fn read(address: Url) -> Result<Access, MetadataError> {
    let pages = find_pages_address(&address).ok_or(MetadataError::Invalid)?;
    let client = build_client().map_err(|_| MetadataError::Unreachable)?;

    let (board, pages) = tokio::join!(read_host(&client, &address), read_host(&client, &pages));

    find_common(board, pages)
}

/// The application of both hosts.
///
/// # Errors
///
/// Fails when the two hosts do not have the same one. Another website has no host for the pages, so the error
/// of the boards says more.
fn find_common(
    board: Result<Access, MetadataError>,
    pages: Result<Access, MetadataError>,
) -> Result<Access, MetadataError> {
    let board = board?;

    if board != pages? {
        return Err(MetadataError::Invalid);
    }

    Ok(board)
}

async fn read_host(client: &Client, address: &Url) -> Result<Access, MetadataError> {
    let host = address.host_str().ok_or(MetadataError::Invalid)?;
    let token = fetch_metadata(client, address).await?;
    let team_host = read_team_host(&token)?;
    let keys = fetch_keys(client, &format!("https://{team_host}/cdn-cgi/access/certs")).await?;

    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|_| MetadataError::Invalid)?;

    read_signed_claims(&token, &keys)
        .and_then(|claims| find_access(claims, host, now.as_secs()))
        .ok_or(MetadataError::Invalid)
}

/// Asks as `cloudflared` does. Access answers this request itself, so it does not reach the server behind it.
async fn fetch_metadata(client: &Client, address: &Url) -> Result<String, MetadataError> {
    let answer = client
        .head(address.clone())
        .header("cf-access-metadata-request", "true")
        .send()
        .await
        .map_err(|_| MetadataError::Unreachable)?;

    // Cloudflare can fail or limit the requests before Access answers.
    let missing = if is_fault(answer.status()) {
        MetadataError::Unreachable
    } else {
        MetadataError::NotProtected
    };

    answer
        .headers()
        .get("cf-access-metadata")
        .and_then(|token| token.to_str().ok())
        .map(str::to_owned)
        .ok_or(missing)
}

async fn fetch_keys(client: &Client, address: &str) -> Result<JwkSet, MetadataError> {
    let answer = client
        .get(address)
        .send()
        .await
        .map_err(|_| MetadataError::Unreachable)?;

    // The host is one of Access, so an answer with no keys is a fault of Cloudflare.
    read_body(answer)
        .await
        .ok()
        .flatten()
        .and_then(|keys| serde_json::from_slice(&keys).ok())
        .ok_or(MetadataError::Unreachable)
}

/// The team whose keys can prove the answer. Nothing is proved yet.
fn read_team_host(token: &str) -> Result<String, MetadataError> {
    insecure_decode_claims::<Claims>(token)
        .map(|claims| claims.auth_domain)
        .ok()
        .filter(|host| is_team_host(host))
        .ok_or(MetadataError::Invalid)
}

/// Whether the host is one of Access, so nobody else can give the keys.
fn is_team_host(host: &str) -> bool {
    host.strip_suffix(TEAM_DOMAIN).is_some_and(|name| {
        !name.is_empty()
            && name
                .chars()
                .all(|letter| letter.is_ascii_alphanumeric() || letter == '-')
    })
}

/// Reads the claims when a key of the team signed them.
fn read_signed_claims(token: &str, keys: &JwkSet) -> Option<Claims> {
    let key = keys.find(&decode_header(token).ok()?.kid?)?;
    let mut validation = Validation::new(Algorithm::RS256);

    // The answer has no end. Its age counts in place of one.
    validation.required_spec_claims.clear();
    validation.validate_exp = false;
    validation.validate_aud = false;

    decode(token, &DecodingKey::from_jwk(key).ok()?, &validation)
        .ok()
        .map(|token| token.claims)
}

/// Reads the application out of the claims, when they are about this host and not old.
fn find_access(claims: Claims, host: &str, now: u64) -> Option<Access> {
    let is_recent = claims.iat >= now - MAX_AGE_SECONDS && claims.iat <= now + CLOCK_SKEW_SECONDS;

    let is_for_host = claims.kind == "match" && claims.hostname == host;

    if !is_recent || !is_for_host || claims.aud.is_empty() || !is_team_host(&claims.auth_domain) {
        return None;
    }

    Some(Access {
        team_host: claims.auth_domain,
        audience: claims.aud,
    })
}

#[cfg(test)]
mod tests {
    use base64::Engine;
    use base64::prelude::BASE64_URL_SAFE_NO_PAD;
    use jsonwebtoken::jwk::{Jwk, JwkSet};
    use jsonwebtoken::{Algorithm, EncodingKey, Header, encode};
    use security_framework::key::{GenerateKeyOptions, KeyType, SecKey};
    use serde_json::{Value, json};

    use super::{
        MetadataError, confirm_access, fetch_keys, fetch_metadata, find_access, find_common,
        read_signed_claims, read_team_host,
    };
    use crate::open_error::OpenError;
    use crate::server::Access;
    use crate::server_check::build_client;
    use crate::stand_in::{StandIn, write_answer};

    const HOST: &str = "design.example.com";
    const NOW: u64 = 1_800_000_000;
    const MINUTE: u64 = 60;

    /// The signing key of a team.
    struct Team {
        key: EncodingKey,
        id: &'static str,
    }

    impl Team {
        fn new(id: &'static str) -> Self {
            let mut options = GenerateKeyOptions::default();

            options.set_key_type(KeyType::rsa()).set_size_in_bits(2048);

            let key = SecKey::new(&options).expect("makes a key");
            let der = key.external_representation().expect("reads the key");

            Self {
                key: EncodingKey::from_rsa_der(&der),
                id,
            }
        }

        fn publish_keys(&self) -> JwkSet {
            let mut key = Jwk::from_encoding_key(&self.key, Algorithm::RS256).expect("reads");

            key.common.key_id = Some(self.id.to_owned());

            JwkSet { keys: vec![key] }
        }

        fn sign(&self, claims: &Value) -> String {
            let mut header = Header::new(Algorithm::RS256);

            header.kid = Some(self.id.to_owned());

            encode(&header, claims, &self.key).expect("signs")
        }
    }

    fn verify(token: &str, keys: &JwkSet) -> Option<Access> {
        find_access(read_signed_claims(token, keys)?, HOST, NOW)
    }

    fn name(team_host: &str, audience: &str) -> Access {
        Access {
            team_host: team_host.to_owned(),
            audience: audience.to_owned(),
        }
    }

    fn write_claims() -> Value {
        json!({
            "app_hostname": HOST,
            "aud": "the-audience-of-the-team",
            "auth_domain": "acme.cloudflareaccess.com",
            "hostname": HOST,
            "iat": NOW,
            "type": "match",
        })
    }

    fn change_claim(name: &str, value: Value) -> Value {
        let mut claims = write_claims();

        claims[name] = value;

        claims
    }

    #[test]
    fn reads_the_team_and_the_audience_that_the_team_signed() {
        let team = Team::new("one");
        let access = Access {
            team_host: "acme.cloudflareaccess.com".to_owned(),
            audience: "the-audience-of-the-team".to_owned(),
        };

        for written in [NOW, NOW - 10 * MINUTE, NOW + 5 * MINUTE] {
            let token = team.sign(&change_claim("iat", json!(written)));

            assert_eq!(
                verify(&token, &team.publish_keys()).as_ref(),
                Some(&access),
                "{written}"
            );
        }
    }

    #[test]
    fn refuses_each_claim_that_does_not_fit() {
        let team = Team::new("one");

        for (name, value) in [
            ("hostname", json!("design.other.com")),
            ("type", json!("no_match")),
            ("aud", json!("")),
            ("iat", json!(NOW - 10 * MINUTE - 1)),
            ("iat", json!(NOW + 5 * MINUTE + 1)),
            ("iat", Value::Null),
            ("auth_domain", json!("acme.evil.test")),
            ("auth_domain", json!("cloudflareaccess.com")),
            ("auth_domain", json!(".cloudflareaccess.com")),
            ("auth_domain", json!("acme.cloudflareaccess.com.evil.test")),
            ("auth_domain", json!("evil.test/.cloudflareaccess.com")),
            ("auth_domain", json!("evil.acme.cloudflareaccess.com")),
        ] {
            let token = team.sign(&change_claim(name, value.clone()));

            assert_eq!(
                verify(&token, &team.publish_keys()),
                None,
                "{name}: {value}"
            );
        }
    }

    #[test]
    fn asks_no_host_but_one_of_access_for_the_keys() {
        let team = Team::new("one");
        let read =
            |host: &str| read_team_host(&team.sign(&change_claim("auth_domain", json!(host))));

        assert_eq!(
            read("acme.cloudflareaccess.com"),
            Ok("acme.cloudflareaccess.com".to_owned())
        );

        for host in [
            "acme.evil.test",
            "localhost:8080",
            "evil.test/.cloudflareaccess.com",
            "evil.test#.cloudflareaccess.com",
        ] {
            assert_eq!(read(host), Err(MetadataError::Invalid), "{host}");
        }
    }

    #[test]
    fn takes_the_boards_and_their_pages_of_one_application_alone() {
        let board = || name("acme.cloudflareaccess.com", "one");

        assert_eq!(find_common(Ok(board()), Ok(board())), Ok(board()));

        for pages in [
            Ok(name("acme.cloudflareaccess.com", "two")),
            Ok(name("other.cloudflareaccess.com", "one")),
            Err(MetadataError::Invalid),
        ] {
            assert_eq!(find_common(Ok(board()), pages), Err(MetadataError::Invalid));
        }

        assert_eq!(
            find_common(
                Err(MetadataError::NotProtected),
                Err(MetadataError::Unreachable)
            ),
            Err(MetadataError::NotProtected)
        );
    }

    #[test]
    fn goes_on_only_with_the_team_that_it_knows() {
        let known = name("acme.cloudflareaccess.com", "one");
        let confirm = |answer| confirm_access(answer, &known);

        for audience in ["one", "two"] {
            let access = name("acme.cloudflareaccess.com", audience);

            assert_eq!(confirm(Ok(access.clone())), Ok(access));
        }

        assert_eq!(
            confirm(Ok(name("other.cloudflareaccess.com", "one"))),
            Err(OpenError::TeamChanged {
                team_host: "other.cloudflareaccess.com".to_owned()
            })
        );

        for error in [MetadataError::Invalid, MetadataError::NotProtected] {
            assert_eq!(confirm(Err(error)), Err(OpenError::NotProtected));
        }

        assert_eq!(
            confirm(Err(MetadataError::Unreachable)),
            Err(OpenError::Unreachable)
        );
    }

    #[test]
    fn refuses_an_answer_that_the_team_did_not_sign() {
        let team = Team::new("one");
        let stranger = Team::new("one");
        let keys = team.publish_keys();
        let signed = team.sign(&write_claims());
        let signature = signed.rsplit('.').next().expect("has a signature");
        let payload = BASE64_URL_SAFE_NO_PAD.encode(write_claims().to_string());

        let write_header = |header: Value| BASE64_URL_SAFE_NO_PAD.encode(header.to_string());
        let unsigned = write_header(json!({ "alg": "none", "kid": "one", "typ": "JWT" }));
        let changed = write_header(json!({ "alg": "RS256", "kid": "one", "typ": "JOSE" }));

        // With this algorithm, a public key would be the secret.
        let mut symmetric = Header::new(Algorithm::HS256);
        symmetric.kid = Some("one".to_owned());
        let secret = EncodingKey::from_secret(b"public").expect("takes the secret");
        let symmetric = encode(&symmetric, &write_claims(), &secret).expect("signs");

        for token in [
            stranger.sign(&write_claims()),
            Team::new("two").sign(&write_claims()),
            format!("{unsigned}.{payload}."),
            format!("{changed}.{payload}.{signature}"),
            symmetric,
            "no token".to_owned(),
        ] {
            assert_eq!(verify(&token, &keys), None, "{token}");
        }
    }

    #[tokio::test]
    async fn asks_for_the_signed_answer_and_follows_no_redirect() {
        let protected =
            StandIn::start(|_| write_answer("200 OK\r\ncf-access-metadata: the.signed.answer", ""))
                .await;
        let open = StandIn::start(|_| write_answer("302 Found\r\nlocation: /login", "")).await;
        let client = build_client().expect("builds the client");

        assert_eq!(
            fetch_metadata(&client, &protected.server().address).await,
            Ok("the.signed.answer".to_owned())
        );
        assert_eq!(
            fetch_metadata(&client, &open.server().address).await,
            Err(MetadataError::NotProtected)
        );
        assert_eq!(
            fetch_metadata(&client, &StandIn::name_server(1).address).await,
            Err(MetadataError::Unreachable)
        );

        let requests = protected.requests();

        assert!(requests[0].starts_with("HEAD / "));
        assert!(requests[0].contains("cf-access-metadata-request: true"));
        assert_eq!(open.requests().len(), 1);
    }

    #[tokio::test]
    async fn does_not_take_a_fault_of_cloudflare_for_a_host_without_access() {
        let client = build_client().expect("builds the client");

        for status in ["429 Too Many Requests", "503 Service Unavailable"] {
            let failing = StandIn::start(move |_| write_answer(status, "")).await;

            assert_eq!(
                fetch_metadata(&client, &failing.server().address).await,
                Err(MetadataError::Unreachable),
                "{status}"
            );
        }

        let page = StandIn::start(|_| write_answer("200 OK", "<!doctype html>")).await;

        assert_eq!(
            fetch_keys(&client, page.server().address.as_str()).await,
            Err(MetadataError::Unreachable)
        );
    }
}
