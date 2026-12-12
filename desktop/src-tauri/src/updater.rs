//! Keeps the app current. The site announces releases (`/api/desktop/update`, which serves the manifest of
//! the repository's newest `desktop-v*` GitHub release) and the maintainer signs them: the plugin refuses a
//! package that the key in `tauri.conf.json` did not sign, or signed for another version
//! (`requireSignedVersion`, so an old genuine package can never be passed off as a new one).
//!
//! A release is looked for a minute after start-up then every six hours, never during a game, and
//! downloaded in the background. It is installed only when the player asks (`desktop_install_update`,
//! which restarts the app) or when the app quits: never under the player's feet.

use crate::model::{OutboxItem, OutboxPayload, UpdateInfo};
use crate::Shared;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Manager, Url};
use tauri_plugin_updater::{Update, UpdaterExt};

const FIRST_CHECK: Duration = Duration::from_secs(60);
const CHECK_EVERY: Duration = Duration::from_secs(6 * 60 * 60);
const RETRY_AFTER_GAME: Duration = Duration::from_secs(10 * 60);
const RETRY_AFTER_ERROR: Duration = Duration::from_secs(60 * 60);

/// From the game's start to its end screen: the watcher holds the rank read at the start, which a restart
/// would lose, and with it the game's exact LP.
const BUSY_PHASES: [&str; 6] = ["GameStart", "InProgress", "Reconnect", "WaitingForStats", "PreEndOfGame", "EndOfGame"];

struct Ready {
    update: Update,
    bytes: Vec<u8>,
}

/// The release downloaded and verified, waiting to be installed.
#[derive(Default)]
pub struct Updates {
    ready: Mutex<Option<Ready>>,
}

impl Updates {
    pub fn info(&self) -> Option<UpdateInfo> {
        self.ready.lock().expect("updates lock").as_ref().map(|ready| UpdateInfo {
            version: ready.update.version.clone(),
            notes: ready.update.body.clone().filter(|notes| !notes.trim().is_empty()),
        })
    }

    fn take(&self) -> Option<Ready> {
        self.ready.lock().expect("updates lock").take()
    }
}

/// Where releases are announced. `JUNGLEDIFF_UPDATE_URL` overrides it (a debug build checks nothing
/// without it): the signature, not the address, is what makes a package trusted.
fn endpoint() -> Option<Url> {
    let configured = std::env::var("JUNGLEDIFF_UPDATE_URL").ok().filter(|url| !url.trim().is_empty());
    #[cfg(debug_assertions)]
    let url = configured?;
    #[cfg(not(debug_assertions))]
    let url = configured.unwrap_or_else(|| format!("{}/api/desktop/update", crate::SITE_URL));
    url.parse().ok()
}

fn busy(phase: Option<&str>) -> bool {
    phase.is_some_and(|phase| BUSY_PHASES.contains(&phase))
}

fn in_game(shared: &Shared) -> bool {
    busy(shared.status.lock().expect("status lock").phase.as_deref())
}

pub fn spawn(shared: Arc<Shared>) {
    let Some(endpoint) = endpoint() else {
        return;
    };
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(FIRST_CHECK).await;
        loop {
            let wait = if in_game(&shared) {
                RETRY_AFTER_GAME
            } else {
                match check(&shared, &endpoint).await {
                    Ok(()) => CHECK_EVERY,
                    Err(_error) => {
                        #[cfg(debug_assertions)]
                        eprintln!("[desktop] update check failed: {_error}");
                        RETRY_AFTER_ERROR
                    }
                }
            };
            tokio::time::sleep(wait).await;
        }
    });
}

