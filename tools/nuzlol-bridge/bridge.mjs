#!/usr/bin/env node
// NuzLoL local bridge: lets the JungleDiff NuzLoL page read the League client running on this PC.
//
// A web page cannot reach the client by itself: its API (the LCU) listens on a random port behind a
// password written in a lockfile and a self-signed certificate. This small server reads it and
// answers two read-only routes on 127.0.0.1 only:
//   GET /status — client state, the game in progress (for live drops) and the last game that ended
//   GET /skins  — the skins the account owns, by champion key
// It sends nothing anywhere: the JungleDiff page relays what it needs to the API through its own
// session. No dependency, Node 18+.

import fs from 'node:fs/promises'
import http from 'node:http'
import https from 'node:https'
import path from 'node:path'
import { execFile } from 'node:child_process'

const VERSION = 1
const PORT = Number(process.env.NUZLOL_BRIDGE_PORT || 47821)
const ORIGINS = new Set((process.env.NUZLOL_ORIGINS || 'https://junglediff.fr,https://www.junglediff.fr,http://localhost:3000,http://127.0.0.1:3000')
  .split(',').map(o => o.trim().replace(/\/$/, '')).filter(Boolean))
const HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`])
const LEAGUE_PATH = process.env.LEAGUE_PATH || ''

const DEFAULT_LOCKFILES = [
  'C:\\Riot Games\\League of Legends\\lockfile',
  'D:\\Riot Games\\League of Legends\\lockfile',
  'C:\\Program Files\\Riot Games\\League of Legends\\lockfile',
  '/Applications/League of Legends.app/Contents/LoL/lockfile',
]

// Riot's local certificate is self-signed: only ever used against 127.0.0.1.
const agent = new https.Agent({ rejectUnauthorized: false, keepAlive: true })

function request({ port, pathname, auth, timeout = 4000 }) {
  return new Promise((resolve) => {
    const headers = { Accept: 'application/json' }
    if (auth) headers.Authorization = `Basic ${Buffer.from(auth).toString('base64')}`
    const req = https.request({ host: '127.0.0.1', port, path: pathname, method: 'GET', agent, headers, timeout }, (res) => {
      let body = ''
      res.setEncoding('utf8')
      res.on('data', (chunk) => { body += chunk })
      res.on('end', () => {
        let data
        try { data = body ? JSON.parse(body) : null } catch { data = body }
        resolve({ ok: res.statusCode < 400, status: res.statusCode, data })
      })
    })
    req.on('timeout', () => req.destroy(new Error('timeout')))
    req.on('error', error => resolve({ ok: false, status: 0, error: error.code || error.message }))
    req.end()
  })
}

function run(cmd, args) {
  return new Promise((resolve) => {
    execFile(cmd, args, { windowsHide: true, timeout: 8000, maxBuffer: 4 * 1024 * 1024 }, (err, stdout) => resolve(err ? '' : String(stdout)))
  })
}

async function findCredentials() {
  const candidates = []
  if (LEAGUE_PATH) candidates.push(/lockfile$/i.test(LEAGUE_PATH) ? LEAGUE_PATH : path.join(LEAGUE_PATH, 'lockfile'))
  candidates.push(...DEFAULT_LOCKFILES)
  for (const file of candidates) {
    try {
      const [, , port, password] = (await fs.readFile(file, 'utf8')).trim().split(':')
      if (port && password) return { port: Number(port), password }
    } catch { /* not installed there */ }
  }
  // Fallback: the LeagueClientUx command line carries the same port and token.
  let out = ''
  if (process.platform === 'win32') {
    out = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      'Get-CimInstance Win32_Process -Filter "name=\'LeagueClientUx.exe\'" | Select-Object -ExpandProperty CommandLine'])
  } else if (process.platform === 'darwin') {
    out = await run('ps', ['-A', '-o', 'args'])
  }
  const port = out.match(/--app-port=(\d+)/)?.[1]
  const token = out.match(/--remoting-auth-token=([\w-]+)/)?.[1]
  return port && token ? { port: Number(port), password: token } : null
}

class Lcu {
  creds = null
  lastLookup = 0

  async ensure() {
    if (this.creds) return true
    if (Date.now() - this.lastLookup < 15000) return false
    this.lastLookup = Date.now()
    this.creds = await findCredentials()
    return !!this.creds
  }

  async get(pathname) {
    if (!this.creds) return null
    const r = await request({ port: this.creds.port, pathname, auth: `riot:${this.creds.password}` })
    if (r.status === 0) {
      this.creds = null
      return null
    }
    return r.ok ? r.data : null
  }
}

/** Owned skins by champion key, base skins left out (same reading as NuzLoL's `parseOwnedSkins`). */
function parseOwnedSkins(data) {
  if (!Array.isArray(data)) return null
  const out = {}
  for (const it of data) {
    const id = Number(it.itemId ?? it.id)
    const owned = it.ownershipType ? it.ownershipType === 'OWNED' : !!it.ownership?.owned
    if (!id || !owned) continue
    const num = id % 1000
    if (!num) continue
    const key = String(Math.floor(id / 1000));
    (out[key] ||= []).push(num)
  }
  return out
}

/** The game in progress as the API's live route reads it: my champion, my kills on each enemy and the skin it wears. */
function parseLive(data, gameId) {
  if (!data?.allPlayers || !gameId) return null
  const idOf = p => String(p.rawChampionName || '').replace('game_character_displayname_', '') || null
  const names = p => [p.riotId, p.riotIdGameName, p.summonerName].filter(Boolean).map(n => String(n).toLowerCase())
  const meNames = names(data.activePlayer || {})
  const players = data.allPlayers.map(p => ({ id: idOf(p), team: p.team, names: names(p), skinNum: Number(p.skinID) || 0 }))
  const me = players.find(p => p.names.some(n => meNames.includes(n)))
  if (!me?.id) return null
  const kills = (data.events?.Events || []).filter(e => e.EventName === 'ChampionKill')
  const enemies = players.filter(p => p.team !== me.team && p.id).map(p => ({
    championId: p.id,
    skinNum: p.skinNum,
    killsByMe: kills.filter(k => me.names.includes(String(k.KillerName || '').toLowerCase()) && p.names.includes(String(k.VictimName || '').toLowerCase())).length,
  }))
  return { gameId: String(gameId), championId: me.id, gameTime: Math.round(Number(data.gameData?.gameTime) || 0), enemies }
}

const lcu = new Lcu()
const state = {
  client: 'closed',
  summoner: null,
  phase: null,
  live: null,
  lastEnded: null,
  skins: null,
  ownedSkins: null,
}
let currentGameId = null
let skinsReadFor = null

const IN_GAME = new Set(['InProgress', 'Reconnect'])
const AFTER_GAME = new Set(['WaitingForStats', 'PreEndOfGame', 'EndOfGame'])

async function readSkins(me) {
  const sources = [
    '/lol-inventory/v2/inventory/CHAMPION_SKIN',
    '/lol-inventory/v1/inventory?inventoryTypes=%5B%22CHAMPION_SKIN%22%5D',
    me?.summonerId ? `/lol-champions/v1/inventories/${me.summonerId}/skins-minimal` : null,
  ].filter(Boolean)
  for (const source of sources) {
    const map = parseOwnedSkins(await lcu.get(source))
    if (map && Object.keys(map).length) return map
  }
  return null
}

async function tick() {
  if (!(await lcu.ensure())) {
    state.client = 'closed'
    state.live = null
    return
  }
  const me = await lcu.get('/lol-summoner/v1/current-summoner')
  if (!me) {
    state.client = 'closed'
    state.live = null
    return
  }
  state.client = 'connected'
  const riotId = me.gameName ? `${me.gameName}#${me.tagLine}` : (me.displayName || null)
  state.summoner = { puuid: me.puuid || null, riotId }

  const phase = await lcu.get('/lol-gameflow/v1/gameflow-phase')
  const previous = state.phase
  state.phase = typeof phase === 'string' ? phase : null

  if (IN_GAME.has(state.phase)) {
    const session = await lcu.get('/lol-gameflow/v1/session')
    const queueId = Number(session?.gameData?.queue?.id) || null
    currentGameId = session?.gameData?.gameId ? String(session.gameData.gameId) : currentGameId
    const live = await request({ port: 2999, pathname: '/liveclientdata/allgamedata', timeout: 2500 })
    const parsed = live.ok ? parseLive(live.data, currentGameId) : null
    // The queue lets the API refuse a game of another queue (Flex in a Solo/Duo run…) at once.
    state.live = parsed ? { ...parsed, queueId } : null
  } else {
    state.live = null
    // The game that was running is over: the page asks the API to sync it at once.
    if (currentGameId && (AFTER_GAME.has(state.phase) || (previous && IN_GAME.has(previous)))) {
      state.lastEnded = { gameId: currentGameId, at: Date.now() }
      currentGameId = null
    }
  }

  // Skins: read once per account, then again every 10 minutes outside a game.
  const stale = !state.skins || Date.now() - state.skins.readAt > 10 * 60 * 1000
  if (!IN_GAME.has(state.phase) && (skinsReadFor !== me.puuid || stale)) {
    const skins = await readSkins(me)
    if (skins) {
      const count = Object.values(skins).reduce((n, list) => n + list.length, 0)
      const changed = JSON.stringify(skins) !== JSON.stringify(state.ownedSkins)
      state.ownedSkins = skins
      // `readAt` only moves when the list changes, so the page sends it again only then.
      state.skins = { puuid: me.puuid || null, count, readAt: changed || !state.skins ? Date.now() : state.skins.readAt }
      skinsReadFor = me.puuid
    }
  }
}

