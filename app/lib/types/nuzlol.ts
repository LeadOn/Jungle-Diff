/**
 * NuzLoL — a League Nuzlocke played on the crew's real games. These mirror the DTOs of
 * `lol/nuzlol` on the GameOn API, where the rule engine runs: the front never decides a rule, it
 * renders the run document and sends actions.
 */

export type LoLNuzlolMode = 'solo' | 'flex' | 'normal'
/** `parked`: set aside for another run of its queue (one run is played per queue), taken back by `activate`. */
export type LoLNuzlolRunStatus = 'starter' | 'active' | 'paused' | 'parked' | 'over' | 'abandoned'
/**
 * `traded`: given to another player's run (API 8.11.0). It stays in `champions`, in neither `team` nor `pc`: it is
 * neither fallen nor gone, and the run can never get it back.
 */
export type LoLNuzlolChampionStatus = 'alive' | 'dead' | 'gone' | 'traded'
export type LoLNuzlolObtainedHow = 'starter' | 'wheel' | 'kill' | 'egg' | 'trade'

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

export type LoLNuzlolKitSource = 'snapshot' | 'archetype' | 'game' | 'opgg' | 'kill' | 'first-game' | 'admin'

export interface LoLNuzlolKit {
  items: number[]
  keystone: number | null
  page: LoLNuzlolRunePage | null
  /**
   * `snapshot` (memorised OP.GG build), `archetype` (archetype alone, items filled in by games), `game`, `opgg` or
   * `kill`; `first-game` on runs from before; `admin` when the admin space set it.
   */
  from: LoLNuzlolKitSource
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
  /**
   * The second rune page allowed from level 3 (rules version 2 and later, API 8.13.0), whose keystone is
   * `extraKeystone`; null on a version-1 run and on a second keystone chosen alone before. Absent from an older API.
   */
  extraPage?: LoLNuzlolRunePage | null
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
  /** When a trade gave it to another player's run (UTC); null otherwise, absent from an API before 8.11.0's `traded`. */
  tradedOn?: string | null
  /** The nickname of the player whose run received it; null otherwise. */
  tradedWith?: string | null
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
  build: string | null
  position: string | null
}

export interface LoLNuzlolBuildCheck {
  ok: boolean
  badItems: number[]
  badKeystone: number | null
  /** The rest of the rune page (trees, runes, shards) differs from the one imposed. */
  badRunes?: boolean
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
  kind: 'capture' | 'any'
  gameNo: number
  createdOn: string
  /** `ready` (to spin), `spun` (to confirm), `done`, or `released` on a wheel given up before 2026-12-10. */
  status: 'ready' | 'spun' | 'done' | 'released'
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
  rarity: 'common' | 'rare' | 'legend'
  name: string
  goals: LoLNuzlolEggGoal[]
  /** `incubating` or `hatched`. */
  status: 'incubating' | 'hatched'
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
  captureLoss: 'lost' | 'retry'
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
  /** A new champion's affinity: 0 from 2026-12-13, 1 before. */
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
  /** Defaults the API brought these rules up to (4 from 2026-12-13); absent on older ones. Sent back as read. */
  revision?: number | null
  /** Ignored since 2026-12-10: a champion never leaves the PC, its affinity only drops to 0 there. */
  pcLeaveAfter: number
  checkBuild: boolean
  /** `noReward` (no level nor gold for a game off the build) or `none` (a mere warning). */
  buildPenalty: 'noReward' | 'none'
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
  /** Chance, in percent, that a game which is not a capture game carries a double XP or a gold objective (API 8.11.0). */
  eventChance?: number
  /** Share, in percent, of those events that are a double XP; the others are gold objectives. */
  doubleXpShare?: number
  /** Valid games a run waits between two trades with another player. */
  tradeEvery?: number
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
  /** Valid games counted at the run's last trade with another player; absent before any. */
  lastTradeGame?: number | null
}
