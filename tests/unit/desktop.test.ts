import { describe, expect, it } from 'vitest'
import type { DesktopChampSelect, DesktopClientGame, DesktopFriend, DesktopStatus } from '~/lib/types/desktop'
import type { LeaguePlayer, LoLRankChangeEntryDto } from '~/lib/types'
import { desktopMoment, formatWait, tonightGames } from '~/utils/desktop'
import { champSelectView, crewByRiotId, crewOnline, riotIdKey } from '~/utils/desktop-crew'
import { lpStakes } from '~/utils/lol-lp-stakes'

const player = (id: number, nickname: string, name: string, tag: string) =>
  ({ id, nickname, riotGamesNickname: name, riotGamesTagLine: tag }) as LeaguePlayer

const crew = crewByRiotId([player(1, 'Léo', 'LeadOn', 'EUW'), player(2, 'Max', 'Mate', 'EUW'), player(3, 'Sans tag', 'Nobody', '')])

describe('desktop crew', () => {
  it('keys Riot IDs without case and refuses a partial one', () => {
    expect(riotIdKey(' LeadOn#EUW ')).toBe('leadon#euw')
    expect(riotIdKey('LeadOn')).toBeNull()
    expect(crew.size).toBe(2)
  })

  it('names the champion select after the crew and finds the lane', () => {
    const select: DesktopChampSelect = {
      phase: 'BAN_PICK',
      secondsLeft: 20,
      myTeam: [
        { cellId: 0, championId: 64, locked: true, position: 'JUNGLE', riotId: 'mate#euw', me: false },
        { cellId: 1, championId: 103, locked: false, position: 'MIDDLE', riotId: 'LeadOn#EUW', me: true },
        { cellId: 2, championId: null, locked: false, position: 'UTILITY', riotId: null, me: false },
      ],
      theirTeam: [
        { cellId: 5, championId: 238, locked: true, position: 'MIDDLE', riotId: null, me: false },
      ],
      bans: { mine: [157], theirs: [] },
    }
    const view = champSelectView(select, crew)
    expect(view.me?.crew?.nickname).toBe('Léo')
    expect(view.me?.hovering).toBe(true)
    expect(view.me?.positionLabel).toBe('Milieu')
    expect(view.laneOpponent?.championId).toBe(238)
    expect(view.allyJungler?.crew?.nickname).toBe('Max')
    expect(view.crewMates.map(cell => cell.cellId)).toEqual([0])
  })

  it('has no lane opponent when positions are hidden', () => {
    const view = champSelectView({
      phase: null, secondsLeft: null, bans: { mine: [], theirs: [] },
      myTeam: [{ cellId: 0, championId: null, locked: false, position: null, riotId: null, me: true }],
      theirTeam: [{ cellId: 5, championId: null, locked: false, position: null, riotId: null, me: false }],
    }, crew)
    expect(view.laneOpponent).toBeNull()
    expect(view.allyJungler).toBeNull()
  })

  it('keeps only crew friends, busiest first', () => {
    const friends: DesktopFriend[] = [
      { riotId: 'Mate#EUW', availability: 'chat', gameStatus: 'outOfGame', championId: null, queueId: null, since: null },
      { riotId: 'LeadOn#EUW', availability: 'dnd', gameStatus: 'inGame', championId: 64, queueId: 420, since: 5 },
      { riotId: 'Stranger#EUW', availability: 'dnd', gameStatus: 'inGame', championId: 1, queueId: 420, since: 5 },
    ]
    const rows = crewOnline(friends, crew)
    expect(rows.map(row => [row.crew.nickname, row.state])).toEqual([['Léo', 'game'], ['Max', 'online']])
    expect(rows[1]?.queueId).toBeNull()
    expect(crewOnline(null, crew)).toEqual([])
  })
})

describe('desktop moments', () => {
  const status = (client: 'closed' | 'connected', phase: string | null) => ({ client, phase }) as DesktopStatus

  it('maps the phases', () => {
    expect(desktopMoment(null)).toBe('closed')
    expect(desktopMoment(status('closed', 'Lobby'))).toBe('closed')
    expect(desktopMoment(status('connected', 'None'))).toBe('idle')
    expect(desktopMoment(status('connected', 'ReadyCheck'))).toBe('queue')
    expect(desktopMoment(status('connected', 'Reconnect'))).toBe('game')
    expect(desktopMoment(status('connected', 'PreEndOfGame'))).toBe('end')
    expect(desktopMoment(status('connected', 'Unheard'))).toBe('idle')
  })

  it('formats waits', () => {
    expect(formatWait(42.4)).toBe('42 s')
    expect(formatWait(65)).toBe('1 min 05')
    expect(formatWait(3720)).toBe('1 h 02')
  })

  it('keeps tonight\'s complete games', () => {
    const now = Date.parse('2026-12-13T21:00:00Z')
    const game = (createdAt: number, complete = true) => ({ createdAt, complete }) as DesktopClientGame
    const games = [game(Date.parse('2026-12-13T20:00:00Z')), game(Date.parse('2026-12-13T19:00:00Z'), false), game(Date.parse('2026-12-12T22:30:00Z'))]
    expect(tonightGames(games, now)).toHaveLength(1)
    expect(tonightGames(undefined, now)).toEqual([])
  })
})

describe('LP stakes', () => {
  const entry = (win: boolean, change: number | null) =>
    ({ win, rankChange: change == null ? null : { leaguePointsChange: change } }) as LoLRankChangeEntryDto

  it('averages the measured wins and losses', () => {
    const stakes = lpStakes([entry(true, 20), entry(false, -18), entry(true, 23), entry(true, null), entry(false, 0), entry(false, -21)])
    expect(stakes).toEqual({ gain: 22, loss: 20, games: 4 })
  })

  it('says nothing without a measured game', () => {
    expect(lpStakes([entry(true, null)])).toBeNull()
    expect(lpStakes([])).toBeNull()
  })
})
