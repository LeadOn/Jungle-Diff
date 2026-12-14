/**
 * NuzLoL — what the GameOn API answers and receives around the run document (`nuzlol.ts`): the run as served,
 * toasts, cards, the leaderboard, the patch data, the live status, actions and the admin space.
 */

import type {
  LoLNuzlolChampion,
  LoLNuzlolChampionRef,
  LoLNuzlolGameEvent,
  LoLNuzlolGameRecord,
  LoLNuzlolKit,
  LoLNuzlolMode,
  LoLNuzlolRank,
  LoLNuzlolRules,
  LoLNuzlolRunState,
  LoLNuzlolRunStatus,
  LoLNuzlolRunePage,
  LoLNuzlolSkinDto,
} from './nuzlol'

export interface LoLNuzlolToast {
  /** `info`, `warn`, `capture`, `round`, `drop`, `death`, `level` or `badge`. */
  kind: 'info' | 'warn' | 'capture' | 'round' | 'drop' | 'death' | 'level' | 'badge'
  title: string
  text: string
  icon: string | null
  /** The champion who just joined the run (drop, egg), so its arrival popup can name it. */
  uid?: string | null
}

export interface LoLNuzlolLeaveRisk {
  /** `sad` (sad or about to be) or `leave` (may leave the run). */
  kind: 'sad' | 'leave'
  /** `critical` when it is close (red, pulsing), else `warn`. */
  level: 'warn' | 'critical'
  short: string
  reason: string
  fix: string
}

export interface LoLNuzlolChampionStatusDto {
  /** Resting at its affinity limit: it cannot be played for `restLeft` games. */
  resting: boolean
  /**
   * Resting, yet played as usual: no other team champion can be picked, each resting or not owned in League
   * (API 8.11.0; absent before).
   */
  restWaived?: boolean
  risks: LoLNuzlolLeaveRisk[]
}

export interface LoLNuzlolPlayerRefDto {
  id: number
  nickname: string
  riotId: string | null
  profilePictureUrl: string | null
  lolIconId: number | null
}

export interface LoLNuzlolRunSummaryDto {
  survived: number
  wins: number
  losses: number
  days: number
  avgAbs: number | null
  avgElo: string
  peakElo: string
  alive: number
  fallen: number
  champions: number
  captures: number
  drops: number
  eggs: number
  shinies: number
  bestStreak: number
  maxLevel: number
  /** Leaderboard score: games survived × `queueFactor` × `eloFactor`. Absent from an API before 2026-12-12. */
  score?: number
  /** Normal games 1, Flex 1.5, Solo/Duo 2. */
  queueFactor?: number
  /** Iron 1, then 0.5 more per tier (Challenger 5.5); 1 in normal games. */
  eloFactor?: number
}

/** A champion of another run's team, as shown in a shared game. */
export interface LoLNuzlolMateChampionDto {
  championId: string
  name: string
  nickname: string
  skinNum: number
  level: number
  shiny: boolean
}

/** Another crew member's run that played the same game, computed by the API on every read. */
export interface LoLNuzlolMateDto {
  runId: number
  number: number
  mode: LoLNuzlolMode
  status: LoLNuzlolRunStatus
  player: LoLNuzlolPlayerRefDto
  /** Same team; `false` means they faced each other. */
  ally: boolean
  championId: string | null
  championName: string
  /** Whether the game counted in *their* run. */
  valid: boolean
  win: boolean
  died: boolean
  no: number
  /** Their run's rank and team today, not at the time of the game. */
  rank: LoLNuzlolRank | null
  team: LoLNuzlolMateChampionDto[]
}

/**
 * A crew game as one run recorded it (`GET /lol/nuzlol/games`): the API finds the runs of the accounts that played it,
 * open at the time. Absent on API builds before 2026-12-12.
 */
export interface LoLNuzlolGameLinkDto {
  matchId: string
  /** The LoL account that played it: the run's own, a smurf included. */
  playerId: number
  /** That account's team (100 or 200), null when the game is not stored. */
  teamId: number | null
  runId: number
  number: number
  mode: LoLNuzlolMode
  /** The run's status today. */
  status: LoLNuzlolRunStatus
  player: LoLNuzlolPlayerRefDto
  /** The run champion's nickname, empty when it has none. */
  nickname: string
  game: LoLNuzlolGameRecord
}

