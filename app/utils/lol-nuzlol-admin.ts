import type {
  LoLNuzlolChampion,
  LoLNuzlolChampionStatus,
  LoLNuzlolMetaChampionDto,
  LoLNuzlolRunState,
} from '~/lib/types'

/**
 * The admin space's NuzLoL editor: the run's whole document is edited as a copy, then sent back at once
 * (`PUT lol/nuzlol/admin/runs/{id}`). The API checks what keeps the engine able to read it (identity,
 * statuses, places, limits) and journals the edit; these helpers only shape the copy.
 */

export const NUZLOL_CHAMPION_STATUS_LABELS: Record<LoLNuzlolChampionStatus, string> = {
  alive: 'En vie',
  dead: 'Tombé',
  gone: 'Parti',
  traded: 'Échangé',
}

/**
 * The place a champion must hold with a status: one given in a trade is in neither the team nor the PC (the API
 * refuses it there). Any other status keeps its place.
 */
export function nuzlolPlaceForStatus(status: LoLNuzlolChampionStatus, place: NuzlolPlace): NuzlolPlace {
  return status === 'traded' ? 'none' : place
}

/** The editor's form classes, shared by the run page and the champion editor. */
export const ADMIN_NUZLOL_FIELD = 'h-9 min-w-0 rounded-2 border border-line-strong bg-surface px-2.5 text-sm text-ink hover:border-ink-3'
export const ADMIN_NUZLOL_LABEL = 'flex min-w-0 flex-col gap-1.5 text-[13px] font-semibold text-ink'
export const ADMIN_NUZLOL_HINT = 'text-[12px] font-normal leading-snug text-ink-2'

/** A number field's value as a whole number, 0 when it is not one. */
export function adminNumber(event: Event): number {
  const value = Number((event.target as HTMLInputElement).value)
  return Number.isFinite(value) ? Math.trunc(value) : 0
}

export type NuzlolPlace = 'team' | 'pc' | 'none'

export const NUZLOL_PLACE_LABELS: Record<NuzlolPlace, string> = { team: 'Équipe', pc: 'PC', none: 'Ni l’un ni l’autre' }

/** A deep copy the editor may change freely: the original stays as read, for the changes list. */
export function cloneRunState(state: LoLNuzlolRunState): LoLNuzlolRunState {
  return JSON.parse(JSON.stringify(state)) as LoLNuzlolRunState
}

export function nuzlolPlaceOf(run: LoLNuzlolRunState, uid: string): NuzlolPlace {
  if (run.team.includes(uid)) return 'team'
  return run.pc.includes(uid) ? 'pc' : 'none'
}

/** Moves a champion to the team, the PC or neither, at the end of its new list. */
export function setNuzlolPlace(run: LoLNuzlolRunState, uid: string, place: NuzlolPlace) {
  run.team = run.team.filter(x => x !== uid)
  run.pc = run.pc.filter(x => x !== uid)
  if (place === 'team') run.team.push(uid)
  else if (place === 'pc') run.pc.push(uid)
}

/** The next free champion uid: champions, wheels and eggs share one counter (`seq`), which the API moves past it. */
function nextChampionUid(run: LoLNuzlolRunState): string {
  const ids = [...run.champions.map(c => c.uid), ...(run.wheels ?? []).map(w => w.id), ...(run.eggs ?? []).map(e => e.id)]
  const highest = Math.max(run.seq ?? 0, ...ids.map(id => Number(/\d+/.exec(id)?.[0] ?? 0)))
  return `c${highest + 1}`
}

/**
 * A champion added by hand: level 1, in the PC, at the run's starting affinity, with an empty kit the admin
 * fills (or the build the API fixes before its first game).
 */
export function adminChampion(run: LoLNuzlolRunState, meta: LoLNuzlolMetaChampionDto, now: Date): LoLNuzlolChampion {
  const game = run.games.length
  return {
    uid: nextChampionUid(run),
    championId: meta.id,
    key: meta.key,
    name: meta.name,
    title: meta.title,
    skinNum: 0,
    skinName: 'default',
    skinPending: false,
    shiny: false,
    build: null,
    kit: { items: [], keystone: null, page: null, from: 'admin', role: null, victim: null, game: null, recorded: false },
    kit2: null,
    extraItems: [],
    extraKeystone: null,
    extraPage: null,
    perksUsed: { runes: false, build: false, second: false },
    pendingRecord: null,
    nickname: '',
    renameOpen: false,
    level: 1,
    status: 'alive',
    affinity: run.rules.affinityStart,
    idle: 0,
    pcIdle: 0,
    sad: false,
    restLeft: 0,
    obtainedOn: now.toISOString(),
    // The front and the journal know four ways in: a champion given by hand counts as a capture.
    obtainedHow: 'wheel',
    obtainedGame: game,
    diedOn: null,
    deathGame: null,
    deathCause: null,
    deathAgainst: null,
    deathKda: null,
    revived: 0,
    eggCooldownUntil: 0,
    stats: { games: 0, wins: 0, losses: 0, kills: 0, deaths: 0, assists: 0, cs: 0, damage: 0, vision: 0, duration: 0, lp: 0 },
    history: [],
    preEvolution: null,
  }
}

type Json = null | boolean | number | string | Json[] | { [key: string]: Json }

const keyOf = (value: Json): string | null => {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const key = value.uid ?? value.id
    if (typeof key === 'string' || typeof key === 'number') return String(key)
  }
  return null
}

const isRecord = (value: Json): value is { [key: string]: Json } => !!value && typeof value === 'object' && !Array.isArray(value)

/** Whether two JSON values are the same, keys in any order; stops at the first difference. */
function sameJson(a: Json, b: Json): boolean {
  if (a === b) return true
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => sameJson(x, b[i]!))
  }
  if (!isRecord(a) || !isRecord(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every(key => key in b && sameJson(a[key]!, b[key]!))
}

/**
 * Where two documents differ, as paths ("gold", "champions › c3 › level", "team"). Lists of objects with an
 * `uid` or `id` are matched on it, so moving one champion does not mark the others; other lists are compared
 * whole. Capped at `limit` paths. Each value is visited once: the editor runs it on every change to a document that
 * can weigh hundreds of kilobytes.
 */
export function nuzlolRunChanges(before: unknown, after: unknown, limit = 200): string[] {
  const out: string[] = []
  const walk = (a: Json, b: Json, path: string) => {
    if (out.length >= limit || a === b) return
    if (Array.isArray(a) && Array.isArray(b)) {
      const keys = [...a, ...b].map(keyOf)
      if (keys.every(k => k !== null)) {
        const left = new Map(a.map(x => [keyOf(x)!, x]))
        const right = new Map(b.map(x => [keyOf(x)!, x]))
        for (const key of new Set([...left.keys(), ...right.keys()])) {
          const next = path ? `${path} › ${key}` : key
          if (!left.has(key)) out.push(`${next} (ajouté)`)
          else if (!right.has(key)) out.push(`${next} (retiré)`)
          else walk(left.get(key)!, right.get(key)!, next)
          if (out.length >= limit) return
        }
        return
      }
      if (!sameJson(a, b)) out.push(path || '(document)')
      return
    }
    if (isRecord(a) && isRecord(b)) {
      for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
        walk(a[key] ?? null, b[key] ?? null, path ? `${path} › ${key}` : key)
        if (out.length >= limit) return
      }
      return
    }
    if (!sameJson(a, b)) out.push(path || '(document)')
  }
  walk(before as Json, after as Json, '')
  return out
}
