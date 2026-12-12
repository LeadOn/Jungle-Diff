import type { ChangelogApp, ChangelogEntry, ChangelogKind, ChangelogRelease } from '~/lib/types/changelog'

/** The order releases list their entries in, and each group's heading. */
export const CHANGELOG_KINDS: readonly ChangelogKind[] = ['feature', 'improvement', 'fix']

export const CHANGELOG_KIND_LABELS: Record<ChangelogKind, string> = {
  feature: 'Nouveautés',
  improvement: 'Améliorations',
  fix: 'Corrections',
}

/** How many releases « Quoi de neuf » shows at most, the newest first. */
export const CHANGELOG_MODAL_MAX = 5

interface Semver {
  core: [number, number, number]
  prerelease: string[]
}

const SEMVER = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/

/** A version's parts, or null when it is not semver. Build metadata (`+…`) is dropped: it never orders. */
export function parseSemver(version: string): Semver | null {
  const match = SEMVER.exec(version.trim())
  if (!match) return null
  return {
    core: [Number(match[1]), Number(match[2]), Number(match[3])],
    prerelease: match[4] ? match[4].split('.') : [],
  }
}

const NUMERIC = /^\d+$/

/** semver.org's precedence of two pre-release identifiers. */
function compareIdentifier(a: string, b: string): number {
  const aNumeric = NUMERIC.test(a)
  const bNumeric = NUMERIC.test(b)
  if (aNumeric && bNumeric) return Math.sign(Number(a) - Number(b))
  if (aNumeric) return -1
  if (bNumeric) return 1
  return a < b ? -1 : a > b ? 1 : 0
}

/**
 * Negative when `a` comes before `b`, positive after, 0 when equal, by semver precedence: `1.10.0` after `1.9.0`,
 * a pre-release before its final version. A version that is not semver comes before every valid one.
 */
export function compareSemver(a: string, b: string): number {
  const left = parseSemver(a)
  const right = parseSemver(b)
  if (!left || !right) return (left ? 1 : 0) - (right ? 1 : 0)
  for (let i = 0; i < 3; i++) {
    const diff = left.core[i]! - right.core[i]!
    if (diff !== 0) return Math.sign(diff)
  }
  if (!left.prerelease.length || !right.prerelease.length) {
    return (left.prerelease.length ? -1 : 0) + (right.prerelease.length ? 1 : 0)
  }
  const length = Math.max(left.prerelease.length, right.prerelease.length)
  for (let i = 0; i < length; i++) {
    const x = left.prerelease[i]
    const y = right.prerelease[i]
    if (x === undefined) return -1
    if (y === undefined) return 1
    const diff = compareIdentifier(x, y)
    if (diff !== 0) return diff
  }
  return 0
}

const isKind = (value: unknown): value is ChangelogKind => CHANGELOG_KINDS.includes(value as ChangelogKind)

/**
 * The bundled JSON as releases, newest first: what the script writes, read defensively so a hand-edited file can
 * drop a malformed release or entry but never break the page.
 */
export function readChangelog(data: unknown): ChangelogRelease[] {
  if (!Array.isArray(data)) return []
  const releases: ChangelogRelease[] = []
  for (const raw of data as unknown[]) {
    if (!raw || typeof raw !== 'object') continue
    const release = raw as Record<string, unknown>
    if (typeof release.version !== 'string' || !parseSemver(release.version) || typeof release.date !== 'string') continue
    const entries = Array.isArray(release.entries) ? release.entries as unknown[] : []
    releases.push({
      version: release.version,
      date: release.date,
      title: typeof release.title === 'string' && release.title.trim() ? release.title : null,
      entries: entries.flatMap((value): ChangelogEntry[] => {
        const entry = value as Record<string, unknown> | null
        if (!entry || !isKind(entry.kind) || typeof entry.text !== 'string' || !entry.text.trim()) return []
        return [{ kind: entry.kind, scope: typeof entry.scope === 'string' && entry.scope ? entry.scope : null, text: entry.text }]
      }),
    })
  }
  return releases.sort((a, b) => compareSemver(b.version, a.version))
}

/**
 * The releases « Quoi de neuf » shows, newest first: never one above the version running. With nothing seen yet
 * (a first visit, or the first deployment of the changelog), the latest release alone; after an older version,
 * those strictly above it, `max` at most; otherwise none. A release without an entry announces nothing.
 */
export function releasesToAnnounce(
  releases: readonly ChangelogRelease[],
  currentVersion: string | null,
  lastSeenVersion: string | null,
  max = CHANGELOG_MODAL_MAX,
): ChangelogRelease[] {
  if (!currentVersion || !parseSemver(currentVersion)) return []
  const live = releases
    .filter(release => release.entries.length > 0 && compareSemver(release.version, currentVersion) <= 0)
    .sort((a, b) => compareSemver(b.version, a.version))
  const seen = lastSeenVersion && parseSemver(lastSeenVersion) ? lastSeenVersion : null
  if (!seen) return live.slice(0, 1)
  if (compareSemver(seen, currentVersion) >= 0) return []
  return live.filter(release => compareSemver(release.version, seen) > 0).slice(0, max)
}

/** A release's entries by kind, in `CHANGELOG_KINDS` order, empty groups left out. */
export function groupChangelogEntries(entries: readonly ChangelogEntry[]): { kind: ChangelogKind, label: string, entries: ChangelogEntry[] }[] {
  return CHANGELOG_KINDS
    .map(kind => ({ kind, label: CHANGELOG_KIND_LABELS[kind], entries: entries.filter(entry => entry.kind === kind) }))
    .filter(group => group.entries.length > 0)
}

const releaseDateFormat = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long', year: 'numeric' })

/** « 12 décembre 2026 », the Paris day of the release; the raw value when it is no date. */
export function formatReleaseDate(date: string): string {
  const time = Date.parse(date)
  return Number.isNaN(time) ? date : releaseDateFormat.format(time)
}

/** The `localStorage` key holding the last version whose news was seen. */
export const changelogStorageKey = (app: ChangelogApp): string =>
  `${app === 'site' ? 'junglediff' : 'junglediff-desktop'}.changelog.lastSeenVersion`
