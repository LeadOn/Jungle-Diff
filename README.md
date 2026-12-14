<p align="center">
  <img src="./app/assets/img/JungleDiff_Logo.png" alt="JungleDiff" width="128" />
</p>

<h1 align="center">JungleDiff</h1>

<p align="center">
  <strong>Le tracker League of Legends du crew.</strong><br />
  Ladders, player profiles, game analysis, an AI coach, a Nuzlocke played on real games,
  and a desktop app that reads the League client.
</p>

<p align="center">
  <a href="https://junglediff.fr">junglediff.fr</a> ·
  <a href="https://github.com/LeadOn/Jungle-Diff/releases/latest">Desktop app</a> ·
  <a href="https://val.junglediff.fr">PeekDiff</a> ·
  <a href="https://github.com/LeadOn/GameOn-API">GameOn API</a>
</p>

<p align="center">
  <img alt="Version" src="https://img.shields.io/badge/version-2.11.0-2f6f5e" />
  <img alt="Nuxt" src="https://img.shields.io/badge/Nuxt-4.7-00DC82?logo=nuxt&logoColor=white" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white" />
  <img alt="Tauri" src="https://img.shields.io/badge/Tauri-2-24C8D8?logo=tauri&logoColor=white" />
  <img alt="Keycloak" src="https://img.shields.io/badge/auth-Keycloak-4D4D4D?logo=keycloak&logoColor=white" />
</p>

