//! Catch-up on the client's match history, every ten minutes and on demand: a game the end-of-game path
//! missed (the app was closed, the page signed out, a game played on another machine's client) is
//! queued like one that just ended. What the page relayed is remembered on disk, so the same games are
//! not handed over again after a restart. Read-only toward the client, like the rest.

use crate::client_data::{self, CustomRead};
use crate::lcu::{self, Reply};
use crate::model::OutboxPayload;
use crate::outbox::now_ms;
use crate::{parse, watcher, Shared};
use serde_json::Value;
use std::collections::VecDeque;
use std::path::PathBuf;
use std::sync::atomic::Ordering;
use std::sync::Mutex;
use tauri::Emitter;

/// How often the history is read without being asked.
pub const SCAN_EVERY_MS: u64 = 10 * 60 * 1000;
/// How many of the latest games are looked at.
const SCAN_DEPTH: u32 = 20;
/// Older games are left alone: the API's background job had all the time it needed for those.
const MAX_AGE_MS: i64 = 14 * 24 * 60 * 60 * 1000;
/// A game that ended this recently is the end-of-game path's (match-v5 needs a minute or two).
const MIN_AGE_MS: i64 = 3 * 60 * 1000;
/// Match ids remembered as handed over, newest kept.
const REMEMBERED: usize = 1000;

/// The match ids the page already relayed, persisted as a JSON array.
pub struct HandedOff {
    path: Option<PathBuf>,
    ids: Mutex<VecDeque<String>>,
}

impl HandedOff {
    pub fn load(path: Option<PathBuf>) -> Self {
        let ids = path
            .as_ref()
            .and_then(|p| std::fs::read_to_string(p).ok())
            .and_then(|text| serde_json::from_str::<VecDeque<String>>(&text).ok())
            .unwrap_or_default();
        Self { path, ids: Mutex::new(ids) }
    }

    pub fn contains(&self, match_id: &str) -> bool {
        self.ids.lock().expect("handed-off lock").iter().any(|id| id == match_id)
    }

    pub fn add(&self, match_ids: Vec<String>) {
        if match_ids.is_empty() {
            return;
        }
        let mut ids = self.ids.lock().expect("handed-off lock");
        for id in match_ids {
            if !ids.contains(&id) {
                ids.push_back(id);
            }
        }
        while ids.len() > REMEMBERED {
            ids.pop_front();
        }
        if let Some(path) = &self.path {
            if let Some(dir) = path.parent() {
                let _ = std::fs::create_dir_all(dir);
            }
            if let Ok(text) = serde_json::to_string(&*ids) {
                let _ = std::fs::write(path, text);
            }
        }
    }
}

/// What a history game calls for.
#[derive(Debug, PartialEq)]
enum Plan {
    /// A matchmade game: the API imports it from match-v5.
    Import { match_id: String, queue_id: Option<i64> },
    /// A complete custom game: read it whole from the client.
    Custom { match_id: String, game_id: i64 },
    /// Nothing to import (practice tool, an unfilled lobby): remembered so it is not looked at again.
    Skip { match_id: String },
}

/// Decides, for each game of a history page, what to do, leaving out games too old, too fresh, or
/// already handled (`known`).
fn plan(history: &Value, now: i64, known: impl Fn(&str) -> bool) -> Vec<Plan> {
    let platform = history.get("platformId").and_then(Value::as_str).unwrap_or("EUW1");
    history
        .pointer("/games/games")
        .and_then(Value::as_array)
        .map(Vec::as_slice)
        .unwrap_or_default()
        .iter()
        .filter_map(|game| {
            let game_id = game.get("gameId").and_then(Value::as_i64)?;
            let match_id = format!("{}_{game_id}", game.get("platformId").and_then(Value::as_str).unwrap_or(platform));
            let created = game.get("gameCreation").and_then(Value::as_i64).unwrap_or(0);
            let ended = created + game.get("gameDuration").and_then(Value::as_i64).unwrap_or(0) * 1000;
            let age = now - ended;
            if !(MIN_AGE_MS..=MAX_AGE_MS).contains(&age) || known(&match_id) {
                return None;
            }
            Some(match game.get("gameType").and_then(Value::as_str) {
                Some("MATCHED_GAME") => Plan::Import { match_id, queue_id: game.get("queueId").and_then(Value::as_i64) },
                _ if parse::is_keepable_custom(game) => Plan::Custom { match_id, game_id },
                _ => Plan::Skip { match_id },
            })
        })
        .collect()
}