async function loop() {
  try {
    await tick()
  } catch (error) {
    console.error('[nuzlol-bridge]', error?.message || error)
  }
  setTimeout(loop, IN_GAME.has(state.phase) ? 3000 : 5000)
}

function send(res, status, body, origin) {
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', Vary: 'Origin' }
  if (origin) headers['Access-Control-Allow-Origin'] = origin
  res.writeHead(status, headers)
  res.end(body === null ? '' : JSON.stringify(body))
}

const server = http.createServer((req, res) => {
  // DNS rebinding guard: only answer requests addressed to the loopback by name.
  if (!HOSTS.has(String(req.headers.host || '').toLowerCase())) return send(res, 421, { message: 'Hôte refusé' })

  const origin = req.headers.origin ? String(req.headers.origin).replace(/\/$/, '') : null
  if (origin && !ORIGINS.has(origin)) return send(res, 403, { message: 'Origine refusée' })

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': origin || '',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      // Chrome's Private Network Access: a public site may call 127.0.0.1 only if it says so.
      'Access-Control-Allow-Private-Network': 'true',
      'Access-Control-Max-Age': '600',
      Vary: 'Origin',
    })
    return res.end()
  }
  if (req.method !== 'GET') return send(res, 405, { message: 'Lecture seule' }, origin)

  const url = new URL(req.url || '/', `http://${req.headers.host}`)
  if (url.pathname === '/status') {
    const status = { ...state }
    delete status.ownedSkins
    return send(res, 200, { version: VERSION, ...status }, origin)
  }
  if (url.pathname === '/skins') {
    return send(res, 200, { puuid: state.skins?.puuid ?? null, skins: state.ownedSkins ?? {} }, origin)
  }
  return send(res, 404, { message: 'Introuvable' }, origin)
})

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Pont NuzLoL prêt sur http://127.0.0.1:${PORT}`)
  console.log(`Sites autorisés : ${[...ORIGINS].join(', ')}`)
  console.log('Laisse cette fenêtre ouverte pendant que tu joues. Ctrl+C pour arrêter.')
  void loop()
})

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') console.error(`Le port ${PORT} est déjà pris : le pont tourne peut-être déjà.`)
  else console.error(error)
  process.exit(1)
})