export interface LoLNuzlolRunDto {
  run: LoLNuzlolRunState
  player: LoLNuzlolPlayerRefDto
  canEdit: boolean
  /** Created under an older version of the rules. */
  outdated?: boolean
  canUndo: boolean
  teamSize: number
  canEditTeam: boolean
  summary: LoLNuzlolRunSummaryDto
  championStatus: Record<string, LoLNuzlolChampionStatusDto>
  /** Skins the owner owns, by champion key, for wheel candidates and champions able to evolve. */
  ownedSkins: Record<string, LoLNuzlolSkinDto[]>
  /** Other crew runs that played the same games, by match id. Absent on API builds before multiplayer. */
  mates?: Record<string, LoLNuzlolMateDto[]>
  /**
   * Keys of the champions the run's account owns in League, as its desktop app last read them; null while unknown
   * (no app 1.4.0 has sent them, or the run is over). Absent on API builds before 2026-12-12.
   */
  ownedChampions?: string[] | null
  /**
   * What the next ten games that count are worth, the next one first (empty unless the run is in progress): a
   * capture game, a rare double XP or gold objective (from API 8.11.0; none from 2026-12-12 until then), or `null` for
   * a game without an event. A round opened by LP turns the game it falls on into a capture game. Absent
   * on API builds before 2026-12-10.
   */
  upcoming?: (LoLNuzlolGameEvent | null)[]
  syncMessage: string | null
  lastSyncOn: string | null
  /** Valid games the run waits before it may trade with another player again (0: it may). Absent before API 8.11.0. */
  tradeWait?: number
  /** Its trade offers, for its owner only: pending ones, made or received, then those answered in the last three days. */
  trades?: LoLNuzlolTradeDto[]
}

/** A champion as a trade shows it. */
export interface LoLNuzlolTradeChampionDto extends LoLNuzlolMateChampionDto {
  uid: string
  key: string
  build: string | null
  /** `traded`: the champion an accepted offer moved, still shown in the run that gave it. */
  place: 'team' | 'pc' | 'traded'
}

/** A trade offer as one of its two runs sees it (`incoming`: made to this run, which answers it). */
export interface LoLNuzlolTradeDto {
  id: number
  status: 'pending' | 'accepted' | 'refused' | 'cancelled'
  incoming: boolean
  createdOn: string
  resolvedOn: string | null
  /** The champion this run gives (`place: 'traded'` once accepted); null only from an API before the traded status. */
  gives: LoLNuzlolTradeChampionDto | null
  givesGold: number
  /** The champion this run gets; null only from an API before the traded status. */
  gets: LoLNuzlolTradeChampionDto | null
  getsGold: number
  otherRunId: number
  otherRunNumber: number
  otherPlayer: LoLNuzlolPlayerRefDto
  /** Why a pending offer cannot be accepted now, the API's French sentence; null when it can. */
  problem: string | null
}

/** Another player's run in progress in the same queue, which a run may trade with. */
export interface LoLNuzlolTradePartnerDto {
  runId: number
  number: number
  player: LoLNuzlolPlayerRefDto
  gold: number
  tradeWait: number
  /** Its living champions, team then PC. */
  champions: LoLNuzlolTradeChampionDto[]
}

/** A trade offered to another player's run: a champion for a champion, gold on top. */
export interface LoLNuzlolTradeOfferRequest {
  toRunId: number
  give: string
  want: string
  giveGold: number
  wantGold: number
}

export type LoLNuzlolTradeAnswer = 'accept' | 'refuse' | 'cancel'

export interface LoLNuzlolActionResultDto {
  run: LoLNuzlolRunDto
  toasts: LoLNuzlolToast[]
}

