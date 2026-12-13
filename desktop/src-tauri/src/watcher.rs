//! Follows the League client: who is signed in, the game phase, the game in progress, and what to hand
//! the page once a game ends. Read-only: nothing here ever writes to the client.

use crate::client_data::{self, CustomRead};
use crate::history;
use crate::lcu::{self, Credentials, Reply};
use crate::model::{ClientProfile, EndOfGame, Friend, OutboxPayload, RankReading, RankReport, Status, Summoner, PROTOCOL};
use crate::outbox::now_ms;
use crate::parse;
use crate::Shared;
use serde_json::Value;
use std::collections::BTreeMap;
use std::sync::Arc;
use std::time::Duration;
use tauri::Emitter;

const IN_GAME: [&str; 3] = ["GameStart", "InProgress", "Reconnect"];
/// match-v5 serves a game a minute or two after it ends: the page waits that long before importing it.
const MATCH_V5_DELAY_MS: u64 = 90_000;
const SKINS_REFRESH_MS: u64 = 10 * 60 * 1000;
/// The profile report (honor, splits) is read as often as the skins; an unchanged one is not sent again.
const PROFILE_REFRESH_MS: u64 = 10 * 60 * 1000;
/// After a game, the profile is read again two minutes later: the client updates the split's peak by then.
const PROFILE_AFTER_GAME_MS: u64 = 2 * 60 * 1000;
const FRIENDS_REFRESH_MS: u64 = 30 * 1000;
/// Phases where the page follows the client second by second.
const FAST_PHASES: [&str; 3] = ["Matchmaking", "ReadyCheck", "ChampSelect"];
/// Phases between the end of a game and the next lobby, where the end-of-game screen shows.
const END_PHASES: [&str; 3] = ["WaitingForStats", "PreEndOfGame", "EndOfGame"];

