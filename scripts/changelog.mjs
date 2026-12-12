#!/usr/bin/env node
// The players' changelog, for the site and for the desktop app: each has its fragments (`.changes/*.md`, one per
// visible change), a `changelog.json` the site bundles, and a `CHANGELOG.md`. No dependency. See `.changes/README.md`.
//
//   node scripts/changelog.mjs check [--base <ref>] [--allow-empty]
//   node scripts/changelog.mjs release [<version>] [--app site|desktop] [--title "…"] [--allow-empty]
//   node scripts/changelog.mjs notes [<version>] [--app site|desktop]
//
// `check` validates the fragments of both; with `--base`, the branch must add at least one fragment (either app)
// since its merge base with <ref>. `release` defaults to the app's own version (`package.json`, or
// `desktop/package.json`). `--root <dir>` works on another copy of the repository (tests).

import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const KINDS = ['feature', 'improvement', 'fix']
const SECTIONS = { feature: 'Nouveautés', improvement: 'Améliorations', fix: 'Corrections' }
const SCOPE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const SCOPE_MAX = 40
const TEXT_MAX = 1000
const FILE_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*\.md$/
// semver.org's own expression.
const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/

/** Each app's files, relative to the repository's root. */
const APPS = {
  site: { dir: '.', name: 'JungleDiff' },
  desktop: { dir: 'desktop', name: "l'application de bureau JungleDiff" },
}

class UsageError extends Error {}

// --- Arguments ------------------------------------------------------------------------------------

const parseArgs = (argv) => {
  const flags = new Map()
  const positional = []
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (!arg.startsWith('--')) {
      positional.push(arg)
      continue
    }
    const name = arg.slice(2)
    if (name === 'allow-empty') flags.set(name, true)
    else if (['base', 'app', 'title', 'root'].includes(name)) {
      const value = argv[++i]
      if (value === undefined || value.startsWith('--')) throw new UsageError(`--${name} attend une valeur.`)
      flags.set(name, value)
    } else throw new UsageError(`Option inconnue : ${arg}`)
  }
  return { flags, positional }
}

// --- Fragments ------------------------------------------------------------------------------------

