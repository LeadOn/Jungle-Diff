import { defineStore } from 'pinia'
import { ref } from 'vue'
import { useGameOnLol } from '~/composables/useGameOnLol'
import { nuzlolPlainText } from '~/utils/lol-nuzlol'
import type { LoLNuzlolMetaDto, LoLNuzlolToast } from '~/lib/types'

export interface NuzlolToastEntry extends LoLNuzlolToast {
  id: number
}

/**
 * NuzLoL state shared across its pages: the patch data (champions, items, keystones — read once per
 * session, it only moves with the patch) and the notifications on screen. Runs themselves are page
 * state: each page reads the one it shows. A champion that joins the run (a kill drop, a hatched egg)
 * is not a toast: it queues for the unlock popup, shown one at a time.
 */
export const useNuzlolStore = defineStore('nuzlol', () => {
  const meta = ref<LoLNuzlolMetaDto | null>(null)
  const toasts = ref<NuzlolToastEntry[]>([])
  const unlocks = ref<NuzlolToastEntry[]>([])
  let inflight: Promise<LoLNuzlolMetaDto> | null = null
  let seq = 0

  const fetchMeta = async (signal?: AbortSignal): Promise<LoLNuzlolMetaDto> => {
    if (meta.value) return meta.value
    if (!inflight) {
      inflight = useGameOnLol().getNuzlolMeta(signal)
        .then((value) => {
          meta.value = value
          return value
        })
        .finally(() => { inflight = null })
    }
    return inflight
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

  return { meta, toasts, unlocks, fetchMeta, push, dismiss, dismissUnlock }
})
