import { defineEventHandler, setResponseStatus } from 'h3'
import { defineCachedFunction } from 'nitropack/runtime'
import { isDesktopUpdateManifest, newestDesktopRelease } from '../../utils/desktop-releases'
import type { DesktopUpdateManifest, GitHubRelease } from '../../utils/desktop-releases'

/**
 * Where the desktop app looks for its updates (`desktop/src-tauri/src/updater.rs`): the manifest of the
 * newest `desktop-v*` GitHub release, or `204` when there is none, which the updater reads as "up to date".
 *
 * The manifest is not trusted for what it is: the app checks each package's signature against the key it
 * was built with. GitHub is read once per ten minutes at most (its anonymous quota is 60 calls an hour),
 * and the last answer keeps being served while GitHub fails.
 */
const latestManifest = defineCachedFunction(
  async (): Promise<DesktopUpdateManifest | null> => {
    const repository = useRuntimeConfig().desktopReleasesRepo
    const releases = await $fetch<GitHubRelease[]>(`https://api.github.com/repos/${repository}/releases`, {
      query: { per_page: 30 },
      headers: { 'Accept': 'application/vnd.github+json', 'User-Agent': 'JungleDiff' },
      timeout: 10_000
    })
    const release = newestDesktopRelease(releases)
    const asset = release?.assets.find(item => item.name === 'latest.json')
    if (!asset) return null

    const manifest = await $fetch<unknown>(asset.browser_download_url, { responseType: 'json', timeout: 10_000 })
    if (!isDesktopUpdateManifest(manifest)) {
      throw new Error(`${release?.tag_name}: latest.json is not an updater manifest`)
    }
    return manifest
  },
  {
    name: 'desktop-update-manifest',
    maxAge: 10 * 60,
    staleMaxAge: 24 * 60 * 60,
    swr: true
  }
)

export default defineEventHandler(async (event) => {
  const manifest = await latestManifest()
  if (!manifest) {
    setResponseStatus(event, 204)
    return null
  }
  return manifest
})
