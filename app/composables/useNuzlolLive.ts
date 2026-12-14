import { shallowRef, watch } from 'vue'
import { isDesktopMainWindow, useDesktopClient } from '~/composables/useDesktopClient'
import { useDesktopOverlay } from '~/composables/useDesktopOverlay'
import { useGameOnLol } from '~/composables/useGameOnLol'
import { isAbortError } from '~/lib/types/error'
import type { LoLNuzlolLiveStatusDto } from '~/lib/types'
import type { DesktopOverlayPayload } from '~/lib/types/desktop'
import { useAuthStore } from '~/stores/auth'

/** The API's answer moves with kills and items: asked again as soon as one changes, at most this often. */
const MIN_GAP_MS = 4_000
/** And every 15 s anyway, while the game counts. */
const POLL_MS = 15_000
/** A game that does not count (no run, another queue, a resting champion) only needs a look now and then. */
const IDLE_POLL_MS = 60_000
/** How often the two above are checked. */
const TICK_MS = 5_000

// Module-level on purpose: one poll per window, whatever shows it. Only ever written in the browser.
const status = shallowRef<LoLNuzlolLiveStatusDto | null>(null)
let started = false

/**
 * The game in progress, as the viewer's NuzLoL run sees it (`POST lol/nuzlol/me/live`): whether it counts, its
 * event, the drops so far, an item outside the build, the build to follow. Asked by the desktop app's main
 * window while the League client plays a game, read by `NuzlolLiveBand`, and handed to the in-game overlays
 * (app 1.2.0 and up) whenever the game counts. The API decides everything; nothing here is stored.
 */
export const useNuzlolLive = () => {
  const api = useGameOnLol()
  const authStore = useAuthStore()
  const desktop = useDesktopClient()
  const overlay = useDesktopOverlay()

  /** Wires the poll once, in the app's main window. Called by `plugins/desktop.client.ts` once the bridge runs. */
  const start = () => {
    if (!import.meta.client || started || !desktop.isDesktop.value || !isDesktopMainWindow()) return
    started = true

    let controller: AbortController | null = null
    let timer: ReturnType<typeof setTimeout> | null = null
    let lastAsk = 0
    let pushed = false
    // The position the queue gave in the last champion select (app 1.5.0), kept for the game that follows: the live
    // client does not always tell it, and a game played support rolls its assists for drops. It belongs to that one
    // game (`assignedTo`, set when it starts): a later game without a champion select (practice tool) never takes it.
    let assigned: string | null = null
    let assignedTo: string | null = null
    watch(() => {
      const select = desktop.status.value?.champSelect
      return select ? select.myTeam.find(cell => cell.me)?.position ?? null : undefined
    }, (position) => {
      if (position === undefined) return
      assigned = position
      assignedTo = null
    })

    const push = (payload: DesktopOverlayPayload | null) => {
      if (desktop.status.value?.overlays !== true || (!payload && !pushed)) return
      pushed = payload !== null
      overlay.push(payload).catch((error: unknown) => console.error('[desktop] overlay push failed', error))
    }

    const ask = async () => {
      const live = desktop.live.value
      if (!live || !authStore.isAuthenticated) return
      lastAsk = Date.now()
      controller?.abort()
      controller = new AbortController()
      try {
        const answer = await api.getNuzlolLiveStatus({ ...live, position: live.position ?? assigned }, controller.signal)
        if (desktop.live.value?.gameId !== live.gameId) return
        status.value = answer
        push(answer.counts ? { gameId: live.gameId, at: Date.now(), live: answer } : null)
      } catch (error) {
        if (!isAbortError(error)) console.error('[nuzlol] Statut de la game en cours indisponible:', error)
      }
    }

    const schedule = (gap: number) => {
      if (timer) return
      timer = setTimeout(() => {
        timer = null
        void ask()
      }, Math.max(0, lastAsk + gap - Date.now()))
    }

    // One game at a time: a new game resets, the end of the game clears (the overlays empty themselves).
    watch(() => desktop.live.value?.gameId ?? null, (gameId) => {
      controller?.abort()
      if (timer) clearTimeout(timer)
      timer = null
      lastAsk = 0
      status.value = null
      push(null)
      if (gameId && assigned !== null) {
        if (assignedTo === null) assignedTo = gameId
        else if (assignedTo !== gameId) assigned = null
      }
      if (gameId) schedule(0)
    }, { immediate: true })

    // A kill or an assist (a drop) or an item bought (outside the build?) is worth asking again at once.
    watch(() => {
      const live = desktop.live.value
      if (!live) return ''
      return `${live.enemies.map(e => `${e.championId}:${e.killsByMe}:${e.assistsByMe ?? 0}`).join(',')}|${(live.items ?? []).join(',')}`
    }, () => {
      if (desktop.live.value && status.value?.counts !== false) schedule(MIN_GAP_MS)
    })

    setInterval(() => {
      if (desktop.live.value && Date.now() - lastAsk >= (status.value?.counts === false ? IDLE_POLL_MS : POLL_MS)) schedule(0)
    }, TICK_MS)

    // Signing in during a game: no need to wait for the next look.
    watch(() => authStore.isAuthenticated, (signedIn) => {
      if (signedIn && desktop.live.value) schedule(0)
    })
  }

  return { status, start }
}
