use tauri::Url;
use tauri_plugin_opener::open_url;

/// Opens a web or a mail link. A file or an app's own scheme could start a program.
pub fn open(url: &Url) {
    if !is_web_or_mail(url) {
        log::warn!("The app refused a link with the scheme {}", url.scheme());

        return;
    }

    if let Err(error) = open_url(url, None::<&str>) {
        log::warn!("The default browser did not open: {error}");
    }
}

fn is_web_or_mail(url: &Url) -> bool {
    matches!(url.scheme(), "http" | "https" | "mailto")
}

#[cfg(test)]
mod tests {
    use super::is_web_or_mail;

    #[test]
    fn opens_only_web_and_mail_links() {
        for (link, is_opened) in [
            ("https://example.com/", true),
            ("mailto:team@example.com", true),
            ("file:///Applications/Calculator.app", false),
            ("x-apple.systempreferences:", false),
            ("javascript:alert(1)", false),
        ] {
            let url = link.parse().expect("parses the URL");

            assert_eq!(is_web_or_mail(&url), is_opened, "{link}");
        }
    }
}
