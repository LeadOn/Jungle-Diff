/**
 * NuzLoL — a League Nuzlocke played on the crew's real games. These mirror the DTOs of
 * `lol/nuzlol` on the GameOn API, where the rule engine runs: the front never decides a rule, it
 * renders the run document and sends actions.
 */

export type LoLNuzlolMode = 'solo' | 'flex' | 'normal'
/** `parked`: set aside for another run of its queue (one run is played per queue), taken back by `activate`. */
export type LoLNuzlolRunStatus = 'starter' | 'active' | 'paused' | 'parked' | 'over' | 'abandoned'
export type LoLNuzlolChampionStatus = 'alive' | 'dead' | 'gone'
export type LoLNuzlolObtainedHow = 'starter' | 'wheel' | 'kill' | 'egg'

export interface LoLNuzlolRank {
  tier: string
  division: string
  lp: number
}

export interface LoLNuzlolAccount {
  puuid: string | null
  riotId: string | null
}

export interface LoLNuzlolRunePage {
  keystone: number | null
  primary: number | null
  sub: number | null
  perks: number[]
  shards: number[]
}

export interface LoLNuzlolKit {
  items: number[]
  keystone: number | null
  page: LoLNuzlolRunePage | null
  /** The two summoner spells imposed, in any order; empty until a game fixes them. Absent before API 2026-12-09. */
  spells?: number[]
  /** `snapshot` (memorised OP.GG build), `archetype` (archetype alone, items filled in by games), `game`, `opgg` or `kill`; `first-game` on runs from before. */
  from: string
  role: string | null
  victim: string | null
  game: number | null
  recorded: boolean
}

export interface LoLNuzlolPerksUsed {
  runes: boolean
  build: boolean
  second: boolean
}

export interface LoLNuzlolChampionStats {
  games: number
  wins: number
  losses: number
  kills: number
  deaths: number
  assists: number
  cs: number
  damage: number
  vision: number
  duration: number
  lp: number
}

export interface LoLNuzlolChampionRef {
  key: string
  id: string | null
  name: string
}

export interface LoLNuzlolChampion {
  uid: string
  championId: string
  key: string
  name: string
  title: string
  skinNum: number
  skinName: string
  skinPending: boolean
  shiny: boolean
  build: string | null
  kit: LoLNuzlolKit
  kit2: LoLNuzlolKit | null
  /** One slot per level from 2; 0 is an empty slot. */
  extraItems: number[]
  extraKeystone: number | null
  /** Extra summoner spells, one slot at levels 3, 5 and 8; 0 is an empty slot. */
  extraSpells?: number[]
  perksUsed: LoLNuzlolPerksUsed
  pendingRecord: string | null
  nickname: string
  /**
   * A nickname may still be given. A starter and a wheel capture are named when chosen; a drop or an
   * egg in its arrival popup (closing it without a name ends the chance); then only on evolving.
   */
  renameOpen: boolean
  level: number
  status: LoLNuzlolChampionStatus
  affinity: number
  /** Half an affinity point already lost: a champion not owned in League loses its point every other game. */
  halfDecay?: boolean
  idle: number
  /** Counted games spent on the PC since it was last played; no longer counted since 2026-12-10 (the PC is never left). */
  pcIdle: number
  sad: boolean
  /** Games it still sits out: at the affinity limit it rests and cannot be played. */
  restLeft?: number
  obtainedOn: string
  obtainedHow: LoLNuzlolObtainedHow
  obtainedGame: number
  diedOn: string | null
  deathGame: number | null
  deathCause: string | null
  deathAgainst: LoLNuzlolChampionRef | null
  deathKda: string | null
  revived: number
  /** The run's valid game count from which it may parent an egg again. */
  eggCooldownUntil: number
  stats: LoLNuzlolChampionStats
  history: number[]
  /** Set once evolved (level 10): what it goes back to when its second life is spent. */
  preEvolution: LoLNuzlolEvolution | null
}

