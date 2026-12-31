//! The picture of one page for an agent. `WebKit` draws it in a window that nobody sees, with the sign-in of the server.
//!
//! A web view in a hidden window gets no animation frames, and no page would end its load there. So the window stands in
//! front of the others, lets everything through and takes no press.

use std::cell::Cell;
use std::sync::Arc;
use std::time::Duration;

use block2::RcBlock;
use dispatch2::MainThreadBound;
use objc2::rc::Retained;
use objc2::runtime::{AnyObject, ProtocolObject};
use objc2::{MainThreadMarker, MainThreadOnly};
use objc2_app_kit::{
    NSAccessibility, NSAppearance, NSAppearanceCustomization, NSAppearanceNameAqua,
    NSAppearanceNameDarkAqua, NSBackingStoreType, NSBitmapImageFileType, NSBitmapImageRep,
    NSFloatingWindowLevel, NSImage, NSWindow, NSWindowCollectionBehavior, NSWindowStyleMask,
};
use objc2_foundation::{
    NSDictionary, NSError, NSNumber, NSPoint, NSRect, NSSize, NSString, NSURL, NSUUID,
};
use objc2_web_kit::{
    WKSnapshotConfiguration, WKWebView, WKWebViewConfiguration, WKWebsiteDataStore,
};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Runtime, Url};
use tokio::sync::{Semaphore, SemaphorePermit, oneshot};
use tokio::time::{sleep, timeout};

use crate::painter::PainterRules;
use crate::server::Server;

/// No board has a page at this path, so nothing else can stand there.
const FRAME_PATH: &str = "/soba-screenshot";

const LONGEST_SIDE: f64 = 1600.0;
const LONGEST_LOAD: Duration = Duration::from_secs(20);
const LONGEST_DRAW: Duration = Duration::from_secs(10);
const CHECK_EVERY: Duration = Duration::from_millis(100);

const SILENT_PAGE: &str = "The page did not tell the end of its load in 20 seconds. Its Storybook needs the bridge of Soba.";

/// An agent can ask for many pictures at once, and each page takes about 200 MB. The end of a picture also takes the
/// cookies of its server back, which another one would still need.
static TURN: Semaphore = Semaphore::const_new(1);

#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Theme {
    Dark,
    Light,
}

#[derive(Clone, Debug, Deserialize)]
pub struct PageView {
    pub page: Url,
    pub width: u16,
    pub height: u16,
    pub theme: Theme,
}

/// What the page tells at the end of its load.
#[derive(Debug, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PageErrors {
    pub error: Option<String>,
    pub press_error: Option<String>,
}

pub struct PagePicture {
    pub errors: PageErrors,
    pub png: Vec<u8>,
}

/// The window with its web view. Both live on the main thread.
struct Frame {
    window: Retained<NSWindow>,
    webview: Retained<WKWebView>,
    // The web view holds its delegates only weakly.
    _rules: Retained<PainterRules>,
}

impl Drop for Frame {
    fn drop(&mut self) {
        self.window.close();
    }
}

/// The next picture waits until the caller drops the turn.
pub async fn wait_for_turn() -> Option<SemaphorePermit<'static>> {
    TURN.acquire().await.ok()
}

/// Draws the page, or gives nothing when `WebKit` does not. The cookies of its server are there already.
pub async fn take<R: Runtime>(
    app: &AppHandle<R>,
    server: &Server,
    view: PageView,
) -> Option<PagePicture> {
    let ratio = find_ratio(&view);
    let width = f64::from(view.width) * ratio;
    let server = server.clone();

    let frame = run_on_main(app, move |main| {
        Some(Arc::new(MainThreadBound::new(
            open(main, server, &view)?,
            main,
        )))
    })
    .await??;

    // A page whose script never ends answers nothing, so each wait has an end of its own.
    let errors = timeout(LONGEST_LOAD, wait_for_load(app, &frame))
        .await
        .unwrap_or_else(|_| PageErrors {
            error: Some(SILENT_PAGE.to_owned()),
            press_error: None,
        });

    let png = timeout(LONGEST_DRAW, draw(app, &frame, width))
        .await
        .ok()??;

    Some(PagePicture { errors, png })
}

/// A picture is at most as long as an agent reads it.
fn find_ratio(view: &PageView) -> f64 {
    (LONGEST_SIDE / f64::from(view.width.max(view.height))).min(1.0)
}

