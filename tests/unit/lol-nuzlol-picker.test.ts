import { describe, expect, it } from 'vitest'
import { nuzlolPickerFilter } from '~/utils/lol-nuzlol-picker'
import type { NuzlolPickerOption } from '~/utils/lol-nuzlol-picker'

const option = (id: number, name: string, nameEn: string, over: Partial<NuzlolPickerOption> = {}): NuzlolPickerOption => ({
  id, name, nameEn, icon: '', group: null, groupIcon: null, tags: [], cost: null, lines: [], passives: [], description: '', disabled: null, ...over,
})

const OPTIONS = [
  option(3031, 'Lame d’infini', 'Infinity Edge', { tags: ['Damage', 'CriticalStrike'] }),
  option(3153, 'Lame du roi déchu', 'Blade of the Ruined King', { tags: ['Damage', 'AttackSpeed'], passives: ['Brume'] }),
  option(3089, 'Coiffe de Rabadon', 'Rabadon’s Deathcap', { tags: ['SpellDamage'], lines: ['130 puissance'] }),
]
const ids = (query: string, tag = '') => nuzlolPickerFilter(OPTIONS, query, tag).map(o => o.id)

describe('nuzlolPickerFilter', () => {
  it('finds a name in French or in English, accents and apostrophes aside', () => {
    expect(ids('infini')).toEqual([3031])
    expect(ids('rabadons')).toEqual([3089])
    expect(ids('ruined')).toEqual([3153])
  })

  it('finds an item by its initials', () => {
    expect(ids('botrk')).toEqual([3153])
    expect(ids('ie')).toEqual([3031])
  })

  it('puts a name before a detail and keeps the list order within a score', () => {
    expect(ids('lame')).toEqual([3031, 3153])
    expect(ids('puissance')).toEqual([3089])
  })

  it('reads only names under three letters, from a word start', () => {
    expect(ids('me')).toEqual([])
  })

  it('keeps a category', () => {
    expect(ids('', 'Damage')).toEqual([3031, 3153])
    expect(ids('lame', 'AttackSpeed')).toEqual([3153])
  })
})
