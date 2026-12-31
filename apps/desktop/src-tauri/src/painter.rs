//! The painter of a board: a second web view that draws the pictures of the pages. In `WebKit` the pages share the
//! process and the thread of the web view that shows them. So the board stays smooth while its painter loads pages, and
//! macOS gets the memory of those pages back as soon as the painter closes.
//!
//! The painter stands behind the board in the same window. A web view in a hidden window gets no animation frames, and
//! no page would end its load there.

use block2::DynBlock;
use objc2::rc::Retained;
use objc2::runtime::{NSObject, NSObjectProtocol, ProtocolObject};
use objc2::{DefinedClass, MainThreadMarker, MainThreadOnly, define_class, ffi, msg_send};
use objc2_app_kit::{
    NSAccessibility, NSAutoresizingMaskOptions, NSUserInterfaceItemIdentification, NSView,
    NSWindowOrderingMode,
};
use objc2_foundation::{NSString, NSURL, NSURLRequest, ns_string};
use objc2_web_kit::{
    WKFrameInfo, WKMediaCaptureType, WKNavigationAction, WKNavigationActionPolicy,
    WKNavigationDelegate, WKPermissionDecision, WKSecurityOrigin, WKUIDelegate, WKWebView,
    WKWebViewConfiguration,
};
use tauri::{Runtime, Url, WebviewWindow};

use crate::navigation::{NavigationPolicy, decide_policy};
use crate::server::Server;

/// The board shows this page of itself without the board.
const PAINTER_QUERY: &str = "painter";

static RULES_KEY: u8 = 0;

fn painter_name() -> &'static NSString {
    ns_string!("soba-painter")
}

/// Whether a frame of the painter may load the address. A sign-in is for the board, which shows it to the person.
fn may_load(address: &str, server: &Server) -> bool {
    Url::parse(address).is_ok_and(|url| decide_policy(&url, server) == NavigationPolicy::Allow)
}

#[expect(
    unsafe_code,
    reason = "WebKit has no safe binding to the request of a navigation"
)]
fn read_address(action: &WKNavigationAction) -> Option<String> {
    // SAFETY: A `WKNavigationAction` exists only on the main thread, so this runs there.
    let url = unsafe { action.request() }.URL()?;

    url.absoluteString().map(|address| address.to_string())
}

define_class!(
    /// Holds the pages of the painter to the rules of the board, and so the page of a picture for an agent.
    // SAFETY: `NSObject` has no rules for its subclasses, and the class has no `Drop`.
    #[unsafe(super(NSObject))]
    #[thread_kind = MainThreadOnly]
    #[ivars = Server]
    pub struct PainterRules;

    unsafe impl NSObjectProtocol for PainterRules {}

    unsafe impl WKNavigationDelegate for PainterRules {
        #[unsafe(method(webView:decidePolicyForNavigationAction:decisionHandler:))]
        fn decide_navigation(
            &self,
            _painter: &WKWebView,
            action: &WKNavigationAction,
            answer: &DynBlock<dyn Fn(WKNavigationActionPolicy)>,
        ) {
            let is_allowed = read_address(action).is_some_and(|url| may_load(&url, self.ivars()));

            answer.call((if is_allowed {
                WKNavigationActionPolicy::Allow
            } else {
                WKNavigationActionPolicy::Cancel
            },));
        }
    }

    // Without an answer to a request for a new window, `WebKit` opens none.
    unsafe impl WKUIDelegate for PainterRules {
        #[unsafe(method(webView:requestMediaCapturePermissionForOrigin:initiatedByFrame:type:decisionHandler:))]
        fn refuse_capture(
            &self,
            _painter: &WKWebView,
            _origin: &WKSecurityOrigin,
            _frame: &WKFrameInfo,
            _capture: WKMediaCaptureType,
            answer: &DynBlock<dyn Fn(WKPermissionDecision)>,
        ) {
            answer.call((WKPermissionDecision::Deny,));
        }
    }
);

impl PainterRules {
    #[expect(unsafe_code, reason = "Objective-C makes each object with a message")]
    pub fn new(main_thread: MainThreadMarker, server: Server) -> Retained<Self> {
        let rules = Self::alloc(main_thread).set_ivars(server);

        // SAFETY: This is the `init` of `NSObject`, and the ivars are set.
        unsafe { msg_send![super(rules), init] }
    }
}

/// The page of the painter. It has the origin of the board, so the two can talk to each other.
fn find_address(server: &Server) -> Url {
    let mut address = server.address.clone();

    address.set_query(Some(PAINTER_QUERY));
    address.set_fragment(None);

    address
}

