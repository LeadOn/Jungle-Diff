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
  LoLNuzlolRole,
} from '~/lib/types'
import { formatDayMonth } from '~/utils/date'
import { TIER_ORDER } from '~/utils/lol-tier'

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
  abandoned: 'Abandonnée',
}

export const NUZLOL_HOW_LABELS: Record<LoLNuzlolChampion['obtainedHow'], string> = {
  starter: 'Starter',
  wheel: 'Capture',
  kill: 'Drop',
  egg: 'Œuf',
  trade: 'Échange',
}

/** The tiers, lowest first, as the API spells them: the site's own order. */
export const NUZLOL_TIERS = TIER_ORDER

/** A tier's divisions, lowest first. */
export const NUZLOL_DIVISIONS = ['IV', 'III', 'II', 'I'] as const
const APEX_FROM = 7

/** The unit of a run's points: LP in ranked, « pts » for the virtual MMR rank of a Normale run. */
export function nuzlolLpUnit(run: Pick<LoLNuzlolRunState, 'mode'>): string {
  return run.mode === 'normal' ? 'pts' : 'LP'
}

/** Same scale as the engine (`NuzlolRanks.AbsLp`): Iron IV 0 LP is 0, a division is 100, Master 0 LP is 2800. */
export function nuzlolAbsLp(rank: LoLNuzlolRank | null | undefined): number | null {
  if (!rank) return null
  const tier = NUZLOL_TIERS.indexOf(rank.tier?.toUpperCase() as typeof NUZLOL_TIERS[number])
  if (tier < 0) return null
  if (tier >= APEX_FROM) return 2800 + rank.lp
  const division = Math.max(0, (NUZLOL_DIVISIONS as readonly string[]).indexOf((rank.division || 'IV').toUpperCase()))
  return tier * 400 + division * 100 + rank.lp
}

/** The champion's displayed name: its nickname when it has one. */
export function nuzlolShortName(champion: Pick<LoLNuzlolChampion, 'name' | 'nickname'>): string {
  return champion.nickname || champion.name
}

/** Data Dragon's loading-screen art for a skin: the portrait the cards and the wheel use. */
export function nuzlolLoadingArt(championId: string, skinNum = 0): string {
  if (!championId) return ''
  return `https://ddragon.leagueoflegends.com/cdn/img/champion/loading/${championId}_${skinNum}.jpg`
}

/**
 * A loading-screen art that failed to load (a skin Data Dragon lacks): the champion's base art instead, then
 * nothing rather than a broken image.
 */
export function nuzlolOnArtError(event: Event, championId: string): void {
  const img = event.target as HTMLImageElement
  const base = nuzlolLoadingArt(championId, 0)
  if (img.src !== base) img.src = base
  else img.classList.add('invisible')
}

const itemNames = new WeakMap<LoLNuzlolMetaDto, Map<number, string>>()

/** An item's French name from the patch data, « Objet {id} » when the patch does not know it. */
export function nuzlolItemName(meta: LoLNuzlolMetaDto | null | undefined, id: number): string {
  if (!meta) return `Objet ${id}`
  let names = itemNames.get(meta)
  if (!names) {
    names = new Map(meta.items.map(item => [item.id, nuzlolPlainText(item.name)]))
    itemNames.set(meta, names)
  }
  return names.get(id) ?? `Objet ${id}`
}

/**
 * Whether a run imposes the whole rune page (rules version 2 and later); a version-1 run imposes the keystone alone.
 */
export function nuzlolWholeKit(run: Pick<LoLNuzlolRunState, 'version'>): boolean {
  return (run.version ?? 0) >= 2
}