/// Reads the latest games and queues those not handed over yet. Returns how many were queued.
pub async fn scan(shared: &Shared) -> Result<u32, String> {
    let _running = shared.scan_lock.lock().await;
    let credentials = lcu::find_credentials().await.ok_or("Le client LoL n'est pas lancé.")?;
    let client = lcu::http_client();
    let puuid = match lcu::get(&client, &credentials, "/lol-summoner/v1/current-summoner").await {
        Reply::Ok(me) => me.get("puuid").and_then(Value::as_str).unwrap_or_default().to_string(),
        _ => return Err("Le client LoL n'est pas encore connecté à ton compte.".into()),
    };
    let path = format!("/lol-match-history/v1/products/lol/current-summoner/matches?begIndex=0&endIndex={}", SCAN_DEPTH - 1);
    let Reply::Ok(history) = lcu::get(&client, &credentials, &path).await else {
        return Err("Le client n'a pas donné son historique.".into());
    };

    let now = now_ms() as i64;
    let known = |match_id: &str| shared.handed_off.contains(match_id) || shared.outbox.has_match(match_id);
    let mut queued = 0;
    let mut skipped = Vec::new();
    for step in plan(&history, now, known) {
        match step {
            Plan::Import { match_id, queue_id } => {
                watcher::queue(shared, OutboxPayload::GameEnded { match_id, queue_id, puuid: puuid.clone() }, 0);
                queued += 1;
            }
            Plan::Custom { match_id, game_id } => match client_data::read_custom_game(&client, &credentials, game_id).await {
                CustomRead::Ready(payload) => {
                    watcher::queue(shared, OutboxPayload::CustomGame { match_id, payload }, 0);
                    queued += 1;
                }
                CustomRead::NotKeepable => skipped.push(match_id),
                CustomRead::NotYet | CustomRead::Unreachable => {}
            },
            Plan::Skip { match_id } => skipped.push(match_id),
        }
    }
    shared.handed_off.add(skipped);

    #[cfg(debug_assertions)]
    eprintln!("[desktop] history scanned: {queued} game(s) queued");
    shared.history_synced_at.store(now as u64, Ordering::Relaxed);
    let status = {
        let mut status = shared.status.lock().expect("status lock");
        status.history_synced_at = Some(now as u64);
        status.clone()
    };
    let _ = shared.app.emit("jd://status", status);
    Ok(queued)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    const NOW: i64 = 1_800_000_000_000;

    fn game(id: i64, kind: &str, mode: &str, result: &str, ended_ago_ms: i64) -> Value {
        json!({ "gameId": id, "platformId": "EUW1", "gameType": kind, "gameMode": mode, "endOfGameResult": result,
                "queueId": 420, "gameCreation": NOW - ended_ago_ms - 1_800_000, "gameDuration": 1800 })
    }

    #[test]
    fn plan_imports_recent_unknown_games_only() {
        let minutes = 60 * 1000;
        let history = json!({ "platformId": "EUW1", "games": { "games": [
            game(1, "MATCHED_GAME", "CLASSIC", "GameComplete", 30 * minutes),
            game(2, "MATCHED_GAME", "CLASSIC", "GameComplete", minutes),
            game(3, "MATCHED_GAME", "CLASSIC", "GameComplete", 20 * 24 * 60 * minutes),
            game(4, "CUSTOM_GAME", "CLASSIC", "GameComplete", 60 * minutes),
            game(5, "CUSTOM_GAME", "PRACTICETOOL", "Abort_TooFewPlayers", 60 * minutes),
            game(6, "MATCHED_GAME", "CLASSIC", "GameComplete", 90 * minutes)
        ]}});
        let steps = plan(&history, NOW, |id| id == "EUW1_6");
        assert_eq!(steps, vec![
            Plan::Import { match_id: "EUW1_1".into(), queue_id: Some(420) },
            Plan::Custom { match_id: "EUW1_4".into(), game_id: 4 },
            Plan::Skip { match_id: "EUW1_5".into() },
        ]);
    }

    #[test]
    fn handed_off_keeps_the_newest_and_persists() {
        let path = std::env::temp_dir().join(format!("jd-handed-off-{}.json", std::process::id()));
        let _ = std::fs::remove_file(&path);
        let handed = HandedOff::load(Some(path.clone()));
        handed.add(vec!["EUW1_1".into(), "EUW1_2".into(), "EUW1_1".into()]);
        assert!(handed.contains("EUW1_2"));
        let reloaded = HandedOff::load(Some(path.clone()));
        assert!(reloaded.contains("EUW1_1"));
        assert!(!reloaded.contains("EUW1_3"));
        let _ = std::fs::remove_file(&path);
    }
}
