#!/usr/bin/env node
// Gathers a release of the desktop app into `release/`: the installers for players (.dmg, -setup.exe),
// the updater packages, and `latest.json`, the manifest the app's updater reads through
// junglediff.fr/api/desktop/update. Run it after `npm run build` on each machine: a run on macOS fills
// the macOS entries, a run on Windows adds Windows to the same manifest when `release/latest.json` is
// there for the same version (copy it over, or `gh release download`). See BUILD.md.
//
//   npm run release:manifest -- [--notes "What changed"] [--base-url https://…/]

import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPOSITORY = 'LeadOn/Jungle-Diff'
const PLATFORMS = ['darwin-aarch64', 'darwin-x86_64', 'windows-x86_64']

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const { version } = JSON.parse(readFileSync(join(root, 'src-tauri', 'tauri.conf.json'), 'utf8'))

const option = (name) => {
  const index = process.argv.indexOf(name)
  return index > 0 ? process.argv[index + 1] : undefined
}
const baseUrl = option('--base-url') ?? `https://github.com/${REPOSITORY}/releases/download/desktop-v${version}/`
const out = join(root, 'release')
const target = (...parts) => join(root, 'src-tauri', 'target', ...parts)

// In order of preference: the first build found fills a platform, a later one never replaces it.
const BUILDS = [
  {
    label: 'macOS universel',
    archive: target('universal-apple-darwin', 'release', 'bundle', 'macos', 'JungleDiff.app.tar.gz'),
    asset: `JungleDiff_${version}_universal.app.tar.gz`,
    installer: target('universal-apple-darwin', 'release', 'bundle', 'dmg', `JungleDiff_${version}_universal.dmg`),
    platforms: ['darwin-aarch64', 'darwin-x86_64'],
  },
  {
    label: 'macOS Apple Silicon',
    archive: target('release', 'bundle', 'macos', 'JungleDiff.app.tar.gz'),
    asset: `JungleDiff_${version}_aarch64.app.tar.gz`,
    installer: target('release', 'bundle', 'dmg', `JungleDiff_${version}_aarch64.dmg`),
    platforms: ['darwin-aarch64'],
  },
  {
    label: 'Windows',
    archive: target('release', 'bundle', 'nsis', `JungleDiff_${version}_x64-setup.exe`),
    asset: `JungleDiff_${version}_x64-setup.exe`,
    // The updater package is the installer itself.
    installer: null,
    platforms: ['windows-x86_64'],
  },
]

/** The version a signature was made for, from its trusted comment (the app refuses any other). */
const signedVersion = (signature) =>
  /version:(\S+)/.exec(Buffer.from(signature, 'base64').toString('utf8'))?.[1] ?? null

mkdirSync(out, { recursive: true })
const manifestPath = join(out, 'latest.json')
const previous = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : null
const kept = previous?.version === version ? previous : null
if (previous && !kept) console.warn(`release/latest.json était pour ${previous.version} : repris de zéro.`)

const platforms = { ...kept?.platforms }
const filled = new Set()
for (const build of BUILDS) {
  if (!existsSync(build.archive) || !existsSync(`${build.archive}.sig`)) continue
  const signature = readFileSync(`${build.archive}.sig`, 'utf8').trim()
  const signedFor = signedVersion(signature)
  if (signedFor !== version) {
    console.warn(`${build.label} : paquet signé pour ${signedFor ?? 'aucune version'}, pas ${version} — ignoré (build à refaire).`)
    continue
  }
  const fresh = build.platforms.filter(platform => !filled.has(platform))
  if (fresh.length === 0) continue
  copyFileSync(build.archive, join(out, build.asset))
  if (build.installer && existsSync(build.installer)) copyFileSync(build.installer, join(out, basename(build.installer)))
  for (const platform of fresh) {
    platforms[platform] = { signature, url: new URL(encodeURIComponent(build.asset), baseUrl).toString() }
    filled.add(platform)
  }
  console.log(`${build.label} : ${fresh.join(', ')}`)
}

if (filled.size === 0) {
  console.error(`Aucun paquet signé pour ${version} : lancer d'abord \`npm run build\` avec TAURI_SIGNING_PRIVATE_KEY.`)
  process.exit(1)
}

const manifest = {
  version,
  notes: option('--notes') ?? kept?.notes ?? `JungleDiff ${version}`,
  pub_date: new Date().toISOString(),
  platforms,
}
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)

const missing = PLATFORMS.filter(platform => !platforms[platform])
console.log(`\n→ release/latest.json (${version})`)
if (missing.length) console.log(`  Pas encore de paquet pour : ${missing.join(', ')}. Ces machines ne verront pas cette mise à jour.`)
