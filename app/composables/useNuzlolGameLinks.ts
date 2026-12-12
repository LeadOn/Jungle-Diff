import { shallowRef } from 'vue'
import type { ShallowRef } from 'vue'
import { errorStatusCode, isAbortError } from '~/lib/types/error'
import { useGameOnLol } from '~/composables/useGameOnLol'
import { nuzlolGameLink } from '~/utils/lol-nuzlol-games'
import type { NuzlolGameLink } from '~/utils/lol-nuzlol-games'

/** The API reads this many match ids per call at most. */
const CHUNK = 50

/**
 * Which games of one LoL account's history a NuzLoL run recorded, by match id: the API links them
 * (`GET /lol/nuzlol/games`), the front only shows the badge. `load` asks only for the games not asked yet,
 * so the history's « load more » and filters cost one small call each; a new account starts over. A failed
 * call leaves its games, and those after it, to the next one; the badges are an extra, never an error on the
 * page. An older API answers `404`: it has no links to give, so nothing is asked again.
 */
export function useNuzlolGameLinks(): {
  links: ShallowRef<Map<string, NuzlolGameLink>>
  load: (matchIds: string[], playerId: number, signal?: AbortSignal) => Promise<void>
} {
  const gameOnApi = useGameOnLol()
  const links = shallowRef(new Map<string, NuzlolGameLink>())
  const asked = new Set<string>()
  let owner: number | null = null
  let unsupported = false

  async function load(matchIds: string[], playerId: number, signal?: AbortSignal) {
    if (owner !== playerId) {
      owner = playerId
      asked.clear()
      links.value = new Map()
    }

    if (unsupported) return
    const fresh = [...new Set(matchIds)].filter(id => id && !asked.has(id))
    if (!fresh.length) return
    for (const id of fresh) asked.add(id)

    // The games not read yet go back to the next call, whatever stopped this one.
    const release = (from: number) => {
      if (owner === playerId) for (const id of fresh.slice(from)) asked.delete(id)
    }
    for (let start = 0; start < fresh.length; start += CHUNK) {
      const chunk = fresh.slice(start, start + CHUNK)
      try {
        const answer = (await gameOnApi.getNuzlolGameLinks(chunk, playerId, signal)) ?? []
        if (owner !== playerId) return
        if (signal?.aborted) {
          release(start + CHUNK)
          return
        }
        if (!answer.length) continue
        const next = new Map(links.value)
        for (const dto of answer) if (!next.has(dto.matchId)) next.set(dto.matchId, nuzlolGameLink(dto))
        links.value = next
      } catch (error) {
        if (errorStatusCode(error) === 404) {
          unsupported = true
          return
        }
        release(start)
        if (!isAbortError(error)) console.error('[nuzlol] Games des runs indisponibles:', error)
        return
      }
    }
  }

  return { links, load }
}
