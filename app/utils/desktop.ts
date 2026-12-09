import type { DesktopOutboxItem, DesktopStatus } from '~/lib/types/desktop'

/** The League client's gameflow phases, worded for the player. Unknown phases print raw. */
const PHASE_LABELS: Record<string, string> = {
  None: 'Dans le client',
  Lobby: 'Dans un salon',
  Matchmaking: 'Recherche de partie',
  CheckedIntoTournament: 'Inscrit à un tournoi Clash',
  ReadyCheck: 'Partie trouvée',
  ChampSelect: 'Sélection des champions',
  GameStart: 'Chargement de la partie',
  InProgress: 'En partie',
  Reconnect: 'Reconnexion à la partie',
  WaitingForStats: 'Fin de partie',
  PreEndOfGame: 'Fin de partie',
  EndOfGame: 'Écran de fin de partie',
  FailedToLaunch: 'La partie n\'a pas pu se lancer',
  TerminatedInError: 'Partie interrompue',
}

export function desktopPhaseLabel(phase: string | null): string {
  if (!phase) return 'Phase inconnue'
  return PHASE_LABELS[phase] ?? phase
}

/** The header's and the status page's one-word state: closed, connected, or in a game. */
export type DesktopClientTone = 'closed' | 'connected' | 'playing'

export function desktopClientTone(status: DesktopStatus | null): DesktopClientTone {
  if (status?.client !== 'connected') return 'closed'
  return status.live || status.phase === 'InProgress' ? 'playing' : 'connected'
}

/** The `UiStatusDot` tone of each state. */
export const DOT_TONES: Record<DesktopClientTone, 'idle' | 'ok' | 'live'> = {
  closed: 'idle',
  connected: 'ok',
  playing: 'live',
}

/** What one outbox item carries, worded for the player. */
export function desktopItemLabel(item: DesktopOutboxItem): string {
  switch (item.kind) {
    case 'skins':
      return 'Skins possédés'
    case 'game-ended':
      return `Import de la partie ${item.matchId}`
    case 'rank-report':
      return `LP exacts de la partie ${item.matchId}`
    case 'custom-game':
      return `Partie personnalisée ${item.matchId}`
    default:
      // An app newer than this page may queue a kind it does not know yet.
      return 'Élément inconnu'
  }
}

/** "12:34" from a number of seconds. */
export function formatGameClock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}
