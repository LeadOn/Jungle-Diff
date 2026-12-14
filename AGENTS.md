# JungleDiff — instructions for coding agents

JungleDiff is a League of Legends stats tracker for a closed group of players ("the crew"). It reads
match data from the GameOn API (a separate repository), enriches it with Riot's Data Dragon CDN, and
shows ladders, player profiles, per-match analysis, an AI coach and NuzLoL, a Nuzlocke played on the
crew's real games. A Tauri desktop app (`desktop/`) wraps the site and reads the League client.
The interface is French; there is no public sign-up — signing in lets a crew member edit their
profile, play NuzLoL and, for admins, manage the crew.

This file is the only instruction file. `CLAUDE.md` just imports it; Cursor, Windsurf, Copilot and
Codex read `AGENTS.md` directly. Product documentation for humans lives in `README.md`, the desktop
app's build and release procedure in `desktop/BUILD.md` (French), the design system in `docs/canopee/`.

## Non-negotiables

1. **Code and comments in English; everything the user reads in French** (UI labels, rendered error
   messages, `useSeoMeta`).
2. **No token ever reaches the browser.** Every data call goes through Nitro (`/api/gameon/...`).
3. **The NuzLoL rule engine is the API's.** The front renders the run and sends actions; it never
   decides a rule and never rolls a random draw.
4. **No raw colour in a `.vue` file** — tokens only (see Design system).
5. **Never present fabricated data as live.** A value without a backing API field gets
   `app/components/ui/MockBadge.vue` (inside a `relative` parent).
6. **Run the gate** (below) before calling a change done; there is no CI.
7. **Keep this file and `README.md` current** with every feature or technical change.
8. **A change players notice adds a changelog fragment** (`.changes/*.md`, `desktop/.changes/` for the
   app; see Players' changelog), written in French for players. A change made in the GameOn API that
   players notice is written here, in the front that shows it: the API has no changelog.

## Stack

- Nuxt 4 (SSR, `app/` directory, Nitro routes under `server/`), Vue Composition API with
  `<script setup>` only, TypeScript strict (`any` is a lint error), Pinia setup stores.
- Tailwind CSS v4 over a CSS-variable design system (`app/assets/css/main.css`).
- Keycloak OIDC implemented **server-side** in Nitro — no OIDC library ships to the browser.
- `@nuxt/fonts` (self-hosted Archivo and Geist Mono; Barlow Condensed and Inter for NuzLoL only),
  `@nuxt/icon` (lucide), `chart.js` + `vue-chartjs`.
- Playwright (e2e), Vitest (unit tests of the pure helpers), ESLint via `@nuxt/eslint`.
- Desktop app: Tauri 2, Rust (`desktop/src-tauri/`), its own `package.json`.

## Commands and the pre-deploy gate

Delivery is manual and nothing runs these for you. All must pass:

```bash
npm run lint              # 0 errors, 0 warnings
npx vue-tsc --noEmit
npm run test:unit         # type-checks tests/unit, then Vitest
npm audit --omit=dev --audit-level=high
npm run build             # the e2e suite boots .output
npm run test:e2e
npm run changelog:check   # the fragments; `-- --base main` also wants one added (`--allow-empty`)
node docs/canopee/tools/contrast-audit.mjs http://localhost:3000/ http://localhost:3000/stats \
  http://localhost:3000/summoner/<id> http://localhost:3000/game/<matchId>/<playerId>
# when desktop/src-tauri changed:
(cd desktop/src-tauri && cargo test && cargo clippy --all-targets)
```

- Tests target the **production build**, not `nuxt dev` (CSP nonce, SWR rules and real 404s differ
  under Vite). `reuseExistingServer` is on: a server already on the port — and its possibly stale
  `.output` — is reused, so rebuild before a run that must be trusted.
- Unit tests live in `tests/unit/` (`*.test.ts`, Vitest, Node, no Nuxt: `vitest.config.ts` gives the `~` and
  `#shared` aliases). They cover pure helpers only (`app/utils`, `server/utils`); a helper that grows logic gets its
  test there. `vue-tsc` does not read `tests/`: `tests/unit/tsconfig.json` types them. Playwright ignores
  `tests/unit` (`testIgnore`).
- `tests/smoke.spec.ts` needs **no upstream and no secrets**; keep it that way. Specs needing live
  data skip themselves when `NUXT_PUBLIC_GAME_ON_API_URL` is unset (source `.env` to run them).
- The contrast audit checks every visible text against WCAG AA at 1440 and 375 px, both themes,
  through scrims and pills; it exits 1 on any failure.
- Docker: `npm ci`, Node 24 LTS, `USER node`, a HEALTHCHECK on `/healthz`, only `.output` in the
  runtime image. Nothing builds it automatically: verify it by hand when it changes. No
  `NUXT_PUBLIC_*` is baked at build time — all are read at container start; do not reintroduce
  build args for them.
- Versions: the site's is `package.json` (and the changelog table in `README.md`); the desktop app's
  is separate (see Desktop app). Deploy order when a change spans them: **API, then site, then app.**
- Releasing the site: `npm version <x.y.z|minor|patch> --no-git-tag-version` (or without the flag to commit
  and tag). Its `version` hook runs `changelog.mjs release` right after the bump: the fragments become the
  release in `changelog.json` and `CHANGELOG.md`, and are deleted. It refuses a release without a fragment
  (`CHANGELOG_ALLOW_EMPTY=1`, and `CHANGELOG_TITLE="…"` for a title, since the hook takes no argument); a
  refused hook leaves `package.json` bumped — fix, then `npm run changelog:release`. The desktop app's:
  `desktop/BUILD.md`.

## Repository layout

| Path | Holds |
|---|---|
| `app/pages/` | Pages: load data (`useAsyncData`) and own the layout |
| `app/components/ui/` | Generic, domain-free primitives (used as `Ui*`) |
| `app/components/home/`, `lol/`, `lol/game/` | Dashboard, LoL entities, match page |
| `app/components/admin/`, `nuzlol/`, `desktop/` | Admin space (`Admin*`), NuzLoL (`Nuzlol*`), `/desktop` panels (`Desktop*`) |
| `app/components/changelog/` | « Quoi de neuf » and `/changelog` (`Changelog*`) |
| `.changes/`, `changelog.json`, `CHANGELOG.md` | The players' changelog: fragments, then releases (the app's under `desktop/`) |
| `scripts/` | `changelog.mjs` (`check`, `release`, `notes`), no dependency |
| `app/composables/` | Reusable logic, API client injection |
| `app/stores/` | Pinia setup stores |
| `app/lib/api/` | Typed HTTP clients on `BaseApiService` |
| `app/lib/types/` | Domain interfaces, re-exported by `app/lib/types/index.ts` |
| `app/utils/` | Pure helpers |
| `shared/types/`, `shared/utils/` | Used by Nitro and the app (`#shared`, utils imported by explicit path) |
| `server/api/`, `routes/`, `middleware/`, `plugins/`, `utils/` | Nitro |
| `tests/` | Playwright specs; `tests/unit/` Vitest unit tests |
| `desktop/` | The Tauri app |
| `docs/canopee/` | Design system spec, reference mock-ups, contrast audit |

## Conventions

**Naming**
- Components: PascalCase files. Nuxt prefixes by directory (`ui/AppImage.vue` → `<UiAppImage>`).
  `ui/` primitives are used through their prefixed auto-import; pages import domain components
  explicitly and keep their short name. Follow whatever the surrounding file does.
- Domain prefixes: `Lol*` for LoL entities, `LolGame*` under `lol/game/`, `*Aside` for the profile's
  side panels, `Admin*`, `Nuzlol*`, `Desktop*`.
- Stores: `app/stores/<domain>.ts` exporting `use<Domain>Store`. Composables: file named after the
  function.
- Utils: kebab-case, LoL helpers prefixed `lol-` (`lol-tier.ts`); generic ones not (`theme.ts`).
  `app/utils/` is auto-imported but **always imported explicitly** — match that.
- Types: LoL types prefixed `LoL` (`LoLGameDto`), API payloads end in `Dto`. `LeaguePlayer` and
  `LeagueOfLegendsRank` predate the rule and keep their names.
- Server routes `<name>.<method>.ts` (the suffix restricts the verb). Server utils kebab-case,
  imported by **relative path**, not Nitro's auto-import.
- Template props and events kebab-case, camelCase in script; `v-model` pairs use `update:<prop>`.

**Code quality**
- `import type` for type-only imports.
- Tailwind utilities over inline styles; no heavy logic in templates (computed or composables).
- Map failures to `AppError`; ignore deliberate cancellations with `isAbortError`.
- Long-running or filterable views pass an `AbortSignal` so a late answer cannot overwrite newer
  state; every `GameOnClient` method accepts one.
- A `setInterval` poll is cleared in `onBeforeUnmount`, along with `abort()`.

## Architecture

### Data flow

