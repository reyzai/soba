use tauri::Url;
use uuid::Uuid;

/// The key of one window, for the addresses that its board opens to ask the app for something. `WebKit` opens a window
/// only after a press of the person, and counts the press itself, so an address that arrives with this key had one. A
/// page in a frame can open a window too, but `WebKit` does not tell who asked, and only the script in the board knows
/// the key.
pub struct BoardKey(Uuid);

impl BoardKey {
    pub fn new() -> Self {
        Self(Uuid::new_v4())
    }

    /// The address with the key. No app of macOS may open its scheme, so the default browser must never get it.
    pub fn write_address(&self, scheme: &str) -> String {
        format!("{scheme}:?key={}", self.0)
    }

    pub fn is_in(&self, url: &Url, scheme: &str) -> bool {
        url.scheme() == scheme
            && read_value(url, "key").is_some_and(|key| key == self.0.to_string())
    }
}

/// A value that the script of the board added to the address.
pub fn read_value(url: &Url, name: &str) -> Option<String> {
    url.query_pairs()
        .find(|(key, _)| key == name)
        .map(|(_, value)| value.into_owned())
}
