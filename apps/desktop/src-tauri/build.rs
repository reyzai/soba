/// The commands of the app. `BOARD_PERMISSIONS` of `window.rs` grants some of them to the boards, and
/// `capabilities/start-page.json` grants the others to the start page.
const COMMANDS: &[&str] = &[
    "add_server",
    "cancel_sign_in",
    "check_address",
    "check_server",
    "copy_invitation_link",
    "draw_symbol",
    "get_start",
    "move_server",
    "open_board",
    "remove_server",
    "rename_server",
    "renew_session",
    "restart_to_update",
    "set_appearance",
    "sign_in",
    "sign_out",
];

fn main() -> Result<(), Box<dyn std::error::Error>> {
    // With this manifest, Tauri refuses each command that no capability grants.
    let commands = tauri_build::AppManifest::new().commands(COMMANDS);

    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(commands))?;

    Ok(())
}
