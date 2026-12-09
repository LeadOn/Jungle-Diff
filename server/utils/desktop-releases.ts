/**
 * The desktop app's releases, read from the repository's GitHub releases. The repository also holds the
 * site's releases, so GitHub's "latest" cannot be trusted to be an app: only `desktop-vX.Y.Z` tags count,
 * and the highest version wins.
 */

const TAG = /^desktop-v(\d+)\.(\d+)\.(\d+)$/

/** The parts of a GitHub release this module reads. */
export interface GitHubRelease {
  tag_name: string
  draft: boolean
  prerelease: boolean
  assets: { name: string, browser_download_url: string }[]
}

/** The updater manifest (`latest.json`) Tauri's updater reads, as `desktop/scripts/manifest.mjs` writes it. */
export interface DesktopUpdateManifest {
  version: string
  notes?: string
  pub_date?: string
  platforms: Record<string, { signature: string, url: string }>
}

function tagVersion(tag: string): [number, number, number] | null {
  const match = TAG.exec(tag)
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null
}

function compareVersions(a: [number, number, number], b: [number, number, number]): number {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2]
}

/** The newest published app release that carries a manifest, or null. */
export function newestDesktopRelease(releases: GitHubRelease[]): GitHubRelease | null {
  let newest: { release: GitHubRelease, version: [number, number, number] } | null = null
  for (const release of releases) {
    const version = tagVersion(release.tag_name)
    if (!version || release.draft || release.prerelease) continue
    if (!release.assets.some(asset => asset.name === 'latest.json')) continue
    if (!newest || compareVersions(version, newest.version) > 0) newest = { release, version }
  }
  return newest?.release ?? null
}

/** Keeps a manifest only when it has the shape the updater needs: anything else would be an update error. */
export function isDesktopUpdateManifest(value: unknown): value is DesktopUpdateManifest {
  if (!value || typeof value !== 'object') return false
  const manifest = value as Record<string, unknown>
  if (typeof manifest.version !== 'string' || !manifest.platforms || typeof manifest.platforms !== 'object') return false
  const platforms = Object.values(manifest.platforms as Record<string, unknown>)
  return platforms.length > 0 && platforms.every((platform) => {
    const entry = platform as Record<string, unknown> | null
    return typeof entry?.signature === 'string'
      && typeof entry.url === 'string'
      && entry.url.startsWith('https://')
  })
}
