//! The links `soba://<host>/`, which open a server in the app. Any website can hold one, so a link adds no
//! server, asks no host and signs nobody in.

use std::fs;
use std::path::PathBuf;

use tauri::{AppHandle, Manager, Runtime, Url};

use crate::server::{Server, read_address};
use crate::server_list::Servers;
use crate::start_page::{self, Start};
use crate::{last_view, window};

/// The scheme of `Info.plist`, by which macOS finds the app.
const SCHEME: &str = "soba";

/// The app saves the view of a link. A link of the board is far shorter.
pub const LONGEST_LINK: usize = 4096;

/// The file of a link that came to a copy of the app that has not started. A second copy ends without a start, and
/// leaves its link to the first one.
const WAITING_LINK: &str = "waiting-link.txt";

pub fn save_waiting<R: Runtime>(app: &AppHandle<R>, link: &Url) {
    let saved = find_waiting(app).and_then(|file| {
        if let Some(folder) = file.parent() {
            fs::create_dir_all(folder)?;
        }

        Ok(fs::write(file, link.as_str())?)
    });

    if let Err(error) = saved {
        log::error!("The app lost a link that came before its setup: {error}");
    }
}

pub fn take_waiting<R: Runtime>(app: &AppHandle<R>) -> Option<Url> {
    let file = find_waiting(app).ok()?;
    let link = fs::read_to_string(&file).ok()?;

    if let Err(error) = fs::remove_file(file) {
        log::warn!("The app will open this link once more: {error}");
    }

    link.parse().ok()
}

fn find_waiting<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<PathBuf> {
    Ok(app.path().app_data_dir()?.join(WAITING_LINK))
}

/// Opens the board of a link. For a server that is not in the list, it shows the form of a new one.
pub async fn open<R: Runtime>(app: &AppHandle<R>, link: &Url) -> tauri::Result<()> {
    let Some(view) = read_view(link) else {
        log::warn!("The app refused a link that names no server");
        window::focus(app);

        return Ok(());
    };

    let address = view.join("/").map_err(tauri::Error::InvalidUrl)?;

    let Some(server) = app.state::<Servers>().find(&address) else {
        return start_page::show(app, Start::Invitation(view)).await;
    };

    open_view(app, &server, view).await
}

/// Opens the board of a server at a view, or at its last view when the address names none.
pub async fn open_view<R: Runtime>(
    app: &AppHandle<R>,
    server: &Server,
    view: Url,
) -> tauri::Result<()> {
    // The view of a board that still loads would take the place of this one.
    window::close_loading_boards(app);

    if view != server.address {
        window::open_view(app, server, &view)?;
        last_view::save(app, &server.address, view);
    }

    start_page::open_server(app, &server.address).await
}

/// The web address that a link stands for, or nothing when it is not exactly a host with a view behind it.
fn read_view(link: &Url) -> Option<Url> {
    let has_account = !link.username().is_empty() || link.password().is_some();
    let is_plain = link.port().is_none() && matches!(link.path(), "" | "/") && !has_account;

    if link.scheme() != SCHEME || !is_plain || link.as_str().len() > LONGEST_LINK {
        return None;
    }

    let mut view = read_address(link.host_str()?)?;

    // The parser of a web address reads a host such as `127.1` as an address of a network.
    let domain = view.domain()?;

    if !domain.contains('.') || domain.ends_with(".localhost") {
        return None;
    }

    view.set_query(link.query());
    view.set_fragment(link.fragment());

    Some(view)
}

#[cfg(test)]
mod tests {
    use tauri::{Manager, Url};

    use super::{LONGEST_LINK, open, read_view};
    use crate::access_token::tests::protect;
    use crate::last_view;
    use crate::server_list::Servers;
    use crate::start_page::Start;
    use crate::test_app::TestApp;

    const VIEW: &str = "https://design.example.com/?board=cards#screen=Shop+%2F+Cart&state=Empty";

    fn parse(url: &str) -> Url {
        url.parse().expect("parses the URL")
    }

    fn write_link(view: &str) -> Url {
        parse(&view.replacen("https", "soba", 1))
    }

    #[test]
    fn reads_the_server_and_its_view() {
        for (link, view) in [
            ("soba://design.example.com/", "https://design.example.com/"),
            ("soba://design.example.com", "https://design.example.com/"),
            ("SOBA://Design.Example.COM/", "https://design.example.com/"),
            // A board of one of the projects of a server.
            (
                "soba://design.example.com/?board=press-kit%3Abranch%3Amain#screen=Cart",
                "https://design.example.com/?board=press-kit%3Abranch%3Amain#screen=Cart",
            ),
            // The form shows this spelling, so a letter that looks like another one stands out.
            (
                "soba://d\u{e9}sign.example.com/",
                "https://xn--dsign-bsa.example.com/",
            ),
            (
                "soba://design.example.com/?board=cards#screen=Shop+%2F+Cart&state=Empty",
                VIEW,
            ),
        ] {
            assert_eq!(read_view(&parse(link)), Some(parse(view)), "{link}");
        }
    }