/// Opens a new painter behind a board, in place of an open one.
#[expect(
    unsafe_code,
    reason = "Tauri has no web view behind another one, and WebKit has no safe binding to make one"
)]
pub fn open<R: Runtime>(board: &WebviewWindow<R>, server: &Server) -> tauri::Result<()> {
    let address = find_address(server);
    let server = server.clone();

    board.with_webview(move |webview| {
        // SAFETY: Tauri runs this on the main thread, with the `WKWebView` of the open window.
        let board = unsafe { &*webview.inner().cast::<WKWebView>() };

        remove(board);

        if let Some(address) = NSURL::URLWithString(&NSString::from_str(address.as_str())) {
            // SAFETY: The board is a `WKWebView` on the main thread, as above.
            unsafe { add(board, server, &NSURLRequest::requestWithURL(&address)) };
        }
    })
}

/// Ends the painter of a board, and with it the process of its pages.
#[expect(
    unsafe_code,
    reason = "Tauri gives the web view of a window only as a pointer"
)]
pub fn close<R: Runtime>(board: &WebviewWindow<R>) -> tauri::Result<()> {
    board.with_webview(|webview| {
        // SAFETY: Tauri runs this on the main thread, with the `WKWebView` of the open window.
        remove(unsafe { &*webview.inner().cast::<WKWebView>() });
    })
}

/// The painter shares only the cookies and the storage with its board. It has no script of the app, so it can call no
/// command. It opens no window and saves no download.
#[expect(
    unsafe_code,
    reason = "WebKit has no safe binding to the configuration of a web view"
)]
unsafe fn add(board: &WKWebView, server: Server, request: &NSURLRequest) {
    let main_thread = MainThreadMarker::from(board);

    // SAFETY: The caller is on the main thread, and the web view has just been made there.
    let Some(parent) = (unsafe { board.superview() }) else {
        return;
    };

    // SAFETY: As above.
    let painter = unsafe {
        let configuration = WKWebViewConfiguration::new(main_thread);

        configuration.setWebsiteDataStore(&board.configuration().websiteDataStore());

        WKWebView::initWithFrame_configuration(
            WKWebView::alloc(main_thread),
            board.frame(),
            &configuration,
        )
    };

    let rules = PainterRules::new(main_thread, server);

    // SAFETY: As above. The web view holds its delegates only weakly, so it also keeps the rules as an associated
    // object. The key is the address of a static, which no other code uses.
    unsafe {
        painter.setNavigationDelegate(Some(ProtocolObject::from_ref(&*rules)));
        painter.setUIDelegate(Some(ProtocolObject::from_ref(&*rules)));

        ffi::objc_setAssociatedObject(
            Retained::as_ptr(&painter).cast_mut().cast(),
            (&raw const RULES_KEY).cast(),
            Retained::as_ptr(&rules).cast_mut().cast(),
            ffi::OBJC_ASSOCIATION_RETAIN_NONATOMIC,
        );
    }

    painter.setIdentifier(Some(painter_name()));
    painter.setAccessibilityHidden(true);
    // The board lets the material of the window through, and the pages would show there too.
    painter.setAlphaValue(0.0);
    painter.setAutoresizingMask(
        NSAutoresizingMaskOptions::ViewWidthSizable | NSAutoresizingMaskOptions::ViewHeightSizable,
    );
    parent.addSubview_positioned_relativeTo(&painter, NSWindowOrderingMode::Below, Some(board));

    // SAFETY: As above.
    unsafe { painter.loadRequest(request) };
}

#[expect(
    unsafe_code,
    reason = "AppKit has no safe binding to the parent of a view"
)]
fn remove(board: &WKWebView) {
    // SAFETY: A `WKWebView` exists only on the main thread, so this runs there.
    let painters: Vec<Retained<NSView>> = unsafe { board.superview() }
        .map(|parent| {
            parent
                .subviews()
                .into_iter()
                .filter(|view| {
                    view.identifier()
                        .is_some_and(|name| &*name == painter_name())
                })
                .collect()
        })
        .unwrap_or_default();

    for painter in painters {
        painter.removeFromSuperview();
    }
}

#[cfg(test)]
mod tests {
    use super::{find_address, may_load};
    use crate::access_token::tests::protect;

    #[test]
    fn has_the_origin_of_the_board() {
        let server = protect("https://design.example.com");
        let address = find_address(&server);

        assert_eq!(address.as_str(), "https://design.example.com/?painter");
        assert!(server.is_board(&address));
    }

    #[test]
    fn loads_only_the_board_and_its_pages() {
        let server = protect("https://design.example.com");
        let may_load = |address| may_load(address, &server);

        assert!(may_load("https://design.example.com/?painter"));
        assert!(may_load("https://pages.design.example.com/web/iframe.html"));
        assert!(!may_load("https://example.org/"));
        assert!(!may_load("soba://open"));
        assert!(!may_load("file:///etc/hosts"));
    }
}