export interface LoLNuzlolRunCardDto {
  id: number
  player: LoLNuzlolPlayerRefDto
  number: number
  mode: LoLNuzlolMode
  status: LoLNuzlolRunStatus
  createdOn: string
  startedOn: string | null
  endedOn: string | null
  rank: LoLNuzlolRank | null
  summary: LoLNuzlolRunSummaryDto
  team: LoLNuzlolChampion[]
  starter: LoLNuzlolChampion | null
  outdated?: boolean
  won?: boolean
}

export interface LoLNuzlolLeaderboardEntryDto {
  position: number
  player: LoLNuzlolPlayerRefDto
  bestRun: LoLNuzlolRunCardDto
  currentRun: LoLNuzlolRunCardDto | null
  runs: number
}

export interface LoLNuzlolMeDto {
  playerId: number
  riotId: string | null
  hasRiotAccount: boolean
  activeRunId: number | null
  /** The runs being played, at most one per queue. Absent before API 2026-12-09. */
  activeRunIds?: number[]
  runs: LoLNuzlolRunCardDto[]
  defaultRules: LoLNuzlolRules
  ownedSkins: number | null
  ownedSkinsUpdatedOn: string | null
}

export interface LoLNuzlolMetaChampionDto {
  id: string
  key: string
  name: string
  title: string
  /** Main position on OP.GG, when the API could read it. */
  role: string | null
  /** Region slug on Riot's Universe site, absent for unaffiliated champions. */
  region: string | null
  regionName: string | null
}

export interface LoLNuzlolMetaItemDto {
  id: number
  name: string
  gold: number
  finished: boolean
}

export interface LoLNuzlolMetaRuneDto {
  id: number
  name: string
  icon: string
}

export interface LoLNuzlolMetaRuneTreeDto {
  id: number
  name: string
  icon: string
  keystones: LoLNuzlolMetaRuneDto[]
  /** The tree's other runes, slot by slot; absent before API 2026-12-09. */
  runes?: LoLNuzlolMetaRuneDto[]
  /** The ids of `runes`, row by row (three rows); absent before API 8.7.0. */
  rows?: number[][]
}

export interface LoLNuzlolShopItem {
  id: string
  name: string
  price: number
  description: string
  target: string | null
  instant: boolean
  max: number | null
  egg: string | null
  /** For eggs: how many of the two parents the player picks (0, 1 or 2). */
  chosenParents: number
}

export interface LoLNuzlolMetaDto {
  version: string
  champions: LoLNuzlolMetaChampionDto[]
  items: LoLNuzlolMetaItemDto[]
  runes: LoLNuzlolMetaRuneTreeDto[]
  defaultRules: LoLNuzlolRules
  shopItems: LoLNuzlolShopItem[]
  levelPerks: Record<string, string>
  archetypes: string[]
  /** The stat shards a page may take, row by row (offence, flex, defence); absent before API 8.7.0. */
  shardRows?: number[][]
}

export interface LoLNuzlolLiveEnemyDto {
  championId: string
  killsByMe: number
  /** Its deaths the player assisted; they roll for a drop in a support game. Absent from an app before 1.3.0. */
  assistsByMe?: number
  /** The skin it wears: a kill drop takes it when the player owns it. */
  skinNum?: number
}

export interface LoLNuzlolLiveRequestDto {
  gameId: string
  championId: string
  gameTime: number
  /** Queue of the game in progress, when the client tells it. */
  queueId?: number | null
  enemies: LoLNuzlolLiveEnemyDto[]
  /** The items held now; absent from a desktop app before 1.1.0. */
  items?: number[]
  /** The position held (`UTILITY` for support), when the live client tells it; absent before app 1.3.0. */
  position?: string | null
}

export interface LoLNuzlolLiveItemWarning {
  items: number[]
  names: string[]
  /** Always 0 since 2026-12-10: the warning no longer counts down. */
  secondsLeft: number
  /** Always false since 2026-12-10: the game is judged on the items it ends with. */
  late: boolean
}