- Browser and SSR talk to Nitro only, never to an upstream directly:
  - `server/api/gameon/[...path].ts` proxies the GameOn API with the session's bearer.
    `ALLOWED_PREFIXES` bounds what the front may reach (widen it deliberately); `DELETE` is allowed
    by exact path shape only (`DELETE_PATHS`, today `lol/summoner/smurfs/{id}`), anything else is a
    `405`.
  - `server/api/ddragon/versions.get.ts`: Riot's version list, cached 1 h with a 24 h stale window.
  - `server/api/ddragon/catalog.get.ts?version=`: NuzLoL's picker catalogue (items and runes in French
    and English, `DdragonCatalog` in `shared/types/`, built by
    `server/utils/ddragon-catalog.ts`), cached a day, one week stale. Only one of the 20 latest
    patches is accepted, else `404`: the route is anonymous, so nothing else may reach the CDN. Rift
    items only — a six-digit id is another mode's copy of a Rift item and is left out. A served catalogue tells the
    browser to keep it a day (`cache-control`); errors are not cached.
  - `server/api/ddragon/loadout.get.ts`: French names and icons of every rune, tree and summoner spell,
    and each tree's rows (`DdragonLoadout`), from the latest patch only — rune and spell ids are stable — so it takes no
    parameter; cached a day, one week stale. Read through `useDdragonLoadout()` (one shared
    `useAsyncData` key, awaited during SSR).
  - `server/api/ddragon/champions.get.ts`: every champion's Data Dragon id, French name and skin names by numeric key
    (`DdragonChampions`, built by `server/utils/ddragon-champions.ts` from the latest `championFull.json`), cached a
    day, one week stale: the API sends ids only (mastery, collection). Read through `useDdragonChampions()`, on the
    client only (lazy, about 100 kB).
  - `server/api/desktop/update.get.ts`: the desktop app's update manifest (see Desktop app).
- The only direct hits on the GameOn API are anonymous `<img src>` URLs built from
  `config.public.gameOnApiUrl`.
- `BaseApiService` (`app/lib/api/`): 120 s timeout, one retry on reads, none on writes, failures as
  `AppError`, path segments through `encodePathSegment`. The proxy's `UPSTREAM_TIMEOUT_MS` is also
  120 s and **the two move together** (the lower one wins). The ceiling is wide on purpose: the API's
  aggregates are slow (`/lol/Stats/global` 65–73 s, `/lol/Home` 7–13 s).
- **Authenticated reads run after mount.** Nuxt's `$fetch` does not forward the browser's cookies on
  an SSR call to `/api/gameon`, so an SSR read reaches the API anonymously. Server-render only what
  is anonymous upstream; `/settings`, the admin space and NuzLoL runs load in `onMounted`.
- Caching: `/` and `/stats` are served through Nitro SWR (60 s); `/settings`, `/admin/**` and
  `/api/auth/**` are `no-store`. Fresh data in the `lol` store (home stats, players, last matches)
  sits behind a 60 s window, and its `useAsyncData` callers pass
  `getCachedData: cacheOnlyDuringHydration` (`app/utils/async-data.ts`) — both halves are required:
  the store window alone never re-runs, forcing the handler alone breaks hydration.
- `usePatchStore` is a read-only view over `useLolStore().versions`: one version list per request.
- A page of recent games is `RECENT_MATCHES_PAGE_SIZE` (6, `app/stores/lol.ts`), shared by the SSR
  preload and the feed's pagination so offsets line up.

### Authentication

- Tokens live in `httpOnly` + `SameSite=Lax` cookies set by Nitro; the browser never reads one.
  `app/stores/auth.ts` holds only `isAuthenticated`, the `SessionUser` and its roles — no
  `getToken()`, ever.
- `offline_access` is requested on purpose: a ~30-day session, safe **because** the refresh token
  stays server-side.
- `resolveAccessToken` (`server/utils/access-token.ts`) refreshes an expired access token. Requests
  that arrive together with the same refresh token share **one** refresh (result kept 30 s): tabs,
  and the desktop app's main window with its overlays loading at once, would otherwise present one
  refresh token several times, which a realm revoking used refresh tokens refuses — clearing the
  session everywhere. It is in-process, so it holds for a single instance.
- Roles come from the session: `authStore.isAdmin` checks the `gameon_admin` realm role (`ADMIN_ROLE`,
  `shared/utils/admin-access.ts`).
- Pages are public by default. `definePageMeta({ auth: true })` requires a session, checked on the
  client only. `admin: true` (implies `auth`) is **also checked during SSR**:
  `server/middleware/admin-session.ts` resolves the session on admin paths (`isAdminPath`, which
  normalises case and percent-encoding like vue-router) into `event.context.sessionUser`, and
  `app/middleware/auth.global.ts` reads it — anonymous → `302` to `/api/auth/login`, signed in without
  the role → a real `403` (`error.vue`, « Accès réservé »). It is Nitro middleware, not an SSR call
  to `/api/auth/session`, because a refresh there rotates the refresh token and a sub-request would
  drop the rotated cookie. The API checks the role on every admin route anyway.
- CSP (`server/utils/csp.ts`): `connect-src` is our origin and the Riot CDNs, `media-src` adds
  CommunityDragon (NuzLoL voices). Inline scripts need the nonce, issued in `server/plugins/csp.ts`
  during the render (not in middleware) so it stays in step with SWR-cached HTML;
  `type="application/json"` blocks need none. The desktop app needs no CSP entry (Tauri IPC, not
  the network).

## Design system

### Canopée (every page but NuzLoL)

Specified in `docs/canopee/` (`DESIGN-SYSTEM.md` in French, `reference/` mock-ups holding exact
values).

- **Tokens**: raw OKLCH values on `:root` and `:root.dark` in `main.css`, mapped in `@theme`
  (`--color-paper`…). Write `bg-surface`, `text-ink-2`, `border-line`; never a hex, `rgb()`, `oklch()`,
  `hsl()` or named colour in a component (`color-mix()` over tokens is fine). Shadows and scrims are
  `@utility` classes (`shadow-card`, `shadow-float`, `shadow-hair`, `bg-overlay`, `bg-scrim-side`,
  `bg-scrim-rise`, `bg-photo-scrim`).
- **Colour roles**: neutrals `paper` (page), `surface` (cards), `sunken`, `raised`, `line` /
  `line-strong`, text `ink` / `ink-2` / `ink-3` (`ink-3` is the lightest text allowed). Brand
  `canopy` (links, selection, light-theme focus), `shell` (logo only). **Gold** only for the ladder's
  #1, « Vous », the mobile search button and the dark-theme focus ring. **Result colours** (`win*`,
  `loss*`) only on what is won or lost. `night` (`bg-night`, `text-on-night*`) is the band that stays
  dark in both themes (footer, tooltips, mobile bar, heroes, pills over art); `ink` is body text and
  flips — `bg-ink text-paper` is the inverted primary button.
- **Data colours**: tier tints (`tierTint`, `TIER_TINTS` in `lol-tier.ts`) are OKLCH data handed to
  CSS through `:style="{ '--tier': tierTint(tier) }"`, read as `var(--tier, var(--tier-none))`; only
  `--on-tier` and `--tier-none` are tokens. The match page's are tokens: sides (`side-blue` /
  `side-red` with `-ink`, `-soft` — a side is not a result), damage types (`dmg-physical`,
  `dmg-magic`, `dmg-true`), ACE (`violet-ink`, `violet-soft`), `picked`. Ratings map to tones through
  `ratingTone` / `ratingToneClass` (`lol-match.ts`).
- **Type**: Archivo (width axis 62–125) and Geist Mono. Roles `type-d1/d2/d3`, `type-title`,
  `type-body`, `type-small`, `type-label`, `fig` (every figure: condensed, tabular), `type-mono`
  (times, durations, patches, Riot tags, ids).
- **Radii**: `rounded-1` 4 px (badges, items), `-2` 6 px (buttons, fields), `-3` 10 px (palette,
  tooltips, bands), `-4` 14 px, `-5` 18 px (cards). A child is never rounder than its parent.
  `rounded-full` only for avatars, number chips, player filter chips and the live dot.
- **Surfaces**: cards `rounded-5 bg-surface shadow-card` with a faint line (`UiPanel`);
  `shadow-float` only for the palette, modals, menus, tooltips.
- **Text over splash art has no halo**: it sits on a scrim or a night pill (`bg-night/80
  text-on-night`), and the element holding the art carries `data-photo` for the contrast audit.
  Splash art appears on the podium, the player of the week, the three heroes (profile, match, NuzLoL
  run), NuzLoL's capture reveal and hub banner — nowhere else.
- **Motion**: 120–200 ms `ease-out`, no spring, no hover lift, no decorative loop. The one
  orchestrated moment is the ladder reordering (620 ms, `ease-glide`, FLIP); the live dot and
  spinners are the only infinite animations. `prefers-reduced-motion` is honoured globally.
- **Primitives** (`app/components/ui/`): `UiButton` (primary / secondary / quiet / gold / night,
  sm / md / lg, `busy`), `UiSegmented`, `UiSwitch`, `UiPlayerChip`, `UiPanel` (`title`,
  `heading-tag`, `title-id`, `meta`, `link-to`), `UiStatus`, `UiSkeleton`, `UiEmptyState`,
  `UiErrorState` (`title`, `description`, `retry-label` or an `actions` slot), `UiStatusDot`, `UiDialog`
  (`size` md / lg, slot gets `titleId`, `data-autofocus` picks the first focus). Domain
  indicators: `LolLpBadge`, `LolFormPills` (oldest game left), `LolRankEmblem`, `LolRunePage` (see Rune pages). The admin space keeps
  `AdminButton` / `AdminSwitch` (a `busy` `AdminButton` is also disabled).