export interface LoLNuzlolEvolution {
  skinNum: number
  skinName: string
  build: string | null
  kit: LoLNuzlolKit
  extraItems: number[]
  gameNo: number
}

/** What a game is worth: `capture`, `objective` (shop gold when met) or `doubleXp`. */
export interface LoLNuzlolGameEvent {
  kind: 'capture' | 'objective' | 'doubleXp'
  type: string | null
  n: number | null
  label: string
  gold: number
  /** Objectives only, once the game is played. */
  done: boolean | null
}

export interface LoLNuzlolSkinDto {
  num: number
  name: string
}

export interface LoLNuzlolStarterOption {
  championId: string
  key: string
  name: string
  title: string
  skinNum: number
  skinName: string
  skinPending: boolean
  build: string | null
  shiny: boolean
  kit: LoLNuzlolKit | null
}

export interface LoLNuzlolEnemy {
  key: string
  id: string | null
  name: string
  killsByMe: number
  assistsByMe: number
  killedMe: number
  items: number[]
  perks: LoLNuzlolRunePage | null
  spells?: number[]
  build: string | null
  position: string | null
}

export interface LoLNuzlolBuildCheck {
  ok: boolean
  badItems: number[]
  badKeystone: number | null
  /** The rest of the rune page (trees, runes, shards) differs from the one imposed. */
  badRunes?: boolean
  badSpells?: number[]
  /** Items kept more than two minutes outside the build during the game (desktop app). */
  lateItems?: number[]
  archetype: string | null
  actual: string | null
}

export interface LoLNuzlolDrop {
  uid: string
  key: string
  id: string | null
  name: string
  shiny: boolean
  kill: number
}

export interface LoLNuzlolGameRecord {
  no: number
  gameId: string
  matchId: string
  endedOn: string
  duration: number
  queueId: number | null
  championKey: string
  championId: string | null
  championName: string
  uid: string | null
  valid: boolean
  invalidReason: string | null
  win: boolean
  kills: number
  deaths: number
  assists: number
  cs: number
  damage: number
  vision: number
  items: number[]
  perks: LoLNuzlolRunePage | null
  position: string | null
  enemies: LoLNuzlolEnemy[]
  opponent: LoLNuzlolChampionRef | null
  killer: LoLNuzlolChampionRef | null
  lpDelta: number | null
  rankAfter: LoLNuzlolRank | null
  absAfter: number | null
  rankUp: string | null
  mmrAfter: number | null
  capture: boolean
  captureResult: string | null
  buildCheck: LoLNuzlolBuildCheck | null
  buildPenalty: string | null
  placement: boolean
  streak: number
  streakBonus: string | null
  gold: number
  died: boolean
  drops: LoLNuzlolDrop[]
  levelUp: number | null
  /** The player was the game's MVP (gold bonus, one extra level). */
  mvp: boolean
  event: LoLNuzlolGameEvent | null
  /** Levels gained: 1, plus 1 in double XP, plus 1 for the MVP (3 at most). */
  xp: number
  /** The archetype a capricious champion imposed on this game. */
  whim: string | null
  /** An evolved champion lost: it spent its second life instead of dying. */
  devolved: boolean
}

export interface LoLNuzlolJournalEntry {
  id: number
  on: string
  type: string
  text: string
  gameNo: number | null
  champ: string | null
  win: boolean | null
  tier: string | null
}

export interface LoLNuzlolWheelCandidate {
  key: string
  id: string
  name: string
  title: string
}

export interface LoLNuzlolWheelResult {
  skinNum: number
  skinName: string
  skinPending: boolean
  build: string | null
  shiny: boolean
  kit: LoLNuzlolKit | null
}

export interface LoLNuzlolWheel {
  id: string
  /** `capture` (champions never faced) or `any` (all of those are in the run: every champion not in it). */
  kind: string
  gameNo: number
  createdOn: string
  /** `ready` (to spin), `spun` (to confirm), `done`, or `released` on a wheel given up before 2026-12-10. */
  status: string
  candidates: LoLNuzlolWheelCandidate[]
  winner: number | null
  result: LoLNuzlolWheelResult | null
  resultUid: string | null
  rerolls: number
  spunOn: string | null
}