/// Writes the page that stands in for the board. A page tells the end of its load only to a board around it. It has another
/// origin, so it cannot reach the variable with its message.
fn write_frame(view: &PageView) -> String {
    let theme = match view.theme {
        Theme::Dark => "dark",
        Theme::Light => "light",
    };

    let page = view
        .page
        .as_str()
        .replace('&', "&amp;")
        .replace('"', "&quot;");

    include_str!("../scripts/page-picture.html")
        .replace("THEME", theme)
        .replace("PAGE", &page)
}

pub async fn run_on_main<R: Runtime, Value: Send + 'static>(
    app: &AppHandle<R>,
    work: impl FnOnce(MainThreadMarker) -> Value + Send + 'static,
) -> Option<Value> {
    let (sender, receiver) = oneshot::channel();

    app.run_on_main_thread(move || {
        if let Some(main) = MainThreadMarker::new() {
            // The request can be gone by now.
            let _ = sender.send(work(main));
        }
    })
    .ok()?;

    receiver.await.ok()
}

#[expect(
    unsafe_code,
    reason = "Tauri has no window that nobody sees, and WebKit has no safe binding to make a web view"
)]
fn open(main: MainThreadMarker, server: Server, view: &PageView) -> Option<Frame> {
    let address = server.address.join(FRAME_PATH).ok()?;
    let address = NSURL::URLWithString(&NSString::from_str(address.as_str()))?;

    let area = NSRect::new(
        NSPoint::new(0.0, 0.0),
        NSSize::new(f64::from(view.width), f64::from(view.height)),
    );

    // SAFETY: The marker proves that this is the main thread. The window belongs to this code alone, so no close
    // may free it.
    let window = unsafe {
        let window = NSWindow::initWithContentRect_styleMask_backing_defer(
            NSWindow::alloc(main),
            area,
            NSWindowStyleMask::Borderless,
            NSBackingStoreType::Buffered,
            false,
        );

        window.setReleasedWhenClosed(false);

        window
    };

    // SAFETY: As above.
    let webview = unsafe {
        let configuration = WKWebViewConfiguration::new(main);

        configuration.setWebsiteDataStore(&find_data_store(main, &server));

        WKWebView::initWithFrame_configuration(WKWebView::alloc(main), area, &configuration)
    };

    let rules = PainterRules::new(main, server);

    // SAFETY: As above. The frame keeps the rules for as long as the web view.
    unsafe {
        webview.setNavigationDelegate(Some(ProtocolObject::from_ref(&*rules)));
        webview.setUIDelegate(Some(ProtocolObject::from_ref(&*rules)));
    }

    window.setAppearance(find_appearance(view.theme).as_deref());
    window.setAlphaValue(0.0);
    window.setIgnoresMouseEvents(true);
    window.setExcludedFromWindowsMenu(true);
    window.setAccessibilityElement(false);
    window.setLevel(NSFloatingWindowLevel);
    // A person can be in another space, or in the full screen of an app.
    window.setCollectionBehavior(
        NSWindowCollectionBehavior::CanJoinAllSpaces
            | NSWindowCollectionBehavior::FullScreenAuxiliary
            | NSWindowCollectionBehavior::IgnoresCycle
            | NSWindowCollectionBehavior::Stationary,
    );
    window.setContentView(Some(&webview));
    window.orderFrontRegardless();

    // SAFETY: As above.
    unsafe {
        webview.loadHTMLString_baseURL(&NSString::from_str(&write_frame(view)), Some(&address))
    };

    Some(Frame {
        window,
        webview,
        _rules: rules,
    })
}

/// The cookies and the storage of a server, which its board has too.
#[expect(unsafe_code, reason = "WebKit has no safe binding to a data store")]
pub fn find_data_store(main: MainThreadMarker, server: &Server) -> Retained<WKWebsiteDataStore> {
    // SAFETY: The marker proves that this is the main thread, and the ID of a server is never zero.
    unsafe {
        WKWebsiteDataStore::dataStoreForIdentifier(
            &NSUUID::from_bytes(server.id.into_bytes()),
            main,
        )
    }
}

#[expect(unsafe_code, reason = "AppKit names its looks with statics")]
fn find_appearance(theme: Theme) -> Option<Retained<NSAppearance>> {
    // SAFETY: AppKit sets both statics before any code of the app runs.
    let name = unsafe {
        match theme {
            Theme::Dark => NSAppearanceNameDarkAqua,
            Theme::Light => NSAppearanceNameAqua,
        }
    };

    NSAppearance::appearanceNamed(name)
}

async fn wait_for_load<R: Runtime>(
    app: &AppHandle<R>,
    frame: &Arc<MainThreadBound<Frame>>,
) -> PageErrors {
    loop {
        let errors = read_load_end(app, frame)
            .await
            .and_then(|text| serde_json::from_str(&text).ok());

        if let Some(errors) = errors {
            return errors;
        }

        sleep(CHECK_EVERY).await;
    }
}