JungleDiff follows a closed group of League of Legends players, "the crew". It reads their games from
the [GameOn API](https://github.com/LeadOn/GameOn-API), enriches them with Riot's Data Dragon and
CommunityDragon, and shows them in French. There is no public sign-up: an account exists so that a
crew member can edit their own profile and play their own NuzLoL run.

## 🌿 What it does

| | |
| --- | --- |
| **Accueil** `/` | The crew's week in one page: a headline written from the data ("Le crew a lâché 107 LP cette semaine."), the week day by day, who is in game right now, the ladder with its podium and rank scale, the recent games, the player of the week, the month's records and the crew's champions. |
| **Profils** `/summoner/[id]` | A player's hero over their main champion's splash, Solo/Duo and Flex cards, performance KPIs over a period, LP progression with one bar per ranked game, champions, roles, duos and the match history; under each rank the split's peak, the previous split's end and, from Master up, the distance to the next tier's cutoff; the ranked seasons (peak, end and lowest of every split), champion mastery, the title, challenges and honor; a Collection tab (skins and champions owned, read by the desktop app) and a NuzLoL tab listing the player's runs, in progress first. |
| **Parties** `/game/[id]/[playerId]` | One game in five tabs: scoreboards with advanced stats, a film of the game (minimap, gold race, kill feed), performance charts, the AI coach's report and the raw data. LP won or lost, summoner spells and runes on every row; the whole rune page in its unfolded panel, drawn as the League client draws it. |
| **Stats** `/stats` | The crew's all-time records, one award per card, filterable by queue, period and smurfs. |
| **rAImmus** | The AI coach (Rammus + AI): a synthesis of a game, what went well, what to work on and a mark out of ten, generated on demand behind a queue. |
| **NuzLoL** `/nuzlol` | A League Nuzlocke played on the crew's real ranked games: starters, a case-opening wheel, kill drops, fusion eggs, levels, evolutions, a shop and a memorial for the fallen. Its own game-like skin. |
| **Application de bureau** `desktop/` | JungleDiff in its own window for macOS and Windows, reading the League client: the lobby, the queue, the champion select with the crew named, the game in progress and its end, the crew online, owned skins, exact LP, honor and each split's peak, custom games and missed games, relayed to the API with the player's session. |
| **Nouveautés** `/changelog` | The players' changelog of the site and of the desktop app, written PR by PR and shipped with the site; a « Quoi de neuf » dialog shows what changed at the first visit after an update. |
| **Admin** `/admin` | For `gameon_admin` holders: accounts, smurfs, crew membership, match resyncs, custom game imports, LP recomputes, coach regenerations and hand edits of NuzLoL runs. |

The crew search opens from anywhere (⌘K / Ctrl K, "/"), the site has a light and a dark theme, and a
button in the header leads to [PeekDiff](https://val.junglediff.fr), the crew's Valorant twin, which
shares the same sign-in.

## 🧭 Ecosystem

```mermaid
flowchart LR
  subgraph Player
    B[Browser]
    D["JungleDiff desktop app<br/>(Tauri, reads the League client)"]
  end
  B -->|HTTPS| S
  D -->|loads the site| S
  S["JungleDiff site<br/>Nuxt 4 SSR + Nitro"] -->|"/api/gameon proxy,<br/>bearer from httpOnly cookies"| A["GameOn API<br/>.NET 10"]
  S -->|OIDC, server-side| K[Keycloak]
  A --> R[Riot Games API]
  A --> DB[(SQL Server)]
  P["PeekDiff<br/>(Valorant)"] --> A
  P -. same realm .- K
  D -. "LCU on 127.0.0.1,<br/>Riot's own certificate" .- L[League client]
```

- **The site never talks to an upstream from the browser**: every data call goes through Nitro's
  proxy, which attaches the session's bearer; no token reaches the page.
- **The desktop app never talks to the API**: its native side reads the League client and queues
  what it finds; the page relays it with its own session.
- **The API does the work**: Riot synchronisation, LP attribution, the coach's queue and NuzLoL's
  rule engine all run there. The site renders.

## 🚀 Technology Stack

- **Framework:** Nuxt 4.7.1 (SSR enabled, `app/` structure, Nitro server routes under `server/`)
- **Language:** TypeScript (strict mode, no `any`)
- **Styling:** Tailwind CSS v4 driven by the Canopée design system (`docs/canopee/`), plus NuzLoL's
  own scoped skin
- **State:** Pinia (setup stores)
- **Auth:** Keycloak OIDC, implemented server-side in Nitro — no OIDC library ships to the browser
- **Assets:** `@nuxt/fonts` (self-hosted Archivo / Geist Mono; Barlow Condensed and Inter for
  NuzLoL), `@nuxt/icon` (lucide)
- **Charts:** `chart.js` + `vue-chartjs`
- **Desktop app:** Tauri 2, Rust (tokio, reqwest over rustls), WKWebView on macOS and WebView2 on
  Windows
- **Tests:** Vitest for the pure helpers (`tests/unit`), Playwright end to end, `cargo test` for the desktop app's pure logic

## 📂 Architecture

### Application (`app/`)

- `app/pages/` — page components and data orchestration via `useAsyncData`.
- `app/components/` — reusable components, split into `ui/`, `home/`, `lol/`, `admin/`, `nuzlol/` and `desktop/` domains.
  The default layout mounts `ui/AppHeader`, `ui/AppBottomNav` (phones) and `lol/LolPlayerPalette`
  (crew search) once; `app/layouts/admin.vue` is the admin space's own chrome. The header carries a
  button with PeekDiff's logo to the crew's Valorant twin, from `sm:` up; on phones a "PeekDiff ↗"
  link in the footer replaces it. The admin header has neither. The default layout also mounts
  `changelog/ChangelogNews` (« Quoi de neuf ») and links `/changelog` from the footer.
- `app/composables/` — reusable logic, including API client injection.
- `app/stores/` — Pinia stores. `usePatchStore` is a read-only view over `useLolStore.versions`, so
  there is exactly one Data Dragon version list per request. `useAdminStore` holds the admin space's
  account list, its in-flight actions, its toasts and the coach requests it follows.
- `app/lib/api/` — typed HTTP services. Every call carries a 120 s timeout, retries once on reads
  only (never on writes), maps failures to `AppError`, and encodes path segments. The ceiling is wide
  because the API is slow on its aggregates; it has to stay in step with the proxy's own timeout. A
  call can override through `RequestOptions.timeout`; nothing does today.
- `app/utils/async-data.ts` — `cacheOnlyDuringHydration`, a `getCachedData` helper for data that must
  be re-fetched on client navigation instead of being pinned to the first page load.
- `app/utils/theme.ts` — single entry point for reading and applying the theme.
- `app/utils/lol-ladder.ts`, `lol-feed.ts`, `date.ts` — the home page's pure logic: ladder order and
  gaps, one feed card per game, Paris-time day grouping.

### Server (`server/`)

- `server/api/auth/*` — the complete OIDC Authorization Code + PKCE flow: `login`, `callback`,
  `session`, `logout`.
- `server/api/gameon/[...path].ts` — authenticating proxy to the GameOn API. Reads the session
  cookies, attaches the bearer, and bounds reachable paths through an allowlist. One timeout for
  every route (120 s), matching `BaseApiService`. An upstream that never answers yields `502`, one
  that blows the ceiling `504`, so a slow API is not reported as a dead one.
- `server/api/ddragon/versions.get.ts` — Data Dragon versions, cached server-side for an hour with a
  24 h stale window.
- `server/api/ddragon/catalog.get.ts` — one patch of items and runes in French and
  English, with stats and descriptions, for NuzLoL's pickers; only the 20 latest patches, cached a day per version, a week stale.
- `server/api/ddragon/loadout.get.ts` — French names and icons of every rune, rune tree and summoner
  spell, and each tree's rows, from the latest patch (ids do not change between patches), for the game cards and the match
  page; takes no parameter, cached a day, a week stale.
- `server/middleware/security-headers.ts` and `server/plugins/csp.ts` — security headers and the
  per-render CSP nonce.
- `server/middleware/admin-session.ts` — resolves the session of admin page requests so SSR can
  refuse the admin space to anyone but a `gameon_admin` (see Authentication).
- `server/routes/healthz.get.ts` — dependency-free liveness probe for orchestrators.

### Shared (`shared/`)

Contracts used by both Nitro and the app (e.g. `SessionState`), imported via `#shared`, and the
little logic both sides run (`shared/utils/admin-access.ts`: the admin role, the admin path test).

### Desktop app (`desktop/`)

Its own `package.json` (the Tauri CLI) and the Rust crate under `src-tauri/`: `lcu.rs` (finding and
talking to the League client), `watcher.rs` (the client's state, a game's start and end),
`history.rs` (the catch-up on missed games), `client_data.rs` (what `/desktop` browses), `parse.rs`
(pure, tested), `outbox.rs` and `model.rs` (the contract with the page). The capability that lets the
page call it is `src-tauri/capabilities/junglediff-site.json`.

## 📐 Conventions

**Components** — PascalCase files. Nuxt auto-imports everything under `app/components/` with the
directory path as a prefix, de-duplicating overlap: `ui/AppImage.vue` → `<UiAppImage>`,
`lol/ChampionsAside.vue` → `<LolChampionsAside>`, `lol/game/LolGameDetailsPlayer.vue` stays
`<LolGameDetailsPlayer>`. In practice `ui/` components are used through their prefixed name, while
pages import domain components explicitly to keep the short one. Components representing a LoL
entity are prefixed `Lol`; everything under `lol/game/` is prefixed `LolGame`; profile side panels
end in `Aside`.

**Stores** — `app/stores/<domain>.ts` exporting `use<Domain>Store` (`lol.ts` → `useLolStore`).

**Composables** — file named after the function (`useGameOnLol.ts` → `useGameOnLol`).

**Utils** — kebab-case; LoL-domain helpers carry a `lol-` prefix (`lol-tier.ts`, `lol-awards.ts`).
They are auto-importable but the codebase imports them explicitly everywhere — match that.

**Types** — LoL domain types are prefixed `LoL` (`LoLGameDto`); API payload shapes end in `Dto`.
`LeaguePlayer` and `LeagueOfLegendsRank` predate the convention and keep their names.

**Server routes** — `<name>.<method>.ts` (`session.get.ts`, `logout.post.ts`). The method suffix is
what restricts the verb; omitting it accepts every verb. Server utils are imported by relative path
rather than through Nitro's auto-import, so dependencies stay visible.

**Templates** — props and events in kebab-case (`:hero-player`, `@player-selected`), camelCase in
`<script setup>`. ESLint enforces it; `v-model` pairs use `update:<prop>`.

**Design tokens** — the site runs on the **Canopée** design system (specification, mock-ups and
contrast audit in `docs/canopee/`). `app/assets/css/main.css` defines raw OKLCH values on `:root`
and `:root.dark` (`--paper`, `--surface`, `--ink`) and maps them in `@theme` to what Tailwind exposes:
write `bg-surface`, `text-ink-2`, `border-line`, `bg-night` — never a raw colour in a component.
Type roles are utilities (`type-d1`…`type-d3`, `type-title`, `type-label`, `fig` for figures,
`type-mono`), radii run `rounded-1`…`rounded-5` (4 to 18 px), and the primitives under
`app/components/ui/` (`UiButton`, `UiSegmented`, `UiSwitch`, `UiPanel`, `UiStatus`, `UiSkeleton`,
`UiEmptyState`, `UiErrorState`, …) carry them. Gold marks only the #1 and "Vous"; result colours only
what is won or lost; text over splash art sits on a scrim or a night pill, never a text shadow. Tier
colours stay data in `lol-tier.ts`, passed to CSS as an inline `--tier`. The match page's data
colours are tokens: `side-blue` / `side-red` (with `-ink` and `-soft`), `dmg-physical` / `dmg-magic`
/ `dmg-true`, `violet-ink` for the ACE accolade and `picked` for a picked row. **Light is the default
theme** and the `.dark` class switches every raw value; only the `dark:` variant exists. The custom
`rail:` breakpoint (1100px) is declared in rem so Tailwind sorts it after `md:`.

## 🔑 Authentication

Tokens never reach the browser. The OIDC flow runs entirely in Nitro and stores both the access and
refresh tokens in `httpOnly` + `SameSite=Lax` cookies; the client only ever learns _whether_ it is
signed in and as whom.

`offline_access` is requested deliberately — it backs the ~30-day persistent session so returning
visitors, especially on mobile, are not asked to sign in every day. That long-lived refresh token is
safe here precisely because it stays server-side; in a browser-storage design it would be the single
most valuable thing an XSS could steal. Requests that arrive together with the same refresh token (several
tabs, the desktop app's windows) share a single refresh, so a realm that revokes used refresh tokens never
sees one presented twice.

Data calls go to `/api/gameon/...` and the proxy authenticates them. The only direct hits to the
GameOn API are anonymous `<img src>` URLs built from `config.public.gameOnApiUrl`. The proxy accepts
`DELETE` on one route shape only (unlinking a smurf); anywhere else it is a `405`.

Pages are public unless they say otherwise. `definePageMeta({ auth: true })` asks for a session, and
is checked in the browser. `definePageMeta({ admin: true })` asks for the `gameon_admin` realm role
and is checked **during SSR too**: `server/middleware/admin-session.ts` resolves the session of an
admin page request, and the route middleware answers an anonymous visitor with a redirect to sign-in
and a signed-in member without the role with a real `403` — neither ever receives the admin shell.
The path test normalises case and percent-encoding the way the router does, so `/ADMIN` or
`/%61dmin` are guarded like `/admin`. The GameOn API checks the role again on every admin route.

## 🧠 rAImmus, the AI coach

rAImmus — Rammus + AI — is the coach on the match detail page, behind its own tab. He reads the game
and answers with a synthesis, what went well, what to work on, and a mark out of ten.

The name is a **UI skin, nothing more**: the routes stay neutral
(`GET`/`POST /lol/coach/{matchId}/player/{playerId}`) and the report text comes from the model, so
the persona lives only in `LolGameCoachReport.vue`'s French labels.

Five things shape the implementation:

- **Generation is queued, not synchronous.** A report takes ~50 s to write and the model's free tier
  allows 5 requests a minute, so the API serialises the work behind a single consumer. Both routes
  answer immediately: `200` with the report, or `202` with a `LoLCoachQueueStatusDto` carrying the
  position, the queue length and a server-computed estimate. `$fetch` resolves on a `202` like any
  other body, so both client methods return the `LoLCoachResponse` union and every call site
  discriminates through `isCoachQueued`. While queued, the component polls the `GET` every 5 s and
  shows the position and the remaining wait rather than an opaque spinner. `estimatedWaitSeconds` is
  a rolling average of the last ten real generations, so it moves from poll to poll and is rendered
  as it arrives.
- **The `GET`'s first 404 is nominal, a later one is not.** On the initial read it means "nobody has
  asked for this analysis yet" — the state that offers the button — so the handler maps
  `statusCode === 404` onto `null` rather than letting `useAsyncData` treat it as an error. The same
  404 arriving *while polling a queued slot* means the API gave up after five consecutive refusals
  from the model; it stops the poll and shows a failure with its own wording, because otherwise an
  abandoned generation is indistinguishable from the starting state.
- **The `POST` is authenticated, client-side and instant.** It either hands back a cached report or
  takes the slot, and the API deduplicates on `(matchId, playerId)`, so clicking twice returns the
  same position instead of buying a second generation.
- **`noteSur10` is not the rating in the page header.** That one comes from
  `LoLGameParticipantStat.Rating`, computed and reproducible; rAImmus' is editorial and can land
  several points away on the same game. It is rendered as "l'avis de rAImmus", with the distinction
  spelled out next to it.
- **The report keys on the route's `playerId`**, never on the player picked in the Performance tab:
  eight of the ten participants have no GameOn id and would come back 404.

`generatedOn` and `modelName` are shown in the card's footer, alongside a plain statement that the
text was written by an AI.

## 🏔️ NuzLoL

A League Nuzlocke played on the crew's real games: three starters drawn at random, champions captured
by winning capture games (a case-opening wheel) or dropped by the enemies you kill, and a defeat costs
the champion you played. Every crew member runs their own; everyone can read them; the crew
leaderboard ranks each player's best run by its score: one point per game survived, × 1 in Normale,
× 1.5 in Flex, × 2 in Solo/Duo, then × the average elo (Iron 1, 0.5 more per tier, Challenger 5.5; 1 in
Normale, where no elo is readable).

- **Rules of 2026-12-07**: a build is fixed before a champion's first game (a memorised OP.GG build
  shipped with the API, OP.GG's live one if it answers first, at worst the archetype alone) — a game
  without one does not count, and that case cannot arise any more; no position is imposed; a champion
  left 20 games on the PC leaves at the 21st; nicknames only on arrival or on evolving; Rappel at 2000;
  a Lien d’amitié (+3 affinity) in the shop; shiny at 1/1000; another queue never counts, live included.
- **Rules of 2026-12-09 (version 2)** (its summoner spells were set free on 2026-12-13): no more caprice — at affinity 5 a champion rests two games (it
  cannot be played: a game with it does not count) and comes back at 4; a sad champion is counted to
  a sure leave (« Triste 4/10 », in red, gone at 10); the PC has no time limit for now; summoner spells
  are imposed like items (+1 at levels 3, 5 and 8) and so is the whole rune page; inside the desktop
  app an item outside the build must be changed within two minutes or the game earns nothing; the run
  is lost when the team falls (the PC does not count) and won at Challenger (a run started there plays
  on with simulated LP); several runs per player, one played per queue, the others set aside. Runs
  created before keep going on their rules with an « Ancienne version » badge: nothing was reset.
- **Rules of 2026-12-12 (version 3)**: affinity up to 3 (the rest starts there); sad after 6 games at 0
  affinity, then 10 %, 20 % and 50 % of leaving at the 7th, 8th and 9th, gone at the 10th; the drop chance
  grows by 1 % with each kill on the same champion in a game, and in a game played support assists roll
  too. No game carries a double XP or a gold objective any more, for every run: they paid too much, and
  the events to come are being designed. The leaderboard counts a score (above). Runs created before
  keep their own rule values with the « Ancienne version » badge; an admin can change them in their
  Règles tab.
- **Rules of 2026-12-13 (version 4)**: summoner spells are free again, for every run (nothing judges them); a
  resting champion plays as usual, its game counting, when no other team champion can be picked (each resting
  or not owned in League); a new champion starts at 0 affinity (new runs, the admins' saved defaults brought
  up once). The team and the PC keep the order their owner drags them into. Double XP and gold objectives are
  back for every run, rare this time (about one game in ten carries one, three in ten of those a double XP).
- **Trades** (API 8.11.0): from the Équipe tab, offer one of your champions for one of another player's run in
  the same queue, gold on either side; they accept or refuse it (a banner in Aventure tells them), you may cancel
  it. The champion arrives with its level, builds, runes, shiny and nickname, at a new champion's affinity, in
  the skin only when owned. One trade every five games per run. The champion given stays in the run that gave it,
  marked « Échangé avec … » under « Échangés » in Équipe, out of the memorial; a run never gets back a champion it
  ever had, even by trading back.
- **Rune pages** look like the League client's everywhere (match page, NuzLoL's builds, « En game », the
  page pickers): both trees in columns, every rune of each row, the chosen ones lit in their tree's colour,
  the stat shards as icons.
- **Drag and drop** on a run's page (mouse): reorder the team in Aventure, Équipe and En game, bring a PC
  champion onto a free place or send a team member to the PC, drop a PC champion on a team member to prepare
  that swap (still confirmed), and in the shop drop a bag item on a champion to use it. Alt + arrows on a card
  reorder from the keyboard. In the desktop app it needs the next app release (Tauri's drop handler, which
  blocked it on Windows, is now off).
- **A second rune page at level 3**: from rules version 2, a whole page picked like the level 2 change (GameOn
  API 8.13.0), shown in the champion sheet and En game. A game played support keeps its support item whatever
  the build, and support assists roll for drops on the game's position (champion select's when the live client
  does not tell it).
- **Choosing an extra item or a keystone** opens a picker in the champion sheet:
  icons, a search in French or English (« IE », « BotRK » work too), item categories, and the
  stats or description before the choice is fixed.

- **The rules run on the GameOn API** (`lol/nuzlol/...`): the run is a JSON document, the engine is a
  C# port of the original NuzLoL engine, and games are read from the API's own match store as the
  crew's accounts sync. A background job applies new games every 3 minutes. The front renders the
  document and sends actions; it never decides a rule.
- **Pages**: `/nuzlol` (leaderboard, your runs in progress and set aside, new run with its rules, memorial of
  the three latest ended runs, the rest on demand) and
  `/nuzlol/run/[id]` (hero, starter reveal, then Aventure / En game / Équipe / Roue / Mémorial / Boutique /
  Journal / Règles, and a sheet per champion). « En game », for the owner of a run in progress, shows only
  what a champion may take — rune pages and items — for champion select and the game itself;
  inside the app it opens on the champion being played. The Mémorial tab draws the run's fallen champions on
  headstones, like the standalone app.
- **Its own skin**: the NuzLoL pages look like the standalone NuzLoL app, not like Canopée — dark
  panels in both themes, red call-to-action buttons, gold accents, condensed capitals, tall
  loading-screen cards, face-down starters that flip, the case-opening strip's red needle, a holo sheen
  on shinies, headstones in the Mémorial. It is a scoped set of `--nz-*` tokens and `nz-*` utilities in
  `app/assets/css/main.css`, applied by `.nz-skin` (see the instructions' "NuzLoL skin").
- **Fusion eggs**: three eggs, told apart only by who picks the two parents (drawn, one picked, both
  picked). A drawn parent rolls on the case-opening strip; the egg can hatch a champion sharing a
  parent's main position (OP.GG) or region (Riot Universe), once two goals tied to the parents are
  met. Nothing of the draw shows before the strips land. A parent waits 5 games before another egg.
- **Capture games, and nothing else for now** (2026-12-12): all five placement games are capture games,
  then a round opens every 100 LP won. The gold objectives and double XP are no longer drawn (older games
  keep theirs in the Journal). The MVP earns gold (50 by default) and one extra level. The mountain
  announces the next ten games and puts « Prochain round » over the game it should fall on at the pace of
  the latest wins (50 LP left at 20 LP a win: the 4th game ahead).
- **Rest**: a champion at its affinity limit rests for two games that count (played anyway, the game
  does not count), then comes back one point under the limit.
- **Levels**: level 5 changes the six items once (not the runes); level 10 evolves — a skin chosen
  among the player's own and a second life that sends it back to level 1 as it was.
- **Skins**: the wheel's strip rolls through the candidates and the skins the player owns of them
  (about 11 s) — and once every champion never faced is in the run, it draws among every champion
  not in it; a kill drop wears the skin of the champion killed when the player owns it.
- **Team changes**: one every 10 games, won or lost (a "Ticket d’équipe" in the shop adds one).
- **Lenient build check**: item order never matters, components and upgrades count, extra items are
  fine once the build is complete, a support item is ignored unless the player is full items,
  starting items (Doran's, Dark Seal, Cull, a jungle pet) are never judged and a bot laner's quest
  boots count. An item outside the build during the game is only a warning: the game is judged on
  its final items. Pickers only offer Rift items: Data Dragon's copies for other modes (a second
  Locket of the Iron Solari at 2600 gold) are left out, and a run that picked one is mended.
- **The PC is never left** (2026-12-10): a champion there only cools down, one affinity point per game
  that counts, down to 0 and no lower.
- **Playing together**: a game also played by another crew member's run carries an "À N nuzlockers"
  chip in the Journal, with a preview of each run (champion, result, rank, team) and a link to it.
- **Rules are for admins**: only `gameon_admin` holders see and change a run's rules (everyone else plays on the defaults, with no rules UI at all); the API enforces it.
- **Sound**: champion pick lines from CommunityDragon, in French first, and one synthesized chime of
  under half a second with the "Débloqué" popup when a champion joins the run (kill drop or egg) —
  no voice on a drop.
- **Nicknames**: given when the champion arrives — in the starter or wheel reveal, or in the
  "Débloqué" popup of a drop or an egg (now or never) — and again only when it evolves.
- **Reading the League client: through the desktop app.** In a browser, games arrive through the
  API's background job (every 3 min) or "Synchroniser" and every champion wears its base skin. Inside
  the JungleDiff desktop app (below), a finished game is imported at once, owned skins reach the API,
  and the run's owner sees the game in progress (`NuzlolLiveBand`: whether it counts, its event, an
  item outside the build, the drops so far). From app 1.2.0, **in-game overlays** draw over League
  itself: the imposed items (with up to nine extra ones at level 10), a kill drop and an item bought outside the
  build — faint and compact at rest, opened by the mouse, click-through, moved and resized by the player,
  and from app 1.3.0 closed until the next game by the cross of an opened card.
- **Status**: front and API written on 2026-12-07; lint, types and build pass. The run page has been
  rendered against a run built by the real engine (mock upstream): every tab, the champion sheets,
  the egg dialog and the unlock popup. Not yet exercised end
  to end against a deployed API with the migration `Added_Nuzlol` applied.

## 🖥️ Desktop app (`desktop/`)

<img src="./desktop/src-tauri/icons/128x128.png" alt="" width="64" align="right" />

A Tauri 2 app for macOS and Windows, version 1.1.0 released (1.2.0, the in-game overlays, 1.3.0,
their close button and the assists read for support drops, 1.4.0, the champions owned, and 1.5.0, the client
live on `/desktop` with honor and the splits' peaks, written but not released yet): the live site
in its own window, plus a native
side (Rust) that reads the player's League client — which no web page can reach (random port and
password, a certificate signed by Riot's own root, closed CORS). It replaces the Node bridge removed
on 2026-12-07. Building and publishing it: [`desktop/BUILD.md`](./desktop/BUILD.md).

- **The page relays, the app never calls the API**: the native side keeps an outbox (owned skins, a
  finished game, the ranked reading around it, a custom game's history and timeline) that
  `useDesktopClient` drains with the page's own session. The contract is
  `app/lib/types/desktop.ts` (mirrored by `src-tauri/src/model.rs`, versioned by `DESKTOP_PROTOCOL`),
  granted to junglediff.fr only.
- **The connection is visible**: inside the app, a "Client LoL" link in the header (a grey, green or
  pulsing red dot) leads to `/desktop`, which shows the client's state, the signed-in account, what
  waits to be sent and the latest relays with the API's answer.
- **Outside the app, the site asks for it**: a "Télécharger l'app" button in the header, a footer link,
  and on NuzLoL a "Pour la meilleure expérience de jeu" panel under the hero plus a band on the owner's
  live run. `/desktop` is then the download page (`NUXT_PUBLIC_DESKTOP_DOWNLOAD_URL`, the latest GitHub
  release by default: publish the app's release as *Latest*, see `desktop/BUILD.md`).
- **It updates itself**: every six hours (never during a game) it asks the site for the newest
  `desktop-vX.Y.Z` release (`/api/desktop/update`), downloads it in the background, checks it was
  signed by the maintainer's key for that version, and installs it on "Redémarrer et mettre à jour"
  on `/desktop` or when the app quits.
- **Missed games are caught up**: every 10 minutes (and on demand from `/desktop`) the app reads the
  client's last 20 games and queues those not handed over yet, so a game played with the app closed
  still reaches JungleDiff and the NuzLoL run.
- **In-game overlays (1.2.0)**: three small transparent windows over the game, each loading the site's
  `/overlay/{kind}` — the imposed items (the six, the extra ones the champion's levels unlocked and the
  level-8 build; runes stay out), a kill drop, an item outside the build. They show only during a NuzLoL game that
  counts (the drop and the item only when there is one), compact and faint at rest (opacity set on `/desktop`),
  whole while the mouse rests on them. They let every click through to League: the app follows the mouse
  itself (reading only), and a left click on one already opened by the mouse makes it movable and resizable until the cursor leaves it,
  then gives the focus back to the game. From 1.3.0 an opened card has a cross: a click on it hides that
  overlay until the next game (`/desktop` shows it again). `/desktop` turns them on or off and places all three at once
  (« Disposer les overlays »); the app remembers where they sit. League must run « Sans bordure ». One poll of `POST lol/nuzlol/me/live` in the main window feeds them and the live
  band.
- **`/desktop` follows the client** inside the app: a night hero (account, level and XP, state), « Maintenant »
  phase by phase (closed, in the client, the lobby with its positions, the queue and its ready check, the champion
  select with the crew named, the lane opponent, the allied jungler, the bans and the player's mastery, the game
  with its scoreboard, the end of game with the mastery won), four tabs — Compte (ranks with the split's peak and
  the previous split, inactivity, honor, challenges, mastery), Collection (owned skins), Historique (the client's
  latest games, the custom games to import, the catch-up), Application (overlays, outbox, relay log, the
  « Sans bordure » warning) — and a side column: the crew online (League friends who are crew members, matched by
  Riot ID; the rest of the list never leaves the app), tonight's games with the next Solo/Duo's LP stakes, the
  account's NuzLoL runs. Everything beyond the phase and the game in progress needs app 1.5.0; an older app keeps
  the page, each block saying what it lacks.
- **Honor and splits (1.5.0)**: at connection and two minutes after a game, the app reads honor, the split
  running, the split before and each ranked queue's peaks and ends, and queues a `client-profile` item when they
  changed; the page relays it to `POST lol/summoner/client-profile` (API 8.12.0), which keeps them on the profile.
- **API routes it uses** (GameOn-API branch `features/desktop-client`): `POST lol/nuzlol/me/skins`
  (now any of the player's accounts, smurfs included), `POST lol/nuzlol/me/live`,
  `POST lol/match/{id}/import`, and two new ones — `POST lol/match/{id}/client-rank` (exact LP from the
  client, stored apart so a resync never loses it) and `POST lol/match/custom/client` (a custom game
  sent by a player who played it; the first copy is kept unless a later one brings the timeline).
- **Build**: Rust (`rustup`) and `npm ci` in `desktop/`, then `npm run dev` against `nuxt dev`, or
  `npm run build` for the `.dmg` (on a Mac) and the `.exe` installer (on Windows) — the full procedure,
  first launch on an unsigned app included, is [`desktop/BUILD.md`](./desktop/BUILD.md). Players
  install nothing else.
- **Status (2026-12-09)**: runs on macOS against `nuxt dev` and a local API: Keycloak sign-in in the
  window, the client read (account, phase, ranks, skins), skins relayed, the history catch-up queuing
  and relaying custom games without duplicating them. The release `.dmg` and the Windows installer
  build and install; releases `desktop-v1.0.0` and
  `desktop-v1.1.0` carry both. Not yet seen: a full ranked game (live
  band, import, LP reading). The updater was checked end to end on macOS
  (installed from the restart button and at quit, a forged version refused). Still to do: a release workflow, champion select
  advice, a tray icon. **1.2.0 (the overlays) compiles on Windows** and was run as a debug build against
  a mock API: placement, resize, saved places, a game shown in all three overlays, clicks going through
  them, the app quitting with its main window; then over a practice tool game through a test relay (hover
  areas, opacity). Not yet seen over a counting game, nor built on macOS.

## 🛠️ Admin space

`/admin`, from the Claude Design mock-up "JungleDiff Admin v2", reachable from `/settings` by
`gameon_admin` holders only. Five sections; the first four share one account list, read on mount (every account,
crew or not, archived or not) and re-read after every write:

- **Vue d'ensemble** — counters that deep-link into the players filter, the two maintenance jobs the
  API exposes (refresh every crew rank, resync the queue referential), the accounts synced the longest
  ago, and "Pas encore possible": what the mock-up would like and no route allows yet.
- **Joueurs** — every account with its Solo/Duo rank, JungleDiff account and last sync; a Riot refresh
  per row; "Gérer" (nickname, full name, archive, Riot ID, crew membership, smurfs) and "Lier un
  smurf".
- **Parties** — re-synchronise a match from Riot, import a custom game from the JSON the League client
  dumps (`fetch_custom_games_lcu.py` in the API repository; the game and its `.timeline.json` can be
  dropped together), recompute the LP of every ranked game or one account's.
- **rAImmus** — read the state of an analysis, launch it, or regenerate an existing one, then follow
  it until the report lands.
- **NuzLoL** — every run, any status, and an editor for the cases the rules did not foresee: status,
  counters, rank or MMR, shop inventory, and each champion (team or PC, status — « Échangé » included —, level, affinity, rest,
  sadness, skin, imposed items, keystone, rune page, what its levels added), plus the
  whole document as JSON for wheels, eggs, games, journal and rules. Saving replaces the document at
  once (`PUT /lol/nuzlol/admin/runs/{id}`, GameOn API 8.6.0): refused when the run changed since it
  was read, written in the run's journal with the reason given, and the undo point is dropped.

Each action prints the API route it calls. A few API behaviours shape the screens:

- `PATCH /Player` overwrites the whole account (including its Keycloak link) and refuses an empty
  name, so the admin sends the account as read, only when the nickname or full name changed, and
  only offers them on accounts with a Keycloak user.
- Archiving goes through `PATCH /Player/{id}/archived`, which changes that flag alone, for LoL and
  Valorant (PeekDiff archives and edits crew membership on the same fields). Until every deployed
  API has that route, a `404` from it falls back to `PATCH /Player`.
- On `/settings`, `PATCH /Player/me` answers `409` when the Riot ID belongs to another account and
  saves nothing: the page says so, and uploads the profile picture only after a successful save.
- Text fields have the API's column limits (nickname 50, full name 100, Riot name 150, tag 10,
  `app/utils/player-profile.ts`), set as `maxlength` on the fields; beyond them `PATCH /Player/me`,
  `PATCH /Player` and `PATCH /lol/Summoner/{id}/admin` answer `400` with an English sentence
  (`nickname is longer than 50 characters.`), which `/settings` and the account dialog put in French.
  A profile picture over 5 MB is refused before it is sent (the API answers `413`).
- `PATCH /lol/Summoner/{id}` is throttled per account for anyone but `gameon_admin`: within two minutes
  of a refresh it serves the stored data without calling Riot, and does not say so. The profile's
  « Rafraîchir » waits as long after a refresh, per account, remembered in `localStorage`. The crew-wide
  `PATCH /lol/Summoner/ranks` (five minutes) is only called from the admin space, which is not throttled.
- `PATCH /lol/Summoner/{id}/admin` answers `200` even when it changed nothing (unknown Riot ID, or one
  already taken): the screen compares the Riot ID it gets back. It also looks the account up again by
  `keycloakId`, which on an account without one (a smurf) targets another account — so the Riot ID is
  read-only there; unlink and relink instead.
- While a forced regeneration waits, `GET /lol/Coach/...` keeps serving the old report: the screen
  watches `generatedOn` change instead of waiting for a `202`, and gives up after a few estimated
  waits, since an abandoned regeneration leaves no trace.

## 🛡️ Security Posture

- Nonce-based Content Security Policy: `script-src 'self' 'nonce-…'`, `frame-ancestors 'none'`,
  `object-src 'none'`, `base-uri`/`form-action` locked to `'self'`, and `connect-src` restricted to
  our own origin plus the Riot CDNs — so an injected script has nowhere to send stolen data.
  `media-src` allows CommunityDragon for the NuzLoL champion voices.
- `X-Content-Type-Options`, `Referrer-Policy`, `Cross-Origin-Opener-Policy`, `Permissions-Policy`,
  and HSTS when served over TLS.
- Route params are encoded before reaching the API, and the proxy rejects path traversal outright.
- `?redirect=` on the login route accepts internal paths only, closing the open-redirect vector.
- No third-party runtime dependencies: fonts and external favicons are self-hosted, so no visitor
  request leaks to Google.

## ⚙️ Configuration

Copy `.env.example` to `.env`:

| Variable                         | Required | Purpose                                                                   |
| -------------------------------- | -------- | ------------------------------------------------------------------------- |
| `NUXT_PUBLIC_GAME_ON_API_URL`    | yes      | GameOn API base URL (proxy target and image host)                         |
| `NUXT_PUBLIC_KEYCLOAK_AUTHORITY` | yes      | Realm issuer URL                                                          |
| `NUXT_PUBLIC_KEYCLOAK_CLIENT_ID` | yes      | Keycloak client id                                                        |
| `NUXT_PUBLIC_KEYCLOAK_REALM`     | yes      | Realm name                                                                |
| `NUXT_GAME_ON_API_URL`           | no       | Overrides the proxy target server-side; defaults to the public URL        |
| `NUXT_KEYCLOAK_CLIENT_SECRET`    | no       | Only for a confidential Keycloak client; empty means public client + PKCE |
| `NUXT_PUBLIC_PEEK_DIFF_URL`      | no       | Target of the PeekDiff button (default `https://val.junglediff.fr`)       |
| `NUXT_PUBLIC_DESKTOP_DOWNLOAD_URL` | no     | Desktop app download (default: the latest GitHub release)                 |
| `NUXT_DESKTOP_RELEASES_REPO`     | no       | Repository whose `desktop-v*` releases feed the app's updater (default `LeadOn/Jungle-Diff`) |

The Keycloak client must allow `<origin>/api/auth/callback` as a redirect URI.

## 📜 History

| Version | Date | What changed |
| --- | --- | --- |
| 2.11.0 | 2026-12-14 | Needs GameOn API 8.13.0 (deploy it first, no migration). NuzLoL: from rules version 2 the level 3 addition is a whole second rune page (`extraPage`, picked by `NuzlolRunePagePicker`, which refuses a page either build already has), shown in the champion sheet, En game and the admin editor; a game played support keeps its support item whatever the build (the API's); support assists roll for drops on the game's position, champion select's when the live client does not tell it, for that game only. Desktop app (next release, not yet numbered): Tauri's drop handler is off in the main window, which gives NuzLoL's drag and drop back on Windows. |
| 2.10.0 | 2026-12-13 | Needs GameOn API 8.12.0 (deploy it first, with its `Added_LoL_Client_Profile_Data` migration), and desktop app 1.5.0 for the live client. Profile: champion mastery (`MasteryAside`), ranked seasons with each split's peak, end and lowest (`SeasonsAside`), a Collection tab (`LolCollection`), title, challenges and honor in the header, the split's peak and the apex cutoff under each rank card; Data Dragon's champion table served by `/api/ddragon/champions`. `/desktop` redesigned: a hero, « Maintenant » phase by phase (lobby, queue, champion select with the crew named, game with its scoreboard, end of game), four tabs and a side column (crew online, tonight with the LP stakes, NuzLoL runs). Admins correct a split by hand (`AdminSeasonEditor`). Desktop app 1.5.0: lobby, queue, champion select, live scoreboard, end of game, friends online and window mode read; honor and the splits relayed (`client-profile`). |
| 2.9.0 | 2026-12-13 | Needs GameOn API 8.11.0 (deploy it first, with its `Added_NuzlolTrade` migration). NuzLoL rules version 4: summoner spells free, a resting champion playable when no other can be, a new champion at 0 affinity. Trades between two players' runs of the same queue, gold on either side (`NuzlolTrades`, `NuzlolTradeDialog`); the champion given stays in its run as `traded` (« Échangés » in Équipe, out of the memorial, a status in the admin editor). Double XP and gold objectives back, rare. Drag and drop on a run's page (`useNuzlolDrag`): team and PC order, moves, swaps, items. Rune pages drawn as the League client draws them, everywhere (`LolRunePage`, `lol-rune-page.ts`). « Non possédé » on the champion sheet and Aventure's team cards. |
| 2.8.0 | 2026-12-13 | First release written by the players' changelog: « Quoi de neuf » after an update and the « Nouveautés » page, for the site and the desktop app. Settings, the admin account modal and the Riot ID fields stop at the GameOn API's column lengths, and a refused field is named in French; a profile picture over 5 MB is refused before upload; a summoner's « Rafraîchir » waits out the API's 2-minute delay (admins never wait). Every dependency updated to its latest version (Nuxt 4.7.1, Vue 3.5.47, Playwright 1.66, Tailwind 4.3.5…), except TypeScript, kept on 6.0.3; `h3` 1 is now a declared dependency. Desktop app: crates updated (Tauri 2.13.1, reqwest 0.13, sysinfo 0.40, base64 0.23), no new app version. |
| 2.7.5 | 2026-12-12 | Unit tests: Vitest runs on the pure helpers (`npm run test:unit`, 48 tests over NuzLoL's rules display, rune pages, admin diff, picker search, the mountain's pace and the Data Dragon catalogue). NuzLoL fixes: on another run's page, the « Game en cours » band no longer shows the status of the run the game is played for; the mountain keeps its place when a re-read redraws it. Desktop app (still 1.4.0, unreleased): an overlay whose move was cut short by a placement gives its clicks back to the game. |
| 2.7.4 | 2026-12-12 | NuzLoL code quality and accessibility. The run page's tabs are a real tablist (arrow keys), its run menu a plain list of actions, and the mountain is one stop for the Tab key, the arrows walking the trail. The champion sheet and the egg dialog keep the keyboard inside, and Escape closes only the dialog on top. The naming card puts the cursor in its field. A Normale run says « pts », not « LP », in the journal, the memorial and the sheet. An abandoned run reads « Abandonnée » everywhere; a kit set by an admin says so. Helpers the components had copied (item names, spell icons, art fallback, ownership, the rune page being built) live in one place; the wheel and rules tabs are components of their own; the NuzLoL types are split in two and the API's fixed values typed. |
| 2.7.3 | 2026-12-12 | NuzLoL performance. The run page loads the adventure and the team first, the other tabs when opened (its first chunk goes from 181 to 83 kB). The run is held shallow, the mountain is rebuilt only when what it draws changed, and finds the trail's height by binary search. The journal shows 30 games or entries at a time. The pickers' search normalises each option once. The admin editor's change list visits the document once instead of re-serialising it at every level. The Data Dragon catalogue is kept a day by the browser. Outside the desktop app, the browser no longer downloads the live game poll. |
| 2.7.2 | 2026-12-12 | NuzLoL fixes from an audit. The run page's minute re-read no longer puts back a run an action just changed, and no longer wipes the admin's unsaved rules. A page opened while another left keeps the patch data (names, icons). Refusals and the naming card show above an open dialog. A champion voice no longer plays over the next one or after muting. The profile's NuzLoL badges come back after a failed call and stop asking an older API. On the mountain, the ranks passed from Master up name the tier each game reached. The admin editor handles extra items and spells as the level's slots. Desktop app (still 1.4.0, unreleased): overlay windows opened twice at once no longer fail, and `overlays.json` is written atomically. |
| 2.7.1 | 2026-12-12 | NuzLoL: the starter cards say « Possédé » / « Non possédé » once revealed, like the team, the PC and the wheel — the three starters were the one place a new run showed nothing, while the API already knew. |
| 2.7.0 | 2026-12-12 | NuzLoL: the level 2 change of runes picks a whole page, built as the League client builds it (primary tree, keystone and one rune per row, another tree for two runes from two rows, a shard per row) — changing the keystone alone left the old tree's runes under it, a page no one could play. The admin editor builds a champion's page the same way, and a page left incoherent by the old change shows its keystone alone, flagged in the admin. Needs the GameOn API 8.7.0. |
| 2.6.1 | 2026-12-12 | NuzLoL: the mountain keeps the ranks passed, not only the ones ahead — the starting rank before « Départ », then the rank reached between the two games where the division changed (a larger emblem on a new tier, red when a game took it back). |
| 2.6.0 | 2026-12-12 | Admin space: a « NuzLoL » section listing every run and an editor for the cases the rules did not foresee (state, rank, inventory, each champion with its kit, runes and spells picked from Data Dragon, and the raw JSON), saved at once and written in the run's journal. Needs the GameOn API 8.6.0. |
| 2.5.0 | 2026-12-12 | NuzLoL says on the team, the PC and the capture wheel whether the run's account owns each champion in League (« Possédé » / « Non possédé », the wheel's non-owned candidates greyed), from the list desktop app 1.4.0 (not released yet) reads with the skins; the rules form offers the new « non possédé : affinité deux fois moins vite » rule. Needs the GameOn API 8.5.0 with its migration applied. |
| 2.4.0 | 2026-12-12 | Summoner spells and runes on the game cards (home feed and profile history, from a 600 px wide list) and on every scoreboard row of the match page, with the whole rune page (trees, six runes, stat shards) in a row's unfolded panel. The API already returned them; games stored before it kept them (runes 2026-12-07, spells 2026-12-09) and custom games' runes show nothing. A non-numeric or unknown profile id is a real 404 again (Nuxt masked the thrown 404 into a 500 during a production render, and the page answered 200). A match the API fails to serve shows « Partie indisponible » with « Réessayer » instead of a 404. A NuzLoL tab on the profile (`?tab=nuzlol`): the player's runs in progress, set aside and ended, its count of runs in progress on the tab. A « NuzLoL #N » badge on the history's games a run recorded (linked by the API's `GET /lol/nuzlol/games`, API 8.4.0), and on the match page a band saying what the game did to the run, with « Voir la run » opening its journal on that game (`?game=N`). The journal now says capture results in words (« Capture : roue gagnée ») instead of the engine's codes. |
| 2.3.0 | 2026-12-12 | NuzLoL rules version 3, from the players' feedback: affinity up to 3, sad after 6 games at 0 affinity then 10 / 20 / 50 % of leaving before the 10th, the drop chance +1 % per kill on the same champion, assists rolling for drops in a support game, no more double XP or gold objectives (capture games only), « Prochain round » placed on the mountain at the game it should fall on, and a leaderboard by score (games survived × queue × average elo). Runs created before keep their rule values with the « Ancienne version » badge. Desktop app 1.3.0 (not released yet): a cross closes an opened overlay until the next game, and the live read sends assists and the position. Needs the GameOn API 8.3.0. |
| 2.2.1 | 2026-12-12 | Review fixes on 2.2.0: an overlay is picked up only by a click on a card the mouse already opened (a click through a compact card in a fight is the game's alone), an overlay window only navigates within `/overlay/`, concurrent requests share one token refresh (the app's windows loading at once no longer risk clearing the session on a realm that revokes used refresh tokens), the item warning no longer assumes the run's penalty, smoke tests for `/overlay`. The instruction files are now one `AGENTS.md`, imported by `CLAUDE.md`; `sync:rules` is gone. Desktop app still 1.2.0, not released yet. |
| 2.2.0 | 2026-12-10 | NuzLoL: in-game overlays (desktop app 1.2.0: the build, the kill drops and an item outside the build over the game, faint and compact until hovered, moved by a click), an « En game » tab, five capture games to start, rounds every 100 LP, ten games announced on the mountain, PC champions that never leave, a lenient build check (starting items, role quest boots, exclusive item groups), a warning only for an item outside the build, the wheel's « Relâcher » gone, and the hub's memorial cut to the three latest runs. Needs the GameOn API with its `Added_LoLGameParticipantRoleBoundItem` migration. |
| 2.1.0 | 2026-12-09 | NuzLoL rules version 2 (rests, sadness counted to 10, spells and full rune pages imposed, items checked in game, defeat at the team's fall, Challenger as the goal, one run played per queue), and a picker with icons and a French/English search for extra items, keystones and spells. Needs the GameOn API with its `Added_LoLGameParticipantSummonerSpells` migration, and desktop app 1.1.0 for the item check. |
| **2.0.0** | 2026-12-09 | **The desktop app** (`desktop/`, 1.0.0): the site in a native window reading the League client — owned skins for every account (smurfs included), the game in progress, exact LP from the client, custom games, and a catch-up on missed games every 10 minutes. `/desktop` shows the connection and what the client knows; outside the app the site and NuzLoL invite players to download it. Needs GameOn API 8.0.0. |
| 1.11.0 | 2026-12-08 | NuzLoL's game screen: the mountain drawn from League's own art (lobby paintings, rank emblems, jungle camps). |
| 1.10.0 | 2026-12-07 | **NuzLoL**, the Nuzlocke on the crew's real games, its rule engine on the API and its own skin. |
| 1.9.0 | 2026-10-30 | **Canopée**, the v8 design system, on every page (OKLCH palette tuned for WCAG AA in both themes, Archivo's width axis, the `Ui*` primitives, a contrast audit). |
| 1.8.0 | 2026-10-01 | The admin space (`/admin`, refused during SSR to anyone but a `gameon_admin`); dependencies updated. |
| 1.7.0 | 2026-09-25 | Design v7 on the home, profile and match pages; the home on live data (rolling 7-day window, live games, active players); the crew search palette and the dark theme. |
| 1.6.0 | 2026-09-23 | LP per game, on the game cards, the scoreboards and the profile's per-game bars. |
| 1.1 – 1.5 | 2026-09 | Production hardening (server-side OIDC, CSP with nonces, timeouts, real 404s, the Playwright suite and the Docker image), then **rAImmus** and its queue. |
| 1.0.0 | 2026-08-14 | First release: home, profiles and match pages on GameOn API data. |

Today `eslint .` (0 errors, 0 warnings), `vue-tsc --noEmit` and `nuxt build` pass, and no
`MockBadge` is rendered anywhere: every figure on the site comes from the API.

## 🧩 Backend Gaps

**No rate limiting in front of the coach.** The proxy's allowlist bounds paths, not request volume,
and the coach `POST` is the one endpoint where a request costs real money. The API's queue and its
`(matchId, playerId)` deduplication now bound the spend, but only the crew's own authentication
stands in front of the endpoint itself. The API accepts `?force=true` on the `POST` to rewrite a
report, honoured for `gameon_admin` only; the admin space is the one place that sends it.

**The admin Riot ID route can hit the wrong account.** `PATCH /lol/Summoner/{id}/admin` re-reads the
account by `keycloakId`; for an account without one, that matches the first Keycloak-less account in
the database. The admin space works around it (read-only Riot ID on those accounts), but the route
should look the account up by id.

**What the admin space cannot show.** No operations log, no full coach queue (it lives in memory and
drops abandoned tickets), no health or quota figures, no Keycloak user management, no API version, and
accounts without a Riot PUUID are left out of `GET /lol/summoner`.

**No search by name.** The only profile route is `GET /lol/summoner/{id:int}`, so the search palette
resolves nicknames client-side against the crew list (`app/utils/player-search.ts`). That works for a
closed crew but will not scale to arbitrary summoners.

**The home page's weekly figures are ranked-only.** `/lol/Home` counts Solo/Duo and Flex only, so the
page says "parties classées", and the feed filters count ranked games while the feed itself lists
every queue: there is no per-player "all queues over 7 days" figure upstream.

**No crew-wide resync.** The "Synchro" chip re-reads the API. The admin space can ask the API to
refresh every crew *rank* (`PATCH /lol/Summoner/ranks`), but a full re-synchronisation of every account
with Riot would need an endpoint that does not exist (only the per-player `PATCH`).

Everything else is backed by real endpoints. `GameOnClient.getPlayerById(id, period?)` calls
`GET /lol/summoner/{id}?period=AllTime|Week|Month|ThreeMonths|SixMonths` (default `AllTime`) and
returns a `performanceStats` aggregate on `LeaguePlayer` — games/wins/losses, win rate, playtime,
avg KDA, avg CS/min, avg dmg/min, avg vision score, plus `championStats`, `roleStats` and
`duoStats`. It powers `PerformanceKpis.vue` and the Champions / Rôles / Duos side panels alike. **No
`MockBadge` is rendered anywhere in the app.**

## ✅ Checks Before Deploying

There is **no CI pipeline** — delivery is manual, so nothing runs these for you. Run the whole list
before a deploy:

```bash
npm run lint              # must be 0 errors and 0 warnings
npx vue-tsc --noEmit      # must be clean
npm run test:unit         # unit tests (Vitest), type-checked first
npm audit --omit=dev --audit-level=high
npm run build             # required before the e2e suite; it boots .output
npm run test:e2e
npm run changelog:check   # the players' changelog fragments
node docs/canopee/tools/contrast-audit.mjs http://localhost:3000/ http://localhost:3000/stats \
  http://localhost:3000/summoner/<id> http://localhost:3000/game/<matchId>/<playerId>
```

The contrast audit runs against a running server and checks every visible text against WCAG AA at
1440 and 375 px in both themes; it exits 1 on any failure.

`tests/smoke.spec.ts` needs **no upstream and no secrets**: it passes with no GameOn API and no
Keycloak at all, covering the security headers and CSP nonce, the proxy's allowlist and
path-traversal guards, the anonymous session contract, real 404 status codes, and that the home page
still serves a 200 when the API is unreachable. The specs that need live data skip themselves when
`NUXT_PUBLIC_GAME_ON_API_URL` is unset — source `.env` first to exercise those too.

Tests run against the **production build**, never `nuxt dev`: the CSP nonce, SWR route rules and 404
status codes all behave differently under Vite's dev middleware, so testing the dev server would
test something that never ships. A server already listening on the port is reused, stale `.output`
included, so rebuild before a run whose result has to be trusted.

## 📰 Players' changelog and releasing

Every PR that changes something for players adds a fragment, `.changes/<kebab-case>.md` (or
`desktop/.changes/` for the desktop app), in French and written for a player; the format is in
[`.changes/README.md`](.changes/README.md). A change made in the GameOn API that players notice is
written here too, in the front that shows it: the API keeps no changelog. Fragments rather than one
edited file: no merge conflicts, and the text is written when the change is known.

```bash
npm run changelog:check                    # validates every fragment
npm run changelog:check -- --base main     # …and wants the branch to add one (--allow-empty otherwise)
```

**Releasing the site.** `npm version` bumps `package.json`, and its `version` hook then runs
`scripts/changelog.mjs release`: the fragments become the new release at the head of `changelog.json`
(bundled by the site) and `CHANGELOG.md`, and are deleted — all before npm's commit and tag, when
those are not turned off.

```bash
npm version minor --no-git-tag-version                       # or patch, or 2.8.0
CHANGELOG_TITLE="La saison 2" npm version minor --no-git-tag-version
CHANGELOG_ALLOW_EMPTY=1 npm version patch --no-git-tag-version # nothing visible for players
```

In PowerShell, set them first: `$env:CHANGELOG_TITLE = "La saison 2"`. The hook refuses a version
already released, a non-semver one and a release without fragments; it then leaves `package.json`
bumped, so fix the fragments and run `npm run changelog:release`. `npm run --silent changelog:notes`
prints a release's Markdown, e.g. for a GitHub release (there is no CI):

```bash
npm run --silent changelog:notes | gh release create v2.8.0 --notes-file - --latest=false
```

The desktop app has its own changelog under `desktop/`, released with `npm run changelog:release`
from `desktop/` right after its version bump (`desktop/BUILD.md`). The site bundles both, so
« Quoi de neuf » never announces a version that is not online, and the app's only once the player
runs it.

## 🐳 Container

- Node 24 LTS. The previous image pinned 23.6.1 — an odd-numbered release that never had long-term
  support and is now end-of-life.
- `npm ci`, so the image cannot drift to different dependency versions between builds.
- Runs as `USER node`. It previously ran as uid 0, which meant a remote code execution in the app
  would have started with full privileges inside the container.
- `HEALTHCHECK` against `/healthz`. The probe deliberately does **not** call the GameOn API: one
  that did would restart JungleDiff during a backend incident and make the outage worse.
- The runtime image contains only `.output`; Nitro bundles every server dependency, so there is no
  `node_modules` and no package manager in the shipped image.
- **Nothing builds or boots this image automatically.** Build and smoke-test it by hand when the
  Dockerfile changes:

  ```bash
  docker build -t junglediff .
  docker run --rm -p 3000:3000 --env-file .env junglediff
  curl -fsS http://localhost:3000/healthz
  ```

- No `NUXT_PUBLIC_*` value is baked in at build time — every one is read from the environment at
  container start, so a single image is promotable across environments.

## 🤖 AI Instructions

`AGENTS.md`, at the root, is the one instruction file for coding agents: Cursor, Windsurf, Copilot
and Codex read it directly, and `CLAUDE.md` only imports it (`@AGENTS.md`). It holds the rules,
the architecture and the pitfalls; edit it by hand, nothing is generated.

Any major change to the architecture, tech stack, or feature set must be reflected in `AGENTS.md`
and `README.md` together.

## Development

```bash
# Install dependencies
npm install

# Start the dev server
npm run dev

# Type-check, lint, and build
npm run typecheck
npm run lint
npm run build

# Unit tests of the pure helpers (tests/unit, Vitest)
npm run test:unit

# End-to-end tests (needs a server on http://localhost:3000)
npm run test:e2e:install   # once, to fetch the browser
npm run test:e2e
```