export interface LoLNuzlolLiveStatusDto {
  counts: boolean
  capture: boolean
  reason: string | null
  drops: LoLNuzlolChampionRef[]
  dropOnDefeat: boolean
  event: LoLNuzlolGameEvent | null
  /** Items held outside the build (desktop app): a warning, the game is judged on the items it ends with. */
  itemWarning?: LoLNuzlolLiveItemWarning | null
  /** What the champion played must follow, when the game counts. Absent before API 2026-12-10. */
  build?: LoLNuzlolLiveBuild | null
  /** Data Dragon version of the ids above, for their icons. Absent before API 2026-12-10. */
  version?: string | null
}

/** The champion played and everything it must follow during the game (the desktop app's build overlay). */
export interface LoLNuzlolLiveBuild {
  uid: string
  /** Data Dragon id, for its icon. */
  championId: string
  /** Its nickname first. */
  name: string
  level: number
  /** A shiny plays whatever it likes. */
  shiny: boolean
  archetype: string | null
  kit: LoLNuzlolKit
  /** The second build unlocked at level 8. */
  kit2: LoLNuzlolKit | null
  /** 0 for an empty slot. */
  extraItems: number[]
  extraKeystone: number | null
  /** The second rune page allowed, if any (API 8.13.0). */
  extraPage?: LoLNuzlolRunePage | null
}

export interface LoLNuzlolCreateRunRequest {
  mode: LoLNuzlolMode
  rules?: LoLNuzlolRules | null
}

export type LoLNuzlolAction =
  | 'starter' | 'pause' | 'resume' | 'abandon' | 'rules' | 'undo'
  | 'wheel-spin' | 'wheel-confirm'
  | 'rename' | 'move' | 'swap' | 'extra-item' | 'keystone' | 'extra-keystone' | 'build-perk' | 'evolve'
  | 'buy' | 'use' | 'park' | 'activate' | 'order'

export interface LoLNuzlolActionRequest {
  uid?: string
  wheelId?: string
  index?: number
  /** `null` on `rename`: the arrival popup was closed without a name, which ends the chance. */
  nickname?: string | null
  reroll?: boolean
  to?: 'team' | 'pc'
  /** `order`: every champion of `to`, by UID, in their new order (API 8.11.0). */
  order?: string[]
  slot?: number
  itemId?: number
  keystone?: number
  /** `keystone` from rules version 2: the whole new page (API 8.7.0); the keystone alone is refused there. */
  page?: LoLNuzlolRunePage
  perk?: 'build' | 'second'
  out?: string
  in?: string
  item?: string
  target?: string
  rules?: LoLNuzlolRules
  /** Egg parents chosen, by champion UID. */
  parents?: string[]
  /** Evolution: the skin chosen, 0 for the base skin. */
  skin?: number
}

/** A run in the admin list (`GET lol/nuzlol/admin/runs`, `gameon_admin`, API 8.6.0), any status. */
export interface LoLNuzlolAdminRunDto {
  id: number
  player: LoLNuzlolPlayerRefDto
  number: number
  mode: LoLNuzlolMode
  status: LoLNuzlolRunStatus
  survived: number
  createdOn: string
  /** When the run was last written: a sync rewrites an active run every few minutes, game or not. */
  updatedOn: string
  /** Whether the last game can still be undone; an edit drops the undo point. */
  hasUndo: boolean
}

/** A run and its whole document, as the admin editor reads and writes it. */
export interface LoLNuzlolAdminRunDocumentDto extends LoLNuzlolAdminRunDto {
  /** A fingerprint of the stored document, sent back with an edit: refused (409) when the document changed since. */
  revision: string
  state: LoLNuzlolRunState
}

/** `PUT lol/nuzlol/admin/runs/{id}`: the whole document, replaced at once. */
export interface LoLNuzlolAdminRunEditRequest {
  state: LoLNuzlolRunState
  revision: string
  /** Written in the run's journal, 200 characters at most. */
  reason: string | null
}

export interface LoLNuzlolOwnedSkinsRequest {
  puuid: string | null
  /** "Name#TAG": what the API identifies the account by (the client's PUUID is not the form it stores). */
  riotId?: string | null
  skins: Record<string, number[]>
  /** Keys of the champions the account owns (desktop app 1.4.0); absent from an older app, and the API keeps the last list. */
  champions?: string[] | null
}
