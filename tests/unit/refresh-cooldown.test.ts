import { describe, expect, it } from 'vitest'
import {
  SUMMONER_REFRESH_COOLDOWN_MS,
  formatCooldown,
  parseRefreshLog,
  refreshCooldownLeft,
  withRefresh,
} from '~/utils/refresh-cooldown'

const COOLDOWN = SUMMONER_REFRESH_COOLDOWN_MS
const NOW = 1_800_000_000_000

describe('refreshCooldownLeft', () => {
  it('is 0 for an account never refreshed from here', () => {
    expect(refreshCooldownLeft(undefined, NOW, COOLDOWN)).toBe(0)
  })

  it('counts down from the refresh, then stays at 0', () => {
    expect(COOLDOWN).toBe(2 * 60_000)
    expect(refreshCooldownLeft(NOW, NOW, COOLDOWN)).toBe(COOLDOWN)
    expect(refreshCooldownLeft(NOW - 30_000, NOW, COOLDOWN)).toBe(90_000)
    expect(refreshCooldownLeft(NOW - COOLDOWN, NOW, COOLDOWN)).toBe(0)
    expect(refreshCooldownLeft(NOW - 10 * COOLDOWN, NOW, COOLDOWN)).toBe(0)
  })

  it('never holds longer than the delay when the clock was put back', () => {
    expect(refreshCooldownLeft(NOW + 60 * 60_000, NOW, COOLDOWN)).toBe(COOLDOWN)
  })
})

describe('parseRefreshLog', () => {
  it('reads nothing from an empty or broken value', () => {
    expect(parseRefreshLog(null, NOW, COOLDOWN)).toEqual({})
    expect(parseRefreshLog('', NOW, COOLDOWN)).toEqual({})
    expect(parseRefreshLog('{oops', NOW, COOLDOWN)).toEqual({})
    expect(parseRefreshLog('[1, 2]', NOW, COOLDOWN)).toEqual({})
    expect(parseRefreshLog('42', NOW, COOLDOWN)).toEqual({})
  })

  it('keeps the well-formed entries still running', () => {
    const raw = JSON.stringify({ 12: NOW - 30_000, 13: NOW - COOLDOWN - 1, 14: 'soon', 15: null })
    expect(parseRefreshLog(raw, NOW, COOLDOWN)).toEqual({ 12: NOW - 30_000 })
  })
})

describe('withRefresh', () => {
  it('records the account and drops the expired ones, without touching the log given', () => {
    const log = { 1: NOW - COOLDOWN - 5, 2: NOW - 1_000 }
    const next = withRefresh(log, '3', NOW, COOLDOWN)
    expect(next).toEqual({ 2: NOW - 1_000, 3: NOW })
    expect(log).toEqual({ 1: NOW - COOLDOWN - 5, 2: NOW - 1_000 })
  })

  it('restarts the delay of an account refreshed again', () => {
    expect(withRefresh({ 7: NOW - 1_000 }, '7', NOW, COOLDOWN)).toEqual({ 7: NOW })
  })
})

describe('formatCooldown', () => {
  it('says seconds under a minute, rounded up', () => {
    expect(formatCooldown(45_000)).toBe('45 s')
    expect(formatCooldown(200)).toBe('1 s')
    expect(formatCooldown(0)).toBe('0 s')
  })

  it('says minutes and seconds beyond', () => {
    expect(formatCooldown(90_000)).toBe('1 min 30')
    expect(formatCooldown(65_000)).toBe('1 min 05')
    expect(formatCooldown(120_000)).toBe('2 min')
    expect(formatCooldown(119_001)).toBe('2 min')
  })
})
