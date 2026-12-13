import { onMounted, ref } from 'vue'
import { useNow } from '~/composables/useNow'
import { parseRefreshLog, refreshCooldownLeft, withRefresh } from '~/utils/refresh-cooldown'
import type { RefreshLog } from '~/utils/refresh-cooldown'

/**
 * Holds a refresh button back for `cooldownMs` after a refresh, per resource, the way the API's own
 * throttle does (`app/utils/refresh-cooldown.ts`). The log lives in `localStorage`, read after mount:
 * leaving the page or reloading it does not free the button early. Nothing is held during SSR and
 * the first client render (the clock starts at 0), so hydration always matches.
 *
 * Call it before the page's top-level `await`: it registers lifecycle hooks.
 */
export function useRefreshCooldown(storageKey: string, cooldownMs: number) {
  const now = useNow(1000)
  const log = ref<RefreshLog>({})

  onMounted(() => {
    try {
      log.value = parseRefreshLog(localStorage.getItem(storageKey), Date.now(), cooldownMs)
    } catch {
      // Storage unavailable (private mode): only this visit's refreshes are held.
    }
  })

  /** Milliseconds before `id` may be refreshed again; 0 before mount. */
  const remainingMs = (id: string | number): number =>
    (now.value ? refreshCooldownLeft(log.value[String(id)], now.value, cooldownMs) : 0)

  /** Starts the delay for `id`, at once. */
  const record = (id: string | number) => {
    const at = Date.now()
    now.value = at
    log.value = withRefresh(log.value, String(id), at, cooldownMs)
    try {
      localStorage.setItem(storageKey, JSON.stringify(log.value))
    } catch {
      // Not persisted, still held for this visit.
    }
  }

  return { remainingMs, record }
}
