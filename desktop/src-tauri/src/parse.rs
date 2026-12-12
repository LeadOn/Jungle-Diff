//! Pure readings of the League client's JSON. No I/O, so every rule here is unit-tested.

use crate::model::{ClientChampionSkins, ClientCustomGame, ClientRankedQueue, ClientSkin};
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
}