/** A fragment's kind, scope and text, or the reasons it is refused. */
const parseFragment = (source) => {
  const errors = []
  const text = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text)
  if (!match) return { errors: ["en-tête manquant : le fichier doit commencer par « --- », les champs, puis « --- »."] }
  const fields = {}
  for (const line of match[1].split('\n')) {
    if (!line.trim()) continue
    const field = /^([a-z]+)\s*:\s*(.*)$/.exec(line.trim())
    if (!field) {
      errors.push(`ligne d'en-tête illisible : « ${line.trim()} » (attendu « champ: valeur »).`)
      continue
    }
    const [, key, raw] = field
    if (key !== 'kind' && key !== 'scope') errors.push(`champ inconnu « ${key} » (seuls kind et scope existent).`)
    else if (key in fields) errors.push(`champ « ${key} » répété.`)
    else fields[key] = raw.trim().replace(/^(["'])(.*)\1$/, '$2')
  }
  const kind = fields.kind
  if (!kind) errors.push(`kind manquant (${KINDS.join(', ')}).`)
  else if (!KINDS.includes(kind)) errors.push(`kind « ${kind} » inconnu (${KINDS.join(', ')}).`)
  const scope = fields.scope ? fields.scope : null
  if ('scope' in fields && !scope) errors.push('scope vide : retirer la ligne, ou donner un slug.')
  else if (scope && (!SCOPE.test(scope) || scope.length > SCOPE_MAX)) {
    errors.push(`scope « ${scope} » invalide : minuscules, chiffres et tirets, ${SCOPE_MAX} caractères au plus.`)
  }
  const body = match[2].trim()
  if (!body) errors.push('texte vide : une à trois phrases pour les joueurs.')
  else if (body.length > TEXT_MAX) errors.push(`texte trop long : ${body.length} caractères, ${TEXT_MAX} au plus.`)
  return errors.length ? { errors } : { entry: { kind, scope, text: body } }
}

const changesDir = (root, app) => join(root, APPS[app].dir, '.changes')

/** Every fragment of an app, in file order, with its parse result. */
const readFragments = (root, app) => {
  const dir = changesDir(root, app)
  if (!existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true })
    .filter(dirent => dirent.isFile() && dirent.name !== 'README.md' && dirent.name !== '.gitkeep')
    .map(dirent => dirent.name)
    .sort()
    .map((name) => {
      const path = join(dir, name)
      if (!FILE_NAME.test(name)) {
        return { path, errors: ['nom invalide : un fichier .md en kebab-case (minuscules, chiffres, tirets).'] }
      }
      return { path, ...parseFragment(readFileSync(path, 'utf8')) }
    })
}

/** Validates an app's fragments; prints the refusals and returns the valid ones (or null on any refusal). */
const validate = (root, app) => {
  const fragments = readFragments(root, app)
  let failed = false
  for (const fragment of fragments) {
    if (!fragment.errors) continue
    failed = true
    console.error(`✗ ${relative(root, fragment.path)}`)
    for (const error of fragment.errors) console.error(`    ${error}`)
  }
  return failed ? null : fragments
}

// --- Releases -------------------------------------------------------------------------------------

const readJson = path => JSON.parse(readFileSync(path, 'utf8'))

const appVersion = (root, app) => readJson(join(root, APPS[app].dir, 'package.json')).version

const changelogPath = (root, app) => join(root, APPS[app].dir, 'changelog.json')
const markdownPath = (root, app) => join(root, APPS[app].dir, 'CHANGELOG.md')

const readChangelog = (root, app) => {
  const path = changelogPath(root, app)
  if (!existsSync(path)) return []
  const data = readJson(path)
  if (!Array.isArray(data)) throw new Error(`${relative(root, path)} n'est pas une liste.`)
  return data
}

/** Features first, then improvements, then fixes; file order within a kind. */
const sortEntries = entries =>
  entries.map((entry, index) => ({ entry, index }))
    .sort((a, b) => KINDS.indexOf(a.entry.kind) - KINDS.indexOf(b.entry.kind) || a.index - b.index)
    .map(({ entry }) => entry)

/** A release as a Markdown section: `## 1.4.0 — 2026-12-12`, then one subsection per kind. */
const releaseMarkdown = (release) => {
  const lines = [`## ${release.version} — ${release.date.slice(0, 10)}`, '']
  if (release.title) lines.push(`**${release.title}**`, '')
  if (release.entries.length === 0) lines.push('Aucun changement visible pour les joueurs.', '')
  for (const kind of KINDS) {
    const entries = release.entries.filter(entry => entry.kind === kind)
    if (entries.length === 0) continue
    lines.push(`### ${SECTIONS[kind]}`, '')
    for (const entry of entries) {
      const [first, ...rest] = entry.text.split('\n')
      lines.push(`- ${entry.scope ? `*${entry.scope}* — ` : ''}${first}`)
      for (const line of rest) lines.push(line ? `  ${line}` : '')
    }
    lines.push('')
  }
  return `${lines.join('\n').trimEnd()}\n`
}

const markdownHeader = app => [
  '# Changelog',
  '',
  `Ce qui change pour les joueurs de ${APPS[app].name}, version par version. Écrit par`,
  "`changelog.mjs release` à partir des fragments de `.changes/` : ne pas le modifier à la main.",
  '',
].join('\n')

/** Puts a section before the first release of a `CHANGELOG.md`, keeping its header. */
const prependMarkdown = (current, section, app) => {
  const text = (current ?? markdownHeader(app)).replace(/\r\n?/g, '\n')
  const first = text.search(/^## /m)
  if (first < 0) return `${text.trimEnd()}\n\n${section}`
  return `${text.slice(0, first)}${section}\n${text.slice(first)}`
}

// --- Git ------------------------------------------------------------------------------------------

const git = (root, ...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()

/** Fragments added since the merge base with `base`: committed, staged, unstaged or untracked. */
const addedFragments = (root, base) => {
  const paths = Object.values(APPS).map(({ dir }) => `${dir === '.' ? '' : `${dir}/`}.changes`)
  let mergeBase
  try {
    mergeBase = git(root, 'merge-base', base, 'HEAD')
  } catch {
    throw new UsageError(`Référence introuvable : ${base}`)
  }
  const tracked = git(root, 'diff', '--name-only', '--diff-filter=A', mergeBase, '--', ...paths)
  const untracked = git(root, 'ls-files', '--others', '--exclude-standard', '--', ...paths)
  return [...tracked.split('\n'), ...untracked.split('\n')]
    .filter(path => path.endsWith('.md') && !path.endsWith('/README.md'))
}

// --- Commands -------------------------------------------------------------------------------------

const check = (root, flags) => {
  let ok = true
  let count = 0
  for (const app of Object.keys(APPS)) {
    const fragments = validate(root, app)
    if (!fragments) ok = false
    else count += fragments.length
  }
  if (!ok) {
    console.error('\nFragments refusés : voir .changes/README.md pour le format.')
    return 1
  }
  if (flags.has('base')) {
    const added = addedFragments(root, flags.get('base'))
    if (added.length === 0 && !flags.get('allow-empty')) {
      console.error(`Aucun fragment ajouté depuis ${flags.get('base')}. Ajouter un fichier dans .changes/ (ou desktop/.changes/),`)
      console.error("ou passer --allow-empty si rien ne change pour les joueurs.")
      return 1
    }
    console.log(`✓ ${count} fragment(s) valide(s), ${added.length} ajouté(s) depuis ${flags.get('base')}.`)
    return 0
  }
  console.log(`✓ ${count} fragment(s) valide(s).`)
  return 0
}

const appOf = (flags) => {
  const app = flags.get('app') ?? 'site'
  if (!(app in APPS)) throw new UsageError(`--app : ${Object.keys(APPS).join(' ou ')}, pas « ${app} ».`)
  return app
}

const release = (root, flags, positional) => {
  const app = appOf(flags)
  const version = positional[0] ?? appVersion(root, app)
  if (!SEMVER.test(version)) throw new UsageError(`« ${version} » n'est pas une version semver (ex. 1.4.0).`)
  const changelog = readChangelog(root, app)
  if (changelog.some(existing => existing.version === version)) {
    throw new UsageError(`${version} est déjà dans ${relative(root, changelogPath(root, app))}.`)
  }
  const fragments = readFragments(root, app)
  if (fragments.length === 0 && !flags.get('allow-empty')) {
    throw new UsageError(`Aucun fragment dans ${relative(root, changesDir(root, app))} : rien à annoncer. --allow-empty pour publier quand même.`)
  }
  if (check(root, new Map()) !== 0) return 1

  const entry = {
    version,
    date: new Date().toISOString(),
    title: flags.get('title') ?? null,
    entries: sortEntries(fragments.map(fragment => fragment.entry)),
  }
  writeFileSync(changelogPath(root, app), `${JSON.stringify([entry, ...changelog], null, 2)}\n`)
  const mdPath = markdownPath(root, app)
  writeFileSync(mdPath, prependMarkdown(existsSync(mdPath) ? readFileSync(mdPath, 'utf8') : null, releaseMarkdown(entry), app))
  for (const fragment of fragments) rmSync(fragment.path)

  console.log(`✓ ${version} : ${entry.entries.length} entrée(s) dans ${relative(root, changelogPath(root, app))} et ${relative(root, mdPath)}, fragments supprimés.`)
  return 0
}

const notes = (root, flags, positional) => {
  const app = appOf(flags)
  const version = positional[0] ?? appVersion(root, app)
  const found = readChangelog(root, app).find(existing => existing.version === version)
  if (!found) throw new UsageError(`${version} n'est pas dans ${relative(root, changelogPath(root, app))}.`)
  process.stdout.write(releaseMarkdown(found))
  return 0
}

const main = () => {
  const [command, ...rest] = process.argv.slice(2)
  const { flags, positional } = parseArgs(rest)
  const root = resolve(flags.get('root') ?? join(dirname(fileURLToPath(import.meta.url)), '..'))
  // npm's `version` hook passes no arguments: these let a bump carry them (`CHANGELOG_TITLE="…" npm version minor`).
  if (process.env.CHANGELOG_ALLOW_EMPTY === '1') flags.set('allow-empty', true)
  if (process.env.CHANGELOG_TITLE && !flags.has('title')) flags.set('title', process.env.CHANGELOG_TITLE)
  switch (command) {
    case 'check': return check(root, flags)
    case 'release': return release(root, flags, positional)
    case 'notes': return notes(root, flags, positional)
    default: throw new UsageError('Commande attendue : check, release ou notes.')
  }
}

try {
  process.exitCode = main()
} catch (error) {
  if (!(error instanceof UsageError)) throw error
  console.error(`changelog : ${error.message}`)
  process.exitCode = 1
}
