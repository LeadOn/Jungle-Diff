/**
 * The GameOn API serves an account's stored data without calling Riot when a visitor refreshed the
 * same account less than two minutes ago (`RefreshThrottle`, `gameon_admin` excepted), and says
 * nothing about it: the answer looks like a fresh one. The page therefore holds the button itself for
 * the same delay, per account, rather than let a click look like a refresh that never happened.
 */
export const SUMMONER_REFRESH_COOLDOWN_MS = 2 * 60_000

/** `localStorage` key of the accounts refreshed from this browser: kept across pages and reloads. */
export const SUMMONER_REFRESH_STORAGE_KEY = 'jd-summoner-refreshed'

/** When each account was last refreshed from here (epoch ms), by account id. */
export type RefreshLog = Record<string, number>

/** Milliseconds left before the account may be refreshed again, 0 when it may be now. */
export function refreshCooldownLeft(refreshedAt: number | undefined, now: number, cooldownMs: number): number {
  if (refreshedAt === undefined) return 0
  // Capped at the full delay: a clock put back must not hold the button any longer than that.
  return Math.min(cooldownMs, Math.max(0, refreshedAt + cooldownMs - now))
}

/** The entries still holding their account back: the others are dropped so the log never grows. */
function liveEntries(log: RefreshLog, now: number, cooldownMs: number): RefreshLog {
  const live: RefreshLog = {}
  for (const [id, at] of Object.entries(log)) {
    if (refreshCooldownLeft(at, now, cooldownMs) > 0) live[id] = at
  }
  return live
}

/** Reads a stored log, keeping only well-formed entries still running. Anything unreadable is an empty log. */
export function parseRefreshLog(raw: string | null, now: number, cooldownMs: number): RefreshLog {
  if (!raw) return {}
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return {}
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const log: RefreshLog = {}
  for (const [id, at] of Object.entries(value)) {
    if (typeof at === 'number' && Number.isFinite(at)) log[id] = at
  }
  return liveEntries(log, now, cooldownMs)
}

/** The log once `id` was refreshed at `now`; a new object, expired entries dropped. */
export function withRefresh(log: RefreshLog, id: string, now: number, cooldownMs: number): RefreshLog {
  return { ...liveEntries(log, now, cooldownMs), [id]: now }
}

/** A wait in French, to the second: « 45 s », « 2 min », « 1 min 05 ». */
export function formatCooldown(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000))
  if (seconds < 60) return `${seconds} s`
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  return rest === 0 ? `${minutes} min` : `${minutes} min ${String(rest).padStart(2, '0')}`
}