/// The game being played, captured at its start so its end can be told apart and its LP compared.
#[derive(Clone)]
struct Tracked {
    game_id: i64,
    queue_id: Option<i64>,
    is_custom: bool,
    puuid: String,
    riot_id: Option<String>,
    platform_id: String,
    before: Option<(&'static str, RankReading)>,
}

/// What was last sent of the account's collection: its skins and, when the client gave them, its champions.
type Owned = (BTreeMap<String, Vec<u32>>, Option<Vec<String>>);

#[derive(Default)]
struct Watcher {
    credentials: Option<Credentials>,
    summoner: Option<Summoner>,
    tracked: Option<Tracked>,
    skins_for: Option<String>,
    skins_read_at: u64,
    last_skins: Option<Owned>,
    history_scanned_at: u64,
    profile_read_at: u64,
    last_profile: Option<(String, ClientProfile)>,
    friends: Option<Vec<Friend>>,
    friends_read_at: u64,
    window_mode: Option<String>,
    window_mode_read: bool,
    end_of_game: Option<EndOfGame>,
}

pub fn spawn(shared: Arc<Shared>) {
    tauri::async_runtime::spawn(async move {
        let client = lcu::http_client();
        let mut watcher = Watcher::default();
        loop {
            let delay = watcher.tick(&shared, &client).await;
            tokio::time::sleep(delay).await;
        }
    });
}

fn base_status(shared: &Shared) -> Status {
    Status {
        app_version: shared.app_version.clone(),
        protocol: PROTOCOL,
        client: "closed",
        phase: None,
        summoner: None,
        live: None,
        history_synced_at: match shared.history_synced_at.load(std::sync::atomic::Ordering::Relaxed) {
            0 => None,
            at => Some(at),
        },
        update: shared.updates.info(),
        overlays: true,
        lobby: None,
        queue: None,
        champ_select: None,
        live_stats: None,
        end_of_game: None,
        friends: None,
        window_mode: None,
    }
}

fn reply_value(reply: Reply) -> Option<Value> {
    match reply {
        Reply::Ok(value) => Some(value),
        _ => None,
    }
}

/// Tells the page an update is ready (or no longer is), whatever the client is doing.
pub fn publish_update(shared: &Shared) {
    let status = Status { update: shared.updates.info(), ..shared.status.lock().expect("status lock").clone() };
    publish(shared, status);
}

/// Publishes the status to the page, only when it changed.
fn publish(shared: &Shared, status: Status) {
    let mut current = shared.status.lock().expect("status lock");
    if *current != status {
        #[cfg(debug_assertions)]
        eprintln!("[desktop] client {} · phase {:?} · {:?} · live {}", status.client, status.phase,
            status.summoner.as_ref().and_then(|s| s.riot_id.as_deref()), status.live.is_some());
        *current = status.clone();
        let _ = shared.app.emit("jd://status", status);
    }
}

fn as_str(reply: &Reply) -> Option<String> {
    match reply {
        Reply::Ok(Value::String(s)) => Some(s.clone()),
        _ => None,
    }
}

impl Watcher {
    async fn tick(&mut self, shared: &Arc<Shared>, client: &reqwest::Client) -> Duration {
        let credentials = match &self.credentials {
            Some(c) => c.clone(),
            None => match lcu::find_credentials().await {
                Some(c) => {
                    self.credentials = Some(c.clone());
                    c
                }
                None => {
                    self.summoner = None;
                    publish(shared, base_status(shared));
                    return Duration::from_secs(10);
                }
            },
        };

        let me = match lcu::get(client, &credentials, "/lol-summoner/v1/current-summoner").await {
            Reply::Ok(me) => me,
            Reply::Unreachable => {
                // Closed, or restarted on another port: look the credentials up again.
                self.credentials = None;
                self.summoner = None;
                publish(shared, base_status(shared));
                return Duration::from_secs(3);
            }
            // Still starting, or between accounts.
            Reply::Failed => return Duration::from_secs(5),
        };
        let puuid = me.get("puuid").and_then(Value::as_str).unwrap_or_default().to_string();
        if puuid.is_empty() {
            return Duration::from_secs(5);
        }

        if self.summoner.as_ref().map(|s| s.puuid.as_str()) != Some(puuid.as_str()) {
            let riot_id = parse::riot_id(&me);
            let platform_id = as_str(&lcu::get(client, &credentials, "/lol-platform-config/v1/namespaces/LoginDataPacket/platformId").await)
                .map(|p| p.to_uppercase());
            self.summoner = Some(Summoner { puuid: puuid.clone(), riot_id, platform_id });
            // Another account signed in: its history and profile are read at once, not up to ten minutes later.
            self.history_scanned_at = 0;
            self.profile_read_at = 0;
            self.friends_read_at = 0;
            self.window_mode_read = false;
        }
        let summoner = self.summoner.clone().expect("summoner just set");

        let phase = as_str(&lcu::get(client, &credentials, "/lol-gameflow/v1/gameflow-phase").await);
        let in_game = phase.as_deref().is_some_and(|p| IN_GAME.contains(&p));
        let mut live = None;
        let mut live_stats = None;

        if in_game {
            if self.tracked.is_none() {
                self.tracked = self.start_game(client, &credentials, &summoner).await;
            }
            if let Some(tracked) = self.tracked.as_ref().filter(|t| !t.is_custom) {
                if let Some(data) = lcu::live_game(client).await {
                    live = parse::live_game(&data, tracked.game_id, tracked.queue_id);
                    live_stats = parse::live_stats(&data);
                }
            }
        } else if let Some(tracked) = self.tracked.take() {
            // Out of the game, whatever the phase that follows (stats, lobby, a closed client).
            tauri::async_runtime::spawn(finish_game(shared.clone(), client.clone(), credentials.clone(), tracked));
            // The split's peak may have moved, and the player may have changed the window mode in game.
            self.profile_read_at = now_ms().saturating_sub(PROFILE_REFRESH_MS - PROFILE_AFTER_GAME_MS);
            self.window_mode_read = false;
        }

        // What each phase shows on /desktop, read only in that phase.
        let phase_is = |names: &[&str]| phase.as_deref().is_some_and(|p| names.contains(&p));
        let lobby = if phase_is(&["Lobby"]) {
            reply_value(lcu::get(client, &credentials, "/lol-lobby/v2/lobby").await).and_then(|v| parse::lobby(&v, &summoner.puuid))
        } else {
            None
        };
        let queue_search = if phase_is(&["Matchmaking", "ReadyCheck"]) {
            reply_value(lcu::get(client, &credentials, "/lol-matchmaking/v1/search").await).and_then(|v| parse::queue_search(&v))
        } else {
            None
        };
        let champ_select = if phase_is(&["ChampSelect"]) {
            reply_value(lcu::get(client, &credentials, "/lol-champ-select/v1/session").await).and_then(|v| parse::champ_select(&v))
        } else {
            None
        };
        if phase_is(&END_PHASES) {
            if self.end_of_game.is_none() {
                if let Some(block) = reply_value(lcu::get(client, &credentials, "/lol-end-of-game/v1/eog-stats-block").await) {
                    let mastery = reply_value(lcu::get(client, &credentials, "/lol-end-of-game/v1/champion-mastery-updates").await);
                    self.end_of_game = parse::end_of_game(&block, mastery.as_ref());
                }
            }
        } else {
            self.end_of_game = None;
        }
        if now_ms().saturating_sub(self.friends_read_at) >= FRIENDS_REFRESH_MS {
            if let Some(list) = reply_value(lcu::get(client, &credentials, "/lol-chat/v1/friends").await) {
                self.friends = Some(parse::friends(&list));
                self.friends_read_at = now_ms();
            }
        }
        if !self.window_mode_read && !in_game {
            if let Some(settings) = reply_value(lcu::get(client, &credentials, "/lol-game-settings/v1/game-settings").await) {
                self.window_mode = parse::window_mode(&settings);
                self.window_mode_read = true;
            }
        }

        if !in_game {
            self.refresh_skins(shared, client, &credentials, &summoner).await;
            self.refresh_profile(shared, client, &credentials, &summoner).await;
            // Games the end-of-game path missed: at the first connection, then every ten minutes.
            if now_ms().saturating_sub(self.history_scanned_at) >= history::SCAN_EVERY_MS {
                self.history_scanned_at = now_ms();
                let shared = shared.clone();
                tauri::async_runtime::spawn(async move {
                    let _ = history::scan(&shared).await;
                });
            }
        }

        let fast = phase_is(&FAST_PHASES);
        let in_lobby = phase_is(&["Lobby"]);
        publish(
            shared,
            Status {
                client: "connected",
                phase,
                summoner: Some(summoner),
                live,
                lobby,
                queue: queue_search,
                champ_select,
                live_stats,
                end_of_game: self.end_of_game.clone(),
                friends: self.friends.clone(),
                window_mode: self.window_mode.clone(),
                ..base_status(shared)
            },
        );
        if fast {
            Duration::from_secs(1)
        } else if in_game || in_lobby {
            Duration::from_secs(3)
        } else {
            Duration::from_secs(5)
        }
    }