- **Theme**: light by default; `.dark` on `<html>` switches every raw value; `public/theme-init.js`
  applies a stored choice before first paint (`error.vue` loads it too). Read and write the theme
  through `app/utils/theme.ts`, never by testing the class. Only the `dark:` variant exists.
- **Layout**: container queries (`@container` on the parent, `@min-[560px]:` on children) for
  anything living in columns of varying width. The custom breakpoint `rail:` (1100 px, the
  dashboard's side rail) is declared in rem (`68.75rem`): in px Tailwind sorts it before `md:`.

### NuzLoL skin

The NuzLoL pages (`/nuzlol`, `/nuzlol/run/[id]`, the overlays) wear the standalone NuzLoL app's
game-like look, which the players asked for.

- Raw values are the `--nz-*` tokens in `main.css`, identical in both themes (the space stays dark),
  mapped as `nz-*` colours. A new NuzLoL colour is a `--nz-*` token first.
- Each page's root is `nz-skin nz-stage`, full-bleed. `.nz-skin` re-points every Canopée name at the
  NuzLoL palette, so `UiSwitch` or `text-ink` inside it draw dark. A teleported dialog
  (`NuzlolModal`) carries `nz-skin` itself.
- Utilities: type `nz-huge` / `nz-title` / `nz-cond` / `nz-kicker` / `nz-label` / `nz-num` (Barlow
  Condensed, capitals; running text Inter); surfaces `nz-panel`, `nz-panel-gold`, `nz-panel-red`;
  actions `nz-btn` (red), `nz-btn-ghost`, sized by `nz-btn-sm` / `nz-btn-lg`;
  `nz-input`, `nz-chip`, `nz-tag`, `nz-art-fade`, `nz-card-back`, `nz-coin`, `nz-ping`, `nz-holo`,
  `nz-shiny-frame`, `nz-shiny-tag`, `nz-glow-gold` / `nz-glow-red`, `nz-shadow`, `nz-stone-frame`,
  `nz-bar-btn`, `nz-menu-item`, `nz-fade-edges` (a strip fading out at both ends). NuzLoL components use native
  `<button class="nz-btn">`, not `UiButton`. The shiny's sheen and tag are `--nz-holo-*` tokens too.
- Colour roles: **red** is action and danger; **gold** is NuzLoL's accent (wins, levels, shop gold,
  links, captures) — Canopée's gold restrictions do not apply here; **violet-pink** marks a shiny
  and nothing else; green a gain, amber a risk, teal a shared game.
- Motion is the standalone app's, and only here: hover lifts, flipping starters, an overexposed
  capture, a few loops — still stopped by `prefers-reduced-motion`.
- Cards use loading-screen art (`NuzlolPortrait` over `nz-art-fade`), not splash art.
- **The mountain (`NuzlolScene`)**: `nuzlolScene()` (`app/utils/lol-nuzlol-scene.ts`) builds the
  trail as SVG on a 600 px frame — one medallion per game, the weather of recent results, the ranks
  ahead (a stone per division, an emblem per tier), the ranks passed (`pastStone`: the starting rank before
  « DÉPART », then a stone between the two games where the division changed — a larger emblem on a new tier, red
  on a demotion; it replaces the old rank-up crest; from Master up the tier is each game's `rankAfter`, never the
  run's current one, since the absolute LP cannot tell Master, Grandmaster and Challenger apart), and ten steps ahead from `dto.upcoming` (a capture game, a plain step for `null` — a game
  without an event —, question marks without `upcoming`; past games may still carry double XP or an
  objective). The « PROCHAIN ROUND » callout stands over the game the round should fall on at the recent
  pace (`nuzlolWinsToRound`: LP left ÷ the average gain of the last ten wins, then the next game), never
  simply the next one. The component scales it, pans it by drag and wheel, emits `game` on a step. The steps are
  one tab stop (a roving tabindex: the arrows walk the trail), and the scene's SVG ids (`nzs-…`) get the instance's
  `useId()` prefix when the markup is built. It
  rebuilds the markup only when `sceneKey` (the run fields the scene reads, `upcoming`, the patch) changes, so a
  minute's re-read of the same run replaces nothing: **a field `nuzlolScene` starts reading must join
  `sceneKey`**. `trailY` finds its segment by binary search. It
  is a full-bleed, frameless game screen. **Nothing in it is drawn by hand**: the landscape is the
  League client's lobby paintings (`ART`, cross-faded by the stretch in view), tiers are the official
  emblems (`tierEmblemUrl`), jungle camps and Baron are the game's HUD portraits
  (`lol-nuzlol-scene-monsters.ts`); a hand-drawn landscape was rejected — do not bring trees, rocks or
  flags back. Its colours (client navy, hextech gold, weather) live in
  `app/assets/css/nuzlol-scene.css` and those two files, the one exception to the token rule. Every
  API string injected into the SVG goes through `nuzlolPlainText` then `esc()`.

## Pages and features

- **`/` — crew dashboard** (reference `docs/canopee/reference/home/`): status line (last sync, the
  7-day window, the patch); a headline written from the week's data (`headlineParts` in `index.vue`)
  with the page-level « Inclure les smurfs » switch; the week ledger (`WeekBento`, one column per Paris
  day); « En partie maintenant » (`LiveStrip`, `GET /lol/live`); `CrewLadder` (podium, `RankTrack`,
  rows) beside `RecentGames` (feed grouped by Paris day, player filter chips); a rail sticky from
  `rail:` (`PlayerOfTheWeek`, `MonthRecords`, `CrewChampions`). All live data. The reload chip calls
  `useLolStore().invalidateDashboard()` then `refreshNuxtData` on `homeStats`, `players`,
  `lastMatches` — it re-reads the API, it does not ask it to resync with Riot.
- **Crew search** — `LolPlayerPalette`, mounted once by the layout, opened from the header, the
  mobile bar, ⌘K / Ctrl K or "/". Resolves names locally (`filterPlayersByName`,
  `app/utils/player-search.ts`), loading the crew list on first opening if needed.
