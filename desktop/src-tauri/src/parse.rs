//! Pure readings of the League client's JSON. No I/O, so every rule here is unit-tested.

use crate::model::{ChampSelect, ChampSelectBans, ChampSelectCell, ClientGame, ClientHonor, ClientProfileQueue, ClientSeason};
use crate::model::{ClientChampionSkins, ClientCustomGame, ClientRankedQueue, ClientSkin};
use crate::model::{EndOfGame, Friend, Lobby, LobbyMember, LiveStats, MasteryGain, QueueSearch, ReadyCheck, TeamScore};
use crate::model::{LiveEnemy, LiveGame, RankReading};
use serde_json::Value;
use std::collections::BTreeMap;

/// match-v5 queue id -> league-v4 queue type, for the two ranked queues.
pub fn ranked_queue_type(queue_id: Option<i64>) -> Option<&'static str> {
    match queue_id {
        Some(420) => Some("RANKED_SOLO_5x5"),
        Some(440) => Some("RANKED_FLEX_SR"),
        _ => None,
    }
}

/// League's champion keys stay under this. The client also lists the champions of a separate mode
/// (ids 60001 and up, aliases `Jade_…`, skins named "… Classic"), which Data Dragon has no art for and
/// which no Summoner's Rift game ever uses: they are left out everywhere.
const MAX_CHAMPION_KEY: u64 = 1000;

fn is_league_champion(key: u64) -> bool {
    key > 0 && key < MAX_CHAMPION_KEY
}

/// Owned skins by champion key, base skins left out (skin id = champion key * 1000 + skin number).
/// Accepts the shapes of `/lol-inventory/v2/inventory/CHAMPION_SKIN` and of the older inventory routes.
pub fn owned_skins(data: &Value) -> Option<BTreeMap<String, Vec<u32>>> {
    let items = data.as_array()?;
    let mut out: BTreeMap<String, Vec<u32>> = BTreeMap::new();
    for item in items {
        let id = item.get("itemId").or_else(|| item.get("id")).and_then(Value::as_u64).unwrap_or(0);
        let owned = match item.get("ownershipType").and_then(Value::as_str) {
            Some(kind) => kind == "OWNED",
            None => item.pointer("/ownership/owned").and_then(Value::as_bool).unwrap_or(false),
        };
        let num = (id % 1000) as u32;
        if id == 0 || !owned || num == 0 || !is_league_champion(id / 1000) {
            continue;
        }
        out.entry((id / 1000).to_string()).or_default().push(num);
    }
    for list in out.values_mut() {
        list.sort_unstable();
        list.dedup();
    }
    Some(out)
}

/// Owned champions by key, from `/lol-inventory/v2/inventory/CHAMPION` (or `champions-minimal`): bought, not a
/// free rotation's or a rental. None when the answer is not a list; an empty list while the client is still
/// loading its inventory.
pub fn owned_champions(data: &Value) -> Option<Vec<String>> {
    let items = data.as_array()?;
    let mut out: Vec<u64> = items
        .iter()
        .filter_map(|item| {
            let key = item.get("itemId").or_else(|| item.get("id")).and_then(Value::as_u64)?;
            let owned = match item.get("ownershipType").and_then(Value::as_str) {
                Some(kind) => kind == "OWNED",
                None => item.pointer("/ownership/owned").and_then(Value::as_bool).unwrap_or(false),
            };
            (owned && is_league_champion(key)).then_some(key)
        })
        .collect();
    out.sort_unstable();
    out.dedup();
    Some(out.into_iter().map(|key| key.to_string()).collect())
}

/// One queue of `/lol-ranked/v1/current-ranked-stats`. None while unranked (placements): there is no
/// LP to compare yet.
pub fn ranked_reading(data: &Value, queue_type: &str) -> Option<RankReading> {
    let queue = data.get("queueMap").and_then(|map| map.get(queue_type)).or_else(|| {
        data.get("queues")?.as_array()?.iter().find(|q| q.get("queueType").and_then(Value::as_str) == Some(queue_type))
    })?;
    let tier = queue.get("tier").and_then(Value::as_str).unwrap_or("").to_uppercase();
    if tier.is_empty() || tier == "NONE" || tier == "UNRANKED" {
        return None;
    }
    Some(RankReading {
        tier,
        division: queue.get("division").and_then(Value::as_str).unwrap_or("").to_string(),
        league_points: queue.get("leaguePoints").and_then(Value::as_i64).unwrap_or(0),
        wins: queue.get("wins").and_then(Value::as_i64).unwrap_or(0),
        losses: queue.get("losses").and_then(Value::as_i64).unwrap_or(0),
    })
}

/// The Data Dragon id inside the game's raw champion name: `game_character_displayname_Aatrox` in older patches,
/// `Character_Aatrox_Name` since late 2026 (seen on 2026-12-10). The API reads both forms too, for older apps.
fn champion_id(player: &Value) -> Option<String> {
    let raw = player.get("rawChampionName").and_then(Value::as_str)?.trim();
    let id = match raw.strip_prefix("game_character_displayname_") {
        Some(id) => id,
        None => raw.strip_prefix("Character_").and_then(|rest| rest.strip_suffix("_Name")).unwrap_or(raw),
    };
    (!id.is_empty()).then(|| id.to_string())
}

fn names(player: &Value) -> Vec<String> {
    ["riotId", "riotIdGameName", "summonerName"]
        .iter()
        .filter_map(|key| player.get(*key).and_then(Value::as_str))
        .filter(|name| !name.is_empty())
        .map(str::to_lowercase)
        .collect()
}

