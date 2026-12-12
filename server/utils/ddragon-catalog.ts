import type { DdragonCatalog, DdragonCatalogItem } from '#shared/types/ddragon-catalog'

/** A Data Dragon patch, as `versions.json` lists them. Anything else never reaches the CDN. */
export const DDRAGON_VERSION = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/

export interface DdragonItemFile {
  data: Record<string, {
    name: string
    description?: string
    plaintext?: string
    tags?: string[]
    maps?: Record<string, boolean>
  }>
}

export interface DdragonRuneTree {
  id: number
  name: string
  icon?: string
  slots: { runes: { id: number, name: string, icon?: string, shortDesc?: string }[] }[]
}

export interface DdragonSpellFile {
  data: Record<string, { id: string, key: string, name: string, description?: string, modes?: string[] }>
}

const ENTITIES: Record<string, string> = { '&nbsp;': ' ', '&amp;': '&', '&quot;': '"', '&#39;': '\'', '&apos;': '\'', '&lt;': '<', '&gt;': '>' }

/** Data Dragon's text without its client markup (`<stats>`, `<attention>`, `<lol-uikit-…>`) and entities. */
export function ddragonPlain(html: string | undefined): string {
  return (html ?? '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&[a-z0-9#]+;/gi, entity => ENTITIES[entity.toLowerCase()] ?? ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** An item's stats block, one line per stat, and the names of its passives and actives. */
export function ddragonItemDetails(description: string | undefined): Pick<DdragonCatalogItem, 'stats' | 'passives'> {
  const html = description ?? ''
  const block = /<stats>([\s\S]*?)<\/stats>/i.exec(html)?.[1] ?? ''
  const stats = block.split(/<br\s*\/?>/i).map(ddragonPlain).filter(Boolean)
  const passives = [...html.matchAll(/<(passive|active)>([\s\S]*?)<\/\1>/gi)]
    .map(match => ddragonPlain(match[2]))
    .filter((name, index, all) => name && all.indexOf(name) === index)
  return { stats, passives }
}

/**
 * Builds the pickers' catalog from both locales of the three files. Items are those of the Rift (map 11),
 * runes every rune of every tree, spells those playable in a Rift game (`CLASSIC`).
 */
export function buildDdragonCatalog(
  version: string,
  items: { fr: DdragonItemFile, en: DdragonItemFile },
  runes: { fr: DdragonRuneTree[], en: DdragonRuneTree[] },
  spells: { fr: DdragonSpellFile, en: DdragonSpellFile },
): DdragonCatalog {
  const catalog: DdragonCatalog = { version, items: {}, runes: {}, spells: {} }

  for (const [id, item] of Object.entries(items.fr.data)) {
    // Six-digit ids are other modes' copies of Rift items (323190, a Locket at 2600 gold besides the real
    // 3190) or their own items, and still claim map 11: the Rift's shop only sells four-digit ids.
    if (!item.maps?.['11'] || Number(id) >= 10000) continue
    catalog.items[id] = {
      fr: ddragonPlain(item.name),
      en: ddragonPlain(items.en.data[id]?.name) || ddragonPlain(item.name),
      ...ddragonItemDetails(item.description),
      plain: ddragonPlain(item.plaintext),
      tags: item.tags ?? [],
    }
  }

  const english = new Map<number, string>()
  for (const tree of runes.en) {
    english.set(tree.id, tree.name)
    for (const slot of tree.slots) for (const rune of slot.runes) english.set(rune.id, rune.name)
  }
  for (const tree of runes.fr) {
    catalog.runes[tree.id] = { fr: tree.name, en: english.get(tree.id) ?? tree.name, desc: '' }
    for (const slot of tree.slots) {
      for (const rune of slot.runes) {
        catalog.runes[rune.id] = { fr: rune.name, en: english.get(rune.id) ?? rune.name, desc: ddragonPlain(rune.shortDesc) }
      }
    }
  }

  for (const [name, spell] of Object.entries(spells.fr.data)) {
    if (!spell.modes?.includes('CLASSIC')) continue
    catalog.spells[spell.key] = {
      fr: spell.name,
      en: spells.en.data[name]?.name ?? spell.name,
      key: spell.id,
      desc: ddragonPlain(spell.description),
    }
  }

  return catalog
}