    async fn start_game(&self, client: &reqwest::Client, credentials: &Credentials, summoner: &Summoner) -> Option<Tracked> {
        let Reply::Ok(session) = lcu::get(client, credentials, "/lol-gameflow/v1/session").await else {
            return None;
        };
        let game_id = session.pointer("/gameData/gameId").and_then(Value::as_i64).filter(|id| *id > 0)?;
        let queue_id = session.pointer("/gameData/queue/id").and_then(Value::as_i64);
        let is_custom = session.pointer("/gameData/isCustomGame").and_then(Value::as_bool).unwrap_or(false)
            || queue_id.is_none_or(|q| q <= 0);

        // LP do not move during a game: the reading taken now is the one before it.
        let before = match parse::ranked_queue_type(queue_id) {
            Some(queue_type) => match lcu::get(client, credentials, "/lol-ranked/v1/current-ranked-stats").await {
                Reply::Ok(stats) => parse::ranked_reading(&stats, queue_type).map(|r| (queue_type, r)),
                _ => None,
            },
            None => None,
        };

        Some(Tracked {
            game_id,
            queue_id,
            is_custom,
            puuid: summoner.puuid.clone(),
            riot_id: summoner.riot_id.clone(),
            platform_id: summoner.platform_id.clone().unwrap_or_else(|| "EUW1".into()),
            before,
        })
    }

    /// Reads what the profile report carries and queues it when it changed since the last one sent for this account.
    async fn refresh_profile(&mut self, shared: &Shared, client: &reqwest::Client, credentials: &Credentials, summoner: &Summoner) {
        if now_ms().saturating_sub(self.profile_read_at) < PROFILE_REFRESH_MS {
            return;
        }
        let Some(profile) = client_data::read_profile(client, credentials).await else {
            return;
        };
        self.profile_read_at = now_ms();
        let state = (summoner.puuid.clone(), profile);
        if self.last_profile.as_ref() == Some(&state) {
            return;
        }
        self.last_profile = Some(state.clone());
        let (puuid, profile) = state;
        queue(shared, OutboxPayload::ClientProfile { puuid, riot_id: summoner.riot_id.clone(), profile }, 0);
    }

