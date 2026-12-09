import { createError, defineEventHandler, getQuery } from 'h3'
import { defineCachedFunction } from 'nitropack/runtime'
import { DDRAGON_VERSION, buildDdragonCatalog } from '../../utils/ddragon-catalog'
import type { DdragonItemFile, DdragonRuneTree, DdragonSpellFile } from '../../utils/ddragon-catalog'
import type { DdragonCatalog } from '#shared/types/ddragon-catalog'

const CDN = 'https://ddragon.leagueoflegends.com/cdn'

/**
 * The NuzLoL pickers' catalog for one patch: items, runes and summoner spells named in French and English,
 * with an item's stats and a rune's or a spell's description. Six Data Dragon files (two locales of three)
 * that only change with the patch: read once a day per version, the last answer served while Riot's CDN
 * fails. Only a well-formed version ever reaches the CDN.
 */
const catalogOf = defineCachedFunction(
  async (version: string): Promise<DdragonCatalog> => {
    const read = <T>(locale: string, file: string) => $fetch<T>(`${CDN}/${version}/data/${locale}/${file}`, {
      timeout: 10_000,
      retry: 1,
      retryDelay: 300
    })
    const [itemsFr, itemsEn, runesFr, runesEn, spellsFr, spellsEn] = await Promise.all([
      read<DdragonItemFile>('fr_FR', 'item.json'),
      read<DdragonItemFile>('en_US', 'item.json'),
      read<DdragonRuneTree[]>('fr_FR', 'runesReforged.json'),
      read<DdragonRuneTree[]>('en_US', 'runesReforged.json'),
      read<DdragonSpellFile>('fr_FR', 'summoner.json'),
      read<DdragonSpellFile>('en_US', 'summoner.json')
    ])
    return buildDdragonCatalog(
      version,
      { fr: itemsFr, en: itemsEn },
      { fr: runesFr, en: runesEn },
      { fr: spellsFr, en: spellsEn }
    )
  },
  {
    name: 'ddragon-catalog',
    getKey: (version: string) => version,
    maxAge: 24 * 60 * 60,
    staleMaxAge: 7 * 24 * 60 * 60,
    swr: true
  }
)

export default defineEventHandler(async (event) => {
  const version = String(getQuery(event).version ?? '')
  if (!DDRAGON_VERSION.test(version)) {
    throw createError({ statusCode: 400, statusMessage: 'Version Data Dragon invalide' })
  }
  try {
    return await catalogOf(version)
  } catch (error) {
    console.error(`[ddragon] catalog ${version} unavailable:`, error)
    throw createError({ statusCode: 502, statusMessage: 'Data Dragon indisponible' })
  }
})
