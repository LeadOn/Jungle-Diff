import { describe, expect, it } from 'vitest'
import { AppError } from '~/lib/types/error'
import {
  PROFILE_PICTURE_MAX_BYTES,
  PROFILE_PICTURE_TOO_LARGE,
  inputRefusalMessage,
  profilePictureProblem,
} from '~/utils/player-profile'

describe('profilePictureProblem', () => {
  it('accepts a picture up to 5 MB, the limit included', () => {
    expect(profilePictureProblem({ size: 0 })).toBeNull()
    expect(profilePictureProblem({ size: PROFILE_PICTURE_MAX_BYTES })).toBeNull()
  })

  it('refuses a picture over 5 MB, in French', () => {
    expect(PROFILE_PICTURE_MAX_BYTES).toBe(5 * 1024 * 1024)
    expect(profilePictureProblem({ size: PROFILE_PICTURE_MAX_BYTES + 1 })).toBe(PROFILE_PICTURE_TOO_LARGE)
    expect(PROFILE_PICTURE_TOO_LARGE).toBe('L\'image dépasse 5 Mo.')
  })
})

describe('inputRefusalMessage', () => {
  const refusal = (body: unknown, status = 400) => new AppError('[PATCH] 400 Bad Request', status, body)

  it('puts the API\'s two refusals in French', () => {
    expect(inputRefusalMessage(refusal('nickname is longer than 50 characters.'))).toBe('Le pseudo dépasse 50 caractères.')
    expect(inputRefusalMessage(refusal('fullName is longer than 100 characters.'))).toBe('Le nom complet dépasse 100 caractères.')
    expect(inputRefusalMessage(refusal('riotGamesTagLine is longer than 10 characters.'))).toBe('Le tag Riot dépasse 10 caractères.')
    expect(inputRefusalMessage(refusal('nickname is required.'))).toBe('Le pseudo est obligatoire.')
  })

  it('never hands back an English sentence it cannot read', () => {
    expect(inputRefusalMessage(refusal('Something else went wrong.'))).toBeNull()
    expect(inputRefusalMessage(refusal('avatar is longer than 3 characters.'))).toBeNull()
  })

  it('says nothing for another status or a body that is not a sentence', () => {
    expect(inputRefusalMessage(refusal('nickname is required.', 409))).toBeNull()
    expect(inputRefusalMessage(refusal({ title: 'One or more validation errors occurred.' }))).toBeNull()
    expect(inputRefusalMessage(refusal('  '))).toBeNull()
    expect(inputRefusalMessage(new Error('nickname is required.'))).toBeNull()
  })
})