/// The game in progress as the run reads it: my champion, my items and position, my kills and assists on each enemy
/// and the skin it wears.
pub fn live_game(data: &Value, game_id: i64, queue_id: Option<i64>) -> Option<LiveGame> {
    let players = data.get("allPlayers")?.as_array()?;
    let my_names = names(data.get("activePlayer")?);
    let me = players.iter().find(|p| names(p).iter().any(|n| my_names.contains(n)))?;
    let my_team = me.get("team").and_then(Value::as_str);
    let me_names = names(me);
    let kills: Vec<&Value> = data
        .pointer("/events/Events")
        .and_then(Value::as_array)
        .map(|events| events.iter().filter(|e| e.get("EventName").and_then(Value::as_str) == Some("ChampionKill")).collect())
        .unwrap_or_default();
    let lower = |event: &Value, key: &str| event.get(key).and_then(Value::as_str).unwrap_or("").to_lowercase();

    let enemies = players
        .iter()
        .filter(|p| p.get("team").and_then(Value::as_str) != my_team)
        .filter_map(|p| {
            let champion_id = champion_id(p)?;
            let enemy_names = names(p);
            let on_it: Vec<&&Value> = kills.iter().filter(|k| enemy_names.contains(&lower(k, "VictimName"))).collect();
            let kills_by_me = on_it.iter().filter(|k| me_names.contains(&lower(k, "KillerName"))).count() as u32;
            let assists_by_me = on_it
                .iter()
                .filter(|k| {
                    k.get("Assisters")
                        .and_then(Value::as_array)
                        .is_some_and(|names| names.iter().filter_map(Value::as_str).any(|name| me_names.contains(&name.to_lowercase())))
                })
                .count() as u32;
            let skin_num = p.get("skinID").and_then(Value::as_u64).unwrap_or(0) as u32;
            Some(LiveEnemy { champion_id, kills_by_me, assists_by_me, skin_num })
        })
        .collect();

    Some(LiveGame {
        game_id: game_id.to_string(),
        champion_id: champion_id(me)?,
        game_time: data.pointer("/gameData/gameTime").and_then(Value::as_f64).unwrap_or(0.0).max(0.0).round() as u64,
        queue_id,
        enemies,
        items: me
            .get("items")
            .and_then(Value::as_array)
            .map(|items| items.iter().filter_map(|i| i.get("itemID").and_then(Value::as_i64)).filter(|id| *id > 0).collect())
            .unwrap_or_default(),
        position: me
            .get("position")
            .and_then(Value::as_str)
            .map(|position| position.trim().to_uppercase())
            .filter(|position| !position.is_empty() && position != "NONE"),
    })
}

/// Solo/Duo and Flex from `/lol-ranked/v1/current-ranked-stats`, in that order.
pub fn ranked_queues(data: &Value) -> Vec<ClientRankedQueue> {
    ["RANKED_SOLO_5x5", "RANKED_FLEX_SR"]
        .iter()
        .filter_map(|queue_type| {
            let queue = data.pointer(&format!("/queueMap/{queue_type}"))?;
            let tier = queue.get("tier").and_then(Value::as_str).unwrap_or_default().to_string();
            let division = queue.get("division").and_then(Value::as_str).unwrap_or_default();
            Some(ClientRankedQueue {
                queue_type: queue_type.to_string(),
                division: if tier.is_empty() || division == "NA" { String::new() } else { division.to_string() },
                tier,
                league_points: queue.get("leaguePoints").and_then(Value::as_i64).unwrap_or(0) as i32,
                wins: queue.get("wins").and_then(Value::as_u64).unwrap_or(0) as u32,
                losses: queue.get("losses").and_then(Value::as_u64).unwrap_or(0) as u32,
                provisional_games_remaining: queue.get("provisionalGamesRemaining").and_then(Value::as_u64).unwrap_or(0) as u32,
                decay_days: decay_days(queue),
            })
        })
        .collect()
}

/// Owned skins from `skins-minimal`, named after `champions-minimal`; also the count of owned champions.
pub fn client_skins(skins: &Value, champions: &Value) -> (Vec<ClientChampionSkins>, u32) {
    let champions = champions.as_array().map(Vec::as_slice).unwrap_or_default();
    let owned = |entry: &Value| entry.pointer("/ownership/owned").and_then(Value::as_bool).unwrap_or(false);
    let league = |entry: &Value| entry.get("id").and_then(Value::as_u64).is_some_and(is_league_champion);
    let champions_owned = champions.iter().filter(|c| owned(c) && league(c)).count() as u32;

    let mut grouped: BTreeMap<u32, Vec<ClientSkin>> = BTreeMap::new();
    for skin in skins.as_array().map(Vec::as_slice).unwrap_or_default() {
        if !owned(skin) || skin.get("isBase").and_then(Value::as_bool).unwrap_or(false) {
            continue;
        }
        let (Some(id), Some(champion_id)) = (
            skin.get("id").and_then(Value::as_u64),
            skin.get("championId").and_then(Value::as_u64),
        ) else {
            continue;
        };
        if !is_league_champion(champion_id) {
            continue;
        }
        let name = skin.get("name").and_then(Value::as_str).unwrap_or_default().to_string();
        grouped.entry(champion_id as u32).or_default().push(ClientSkin { id: id as u32, num: (id % 1000) as u32, name });
    }

    let mut result: Vec<ClientChampionSkins> = grouped
        .into_iter()
        .map(|(champion_id, mut skins)| {
            skins.sort_by_key(|skin| skin.num);
            let champion = champions.iter().find(|c| c.get("id").and_then(Value::as_u64) == Some(champion_id as u64));
            let text = |key: &str| champion.and_then(|c| c.get(key)).and_then(Value::as_str).unwrap_or_default().to_string();
            ClientChampionSkins { champion_id, champion_name: text("name"), champion_alias: text("alias"), skins }
        })
        .collect();
    result.sort_by_key(|champion| champion.champion_name.to_lowercase());
    (result, champions_owned)
}

/// A custom game worth keeping: complete, and not the practice tool.
pub fn is_keepable_custom(game: &Value) -> bool {
    game.get("gameType").and_then(Value::as_str) == Some("CUSTOM_GAME")
        && game.get("endOfGameResult").and_then(Value::as_str) == Some("GameComplete")
        && game.get("gameMode").and_then(Value::as_str) != Some("PRACTICETOOL")
}

