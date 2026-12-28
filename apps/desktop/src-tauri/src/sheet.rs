//! A question or a message of the app itself, on one of its windows. No page can press its buttons.

use std::cell::Cell;
use std::path::PathBuf;
use std::sync::{Mutex, PoisonError};
use std::time::Duration;

use block2::RcBlock;
use dispatch2::MainThreadBound;
use objc2::rc::Retained;
use objc2::{MainThreadMarker, MainThreadOnly};
use objc2_app_kit::{
    NSAlert, NSAlertFirstButtonReturn, NSButton, NSModalResponse, NSModalResponseOK, NSOpenPanel,
    NSWindow,
};
use objc2_foundation::NSString;
#[cfg(test)]
use tauri::Manager;
use tauri::{Runtime, WebviewWindow, WindowEvent};
use tokio::sync::oneshot;

use crate::native_window;
use crate::switch_rows::{Switch, SwitchRows};
#[cfg(test)]
use crate::test_app::SheetAnswers;

/// A question can show in the middle of a press that the person meant for the page.
const CONFIRM_DELAY: Duration = Duration::from_secs(1);

const ESCAPE: &str = "\u{1b}";

pub struct Sheet {
    pub title: String,
    pub text: String,
    /// The button that says yes. In a question, no key presses it at once.
    pub confirm: &'static str,
    /// The button that changes nothing, also for Escape. A message has none.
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

    let is_question = sheet.cancel.is_some();
    let holding = window.clone();

    let answer = ask(window, move |window, answer| {
        let main = window.mtm();
        let (alert, confirm) = build(&sheet, main);

        begin(&alert, window, move |is_confirmed| {
            // Nobody waits any more when the window closed.
            let _ = answer.send(is_confirmed);
        });

        if is_question {
            hold(&holding, MainThreadBound::new(confirm, main));
        }
    })
    .await;

    match answer {
        Some(true) => Answer::Confirmed,
        Some(false) => Answer::Cancelled,
        None => Answer::Closed,
    }
}

/// Shows a sheet with switches, and answers whether each one is on. It has no answer when the person did not confirm.
pub async fn show_switches<R: Runtime>(
    window: &WebviewWindow<R>,
    sheet: Sheet,
    switches: Vec<Switch>,
) -> Option<Vec<bool>> {
    #[cfg(test)]
    if let Some(answers) = window.try_state::<SheetAnswers>() {
        return answers.answer_switches(sheet, &switches);
    }

    let holding = window.clone();

    ask(window, move |window, answer| {
        let main = window.mtm();
        let rows = SwitchRows::new(&switches, main);
        let (alert, confirm) = build(&sheet, main);

        alert.setAccessoryView(Some(&rows.view));

        begin(&alert, window, move |is_confirmed| {
            let _ = answer.send(is_confirmed.then(|| rows.read()));
        });

        hold(&holding, MainThreadBound::new(confirm, main));
    })
    .await
    .flatten()
}

/// Lets the person choose one folder of this Mac, or answers with nothing.
pub async fn choose_folder<R: Runtime>(
    window: &WebviewWindow<R>,
    message: &'static str,
) -> Option<PathBuf> {
    #[cfg(test)]
    if let Some(answers) = window.try_state::<SheetAnswers>() {
        return answers.choose_folder();
    }

    ask(window, move |window, answer| {
        let panel = NSOpenPanel::openPanel(window.mtm());

        panel.setCanChooseDirectories(true);
        panel.setCanChooseFiles(false);
        panel.setAllowsMultipleSelection(false);
        panel.setMessage(Some(&NSString::from_str(message)));

        let answer = Cell::new(Some(answer));
        let chosen = panel.clone();

        let end = RcBlock::new(move |response: NSModalResponse| {
            if let Some(answer) = answer.take() {
                let folder = (response == NSModalResponseOK)
                    .then(|| chosen.URLs().firstObject()?.to_file_path())
                    .flatten();

                let _ = answer.send(folder);
            }
        });

        panel.beginSheetModalForWindow_completionHandler(window, &end);
    })
    .await
    .flatten()
}

/// Shows something on the window of a page, and waits for its answer. A window that closed before gives none.
async fn ask<R: Runtime, Value: Send + 'static>(
    window: &WebviewWindow<R>,
    show: impl FnOnce(&NSWindow, oneshot::Sender<Value>) + Send + 'static,
) -> Option<Value> {
    if cfg!(test) {
        return None;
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
            && let Some(window) = native_window::find(&parent, main)
        {
            show(&window, answer);
        }
    });

    if let Err(error) = shown {
        log::error!("The sheet did not show: {error}");
    }

    // A window that closes takes its sheet along, and the sheet then gives no answer.
    tokio::select! {
        answer = answered => answer.ok(),
        _ = closed => None,
    }
}

/// Makes the sheet, and answers with its button that says yes too.
fn build(sheet: &Sheet, main: MainThreadMarker) -> (Retained<NSAlert>, Retained<NSButton>) {
    let alert = NSAlert::new(main);

    alert.setMessageText(&NSString::from_str(&sheet.title));
    alert.setInformativeText(&NSString::from_str(&sheet.text));

    let confirm = alert.addButtonWithTitle(&NSString::from_str(sheet.confirm));

    // `AppKit` gives Return to the first button, and Escape only to one that says "Cancel". The person can type in a
    // page when a question shows, so Return must not answer it. Tab and Space still reach each button.
    if let Some(cancel) = sheet.cancel {
        let cancel = alert.addButtonWithTitle(&NSString::from_str(cancel));

        confirm.setKeyEquivalent(&NSString::new());
        cancel.setKeyEquivalent(&NSString::from_str(ESCAPE));
        alert.window().setInitialFirstResponder(Some(&cancel));
    }

    (alert, confirm)
}

/// Puts a sheet on a window. `end` gets whether the person pressed the button that says yes.
fn begin(alert: &NSAlert, window: &NSWindow, end: impl FnOnce(bool) + 'static) {
    let end = Cell::new(Some(end));

    let end = RcBlock::new(move |response: NSModalResponse| {
        if let Some(end) = end.take() {
            end(response == NSAlertFirstButtonReturn);
        }
    });

    alert.beginSheetModalForWindow_completionHandler(window, Some(&end));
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