/** Data Dragon's splash art for a skin: only the run's hero and the reveals draw it. */
export function nuzlolSplashArt(championId: string, skinNum = 0): string {
  if (!championId) return ''
  return `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${championId}_${skinNum}.jpg`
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

/** Whether a champion has left the run for good: fallen or gone. A champion given in a trade has not fallen. */
export function nuzlolHasFallen(c: Pick<LoLNuzlolChampion, 'status'>): boolean {
  return c.status === 'dead' || c.status === 'gone'
}

/** The run's fallen champions, for the memorial and its count: dead or gone, never one given in a trade. */
export function nuzlolFallen(run: Pick<LoLNuzlolRunState, 'champions'>): LoLNuzlolChampion[] {
  return run.champions.filter(nuzlolHasFallen)
}

const time = (iso: string | null | undefined) => (iso ? new Date(iso).getTime() : 0)

/** The champions the run gave to other players' runs, the latest trade first. */
export function nuzlolTraded(run: Pick<LoLNuzlolRunState, 'champions'>): LoLNuzlolChampion[] {
  return run.champions.filter(c => c.status === 'traded').sort((a, b) => time(b.tradedOn) - time(a.tradedOn))
}

/** "Échangé avec Pseudo le 13 déc.", each part only when the API knows it. */
export function nuzlolTradedLine(c: Pick<LoLNuzlolChampion, 'tradedOn' | 'tradedWith'>): string {
  return ['Échangé', c.tradedWith ? `avec ${c.tradedWith}` : '', c.tradedOn ? `le ${formatDayMonth(c.tradedOn)}` : '']
    .filter(Boolean).join(' ')
}

/**
 * The team or the PC with `uid` dropped on `target` (it takes its place: after it when moved down, before it when
 * moved up) or at the end when `target` is null; `null` when nothing moves. Sent whole as the `order` action.
 */
export function nuzlolReorder(list: readonly string[], uid: string, target: string | null): string[] | null {
  if (!list.includes(uid) || uid === target || (target !== null && !list.includes(target))) return null
  const order = list.filter(id => id !== uid)
  order.splice(target === null ? order.length : list.indexOf(target), 0, uid)
  return order.join() === list.join() ? null : order
}

/** The list with `uid` one place earlier (-1) or later (1), for the keyboard; `null` at either end. */
export function nuzlolShift(list: readonly string[], uid: string, delta: -1 | 1): string[] | null {
  const neighbour = list[list.indexOf(uid) + delta]
  return neighbour ? nuzlolReorder(list, uid, neighbour) : null
}

/**
 * The dot colour of a journal line, as the standalone app draws it: red for a loss of a champion,
 * amber for a warning, green for an arrival, gold for a capture or a reward, light for progress.
 */
const EVENT_TONES: Record<string, string> = {
  death: 'bg-nz-red', gone: 'bg-nz-red', run_over: 'bg-nz-red', defeat: 'bg-nz-red/70', devolve: 'bg-nz-red/70',
  capture_lost: 'bg-nz-amber', warning: 'bg-nz-amber', neglect: 'bg-nz-amber', rest: 'bg-nz-amber', whim: 'bg-nz-amber',
  capture: 'bg-nz-green', drop: 'bg-nz-green', hatch: 'bg-nz-green', revive: 'bg-nz-green', trade: 'bg-nz-teal',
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

const ownedSets = new WeakMap<readonly string[], Set<string>>()

/**
 * Whether the run's account owns a champion in League (read by its desktop app), from `dto.ownedChampions`: `null`
 * while unknown, and `undefined` from an API that does not tell (nothing to show then, not even « inconnu »).
 */
export function nuzlolOwnsInLeague(owned: LoLNuzlolRunDto['ownedChampions'], key: string): boolean | null | undefined {
  if (owned === undefined) return undefined
  if (owned === null) return null
  let set = ownedSets.get(owned)
  if (!set) {
    set = new Set(owned)
    ownedSets.set(owned, set)
  }
  return set.has(key)
}

/** The NuzLoL dialogs open, the last on top: only that one answers Escape and Tab (`NuzlolModal`). */
export const openNuzlolModals: symbol[] = []

/** A run still being played: its starter to pick, or games counting (paused included); not one set aside. */
export function nuzlolRunInProgress(run: { status: LoLNuzlolRunStatus }): boolean {
  return run.status === 'starter' || run.status === 'active' || run.status === 'paused'
}

/** Games a champion at its affinity limit still sits out; 0 when it can be played. */
export function nuzlolRestLeft(c: LoLNuzlolChampion): number {
  return c.status === 'alive' ? Math.max(0, c.restLeft ?? 0) : 0
}

/**
 * Whether a resting champion is played as usual anyway: no other team champion can be picked, each resting or not
 * owned in League. The API's `restWaived`.
 */
export function nuzlolRestWaived(dto: LoLNuzlolRunDto, c: LoLNuzlolChampion): boolean {
  return nuzlolRestLeft(c) > 0 && !!dto.championStatus[c.uid]?.restWaived
}

/** Games a champion still sits out, 0 when it can be played — its rest waived included. */
export function nuzlolRestBlocking(dto: LoLNuzlolRunDto, c: LoLNuzlolChampion): number {
  return nuzlolRestWaived(dto, c) ? 0 : nuzlolRestLeft(c)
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
const NUZLOL_KIT_SOURCES: Record<string, string> = {
  'first-game': 'Fixé par la 1re game qui respecte l’archétype',
  game: 'Fixé par une game',
  opgg: '',
  snapshot: '',
  archetype: 'Archétype imposé, objets complétés en jouant',
  kill: 'Build exact du joueur tué',
  admin: 'Fixé par un admin',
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

const NUZLOL_ROLE_LABELS: Record<LoLNuzlolRole, string> = {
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
