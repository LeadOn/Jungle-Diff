fn main() {
    // App commands are declared so that tauri-build generates their `allow-*` permissions: the remote
    // site reaches them only through the capability that names them.
    tauri_build::try_build(
        tauri_build::Attributes::new().app_manifest(
            tauri_build::AppManifest::new().commands(&[
                "desktop_status",
                "desktop_outbox",
                "desktop_ack",
                "desktop_client_data",
                "desktop_import_custom",
                "desktop_sync_history",
                "desktop_install_update",
                "desktop_overlay_state",
                "desktop_overlay_push",
                "desktop_overlay_arrange",
                "desktop_overlay_enable",
                "desktop_overlay_reset",
                "desktop_overlay_opacity",
                "desktop_overlay_hit",
                "desktop_overlay_dismiss",
            ]),
        ),
    )
    .expect("failed to run tauri-build");
}
