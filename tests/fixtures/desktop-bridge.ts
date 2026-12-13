import type { Page } from '@playwright/test'

/**
 * A stand-in for the desktop app's Tauri bridge (`window.__TAURI__`), installed before the page loads: it answers
 * the status and client data commands with the values given and nothing else. Made-up accounts only.
 */
export async function installDesktopBridge(page: Page, status: Record<string, unknown>, clientData: Record<string, unknown>) {
  await page.addInitScript(({ status, clientData }) => {
    const answers: Record<string, unknown> = {
      desktop_status: status,
      desktop_client_data: clientData,
      desktop_outbox: [],
      desktop_overlay_state: null,
    }
    const tauriWindow = { label: 'main', startDragging: async () => {}, setSize: async () => {} }
    ;(window as unknown as { __TAURI__: unknown }).__TAURI__ = {
      core: { invoke: async (command: string) => answers[command] ?? null },
      event: { listen: async () => () => {} },
      window: { getCurrentWindow: () => tauriWindow },
    }
  }, { status, clientData })
}

/** A status in champion select, as app 1.5.0 reports it. */
export const CHAMP_SELECT_STATUS = {
  appVersion: '1.5.0',
  protocol: 1,
  client: 'connected',
  phase: 'ChampSelect',
  summoner: { puuid: '00000000-0000-0000-0000-000000000000', riotId: 'Testeur#TEST', platformId: 'EUW1' },
  live: null,
  historySyncedAt: null,
  update: null,
  overlays: true,
  champSelect: {
    phase: 'BAN_PICK',
    secondsLeft: 21,
    myTeam: [
      { cellId: 0, championId: 64, locked: true, position: 'JUNGLE', riotId: null, me: false },
      { cellId: 1, championId: 103, locked: false, position: 'MIDDLE', riotId: 'Testeur#TEST', me: true },
    ],
    theirTeam: [{ cellId: 5, championId: 238, locked: true, position: 'MIDDLE', riotId: null, me: false }],
    bans: { mine: [157], theirs: [] },
  },
  friends: [],
  windowMode: 'borderless',
}

export const CLIENT_DATA = {
  account: { puuid: '00000000-0000-0000-0000-000000000000', riotId: 'Testeur#TEST', level: 312, profileIconId: 29, xpSinceLastLevel: 1200, xpUntilNextLevel: 1800 },
  ranked: [{ queueType: 'RANKED_SOLO_5x5', tier: 'GOLD', division: 'II', leaguePoints: 40, wins: 30, losses: 28, provisionalGamesRemaining: 0, decayDays: null }],
  championsOwned: 2,
  skins: [],
  customGames: [],
  historyDepth: 20,
  ownedChampionIds: [64, 103],
  games: [],
  profile: {
    honor: { level: 3, checkpoint: 1 },
    season: { id: 23, split: 3, totalSplits: 3, start: 1785322800000, end: 1799279940000 },
    previousSeasonId: 22,
    queues: [{ queueType: 'RANKED_SOLO_5x5', highestTier: 'GOLD', highestDivision: 'I', previousEndTier: 'SILVER', previousEndDivision: 'I', previousHighestTier: 'GOLD', previousHighestDivision: 'IV' }],
  },
}