- **PeekDiff link** (the crew's Valorant twin, `runtimeConfig.public.peekDiffUrl`): a logo button
  before the theme toggle from `sm:`, a « PeekDiff ↗ » link in the footer for phones; not in the admin
  layout. Shared Keycloak realm, silent sign-in on the other side: no auth work needed.
- **`/stats`** — crew records filtered by queue, period, ranked-only and smurfs; one card per award
  in `app/utils/lol-awards.ts`.
- **`/summoner/[id]`** — profile: night hero over the main champion's splash (`LolPlayerHeader`), Solo
  and Flex rank cards, a period-filtered KPI panel, the match history (role and queue filters, days
  with W/L and LP chips) beside a rail: `LpProgressionCard` (sparkline from `GET
  /lol/summoner/{id}/rank`, per-game bars `LpChangesChart` from `.../rank/changes`, one Solo/Flex
  switch), then `SeasonsAside` (Solo/Flex: each ranked season's peak, end and lowest, splits unfolded),
  `ChampionsAside`, `MasteryAside`, `RolesAside`, `DuosAside`. Under each rank card the split's peak, the previous
  split's end and peak, and from Master up the distance to the tier's cutoff (`GET /lol/ranked/apex`, `lol-apex.ts`).
  The header carries the title, challenges (`challengesLabel`) and honor. These (API 8.12.0: `GET
  /lol/summoner/{id}/mastery`, `/seasons`, `/collection`) are read after mount, each quietly: an older API leaves its
  block out. Server-rendered; the crew list loads after mount. Tabs under the rank cards (`LolGameTabs` with a
  `label`, `?tab=nuzlol`, `?tab=collection`): « Parties » (all of the above, kept by `v-show` so the history keeps
  its pages), « Collection » (`LolCollection`, `LolSkinGrid`: the skins and champions the desktop app last read,
  named from Data Dragon) and « NuzLoL » (`NuzlolPlayerRuns`, the
  NuzLoL skin as a stage of its own: runs in progress, set aside, the three latest ended). The runs are
  read after mount from `GET /lol/nuzlol/player/{id}/runs` (anonymous), at once so the tab can say
  « N en cours ». A run belongs to the LoL account it plays on (`run.playerId`), a smurf's included:
  never redirect to the main account.
- **NuzLoL games in the history** — the API links a game to the runs that recorded it (`GET
  /lol/nuzlol/games?matchIds=…&playerId=`, API 8.4.0, anonymous, 50 ids per call): never work it out in the
  front from the runs' documents. `useNuzlolGameLinks` asks for the history's games as they appear (only
  the new ones, the profile's account only) and `nuzlolGameLink` (`app/utils/lol-nuzlol-games.ts`) puts each
  in words; `LolGameCard` draws the « NuzLoL #N » badge, quieter for a refused game. The match page's
  `NuzlolGameBand` asks for its one game without `playerId`: the route player's link, says what the game did
  to the run (`nuzlolGameNotes`, shared with the journal), and the other links as the runs that played it too
  (ally when the `teamId` matches); « Voir la run » opens `/nuzlol/run/{id}?game=N`, the journal on that game.
  An older API answers `404`: no badge, no band.
- **`/game/[id]/[playerId]`** — match: night hero (`LolGameHeader`), `LolGameObjectives`, key moments,
  then tabs in a sticky pill bar — Vue d'ensemble (scoreboards, Mentions spéciales), Film de la partie
  (timeline scrubber driving minimap, gold race, kill feed, charts), Performance, rAImmus, Données
  brutes. « Synchroniser » re-reads match and timeline; only the admin space calls `refreshGame`
  (`POST /lol/match/{id}/update`). Participants are named by Riot ID (`playerRiotName`); the GameOn
  nickname (`playerDisplayName`) only on a scoreboard row's crew chip.
- **Spells and runes** — the participant's `summoner1Id` / `summoner2Id`, `perkKeystone`,
  `perkPrimaryStyle` / `perkSubStyle`, `perkIds` and `statPerkIds`, resolved by `participantLoadout`
  (`app/utils/lol-loadout.ts`) and drawn by `LolGameLoadout` (spells left, keystone over the secondary
  tree right) on `LolGameCard` (from 600 px, `.has-loadout` adds the grid column) and each scoreboard row
  (from `sm:`); the unfolded row draws the whole page as the client does (`participantRunePage`, see Rune pages). Spells read 0 before 2026-12-09 and runes `null`
  before 2026-12-07 or on a custom game: `participantLoadout` returns `null` and nothing is drawn.
- **LP per game** — `LolRankChangeBadge` (« +18 LP », tooltip « Emerald II 27 LP → Emerald II 45 LP »,
  a tier-tinted chevron on promotion) on every scoreboard row; `LolGameCard` draws the same from
  `app/utils/lol-rank-change.ts` (on `lol-tier.ts`).
- **rAImmus**, the AI coach (`LolGameCoachReport`): a UI persona over neutral routes
  `GET`/`POST /lol/coach/{matchId}/player/{playerId}`; the text is the model's, never the front's.
  Five states (not generated, queued, report, abandoned, error), `GET` polled every 5 s while queued;
  the tab is offered only when the route has a usable `playerId`.
- **`/settings`** (`auth: true`) — nickname, full name, Riot ID, avatar (`PATCH /player/me`, then
  `POST /player/pp` only once saved); admins get a link to the admin space.
- **`/admin`** (`admin: true`) — own layout (`app/layouts/admin.vue`, no crew search or mobile bar),
  one store (`useAdminStore`) reading every account once per `archived` value with
  `includeOutOfCrew=true` and re-reading after each write. Child routes: overview (counters,
  maintenance `PATCH /lol/summoner/ranks` and `POST /lol/queue/sync`, stalest accounts, « Pas encore
  possible »); `/admin/players` (filter in `?filter=`, `AdminAccountModal` — with `AdminSeasonEditor`, a split's
  peak and end set by hand, `PUT /lol/ranked/seasons`, never overwritten by the client after —, `AdminLinkSmurfModal`);
  `/admin/games` (resync, custom game import from the client's JSON via `lol-custom-game.ts`, LP
  recompute); `/admin/coach` (read, launch or `?force=true` regenerate, « Demandes de cette
  session »); `/admin/nuzlol` (every run, any status, `GET lol/nuzlol/admin/runs`, API 8.6.0) and
  `/admin/nuzlol/[id]`, the editor for the cases the rules did not foresee: it works on a copy of the run's
  whole document (`cloneRunState`, `app/utils/lol-nuzlol-admin.ts`), forms for the state, rank, shop
  inventory and each champion (`AdminNuzlolChampionEditor`: place, status, level, affinity, kit, rune page,
  level additions, each setting explained from the run's own rules), the raw JSON for the rest, and sends
  it back at once (`PUT`, with the `revision` it read and a reason for the run's journal). Items and keystones
  are picked from Data Dragon (`AdminPickerField`, over NuzLoL's picker options and catalogue), never typed as ids;
  an id the patch does not know shows as « inconnu ». A champion's extra items are slots the level opens,
  a fixed place each with 0 for an empty one (`slots` on `AdminPickerField`): a pick fills the first empty slot, a
  removal empties its own, never shifting the others. From rules version 2 the rune page is built row by row
  (`AdminRunePageField`, see Rune pages under NuzLoL) and written only once whole, the kit's keystone with it; the
  API refuses a changed page League would refuse. The API refuses a document changed meanwhile (409, « Relire la
  run »; `revision` is its fingerprint, not `updatedOn`, which a sync rewrites every few minutes), checks only what keeps the engine able to read it, and drops the undo
  point; the rules of the game are not judged again. Every action prints the API route it calls under it.
- **`/desktop`** — in a browser, the download page (`DesktopDownload`). In the app, « Client LoL »: `DesktopHero`
  (a night band without art: account, level and XP, state, the crew account it matches by Riot ID), `DesktopNowPanel`
  phase by phase (`desktopMoment`: closed, idle, lobby, queue, select — `DesktopChampSelect`, cells named by
  `champSelectView` —, game — `DesktopInGame` —, end), four tabs (`LolGameTabs`, one tab stop, arrows, Home, End):
  `DesktopAccountTab`, `DesktopCollectionTab`, `DesktopHistoryTab` (with `DesktopCustomGames`), `DesktopAppTab`
  (`DesktopOverlayPanel`, outbox, relay log), and a side column: `DesktopCrewOnline` (`crewOnline`), `DesktopTonight`
  (`tonightGames`, `lpStakes` over the latest Solo/Duo rank changes), `DesktopNuzlolCard`. The client is read on
  demand by `useDesktopClientRead` (again after another account signs in and after a game). Helpers in
  `app/utils/desktop.ts`, `desktop-crew.ts`, `lol-lp-stakes.ts`, tested in `tests/unit/desktop.test.ts`; the smoke
  spec drives the page through a fake Tauri bridge (`tests/fixtures/desktop-bridge.ts`). Links to the app's changelog.
- **`/nuzlol`**, **`/nuzlol/run/[id]`**, **`/overlay/[kind]`** — see NuzLoL and Desktop app.
- **`/changelog`** and « Quoi de neuf » — see Players' changelog.

## Players' changelog

Written for players, in French, PR by PR; shipped with the site; no back-end. Two changelogs, one mechanism: the
site's (`.changes/`, `changelog.json`, `CHANGELOG.md`, `package.json`'s version, storage key `junglediff`) and the
desktop app's (the same under `desktop/`, its own version, key `junglediff-desktop`).

- **Fragments**: one `.changes/<kebab-case>.md` per visible change (format in `.changes/README.md`: `kind`
  feature / improvement / fix, optional `scope` slug, 1–3 sentences, ≤ 1,000 characters). A PR may add several or
  none. Fragments rather than a shared file: no merge conflict, and the text is written when the change is known.
- **`scripts/changelog.mjs`** (no dependency; `npm run changelog:check|release|notes`, the same in `desktop/` with
  `--app desktop`): `check` validates both apps' fragments (`--base <ref>`: the branch adds one, `--allow-empty`
  otherwise); `release [version]` refuses a non-semver or existing version and an empty release, runs `check`,
  puts the release at the head of `changelog.json` (entries sorted feature, improvement, fix, then file order;
  `--title`) and `CHANGELOG.md`, and deletes the fragments; `notes [version]` prints a release's Markdown (for
  `gh release create … --notes-file -`; there is no CI). Both files are committed and written only by the script.
- **In the site**: `useChangelog` imports both JSON files statically (`~~/changelog.json`): never serve them from
  `public/`, a cache would split them from the code. The site's version is `runtimeConfig.public.appVersion`, the
  app's the one its status reports (`DesktopStatus.appVersion`, known only inside the app). The pure logic is in
  `app/utils/changelog.ts` (semver precedence, `releasesToAnnounce`: nothing seen → the latest release alone; an
  older version seen → those above it, five at most; never one above the version running; a release without an
  entry is not announced), tested in `tests/unit/changelog.test.ts`.
- **« Quoi de neuf »** (`ChangelogNews`, mounted by the default layout only — not the admin layout, not the
  overlays): after mount, the site's news, then inside the app the app's. Closing it (button, Escape, a click
  outside, « Tout l'historique ») stores the version running in `localStorage['<key>.changelog.lastSeenVersion']`.
  `UiDialog` is the Canopée dialog primitive (focus trapped then given back, `aria-modal`, titled by `titleId`).
- **`/changelog`** (`?app=desktop` for the app's): every release as a card, entries grouped Nouveautés /
  Améliorations / Corrections, scope as a pill. Opening it counts as seeing the version running. The footer's
  « Nouveautés » link carries a dot while something is unseen (after mount only).
- Entry text is simple Markdown parsed by `app/utils/changelog-markdown.ts` and rendered as Vue elements
  (`ChangelogText`): no `v-html`, links only to http(s) or a site path.

## NuzLoL

A League Nuzlocke on the crew's real games, ported from the standalone NuzLoL app. Every crew member
runs their own; anyone can read them. The run is a JSON document from the API (`lol/nuzlol/...`, see
the GameOn API's own instructions); every action is `POST runs/{id}/actions/{action}` and answers the
run plus toasts. Types in `app/lib/types/nuzlol.ts` (the run document) and `nuzlol-api.ts` (what the routes answer
and receive), helpers in `app/utils/lol-nuzlol.ts` (scene, picker, runes, admin and monsters in their own
`lol-nuzlol-*.ts`), components in `app/components/nuzlol/`, shared state (meta, catalogue, toasts) in
`useNuzlolStore`. A helper two components need lives there, never copied: an item's name (`nuzlolItemName`),
whether the whole rune page is imposed (`nuzlolWholeKit`), a rest the API waived (`nuzlolRestWaived`,
`nuzlolRestBlocking`), the team's order (`nuzlolReorder`, `nuzlolShift`, `useNuzlolTeamOrder`), the art fallback
(`nuzlolOnArtError`), ownership in League (`nuzlolOwnsInLeague`), the points' unit (`nuzlolLpUnit`: « pts » on a
Normale run, never a hard-coded « LP »), the rune page being built (`useNuzlolRuneDraft`). Linked from the header and mobile bar with a
« Bêta » chip.

**Pages**
- `/nuzlol`: the crew leaderboard (server-rendered, anonymous upstream; each player's best run by
  `summary.score`, the API's: games survived × queue × average elo, drawn on `NuzlolRunCard`), then after mount the
  viewer's runs in progress, runs set aside (« Reprendre »), the start form (Solo/Duo, Flex, or
  Normale with a virtual MMR rank) and the memorial (three latest ended runs, the rest on demand).
- `/nuzlol/run/[id]`: read after mount (`canEdit` depends on the session), re-read every 60 s (the API
  applies new games every 3 min). A sticky game bar under the site header (`top-[57px]`): logo, run
  pill and menu (all runs, undo, set aside, abandon), tabs, pause, voice, sync, rank — compact up to
  `2xl:` so an admin's eight tabs fit. While the run is in `starter`, the starter reveal; then the
  tabs: Aventure (banners, `NuzlolScene`, team, next round card, journal, eggs), **En game**
  (`NuzlolInGame`, owner of an active or paused run: what a champion may take — rune pages and
  items — the live champion picked on its own, matched on uid *and* champion since uids are
  run-local), Équipe, Roue (`NuzlolWheelTab`), Mémorial (`NuzlolMemorial`), Boutique, Journal, Règles (`NuzlolRulesTab`,
  admins only). The run is a `shallowRef`, always replaced whole, never changed in place. Only Aventure and
  Équipe ship with the page; the other tabs, the champion sheet and the starter reveal are async components. The
  journal draws 30 games or entries at a time (« Voir N de plus »), and grows down to a game the mountain asks for.
- Final choices (extra item, keystone) go through `NuzlolPicker`: search in French or
  English or by initials, Data Dragon categories, a detail panel. Options come from
  `lol-nuzlol-picker.ts` over the meta, enriched by the catalogue (`fetchCatalog()`, on first use). The search
  normalises each option once (a `WeakMap` index): options are never changed after they are built.
- **Drag and drop** (`useNuzlolDrag`, HTML5, mouse only; the owner of an active or paused run): the team's cards
  reorder the team in Aventure, Équipe and En game (`order`, API 8.11.0, free and kept in the undo); in Équipe the
  PC reorders too, a PC card dropped on the team's free space comes in and a team card dropped on the PC goes out
  (`move`), a PC card dropped on a team member opens the swap with both chosen — « Échanger » still confirms it,
  since it spends a team change. A bag item dropped on one of its targets (listed under it in Boutique) is used
  (`use`). Every drag keeps a click or keyboard way: Alt + ← → on a card, the swap mode, a target then
  « Utiliser ». `order` sends the whole list (`run.team` or `run.pc`), never a single move. In the desktop app the
  main window disables Tauri's drop handler (`disable_drag_drop_handler`): on Windows it replaces WebView2's and
  kills every HTML5 drag.

**Model the front must respect** (the API decides; the front only shows)
- Several runs per player, **one played per queue**; starting or resuming (`activate`) parks the
  other (`parked`, after a confirmation). A resumed run ignores games played meanwhile
  (`run.activeSince`).
- **Rules are an admin setting**: only `gameon_admin` edits them (on `/nuzlol` and the Règles tab);
  others never see them. The API enforces it.
- **Engine versions**: runs keep the version they were created under (`run.version`); an older run is
  badged « Ancienne version » (`dto.outdated`) and keeps its rule values. Version 2 adds the team wipe,
  Challenger as a win (`run.won`, `run.simulatedLp` for a run started there), the whole rune page
  (`kit.page`). A version-1 run imposes the keystone only — `NuzlolKit` and `NuzlolInGame` show it that way.
  Summoner spells are free on every run since API 8.11.0 (2026-12-13): the engine no longer records nor judges
  them, and nothing of them is left in the front or the catalogue. Version 3
  (2026-12-12) only lives in rule values (`killDropStep`, `supportAssistDrops`, `leaveChances`, affinity 3,
  sad at 6): they are null on an older run, which keeps playing as before — the form offers them anyway,
  and sends `leaveChances: []` (none), never `null`, once edited. Version 4 (2026-12-13), minor too: a new
  champion starts at 0 affinity (`affinityStart`, 1 before); the API brings an admin's saved defaults up once
  (`rules.revision`, sent back as read by the form).
- **What a game is worth**: `run.nextEvent` is the capture game, a double XP, a gold objective or `null`.
  Double XP and objectives are rare (API 8.11.0: `rules.eventChance` % of the games, `doubleXpShare` % of those
  double XP; the API draws them, deterministically). A wider events system is the user's to design: build none
  unasked. Every placement game is a capture game (`nuzlolNextIsCapture`); `dto.upcoming` announces the next ten
  (`null` for a game without an event). A win is one level, +1 for a double XP, +1 for the MVP.
- **Trades** (API 8.11.0): a champion for a champion between two players' runs in progress in the same queue, gold
  on either side. The owner offers from Équipe (`NuzlolTrades`, `NuzlolTradeDialog`, `GET runs/{id}/trade-partners`,
  `POST runs/{id}/trades`); the other owner accepts or refuses, the one offering cancels (`POST trades/{id}/{answer}`).
  `dto.trades` (owner only) lists pending offers and those answered in the last three days, a pending one with the
  API's `problem` when it cannot be accepted now; `dto.tradeWait` is the games left before the run may trade again
  (`rules.tradeEvery`, 5). The champion keeps everything but its affinity (a new champion's) and its skin unless
  owned; the API checks it all again on acceptance. Aventure shows a banner for an offer received. A champion given
  away stays in the run that gave it, `status: 'traded'` with `tradedOn` and `tradedWith`, in neither `team` nor
  `pc`; an accepted offer's `gives` / `gets` keep it with `place: 'traded'`. It is neither fallen nor gone:
  `nuzlolFallen` (the memorial and its count) leaves it out, Équipe lists it under « Échangés », its portrait and
  sheet say « Échangé avec … » (`nuzlolTradedLine`). A run never gets back a champion it ever had (the API's refusal,
  shown as is): the wheel and the eggs read every champion of the run, the traded ones included. The admin editor
  offers the status and takes the champion out of the team and the PC with it (`nuzlolPlaceForStatus`).
- **Rest and sadness**: at `rules.obedienceLimit` affinity (3 from version 3) a champion rests
  (`restLeft`, drawn locked) — unless no other team champion can be picked, each resting or not owned in
  League: then it plays as usual and its game counts (`championStatus[uid].restWaived`, API 8.11.0; drawn unlocked
  with « Au repos · jouable »); at 0 affinity it gets sad after `neglectAfter` games (6), may leave at each
  game after (`leaveChances`, 10 / 20 / 50 %) and leaves for sure at `leaveAfter` (10)
  (`nuzlolRiskRed`, `nuzlolSadCount`; the risk's `short` and `reason` are the API's). A PC champion never
  leaves: its affinity drops to 0 (`pcLeaveAfter`, `pcIdle` are ignored).
- **Drops**: `killDropChance` on the first takedown of a champion, `killDropStep` more on each next one
  in the game; in a game played support (`UTILITY`) assists roll too, after the kills. The live status
  reads the assists and the position from app 1.3.0 (`assistsByMe`, `position`); when the live client gives no
  position, `useNuzlolLive` sends the one the last champion select assigned (app 1.5.0), for the game that follows
  it only (a later game without a select, the practice tool, never inherits it). It is always the game's position,
  never the kit's role. An older app only shows kill drops during the game, the end of the game reads
  Riot's data.
- **Builds**: always fixed before the first game (memorised OP.GG build or the archetype); level 5
  changes the six items once; level 10 evolves (a second life, `preEvolution`). The build check is
  lenient and the API's: never re-implement it — a game played support keeps its support item whatever the build
  (API 8.13.0). The front never shows the kit's role.
- **Rune pages** are drawn everywhere as the League client draws them, by `LolRunePage` (`app/components/lol/`, on
  the night band so it reads the same in both themes and the NuzLoL skin): the primary tree's column (keystones, then
  a rune per row), the secondary tree's rows, the three shard rows (icons from CommunityDragon's `statmods`), every
  option shown, the chosen ones lit in their tree's colour (`runeTreeTint`, OKLCH data handed as `--tree`, like the
  tier tints) and the others dimmed. The view is built by `runePageView` (`app/utils/lol-rune-page.ts`) from a
  source's trees: `participantRunePage` (Data Dragon's table, its `trees` rows) on the match page,
  `nuzlolKitRunes` (the meta) in `NuzlolKit` and En game. `interactive` makes it the pickers' page. From rules
  version 2 the level 2 change (`keystone`) sends the whole new `page` (API 8.7.0), and so does the level 3 addition
  (`extra-keystone`, API 8.13.0: the champion's `extraPage`, its keystone in `extraKeystone`, shown in the sheet,
  En game and the admin editor; a keystone chosen alone before keeps its keystone card, and its admin field to be
  removed or replaced by a page; the picker refuses a page either build already has, through `taken`, since the
  choice is final and the API does not refuse it), both picked by
  `NuzlolRunePagePicker` the way the client builds one — primary tree, keystone and one rune per row,
  another tree for two runes from two rows (a third pick drops the oldest), one shard per row — from the meta's
  `rows` and `shardRows` (logic in `app/utils/lol-nuzlol-runes.ts`, shared with the admin). It only offers what
  fits; the API's `NuzlolRunePages` judges. A version-1 run still changes and adds a keystone alone. A page whose keystone
  is not the kit's (a keystone changed alone before 8.7.0) is `stale` in `nuzlolKitRunes`: only the keystone shows,
  never another tree's runes under it.
- **Live**: `POST me/live` says whether the game counts, its event, drops so far, an item outside the
  build (`itemWarning`, a warning only: the final items are judged), and the build to follow. A kill
  drop wears the killed champion's skin when owned (only the desktop app knows skins).
- **Eggs**: `NuzlolEggDialog` sends `buy` with `parents`, then rolls one `NuzlolCaseStrip` per parent;
  nothing of the draw shows before the last strip lands, and the `buy` toast naming the parents is
  dropped.
- **Nicknames** are given at arrival only (starter and wheel in their reveal, drop and egg in
  `NuzlolUnlock`; closing without a name sends `rename` with `nickname: null`); afterwards only an
  evolved champion can be renamed.
- **Mates**: `dto.mates` (by `matchId`, optional) lists other crew runs in the same game; the
  journal shows them.
- **Champions owned in League**: only the desktop app knows them (app 1.4.0, read with the skins and sent in
  the same `POST me/skins` as `champions`). `dto.ownedChampions` is the run account's list, `null` while
  unknown, absent from an older API; `nuzlolOwnsInLeague` reads it. `NuzlolOwnedTag` says « Possédé » (green) or
  « Non possédé » (amber) on the starters (each card once revealed), the team, the PC, the champion sheet and the
  wheel (the champion drawn; the possible ones greyed when not owned) — Aventure's compact team only marks a champion not owned, by an icon in its card's top-right corner, nothing while unknown, where `NuzlolOwnedNote` tells the owner once to open the app. An undo's
  answer is built without the owner's context (`ownedChampions: null`, no skins): the run page keeps what it
  knew. The rule `unownedHalfDecay` (new runs from 2026-12-12) halves the affinity lost by a champion not
  owned (`halfDecay` on the champion); the API decides it.
- **Sound**: the champion's pick line from CommunityDragon on a starter, a capture and the sheet;
  one synthesized unlock chime (`useNuzlolVoice().chime`, Web Audio) when a champion joins. The
  toggle is stored in `localStorage` (`jd-nuzlol-voice`).

## Desktop app

`desktop/` — Tauri 2 for macOS and Windows: the live site in its own window plus a native side that
reads the League client, which no page can (random port and password in the `lockfile`, a certificate
signed by Riot's root, closed CORS). It never writes to the client and never calls the API itself.

- **The window loads the live site** (`https://junglediff.fr`; a debug build `http://localhost:3000`,
  steerable by `JUNGLEDIFF_URL`). Navigation stays on the site and Keycloak (`ALLOWED_HOSTS` in
  `lib.rs`); other links, and every `target="_blank"`, open in the system browser **only if
  `http(s)`**.
- **The contract** is `app/lib/types/desktop.ts`, mirrored by `src-tauri/src/model.rs`, versioned by
  `DESKTOP_PROTOCOL`; additions are announced by status fields (`status.update`, `status.overlays`).
  Commands are granted per window by capabilities: `capabilities/junglediff-site.json` (main window,
  junglediff.fr only) and `junglediff-overlay.json` (overlay windows: read state, report hit areas,
  end a placement, move and resize themselves). The page reads Tauri as `window.__TAURI__`
  (`withGlobalTauri`); `useDesktopClient().inApp` is known synchronously, `isDesktop` once the first
  status arrived.
- **The native side reads** (trusting Riot's root only: `certs/riotgames.pem`, `RiotRootVerifier` in
  `lcu.rs`): account and platform, gameflow phase, the game in progress (Live Client Data, with held
  items), owned skins, ranked readings, custom games with timelines. The client is found through
  `RiotClientInstalls.json`, then usual folders, then the `LeagueClientUx` command line. Champion
  keys from 1000 up (another mode) are dropped; `rawChampionName` is read in both its old and new
  forms (`parse::champion_id`).
- **The page relays**: `useDesktopClient` (started by `plugins/desktop.client.ts`, main window only)
  drains the outbox while signed in — skins, with the champions owned from app 1.4.0 → `POST lol/nuzlol/me/skins`; a finished game →
  `POST lol/match/{id}/import` 90 s after its end (retried: match-v5 lags), then a run sync; a ranked
  reading → `POST lol/match/{id}/client-rank`; a custom game → `POST lol/match/custom/client`; from app 1.5.0
  honor and the splits (`client-profile`, season dates sent as ISO) → `POST lol/summoner/client-profile`. An item
  is acknowledged once relayed or refused with a final 4xx; an unknown kind throws so it waits for a
  page that knows it. A drain asked during a drain runs once more after it. Missed games are caught up
  from the client's history (first connection, every 10 min outside games, on demand), remembered in
  `handed-off.json`.
- **From app 1.5.0** the status carries, each optional and `null` outside its phase, `lobby`, `queue`, `champSelect`,
  `liveStats` (read from the same Live Client Data answer as `live`), `endOfGame`, `friends` (every 30 s) and
  `windowMode`; the client data adds the XP, each queue's `decayDays`, `ownedChampionIds`, `games` and `profile`. The
  watcher reads a phase's route only in that phase (every second in queue and select). `client-profile` is queued at
  connection, every 10 min and two minutes after a game, only when it differs from the last one sent for the account.
  Parsers and their tests are in `parse.rs`.
- **The API checks what the client says**: skins only for the player's accounts, a rank reading only
  when it agrees with match-v5, a custom game only if a crew account played it.
- **In-game overlays (app 1.2.0; close button 1.3.0)**: three transparent windows (`overlay-build`, `-drop`, `-item`)
  loading `/overlay/{kind}` (no layout, `html.jd-overlay`, `NuzlolOverlay` with
  `NuzlolOverlayBuild` / `Drop` / `Item`). `useNuzlolLive` (main window only, imported by `plugins/desktop.client.ts`
  only inside the app, so a browser never downloads it) polls `POST me/live` —
  at once on a kill or an item bought (4 s apart at most), every 15 s, every 60 s when the game does
  not count — feeds `NuzlolLiveBand`, and pushes the answer to the app while the game counts
  (`desktop_overlay_push`, `null` after). `overlay.rs` keeps the last push, re-emits it
  (`jd://overlay`), and remembers places, enabled kinds and the idle opacity (`overlays.json`).
  - The windows are always click-through; the app follows the mouse itself (reading only:
    `GetCursorPos` / `GetAsyncKeyState` on Windows, Core Graphics on macOS) against the areas each
    page reports (`desktop_overlay_hit`). Resting on a card (`HOVER_TICKS`) opens it; **a left click
    on an opened card** makes that window movable until the cursor leaves it or a right click, then
    the focus goes back to the game. A click through a compact card is the game's alone. An opened card
    draws a close button astride its corner (only when `state.dismissed` exists, app 1.3.0): the page
    reports its area with the open one (`close`), and a click on it hides that overlay until the next
    `gameId` (`dismissed`), never moving it; a placement shows them all again.
  - Windows open at the first game that shows something (or the first placement) and stay open:
    showing a window could take the focus from League. An overlay window only navigates within
    `/overlay/` (its capability matches the whole site). League must run « Sans bordure »; macOS needs
    `macOSPrivateApi`. Closing the main window quits the app.
  - `DesktopOverlayPanel` on `/desktop`: on/off per overlay, idle opacity, placement of all three
    (« Disposer les overlays » / « Terminer »), reset, « Réafficher » those closed for the game
    (`desktop_overlay_dismiss`, main window only).
- **Updates**: `tauri-plugin-updater`, driven from `updater.rs` only. The app asks
  `/api/desktop/update`, which serves the `latest.json` of the highest published `desktop-vX.Y.Z`
  release (not GitHub's *Latest*, which a site release can take), cached 10 min, `204` when none. A
  package installs only if the maintainer's key signed it **for that version**; never during a game
  or while the outbox holds a rank reading; otherwise at quit. The private key never enters the
  repository.
- **The site invites the app**: « Télécharger l'app » in the header, « Application de bureau » in the
  footer, `NuzlolDesktopCallout` on NuzLoL — all after mount or in `<ClientOnly>`, testing
  `useDesktopClient().inApp`.
- **Versions**: the app's own, the same in `desktop/package.json`, `Cargo.toml`, `Cargo.lock` and
  `tauri.conf.json`. A new app is released only when `src-tauri/` changes; the site needs none.
  Right after the bump, `npm run changelog:release` in `desktop/` writes its players' changelog, which the
  site bundles: deploy the site with it before the app ships.
  Build and release: `desktop/BUILD.md` (Rust, `npm ci` in `desktop/`, `npm run build`,
  `npm run release:manifest`, a `desktop-vX.Y.Z` GitHub release). The icon is rendered from
  `src-tauri/icons/source/icon.html`, never from the PWA icon. Debug builds trace `[desktop] …` on
  stderr and check no update unless `JUNGLEDIFF_UPDATE_URL` is set. Against a local API, turn its
  jobs off (`BACKGROUND_JOBS_DISABLED`, see the API). On Windows, a debug run beside an installed
  JungleDiff needs its own `WEBVIEW2_USER_DATA_FOLDER`: both would share one WebView2 profile, which
  refuses a second browser started with other arguments (`0x8007139F`).

## Pitfalls

Each of these is easy to reintroduce and hard to diagnose.

**Nuxt and Vue**
- `useSeoMeta` must come after the refs it reads (temporal dead zone → unhead crashes on unmount,
  taking hydration down).
- Register lifecycle hooks before any top-level `await`; after it they are silently dropped.
- `createError` inside a `useAsyncData` handler never reaches Nuxt (captured into `error`, response
  stays 200): inspect `error.value` and throw at setup level for a real 404.
- In a production SSR, Nuxt masks a plain `Error` thrown by a `useAsyncData` handler (`AppError`
  included) into a bare 500: its status never reaches `error.value`. Return `null` for "not found" and
  decide the 404 on the data, never on `error.value.statusCode` (`/summoner/[id]` did, and answered 200; `/game` turned an API failure into a 404).
- A component that copies a prop into a `ref` freezes on the first value. Count-ups use
  `useAnimatedNumber(() => value)`, which starts on the real value (the server painted it).
- Entrance animations grow from the server's state through `useEntered()` (false on the server and
  the first client render).
- A misspelt prop on a `Ui*` primitive fails silently (passed through as an HTML attribute, not
  flagged by `vue-tsc`): check its `defineProps`.
- Under `nuxt dev`, the first load of `/` after an edit is the pre-edit SWR render: reload, or add a
  throwaway query string, before chasing hydration mismatches.
- Charts in a `preserveAspectRatio="none"` SVG stretch anything round: hover dots are positioned
  `<span>`s, strokes use `vector-effect="non-scaling-stroke"`.
- Clip path ids are document-wide: build them from `useId()`.
- The gold race keeps one DOM order (rows placed by `top`); re-sorting elements would skip the slide.
- Theme variables resolve on `:root`; moving `.dark` to `<body>` breaks every token. `ink` is body
  text — a dark band is `bg-night`.
- `LolGameCard`'s text column needs its `minmax(0, 1fr)` track and `min-w-0` chain, or `truncate`
  never engages; its container queries need an `@container` around the list.

**API contracts**
- Unknown ids answer `204 No Content`, not 404: an empty success means "not found".
- Match DTOs key on `matchId`; `id` is absent on paginated endpoints.
- Participants outside the crew have a `null` `playerId`: build `/game/<matchId>/<playerId>` links
  from a tracked player's own matches, not from `/lol/match/last`.
- Custom games come from the client with a poorer payload: pings, `consumablesPurchased` and the
  timeline's `championStats` read back as 0 meaning "never recorded" — hide them; guard
  `bestParticipant` on a value strictly above 0.
- Queue ids above 3000 are custom lobbies, named only by `QUEUE_LABELS` (`app/lib/utils/lol.ts`); the
  `queues` fallback needs `fetchQueues()` on the current page.
- Percent-encoded traversal (`%2f`) is the case that reaches the proxy's guard.
- The API's Swagger can lag behind the build: test behaviour, not the schema.
- Front and API ship separately: newer fields are optional and the page degrades without them (a
  missing `windowStart` once made `/` a 500). Deploy the API first.

**Dashboard and crew**
- `/lol/Home` is asked for `window=Last7Days`; everything it returns is ranked-only (« parties
  classées »), and the period chip is built from `windowStart` / `windowEnd`, not the reader's clock.
- Dates are formatted and grouped in `Europe/Paris` (`app/utils/date.ts`), never in server time.
- Anything that depends on the viewer renders after mount on `/` (the page is SWR-cached for
  everyone): « Vous », ranks relative to the viewer, relative times.
- `LiveStrip` is client-only, polls every 60 s, stops on a `404` from an older API; `gameStart: null`
  means the loading screen.
- A day's `netLpChange` of `null` is not 0 (no comparable snapshots): draw nothing.
- `activePlayers` and `topPlayer.player` carry identity only; `mainChampionName` comes from
  `useLolStore().players` (`GET /lol/summoner`).
- **Smurfs**: the predicate is `isSmurf` / `smurfIds` in `app/utils/lol-smurf.ts`, the only copy —
  its extra guards against a self-referencing or zero `primaryPlayerId` are load-bearing.
- **The two « inclure les smurfs » toggles differ on purpose.** Both default to excluding smurfs,
  against the API's default of `true`: the query string carries the opt-in (`includeSmurfs=true`)
  while the client always sends `includeSmurfs=false` upstream. On `/stats` it is an API parameter.
  On `/` it is page state in `index.vue`, re-querying `/lol/Home` and `/lol/Match/last` (which refills
  its page), while `CrewLadder` filters in the browser (`buildLadder`) because
  `useLolStore().fetchPlayers()` must keep every account (smurf badges, main-account links, telling
  crew from outsiders in `buildFeed`).
- A store loader that takes a filter memoizes the filter beside its timestamp
  (`homeStatsIncludeSmurfs`, `lastMatchesIncludeSmurfs`), or a flip inside the 60 s window returns
  the old data. The `useAsyncData` key stays static; `watch: [includeSmurfs]` re-runs it.
- Changing the flag resets `RecentGames`' pagination (`crewExtra`, `crewPage`, a picked smurf), and
  `loadMore` forwards the flag.
- The feed shows one card per game (`buildFeed`, `app/utils/lol-feed.ts`): the first crew member
  (a main first when smurfs are excluded) plus a « +N » chip. « Sans LP » is printed only when true
  (a remake or an unranked queue).
- Crew scoping is already total: `GET /lol/summoner` defaults `includeOutOfCrew` to `false`
  (`getLeaguePlayers` pins it) and `/lol/Stats/global` only holds crew members. Add no `inCrew` filter.

**Profile and match**
- `rankChange` is `null` far more often than not, and `null` is not 0 (0 is a real result with its own
  badge). Compare promotions on `divisionScore`, never on the LP figure; ranks from Master up have no
  division.
- The per-game LP bars keep every game: a `null` change is a grey bar straddling the baseline, left out
  of averages. Solo and Flex are two calls (a merged `limit` would crowd Flex out); both follow the
  page period through `days`.
- Tier names stay English (« Emerald II »), matching rank cards, ladder and charts.
- One game card for the home feed and the profile: `LolGameCard`, fed a `FeedEntry` from `buildFeed`
  (the profile passes its `playerId` and `:show-player="false"`).
- The profile hero's splash is read once (crew list's `mainChampionName`, else the first
  `championStats` captured at setup): it must not change with the period filter.
- The game tabs are `<button role="tab">`: query them by the `tab` role.
- « Rafraîchir » (`PATCH /lol/summoner/{id}`) is throttled by the API per account for anyone but
  `gameon_admin`: within 2 minutes of a refresh it serves the stored data without calling Riot, in the same
  shape. The button waits as long after a refresh (`useRefreshCooldown`, `app/utils/refresh-cooldown.ts`,
  `localStorage['jd-summoner-refreshed']`), the sync chip saying when; not for an admin. The crew-wide
  `PATCH /lol/summoner/ranks` (5 min) is called by the admin space only, which the API does not throttle.

**Coach**
- A first `404` means nobody asked yet (map it to `null` inside the handler); a `404` while polling
  a queued slot means the API gave up — render the two differently.
- Both routes answer at once; a `202` carries `LoLCoachQueueStatusDto` and `$fetch` resolves on it:
  discriminate with `isCoachQueued`. The API deduplicates on `(matchId, playerId)`.
- `estimatedWaitSeconds` moves between polls: show the latest (seconds below ~90 s, else minutes).
- The coach keys on the route's `playerId`, not the Performance tab's selected player.
- `noteSur10` is rAImmus' opinion, not the header's computed rating; say so or omit it.
  `pointsForts` may be empty on purpose: render a sentence.
- A forced regeneration is invisible to `GET` (it keeps returning the old report): the admin space
  tracks `generatedOn` and gives up after `max(3 × estimate, 5 min)`. Never poll the `POST`.
- A `404` on the coach `POST` means the API lacks that match or player — or an old deployment: check
  which API the server proxies (`NUXT_PUBLIC_GAME_ON_API_URL` in the process environment beats `.env`).

**Admin**
- `PATCH /player` overwrites the whole account (`fullName`, `nickname`, `keycloakId`, `archived`):
  always send it as read; it rejects an empty name, so nickname and full name are offered only on
  accounts with a Keycloak user.
- Archiving uses `PATCH /player/{id}/archived?archived=` (shared with PeekDiff); on a `404` from an
  older API, `AdminAccountModal` falls back to `PATCH /player`.
- `PATCH /player/me` answers `409` when the Riot ID is taken and then saves nothing; `/settings`
  uploads the picture only after a successful save.
- Text fields carry the API's column limits as `maxlength` (`app/utils/player-profile.ts`: nickname 50,
  full name 100, Riot name 150, tag 10). A longer or empty one is a `400` whose body is an English sentence
  (`nickname is longer than 50 characters.`, in the error's `details`): `inputRefusalMessage` puts it in
  French; any other sentence is never shown, the caller keeps its own French message. A picture over 5 MB is refused before it is sent (`profilePictureProblem`; upstream a `413`).
- The API writes `keycloakId` only for a `gameon_admin` token and `fullName` only for a signed-in user,
  wherever a player is embedded; otherwise the field is **absent**, not `null` (both optional in the types).
- `PATCH /lol/summoner/{id}/admin` answers `200` even when it changed nothing: compare with
  `sameRiotId`. Never use it on an account without `keycloakId` (an API bug matches another smurf):
  the field is disabled there.
- `GET /lol/summoner` filters `archived` by equality and drops accounts without a PUUID: ask for each
  value.
- Link / unlink refusals are English sentences told apart by `linkSmurfErrorMessage`.
- Resyncing a match the API does not store, or a custom game, is a `500`: the card says so.

**NuzLoL**
- Randomness is the API's (deterministic seeds): the strips and starter cards only show a draw already
  made; filler tiles are the one random decoration.
- A refusal is a French `{ message }` with a 4xx: show it as a toast; a 5xx or network failure gets a
  generic sentence.
- API texts (journal lines, notes, toasts, the sync message, item names) go through
  `nuzlolPlainText`: old journals carry Riot's client markup.
- Undo is offered only when `canUndo` says so (spins, purchases and item uses drop the undo point).
- `me/live` judges the game for the owner's active run of its queue and does not say which: on another run's page,
  `NuzlolLiveBand` gets `elsewhere` (a build naming a champion this run lacks) and shows none of that status.
- `NuzlolScene`'s redraw watcher is `flush: 'pre'`: it reads the track's scroll before the new SVG, which lacks the
  width `layout` gives it, clamps it to the start.
- The run page's quiet re-read (every 60 s) is dropped when an action or a sync started while it waited, or it
  would put back the run the action just changed; a sync waits for the action in flight. The admin's rules form is
  reset only when the rules' content changed, not on every new `rules` object a re-read brings.
- `useNuzlolStore().fetchMeta` shares one request: it never carries a caller's signal (a page leaving would cancel
  it for the page arriving); a caller's signal only stops that caller's wait.
- Toasts and the unlock card sit above `NuzlolModal` (z 95–96 over 90–91): a refusal inside a dialog must show.
- `NuzlolModal` keeps Tab inside and answers Escape only when it is the dialog on top (`openNuzlolModals`), so a
  dialog opened from another closes alone; it puts back the body's overflow as it found it.
- The run page's tabs are a `tablist` (one tab stop, arrows, Home, End) over one `tabpanel`; its run menu is a
  disclosure (links and buttons reached by Tab), not an ARIA `menu`, which would promise arrow keys.
- Texts that describe a penalty must not assume one: `rules.buildPenalty` may be a mere warning.

**Desktop**
- The main window keeps `disable_drag_drop_handler()`: removing it breaks NuzLoL's drag and drop on Windows (Tauri
  takes WebView2's drop handler to report file drops, which the app never reads).
- The friends list never leaves the app's page: `/desktop` shows only crew members, matched by Riot ID, and sends
  nothing of it. Keep it that way.
- The lobby, queue, champion select, friends and end-of-game shapes were not read from a real client when 1.5.0
  was written (the LCU help dump has no field schemas): every field is optional on both sides and each block falls
  back to its phase label. `desktop/BUILD.md` lists what to check in a real client.
- The League client's PUUID is not JungleDiff's (raw UUID vs Riot's encrypted 78-character one):
  everything the app sends names the account by Riot ID too (« Name#TAG », never partial), resolved by
  the API's `LoLClientAccountResolver`; `/desktop` matches the crew by Riot ID (`crewByRiotId`).
- An overlay window loads the whole site: `isDesktopMainWindow()` keeps it from relaying or polling.
- A synchronous Tauri command that opens a window deadlocks on Windows: those commands are `async`.
- Never hold the overlay lock while asking a window something (window calls wait for the main thread).
- The overlay windows are opened under their own lock (`opening`, never taken by the main thread): two pushes at
  once would build a window twice. `overlays.json` is saved under another (`saving`), each save reading the latest
  settings, written beside and renamed over: a cut write must never reset every place.

## Known gaps

- No search by name on the API: the palette resolves crew members locally.
- Feed chip counts are ranked games over 7 days while the feed lists every queue.
- No CI; nothing verifies the Docker image.
- No error tracking (failures go to `console.error`, lost in production) — the largest hole.
- No rate limiting on `/api/gameon`; the coach `POST` costs money, bounded by the API's queue and
  deduplication and by authentication.
- Only the admin space regenerates a coach report (`?force=true`, honoured for admins only).
- The admin space lacks an operations log, the full coach queue, health and quota figures, Keycloak
  user management, a cache purge and the API's version.
- NuzLoL's run lock and the token refresh sharing are in-process: single instance only.
- NuzLoL's drag and drop is HTML5's: a mouse's only, a touch screen keeps the click and keyboard ways.
- Only the desktop app reads the League client: in a browser, NuzLoL has no live status, no owned
  skins, no instant sync.
- Desktop app: no release workflow (Windows built by hand), no champion-select advice (the meta waits for OP.GG,
  phase 2 of `docs/plans/client-lol-implementation.md`), no tray icon; 1.2.0 (overlays), 1.3.0 (their close button,
  assists for drops) and 1.4.0 (champions owned) not yet run on macOS nor in a counting game; 1.5.0 (the client
  live) not yet run against a real client at all.
- No sitemap, `robots.txt` allows everything, no image optimisation.
- `app/components/home/LiveGameCard.vue` is unreferenced; ask before deleting it.
- The GameOn API is a separate repository, also consumed by GameOn-Front: changes there need their
  own discussion.

## Environment and dependencies

- Required: `NUXT_PUBLIC_GAME_ON_API_URL`, `NUXT_PUBLIC_KEYCLOAK_AUTHORITY`,
  `NUXT_PUBLIC_KEYCLOAK_CLIENT_ID`, `NUXT_PUBLIC_KEYCLOAK_REALM`.
- Optional: `NUXT_GAME_ON_API_URL` (server-side proxy target), `NUXT_KEYCLOAK_CLIENT_SECRET` (empty:
  public client + PKCE), `NUXT_PUBLIC_PEEK_DIFF_URL` (default `https://val.junglediff.fr`),
  `NUXT_PUBLIC_DESKTOP_DOWNLOAD_URL` (default: the repository's latest GitHub release),
  `NUXT_DESKTOP_RELEASES_REPO` (default `LeadOn/Jungle-Diff`).
- Keycloak must allow `<origin>/api/auth/callback` as a redirect URI.
- `typescript` is pinned to `^6.0.3`: `typescript-eslint` still declares `<6.1.0`, and TypeScript 7 (the
  native port) ships no compiler API, which `vue-tsc` and `typescript-eslint` load (both crash on it).
  Re-check before bumping.
- `h3` is a direct dependency on Nitro's major (`^1.15.11`): the server routes import it, and `devframe`
  (under `@nuxt/fonts` and `@nuxt/eslint`) brings h3 2, which npm may otherwise hoist to the top of
  `node_modules` — the server's types (and imports) then follow the wrong major. Move it with Nitro.
- `overrides` force `tar` `^8.1.5` (under `@mapbox/node-pre-gyp`) and `minimatch` `^11.0.11` (under
  `readdir-glob`) past advisories; both build-time only. Drop each once its parent allows the fixed
  range, then rerun `npm audit` and `npm run build`.

## Keeping this file current

After any feature or technical change, update this file (it is read by every agent) and `README.md`
(architecture, current state, changelog). Write rules and pitfalls, not history: what a future change
must respect, and why. A dated status or a test log belongs in `README.md` or `desktop/BUILD.md`.
