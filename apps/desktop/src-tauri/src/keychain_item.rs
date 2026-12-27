use security_framework::passwords::{
    delete_generic_password, get_generic_password, set_generic_password,
};
use tauri::{AppHandle, Runtime};

use crate::access_token::AccessToken;
use crate::server::Server;

/// The code of the Security framework for an item that is not there, `errSecItemNotFound`.
const ITEM_NOT_FOUND: i32 = -25300;

type KeychainResult<Value> = security_framework::base::Result<Value>;

/// The item in the person's Keychain that holds the token of one server.
///
/// macOS can ask the person before a call ends, so each call runs on a thread that may wait.
#[derive(Clone)]
pub struct KeychainItem {
    service: String,
    account: String,
}

impl KeychainItem {
    pub fn new<R: Runtime>(app: &AppHandle<R>, server: &Server) -> Self {
        Self {
            service: app.config().identifier.clone(),
            account: server.address.origin().ascii_serialization(),
        }
    }

    pub async fn read(&self) -> Option<AccessToken> {
        let read = self
            .run(|Self { service, account }| get_generic_password(&service, &account))
            .await;

        match read {
            Ok(Some(token)) => AccessToken::parse(std::str::from_utf8(&token).ok()?),
            Ok(None) => None,
            Err(error) => {
                log::warn!("The Keychain did not give the sign-in: {error}");

                None
            }
        }
    }

    /// Saves the token in place of an earlier one.
    pub async fn write(&self, token: &str) -> tauri::Result<()> {
        let token = token.to_owned();

        self.run(move |Self { service, account }| {
            set_generic_password(&service, &account, token.as_bytes())
        })
        .await?;

        Ok(())
    }

    pub async fn delete(&self) -> tauri::Result<()> {
        self.run(|Self { service, account }| delete_generic_password(&service, &account))
            .await?;

        Ok(())
    }

    /// Answers with nothing when the item is not there.
    async fn run<Value: Send + 'static>(
        &self,
        call: impl FnOnce(Self) -> KeychainResult<Value> + Send + 'static,
    ) -> tauri::Result<Option<Value>> {
        let item = self.clone();

        match tauri::async_runtime::spawn_blocking(move || call(item)).await? {
            Ok(value) => Ok(Some(value)),
            Err(error) if error.code() == ITEM_NOT_FOUND => Ok(None),
            Err(error) => Err(tauri::Error::Anyhow(error.into())),
        }
    }
}

#[cfg(test)]
pub mod tests {
    use serde_json::json;
    use tauri::async_runtime::block_on;

    use super::KeychainItem;
    use crate::access_token::tests::{AUDIENCE, protect, write_token};
    use crate::server::Server;
    use crate::test_app::TestApp;

    /// An item under the name of the test's own app. It leaves the Keychain with its value.
    pub struct TestItem(pub KeychainItem);

    impl TestItem {
        pub fn new(app: &TestApp, server: &Server) -> Self {
            Self(KeychainItem::new(app.handle(), server))
        }

        /// Saves a valid token, as after a sign-in.
        pub async fn save_token(&self) {
            self.0
                .write(&write_token(&json!(AUDIENCE)))
                .await
                .expect("saves the token");
        }
    }

    impl Drop for TestItem {
        fn drop(&mut self) {
            let item = self.0.clone();

            std::thread::spawn(move || block_on(item.delete()))
                .join()
                .expect("ends")
                .expect("deletes the item");
        }
    }

    #[tokio::test]
    async fn keeps_the_token_of_the_last_sign_in_until_it_is_deleted() {
        let server = protect("https://design.example.com");
        let app = TestApp::start(&[&server]);
        let item = TestItem::new(&app, &server);

        assert!(item.0.read().await.is_none());

        let last = write_token(&json!([AUDIENCE, "last"]));

        for token in [&write_token(&json!(AUDIENCE)), &last] {
            item.0.write(token).await.expect("saves the token");
        }

        let token = item.0.read().await.expect("reads the token");

        assert_eq!(token.expose(&server), Some(last.as_str()));

        item.0.delete().await.expect("deletes the token");

        assert!(item.0.read().await.is_none());
    }

    #[tokio::test]
    async fn holds_one_token_for_each_server() {
        let server = protect("https://design.example.com");
        let other = protect("https://board.example.com");
        let app = TestApp::start(&[&server, &other]);
        let item = TestItem::new(&app, &server);

        item.0
            .write(&write_token(&json!(AUDIENCE)))
            .await
            .expect("saves the token");

        assert!(
            KeychainItem::new(app.handle(), &other)
                .read()
                .await
                .is_none()
        );
    }
}
