import { computed, ref, shallowRef, watch } from 'vue'
import { useGameOnLol } from '~/composables/useGameOnLol'
import { DESKTOP_COMMANDS, DESKTOP_EVENTS, DESKTOP_PROTOCOL } from '~/lib/types/desktop'
import type { DesktopClientData, DesktopOutboxItem, DesktopRelayEntry, DesktopStatus, DesktopUpdate } from '~/lib/types/desktop'
import { AppError } from '~/lib/types/error'
import { useAuthStore } from '~/stores/auth'

/** The window the page runs in: the main one, or an in-game overlay (`overlay-build`…). */
interface TauriWindow {
  label: string
  startDragging: () => Promise<void>
  setSize: (size: unknown) => Promise<void>
}

/** The part of Tauri's global API (`app.withGlobalTauri`) the page uses. */
interface TauriGlobal {
  core: { invoke: <T>(command: string, args?: Record<string, unknown>) => Promise<T> }
  event: { listen: <T>(event: string, handler: (event: { payload: T }) => void) => Promise<() => void> }
  window?: { getCurrentWindow: () => TauriWindow }
  dpi?: { LogicalSize: new (width: number, height: number) => unknown }
}

declare global {
  interface Window {
    __TAURI__?: TauriGlobal
  }
}

/** How often the outbox is read even without an event: retries, and items whose `notBefore` passed. */
const DRAIN_INTERVAL_MS = 30_000

/** How many relay outcomes the status page keeps. */
const RELAY_LOG_SIZE = 20

/** Statuses that will not change on a retry: the item is dropped instead of blocking the outbox. */
const isFinalRefusal = (error: unknown): boolean =>
  error instanceof AppError && error.statusCode >= 400 && error.statusCode < 500
  && ![401, 408, 425, 429].includes(error.statusCode)

// Module-level on purpose: one desktop bridge per window. Only ever written in the browser (the plugin
// is `.client`), so the server never shares a value between requests.
const status = shallowRef<DesktopStatus | null>(null)
/** The outbox as last read: what waits to be relayed, including items whose `notBefore` is ahead. */
const pending = shallowRef<DesktopOutboxItem[]>([])
/** The latest relay outcomes, newest first, for `/desktop`. Lost on reload: the app keeps no history. */
const relayLog = shallowRef<DesktopRelayEntry[]>([])
const lastDrainAt = ref<number | null>(null)
let started = false
/** The pass in progress, if any: a drain asked for meanwhile waits for it and one more pass. */
let running: Promise<void> | null = null
let drainAgain = false

const tauri = (): TauriGlobal | null => (import.meta.client ? window.__TAURI__ ?? null : null)

/**
 * True in the app's main window, and in a plain browser. An in-game overlay loads the site too, in a window
 * of its own: it neither relays the outbox nor polls the game in progress (its capability would refuse the
 * outbox commands anyway). It still reads the session and the NuzLoL meta over HTTP, like any page.
 */
export const isDesktopMainWindow = (): boolean => {
  const label = tauri()?.window?.getCurrentWindow().label
  return !label || label === 'main'
}

/**
 * The JungleDiff desktop app, seen from the page: its League client status, and the relay that takes
 * what the native side read (skins, finished games, rank readings, custom games) to the API with the
 * page's own session. Inert in a plain browser.
 */
