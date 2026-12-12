import type {
  LoLNuzlolChampion,
  LoLNuzlolMode,
  LoLNuzlolRank,
  LoLNuzlolRunDto,
  LoLNuzlolRunState,
  LoLNuzlolRunStatus,
  LoLNuzlolKit,
  LoLNuzlolLeaveRisk,
  LoLNuzlolMetaChampionDto,
  LoLNuzlolMetaDto,
  LoLNuzlolMetaRuneDto,
  LoLNuzlolRole,
} from '~/lib/types'
import { STAT_SHARDS } from '~/utils/lol-loadout'

/**
 * NuzLoL helpers. The rules live on the API; what is here only labels and draws what it answers.
 */

export const NUZLOL_MODE_LABELS: Record<LoLNuzlolMode, string> = {
  solo: 'Solo/Duo',
  flex: 'Flex',
  normal: 'Normale',
}

export const NUZLOL_STATUS_LABELS: Record<LoLNuzlolRunStatus, string> = {
  starter: 'Choix du starter',
  active: 'En cours',
  paused: 'En pause',
  parked: 'Mise de côté',
  over: 'Terminée',
  abandoned: 'Archivée',
}

export const NUZLOL_HOW_LABELS: Record<LoLNuzlolChampion['obtainedHow'], string> = {
  starter: 'Starter',
  wheel: 'Capture',
  kill: 'Drop',
  egg: 'Œuf',
}

