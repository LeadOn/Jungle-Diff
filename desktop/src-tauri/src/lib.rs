//! JungleDiff desktop: the site in its own window, plus a native side that reads the League client and
//! hands what it learns to the page (see `model.rs` for the contract). The page relays it to the API with
//! its own session: no token ever reaches this process.

mod client_data;
mod history;
mod lcu;
mod model;
mod outbox;
mod parse;
mod updater;
mod watcher;

use model::{ClientData, OutboxItem, OutboxPayload, Status, PROTOCOL};
use outbox::Outbox;
use std::sync::atomic::AtomicU64;
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Manager, RunEvent, State, Url, WebviewUrl, WebviewWindowBuilder};

/// The site the window shows. A debug build points at the local dev server unless told otherwise.
#[cfg(debug_assertions)]
pub(crate) const SITE_URL: &str = match option_env!("JUNGLEDIFF_URL") {
    Some(url) => url,
    None => "http://localhost:3000",
};
/// A release always loads the production site: its capability names junglediff.fr alone, so any other
/// host would load without the bridge.
#[cfg(not(debug_assertions))]
pub(crate) const SITE_URL: &str = "https://junglediff.fr";

/// Hosts the window may navigate to: the site and its sign-in (Keycloak). Anything else opens in the
/// system browser, so the bridge is only ever offered to JungleDiff's own pages.
const ALLOWED_HOSTS: [&str; 3] = ["junglediff.fr", "www.junglediff.fr", "auth.valentinvirot.fr"];

pub struct Shared {
    pub app: AppHandle,
    pub app_version: String,
    pub status: Mutex<Status>,
    pub outbox: Outbox,
    /// Match ids the page relayed, so the history catch-up does not hand them over again.
    pub handed_off: history::HandedOff,
    /// Epoch ms of the last history catch-up, 0 before the first.
    pub history_synced_at: AtomicU64,
    /// One history catch-up at a time, periodic or asked for.
    pub scan_lock: tokio::sync::Mutex<()>,
    pub updates: updater::Updates,
}

#[tauri::command]
fn desktop_status(shared: State<'_, Arc<Shared>>) -> Status {
    shared.status.lock().expect("status lock").clone()
}

#[tauri::command]
fn desktop_outbox(shared: State<'_, Arc<Shared>>) -> Vec<OutboxItem> {
    let items = shared.outbox.pending();
    #[cfg(debug_assertions)]
    eprintln!("[desktop] page read the outbox: {} item(s)", items.len());
    items
}

/// Async so that writing `handed-off.json` happens off the main thread, which Tauri runs sync commands on.
#[tauri::command]
async fn desktop_ack(ids: Vec<u64>, shared: State<'_, Arc<Shared>>) -> Result<(), String> {
    #[cfg(debug_assertions)]
    eprintln!("[desktop] page relayed item(s) {ids:?}");
    let done = shared.outbox.ack(&ids);
    // A game is handed over once its import was relayed; a rank reading says nothing about the game.
    let games = done
        .iter()
        .filter(|item| matches!(item.payload, OutboxPayload::GameEnded { .. } | OutboxPayload::CustomGame { .. }))
        .filter_map(|item| item.payload.match_id().map(str::to_string))
        .collect();
    shared.handed_off.add(games);
    Ok(())
}

/// The account, ranks, owned skins and recent custom games, read from the client now.
#[tauri::command]
async fn desktop_client_data() -> Result<ClientData, String> {
    client_data::read().await
}

/// Reads one custom game of the client's history and queues it for the page to relay.
#[tauri::command]
async fn desktop_import_custom(game_id: i64, shared: State<'_, Arc<Shared>>) -> Result<(), String> {
    let payload = client_data::import_custom(game_id).await?;
    let platform = payload.game.get("platformId").and_then(serde_json::Value::as_str).unwrap_or("EUW1").to_string();
    let match_id = format!("{platform}_{game_id}");
    // Already waiting (the history catch-up queued it, or a second click): sent once.
    if !shared.outbox.has_match(&match_id) {
        watcher::queue(&shared, OutboxPayload::CustomGame { match_id, payload }, 0);
    }
    Ok(())
}

/// Reads the client's latest games now and queues those not handed over yet; returns how many.
#[tauri::command]
async fn desktop_sync_history(shared: State<'_, Arc<Shared>>) -> Result<u32, String> {
    history::scan(&shared).await
}

/// Installs the release downloaded in the background and restarts the app on it.
#[tauri::command]
async fn desktop_install_update(shared: State<'_, Arc<Shared>>) -> Result<(), String> {
    updater::install_now(&shared)
}

