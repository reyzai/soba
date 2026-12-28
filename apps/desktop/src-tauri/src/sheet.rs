//! A question or a message of the app itself, on one of its windows. No page can press its buttons.

use std::cell::Cell;
use std::ffi::c_void;
use std::sync::{Mutex, PoisonError};
use std::time::Duration;

use block2::RcBlock;
use dispatch2::MainThreadBound;
use objc2::rc::Retained;
use objc2::{MainThreadMarker, MainThreadOnly};
use objc2_app_kit::{
    NSAlert, NSAlertFirstButtonReturn, NSApplication, NSButton, NSModalResponse, NSWindow,
};
use objc2_foundation::NSString;
#[cfg(test)]
use tauri::Manager;
use tauri::{Runtime, WebviewWindow, WindowEvent};
use tokio::sync::oneshot;

#[cfg(test)]
use crate::test_app::SheetAnswers;

/// A question can show in the middle of a press that the person meant for the page.
const CONFIRM_DELAY: Duration = Duration::from_secs(1);

pub struct Sheet {
    pub title: String,
    pub text: String,
    /// The button that says yes. In a question, no key presses it at once.
    pub confirm: &'static str,
    /// A message has none.
    pub cancel: Option<&'static str>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Answer {
    /// The person pressed the button that says yes.
    Confirmed,
    Cancelled,
    /// The window closed with its sheet, so the person pressed nothing.
    Closed,
}

/// The warning about a text that goes away with its board.
pub fn write_unsent_text(server: &str, moment: &str) -> String {
    format!(
        "You started a comment or another text on the board of {server}, and did not send it. It goes away when \
        {moment}."
    )
}

pub async fn show<R: Runtime>(window: &WebviewWindow<R>, sheet: Sheet) -> Answer {
    // The windows of the tests have no view that can carry a sheet.
    #[cfg(test)]
    if let Some(answers) = window.try_state::<SheetAnswers>() {
        return answers.answer(sheet);
    }

    if cfg!(test) {
        return Answer::Closed;
    }

    let (answer, answered) = oneshot::channel();
    let (closing, closed) = oneshot::channel::<()>();
    let closing = Mutex::new(Some(closing));
    let parent = window.clone();

    window.on_window_event(move |event| {
        if matches!(event, WindowEvent::Destroyed) {
            closing
                .lock()
                .unwrap_or_else(PoisonError::into_inner)
                .take();
        }
    });

    // AppKit gives the window of a view on the main thread alone. Without the window, the channel closes.
    let shown = window.run_on_main_thread(move || {
        if let Some(main) = MainThreadMarker::new()
            && let Some(window) = find_window(&parent, main)
        {
            let confirm = begin(&window, &sheet, answer);

            if sheet.cancel.is_some() {
                hold(&parent, MainThreadBound::new(confirm, main));
            }
        }
    });

    if let Err(error) = shown {
        log::error!("The sheet did not show: {error}");
    }

    // A window that closes takes its sheet along, and the sheet then gives no answer.
    tokio::select! {
        answer = answered => answer.unwrap_or(Answer::Closed),
        _ = closed => Answer::Closed,
    }
}

/// The open window of `AppKit`. A window that closed is not in the list.
fn find_window<R: Runtime>(
    window: &WebviewWindow<R>,
    main: MainThreadMarker,
) -> Option<Retained<NSWindow>> {
    let address = window.ns_window().ok()?;

    NSApplication::sharedApplication(main)
        .windows()
        .iter()
        .find(|window| Retained::as_ptr(window).cast::<c_void>() == address.cast_const())
}

/// Puts the sheet on a window, and answers with the button that says yes.
fn begin(window: &NSWindow, sheet: &Sheet, answer: oneshot::Sender<Answer>) -> Retained<NSButton> {
    let alert = NSAlert::new(window.mtm());

    alert.setMessageText(&NSString::from_str(&sheet.title));
    alert.setInformativeText(&NSString::from_str(&sheet.text));

    let confirm = alert.addButtonWithTitle(&NSString::from_str(sheet.confirm));

    // `AppKit` gives Return to the first button, and Escape to the one that says "Cancel". The person can type in a
    // page when a question shows, so Return must not answer it. Tab and Space still reach each button.
    if let Some(cancel) = sheet.cancel {
        let cancel = alert.addButtonWithTitle(&NSString::from_str(cancel));

        confirm.setKeyEquivalent(&NSString::new());
        alert.window().setInitialFirstResponder(Some(&cancel));
    }

    let answer = Cell::new(Some(answer));

    let end = RcBlock::new(move |response: NSModalResponse| {
        if let Some(answer) = answer.take() {
            // Nobody waits any more when the window closed.
            let _ = answer.send(if response == NSAlertFirstButtonReturn {
                Answer::Confirmed
            } else {
                Answer::Cancelled
            });
        }
    });

    alert.beginSheetModalForWindow_completionHandler(window, Some(&end));

    confirm
}

/// Keeps a button from a press for a moment.
fn hold<R: Runtime>(window: &WebviewWindow<R>, button: MainThreadBound<Retained<NSButton>>) {
    let window = window.clone();

    button.get_on_main(|button| button.setEnabled(false));

    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(CONFIRM_DELAY).await;

        let released = window.run_on_main_thread(move || {
            button.get_on_main(|button| button.setEnabled(true));
        });

        if let Err(error) = released {
            log::error!("The button of the sheet stays off: {error}");
        }
    });
}