    #[test]
    fn refuses_a_link_that_is_not_a_host_alone() {
        for link in [
            // Another scheme.
            "https://design.example.com/",
            "http://design.example.com/",
            "soba-evil://design.example.com/",
            // A port, an account or a path.
            "soba://design.example.com:443/",
            "soba://design.example.com:8443/",
            "soba://person@design.example.com/",
            "soba://person:secret@design.example.com/",
            "soba://design.example.com@evil.test/",
            "soba://design.example.com/boards",
            "soba://design.example.com//evil.test/",
            // Another address inside the link.
            "soba:https://design.example.com/",
            "soba://https://design.example.com/",
            "soba://https//design.example.com/",
            "soba:design.example.com",
            "soba:/design.example.com",
            "soba:///design.example.com",
            "soba://",
            // This Mac and its network.
            "soba://localhost/",
            "soba://LOCALHOST/",
            "soba://pages.localhost/",
            "soba://intranet/",
            "soba://127.0.0.1/",
            "soba://127.1/",
            "soba://0x7f.0.0.1/",
            "soba://2130706433/",
            "soba://192.168.1.10/",
            "soba://[::1]/",
            // Signs that no host has.
            "soba://*.example.com/",
            "soba://design.example.com./",
            "soba://.example.com/",
            "soba://design..example.com/",
            "soba://design_1.example.com/",
            "soba://design.example.com%2fevil.test/",
            "soba://design.example.com%00.evil.test/",
            "soba://design\u{202e}.example.com/",
        ] {
            assert_eq!(read_view(&parse(link)), None, "{link}");
        }

        let long = format!("soba://design.example.com/#{}", "a".repeat(LONGEST_LINK));

        assert_eq!(read_view(&parse(&long)), None);
    }

    #[tokio::test]
    async fn opens_a_known_server_at_the_view_of_the_link_or_at_the_last_one() {
        for (last, link) in [
            ("https://design.example.com/?board=main", write_link(VIEW)),
            (VIEW, parse("soba://design.example.com/")),
        ] {
            let team = protect("https://design.example.com");
            let app = TestApp::start(&[&team]);

            last_view::save(app.handle(), &team.address, parse(last));
            open(app.handle(), &link).await.expect("opens the link");

            assert_eq!(app.read_start().await, Start::Server(team.address.clone()));
            assert_eq!(
                last_view::read(app.handle(), &team.address),
                Some(parse(VIEW)),
                "{link}"
            );
        }
    }

    #[tokio::test]
    async fn shows_the_view_of_a_link_in_the_open_board_and_no_start_page() {
        let team = protect("https://design.example.com");
        let app = TestApp::start(&[&team]);

        app.show_board(&team, team.address.clone());

        open(app.handle(), &parse("soba://design.example.com/"))
            .await
            .expect("opens the link");

        assert_eq!(app.read_board_scripts(), Vec::<String>::new());

        open(app.handle(), &write_link(VIEW))
            .await
            .expect("opens the link");

        let scripts = app.read_board_scripts();
        let script = scripts.first().expect("runs a script");

        assert_eq!(scripts.len(), 1);
        assert!(script.contains("function openView"), "{script}");
        assert!(script.ends_with(&format!("(\"{VIEW}\");")), "{script}");
        assert_eq!(app.read_start().await, Start::Servers);
        assert!(app.find_url(&team).is_some());
    }

    #[tokio::test]
    async fn asks_the_person_about_a_server_that_is_not_in_the_list() {
        let team = protect("https://design.example.com");
        let app = TestApp::start(&[&team]);
        let link = write_link("https://design.example.com.evil.test/?board=main");

        open(app.handle(), &link).await.expect("opens the link");

        assert_eq!(
            app.read_start().await,
            Start::Invitation(parse("https://design.example.com.evil.test/?board=main"))
        );
        assert_eq!(app.handle().state::<Servers>().list().len(), 1);
    }

    #[tokio::test]
    async fn does_nothing_for_a_refused_link() {
        let app = TestApp::start(&[]);

        open(app.handle(), &parse("soba://localhost/"))
            .await
            .expect("refuses the link");

        assert_eq!(app.read_start().await, Start::Servers);
    }
}
