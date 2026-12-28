//! The window of `AppKit` behind a window of the app, for what Tauri does not offer.

use std::ffi::c_void;

use objc2::MainThreadMarker;
use objc2::rc::Retained;
use objc2_app_kit::{NSApplication, NSWindow, NSWindowAnimationBehavior};
use tauri::{Runtime, WebviewWindow};

/// Finds the window, also a hidden one. A window that closed is not in the list.
pub fn find<R: Runtime>(
    window: &WebviewWindow<R>,
    main: MainThreadMarker,
) -> Option<Retained<NSWindow>> {
    let address = window.ns_window().ok()?;

    NSApplication::sharedApplication(main)
        .windows()
        .iter()
        .find(|window| Retained::as_ptr(window).cast::<c_void>() == address.cast_const())
}

/// Sets how macOS animates a window that opens or closes. It counts for each later call on the window.
pub fn set_animation<R: Runtime>(
    window: &WebviewWindow<R>,
    animation: NSWindowAnimationBehavior,
) -> tauri::Result<()> {
    let target = window.clone();

    window.run_on_main_thread(move || {
        if let Some(window) = MainThreadMarker::new().and_then(|main| find(&target, main)) {
            window.setAnimationBehavior(animation);
        }
    })
}