/** The tiers, lowest first, as the API spells them. */
export const NUZLOL_TIERS = ['IRON', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND', 'MASTER', 'GRANDMASTER', 'CHALLENGER'] as const

const DIVISIONS = ['IV', 'III', 'II', 'I']
const APEX_FROM = 7

/** Same scale as the engine (`NuzlolRanks.AbsLp`): Iron IV 0 LP is 0, a division is 100, Master 0 LP is 2800. */
export function nuzlolAbsLp(rank: LoLNuzlolRank | null | undefined): number | null {
  if (!rank) return null
  const tier = NUZLOL_TIERS.indexOf(rank.tier?.toUpperCase() as typeof NUZLOL_TIERS[number])
  if (tier < 0) return null
  if (tier >= APEX_FROM) return 2800 + rank.lp
  const division = Math.max(0, DIVISIONS.indexOf((rank.division || 'IV').toUpperCase()))
  return tier * 400 + division * 100 + rank.lp
}

/** The champion's displayed name: its nickname when it has one. */
export function nuzlolDisplayName(champion: Pick<LoLNuzlolChampion, 'name' | 'nickname'>): string {
  return champion.nickname ? `${champion.nickname} (${champion.name})` : champion.name
}

export function nuzlolShortName(champion: Pick<LoLNuzlolChampion, 'name' | 'nickname'>): string {
  return champion.nickname || champion.name
}

/** Data Dragon's loading-screen art for a skin: the portrait the cards and the wheel use. */
export function nuzlolLoadingArt(championId: string, skinNum = 0): string {
  if (!championId) return ''
  return `https://ddragon.leagueoflegends.com/cdn/img/champion/loading/${championId}_${skinNum}.jpg`
}

/** Data Dragon's splash art for a skin: only the run's hero and the reveals draw it. */
export function nuzlolSplashArt(championId: string, skinNum = 0): string {
  if (!championId) return ''
  return `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${championId}_${skinNum}.jpg`
}

/** A rune icon path from runesReforged, served unversioned by Data Dragon. */
export function nuzlolRuneIcon(icon: string | null | undefined): string {
  return icon ? `https://ddragon.leagueoflegends.com/cdn/img/${icon}` : ''
}

/**
 * The champion's pick line from CommunityDragon, in French first. The handover's rule: champion
 * voices only, no bleeps or sound effects anywhere.
 */
export function nuzlolVoiceUrls(championKey: string): string[] {
  if (!championKey) return []
  const base = 'https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global'
  return [
    `${base}/fr_fr/v1/champion-choose-vo/${championKey}.ogg`,
    `${base}/default/v1/champion-choose-vo/${championKey}.ogg`,
  ]
}

export function nuzlolChampion(run: LoLNuzlolRunState, uid: string | null | undefined): LoLNuzlolChampion | undefined {
  return uid ? run.champions.find(c => c.uid === uid) : undefined
}

/** The next game that counts is a capture game: a round is open, or the run is still in its placements (every one is). */
export function nuzlolNextIsCapture(run: LoLNuzlolRunState): boolean {
  return run.rounds.pending > 0 || run.validGames < run.rules.placementGames
}

export function nuzlolTeam(run: LoLNuzlolRunState): LoLNuzlolChampion[] {
  return run.team.map(uid => nuzlolChampion(run, uid)).filter((c): c is LoLNuzlolChampion => !!c)
}

export function nuzlolPc(run: LoLNuzlolRunState): LoLNuzlolChampion[] {
  return run.pc.map(uid => nuzlolChampion(run, uid)).filter((c): c is LoLNuzlolChampion => !!c)
}

/** The champion the run last played with, for the hero's backdrop: the starter before any game. */
export function nuzlolHeroChampion(dto: LoLNuzlolRunDto): LoLNuzlolChampion | undefined {
  const run = dto.run
  const last = [...run.games].reverse().find(g => g.uid)
  return nuzlolChampion(run, last?.uid) ?? run.champions.find(c => c.obtainedHow === 'starter') ?? run.champions[0]
}

/**
 * The dot colour of a journal line, as the standalone app draws it: red for a loss of a champion,
 * amber for a warning, green for an arrival, gold for a capture or a reward, light for progress.
 */
const EVENT_TONES: Record<string, string> = {
  death: 'bg-nz-red', gone: 'bg-nz-red', run_over: 'bg-nz-red', defeat: 'bg-nz-red/70', devolve: 'bg-nz-red/70',
  capture_lost: 'bg-nz-amber', warning: 'bg-nz-amber', neglect: 'bg-nz-amber', rest: 'bg-nz-amber', whim: 'bg-nz-amber',
  capture: 'bg-nz-green', drop: 'bg-nz-green', hatch: 'bg-nz-green', revive: 'bg-nz-green',
  capture_postponed: 'bg-nz-gold', shiny: 'bg-nz-shiny', capture_ready: 'bg-nz-gold', badge: 'bg-nz-gold', round_open: 'bg-nz-gold', round: 'bg-nz-gold',
  streak: 'bg-nz-gold', egg: 'bg-nz-gold', objective: 'bg-nz-gold', mvp: 'bg-nz-gold', evolve: 'bg-nz-gold',
  level: 'bg-nz-text', team_change: 'bg-nz-text', victory: 'bg-nz-text',
}

export function nuzlolEventTone(type: string): string {
  return EVENT_TONES[type] ?? 'bg-nz-faint'
}

/** Journal lines worth a glance: the engine's bookkeeping (moves, build notes) stays in the full journal. */
export function nuzlolNotableEvent(type: string): boolean {
  return !['move', 'info', 'build'].includes(type)
}

/** How many extra item slots a level opens: one per level from 2, nine at most. */
export function nuzlolExtraSlots(level: number): number {
  return Math.max(0, Math.min(9, level - 1))
}

/** The Rift's summoner spells, by Riot id: their French name and their Data Dragon id (for the icon). */
export const NUZLOL_SPELLS: Record<number, { name: string, key: string }> = {
  4: { name: 'Saut éclair', key: 'SummonerFlash' },
  14: { name: 'Embrasement', key: 'SummonerDot' },
  12: { name: 'Téléportation', key: 'SummonerTeleport' },
  11: { name: 'Châtiment', key: 'SummonerSmite' },
  7: { name: 'Soins', key: 'SummonerHeal' },
  6: { name: 'Fantôme', key: 'SummonerHaste' },
  21: { name: 'Barrière', key: 'SummonerBarrier' },
  3: { name: 'Fatigue', key: 'SummonerExhaust' },
  1: { name: 'Purge', key: 'SummonerBoost' },
}

/** A run still being played: its starter to pick, or games counting (paused included); not one set aside. */
/**
 * Whether the run's account owns a champion in League (read by its desktop app): `null` while unknown, and
 * `undefined` from an API that does not tell (nothing to show then, not even « inconnu »).
 */
export function nuzlolOwnsInLeague(dto: Pick<LoLNuzlolRunDto, 'ownedChampions'>, key: string): boolean | null | undefined {
  if (dto.ownedChampions === undefined) return undefined
  return dto.ownedChampions === null ? null : dto.ownedChampions.includes(key)
}

export function nuzlolRunInProgress(run: { status: LoLNuzlolRunStatus }): boolean {
  return run.status === 'starter' || run.status === 'active' || run.status === 'paused'
}

/** The levels that each unlock one extra summoner spell, as the API's `SpellSlotsAt`. */
export const NUZLOL_SPELL_LEVELS = [3, 5, 8] as const

/** The rune page's stat shards, by perk id (the match pages' table). */
export const NUZLOL_SHARDS = STAT_SHARDS

/** Extra summoner spell slots unlocked at a level. */
export function nuzlolSpellSlots(level: number): number {
  return NUZLOL_SPELL_LEVELS.filter(l => level >= l).length
}

/** A summoner spell's French name, or its id when unknown. */
export function nuzlolSpellName(id: number): string {
  return NUZLOL_SPELLS[id]?.name ?? `Sort ${id}`
}

/** A kit's rune page as the meta names it. */
export interface NuzlolRunePageView {
  keystone: LoLNuzlolMetaRuneDto | null
  /** The keystone's tree, when the page names it. */
  primaryTree: LoLNuzlolMetaRuneDto | null
  /** The primary tree's three runes under the keystone. */
  primary: LoLNuzlolMetaRuneDto[]
  secondaryTree: LoLNuzlolMetaRuneDto | null
  /** The secondary tree's two runes. */
  secondary: LoLNuzlolMetaRuneDto[]
  /** The stat shards' French names. */
  shards: string[]
  /**
   * The page no longer goes with the kit's keystone (a keystone changed alone, before API 8.7.0): only the keystone
   * is shown, never runes from another tree under it.
   */
  stale: boolean
}

/** Resolves a kit's keystone and rune page against the meta; a rune it lacks keeps a placeholder name and no icon. */
export function nuzlolRunePage(meta: LoLNuzlolMetaDto | null, kit: LoLNuzlolKit | null): NuzlolRunePageView {
  const index = new Map<number, LoLNuzlolMetaRuneDto>()
  const keystones = new Map<number, LoLNuzlolMetaRuneDto>()
  for (const tree of meta?.runes ?? []) {
    index.set(tree.id, { id: tree.id, name: tree.name, icon: tree.icon })
    for (const rune of tree.keystones) keystones.set(rune.id, rune)
    for (const rune of [...tree.keystones, ...(tree.runes ?? [])]) index.set(rune.id, rune)
  }
  const rune = (id: number): LoLNuzlolMetaRuneDto => index.get(id) ?? { id, name: `Rune ${id}`, icon: '' }
  const stale = !!(kit?.keystone && kit.page?.keystone && kit.page.keystone !== kit.keystone)
  const page = stale ? null : kit?.page
  const perks = page?.perks ?? []
  const main = page?.primary
  const sub = page?.sub
  return {
    stale,
    keystone: kit?.keystone ? keystones.get(kit.keystone) ?? null : null,
    primaryTree: main ? index.get(main) ?? null : null,
    primary: perks.slice(1, 4).map(id => rune(id)),
    secondaryTree: sub ? index.get(sub) ?? null : null,
    secondary: perks.slice(4, 6).map(id => rune(id)),
    shards: (page?.shards ?? []).map(id => NUZLOL_SHARDS[id] ?? `Stat ${id}`),
  }
}

/** Games a champion at its affinity limit still sits out; 0 when it can be played. */
export function nuzlolRestLeft(c: LoLNuzlolChampion): number {
  return c.status === 'alive' ? Math.max(0, c.restLeft ?? 0) : 0
}

/** "2 games" / "1 game": what a rest still lasts. */
export function nuzlolRestLabel(c: LoLNuzlolChampion): string {
  const n = nuzlolRestLeft(c)
  return `${n} game${n > 1 ? 's' : ''}`
}

/** A leave risk drawn in red: critical, or the sadness count, which is red from its first game. */
export function nuzlolRiskRed(risk: LoLNuzlolLeaveRisk): boolean {
  return risk.level === 'critical' || risk.kind === 'sad'
}

/**
 * A sad champion's count to a certain leave ("4/10"), or `null` when the run's rules leave it to chance
 * (a run from before, or rules changed by an admin).
 */
export function nuzlolSadCount(run: LoLNuzlolRunState, c: LoLNuzlolChampion): string | null {
  const r = run.rules
  if (!c.sad || r.leaveChance < 100 || r.leaveAfter <= 0) return null
  return `${Math.min(c.idle, r.leaveAfter)}/${r.leaveAfter}`
}

/** Where a build comes from, as a caption. An OP.GG build (`opgg`, `snapshot`) is simply the build: no caption. */
export const NUZLOL_KIT_SOURCES: Record<string, string> = {
  'first-game': 'Fixé par la 1re game qui respecte l’archétype',
  game: 'Fixé par une game',
  opgg: '',
  snapshot: '',
  archetype: 'Archétype imposé, objets complétés en jouant',
  kill: 'Build exact du joueur tué',
}

const NUZLOL_DEATH_CAUSES: Record<string, string> = {
  defeat: 'Une défaite, une vie.',
  neglect: 'Trop longtemps délaissé dans l’équipe.',
  pc: 'Trop longtemps au PC sans être joué.',
}

/** Why a champion left the run, in a sentence. */
export function nuzlolDeathCause(cause: string | null | undefined): string {
  return cause ? NUZLOL_DEATH_CAUSES[cause] ?? '' : ''
}

export function nuzlolKitSource(kit: LoLNuzlolKit | null | undefined): string {
  if (!kit) return ''
  const base = NUZLOL_KIT_SOURCES[kit.from] ?? kit.from
  if (kit.from === 'kill' && kit.victim) return `${base} (${kit.victim})`
  if (kit.from === 'game' && kit.game) return `${base} (game ${kit.game})`
  return base
}

/**
 * Toast kinds to the tone of their accent. Result colours only on what is won or lost; gold is the
 * ladder's #1 and "Vous" in Canopée, so nothing here borrows it.
 */
export function nuzlolToastTone(kind: string): 'win' | 'loss' | 'neutral' {
  if (kind === 'capture' || kind === 'drop' || kind === 'level' || kind === 'round') return 'win'
  if (kind === 'death' || kind === 'warn') return 'loss'
  return 'neutral'
}

export const NUZLOL_ROLE_LABELS: Record<LoLNuzlolRole, string> = {
  TOP: 'Top',
  JUNGLE: 'Jungle',
  MID: 'Mid',
  ADC: 'ADC',
  SUPPORT: 'Support',
}

export function nuzlolRoleLabel(role: string | null | undefined): string {
  return role ? NUZLOL_ROLE_LABELS[role as LoLNuzlolRole] ?? role : ''
}

/** Champions that may parent an egg right now: alive, and past their last egg's wait. */
export function nuzlolEggParents(run: LoLNuzlolRunState): LoLNuzlolChampion[] {
  return run.champions.filter(c => c.status === 'alive' && run.validGames >= (c.eggCooldownUntil ?? 0))
}

/** Valid games a champion still waits before parenting another egg (0 when it may). */
export function nuzlolEggWait(run: LoLNuzlolRunState, champion: LoLNuzlolChampion): number {
  return Math.max(0, (champion.eggCooldownUntil ?? 0) - run.validGames)
}

/**
 * What two parents could hatch, as the API draws it: any champion not yet in the run sharing a parent's
 * main position or region. A preview only — the API decides when the egg is laid.
 */
export function nuzlolEggPreview(champions: readonly LoLNuzlolMetaChampionDto[], run: LoLNuzlolRunState, parentKeys: readonly string[]) {
  const byKey = new Map(champions.map(c => [c.key, c]))
  const parents = parentKeys.map(k => byKey.get(k)).filter((c): c is LoLNuzlolMetaChampionDto => !!c)
  const roles = [...new Set(parents.map(p => p.role).filter((r): r is string => !!r))]
  const regions = [...new Set(parents.map(p => p.region).filter((r): r is string => !!r))]
  const regionNames = [...new Set(parents.map(p => p.regionName).filter((r): r is string => !!r))]
  const owned = new Set(run.champions.map(c => c.key))
  const pool = champions.filter(c => !owned.has(c.key) && ((!!c.role && roles.includes(c.role)) || (!!c.region && regions.includes(c.region))))
  return { roles, regionNames, pool }
}

/**
 * A text from the API as plain text. Riot's data carries client markup in a few names (Gangplank's
 * upgrades: `<rarityLegendary>…</rarityLegendary><br><subtitleLeft>…`), and journals written before the
 * API cleaned them keep it: the part before a line break, without tags, is what reads.
 */
export function nuzlolPlainText(text: string): string
export function nuzlolPlainText(text: string | null | undefined): string | null
export function nuzlolPlainText(text: string | null | undefined): string | null {
  if (text == null || !text.includes('<')) return text ?? null
  return text
    .split(/<br\s*\/?>/i)
    .map(part => part.replace(/<[^>]*>/g, '').trim())
    .filter(Boolean)
    .join(' — ')
}