/// Only web pages leave for the system browser: any other scheme (`file:`, `smb:`, a protocol handler)
/// would launch something on the player's machine without a prompt.
fn opens_externally(url: &Url) -> bool {
    matches!(url.scheme(), "http" | "https")
}

fn open_externally(app: &AppHandle, url: &Url) {
    if opens_externally(url) {
        use tauri_plugin_opener::OpenerExt;
        let _ = app.opener().open_url(url.as_str(), None::<&str>);
    }
}

fn navigation_allowed(url: &Url, site: &Url) -> bool {
    if url.scheme() == "tauri" || url.scheme() == "about" {
        return true;
    }
    if url.origin() == site.origin() {
        return true;
    }
    url.scheme() == "https" && url.host_str().is_some_and(|host| ALLOWED_HOSTS.contains(&host))
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        // Driven from Rust only (`updater.rs`): no capability grants the site its own commands.
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            desktop_status,
            desktop_outbox,
            desktop_ack,
            desktop_client_data,
            desktop_import_custom,
            desktop_sync_history,
            desktop_install_update
        ])
        .setup(|app| {
            let site: Url = SITE_URL.parse().expect("JUNGLEDIFF_URL is a valid URL");

            // The release capability only names junglediff.fr; a debug build also lets the local dev
            // server reach the bridge.
            #[cfg(debug_assertions)]
            app.add_capability(
                tauri::ipc::CapabilityBuilder::new("junglediff-dev")
                    .remote(format!("{}*", site.as_str()))
                    .window("main")
                    .permission("core:event:allow-listen")
                    .permission("core:event:allow-unlisten")
                    .permission("allow-desktop-status")
                    .permission("allow-desktop-outbox")
                    .permission("allow-desktop-ack")
                    .permission("allow-desktop-client-data")
                    .permission("allow-desktop-import-custom")
                    .permission("allow-desktop-sync-history")
                    .permission("allow-desktop-install-update"),
            )?;

            let version = app.package_info().version.to_string();
            let shared = Arc::new(Shared {
                app: app.handle().clone(),
                status: Mutex::new(Status {
                    app_version: version.clone(),
                    protocol: PROTOCOL,
                    client: "closed",
                    phase: None,
                    summoner: None,
                    live: None,
                    history_synced_at: None,
                    update: None,
                }),
                app_version: version,
                outbox: Outbox::default(),
                handed_off: history::HandedOff::load(app.path().app_data_dir().ok().map(|dir| dir.join("handed-off.json"))),
                history_synced_at: AtomicU64::new(0),
                scan_lock: tokio::sync::Mutex::new(()),
                updates: updater::Updates::default(),
            });
            app.manage(shared.clone());

            let opener = app.handle().clone();
            let popup_opener = app.handle().clone();
            let guard_site = site.clone();
            WebviewWindowBuilder::new(app, "main", WebviewUrl::External(site))
                .title("JungleDiff")
                .inner_size(1440.0, 900.0)
                .min_inner_size(1024.0, 680.0)
                .on_navigation(move |url| {
                    if navigation_allowed(url, &guard_site) {
                        return true;
                    }
                    open_externally(&opener, url);
                    false
                })
                // A `target="_blank"` link (OP.GG, DPM, PeekDiff) opens in the system browser rather than
                // in an unguarded popup window.
                .on_new_window(move |url, _| {
                    open_externally(&popup_opener, &url);
                    tauri::webview::NewWindowResponse::Deny
                })
                .build()?;

            watcher::spawn(shared.clone());
            updater::spawn(shared);
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building the JungleDiff desktop app")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                updater::install_on_exit(app);
            }
        });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn navigation_stays_on_junglediff_and_its_sign_in() {
        let site: Url = "https://junglediff.fr".parse().unwrap();
        let ok = |u: &str| navigation_allowed(&u.parse().unwrap(), &site);
        assert!(ok("https://junglediff.fr/nuzlol"));
        assert!(ok("https://auth.valentinvirot.fr/realms/gameon/protocol/openid-connect/auth"));
        assert!(!ok("https://val.junglediff.fr/"));
        assert!(!ok("https://op.gg/summoners/euw/x"));
        assert!(!ok("http://auth.valentinvirot.fr/"));
    }

    #[test]
    fn only_web_pages_leave_for_the_system_browser() {
        let external = |u: &str| opens_externally(&u.parse().unwrap());
        assert!(external("https://op.gg/summoners/euw/x"));
        assert!(external("http://example.org/"));
        assert!(!external("file:///Applications/Calculator.app"));
        assert!(!external("smb://host/share"));
        assert!(!external("javascript:alert(1)"));
        assert!(!external("ms-settings:privacy"));
    }
}
