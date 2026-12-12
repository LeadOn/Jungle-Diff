import type { LoLNuzlolMetaRuneTreeDto, LoLNuzlolRunState } from '~/lib/types'

/** A run document with only what a test reads; the rest is left out on purpose (`as`). */
export function makeRun(over: Partial<LoLNuzlolRunState> = {}): LoLNuzlolRunState {
  return {
    id: 1,
    playerId: 7,
    number: 1,
    mode: 'solo',
    status: 'active',
    team: [],
    pc: [],
    champions: [],
    games: [],
    wheels: [],
    eggs: [],
    validGames: 10,
    rounds: { pending: 0, progress: 0 },
    rules: { placementGames: 5, roundEveryLP: 100 },
    ...over,
  } as unknown as LoLNuzlolRunState
}

/** Two rune trees as the meta gives them from API 8.7.0: keystones, then three rows of runes. */
export const TREES = [
  {
    id: 8000,
    name: 'Précision',
    icon: 'p.png',
    keystones: [{ id: 8005, name: 'Attaque soutenue', icon: 'k1.png' }, { id: 8008, name: 'Tempo mortel', icon: 'k2.png' }],
    runes: [
      { id: 9101, name: 'Absorption de vie', icon: '' }, { id: 9111, name: 'Triomphe', icon: '' },
      { id: 9104, name: 'Légende : alacrité', icon: '' }, { id: 9105, name: 'Légende : sang', icon: '' },
      { id: 8014, name: 'Coup de grâce', icon: '' }, { id: 8017, name: 'Abattage', icon: '' },
    ],
    rows: [[9101, 9111], [9104, 9105], [8014, 8017]],
  },
  {
    id: 8100,
    name: 'Domination',
    icon: 'd.png',
    keystones: [{ id: 8112, name: 'Électrocution', icon: 'k3.png' }],
    runes: [
      { id: 8126, name: 'Coup bas', icon: '' }, { id: 8139, name: 'Goût du sang', icon: '' },
      { id: 8136, name: 'Balise zombie', icon: '' }, { id: 8120, name: 'Poro fantôme', icon: '' },
      { id: 8135, name: 'Chasseur de trésors', icon: '' }, { id: 8105, name: 'Chasseur insatiable', icon: '' },
    ],
    rows: [[8126, 8139], [8136, 8120], [8135, 8105]],
  },
] as unknown as LoLNuzlolMetaRuneTreeDto[]