    async fn refresh_skins(&mut self, shared: &Shared, client: &reqwest::Client, credentials: &Credentials, summoner: &Summoner) {
        let puuid = summoner.puuid.as_str();
        let stale = now_ms().saturating_sub(self.skins_read_at) > SKINS_REFRESH_MS;
        if self.skins_for.as_deref() == Some(puuid) && !stale {
            return;
        }
        let Reply::Ok(data) = lcu::get(client, credentials, "/lol-inventory/v2/inventory/CHAMPION_SKIN").await else {
            return;
        };
        let Some(skins) = parse::owned_skins(&data).filter(|s| !s.is_empty()) else {
            return;
        };
        // The champions owned ride with the skins; a read that fails or comes back empty (an inventory still
        // loading) sends none, and the API keeps the last list.
        let champions = match lcu::get(client, credentials, "/lol-inventory/v2/inventory/CHAMPION").await {
            Reply::Ok(data) => parse::owned_champions(&data).filter(|c| !c.is_empty()),
            _ => None,
        };
        // Only a successful read waits ten minutes: a client still loading is asked again next tick.
        self.skins_read_at = now_ms();
        let state = (skins, champions);
        let changed = self.skins_for.as_deref() != Some(puuid) || self.last_skins.as_ref() != Some(&state);
        self.skins_for = Some(puuid.to_string());
        if changed {
            self.last_skins = Some(state.clone());
            let (skins, champions) = state;
            queue(shared, OutboxPayload::Skins { puuid: puuid.to_string(), riot_id: summoner.riot_id.clone(), skins, champions }, 0);
        }
    }
}

pub fn queue(shared: &Shared, payload: OutboxPayload, delay_ms: u64) {
    #[cfg(debug_assertions)]
    eprintln!("[desktop] queued {}", serde_json::to_value(&payload).ok().and_then(|v| v["kind"].as_str().map(str::to_string)).unwrap_or_default());
    shared.outbox.push(payload, delay_ms);
    let _ = shared.app.emit("jd://outbox", ());
}

/// Once a game is over: a custom game is read from the client's match history (match-v5 never serves
/// it); any other is left to match-v5, and a ranked one gets its LP compared once the client's counters
/// moved.
async fn finish_game(shared: Arc<Shared>, client: reqwest::Client, credentials: Credentials, tracked: Tracked) {
    let match_id = format!("{}_{}", tracked.platform_id, tracked.game_id);

    if tracked.is_custom {
        // The history has the game a few seconds to a minute after the end screen.
        for _ in 0..30 {
            tokio::time::sleep(Duration::from_secs(10)).await;
            match client_data::read_custom_game(&client, &credentials, tracked.game_id).await {
                CustomRead::Ready(payload) => {
                    queue(&shared, OutboxPayload::CustomGame { match_id, payload }, 0);
                    return;
                }
                // A practice tool run or a lobby that never filled holds nothing worth keeping.
                CustomRead::NotKeepable | CustomRead::Unreachable => return,
                CustomRead::NotYet => continue,
            }
        }
        return;
    }

    queue(
        &shared,
        OutboxPayload::GameEnded { match_id: match_id.clone(), queue_id: tracked.queue_id, puuid: tracked.puuid.clone() },
        MATCH_V5_DELAY_MS,
    );

    let Some((queue_type, before)) = tracked.before else {
        return;
    };
    // The client updates the counters once the game is processed, usually within a minute.
    for _ in 0..40 {
        tokio::time::sleep(Duration::from_secs(15)).await;
        // The reading after must be the same account's: a client restarted on another one would mix two.
        match lcu::get(&client, &credentials, "/lol-summoner/v1/current-summoner").await {
            Reply::Ok(me) if me.get("puuid").and_then(Value::as_str) == Some(tracked.puuid.as_str()) => {}
            Reply::Failed => continue,
            _ => return,
        }
        let stats = match lcu::get(&client, &credentials, "/lol-ranked/v1/current-ranked-stats").await {
            Reply::Ok(stats) => stats,
            Reply::Unreachable => return,
            Reply::Failed => continue,
        };
        let Some(after) = parse::ranked_reading(&stats, queue_type) else {
            continue;
        };
        if after.games() == before.games() + 1 {
            let report = RankReport { puuid: tracked.puuid, riot_id: tracked.riot_id, queue_type: queue_type.to_string(), before, after };
            queue(&shared, OutboxPayload::RankReport { match_id, report }, 0);
            return;
        }
        if after.games() > before.games() + 1 {
            // Another game was counted in between: this reading cannot be split.
            return;
        }
    }
}