/// The custom games of a `/lol-match-history/v1/products/lol/current-summoner/matches` page, whose
/// games carry the signed-in player only.
pub fn client_custom_games(history: &Value, champions: Option<&Value>) -> Vec<ClientCustomGame> {
    let champions = champions.and_then(Value::as_array).map(Vec::as_slice).unwrap_or_default();
    let platform = history.get("platformId").and_then(Value::as_str).unwrap_or("EUW1");
    history
        .pointer("/games/games")
        .and_then(Value::as_array)
        .map(Vec::as_slice)
        .unwrap_or_default()
        .iter()
        .filter(|game| is_keepable_custom(game))
        .filter_map(|game| {
            let game_id = game.get("gameId").and_then(Value::as_i64)?;
            let me = game.pointer("/participants/0")?;
            let stat = |key: &str| me.pointer(&format!("/stats/{key}")).and_then(Value::as_u64).unwrap_or(0) as u32;
            let champion_id = me.get("championId").and_then(Value::as_u64).unwrap_or(0);
            let champion = champions.iter().find(|c| c.get("id").and_then(Value::as_u64) == Some(champion_id));
            let text = |key: &str| champion.and_then(|c| c.get(key)).and_then(Value::as_str).unwrap_or_default().to_string();
            Some(ClientCustomGame {
                match_id: format!("{}_{game_id}", game.get("platformId").and_then(Value::as_str).unwrap_or(platform)),
                game_id,
                created_at: game.get("gameCreation").and_then(Value::as_i64).unwrap_or(0),
                duration_seconds: game.get("gameDuration").and_then(Value::as_u64).unwrap_or(0) as u32,
                queue_id: game.get("queueId").and_then(Value::as_i64).unwrap_or(0),
                game_mode: game.get("gameMode").and_then(Value::as_str).unwrap_or_default().to_string(),
                champion_id: champion_id as u32,
                champion_name: text("name"),
                champion_alias: text("alias"),
                win: me.pointer("/stats/win").and_then(Value::as_bool).unwrap_or(false),
                kills: stat("kills"),
                deaths: stat("deaths"),
                assists: stat("assists"),
            })
        })
        .collect()
}

/// The signed-in account's Riot ID, "Name#TAG", or nothing when either half is missing: the API names
/// accounts by the full Riot ID, and a bare name or an empty tag would only be refused there.
pub fn riot_id(summoner: &Value) -> Option<String> {
    let part = |key: &str| summoner.get(key).and_then(Value::as_str).map(str::trim).filter(|s| !s.is_empty());
    Some(format!("{}#{}", part("gameName")?, part("tagLine")?))
}

// --- From 1.5.0: the client's phases, its friends and what the profile report carries -----------------

fn text(value: &Value, key: &str) -> Option<String> {
    value.get(key).and_then(Value::as_str).map(str::trim).filter(|s| !s.is_empty()).map(str::to_string)
}

fn number(value: &Value, key: &str) -> Option<f64> {
    value.get(key).and_then(Value::as_f64).filter(|n| n.is_finite())
}

fn seconds(value: &Value, key: &str) -> Option<u32> {
    number(value, key).filter(|n| *n >= 0.0).map(|n| n.round() as u32)
}

/// "Name#TAG" from a pair of fields, None when either half is missing.
fn riot_id_of(value: &Value, name: &str, tag: &str) -> Option<String> {
    Some(format!("{}#{}", text(value, name)?, text(value, tag)?))
}

/// A tier or division of `current-ranked-stats`, None for its words for nothing (`""`, `NA`, `NONE`, `UNRANKED`).
fn rank_part(queue: &Value, key: &str) -> Option<String> {
    let part = text(queue, key)?.to_uppercase();
    (!matches!(part.as_str(), "NA" | "NONE" | "UNRANKED")).then_some(part)
}

fn ranked_queue<'a>(data: &'a Value, queue_type: &str) -> Option<&'a Value> {
    data.get("queueMap").and_then(|map| map.get(queue_type)).or_else(|| {
        data.get("queues")?.as_array()?.iter().find(|q| q.get("queueType").and_then(Value::as_str) == Some(queue_type))
    })
}

/// Days before inactivity costs LP, read in a queue's `warnings` (Diamond and above only).
pub fn decay_days(queue: &Value) -> Option<u32> {
    let warnings = queue.get("warnings").filter(|w| w.is_object())?;
    warnings.get("daysUntilDecay").and_then(Value::as_i64).filter(|d| *d >= 0).map(|d| d as u32)
}

/// Each ranked queue's peak of the running split, and the end and peak of the split before, from
/// `/lol-ranked/v1/current-ranked-stats` (read on 2026-12-13: `highestTier`, `previousSeasonEndTier`…).
pub fn client_profile_queues(stats: &Value) -> Vec<ClientProfileQueue> {
    ["RANKED_SOLO_5x5", "RANKED_FLEX_SR"]
        .iter()
        .filter_map(|queue_type| {
            let queue = ranked_queue(stats, queue_type)?;
            Some(ClientProfileQueue {
                queue_type: queue_type.to_string(),
                highest_tier: rank_part(queue, "highestTier"),
                highest_division: rank_part(queue, "highestDivision"),
                previous_end_tier: rank_part(queue, "previousSeasonEndTier"),
                previous_end_division: rank_part(queue, "previousSeasonEndDivision"),
                previous_highest_tier: rank_part(queue, "previousSeasonHighestTier"),
                previous_highest_division: rank_part(queue, "previousSeasonHighestDivision"),
            })
        })
        .collect()
}

/// The split running now, from `/lol-seasons/v1/season/product/LOL`.
pub fn client_season(product: &Value) -> Option<ClientSeason> {
    let id = product.get("seasonId").and_then(Value::as_i64).filter(|id| *id > 0)?;
    let start = product.get("seasonStart").and_then(Value::as_u64).filter(|ms| *ms > 0)?;
    let end = product.get("seasonEnd").and_then(Value::as_u64).filter(|ms| *ms > start)?;
    let meta = |key: &str| product.pointer(&format!("/metadata/{key}")).and_then(Value::as_u64).filter(|n| *n > 0).map(|n| n as u32);
    Some(ClientSeason { id, split: meta("currentSplit"), total_splits: meta("totalSplit"), start, end })
}

/// The split before, from `/lol-summoner-profiles/v1/get-lol-eos-rewards-view`.
pub fn previous_season_id(view: &Value) -> Option<i64> {
    view.get("seasonId").and_then(Value::as_i64).filter(|id| *id > 0)
}

/// Honor, from `/lol-honor-v2/v1/profile`.
pub fn honor(profile: &Value) -> Option<ClientHonor> {
    let level = profile.get("honorLevel").and_then(Value::as_u64).filter(|l| *l <= 10)? as u32;
    let checkpoint = profile.get("checkpoint").and_then(Value::as_i64).filter(|c| (0..=10).contains(c)).map(|c| c as u32);
    Some(ClientHonor { level, checkpoint })
}

/// `General.WindowMode` of `/lol-game-settings/v1/game-settings`.
pub fn window_mode(settings: &Value) -> Option<String> {
    let mode = match settings.pointer("/General/WindowMode").and_then(Value::as_i64)? {
        0 => "fullscreen",
        1 => "windowed",
        2 => "borderless",
        _ => return None,
    };
    Some(mode.to_string())
}

