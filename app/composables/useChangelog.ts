import { computed, reactive, ref } from 'vue'
import { useRuntimeConfig } from '#app'
import siteData from '~~/changelog.json'
import desktopData from '~~/desktop/changelog.json'
import type { ChangelogApp, ChangelogRelease } from '~/lib/types/changelog'
import { useDesktopClient } from '~/composables/useDesktopClient'
import { changelogStorageKey, readChangelog, releasesToAnnounce } from '~/utils/changelog'

/**
 * Both changelogs are imported, not fetched: they ship with the bundle, so the site never announces a version that
 * is not the one running. Written by `scripts/changelog.mjs release`.
 */
const CHANGELOGS: Record<ChangelogApp, ChangelogRelease[]> = {
  site: readChangelog(siteData),
  desktop: readChangelog(desktopData),
}

export const CHANGELOG_APP_LABELS: Record<ChangelogApp, string> = {
  site: 'JungleDiff',
  desktop: 'Application de bureau',
}

// Module-level on purpose: the footer's dot and the « Quoi de neuf » dialog read the same values. Only written in
// the browser (`load`, after mount), so the server never shares one between requests and renders nothing unseen.
const lastSeen = reactive<Record<ChangelogApp, string | null>>({ site: null, desktop: null })
const loaded = ref(false)

const readStorage = (app: ChangelogApp): string | null => {
  try {
    return localStorage.getItem(changelogStorageKey(app))
  } catch {
    return null
  }
}

/**
 * The players' changelogs: the site's (its version is `package.json`'s) and the desktop app's (the version the app
 * reports, known only inside it). What each has to announce is decided by `releasesToAnnounce`.
 */
export const useChangelog = () => {
  const config = useRuntimeConfig()
  const desktop = useDesktopClient()

  const currentVersion = (app: ChangelogApp): string | null =>
    app === 'site' ? config.public.appVersion : desktop.status.value?.appVersion ?? null

  /** Reads what was seen; call it after mount. */
  const load = () => {
    if (loaded.value) return
    lastSeen.site = readStorage('site')
    lastSeen.desktop = readStorage('desktop')
    loaded.value = true
  }

  /** The releases « Quoi de neuf » shows for an app, newest first; none before `load`. */
  const toAnnounce = (app: ChangelogApp): ChangelogRelease[] =>
    loaded.value ? releasesToAnnounce(CHANGELOGS[app], currentVersion(app), lastSeen[app]) : []

  /** Records the version running as seen: the dialog will not show it again. */
  const markSeen = (app: ChangelogApp) => {
    const version = currentVersion(app)
    if (!version) return
    lastSeen[app] = version
    try {
      localStorage.setItem(changelogStorageKey(app), version)
    } catch {
      // Storage refused (private mode): the dialog may show again next time, nothing worse.
    }
  }

  /** Something the reader has not seen yet: the footer link's dot. */
  const hasUnseen = computed(() => toAnnounce('site').length > 0 || toAnnounce('desktop').length > 0)

  return { releases: CHANGELOGS, currentVersion, load, toAnnounce, markSeen, hasUnseen, inApp: desktop.inApp }
}