async fn check(shared: &Shared, endpoint: &Url) -> Result<(), String> {
    let updater = shared
        .app
        .updater_builder()
        .endpoints(vec![endpoint.clone()])
        .and_then(|builder| builder.build())
        .map_err(|error| error.to_string())?;
    let Some(update) = updater.check().await.map_err(|error| error.to_string())? else {
        return Ok(());
    };
    if shared.updates.info().is_some_and(|ready| ready.version == update.version) {
        return Ok(());
    }
    // Verified against the public key before it is returned.
    let bytes = update.download(|_, _| {}, || {}).await.map_err(|error| error.to_string())?;
    #[cfg(debug_assertions)]
    eprintln!("[desktop] update {} downloaded, waiting to be installed", update.version);
    *shared.updates.ready.lock().expect("updates lock") = Some(Ready { update, bytes });
    crate::watcher::publish_update(shared);
    Ok(())
}

/// Whether the outbox holds something a restart would lose for good. It lives in memory, but most of it
/// comes back by itself: skins are read again at the next connection, and finished games (matchmade or
/// custom) through the history catch-up. A ranked game's exact LP do not: the reading before the game is
/// gone.
fn holds_irreplaceable(items: &[OutboxItem]) -> bool {
    items.iter().any(|item| matches!(item.payload, OutboxPayload::RankReport { .. }))
}

/// Installs the downloaded release and restarts on it. Refused during a game, and while the exact LP of a
/// game still wait to be sent.
pub fn install_now(shared: &Shared) -> Result<(), String> {
    if in_game(shared) {
        return Err("Une partie est en cours : la mise à jour attendra sa fin.".into());
    }
    if holds_irreplaceable(&shared.outbox.pending()) {
        return Err("Les LP exacts de ta dernière partie n'ont pas encore été envoyés à JungleDiff : \
                    connecte-toi si ce n'est pas fait, puis réessaie dans une minute."
            .into());
    }
    let Some(ready) = shared.updates.take() else {
        return Err("Aucune mise à jour n'est prête.".into());
    };
    // On Windows, `install` starts the installer, which reopens the app, and exits.
    if let Err(error) = ready.update.install(&ready.bytes) {
        *shared.updates.ready.lock().expect("updates lock") = Some(ready);
        return Err(format!("La mise à jour n'a pas pu s'installer : {error}"));
    }
    shared.app.restart();
}

/// The app is quitting: a release waiting is installed now, and the next launch opens on it.
pub fn install_on_exit(app: &AppHandle) {
    let Some(shared) = app.try_state::<Arc<Shared>>() else {
        return;
    };
    if let Some(ready) = shared.updates.take() {
        // The player closed the app: the Windows installer must not reopen it.
        let _ = ready.update.restart_after_install(false).install(&ready.bytes);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn never_restarts_during_a_game() {
        assert!(busy(Some("InProgress")));
        assert!(busy(Some("EndOfGame")));
        assert!(!busy(Some("Lobby")));
        assert!(!busy(Some("ChampSelect")));
        assert!(!busy(None));
    }

    #[test]
    fn only_exact_lp_hold_back_a_restart() {
        use crate::model::{RankReading, RankReport};
        let item = |payload| OutboxItem { id: 1, not_before: 0, created_at: 0, payload };
        let skins = item(OutboxPayload::Skins { puuid: "p".into(), riot_id: None, skins: Default::default(), champions: None });
        let game = item(OutboxPayload::GameEnded { match_id: "EUW1_1".into(), queue_id: Some(420), puuid: "p".into() });
        let reading = RankReading { tier: "GOLD".into(), division: "I".into(), league_points: 50, wins: 10, losses: 9 };
        let lp = item(OutboxPayload::RankReport {
            match_id: "EUW1_1".into(),
            report: RankReport { puuid: "p".into(), riot_id: None, queue_type: "RANKED_SOLO_5x5".into(), before: reading.clone(), after: reading },
        });
        assert!(!holds_irreplaceable(&[]));
        assert!(!holds_irreplaceable(&[skins.clone(), game.clone()]));
        assert!(holds_irreplaceable(&[skins, game, lp]));
    }
}
