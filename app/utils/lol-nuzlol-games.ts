import type { LoLNuzlolGameLinkDto, LoLNuzlolGameRecord, LoLNuzlolMode } from '~/lib/types'
import { NUZLOL_MODE_LABELS, nuzlolPlainText, nuzlolSpellName } from '~/utils/lol-nuzlol'

/** The engine's capture codes (`captureResult`), in words: they used to reach the journal raw. */
const CAPTURE_RESULTS: Record<string, string> = {
  wheel: 'Capture : roue gagnée',
  lost: 'Capture perdue',
  postponed: 'Capture retentée à la game suivante',
  none: 'Capture gagnée, aucun champion à prendre',
}

/** Why the build was not respected: a game recorded before the details only says so. */
function buildNotes(g: LoLNuzlolGameRecord): string[] {
  const check = g.buildCheck
  if (!check) return []
  const out: string[] = []
  if (check.lateItems?.length) out.push('Objet hors build gardé plus de 2 min : aucune récompense')
  if (check.badItems.length) out.push('Objets hors build')
  if (check.badKeystone) out.push('Rune majeure hors build')
  if (check.badRunes) out.push('Page de runes différente')
  if (check.badSpells?.length) out.push(`Sorts hors build (${check.badSpells.map(nuzlolSpellName).join(', ')})`)
  return out.length ? out : [g.whim ? 'Caprice non respecté' : 'Build non respecté']
}

/** What a game changed in its run, in a few words each: the journal's game lines and the match page's band. */
export function nuzlolGameNotes(g: LoLNuzlolGameRecord): string[] {
  const out: string[] = []
  if (!g.valid && g.invalidReason) out.push(g.invalidReason)
  if (g.placement) out.push('Placement')
  if (g.mvp) out.push('MVP')
  if (g.event?.kind === 'doubleXp') out.push('Double XP')
  if (g.event?.kind === 'objective') out.push(g.event.done ? `Objectif réussi (+${g.event.gold} or)` : 'Objectif raté')
  if (g.capture) out.push(g.captureResult ? (CAPTURE_RESULTS[g.captureResult] ?? g.captureResult) : 'Game de capture')
  if (g.whim) out.push(`Caprice : build ${g.whim}`)
  if (g.devolved) out.push('Évolution perdue, retour niveau 1')
  if (g.died) out.push(g.killer ? `Mort (${g.killer.name})` : 'Mort')
  if (g.levelUp) out.push(g.xp > 1 ? `Niveau ${g.levelUp} (+${g.xp})` : `Niveau ${g.levelUp}`)
  for (const d of g.drops) out.push(`Drop : ${d.name}`)
  if (g.rankUp) out.push(g.rankUp)
  if (g.buildCheck && !g.buildCheck.ok) out.push(...buildNotes(g))
  if (g.streakBonus) out.push(g.streakBonus)
  if (g.gold) out.push(`+${g.gold} or`)
  return out
}

/** A crew game as one run recorded it, ready to show: the history badge and the match page's band. */
export interface NuzlolGameLink {
  matchId: string
  /** The LoL account that played it. */
  playerId: number
  /** That account's team, null when unknown. */
  teamId: number | null
  runId: number
  runNumber: number
  mode: LoLNuzlolMode
  /** The run owner's nickname. */
  owner: string
  /** The game's number in the run. */
  gameNo: number
  /** « issandre (Mel) », or the champion alone. */
  champion: string
  /** Whether the game counted in the run. */
  valid: boolean
  win: boolean
  /** What it changed, plain text (the API's strings may carry client markup). */
  notes: string[]
}

/** The API's link (`GET /lol/nuzlol/games`) as the badge and the band say it. */
export function nuzlolGameLink(dto: LoLNuzlolGameLinkDto): NuzlolGameLink {
  const g = dto.game
  return {
    matchId: dto.matchId,
    playerId: dto.playerId,
    teamId: dto.teamId,
    runId: dto.runId,
    runNumber: dto.number,
    mode: dto.mode,
    owner: dto.player.nickname,
    gameNo: g.no,
    champion: dto.nickname && dto.nickname !== g.championName ? `${dto.nickname} (${g.championName})` : g.championName,
    valid: g.valid,
    win: g.win,
    notes: nuzlolGameNotes(g).map(note => nuzlolPlainText(note)),
  }
}

/** The badge's tooltip: which run, which game, and whether it counted. */
export function nuzlolGameLinkSummary(link: NuzlolGameLink): string {
  const head = `Game ${link.gameNo} de la run NuzLoL #${link.runNumber} (${NUZLOL_MODE_LABELS[link.mode]}) avec ${link.champion}`
  return link.valid ? head : `${head} · ne compte pas`
}
