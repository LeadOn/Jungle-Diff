/**
 * What a League profile shows beyond the games (API 8.12.0): champion mastery and challenges read from
 * Riot by the API's jobs, the collection the desktop app read, the ranks season by season and what the
 * apex tiers take. Every route is anonymous and answers `204` when it knows nothing: no block then.
 */

/** An account's mastery of one champion. */
export interface LoLChampionMasteryDto {
  /** Data Dragon's numeric key (`266` for Aatrox). */
  championId: number
  level: number
  points: number
  lastPlayedOn: string | null
  seasonMilestone: number
  marksRequired: number
  marksEarned: number
}

/** `GET lol/summoner/{id}/mastery?limit=`: totals over every champion, the champions asked, most points first. */
export interface LoLMasteryDto {
  readOn: string
  championCount: number
  totalPoints: number
  /** The sum of the mastery levels: Riot's mastery score. */
  totalLevel: number
  champions: LoLChampionMasteryDto[]
}

/** What one apex tier took on a day. */
export interface LoLApexTierDto {
  tier: 'GRANDMASTER' | 'CHALLENGER'
  places: number
  minLp: number
}

/** `GET lol/ranked/apex?queue=`: the apex tiers of one queue, as last read (every six hours). */
export interface LoLApexDto {
  day: string
  queueType: string
  tiers: LoLApexTierDto[]
}

/** The skins an account owns on one champion. */
export interface LoLCollectionChampionDto {
  championId: number
  /** Champion id × 1000 + skin number, base skin excluded. */
  skinIds: number[]
}

/** `GET lol/summoner/{id}/collection`: the champions and skins the desktop app last read. */
export interface LoLCollectionDto {
  readOn: string | null
  /** `null` when the app that sent the skins was older than 1.4.0 and did not read them. */
  ownedChampionIds: number[] | null
  skinCount: number
  skins: LoLCollectionChampionDto[]
}

/** Where a season's rank comes from. */
export type LoLSeasonRankSource = 'client' | 'snapshots' | 'admin' | 'opgg'

/** One rank of a season. */
export interface LoLSeasonRankDto {
  tier: string
  /** `null` from Master up. */
  division: string | null
  /** `null` when the source does not say (the League client never does). */
  lp: number | null
  source: LoLSeasonRankSource | string
}

/** One split: Riot's `seasonId` counts splits (23 = 2026 split 3). */
export interface LoLSeasonSplitDto {
  seasonId: number
  /** « 2026 · Split 3 », or the season's own name before 2023 (« S9 »). */
  name: string
  startsOn: string
  endsOn: string
  current: boolean
  peak: LoLSeasonRankDto | null
  /** `null` while it runs or when unknown. */
  end: LoLSeasonRankDto | null
}

/** A ranked season: the splits between two rank resets (per split in 2023 and 2024, per year since). */
export interface LoLRankedSeasonDto {
  /** « S2026 », « S2024 S3 ». */
  name: string
  current: boolean
  startsOn: string
  endsOn: string
  end: LoLSeasonRankDto | null
  peak: LoLSeasonRankDto | null
  /** From JungleDiff's rank readings only. */
  lowest: LoLSeasonRankDto | null
  splits: LoLSeasonSplitDto[]
}

export interface LoLRankedSeasonQueueDto {
  queueType: string
  /** The latest first. */
  seasons: LoLRankedSeasonDto[]
}

/** `GET lol/summoner/{id}/seasons`; a queue with nothing known is left out. */
export interface LoLRankedSeasonsDto {
  queues: LoLRankedSeasonQueueDto[]
}

/** `PUT lol/ranked/seasons` (admin): one season of one account, written by hand. A side without a tier is cleared. */
export interface LoLRankedSeasonUpdateDto {
  playerId: number
  queueType: string
  seasonId: number
  endTier: string | null
  endDivision: string | null
  endLp: number | null
  highestTier: string | null
  highestDivision: string | null
  highestLp: number | null
}

/** What the League client says of one ranked queue beyond the current rank. */
export interface LoLClientQueueRanksDto {
  queueType: string
  highestTier: string | null
  highestDivision: string | null
  previousEndTier: string | null
  previousEndDivision: string | null
  previousHighestTier: string | null
  previousHighestDivision: string | null
}

/** `POST lol/summoner/client-profile`, relayed by the page from the desktop app's outbox. */
export interface LoLClientProfileReportDto {
  puuid: string | null
  riotId: string | null
  honor: { level: number, checkpoint: number | null } | null
  season: { id: number, split: number | null, totalSplits: number | null, startsOn: string, endsOn: string } | null
  previousSeasonId: number | null
  queues: LoLClientQueueRanksDto[]
}

export interface LoLClientProfileResultDto {
  playerId: number
  seasonsWritten: number
}
