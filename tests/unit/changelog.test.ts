import { describe, expect, it } from 'vitest'
import type { ChangelogRelease } from '~/lib/types'
import {
  changelogStorageKey,
  compareSemver,
  formatReleaseDate,
  groupChangelogEntries,
  parseSemver,
  readChangelog,
  releasesToAnnounce,
} from '~/utils/changelog'
import { parseChangelogInline, parseChangelogMarkdown, safeHref } from '~/utils/changelog-markdown'

const release = (version: string, entries = 1): ChangelogRelease => ({
  version,
  date: '2026-12-12T10:00:00.000Z',
  title: null,
  entries: Array.from({ length: entries }, (_, i) => ({ kind: 'fix', scope: null, text: `Correction ${i + 1} de ${version}.` })),
})

/** Newest first, as the script writes them. */
const releases = ['1.10.0', '1.9.0', '1.8.0', '1.7.0', '1.6.0', '1.5.0', '1.4.0'].map(version => release(version))
const versions = (list: ChangelogRelease[]) => list.map(item => item.version)

describe('compareSemver', () => {
  it('orders the numbers as numbers', () => {
    expect(compareSemver('1.10.0', '1.9.0')).toBe(1)
    expect(compareSemver('1.9.0', '1.10.0')).toBe(-1)
    expect(compareSemver('2.0.0', '1.99.99')).toBe(1)
    expect(compareSemver('1.4.0', '1.4.0')).toBe(0)
  })

  it('puts a pre-release before its final version, and orders pre-releases by semver.org', () => {
    expect(compareSemver('1.4.0-beta.1', '1.4.0')).toBe(-1)
    expect(compareSemver('1.4.0', '1.4.0-rc.1')).toBe(1)
    expect(compareSemver('1.4.0-alpha', '1.4.0-alpha.1')).toBe(-1)
    expect(compareSemver('1.4.0-alpha.1', '1.4.0-alpha.beta')).toBe(-1)
    expect(compareSemver('1.4.0-beta.2', '1.4.0-beta.11')).toBe(-1)
    expect(compareSemver('1.4.0-rc.1', '1.3.9')).toBe(1)
  })

  it('ignores build metadata and puts an invalid version first', () => {
    expect(compareSemver('1.4.0+build.7', '1.4.0')).toBe(0)
    expect(compareSemver('nope', '0.0.1')).toBe(-1)
    expect(compareSemver('1.0.0', '1.0')).toBe(1)
    expect(parseSemver('01.0.0')).toBeNull()
  })
})

describe('releasesToAnnounce', () => {
  it('shows the latest release alone on a first visit', () => {
    expect(versions(releasesToAnnounce(releases, '1.10.0', null))).toEqual(['1.10.0'])
  })

  it('shows the releases above the one seen, five at most, newest first', () => {
    expect(versions(releasesToAnnounce(releases, '1.10.0', '1.8.0'))).toEqual(['1.10.0', '1.9.0'])
    expect(versions(releasesToAnnounce(releases, '1.10.0', '1.0.0'))).toEqual(['1.10.0', '1.9.0', '1.8.0', '1.7.0', '1.6.0'])
  })

  it('never announces a release above the version running', () => {
    expect(versions(releasesToAnnounce(releases, '1.8.0', '1.6.0'))).toEqual(['1.8.0', '1.7.0'])
    expect(versions(releasesToAnnounce(releases, '1.8.0', null))).toEqual(['1.8.0'])
  })

  it('shows nothing once the version running was seen, or with no changelog', () => {
    expect(releasesToAnnounce(releases, '1.10.0', '1.10.0')).toEqual([])
    expect(releasesToAnnounce(releases, '1.9.0', '1.10.0')).toEqual([])
    expect(releasesToAnnounce([], '1.10.0', null)).toEqual([])
    expect(releasesToAnnounce(releases, null, null)).toEqual([])
  })

  it('counts a final version as newer than its pre-release', () => {
    const list = [release('2.0.0'), release('2.0.0-rc.1')]
    expect(versions(releasesToAnnounce(list, '2.0.0', '2.0.0-rc.1'))).toEqual(['2.0.0'])
  })

  it('skips a release without an entry, and treats an unreadable seen version as none', () => {
    const list = [release('1.2.0', 0), release('1.1.0')]
    expect(versions(releasesToAnnounce(list, '1.2.0', null))).toEqual(['1.1.0'])
    expect(versions(releasesToAnnounce(list, '1.2.0', 'garbage'))).toEqual(['1.1.0'])
  })
})

