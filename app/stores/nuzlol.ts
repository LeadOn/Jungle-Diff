import { defineStore } from 'pinia'
import { ref } from 'vue'
import { useGameOnLol } from '~/composables/useGameOnLol'
import { nuzlolPlainText } from '~/utils/lol-nuzlol'
import type { LoLNuzlolMetaDto, LoLNuzlolToast } from '~/lib/types'
import type { DdragonCatalog } from '#shared/types/ddragon-catalog'

export interface NuzlolToastEntry extends LoLNuzlolToast {
  id: number
}

/** Settles like `promise`, or rejects with an `AbortError` as soon as `signal` aborts, leaving `promise` running. */
const untilAborted = <T>(promise: Promise<T>, signal: AbortSignal): Promise<T> => {
  const aborted = () => new DOMException('The caller stopped waiting.', 'AbortError')
  if (signal.aborted) return Promise.reject(aborted())
  return new Promise<T>((resolve, reject) => {
    const stop = () => reject(aborted())
    signal.addEventListener('abort', stop, { once: true })
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', stop))
  })
}

/**
 * NuzLoL state shared across its pages: the patch data (champions, items, keystones — read once per
 * session, it only moves with the patch), the pickers' Data Dragon catalog (English names, stats,
 * descriptions — read the first time a picker opens) and the notifications on screen. Runs themselves are page
 * state: each page reads the one it shows. A champion that joins the run (a kill drop, a hatched egg)
 * is not a toast: it queues for the unlock popup, shown one at a time.
 */
export const useNuzlolStore = defineStore('nuzlol', () => {
  const meta = ref<LoLNuzlolMetaDto | null>(null)
  const toasts = ref<NuzlolToastEntry[]>([])
  const unlocks = ref<NuzlolToastEntry[]>([])
  const catalog = ref<DdragonCatalog | null>(null)
  let inflight: Promise<LoLNuzlolMetaDto> | null = null
  let catalogInflight: Promise<DdragonCatalog | null> | null = null
  let seq = 0

  /**
   * The patch data, read once. The request is shared by every caller, so it never carries one caller's signal: a
   * page leaving would cancel it for the page arriving, which would then go without names for its whole life. A
   * caller's signal only stops that caller's wait.
   */
  const fetchMeta = async (signal?: AbortSignal): Promise<LoLNuzlolMetaDto> => {
    if (meta.value) return meta.value
    if (!inflight) {
      inflight = useGameOnLol().getNuzlolMeta()
        .then((value) => {
          meta.value = value
          return value
        })
        .finally(() => { inflight = null })
    }
    return signal ? untilAborted(inflight, signal) : inflight
  }

  /**
   * The pickers' catalog for the meta's patch. Optional by nature: a picker works on the meta's French
   * names alone, so a failure leaves it `null` and is retried at the next opening.
   */
  const fetchCatalog = async (): Promise<DdragonCatalog | null> => {
    const version = meta.value?.version
    if (!version) return null
    if (catalog.value?.version === version) return catalog.value
    if (!catalogInflight) {
      catalogInflight = $fetch<DdragonCatalog>('/api/ddragon/catalog', { query: { version } })
        .then((value) => {
          catalog.value = value
          return value
        })
        .catch((error: unknown) => {
          console.error('[nuzlol] Catalogue Data Dragon indisponible:', error)
          return null
        })
        .finally(() => { catalogInflight = null })
    }
    return catalogInflight
  }

  const dismiss = (id: number) => {
    toasts.value = toasts.value.filter(t => t.id !== id)
  }

  const dismissUnlock = (id: number) => {
    unlocks.value = unlocks.value.filter(t => t.id !== id)
  }

  /** Queues notifications; each leaves on its own after a while, the newest on top. Drops go to the unlock popup. */
  const push = (items: readonly LoLNuzlolToast[]) => {
    for (const item of items) {
      const entry = { ...item, title: nuzlolPlainText(item.title), text: nuzlolPlainText(item.text), id: ++seq }
      if (item.kind === 'drop') {
        unlocks.value = [...unlocks.value, entry].slice(-6)
        continue
      }
      toasts.value = [entry, ...toasts.value].slice(0, 5)
      if (import.meta.client) setTimeout(() => dismiss(entry.id), item.kind === 'capture' ? 9000 : 6000)
    }
  }

  return { meta, catalog, toasts, unlocks, fetchMeta, fetchCatalog, push, dismiss, dismissUnlock }
})
