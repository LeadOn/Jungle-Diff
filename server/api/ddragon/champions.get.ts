import { createError, defineEventHandler, setResponseHeader } from 'h3'
import { defineCachedFunction } from 'nitropack/runtime'
import { buildDdragonChampions } from '../../utils/ddragon-champions'
import type { DdragonChampionFullFile } from '../../utils/ddragon-champions'
import type { DdragonChampions } from '#shared/types/ddragon-champions'

const CDN = 'https://ddragon.leagueoflegends.com/cdn'

/**
 * Every champion's id, French name and skin names by numeric key, from the latest patch, for the profile's
 * mastery and collection (the API sends ids only). Takes no parameter, like the loadout: an anonymous
 * caller can only make the server read the patch Riot lists first. Read once a day; the last answer is
 * served while Riot's CDN fails.
 */
const championsOf = defineCachedFunction(
  async (version: string): Promise<DdragonChampions> => {
    const file = await $fetch<DdragonChampionFullFile>(`${CDN}/${version}/data/fr_FR/championFull.json`, {
      timeout: 20_000,
      retry: 1,
      retryDelay: 300
    })
    return buildDdragonChampions(version, file)
  },
  {
    name: 'ddragon-champions',
    getKey: (version: string) => version,
    maxAge: 24 * 60 * 60,
    staleMaxAge: 7 * 24 * 60 * 60,
    swr: true
  }
)

export default defineEventHandler(async (event) => {
  try {
    const versions = await $fetch<string[]>('/api/ddragon/versions')
    const latest = versions[0]
    if (!latest) throw new Error('empty version list')
    const champions = await championsOf(latest)
    setResponseHeader(event, 'cache-control', 'public, max-age=86400')
    return champions
  } catch (error) {
    console.error('[ddragon] champions unavailable:', error)
    throw createError({ statusCode: 502, statusMessage: 'Data Dragon indisponible' })
  }
})