/// The lobby of `/lol-lobby/v2/lobby`.
pub fn lobby(data: &Value, my_puuid: &str) -> Option<Lobby> {
    let members = data.get("members")?.as_array()?;
    Some(Lobby {
        queue_id: data.pointer("/gameConfig/queueId").and_then(Value::as_i64).filter(|q| *q > 0),
        members: members
            .iter()
            .map(|member| LobbyMember {
                riot_id: riot_id_of(member, "gameName", "gameTag").or_else(|| riot_id_of(member, "gameName", "tagLine")),
                leader: member.get("isLeader").and_then(Value::as_bool).unwrap_or(false),
                me: !my_puuid.is_empty() && member.get("puuid").and_then(Value::as_str) == Some(my_puuid),
                positions: ["firstPositionPreference", "secondPositionPreference"]
                    .iter()
                    .filter_map(|key| rank_part(member, key))
                    .collect(),
            })
            .collect(),
    })
}

/// The queue search of `/lol-matchmaking/v1/search`.
pub fn queue_search(data: &Value) -> Option<QueueSearch> {
    let state = text(data, "searchState")?;
    let penalty = data
        .get("errors")
        .and_then(Value::as_array)
        .and_then(|errors| errors.iter().filter_map(|e| seconds(e, "penaltyTimeRemaining")).max())
        .or_else(|| data.get("lowPriorityData").and_then(|low| seconds(low, "penaltyTimeRemaining")))
        .unwrap_or(0);
    let ready_check = data.get("readyCheck").and_then(|check| {
        let state = text(check, "state")?;
        (state != "Invalid").then(|| ReadyCheck {
            state,
            response: text(check, "playerResponse").unwrap_or_else(|| "None".into()),
            seconds: seconds(check, "timer").unwrap_or(0),
        })
    });
    Some(QueueSearch {
        state,
        seconds_in_queue: seconds(data, "timeInQueue").unwrap_or(0),
        estimated_seconds: seconds(data, "estimatedQueueTime").filter(|s| *s > 0),
        penalty_seconds: penalty,
        ready_check,
    })
}

/// The champion select of `/lol-champ-select/v1/session`.
pub fn champ_select(data: &Value) -> Option<ChampSelect> {
    let my_team = data.get("myTeam")?.as_array()?;
    let their_team = data.get("theirTeam").and_then(Value::as_array).map(Vec::as_slice).unwrap_or_default();
    let local = data.get("localPlayerCellId").and_then(Value::as_i64);
    let actions: Vec<&Value> = data
        .get("actions")
        .and_then(Value::as_array)
        .map(|turns| turns.iter().filter_map(Value::as_array).flatten().collect())
        .unwrap_or_default();
    let locked = |cell: i64| {
        actions.iter().any(|a| {
            a.get("type").and_then(Value::as_str) == Some("pick")
                && a.get("actorCellId").and_then(Value::as_i64) == Some(cell)
                && a.get("completed").and_then(Value::as_bool).unwrap_or(false)
        })
    };
    let champion = |value: &Value, key: &str| value.get(key).and_then(Value::as_u64).filter(|id| is_league_champion(*id)).map(|id| id as u32);
    let cells = |team: &[Value]| -> Vec<ChampSelectCell> {
        team.iter()
            .filter_map(|cell| {
                let cell_id = cell.get("cellId").and_then(Value::as_i64)?;
                Some(ChampSelectCell {
                    cell_id,
                    champion_id: champion(cell, "championId").or_else(|| champion(cell, "championPickIntent")),
                    locked: locked(cell_id),
                    position: rank_part(cell, "assignedPosition"),
                    riot_id: riot_id_of(cell, "gameName", "tagLine"),
                    me: local == Some(cell_id),
                })
            })
            .collect()
    };
    let my_cells = cells(my_team);

    // Bans: the session's lists when it fills them, else the completed ban turns, split by the banner's team.
    let listed = |key: &str| -> Vec<u32> {
        data.pointer(&format!("/bans/{key}"))
            .and_then(Value::as_array)
            .map(|ids| ids.iter().filter_map(Value::as_u64).filter(|id| is_league_champion(*id)).map(|id| id as u32).collect())
            .unwrap_or_default()
    };
    let mut bans = ChampSelectBans { mine: listed("myTeamBans"), theirs: listed("theirTeamBans") };
    if bans.mine.is_empty() && bans.theirs.is_empty() {
        for action in &actions {
            let done = action.get("completed").and_then(Value::as_bool).unwrap_or(false);
            if action.get("type").and_then(Value::as_str) != Some("ban") || !done {
                continue;
            }
            let Some(id) = champion(action, "championId") else { continue };
            let actor = action.get("actorCellId").and_then(Value::as_i64);
            if my_cells.iter().any(|cell| Some(cell.cell_id) == actor) {
                bans.mine.push(id);
            } else {
                bans.theirs.push(id);
            }
        }
    }

    Some(ChampSelect {
        phase: data.pointer("/timer/phase").and_then(Value::as_str).map(str::to_string),
        seconds_left: data
            .pointer("/timer/adjustedTimeLeftInPhase")
            .and_then(Value::as_f64)
            .filter(|ms| *ms >= 0.0)
            .map(|ms| (ms / 1000.0).ceil() as u32),
        my_team: my_cells,
        their_team: cells(their_team),
        bans,
    })
}

