import { describe, expect, it } from 'vitest'
import { buildDdragonCatalog, ddragonItemDetails, ddragonPlain } from '../../server/utils/ddragon-catalog'
import type { DdragonItemFile } from '../../server/utils/ddragon-catalog'

describe('ddragonPlain', () => {
  it('strips the client markup and its entities', () => {
    expect(ddragonPlain('<mainText><stats>+40&nbsp;dégâts</stats><br>Passif&amp;co</mainText>')).toBe('+40 dégâts Passif&co')
    expect(ddragonPlain(undefined)).toBe('')
  })
})

describe('ddragonItemDetails', () => {
  it('reads a line per stat and each passive or active once', () => {
    const details = ddragonItemDetails('<stats>+40 dégâts<br>+20 % critique</stats><passive>Brume</passive><active>Saut</active><passive>Brume</passive>')
    expect(details).toEqual({ stats: ['+40 dégâts', '+20 % critique'], passives: ['Brume', 'Saut'] })
  })
})

describe('buildDdragonCatalog', () => {
  const item = (name: string, maps: Record<string, boolean>) => ({ name, description: '', plaintext: '', tags: [], maps })
  const items = (data: Record<string, unknown>) => ({ data }) as unknown as DdragonItemFile

  const catalog = buildDdragonCatalog(
    '15.1.1',
    {
      fr: items({ 3190: item('Médaillon', { 11: true }), 323190: item('Médaillon (Arena)', { 11: true }), 3001: item('ARAM', { 11: false }) }),
      en: items({ 3190: item('Locket', { 11: true }) }),
    },
    { fr: [], en: [] },
  )

  it('keeps the Rift items only, never a six-digit copy from another mode', () => {
    expect(Object.keys(catalog.items)).toEqual(['3190'])
    expect(catalog.items['3190']).toMatchObject({ fr: 'Médaillon', en: 'Locket' })
  })
})
