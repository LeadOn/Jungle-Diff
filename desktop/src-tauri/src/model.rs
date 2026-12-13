//! The page <-> app contract, mirrored by `app/lib/types/desktop.ts` in the site. Field names are
//! camelCase on the wire. Bump `PROTOCOL` on both sides for any breaking change.

use serde::Serialize;
use serde_json::Value;
use std::collections::BTreeMap;

pub const PROTOCOL: u32 = 1;

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Summoner {
    pub puuid: String,
    pub riot_id: Option<String>,
    pub platform_id: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveEnemy {
    pub champion_id: String,
    pub kills_by_me: u32,
    /// Its deaths I assisted (from 1.3.0): they roll for a drop in a game played support.
    pub assists_by_me: u32,
    pub skin_num: u32,
}

/// The game in progress, in the shape `POST lol/nuzlol/me/live` reads.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveGame {
    pub game_id: String,
    pub champion_id: String,
    pub game_time: u64,
    pub queue_id: Option<i64>,
    pub enemies: Vec<LiveEnemy>,
    /// The items I hold right now (trinket included), checked against the run's build.
    pub items: Vec<i64>,
    /// The position I hold (`UTILITY` for support), when the live client tells it (from 1.3.0).
    pub position: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    pub app_version: String,
    pub protocol: u32,
    /// "closed" or "connected".
    pub client: &'static str,
    pub phase: Option<String>,
    pub summoner: Option<Summoner>,
    pub live: Option<LiveGame>,
    /// When the client's history was last read for missed games (epoch ms).
    pub history_synced_at: Option<u64>,
    /// A release of the app downloaded and verified, installed on `desktop_install_update` or at quit.
    pub update: Option<UpdateInfo>,
    /// This build draws the in-game overlays (`desktop_overlay_*`, from 1.2.0).
    pub overlays: bool,
    /// The lobby the player is in (from 1.5.0), phase `Lobby`.
    pub lobby: Option<Lobby>,
    /// The queue search and its ready check (from 1.5.0), phases `Matchmaking` and `ReadyCheck`.
    pub queue: Option<QueueSearch>,
    /// The champion select (from 1.5.0), phase `ChampSelect`.
    pub champ_select: Option<ChampSelect>,
    /// The game in progress, beyond what `live` carries for the API (from 1.5.0): read from the same answer.
    pub live_stats: Option<LiveStats>,
    /// The game just ended (from 1.5.0), phases `WaitingForStats`, `PreEndOfGame` and `EndOfGame`.
    pub end_of_game: Option<EndOfGame>,
    /// League friends online (from 1.5.0), read every 30 s. The page shows those of the crew; it never sends them.
    pub friends: Option<Vec<Friend>>,
    /// `fullscreen`, `windowed` or `borderless` (from 1.5.0): the overlays need borderless.
    pub window_mode: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Lobby {
    pub queue_id: Option<i64>,
    pub members: Vec<LobbyMember>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LobbyMember {
    /// "Name#TAG", None when the client hides it.
    pub riot_id: Option<String>,
    pub leader: bool,
    /// The signed-in player.
    pub me: bool,
    /// The positions asked for, first choice first (`JUNGLE`, `FILL`…).
    pub positions: Vec<String>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QueueSearch {
    /// The client's `searchState`: `Searching`, `Found`…
    pub state: String,
    pub seconds_in_queue: u32,
    pub estimated_seconds: Option<u32>,
    /// A leaver penalty still to wait before the search starts.
    pub penalty_seconds: u32,
    pub ready_check: Option<ReadyCheck>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReadyCheck {
    /// `InProgress`, `EveryoneReady`, `StrangerNotReady`…
    pub state: String,
    /// `None`, `Accepted` or `Declined`: the player's own answer.
    pub response: String,
    /// Seconds since the game was found.
    pub seconds: u32,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChampSelect {
    /// `PLANNING`, `BAN_PICK`, `FINALIZATION`, `GAME_STARTING`.
    pub phase: Option<String>,
    pub seconds_left: Option<u32>,
    pub my_team: Vec<ChampSelectCell>,
    pub their_team: Vec<ChampSelectCell>,
    pub bans: ChampSelectBans,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChampSelectCell {
    pub cell_id: i64,
    /// The champion picked or hovered (the intent before the turn), None before.
    pub champion_id: Option<u32>,
    /// Locked in.
    pub locked: bool,
    /// `TOP`, `JUNGLE`, `MIDDLE`, `BOTTOM`, `UTILITY`, when the queue assigns positions.
    pub position: Option<String>,
    /// "Name#TAG", None when the client hides it (the other team, and allies in ranked).
    pub riot_id: Option<String>,
    pub me: bool,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChampSelectBans {
    pub mine: Vec<u32>,
    pub theirs: Vec<u32>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveStats {
    pub level: u32,
    pub gold: u32,
    pub kills: u32,
    pub deaths: u32,
    pub assists: u32,
    pub creep_score: u32,
    pub ward_score: u32,
    pub my_team: TeamScore,
    pub their_team: TeamScore,
}

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TeamScore {
    pub kills: u32,
    pub towers: u32,
    pub dragons: u32,
    pub barons: u32,
    pub heralds: u32,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EndOfGame {
    pub game_id: i64,
    pub champion_id: Option<u32>,
    pub win: Option<bool>,
    pub kills: u32,
    pub deaths: u32,
    pub assists: u32,
    pub duration_seconds: u32,
    pub mastery: Option<MasteryGain>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MasteryGain {
    pub champion_id: u32,
    pub level: u32,
    pub points_gained: i64,
    pub leveled_up: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Friend {
    /// "Name#TAG": friends without both halves are left out, the page matches the crew on it.
    pub riot_id: String,
    /// `chat` (online), `away`, `dnd` (in game or busy), `mobile`.
    pub availability: String,
    /// The client's `gameStatus`: `outOfGame`, `inQueue`, `championSelect`, `inGame`…
    pub game_status: Option<String>,
    pub champion_id: Option<u32>,
    pub queue_id: Option<i64>,
    /// Epoch ms the status started (the game's start in game).
    pub since: Option<u64>,
}

/// The in-game overlays, in the order `/desktop` lists them: the imposed build, a kill drop, an item outside
/// the build. Each one is a window loading the site's `/overlay/{kind}`.
pub const OVERLAY_KINDS: [&str; 3] = ["build", "drop", "item"];

/// What the overlays show and how they behave, sent with `jd://overlay` and by `desktop_overlay_state`.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OverlayState {
    /// The main window's last push (the game in progress as the API judged it), opaque here. Null outside a
    /// NuzLoL game that counts.
    pub payload: Option<Value>,
    /// The player is placing them: they take the mouse and draw their frame.
    pub arranging: bool,
    /// The kinds turned on, among `OVERLAY_KINDS`.
    pub enabled: Vec<String>,
    /// The overlay under the mouse, which opens up and shows fully.
    pub hovered: Option<String>,
    /// The overlay a left click made movable: it takes the mouse until the cursor leaves it.
    pub moving: Option<String>,
    /// How much of an overlay shows while the mouse is elsewhere (0.1 to 1), set on `/desktop`.
    pub idle_opacity: f64,
    /// The overlays the player closed for the game in progress (the close button of an opened card, from 1.3.0):
    /// they show again at the next game.
    pub dismissed: Vec<String>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    pub version: String,
    /// The release notes, as published with it.
    pub notes: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RankReading {
    pub tier: String,
    pub division: String,
    pub league_points: i64,
    pub wins: i64,
    pub losses: i64,
}

impl RankReading {
    pub fn games(&self) -> i64 {
        self.wins + self.losses
    }
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RankReport {
    pub puuid: String,
    /// "Name#TAG": what the API identifies the account by (the client's PUUID is not the form it stores).
    pub riot_id: Option<String>,
    pub queue_type: String,
    pub before: RankReading,
    pub after: RankReading,
}

/// What the client says of the account that Riot's API does not serve (from 1.5.0), relayed to
/// `POST lol/summoner/client-profile`. Compared whole: an unchanged reading is not sent again.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClientProfile {
    pub honor: Option<ClientHonor>,
    pub season: Option<ClientSeason>,
    /// Riot's season id of the split before (the end-of-season view's).
    pub previous_season_id: Option<i64>,
    pub queues: Vec<ClientProfileQueue>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClientHonor {
    pub level: u32,
    /// None when the client gives none (-1).
    pub checkpoint: Option<u32>,
}

/// The split running now, as `/lol-seasons/v1/season/product/LOL` gives it.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClientSeason {
    /// Riot's season id, which counts splits (23 = 2026 split 3).
    pub id: i64,
    pub split: Option<u32>,
    pub total_splits: Option<u32>,
    /// Epoch ms.
    pub start: u64,
    pub end: u64,
}

/// One ranked queue beyond its current rank. "Previous" is the split before, not the year before.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClientProfileQueue {
    pub queue_type: String,
    pub highest_tier: Option<String>,
    pub highest_division: Option<String>,
    pub previous_end_tier: Option<String>,
    pub previous_end_division: Option<String>,
    pub previous_highest_tier: Option<String>,
    pub previous_highest_division: Option<String>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CustomGamePayload {
    pub game: Value,
    pub timeline: Option<Value>,
}

/// What the page relays to the API. Kept until the page acknowledges it.
#[derive(Clone, Debug, Serialize)]
#[serde(tag = "kind", rename_all = "kebab-case")]
pub enum OutboxPayload {
    #[serde(rename_all = "camelCase")]
    Skins {
        puuid: String,
        riot_id: Option<String>,
        skins: BTreeMap<String, Vec<u32>>,
        /// Owned champions by key (app 1.4.0); left out when the client did not give them, so the API keeps
        /// the last list.
        #[serde(skip_serializing_if = "Option::is_none")]
        champions: Option<Vec<String>>,
    },
    #[serde(rename_all = "camelCase")]
    GameEnded { match_id: String, queue_id: Option<i64>, puuid: String },
    #[serde(rename_all = "camelCase")]
    RankReport { match_id: String, report: RankReport },
    #[serde(rename_all = "camelCase")]
    CustomGame { match_id: String, payload: CustomGamePayload },
    /// From 1.5.0: honor and the splits' peaks and ends, for the profile.
    #[serde(rename_all = "camelCase")]
    ClientProfile { puuid: String, riot_id: Option<String>, profile: ClientProfile },
}

impl OutboxPayload {
    /// The game an item is about, if any.
    pub fn match_id(&self) -> Option<&str> {
        match self {
            OutboxPayload::GameEnded { match_id, .. }
            | OutboxPayload::RankReport { match_id, .. }
            | OutboxPayload::CustomGame { match_id, .. } => Some(match_id),
            OutboxPayload::Skins { .. } | OutboxPayload::ClientProfile { .. } => None,
        }
    }
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OutboxItem {
    pub id: u64,
    /// Epoch milliseconds before which the page must not relay the item.
    pub not_before: u64,
    #[serde(skip)]
    pub created_at: u64,
    #[serde(flatten)]
    pub payload: OutboxPayload,
}

/// What the client knows that the page can show on demand (`desktop_client_data`). Read fresh on every
/// call, never stored by the app.
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClientData {
    pub account: Option<ClientAccount>,
    /// Solo/Duo then Flex, when the client has a reading for them.
    pub ranked: Vec<ClientRankedQueue>,
    pub champions_owned: u32,
    /// Owned skins, base skins left out, grouped by champion in name order.
    pub skins: Vec<ClientChampionSkins>,
    /// The completed custom games of the client's recent history, newest first.
    pub custom_games: Vec<ClientCustomGame>,
    /// How many games of history were looked through for them.
    pub history_depth: u32,
    /// The champions owned by key (from 1.5.0).
    pub owned_champion_ids: Vec<u32>,
    /// Every game of the history read, newest first (from 1.5.0).
    pub games: Vec<ClientGame>,
    /// Honor, the split running and the one before (from 1.5.0): what the profile report carries.
    pub profile: Option<ClientProfile>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClientGame {
    pub match_id: String,
    pub game_id: i64,
    /// Epoch ms.
    pub created_at: i64,
    pub duration_seconds: u32,
    pub queue_id: i64,
    pub game_mode: String,
    pub custom: bool,
    /// A remake or an aborted game.
    pub complete: bool,
    pub champion_id: u32,
    pub win: bool,
    pub kills: u32,
    pub deaths: u32,
    pub assists: u32,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClientAccount {
    pub puuid: String,
    pub riot_id: Option<String>,
    pub level: u32,
    pub profile_icon_id: u32,
    /// From 1.5.0.
    pub xp_since_last_level: u32,
    pub xp_until_next_level: u32,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClientRankedQueue {
    /// league-v4 queue type: RANKED_SOLO_5x5 or RANKED_FLEX_SR.
    pub queue_type: String,
    /// Empty when unranked.
    pub tier: String,
    pub division: String,
    pub league_points: i32,
    pub wins: u32,
    pub losses: u32,
    pub provisional_games_remaining: u32,
    /// Days before inactivity starts costing LP (Diamond and above), None when the client gives none (from 1.5.0).
    pub decay_days: Option<u32>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClientChampionSkins {
    pub champion_id: u32,
    /// Localised by the client ("Nunu et Willump").
    pub champion_name: String,
    /// Data Dragon's id ("Nunu"), for art URLs.
    pub champion_alias: String,
    pub skins: Vec<ClientSkin>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClientSkin {
    pub id: u32,
    /// The skin's number within its champion (the `_N` of Data Dragon's art).
    pub num: u32,
    pub name: String,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClientCustomGame {
    pub match_id: String,
    pub game_id: i64,
    /// Epoch ms.
    pub created_at: i64,
    pub duration_seconds: u32,
    pub queue_id: i64,
    pub game_mode: String,
    pub champion_id: u32,
    /// From the client's champion list, empty when it did not answer.
    pub champion_name: String,
    pub champion_alias: String,
    pub win: bool,
    pub kills: u32,
    pub deaths: u32,
    pub assists: u32,
}
