/**
 * The players' changelog (`changelog.json` for the site, `desktop/changelog.json` for the desktop app), written by
 * `scripts/changelog.mjs release` from the `.changes/` fragments and bundled with the site: never fetched.
 */

export type ChangelogKind = 'feature' | 'improvement' | 'fix'

export interface ChangelogEntry {
  kind: ChangelogKind
  /** The area of the product it touches, a slug (`nuzlol`, `stats`…), or null. */
  scope: string | null
  /** French, for players, simple Markdown. */
  text: string
}

export interface ChangelogRelease {
  /** Semver. */
  version: string
  /** ISO 8601, UTC. */
  date: string
  title: string | null
  /** Features, then improvements, then fixes. */
  entries: ChangelogEntry[]
}

/** The two changelogs, each with its own version and its own `localStorage` key. */
export type ChangelogApp = 'site' | 'desktop'
