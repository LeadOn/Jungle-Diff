import { createError, defineEventHandler, getQuery, setResponseHeader } from 'h3'
import { defineCachedFunction } from 'nitropack/runtime'
import { DDRAGON_VERSION, buildDdragonCatalog } from '../../utils/ddragon-catalog'
import type { DdragonItemFile, DdragonRuneTree, DdragonSpellFile } from '../../utils/ddragon-catalog'
import type { DdragonCatalog } from '#shared/types/ddragon-catalog'

const CDN = 'https://ddragon.leagueoflegends.com/cdn'

/**
 * How many of the latest patches the catalog serves. The route is anonymous and a version Riot does not
 * know fails without being cached, so a free-form version would let anyone make the server call the CDN
 * six times per request; the pickers only ever ask for the API's current patch.
 */
const RECENT_VERSIONS = 20

/** Whether a version is one of the latest patches, read from the cached version list (`versions.get.ts`). */
async function isRecentVersion(version: string): Promise<boolean> {
  const versions = await $fetch<string[]>('/api/ddragon/versions')
  return versions.slice(0, RECENT_VERSIONS).includes(version)
}

/**
 * The NuzLoL pickers' catalog for one patch: items, runes and summoner spells named in French and English,
 * with an item's stats and a rune's or a spell's description. Six Data Dragon files (two locales of three)
 * that only change with the patch: read once a day per version, the last answer served while Riot's CDN
 * fails. Only one of the latest patches Riot lists ever reaches the CDN.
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
  let recent: boolean
  try {
    recent = await isRecentVersion(version)
  } catch (error) {
    console.error('[ddragon] version list unavailable:', error)
    throw createError({ statusCode: 502, statusMessage: 'Data Dragon indisponible' })
  }
  if (!recent) {
    throw createError({ statusCode: 404, statusMessage: 'Version Data Dragon inconnue' })
  }
  try {
    const catalog = await catalogOf(version)
    // One patch's catalog never changes: the browser keeps it a day instead of reading it again each session.
    setResponseHeader(event, 'cache-control', 'public, max-age=86400, stale-while-revalidate=604800')
    return catalog
  } catch (error) {
    console.error(`[ddragon] catalog ${version} unavailable:`, error)
    throw createError({ statusCode: 502, statusMessage: 'Data Dragon indisponible' })
  }
})
