//! A question or a message of the app itself, on one of its windows. No page can press its buttons.

use std::sync::{Mutex, PoisonError};

use rfd::{AsyncMessageDialog, MessageButtons, MessageDialogResult};
use tauri::{Runtime, WebviewWindow, WindowEvent};
use tokio::sync::oneshot;

pub struct Sheet {
    pub title: String,
    pub text: String,
    /// The default button.
    pub confirm: &'static str,
    /// A message has none.
    pub cancel: Option<&'static str>,
}

/// Shows a sheet, and answers whether the person pressed its default button. It answers with `false` when the
/// window closes.
pub async fn show<R: Runtime>(window: &WebviewWindow<R>, sheet: Sheet) -> bool {
    // The windows of the tests have no view that can carry a sheet.
    if cfg!(test) {
        return false;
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

    // AppKit gives the window of a view on the main thread alone.
    let shown = window.run_on_main_thread(move || {
        let confirm = sheet.confirm.to_owned();

        let buttons = match sheet.cancel {
            Some(cancel) => MessageButtons::OkCancelCustom(confirm, cancel.to_owned()),
            None => MessageButtons::OkCustom(confirm),
        };

        let dialog = AsyncMessageDialog::new()
            .set_parent(&parent)
            .set_title(sheet.title)
            .set_description(sheet.text)
            .set_buttons(buttons)
            .show();

        tauri::async_runtime::spawn(async move {
            // Nobody waits any more when the window closed.
            let _ = answer.send(dialog.await);
        });
    });

    if let Err(error) = shown {
        log::error!("The sheet did not show: {error}");
    }

    // A window that closes takes its sheet along, and the sheet then gives no answer.
    tokio::select! {
        answer = answered => answer == Ok(MessageDialogResult::Custom(sheet.confirm.to_owned())),
        _ = closed => false,
    }
}