export interface LoLNuzlolEggGoal {
  type: string
  n: number | null
  progress: number
  target: number
  done: boolean
  seen: string[]
  item: number | null
  itemName: string | null
  label: string
  /** Fusion eggs: the parent the goal is about. */
  parentUid: string | null
  /** Fusion eggs: the champion keys that count (a parent, a region). */
  keys: string[]
  /** Fusion eggs: the position asked, as Riot spells it (TOP, JUNGLE, MIDDLE, BOTTOM, UTILITY). */
  position: string | null
  subject: string | null
}

/** OP.GG's positions, as the API stores a champion's main one. */
export type LoLNuzlolRole = 'TOP' | 'JUNGLE' | 'MID' | 'ADC' | 'SUPPORT'

export interface LoLNuzlolEggParent {
  uid: string
  key: string
  championId: string
  name: string
  role: string | null
  region: string | null
  regionName: string | null
  /** `random` (drawn) or `chosen`. */
  how: string
}

export interface LoLNuzlolEgg {
  id: string
  /** `common`, `rare` or `legend`. */
  rarity: string
  name: string
  goals: LoLNuzlolEggGoal[]
  /** `incubating` or `hatched`. */
  status: string
  createdOn: string
  createdGame: number | null
  hatchedOn: string | null
  resultUid: string | null
  /** The two champions of the run it fuses. */
  parents: LoLNuzlolEggParent[]
  /** Positions it may hatch into: the parents' main ones. */
  roles: string[]
  /** Regions it may hatch into, by French name. */
  regions: string[]
  /** Keys of the champions it may hatch into, as drawn when laid (newcomers to the run are left out). */
  pool: string[]
}

export interface LoLNuzlolRounds {
  pending: number
  opened: number
  placementWins: number
  progress: number
}

export interface LoLNuzlolBadge {
  on: string
  gameNo: number | null
  initial: boolean
}

export interface LoLNuzlolPause {
  from: string
  to: string | null
}

export interface LoLNuzlolRules {
  placementGames: number
  roundEveryWins: number
  roundEveryLP: number
  firstGameIsCapture: boolean
  /** `lost` or `retry`: what a lost capture game costs. */
  captureLoss: string
  killDropChance: number
  /**
   * Percent each further takedown on the same champion adds to `killDropChance` in a game. Null on rules saved
   * before 2026-12-12 (nothing added); absent from an older API.
   */
  killDropStep?: number | null
  /** In a game played support, assists roll for a drop like kills. Null on rules saved before 2026-12-12. */
  supportAssistDrops?: boolean | null
  /**
   * A champion the account does not own in League (team or PC) loses one affinity point every other game it is not
   * played, once its desktop app has told the owned champions. Null on rules saved before 2026-12-12 (one point a game).
   */
  unownedHalfDecay?: boolean | null
  dropOnDefeat: boolean
  shinyOdds: number
  teamSize: number
  teamChangeEvery: number
  defeatKills: boolean
  maxLevel: number
  obedienceLimit: number
  /** Games that count a champion at its affinity limit sits out. */
  restGames: number
  affinityStart: number
  affinityShiny: number
  neglectAfter: number
  /** Games at 0 affinity after which it leaves (for sure at `leaveChance` 100): sad from `neglectAfter`. */
  leaveAfter: number
  leaveChance: number
  /**
   * Chances, in percent, that a sad champion leaves at its next games before `leaveAfter` (the first at
   * `neglectAfter` + 1, the last held). Null or empty on rules saved before 2026-12-12: nothing before `leaveAfter`.
   */
  leaveChances?: number[] | null
  /** Ignored since 2026-12-10: a champion never leaves the PC, its affinity only drops to 0 there. */
  pcLeaveAfter: number
  checkBuild: boolean
  buildPenalty: string
  streakBonus: boolean
  maxEggs: number
  queues: number[]
  normalPoints: string
  shopEnabled: boolean
  winGold: number
  lossGold: number
  killGold: number
  /** Valid games an egg's parents wait before parenting another. */
  eggCooldown: number
  mvpGold: number
  /** Percent chance that a game is a double XP game. Unused since 2026-12-12: no game draws one any more. */
  doubleXpChance: number
  prices: Record<string, number>
}

