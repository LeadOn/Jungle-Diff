import { createError, defineEventHandler } from 'h3'
import { defineCachedFunction } from 'nitropack/runtime'
import { buildDdragonLoadout } from '../../utils/ddragon-loadout'
import type { DdragonRuneTree, DdragonSpellFile } from '../../utils/ddragon-catalog'
import type { DdragonLoadout } from '#shared/types/ddragon-loadout'

const CDN = 'https://ddragon.leagueoflegends.com/cdn'

/**
 * Names and icons of the runes and summoner spells, from the latest patch, for the game cards and the
 * match page. Rune and spell ids do not change between patches, so one table serves every game. Takes no
 * parameter: an anonymous caller can only ever make the server read the patch Riot lists first. Read once
 * a day, the last answer served while Riot's CDN fails.
 */
const loadoutOf = defineCachedFunction(
  async (version: string): Promise<DdragonLoadout> => {
    const read = <T>(file: string) => $fetch<T>(`${CDN}/${version}/data/fr_FR/${file}`, {
      timeout: 10_000,
      retry: 1,
      retryDelay: 300
    })
    const [runes, spells] = await Promise.all([
      read<DdragonRuneTree[]>('runesReforged.json'),
      read<DdragonSpellFile>('summoner.json')
    ])
    return buildDdragonLoadout(version, runes, spells)
  },
  {
    name: 'ddragon-loadout',
    getKey: (version: string) => version,
    maxAge: 24 * 60 * 60,
    staleMaxAge: 7 * 24 * 60 * 60,
    swr: true
  }
)

export default defineEventHandler(async () => {
  try {
    const versions = await $fetch<string[]>('/api/ddragon/versions')
    const latest = versions[0]
    if (!latest) throw new Error('empty version list')
    return await loadoutOf(latest)
  } catch (error) {
    console.error('[ddragon] loadout unavailable:', error)
    throw createError({ statusCode: 502, statusMessage: 'Data Dragon indisponible' })
  }
})