/// What a scoreboard shows of the game in progress, from the Live Client Data answer `live_game` reads.
pub fn live_stats(data: &Value) -> Option<LiveStats> {
    let players = data.get("allPlayers")?.as_array()?;
    let active = data.get("activePlayer")?;
    let my_names = names(active);
    let me = players.iter().find(|p| names(p).iter().any(|n| my_names.contains(n)))?;
    let my_team = me.get("team").and_then(Value::as_str)?;
    let score = |player: &Value, key: &str| player.pointer(&format!("/scores/{key}")).and_then(Value::as_f64).unwrap_or(0.0).max(0.0) as u32;
    let team_of = |name: &str| {
        let name = name.to_lowercase();
        players.iter().find(|p| names(p).contains(&name)).and_then(|p| p.get("team").and_then(Value::as_str))
    };

    let mut mine = TeamScore::default();
    let mut theirs = TeamScore::default();
    for player in players {
        let side = if player.get("team").and_then(Value::as_str) == Some(my_team) { &mut mine } else { &mut theirs };
        side.kills += score(player, "kills");
    }
    // A structure's name says whose it was (`Turret_T1_…` is ORDER's): it counts for the other side.
    let own_structure = |name: &str| if name.contains("_T1_") { Some("ORDER") } else if name.contains("_T2_") { Some("CHAOS") } else { None };
    for event in data.pointer("/events/Events").and_then(Value::as_array).map(Vec::as_slice).unwrap_or_default() {
        let killer = event.get("KillerName").and_then(Value::as_str).unwrap_or_default();
        let side = match event.get("EventName").and_then(Value::as_str) {
            Some("TurretKilled") => event.get("TurretKilled").and_then(Value::as_str).and_then(own_structure).map(|owner| (owner != my_team, "tower")),
            Some("DragonKill") => team_of(killer).map(|team| (team == my_team, "dragon")),
            Some("BaronKill") => team_of(killer).map(|team| (team == my_team, "baron")),
            Some("HeraldKill") => team_of(killer).map(|team| (team == my_team, "herald")),
            _ => None,
        };
        if let Some((ours, kind)) = side {
            let team = if ours { &mut mine } else { &mut theirs };
            match kind {
                "tower" => team.towers += 1,
                "dragon" => team.dragons += 1,
                "baron" => team.barons += 1,
                _ => team.heralds += 1,
            }
        }
    }

    Some(LiveStats {
        level: me.get("level").and_then(Value::as_u64).unwrap_or(0) as u32,
        gold: active.get("currentGold").and_then(Value::as_f64).unwrap_or(0.0).max(0.0) as u32,
        kills: score(me, "kills"),
        deaths: score(me, "deaths"),
        assists: score(me, "assists"),
        creep_score: score(me, "creepScore"),
        ward_score: score(me, "wardScore"),
        my_team: mine,
        their_team: theirs,
    })
}

/// The game just ended, from `/lol-end-of-game/v1/eog-stats-block` and, when given,
/// `/lol-end-of-game/v1/champion-mastery-updates`.
pub fn end_of_game(block: &Value, mastery: Option<&Value>) -> Option<EndOfGame> {
    let game_id = block.get("gameId").and_then(Value::as_i64).filter(|id| *id > 0)?;
    let local = block.get("localPlayer");
    let stat = |key: &str| local.and_then(|p| p.pointer(&format!("/stats/{key}"))).and_then(Value::as_f64).unwrap_or(0.0).max(0.0) as u32;
    let team_id = local.and_then(|p| p.get("teamId")).and_then(Value::as_i64);
    let win = block.get("teams").and_then(Value::as_array).and_then(|teams| {
        teams
            .iter()
            .find(|team| team.get("teamId").and_then(Value::as_i64) == team_id)
            .and_then(|team| team.get("isWinningTeam").and_then(Value::as_bool))
    });
    let mastery = mastery.and_then(|m| {
        let champion_id = m.get("championId").and_then(Value::as_u64).filter(|id| is_league_champion(*id))? as u32;
        Some(MasteryGain {
            champion_id,
            level: m.get("championLevel").and_then(Value::as_u64).unwrap_or(0) as u32,
            points_gained: m.get("pointsGained").or_else(|| m.get("championPointsGained")).and_then(Value::as_i64).unwrap_or(0),
            leveled_up: m.get("hasLeveledUp").or_else(|| m.get("levelUp")).and_then(Value::as_bool).unwrap_or(false),
        })
    });
    Some(EndOfGame {
        game_id,
        champion_id: local.and_then(|p| p.get("championId")).and_then(Value::as_u64).filter(|id| is_league_champion(*id)).map(|id| id as u32),
        win,
        kills: stat("CHAMPIONS_KILLED"),
        deaths: stat("NUM_DEATHS"),
        assists: stat("ASSISTS"),
        duration_seconds: block.get("gameLength").and_then(Value::as_u64).unwrap_or(0) as u32,
        mastery,
    })
}

/// League friends online, from `/lol-chat/v1/friends`: offline ones and other games' are left out.
pub fn friends(data: &Value) -> Vec<Friend> {
    data.as_array()
        .map(Vec::as_slice)
        .unwrap_or_default()
        .iter()
        .filter_map(|friend| {
            let availability = text(friend, "availability")?;
            if availability == "offline" {
                return None;
            }
            let product = text(friend, "product").unwrap_or_default();
            if !product.is_empty() && product != "league_of_legends" {
                return None;
            }
            let lol = friend.get("lol");
            let lol_text = |key: &str| lol.and_then(|l| text(l, key));
            Some(Friend {
                riot_id: riot_id_of(friend, "gameName", "gameTag")?,
                availability,
                game_status: lol_text("gameStatus"),
                champion_id: lol_text("championId").and_then(|id| id.parse::<u64>().ok()).filter(|id| is_league_champion(*id)).map(|id| id as u32),
                queue_id: lol_text("queueId").and_then(|id| id.parse::<i64>().ok()).filter(|id| *id > 0),
                since: lol_text("timeStamp").and_then(|at| at.parse::<u64>().ok()).filter(|at| *at > 0),
            })
        })
        .collect()
}

