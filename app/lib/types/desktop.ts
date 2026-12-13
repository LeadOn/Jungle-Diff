/**
 * The JungleDiff desktop app (`desktop/`, Tauri) loads the site in its own window and reads the
 * League client from its native side. Everything it learns reaches the page through the contract
 * below, and the page relays it to the API with its own session: the app never holds a token.
 *
 * Bump `DESKTOP_PROTOCOL` on both sides for any breaking change; the page checks it before using
 * anything (see `useDesktopClient`).
 */
import type { LoLCustomGameImportPayload } from './admin'
import type { LoLNuzlolLiveRequestDto, LoLNuzlolLiveStatusDto } from './nuzlol-api'

export const DESKTOP_PROTOCOL = 1

/** Tauri command names (Rust `#[tauri::command]`). */
export const DESKTOP_COMMANDS = {
  status: 'desktop_status',
  outbox: 'desktop_outbox',
  ack: 'desktop_ack',
  clientData: 'desktop_client_data',
  importCustom: 'desktop_import_custom',
  syncHistory: 'desktop_sync_history',
  installUpdate: 'desktop_install_update',
  overlayState: 'desktop_overlay_state',
  overlayPush: 'desktop_overlay_push',
  overlayArrange: 'desktop_overlay_arrange',
  overlayEnable: 'desktop_overlay_enable',
  overlayReset: 'desktop_overlay_reset',
  overlayOpacity: 'desktop_overlay_opacity',
  overlayHit: 'desktop_overlay_hit',
  /** From app 1.3.0 (`DesktopOverlayState.dismissed` tells it). */
  overlayDismiss: 'desktop_overlay_dismiss',
} as const

/** Tauri event names the native side emits. */
export const DESKTOP_EVENTS = {
  status: 'jd://status',
  outbox: 'jd://outbox',
  overlay: 'jd://overlay',
} as const

export type DesktopClientState = 'closed' | 'connected'

export interface DesktopSummoner {
  puuid: string
  riotId: string | null
  /** Riot platform of the client (e.g. "EUW1"), the prefix of match-v5 ids. */
  platformId: string | null
}

export interface DesktopStatus {
  appVersion: string
  protocol: number
  client: DesktopClientState
  /** The client's gameflow phase ("Lobby", "ChampSelect", "InProgress", "EndOfGame"…), raw. */
  phase: string | null
  summoner: DesktopSummoner | null
  /** The game in progress, in the shape `POST lol/nuzlol/me/live` reads. Null outside a game. */
  live: LoLNuzlolLiveRequestDto | null
  /**
   * When the app last read the client's history for games the end-of-game path missed (epoch ms), every
   * ten minutes and on demand. Null before the first read, and from app builds that lack it.
   */
  historySyncedAt?: number | null
  /**
   * A release of the app the native side downloaded and verified (signed by the maintainer's key, for that
   * version), waiting for `desktop_install_update` or the app's next quit. Null when up to date, and
   * absent from app builds without the updater.
   */
  update?: DesktopUpdate | null
  /** True from app 1.2.0, which draws the in-game overlays (`desktop_overlay_*`); absent before. */
  overlays?: boolean
  // --- From app 1.5.0; absent before, null outside their phase. ---
  /** The lobby, phase `Lobby`. */
  lobby?: DesktopLobby | null
  /** The queue search and its ready check, phases `Matchmaking` and `ReadyCheck`. */
  queue?: DesktopQueueSearch | null
  /** The champion select, phase `ChampSelect`. */
  champSelect?: DesktopChampSelect | null
  /** The scoreboard of the game in progress, beside `live` (which is exactly what the API reads). */
  liveStats?: DesktopLiveStats | null
  /** The game just ended, from `WaitingForStats` to the next lobby. */
  endOfGame?: DesktopEndOfGame | null
  /** League friends online, read every 30 s. Shown filtered to the crew; **never sent anywhere**. */
  friends?: DesktopFriend[] | null
  windowMode?: 'fullscreen' | 'windowed' | 'borderless' | null
}

export interface DesktopLobby {
  queueId: number | null
  members: { riotId: string | null, leader: boolean, me: boolean, positions: string[] }[]
}

export interface DesktopQueueSearch {
  /** The client's `searchState`: `Searching`, `Found`… */
  state: string
  secondsInQueue: number
  estimatedSeconds: number | null
  penaltySeconds: number
  readyCheck: { state: string, response: 'None' | 'Accepted' | 'Declined' | string, seconds: number } | null
}

export interface DesktopChampSelectCell {
  cellId: number
  /** Picked or hovered (the intent before the turn). */
  championId: number | null
  locked: boolean
  position: string | null
  /** Hidden by the client for the other team, and for allies in ranked. */
  riotId: string | null
  me: boolean
}

