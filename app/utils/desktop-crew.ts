import type { DesktopChampSelect, DesktopChampSelectCell, DesktopFriend } from '~/lib/types/desktop'
import type { LeaguePlayer } from '~/lib/types'
import { roleLabel } from '~/utils/lol-role'

/** The crew member as the desktop page names them. */
export interface CrewRef {
  id: number
  nickname: string
}

/** "name#tag" lower-cased, the key the client and JungleDiff share (their PUUIDs differ). */
export function riotIdKey(riotId: string | null | undefined): string | null {
  const key = riotId?.trim().toLowerCase()
  return key && key.includes('#') ? key : null
}

/** The crew's accounts by Riot ID key; smurfs included, each named by its own nickname. */
export function crewByRiotId(players: readonly LeaguePlayer[]): Map<string, CrewRef> {
  const map = new Map<string, CrewRef>()
  for (const player of players) {
    if (!player.riotGamesNickname || !player.riotGamesTagLine) continue
    const key = riotIdKey(`${player.riotGamesNickname}#${player.riotGamesTagLine}`)
    if (key) map.set(key, { id: player.id, nickname: player.nickname })
  }
  return map
}

// --- Champion select ------------------------------------------------------------------------------

export interface ChampSelectCellView {
  cellId: number
  championId: number | null
  /** Hovered, not locked yet. */
  hovering: boolean
  position: string | null
  positionLabel: string
  riotId: string | null
  me: boolean
  crew: CrewRef | null
}

export interface ChampSelectView {
  myTeam: ChampSelectCellView[]
  theirTeam: ChampSelectCellView[]
  me: ChampSelectCellView | null
  /** The enemy on the same position, when the queue assigns them (draft queues show none to the other side). */
  laneOpponent: ChampSelectCellView | null
  /** The allied jungler, when it is not the player. */
  allyJungler: ChampSelectCellView | null
  /** Crew members on the player's side, the player left out. */
  crewMates: ChampSelectCellView[]
  bans: { mine: number[], theirs: number[] }
}

const cellView = (cell: DesktopChampSelectCell, crew: Map<string, CrewRef>): ChampSelectCellView => {
  const key = riotIdKey(cell.riotId)
  return {
    cellId: cell.cellId,
    championId: cell.championId,
    hovering: cell.championId != null && !cell.locked,
    position: cell.position,
    positionLabel: roleLabel(cell.position ?? undefined),
    riotId: cell.riotId,
    me: cell.me,
    crew: key ? crew.get(key) ?? null : null,
  }
}

/** The champion select as `/desktop` draws it: each cell named after the crew, and the player's lane. */
export function champSelectView(select: DesktopChampSelect, crew: Map<string, CrewRef>): ChampSelectView {
  const myTeam = select.myTeam.map(cell => cellView(cell, crew))
  const theirTeam = select.theirTeam.map(cell => cellView(cell, crew))
  const me = myTeam.find(cell => cell.me) ?? null
  const position = me?.position ?? null
  return {
    myTeam,
    theirTeam,
    me,
    laneOpponent: position ? theirTeam.find(cell => cell.position === position) ?? null : null,
    allyJungler: myTeam.find(cell => cell.position === 'JUNGLE' && !cell.me) ?? null,
    crewMates: myTeam.filter(cell => cell.crew && !cell.me),
    bans: select.bans,
  }
}

// --- Crew online ----------------------------------------------------------------------------------

export type CrewOnlineState = 'game' | 'select' | 'queue' | 'online' | 'away'

export interface CrewOnlineRow {
  crew: CrewRef
  riotId: string
  state: CrewOnlineState
  label: string
  championId: number | null
  queueId: number | null
  /** Epoch ms the state started, when the client gives it. */
  since: number | null
}

const STATE_ORDER: Record<CrewOnlineState, number> = { game: 0, select: 1, queue: 2, online: 3, away: 4 }

const STATE_LABELS: Record<CrewOnlineState, string> = {
  game: 'En partie',
  select: 'En sélection',
  queue: 'En file',
  online: 'En ligne',
  away: 'Absent',
}

function friendState(friend: DesktopFriend): CrewOnlineState {
  switch (friend.gameStatus) {
    case 'inGame':
    case 'spectating':
      return 'game'
    case 'championSelect':
      return 'select'
    case 'inQueue':
      return 'queue'
    default:
      // `hostingNormalGame`, `hostingRankedGame`…: a lobby being filled, which is not a queue yet.
      return friend.availability === 'away' ? 'away' : 'online'
  }
}

/**
 * The League friends who are crew members, busiest first. The rest of the list is never shown, and the
 * page sends none of it anywhere.
 */
export function crewOnline(friends: readonly DesktopFriend[] | null | undefined, crew: Map<string, CrewRef>): CrewOnlineRow[] {
  const rows: CrewOnlineRow[] = []
  for (const friend of friends ?? []) {
    const key = riotIdKey(friend.riotId)
    const member = key ? crew.get(key) : undefined
    if (!member) continue
    const state = friendState(friend)
    rows.push({
      crew: member,
      riotId: friend.riotId,
      state,
      label: STATE_LABELS[state],
      championId: state === 'game' ? friend.championId : null,
      queueId: state === 'online' || state === 'away' ? null : friend.queueId,
      since: state === 'online' || state === 'away' ? null : friend.since,
    })
  }
  return rows.sort((a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state] || a.crew.nickname.localeCompare(b.crew.nickname, 'fr'))
}