/// Every game of a history page (the signed-in player's side only), newest first as the client lists them.
pub fn client_games(history: &Value) -> Vec<ClientGame> {
    let platform = history.get("platformId").and_then(Value::as_str).unwrap_or("EUW1");
    history
        .pointer("/games/games")
        .and_then(Value::as_array)
        .map(Vec::as_slice)
        .unwrap_or_default()
        .iter()
        .filter_map(|game| {
            let game_id = game.get("gameId").and_then(Value::as_i64)?;
            let me = game.pointer("/participants/0")?;
            let stat = |key: &str| me.pointer(&format!("/stats/{key}")).and_then(Value::as_u64).unwrap_or(0) as u32;
            Some(ClientGame {
                match_id: format!("{}_{game_id}", game.get("platformId").and_then(Value::as_str).unwrap_or(platform)),
                game_id,
                created_at: game.get("gameCreation").and_then(Value::as_i64).unwrap_or(0),
                duration_seconds: game.get("gameDuration").and_then(Value::as_u64).unwrap_or(0) as u32,
                queue_id: game.get("queueId").and_then(Value::as_i64).unwrap_or(0),
                game_mode: game.get("gameMode").and_then(Value::as_str).unwrap_or_default().to_string(),
                custom: game.get("gameType").and_then(Value::as_str) == Some("CUSTOM_GAME"),
                complete: game.get("endOfGameResult").and_then(Value::as_str).is_none_or(|r| r == "GameComplete"),
                champion_id: me.get("championId").and_then(Value::as_u64).unwrap_or(0) as u32,
                win: me.pointer("/stats/win").and_then(Value::as_bool).unwrap_or(false),
                kills: stat("kills"),
                deaths: stat("deaths"),
                assists: stat("assists"),
            })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn riot_id_needs_both_halves() {
        assert_eq!(riot_id(&json!({ "gameName": "LeadOn", "tagLine": "EUW" })).as_deref(), Some("LeadOn#EUW"));
        assert_eq!(riot_id(&json!({ "gameName": "LeadOn", "tagLine": "" })), None);
        assert_eq!(riot_id(&json!({ "displayName": "LeadOn" })), None);
    }

    #[test]
    fn skins_leave_base_skins_and_unowned_out() {
        let data = json!([
            { "itemId": 103000, "ownershipType": "OWNED" },
            { "itemId": 103001, "ownershipType": "OWNED" },
            { "itemId": 103002, "ownershipType": "RENTED" },
            { "itemId": 266003, "ownership": { "owned": true } },
            { "itemId": 266003, "ownership": { "owned": true } },
            { "itemId": 60001301, "ownershipType": "OWNED" }
        ]);
        let skins = owned_skins(&data).unwrap();
        assert_eq!(skins.get("103"), Some(&vec![1]));
        assert_eq!(skins.get("266"), Some(&vec![3]));
        assert_eq!(skins.len(), 2);
    }

    #[test]
    fn champions_keep_only_the_bought_ones() {
        let data = json!([
            { "itemId": 103, "ownershipType": "OWNED" },
            { "itemId": 266, "ownershipType": "F2P" },
            { "itemId": 1, "ownershipType": "RENTED" },
            { "id": 22, "ownership": { "owned": true } },
            { "id": 23, "ownership": { "owned": false } },
            { "itemId": 103, "ownershipType": "OWNED" },
            { "itemId": 1001, "ownershipType": "OWNED" }
        ]);
        assert_eq!(owned_champions(&data), Some(vec!["22".to_string(), "103".to_string()]));
        assert_eq!(owned_champions(&json!({ "errorCode": "x" })), None);
    }

    #[test]
    fn ranked_reading_skips_placements() {
        let data = json!({ "queueMap": {
            "RANKED_SOLO_5x5": { "tier": "GOLD", "division": "II", "leaguePoints": 40, "wins": 10, "losses": 8 },
            "RANKED_FLEX_SR": { "tier": "", "division": "NA", "leaguePoints": 0, "wins": 0, "losses": 0 }
        }});
        let solo = ranked_reading(&data, "RANKED_SOLO_5x5").unwrap();
        assert_eq!((solo.tier.as_str(), solo.league_points, solo.games()), ("GOLD", 40, 18));
        assert!(ranked_reading(&data, "RANKED_FLEX_SR").is_none());
    }

    #[test]
    fn live_game_counts_my_kills_per_enemy() {
        let data = json!({
            "activePlayer": { "riotId": "Me#EUW" },
            "allPlayers": [
                { "riotId": "Me#EUW", "team": "ORDER", "rawChampionName": "game_character_displayname_Ahri", "skinID": 0, "position": "utility",
                  "items": [{ "itemID": 3089, "slot": 0 }, { "itemID": 1056, "slot": 1 }, { "itemID": 3340, "slot": 6 }] },
                { "riotId": "Foe#EUW", "team": "CHAOS", "rawChampionName": "game_character_displayname_Zed", "skinID": 4 },
                { "riotId": "Other#EUW", "team": "CHAOS", "rawChampionName": "Character_Lux_Name", "skinID": 0 },
                { "riotId": "Mate#EUW", "team": "ORDER", "rawChampionName": "game_character_displayname_Leona", "skinID": 0 }
            ],
            "events": { "Events": [
                { "EventName": "ChampionKill", "KillerName": "Me#EUW", "VictimName": "Foe#EUW" },
                { "EventName": "ChampionKill", "KillerName": "Me#EUW", "VictimName": "Foe#EUW" },
                { "EventName": "ChampionKill", "KillerName": "Mate#EUW", "VictimName": "Other#EUW", "Assisters": ["Me#EUW"] },
                { "EventName": "ChampionKill", "KillerName": "Mate#EUW", "VictimName": "Foe#EUW", "Assisters": ["Mate2#EUW"] }
            ]},
            "gameData": { "gameTime": 754.6 }
        });
        let live = live_game(&data, 7212345678, Some(420)).unwrap();
        assert_eq!(live.champion_id, "Ahri");
        assert_eq!(live.game_id, "7212345678");
        assert_eq!(live.game_time, 755);
        assert_eq!(live.enemies.len(), 2);
        assert_eq!(live.items, vec![3089, 1056, 3340]);
        let zed = live.enemies.iter().find(|e| e.champion_id == "Zed").unwrap();
        assert_eq!((zed.kills_by_me, zed.assists_by_me, zed.skin_num), (2, 0, 4));
        let lux = live.enemies.iter().find(|e| e.champion_id == "Lux").unwrap();
        assert_eq!((lux.kills_by_me, lux.assists_by_me), (0, 1));
        assert_eq!(live.position.as_deref(), Some("UTILITY"));
    }

    #[test]
    fn queue_types() {
        assert_eq!(ranked_queue_type(Some(420)), Some("RANKED_SOLO_5x5"));
        assert_eq!(ranked_queue_type(Some(450)), None);
    }

    #[test]
    fn ranked_queues_blank_unranked_divisions() {
        let data = json!({ "queueMap": {
            "RANKED_SOLO_5x5": { "tier": "PLATINUM", "division": "II", "leaguePoints": 84, "wins": 248, "losses": 229 },
            "RANKED_FLEX_SR": { "tier": "", "division": "NA", "leaguePoints": 0, "wins": 0, "losses": 0 },
            "RANKED_TFT": { "tier": "GOLD", "division": "I" }
        }});
        let queues = ranked_queues(&data);
        assert_eq!(queues.len(), 2);
        assert_eq!(queues[0].division, "II");
        assert_eq!(queues[1].division, "");
    }

    #[test]
    fn client_skins_keeps_owned_non_base_and_names_them() {
        let skins = json!([
            { "id": 1000, "championId": 1, "isBase": true, "name": "Annie", "ownership": { "owned": true } },
            { "id": 1012, "championId": 1, "isBase": false, "name": "Annie-versaire", "ownership": { "owned": true } },
            { "id": 1004, "championId": 1, "isBase": false, "name": "Annie reine du bal", "ownership": { "owned": true } },
            { "id": 1001, "championId": 1, "isBase": false, "name": "Annie gothique", "ownership": { "owned": false } },
            { "id": 60001301, "championId": 60001, "isBase": false, "name": "Annie Classic", "ownership": { "owned": true } }
        ]);
        let champions = json!([
            { "id": 1, "name": "Annie", "alias": "Annie", "ownership": { "owned": true } },
            { "id": 2, "name": "Olaf", "alias": "Olaf", "ownership": { "owned": false } },
            { "id": 60001, "name": "Annie", "alias": "Jade_Annie", "ownership": { "owned": true } }
        ]);
        let (grouped, owned) = client_skins(&skins, &champions);
        assert_eq!(owned, 1);
        assert_eq!(grouped.len(), 1);
        assert_eq!(grouped[0].champion_alias, "Annie");
        assert_eq!(grouped[0].skins.iter().map(|s| s.num).collect::<Vec<_>>(), vec![4, 12]);
    }

    #[test]
    fn custom_games_skip_practice_tool_and_matchmade() {
        let history = json!({ "platformId": "EUW1", "games": { "games": [
            { "gameId": 1, "gameType": "CUSTOM_GAME", "gameMode": "PRACTICETOOL", "endOfGameResult": "Abort_TooFewPlayers" },
            { "gameId": 2, "gameType": "MATCHED_GAME", "gameMode": "CLASSIC", "endOfGameResult": "GameComplete" },
            { "gameId": 3, "platformId": "EUW1", "gameType": "CUSTOM_GAME", "gameMode": "CLASSIC", "endOfGameResult": "GameComplete",
              "queueId": 3110, "gameCreation": 5, "gameDuration": 1800,
              "participants": [{ "championId": 101, "stats": { "win": true, "kills": 6, "deaths": 7, "assists": 8 } }] }
        ]}});
        let champions = json!([{ "id": 101, "name": "Xerath", "alias": "Xerath" }]);
        let games = client_custom_games(&history, Some(&champions));
        assert_eq!(games[0].champion_alias, "Xerath");
        assert_eq!(games.len(), 1);
        assert_eq!(games[0].match_id, "EUW1_3");
        assert!(games[0].win);
        assert_eq!(games[0].kills, 6);
    }

    // --- From 1.5.0 ---

    #[test]
    fn profile_queues_read_the_split_peaks_and_ends() {
        // As `current-ranked-stats` answered on 2026-12-13 (trimmed).
        let data = json!({ "queues": [
            { "queueType": "RANKED_SOLO_5x5", "tier": "PLATINUM", "division": "II", "highestTier": "PLATINUM", "highestDivision": "I",
              "previousSeasonEndTier": "GOLD", "previousSeasonEndDivision": "III", "previousSeasonHighestTier": "GOLD",
              "previousSeasonHighestDivision": "II", "warnings": null },
            { "queueType": "RANKED_FLEX_SR", "tier": "", "division": "NA", "highestTier": "NONE", "highestDivision": "NA",
              "previousSeasonEndTier": "", "previousSeasonEndDivision": "NA" },
            { "queueType": "RANKED_TFT", "tier": "GOLD" }
        ]});
        let queues = client_profile_queues(&data);
        assert_eq!(queues.len(), 2);
        assert_eq!(queues[0].highest_tier.as_deref(), Some("PLATINUM"));
        assert_eq!(queues[0].previous_end_division.as_deref(), Some("III"));
        assert_eq!(queues[1].highest_tier, None);
        assert_eq!(queues[1].previous_end_tier, None);
        assert_eq!(decay_days(&json!({ "warnings": { "daysUntilDecay": 7 } })), Some(7));
        assert_eq!(decay_days(&json!({ "warnings": null })), None);
    }

    #[test]
    fn season_honor_and_previous_split() {
        let product = json!({ "act": true, "metadata": { "currentSplit": 3, "totalSplit": 3, "year": 0 },
            "seasonEnd": 1799279940000u64, "seasonId": 23, "seasonStart": 1785322800000u64 });
        let season = client_season(&product).unwrap();
        assert_eq!((season.id, season.split, season.total_splits), (23, Some(3), Some(3)));
        assert!(client_season(&json!({ "seasonId": 23, "seasonStart": 5, "seasonEnd": 2 })).is_none());
        assert_eq!(previous_season_id(&json!({ "seasonId": 22, "highestRankPerQueueId": {} })), Some(22));
        assert_eq!(honor(&json!({ "checkpoint": -1, "honorLevel": 4 })), Some(ClientHonor { level: 4, checkpoint: None }));
        assert_eq!(honor(&json!({ "checkpoint": 2, "honorLevel": 3 })), Some(ClientHonor { level: 3, checkpoint: Some(2) }));
        assert_eq!(window_mode(&json!({ "General": { "WindowMode": 2 } })).as_deref(), Some("borderless"));
    }

    #[test]
    fn lobby_and_queue() {
        let data = json!({ "gameConfig": { "queueId": 420 }, "members": [
            { "gameName": "Me", "gameTag": "EUW", "puuid": "p1", "isLeader": true, "firstPositionPreference": "JUNGLE", "secondPositionPreference": "MIDDLE" },
            { "gameName": "Mate", "gameTag": "EUW", "puuid": "p2", "isLeader": false, "firstPositionPreference": "UTILITY", "secondPositionPreference": "" }
        ]});
        let lobby = lobby(&data, "p1").unwrap();
        assert_eq!(lobby.queue_id, Some(420));
        assert!(lobby.members[0].me && lobby.members[0].leader);
        assert_eq!(lobby.members[1].positions, vec!["UTILITY".to_string()]);
        assert_eq!(lobby.members[1].riot_id.as_deref(), Some("Mate#EUW"));

        let search = queue_search(&json!({ "searchState": "Found", "timeInQueue": 61.6, "estimatedQueueTime": 90.0,
            "errors": [], "readyCheck": { "state": "InProgress", "playerResponse": "None", "timer": 3.2 } })).unwrap();
        assert_eq!((search.seconds_in_queue, search.estimated_seconds), (62, Some(90)));
        assert_eq!(search.ready_check.unwrap().seconds, 3);
        let penalised = queue_search(&json!({ "searchState": "Searching", "errors": [{ "penaltyTimeRemaining": 299.5 }],
            "readyCheck": { "state": "Invalid" } })).unwrap();
        assert_eq!(penalised.penalty_seconds, 300);
        assert!(penalised.ready_check.is_none());
    }

    #[test]
    fn champ_select_cells_locks_and_bans() {
        let data = json!({
            "localPlayerCellId": 1,
            "myTeam": [
                { "cellId": 0, "championId": 64, "assignedPosition": "jungle", "gameName": "", "tagLine": "" },
                { "cellId": 1, "championId": 0, "championPickIntent": 103, "assignedPosition": "middle", "gameName": "Me", "tagLine": "EUW" }
            ],
            "theirTeam": [{ "cellId": 5, "championId": 0, "assignedPosition": "" }],
            "bans": { "myTeamBans": [], "theirTeamBans": [] },
            "actions": [
                [{ "type": "ban", "actorCellId": 0, "championId": 238, "completed": true },
                 { "type": "ban", "actorCellId": 5, "championId": 157, "completed": true },
                 { "type": "ban", "actorCellId": 1, "championId": 0, "completed": true }],
                [{ "type": "pick", "actorCellId": 0, "championId": 64, "completed": true },
                 { "type": "pick", "actorCellId": 1, "championId": 0, "completed": false }]
            ],
            "timer": { "phase": "BAN_PICK", "adjustedTimeLeftInPhase": 24310.0 }
        });
        let select = champ_select(&data).unwrap();
        assert_eq!(select.seconds_left, Some(25));
        assert_eq!(select.my_team[0].champion_id, Some(64));
        assert!(select.my_team[0].locked);
        assert_eq!(select.my_team[0].riot_id, None);
        assert_eq!(select.my_team[1].champion_id, Some(103));
        assert!(select.my_team[1].me && !select.my_team[1].locked);
        assert_eq!(select.my_team[1].position.as_deref(), Some("MIDDLE"));
        assert_eq!(select.bans, ChampSelectBans { mine: vec![238], theirs: vec![157] });
    }

    #[test]
    fn live_stats_counts_the_scoreboard() {
        let data = json!({
            "activePlayer": { "riotId": "Me#EUW", "currentGold": 1234.7 },
            "allPlayers": [
                { "riotId": "Me#EUW", "team": "ORDER", "level": 11, "scores": { "kills": 4, "deaths": 1, "assists": 6, "creepScore": 140, "wardScore": 12.6 } },
                { "riotId": "Mate#EUW", "team": "ORDER", "scores": { "kills": 3 } },
                { "riotId": "Foe#EUW", "team": "CHAOS", "scores": { "kills": 2 } }
            ],
            "events": { "Events": [
                { "EventName": "TurretKilled", "TurretKilled": "Turret_T2_R_03_A", "KillerName": "Minion_T1L0S0N0" },
                { "EventName": "TurretKilled", "TurretKilled": "Turret_T1_C_05_A", "KillerName": "Foe#EUW" },
                { "EventName": "DragonKill", "KillerName": "Mate#EUW" },
                { "EventName": "BaronKill", "KillerName": "Foe#EUW" }
            ]}
        });
        let stats = live_stats(&data).unwrap();
        assert_eq!((stats.level, stats.gold, stats.kills, stats.creep_score, stats.ward_score), (11, 1234, 4, 140, 12));
        assert_eq!(stats.my_team, TeamScore { kills: 7, towers: 1, dragons: 1, barons: 0, heralds: 0 });
        assert_eq!(stats.their_team, TeamScore { kills: 2, towers: 1, dragons: 0, barons: 1, heralds: 0 });
    }

    #[test]
    fn end_of_game_and_mastery() {
        let block = json!({ "gameId": 7212345678i64, "gameLength": 1867, "localPlayer": { "championId": 64, "teamId": 100,
            "stats": { "CHAMPIONS_KILLED": 8, "NUM_DEATHS": 3, "ASSISTS": 11 } },
            "teams": [{ "teamId": 100, "isWinningTeam": true }, { "teamId": 200, "isWinningTeam": false }] });
        let mastery = json!({ "championId": 64, "championLevel": 13, "pointsGained": 1430, "hasLeveledUp": false });
        let eog = end_of_game(&block, Some(&mastery)).unwrap();
        assert_eq!((eog.champion_id, eog.win, eog.kills, eog.deaths, eog.assists, eog.duration_seconds), (Some(64), Some(true), 8, 3, 11, 1867));
        assert_eq!(eog.mastery.unwrap().points_gained, 1430);
        assert!(end_of_game(&json!({ "gameId": 0 }), None).is_none());
    }

    #[test]
    fn friends_keep_league_players_online() {
        let data = json!([
            { "gameName": "Mate", "gameTag": "EUW", "availability": "dnd", "product": "league_of_legends",
              "lol": { "gameStatus": "inGame", "championId": "64", "queueId": "420", "timeStamp": "1797114635406" } },
            { "gameName": "Away", "gameTag": "EUW", "availability": "offline", "product": "league_of_legends" },
            { "gameName": "Valo", "gameTag": "EUW", "availability": "chat", "product": "valorant" },
            { "gameName": "NoTag", "gameTag": "", "availability": "chat" }
        ]);
        let list = friends(&data);
        assert_eq!(list.len(), 1);
        assert_eq!((list[0].champion_id, list[0].queue_id, list[0].since), (Some(64), Some(420), Some(1797114635406)));
    }

    #[test]
    fn client_games_keep_every_game() {
        let history = json!({ "platformId": "EUW1", "games": { "games": [
            { "gameId": 2, "gameType": "MATCHED_GAME", "gameMode": "CLASSIC", "endOfGameResult": "GameComplete", "queueId": 420,
              "participants": [{ "championId": 64, "stats": { "win": true, "kills": 3, "deaths": 2, "assists": 9 } }] },
            { "gameId": 3, "gameType": "CUSTOM_GAME", "gameMode": "PRACTICETOOL", "endOfGameResult": "Abort_TooFewPlayers",
              "participants": [{ "championId": 1, "stats": {} }] }
        ]}});
        let games = client_games(&history);
        assert_eq!(games.len(), 2);
        assert!(games[0].complete && !games[0].custom && games[0].win);
        assert!(games[1].custom && !games[1].complete);
    }
}