export interface DesktopChampSelect {
  phase: string | null
  secondsLeft: number | null
  myTeam: DesktopChampSelectCell[]
  theirTeam: DesktopChampSelectCell[]
  bans: { mine: number[], theirs: number[] }
}

export interface DesktopTeamScore {
  kills: number
  towers: number
  dragons: number
  barons: number
  heralds: number
}

export interface DesktopLiveStats {
  level: number
  gold: number
  kills: number
  deaths: number
  assists: number
  creepScore: number
  wardScore: number
  myTeam: DesktopTeamScore
  theirTeam: DesktopTeamScore
}

export interface DesktopEndOfGame {
  gameId: number
  championId: number | null
  win: boolean | null
  kills: number
  deaths: number
  assists: number
  durationSeconds: number
  mastery: { championId: number, level: number, pointsGained: number, leveledUp: boolean } | null
}

export interface DesktopFriend {
  riotId: string
  /** `chat` (online), `away`, `dnd`, `mobile`. */
  availability: string
  /** `outOfGame`, `inQueue`, `championSelect`, `inGame`… */
  gameStatus: string | null
  championId: number | null
  queueId: number | null
  /** Epoch ms the status started. */
  since: number | null
}

/**
 * The in-game overlays, in the order `/desktop` lists them: the imposed build (its items), a kill drop, an item
 * outside the build. Each is a transparent window of the app loading `/overlay/{kind}`.
 */
export type DesktopOverlayKind = 'build' | 'drop' | 'item'
export const DESKTOP_OVERLAY_KINDS: readonly DesktopOverlayKind[] = ['build', 'drop', 'item']

/** The game in progress as the API judged it (`POST lol/nuzlol/me/live`), pushed by the main window. */
export interface DesktopOverlayPayload {
  gameId: string
  /** Epoch ms of the API's answer. */
  at: number
  live: LoLNuzlolLiveStatusDto
}

/** What the overlays show and how they behave (`desktop_overlay_state`, `jd://overlay`). */
export interface DesktopOverlayState {
  /** Null outside a NuzLoL game that counts. */
  payload: DesktopOverlayPayload | null
  /** The player is placing them: they take the mouse and draw their frame. */
  arranging: boolean
  /** The overlays turned on, among `DESKTOP_OVERLAY_KINDS`. */
  enabled: DesktopOverlayKind[]
  /** The overlay under the mouse (the app follows it, the windows never take it): it opens up and shows fully. */
  hovered: DesktopOverlayKind | null
  /** The overlay a left click made movable: it takes the mouse until the cursor leaves it, or a right click. */
  moving: DesktopOverlayKind | null
  /** How much of an overlay shows while the mouse is elsewhere, 0.1 to 1 (`desktop_overlay_opacity`). */
  idleOpacity: number
  /**
   * The overlays the player closed for the game in progress (the close button of an opened card), back at the
   * next game. Absent before app 1.3.0, which has no close button.
   */
  dismissed?: DesktopOverlayKind[]
}

/** What an overlay draws, at rest or open, in CSS pixels from its window's top-left corner (`desktop_overlay_hit`). */
export interface DesktopOverlayHit {
  x: number
  y: number
  width: number
  height: number
}

export interface DesktopUpdate {
  version: string
  /** The release notes, as published with it. */
  notes: string | null
}

/** One reading of one ranked queue, as `/lol-ranked/v1/current-ranked-stats` gives it. */
export interface LoLClientRankReadingDto {
  tier: string
  division: string
  leaguePoints: number
  wins: number
  losses: number
}

export interface LoLClientRankReportRequestDto {
  /** The client's PUUID: a raw UUID, not the encrypted form JungleDiff stores, so `riotId` decides. */
  puuid: string
  /** "Name#TAG" of the account signed in on the client: what the API identifies it by. */
  riotId: string | null
  /** league-v4 queue type: RANKED_SOLO_5x5 or RANKED_FLEX_SR. */
  queueType: string
  before: LoLClientRankReadingDto
  after: LoLClientRankReadingDto
}

export interface LoLClientRankReportResultDto {
  /** `applied`: the game now carries it; `pending`: waits for the game's import; `incoherent`: ignored. */
  status: 'applied' | 'pending' | 'incoherent'
  leaguePointsChange: number | null
}

interface DesktopOutboxBase {
  /** Unique within the app's lifetime; sent back through `desktop_ack` once relayed. */
  id: number
  /** Epoch ms before which the page must not relay the item (match-v5 needs a minute or two). */
  notBefore: number
}

/** The skins the account signed in on the client owns, base skins left out. */
export interface DesktopSkinsItem extends DesktopOutboxBase {
  kind: 'skins'
  puuid: string
  riotId: string | null
  skins: Record<string, number[]>
  /** Keys of the champions the account owns (app 1.4.0), absent when the client did not give them. */
  champions?: string[]
}

