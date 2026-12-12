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
}

impl OutboxPayload {
    /// The game an item is about, if any.
    pub fn match_id(&self) -> Option<&str> {
        match self {
            OutboxPayload::GameEnded { match_id, .. }
            | OutboxPayload::RankReport { match_id, .. }
            | OutboxPayload::CustomGame { match_id, .. } => Some(match_id),
            OutboxPayload::Skins { .. } => None,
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
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClientAccount {
    pub puuid: String,
    pub riot_id: Option<String>,
    pub level: u32,
    pub profile_icon_id: u32,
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