#[expect(
    unsafe_code,
    reason = "WebKit has no safe binding to the script of a page"
)]
async fn read_load_end<R: Runtime>(
    app: &AppHandle<R>,
    frame: &Arc<MainThreadBound<Frame>>,
) -> Option<String> {
    let (sender, receiver) = oneshot::channel();
    let frame = Arc::clone(frame);

    run_on_main(app, move |main| {
        let sender = Cell::new(Some(sender));

        let answer = RcBlock::new(move |value: *mut AnyObject, _: *mut NSError| {
            // SAFETY: WebKit gives a valid object or null.
            let text = unsafe { value.as_ref() }
                .and_then(|value| value.downcast_ref::<NSString>())
                .map(ToString::to_string);

            if let Some(sender) = sender.take() {
                let _ = sender.send(text);
            }
        });

        // SAFETY: The marker proves that this is the main thread.
        unsafe {
            frame
                .get(main)
                .webview
                .evaluateJavaScript_completionHandler(
                    &NSString::from_str("globalThis.loadEnd ?? null"),
                    Some(&answer),
                );
        }
    })
    .await?;

    receiver.await.ok()?
}

/// Draws the page as a PNG file with this many pixels in a row.
#[expect(
    unsafe_code,
    reason = "WebKit has no safe binding to the picture of a page"
)]
async fn draw<R: Runtime>(
    app: &AppHandle<R>,
    frame: &Arc<MainThreadBound<Frame>>,
    width: f64,
) -> Option<Vec<u8>> {
    let (sender, receiver) = oneshot::channel();
    let frame = Arc::clone(frame);

    run_on_main(app, move |main| {
        let frame = frame.get(main);
        let sender = Cell::new(Some(sender));

        let answer = RcBlock::new(move |picture: *mut NSImage, _: *mut NSError| {
            // SAFETY: WebKit gives a valid picture or null.
            let png = unsafe { picture.as_ref() }.and_then(write_png);

            if let Some(sender) = sender.take() {
                let _ = sender.send(png);
            }
        });

        // SAFETY: The marker proves that this is the main thread. A display with two pixels for each point draws twice
        // the width.
        unsafe {
            let configuration = WKSnapshotConfiguration::new(main);
            let points = NSNumber::new_f64(width / frame.window.backingScaleFactor());

            configuration.setSnapshotWidth(Some(&points));

            frame
                .webview
                .takeSnapshotWithConfiguration_completionHandler(Some(&configuration), &answer);
        }
    })
    .await?;

    receiver.await.ok()?
}

#[expect(
    unsafe_code,
    reason = "AppKit has no safe binding to the options of a file"
)]
fn write_png(picture: &NSImage) -> Option<Vec<u8>> {
    let bitmap = NSBitmapImageRep::imageRepWithData(&*picture.TIFFRepresentation()?)?;

    // SAFETY: An empty dictionary has no value of a wrong type.
    let file = unsafe {
        bitmap.representationUsingType_properties(NSBitmapImageFileType::PNG, &NSDictionary::new())
    }?;

    Some(file.to_vec())
}

#[cfg(test)]
mod tests {
    use super::{PageView, Theme, find_ratio, write_frame};

    fn view(page: &str, width: u16, height: u16) -> PageView {
        PageView {
            page: page.parse().expect("parses the page"),
            width,
            height,
            theme: Theme::Dark,
        }
    }

    #[test]
    fn makes_only_a_long_page_smaller() {
        let page = "http://pages.localhost:6013/web/iframe.html";

        assert!((find_ratio(&view(page, 390, 844)) - 1.0).abs() < f64::EPSILON);
        assert!((find_ratio(&view(page, 3200, 1000)) - 0.5).abs() < f64::EPSILON);
    }

    #[test]
    fn keeps_the_address_of_a_page_inside_its_frame() {
        let page = "http://pages.localhost:6013/web/iframe.html?id=a&globals=\"><script>";
        let frame = write_frame(&view(page, 390, 844));

        assert_eq!(frame.matches("<script>").count(), 1);
        assert!(frame.contains("id=a&amp;globals="));
        assert!(frame.contains("color-scheme: dark"));
    }

    #[test]
    fn listens_for_the_first_message_of_the_bridge() {
        let bridge = include_str!("../../../../packages/bridge/src/page-load.ts");

        assert!(bridge.contains("PAGE_OPENED = 'page-opened'"));
        assert!(include_str!("../scripts/page-picture.html").contains("'page-opened'"));
    }
}
