/// The commands of the app. `BOARD_PERMISSIONS` of `window.rs` grants some of them to the boards, and
/// `capabilities/start-page.json` grants the others to the start page.
const COMMANDS: &[&str] = &[
    "add_server",
    "cancel_sign_in",
    "change_agent_run",
    "change_painter",
    "check_address",
    "check_server",
    "claim_agent_runs",
    "copy_invitation_link",
    "draw_symbol",
    "get_agent_runs",
    "get_agents",
    "get_run_agents",
    "get_start",
    "install_plugin",
    "move_server",
    "open_agent_access",
    "open_board",
    "remove_plugin",
    "remove_server",
    "rename_server",
    "renew_session",
    "restart_to_update",
    "set_appearance",
    "sign_in",
    "sign_out",
    "start_agent_runs",
];

fn main() -> Result<(), Box<dyn std::error::Error>> {
    // `agent_plugin.rs` embeds the folder, and Cargo does not see a new file in it.
    println!("cargo::rerun-if-changed=../../../skills/soba");

    // With this manifest, Tauri refuses each command that no capability grants.
    let commands = tauri_build::AppManifest::new().commands(COMMANDS);

    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(commands))?;

    Ok(())
}