describe('readChangelog', () => {
  it('sorts newest first and drops what the script would never write', () => {
    const read = readChangelog([
      release('1.9.0'),
      { version: 'x', date: '2026-01-01', entries: [] },
      { ...release('1.10.0'), title: '  ', entries: [{ kind: 'feature', scope: '', text: 'Ok.' }, { kind: 'other', text: 'Non.' }, { kind: 'fix', text: ' ' }] },
      null,
    ])
    expect(versions(read)).toEqual(['1.10.0', '1.9.0'])
    expect(read[0]).toMatchObject({ title: null, entries: [{ kind: 'feature', scope: null, text: 'Ok.' }] })
    expect(readChangelog({})).toEqual([])
  })
})

describe('groupChangelogEntries', () => {
  it('groups features, then improvements, then fixes, without empty groups', () => {
    const groups = groupChangelogEntries([
      { kind: 'fix', scope: null, text: 'a' },
      { kind: 'feature', scope: 'stats', text: 'b' },
      { kind: 'fix', scope: null, text: 'c' },
    ])
    expect(groups.map(group => [group.label, group.entries.map(entry => entry.text)])).toEqual([
      ['Nouveautés', ['b']],
      ['Corrections', ['a', 'c']],
    ])
  })
})

describe('formatReleaseDate and changelogStorageKey', () => {
  it('formats the Paris day in French', () => {
    expect(formatReleaseDate('2026-12-12T23:30:00.000Z')).toBe('13 décembre 2026')
    expect(formatReleaseDate('bientôt')).toBe('bientôt')
  })

  it('keeps one key per app', () => {
    expect(changelogStorageKey('site')).toBe('junglediff.changelog.lastSeenVersion')
    expect(changelogStorageKey('desktop')).toBe('junglediff-desktop.changelog.lastSeenVersion')
  })
})

describe('parseChangelogMarkdown', () => {
  it('reads paragraphs and lists', () => {
    expect(parseChangelogMarkdown('Un.\nDeux.\n\n- a\n- b\n  suite\nFin.')).toEqual([
      { type: 'paragraph', children: [{ type: 'text', text: 'Un. Deux.' }] },
      { type: 'list', items: [[{ type: 'text', text: 'a' }], [{ type: 'text', text: 'b suite' }]] },
      { type: 'paragraph', children: [{ type: 'text', text: 'Fin.' }] },
    ])
  })

  it('reads bold, italic, code and safe links', () => {
    expect(parseChangelogInline('**Gras** et *italique*, `code` et [la page](/stats).')).toEqual([
      { type: 'strong', children: [{ type: 'text', text: 'Gras' }] },
      { type: 'text', text: ' et ' },
      { type: 'em', children: [{ type: 'text', text: 'italique' }] },
      { type: 'text', text: ', ' },
      { type: 'code', text: 'code' },
      { type: 'text', text: ' et ' },
      { type: 'link', href: '/stats', external: false, children: [{ type: 'text', text: 'la page' }] },
      { type: 'text', text: '.' },
    ])
  })

  it('keeps markup and unsafe links as plain text', () => {
    expect(parseChangelogInline('<img src=x onerror=alert(1)> [clic](javascript:void)')).toEqual([
      { type: 'text', text: '<img src=x onerror=alert(1)> clic' },
    ])
    expect(parseChangelogInline('2 * 3 * 4 et snake_case_name')).toEqual([{ type: 'text', text: '2 * 3 * 4 et snake_case_name' }])
    expect(safeHref('//evil.example')).toBeNull()
    expect(safeHref('https://junglediff.fr/nuzlol')).toBe('https://junglediff.fr/nuzlol')
  })
})
