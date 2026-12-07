import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Ref } from 'vue'
import { NUZLOL_BRIDGE_ORIGIN } from '#shared/utils/nuzlol-bridge'
import { useGameOnLol } from '~/composables/useGameOnLol'
import { useNuzlolStore } from '~/stores/nuzlol'
import { isAbortError } from '~/lib/types/error'
import type { LoLNuzlolLiveRequestDto, LoLNuzlolLiveStatusDto } from '~/lib/types'

/** What `GET /status` of the local bridge answers (see `tools/nuzlol-bridge/bridge.mjs`). */
export interface NuzlolBridgeStatus {
  version: number
  /** `closed` when the League client is not running or not answering yet. */
  client: 'closed' | 'connected'
  summoner: { puuid: string, riotId: string | null } | null
  phase: string | null
  live: LoLNuzlolLiveRequestDto | null
  /** The last game the bridge saw end, so the page can ask the API for it at once. */
  lastEnded: { gameId: string, at: number } | null
  /** When the owned skins were last read from the client. */
  skins: { puuid: string | null, count: number, readAt: number } | null
}

interface NuzlolBridgeSkins {
  puuid: string | null
  skins: Record<string, number[]>
}

const FAST_MS = 4000
const SLOW_MS = 20000
const LIVE_EVERY_MS = 15000
const SKINS_KEY = 'jd-nuzlol-skins-sent'

/**
 * Talks to the NuzLoL local bridge, the only way to read the League client from a web page (its API
 * sits behind a random port, a password in a lockfile and a self-signed certificate). The bridge
 * only reads; this relays what matters to the API through the usual proxy:
 * - a game that just ended → `onGameEnded`, which asks the run to sync with a Riot refresh;
 * - the skins the player owns → `POST lol/nuzlol/me/skins`, once per new reading;
 * - a game in progress → `POST lol/nuzlol/me/live`, whose drops are announced as they fall.
 *
 * Client-only: it starts on mount and dies with the component. A missing bridge is a normal state
 * (most visitors do not run it): it is polled slowly and reported as `available: false`.
 */
export function useNuzlolBridge(enabled: Ref<boolean>, onGameEnded: (gameId: string) => void) {
  const api = useGameOnLol()
  const store = useNuzlolStore()

  const available = ref(false)
  const status = ref<NuzlolBridgeStatus | null>(null)
  const live = ref<LoLNuzlolLiveStatusDto | null>(null)

  let timer: ReturnType<typeof setTimeout> | null = null
  let controller: AbortController | null = null
  let lastEndedId: string | null | undefined
  let lastLiveAt = 0
  const announced = new Set<string>()

  const readJson = async <T>(path: string, signal: AbortSignal): Promise<T> => {
    const response = await fetch(`${NUZLOL_BRIDGE_ORIGIN}${path}`, { signal, cache: 'no-store' })
    if (!response.ok) throw new Error(`bridge ${response.status}`)
    return await response.json() as T
  }

  const sendSkins = async (current: NuzlolBridgeStatus, signal: AbortSignal) => {
    const readAt = current.skins?.readAt
    if (!readAt) return
    let sent = 0
    try {
      sent = Number(sessionStorage.getItem(SKINS_KEY) || 0)
    } catch {
      // No storage: the skins are sent once per page visit instead.
    }
    if (sent >= readAt) return
    const skins = await readJson<NuzlolBridgeSkins>('/skins', signal)
    await api.setNuzlolOwnedSkins({ puuid: skins.puuid, skins: skins.skins }, signal)
    try {
      sessionStorage.setItem(SKINS_KEY, String(readAt))
    } catch {
      // See above.
    }
  }

  const sendLive = async (current: NuzlolBridgeStatus, signal: AbortSignal) => {
    if (!current.live) {
      live.value = null
      return
    }
    if (Date.now() - lastLiveAt < LIVE_EVERY_MS) return
    lastLiveAt = Date.now()
    const answer = await api.getNuzlolLiveStatus(current.live, signal)
    live.value = answer
    const gameId = current.live.gameId
    const fresh = answer.drops.filter(d => !announced.has(`${gameId}:${d.key}`))
    for (const drop of fresh) announced.add(`${gameId}:${drop.key}`)
    if (fresh.length) {
      store.push(fresh.map(d => ({
        kind: 'drop',
        title: `Drop ! ${d.name}`,
        text: answer.dropOnDefeat ? 'Il rejoint ta run à la fin de la game' : 'Gagne la game et il rejoint ta run',
        icon: d.id,
      })))
    }
  }

  const tick = async () => {
    timer = null
    if (!enabled.value) return
    controller?.abort()
    controller = new AbortController()
    const signal = controller.signal
    let next = SLOW_MS
    try {
      const current = await readJson<NuzlolBridgeStatus>('/status', AbortSignal.any([signal, AbortSignal.timeout(3000)]))
      available.value = true
      status.value = current
      next = FAST_MS

      const endedId = current.lastEnded?.gameId ?? null
      // The first reading only sets the baseline: a game that ended before the page opened is the
      // background job's, not a fresh end to react to.
      if (lastEndedId !== undefined && endedId && endedId !== lastEndedId) onGameEnded(endedId)
      lastEndedId = endedId

      if (current.client === 'connected') {
        await sendLive(current, signal)
        if (!current.live) await sendSkins(current, signal)
      }
    } catch (error) {
      if (signal.aborted && !enabled.value) return
      if (!isAbortError(error) && !(error instanceof TypeError) && !(error instanceof Error && error.message.startsWith('bridge'))) {
        console.error('[nuzlol] Bridge relay failed:', error)
      }
      if (error instanceof TypeError || (error instanceof DOMException && error.name === 'TimeoutError')) {
        available.value = false
        status.value = null
        live.value = null
      }
    }
    if (enabled.value) timer = setTimeout(tick, document.hidden ? SLOW_MS : next)
  }

  const stop = () => {
    if (timer) clearTimeout(timer)
    timer = null
    controller?.abort()
  }

  watch(enabled, (on) => {
    stop()
    if (on) void tick()
  })

  onMounted(() => {
    if (enabled.value) void tick()
  })

  onBeforeUnmount(stop)

  return { available, status, live }
}