export interface LoLNuzlolRunState {
  id: number
  playerId: number
  number: number
  mode: LoLNuzlolMode
  status: LoLNuzlolRunStatus
  createdOn: string
  startedOn: string | null
  endedOn: string | null
  account: LoLNuzlolAccount | null
  rules: LoLNuzlolRules
  seq: number
  eventSeq: number
  starterOptions: LoLNuzlolStarterOption[]
  champions: LoLNuzlolChampion[]
  team: string[]
  pc: string[]
  games: LoLNuzlolGameRecord[]
  journal: LoLNuzlolJournalEntry[]
  wheels: LoLNuzlolWheel[]
  eggs: LoLNuzlolEgg[]
  faced: string[]
  badges: Record<string, LoLNuzlolBadge>
  pauses: LoLNuzlolPause[]
  rounds: LoLNuzlolRounds
  validGames: number
  winsTotal: number
  teamChanges: number
  streak: number
  bestStreak: number
  rank: LoLNuzlolRank | null
  peakAbs: number | null
  startAbs: number | null
  mmr: number | null
  mmrSeeded: boolean
  mmrStreak: number
  gold: number
  inventory: Record<string, number>
  slotsBought: number
  processed: string[]
  ignored: string[]
  /** The next valid game's event, planned after the previous one. */
  nextEvent: LoLNuzlolGameEvent | null
  /** Rules engine version the run was created under (absent or 0 before 2026-12-09). */
  version?: number
  /** Challenger reached: the run is won. */
  won?: boolean
  /** Started at Challenger: the tier stays and the points are simulated. */
  simulatedLp?: boolean
}

export interface LoLNuzlolToast {
  /** `info`, `warn`, `capture`, `round`, `drop`, `death`, `level` or `badge`. */
  kind: string
  title: string
  text: string
  icon: string | null
  /** The champion who just joined the run (drop, egg), so its arrival popup can name it. */
  uid?: string | null
}

export interface LoLNuzlolLeaveRisk {
  kind: string
  level: string
  short: string
  reason: string
  fix: string
}

export interface LoLNuzlolChampionStatusDto {
  /** Resting at its affinity limit: it cannot be played for `restLeft` games. */
  resting: boolean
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
   * capture game, or `null` for a game without an event (every other one since 2026-12-12; an API before drew a
   * double XP or an objective there). A round opened by LP turns the game it falls on into a capture game. Absent
   * on API builds before 2026-12-10.
   */
  upcoming?: (LoLNuzlolGameEvent | null)[]
  syncMessage: string | null
  lastSyncOn: string | null
}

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
  /** 0 for a slot not chosen yet. */
  extraSpells: number[]
}

export interface LoLNuzlolCreateRunRequest {
  mode: LoLNuzlolMode
  rules?: LoLNuzlolRules | null
}

export type LoLNuzlolAction =
  | 'starter' | 'pause' | 'resume' | 'abandon' | 'rules' | 'undo'
  | 'wheel-spin' | 'wheel-confirm'
  | 'rename' | 'move' | 'swap' | 'extra-item' | 'keystone' | 'extra-keystone' | 'build-perk' | 'evolve'
  | 'buy' | 'use' | 'spell' | 'park' | 'activate'

export interface LoLNuzlolActionRequest {
  uid?: string
  wheelId?: string
  index?: number
  /** `null` on `rename`: the arrival popup was closed without a name, which ends the chance. */
  nickname?: string | null
  reroll?: boolean
  to?: 'team' | 'pc'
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
  /** `spell`: the summoner spell allowed in `slot`. */
  spellId?: number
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