/** A matchmade game just ended: import it from match-v5 without waiting for the background job. */
export interface DesktopGameEndedItem extends DesktopOutboxBase {
  kind: 'game-ended'
  matchId: string
  queueId: number | null
  puuid: string
}

/** The client's rank reading around a ranked game. */
export interface DesktopRankReportItem extends DesktopOutboxBase {
  kind: 'rank-report'
  matchId: string
  report: LoLClientRankReportRequestDto
}

/** A custom game, as the client's match history serves it: match-v5 never will. */
export interface DesktopCustomGameItem extends DesktopOutboxBase {
  kind: 'custom-game'
  matchId: string
  payload: LoLCustomGameImportPayload
}

/** What the client says of the account and Riot's API does not serve (app 1.5.0): honor, the splits' peaks and ends. */
export interface DesktopClientProfile {
  honor: { level: number, checkpoint: number | null } | null
  /** The split running; `start` and `end` in epoch ms. */
  season: { id: number, split: number | null, totalSplits: number | null, start: number, end: number } | null
  previousSeasonId: number | null
  queues: {
    queueType: string
    highestTier: string | null
    highestDivision: string | null
    previousEndTier: string | null
    previousEndDivision: string | null
    previousHighestTier: string | null
    previousHighestDivision: string | null
  }[]
}

/** Relayed to `POST lol/summoner/client-profile`; queued at connection and after games, only when it changed. */
export interface DesktopClientProfileItem extends DesktopOutboxBase {
  kind: 'client-profile'
  puuid: string
  riotId: string | null
  profile: DesktopClientProfile
}

export type DesktopOutboxItem = DesktopSkinsItem | DesktopGameEndedItem | DesktopRankReportItem | DesktopCustomGameItem | DesktopClientProfileItem

/** What became of one relayed item, kept by the page for `/desktop` (the app keeps no history). */
export interface DesktopRelayEntry {
  /** Epoch ms. */
  at: number
  item: DesktopOutboxItem
  /** `done`: the API took it; `refused`: a final 4xx, dropped; `retry`: kept for the next pass. */
  outcome: 'done' | 'refused' | 'retry'
  /** A French sentence for the player: what the API did, or why it did not. */
  detail: string
}

/** What the client knows, read on demand by `/desktop` (`desktop_client_data`). Never stored by the app. */
export interface DesktopClientData {
  account: DesktopClientAccount | null
  /** Solo/Duo then Flex, when the client has a reading for them. */
  ranked: DesktopClientRankedQueue[]
  championsOwned: number
  /** Owned skins, base skins left out, grouped by champion in name order. */
  skins: DesktopClientChampionSkins[]
  /** The completed custom games of the client's recent history, newest first. */
  customGames: DesktopClientCustomGame[]
  /** How many games of history were looked through for them. */
  historyDepth: number
  /** From app 1.5.0: the champions owned by key. */
  ownedChampionIds?: number[]
  /** From app 1.5.0: every game of the history read, newest first. */
  games?: DesktopClientGame[]
  /** From app 1.5.0: honor, the split running and the one before. */
  profile?: DesktopClientProfile | null
}

export interface DesktopClientGame {
  matchId: string
  gameId: number
  /** Epoch ms. */
  createdAt: number
  durationSeconds: number
  queueId: number
  gameMode: string
  custom: boolean
  /** False for a remake or an aborted game. */
  complete: boolean
  championId: number
  win: boolean
  kills: number
  deaths: number
  assists: number
}

export interface DesktopClientAccount {
  puuid: string
  riotId: string | null
  level: number
  profileIconId: number
  /** From app 1.5.0. */
  xpSinceLastLevel?: number
  xpUntilNextLevel?: number
}

export interface DesktopClientRankedQueue {
  queueType: 'RANKED_SOLO_5x5' | 'RANKED_FLEX_SR'
  /** Empty when unranked. */
  tier: string
  division: string
  leaguePoints: number
  wins: number
  losses: number
  provisionalGamesRemaining: number
  /** From app 1.5.0: days before inactivity costs LP (Diamond and above), null when the client gives none. */
  decayDays?: number | null
}

export interface DesktopClientChampionSkins {
  championId: number
  /** Localised by the client ("Nunu et Willump"). */
  championName: string
  /** Data Dragon's id ("Nunu"), for art URLs. */
  championAlias: string
  skins: DesktopClientSkin[]
}

export interface DesktopClientSkin {
  id: number
  /** The skin's number within its champion (the `_N` of Data Dragon's art). */
  num: number
  name: string
}

export interface DesktopClientCustomGame {
  matchId: string
  gameId: number
  /** Epoch ms. */
  createdAt: number
  durationSeconds: number
  queueId: number
  gameMode: string
  championId: number
  /** From the client's champion list, empty when it did not answer. */
  championName: string
  championAlias: string
  win: boolean
  kills: number
  deaths: number
  assists: number
}
