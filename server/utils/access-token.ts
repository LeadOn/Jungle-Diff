import { createHash } from 'node:crypto'
import type { H3Event } from 'h3'
import { expiresAtFrom, refreshTokens } from './oidc'
import { clearSessionCookies, getRefreshToken, getValidAccessToken, setAccessCookie, setRefreshCookie } from './session'

interface Refreshed {
  accessToken: string
  refreshToken: string | undefined
  expiresAt: number
}

/**
 * How long a refresh's result is handed to the requests that still carry the refresh token it
 * consumed. Several requests leave the browser with the same cookies when the access token has just
 * expired — several tabs, and in the desktop app the main window plus the three in-game overlays,
 * which all load at the start of a game. Each of them refreshing on its own would present the same
 * refresh token several times: a realm that revokes a refresh token once used ("Revoke Refresh
 * Token") would then refuse all but the first, and the session would be cleared for every window.
 */
const SHARED_FOR_MS = 30_000

/** Refreshes in flight or just done, by a hash of the refresh token they consumed. */
const refreshes = new Map<string, Promise<Refreshed>>()

const refreshOnce = (refreshToken: string): Promise<Refreshed> => {
  const key = createHash('sha256').update(refreshToken).digest('base64url')
  const pending = refreshes.get(key)
  if (pending) return pending

  const refresh = refreshTokens(refreshToken).then(tokens => ({
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    // Computed once, so that a request served later from the shared result does not push the
    // expiry past the token's own.
    expiresAt: expiresAtFrom(tokens)
  }))
  refreshes.set(key, refresh)
  refresh.then(
    () => { setTimeout(() => refreshes.delete(key), SHARED_FOR_MS) },
    // A failure is not kept: the next request with that token tries again.
    () => { refreshes.delete(key) }
  )
  return refresh
}

/**
 * Returns a valid access token for the current request, or `null` when the user has no usable
 * session. Transparently refreshes when the cookie-held token has expired; concurrent requests
 * carrying the same refresh token share one refresh (see `SHARED_FOR_MS`). The map lives in the
 * process, so this holds while the site runs as a single instance.
 *
 * Used both by `/api/auth/session` (to report the state to the client) and by the `/api/gameon`
 * proxy (to authenticate the outgoing call).
 */
export const resolveAccessToken = async (event: H3Event): Promise<string | null> => {
  const cached = getValidAccessToken(event)
  if (cached) return cached

  const refreshToken = getRefreshToken(event)
  if (!refreshToken) return null

  try {
    const tokens = await refreshOnce(refreshToken)
    // Keycloak may rotate refresh tokens, so always persist the one it returns — otherwise
    // rotation would invalidate the session on the next cycle. Every request sharing the refresh
    // sets the same cookies.
    if (tokens.refreshToken) setRefreshCookie(event, tokens.refreshToken)
    setAccessCookie(event, tokens.accessToken, tokens.expiresAt)
    return tokens.accessToken
  } catch (error) {
    // Refresh token revoked or expired: clear the session so we don't retry on every request.
    console.warn('[auth] Token refresh failed, session cleared:', error)
    clearSessionCookies(event)
    return null
  }
}
