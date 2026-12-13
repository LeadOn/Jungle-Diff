//! What the page reads on demand: the account, its ranks, its owned skins and the custom games of its
//! history (`desktop_client_data`), and the import of one of those games (`desktop_import_custom`).
//! Read fresh on every call and never stored here. Read-only toward the client, like the watcher.

use crate::lcu::{self, Credentials, Reply};
use crate::model::{ClientAccount, ClientData, ClientProfile, CustomGamePayload};
use crate::parse;
use serde_json::Value;

/// How many games of the client's history are looked through for custom games (the client keeps more,
/// but the page is a view, not an archive).
pub const HISTORY_DEPTH: u32 = 100;

const CLIENT_CLOSED: &str = "Le client LoL n'est pas lancé, ou pas encore connecté à ton compte.";

/// A custom game read from the client's match history.
pub enum CustomRead {
    Ready(CustomGamePayload),
    /// Practice tool, an unfilled lobby, a matchmade game: nothing to import.
    NotKeepable,
    /// Not in the history (yet), or the client answered badly: worth asking again.
    NotYet,
    Unreachable,
}

/// Reads one game and its timeline from the client's history. The timeline is optional: the API takes
/// the game without it and adds it from a later copy.
pub async fn read_custom_game(client: &reqwest::Client, credentials: &Credentials, game_id: i64) -> CustomRead {
    let game = match lcu::get(client, credentials, &format!("/lol-match-history/v1/games/{game_id}")).await {
        Reply::Ok(game) => game,
        Reply::Unreachable => return CustomRead::Unreachable,
        Reply::Failed => return CustomRead::NotYet,
    };
    if !parse::is_keepable_custom(&game) {
        return CustomRead::NotKeepable;
    }
    let timeline = match lcu::get(client, credentials, &format!("/lol-match-history/v1/game-timelines/{game_id}")).await {
        Reply::Ok(timeline) => Some(timeline),
        _ => None,
    };
    CustomRead::Ready(CustomGamePayload { game, timeline })
}

/// Honor, the split running, the split before and each ranked queue's peaks and ends: what the profile report
/// carries. None when the client gave none of it (still loading).
pub async fn read_profile(client: &reqwest::Client, credentials: &Credentials) -> Option<ClientProfile> {
    let get = |path: &'static str| async move {
        match lcu::get(client, credentials, path).await {
            Reply::Ok(value) => Some(value),
            _ => None,
        }
    };
    let (ranked, season, eos, honor) = tokio::join!(
        get("/lol-ranked/v1/current-ranked-stats"),
        get("/lol-seasons/v1/season/product/LOL"),
        get("/lol-summoner-profiles/v1/get-lol-eos-rewards-view"),
        get("/lol-honor-v2/v1/profile"),
    );
    let profile = ClientProfile {
        honor: honor.as_ref().and_then(parse::honor),
        season: season.as_ref().and_then(parse::client_season),
        previous_season_id: eos.as_ref().and_then(parse::previous_season_id),
        queues: ranked.as_ref().map(parse::client_profile_queues).unwrap_or_default(),
    };
    (profile.honor.is_some() || profile.season.is_some() || !profile.queues.is_empty()).then_some(profile)
}

async fn connect() -> Result<(reqwest::Client, Credentials, Value), String> {
    let credentials = lcu::find_credentials().await.ok_or(CLIENT_CLOSED)?;
    let client = lcu::http_client();
    match lcu::get(&client, &credentials, "/lol-summoner/v1/current-summoner").await {
        Reply::Ok(me) if me.get("puuid").and_then(Value::as_str).is_some() => Ok((client, credentials, me)),
        _ => Err(CLIENT_CLOSED.to_string()),
    }
}

pub async fn read() -> Result<ClientData, String> {
    let (client, credentials, me) = connect().await?;
    let text = |key: &str| me.get(key).and_then(Value::as_str).unwrap_or_default().to_string();
    let account = ClientAccount {
        puuid: text("puuid"),
        riot_id: parse::riot_id(&me),
        level: me.get("summonerLevel").and_then(Value::as_u64).unwrap_or(0) as u32,
        profile_icon_id: me.get("profileIconId").and_then(Value::as_u64).unwrap_or(0) as u32,
        xp_since_last_level: me.get("xpSinceLastLevel").and_then(Value::as_u64).unwrap_or(0) as u32,
        xp_until_next_level: me.get("xpUntilNextLevel").and_then(Value::as_u64).unwrap_or(0) as u32,
    };
    let summoner_id = me.get("summonerId").and_then(Value::as_u64).unwrap_or(0);

    let get = |path: String| {
        let client = client.clone();
        let credentials = credentials.clone();
        async move {
            match lcu::get(&client, &credentials, &path).await {
                Reply::Ok(value) => Some(value),
                _ => None,
            }
        }
    };
    let (ranked, skins, champions, history, profile) = tokio::join!(
        get("/lol-ranked/v1/current-ranked-stats".into()),
        get(format!("/lol-champions/v1/inventories/{summoner_id}/skins-minimal")),
        get(format!("/lol-champions/v1/inventories/{summoner_id}/champions-minimal")),
        get(format!(
            "/lol-match-history/v1/products/lol/current-summoner/matches?begIndex=0&endIndex={}",
            HISTORY_DEPTH - 1
        )),
        read_profile(&client, &credentials),
    );

    let custom_games = history.as_ref().map(|h| parse::client_custom_games(h, champions.as_ref())).unwrap_or_default();
    let games = history.as_ref().map(parse::client_games).unwrap_or_default();
    let owned_champion_ids = champions
        .as_ref()
        .and_then(parse::owned_champions)
        .map(|keys| keys.iter().filter_map(|key| key.parse::<u32>().ok()).collect())
        .unwrap_or_default();
    let (skins, champions_owned) = match (skins, champions) {
        (Some(skins), Some(champions)) => parse::client_skins(&skins, &champions),
        _ => (Vec::new(), 0),
    };
    Ok(ClientData {
        account: Some(account),
        ranked: ranked.map(|r| parse::ranked_queues(&r)).unwrap_or_default(),
        champions_owned,
        skins,
        custom_games,
        history_depth: HISTORY_DEPTH,
        owned_champion_ids,
        games,
        profile,
    })
}

/// Reads one custom game of the history, for the page to queue.
pub async fn import_custom(game_id: i64) -> Result<CustomGamePayload, String> {
    let (client, credentials, _) = connect().await?;
    match read_custom_game(&client, &credentials, game_id).await {
        CustomRead::Ready(payload) => Ok(payload),
        CustomRead::NotKeepable => Err("Cette partie n'est pas une partie personnalisée complète.".into()),
        CustomRead::NotYet => Err("Le client n'a pas cette partie dans son historique.".into()),
        CustomRead::Unreachable => Err(CLIENT_CLOSED.into()),
    }
}
