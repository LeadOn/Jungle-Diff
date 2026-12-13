import { AppError, errorStatusCode } from '~/lib/types/error'

/**
 * Limits of an account's text fields and picture, as the GameOn API enforces them (`Player` in
 * GameOn.Domain, `PictureFiles` in GameOn.Application). Beyond them the API refuses the write: a text
 * with `400` and the reason, a picture with `413`.
 */
export const NICKNAME_MAX_LENGTH = 50
export const FULL_NAME_MAX_LENGTH = 100
export const RIOT_NAME_MAX_LENGTH = 150
export const RIOT_TAG_MAX_LENGTH = 10
export const PROFILE_PICTURE_MAX_BYTES = 5 * 1024 * 1024

export const PROFILE_PICTURE_TOO_LARGE = 'L\'image dépasse 5 Mo.'

/** Why a picture of this size would be refused, `null` when it fits. */
export function profilePictureProblem(file: Pick<File, 'size'>): string | null {
  return file.size > PROFILE_PICTURE_MAX_BYTES ? PROFILE_PICTURE_TOO_LARGE : null
}

/** The API's field names (`TextBounds` in the API), named for a French sentence. */
const FIELD_LABELS: Record<string, string> = {
  nickname: 'Le pseudo',
  fullName: 'Le nom complet',
  keycloakId: 'L\'identifiant Keycloak',
  riotGamesNickname: 'Le pseudo Riot',
  riotGamesTagLine: 'Le tag Riot',
}

const TOO_LONG = /^(\w+) is longer than (\d+) characters\.$/
const REQUIRED = /^(\w+) is required\.$/

/**
 * The French reading of a `400` the API answered to a profile write, `null` for any other failure.
 *
 * The API refuses a text field with a plain English sentence (`nickname is longer than 50
 * characters.`, `nickname is required.`), carried as the error's `details`. Both shapes are put in
 * French; any other sentence gives `null`, so the caller keeps its own French message and no English
 * sentence reaches players.
 */
export function inputRefusalMessage(error: unknown): string | null {
  if (errorStatusCode(error) !== 400) return null
  const raw = error instanceof AppError && typeof error.details === 'string' ? error.details.trim() : ''
  if (!raw) return null

  const tooLong = TOO_LONG.exec(raw)
  if (tooLong?.[1] && FIELD_LABELS[tooLong[1]]) return `${FIELD_LABELS[tooLong[1]]} dépasse ${tooLong[2]} caractères.`
  const required = REQUIRED.exec(raw)
  if (required?.[1] && FIELD_LABELS[required[1]]) return `${FIELD_LABELS[required[1]]} est obligatoire.`
  return null
}