export const useDesktopClient = () => {
  const api = useGameOnLol()
  const authStore = useAuthStore()

  /**
   * True inside the desktop app's window, known synchronously (unlike `isDesktop`, which waits for
   * the first status): what hides the invitations to download it without a flash. False on the server,
   * so anything reading it belongs in `<ClientOnly>` or after mount.
   */
  const inApp = tauri() !== null

  /** True inside the desktop app, at a contract version this page understands. */
  const isDesktop = computed(() => status.value?.protocol === DESKTOP_PROTOCOL)
  const clientConnected = computed(() => isDesktop.value && status.value?.client === 'connected')
  const live = computed(() => (isDesktop.value ? status.value?.live ?? null : null))
  /** A release of the app downloaded and ready to install, if any. */
  const update = computed<DesktopUpdate | null>(() => (isDesktop.value ? status.value?.update ?? null : null))

  /** Relays one item and words what the API did with it, for the log. */
  const relay = async (item: DesktopOutboxItem): Promise<string> => {
    switch (item.kind) {
      case 'skins': {
        await api.setNuzlolOwnedSkins({ puuid: item.puuid, riotId: item.riotId, skins: item.skins, champions: item.champions ?? null })
        const count = Object.values(item.skins).reduce((sum, skins) => sum + skins.length, 0)
        return item.champions ? `${count} skins et ${item.champions.length} champions enregistrés` : `${count} skins enregistrés`
      }
      case 'rank-report': {
        const result = await api.reportClientRank(item.matchId, item.report)
        if (result.status === 'applied') {
          const change = result.leaguePointsChange
          return change == null ? 'LP exacts appliqués' : `LP exacts appliqués : ${change > 0 ? '+' : ''}${change} LP`
        }
        return result.status === 'pending'
          ? 'Lecture gardée, la partie n\'est pas encore importée'
          : 'Lecture ignorée : elle ne correspond pas au résultat de la partie'
      }
      case 'custom-game': {
        const result = await api.importCustomGameFromClient(item.payload)
        return result.skipped ? 'Déjà enregistrée, rien de neuf à ajouter' : 'Partie personnalisée importée'
      }
      case 'game-ended':
        await api.importMatch(item.matchId)
        return 'Partie importée'
      case 'client-profile': {
        const { profile } = item
        const season = profile.season
        const result = await api.reportClientProfile({
          puuid: item.puuid,
          riotId: item.riotId,
          honor: profile.honor,
          season: season
            ? {
                id: season.id,
                split: season.split,
                totalSplits: season.totalSplits,
                startsOn: new Date(season.start).toISOString(),
                endsOn: new Date(season.end).toISOString(),
              }
            : null,
          previousSeasonId: profile.previousSeasonId,
          queues: profile.queues,
        })
        const written = result.seasonsWritten
        return written > 0 ? `Honneur et saisons enregistrés (${written} saison${written > 1 ? 's' : ''} écrite${written > 1 ? 's' : ''})` : 'Honneur et saisons enregistrés'
      }
      default: {
        // A kind from an app newer than this page (the protocol was not bumped): kept for a page that
        // knows it, never acknowledged as done.
        const unknown: { kind?: string } = item
        throw new Error(`Unknown outbox item kind: ${unknown.kind ?? '?'}`)
      }
    }
  }

  const log = (item: DesktopOutboxItem, outcome: DesktopRelayEntry['outcome'], detail: string) => {
    // An item retried every pass keeps one line, the latest, rather than filling the log.
    const kept = relayLog.value.filter((entry) => entry.item.id !== item.id || entry.outcome !== 'retry')
    relayLog.value = [{ at: Date.now(), item, outcome, detail }, ...kept].slice(0, RELAY_LOG_SIZE)
  }

  const drainOnce = async (): Promise<void> => {
    const bridge = tauri()
    if (!bridge || !isDesktop.value || !authStore.isAuthenticated) return
    try {
      const items = await bridge.core.invoke<DesktopOutboxItem[]>(DESKTOP_COMMANDS.outbox)
      pending.value = items
      const done: number[] = []
      let gamesImported = false
      for (const item of items) {
        if (item.notBefore > Date.now()) continue
        try {
          log(item, 'done', await relay(item))
          done.push(item.id)
          if (item.kind === 'game-ended') gamesImported = true
        } catch (error) {
          const message = error instanceof AppError ? error.message : 'Erreur inconnue'
          if (isFinalRefusal(error)) {
            console.warn(`[desktop] ${item.kind} refused by the API`, error)
            log(item, 'refused', message)
            done.push(item.id)
          } else {
            // API down, match-v5 not serving the game yet: the item stays for the next pass.
            log(item, 'retry', message)
          }
        }
      }
      if (done.length) {
        await bridge.core.invoke(DESKTOP_COMMANDS.ack, { ids: done })
        pending.value = pending.value.filter((item) => !done.includes(item.id))
      }
      // The NuzLoL runs take the new games now instead of at the API's next pass (every 3 min): once
      // per pass, however many games the history catch-up handed over. One run is played per queue,
      // and each keeps only the games of its own.
      if (gamesImported) {
        const me = await api.getNuzlolMe().catch(() => null)
        const runIds = me?.activeRunIds ?? (me?.activeRunId != null ? [me.activeRunId] : [])
        for (const runId of runIds) await api.syncNuzlolRun(runId).catch(() => null)
      }
      lastDrainAt.value = Date.now()
    } catch (error) {
      console.error('[desktop] outbox relay failed', error)
    }
  }

  /**
   * Reads the outbox and relays what is due. A drain asked for while one runs (an event, "Envoyer
   * maintenant", an import) is not dropped: the running pass is followed by one more, and every caller
   * resolves once both are done.
   */
  const drain = (): Promise<void> => {
    if (running) {
      drainAgain = true
      return running
    }
    running = (async () => {
      do {
        drainAgain = false
        await drainOnce()
      } while (drainAgain)
    })().finally(() => { running = null })
    return running
  }

  /** What the client knows now (account, ranks, skins, custom games). Throws a French sentence. */
  const readClientData = async (): Promise<DesktopClientData> => {
    const bridge = tauri()
    if (!bridge) throw new Error('L\'application de bureau n\'est pas là.')
    return bridge.core.invoke<DesktopClientData>(DESKTOP_COMMANDS.clientData)
  }

  /** Queues a custom game of the client's history; the next drain relays it. Throws a French sentence. */
  const importCustomGame = async (gameId: number): Promise<void> => {
    const bridge = tauri()
    if (!bridge) throw new Error('L\'application de bureau n\'est pas là.')
    await bridge.core.invoke(DESKTOP_COMMANDS.importCustom, { gameId })
  }

  /** Reads the client's latest games now and queues the missed ones; returns how many were queued. */
  const syncHistory = async (): Promise<number> => {
    const bridge = tauri()
    if (!bridge) throw new Error('L\'application de bureau n\'est pas là.')
    const queued = await bridge.core.invoke<number>(DESKTOP_COMMANDS.syncHistory)
    await drain()
    return queued
  }

  /**
   * Installs the downloaded release; the app restarts on it. The outbox is relayed first, since it lives
   * in the app's memory. Throws the app's French sentence when it refuses (a game in progress, a game's exact
   * LP still waiting to be sent).
   */
  const installUpdate = async (): Promise<void> => {
    const bridge = tauri()
    if (!bridge) throw new Error('L\'application de bureau n\'est pas là.')
    await drain()
    await bridge.core.invoke(DESKTOP_COMMANDS.installUpdate)
  }

  /** Wires the bridge once, in the main window. Called by `plugins/desktop.client.ts`. */
  const start = async (): Promise<void> => {
    const bridge = tauri()
    if (!bridge || started || !isDesktopMainWindow()) return
    started = true
    // Listening first, so that a status emitted while the first one is read is not missed; the read
    // then only fills in when no event came before it.
    const unlisten = await bridge.event.listen<DesktopStatus>(DESKTOP_EVENTS.status, (event) => { status.value = event.payload })
    try {
      const first = await bridge.core.invoke<DesktopStatus>(DESKTOP_COMMANDS.status)
      status.value ??= first
    } catch (error) {
      console.error('[desktop] status unavailable', error)
      unlisten()
      started = false
      return
    }
    if (!isDesktop.value) {
      console.warn(`[desktop] contract ${status.value?.protocol} not supported (page speaks ${DESKTOP_PROTOCOL})`)
      return
    }
    await bridge.event.listen(DESKTOP_EVENTS.outbox, () => { void drain() })
    watch(() => authStore.isAuthenticated, (signedIn) => { if (signedIn) void drain() })
    setInterval(() => { void drain() }, DRAIN_INTERVAL_MS)
    void drain()
  }

  return { status, pending, relayLog, lastDrainAt, inApp, isDesktop, clientConnected, live, update, start, drain, readClientData, importCustomGame, syncHistory, installUpdate }
}
