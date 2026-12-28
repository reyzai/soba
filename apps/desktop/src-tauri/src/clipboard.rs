use std::io::Write;
use std::process::{Command, Stdio};

use tauri::Url;

/// Gives the link to `pbcopy`, the clipboard tool of macOS.
pub fn copy(link: &Url) -> std::io::Result<()> {
    let mut clipboard = Command::new("/usr/bin/pbcopy")
        .stdin(Stdio::piped())
        .spawn()?;

    if let Some(mut input) = clipboard.stdin.take() {
        input.write_all(link.as_str().as_bytes())?;
    }

    clipboard.wait()?;

    Ok(())
}
