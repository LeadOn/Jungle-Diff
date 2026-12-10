<!-- Generated from .agents/instructions.base.md by `npm run sync:rules`. Do not edit by hand. -->

# Project Guidelines: JungleDiff

## IMPORTANT META-RULE: Synchronization

At every major modification (adding a feature, technical change, etc.), you MUST:

1. Edit `.agents/instructions.base.md` — the single source of truth — then run `npm run sync:rules`
   to regenerate `.cursorrules`, `.windsurfrules`, `CLAUDE.md`, `.github/copilot-instructions.md`
   and `.agents/AGENTS.md`. Never edit those five by hand; they are generated and will be overwritten.
2. Update `README.md` to reflect the project's architecture, its current state, and ongoing work.

You are assisting with JungleDiff, a League of Legends stats tracker for a closed group of players
("the crew"). It reads match data from the GameOn API, enriches it with Riot's Data Dragon CDN, and
presents ladders, player profiles and per-match analysis. The interface is French; there is no
public sign-up — authentication exists so a crew member can edit their own profile.

## Technology Stack

- Nuxt 4.7.1, SSR enabled, `app/` directory structure, Nitro server routes under `server/`
- Vue Composition API, `<script setup>` only
- TypeScript strict; `any` is a lint error
- Tailwind CSS v4 driven by a custom CSS-variable design system
- Pinia setup stores
- Keycloak OIDC, implemented **server-side** in Nitro — no OIDC library ships to the browser
- `@nuxt/fonts` (self-hosted Archivo / Geist Mono; Barlow Condensed and Inter for NuzLoL only), `@nuxt/icon` (lucide), `chart.js` + `vue-chartjs`
- Playwright for end-to-end tests, ESLint via `@nuxt/eslint`

## Language Policy

- **All source code and code comments are written in English**, without exception.
- User-facing strings stay **French**: UI labels, error messages rendered in the interface, and
  `useSeoMeta` content. The product is French; the code is not.

## Features

- `/` — crew dashboard, on the Canopée design system (reference: `docs/canopee/reference/home/`).
  Top to bottom: a status line (last sync, the 7-day window, the patch), a headline written from the
  week's data ("Le crew a lâché 107 LP cette semaine.", `headlineParts` in `index.vue`) with its
  standfirst and the page-level "Inclure les smurfs" switch, the week ledger (`WeekBento`: one column
  per Paris day — games, record, net LP, playtime — and the week's totals, pivoting to one row per
  day on narrow widths), the "En partie maintenant"
  strip (`LiveStrip`, from `GET /lol/live`), then two columns — `CrewLadder` (podium of three over
  each player's main champion, "L'échelle des rangs" (`RankTrack`), the remaining rows) and
  `RecentGames` (the feed grouped by Paris day, with player filters counted from `activePlayers`) —
  beside a rail: `PlayerOfTheWeek`, `MonthRecords`, `CrewChampions` (with each champion's
  `topPlayer`), sticky from 1100 px. Everything on it is live data.
- **Crew search** — `app/components/lol/LolPlayerPalette.vue`, a command palette mounted once by the
  layout and opened from the header, the mobile bottom bar, ⌘K / Ctrl K or "/". It resolves names
  locally against the crew list (see Known Gaps) and loads that list on first opening when the
  current page did not.
- **Link to PeekDiff**, the crew's Valorant twin (`runtimeConfig.public.peekDiffUrl`): a square
  button with its logo (`app/assets/img/PeekDiff_Logo.png`, 128 px) just before the theme toggle in
  `AppHeader`, in the toggle's style, shown from `sm:` up — at 375 px the signed-out header has no
  room left for it — and a "PeekDiff ↗" text link beside the version in the default layout's footer
  for phones. Same tab. It mirrors PeekDiff's own JungleDiff button. Both sites share the Keycloak
  realm and client and PeekDiff signs a JungleDiff visitor in silently (`prompt=none`), so the link
  needs no auth work. The admin layout does not carry it: the admin space is a place apart.
- `/stats` — global crew records, filterable by queue, period, ranked-only and "inclure les smurfs",
  with one card per award defined in `app/utils/lol-awards.ts`.
- `/summoner/[id]` — player profile, built from the Claude Design mock-up "JungleDiff Profil v5":
  a night hero over the player's main-champion splash (`LolPlayerHeader`: avatar and level, Riot ID,
  archived / smurf-of chips, sync time, OP.GG / DPM links, Rafraîchir, a disabled "Comparer ·
  Bientôt"), Solo/Duo and Flex rank cards with a win-rate ring and recent form, a period-filtered
  performance KPI panel (flagged "Filtré · …" when the history's role or queue filter also narrows
  it), then the match history (role and queue filters, games grouped by Paris day with a W/L and LP
  chip) beside a rail: a "Progression classement" card (`LpProgressionCard`: the rank sparkline from
  `GET /lol/summoner/{id}/rank`, and under it `LpChangesChart`, one bar per ranked game from
  `GET /lol/summoner/{id}/rank/changes`, both behind one Solo/Flex switch), then Champions / Rôles /
  Duos panels (the champion and duo lists show five, the rest on demand). Server-rendered; the crew
  list is loaded after mount for the hero's `mainChampionName` and the smurf's main account.
- `/game/[id]/[playerId]` — match detail, built from the Claude Design mock-up "JungleDiff Partie
  v5": a night hero over the route player's champion splash (`LolGameHeader`: result tinted
  win/loss, rating and MVP/ACE chips, queue / duration / date / patch chips, the game's LP with a
  promotion chip, Synchroniser, the match id), per-team objective cards (`LolGameObjectives`), key
  moments, then five tabs in a pill bar that sticks under the site header — Vue d'ensemble (two
  scoreboards, each row unfolding advanced stats, then "Mentions spéciales"), Film de la partie (a
  timeline scrubber driving minimap, gold race, kill feed and charts; a click on a kill-feed event
  moves the film there), Performance (player picker, KPI tiles, radar and damage/gold/stat/ranking
  charts), rAImmus (the AI coach report), and a collapsible Données brutes table. "Synchroniser"
  re-reads the match and its timeline from the API; it does not call `refreshGame` (the API's
  `POST /lol/match/{id}/update`), which only the admin space sends. The viewer's "Vous" badges are
  resolved after mount, like everywhere else. Participants are named by their Riot ID through
  `playerRiotName` (`lol-match.ts`), like the profile's hero; the GameOn nickname
  (`playerDisplayName`) only appears on a scoreboard row's crew chip, next to the Riot ID.
- **LP per game** — `app/components/lol/LolRankChangeBadge.vue` renders a participant's `rankChange`
  as "+18 LP" / "-21 LP" / "0 LP" with a "Emerald II 27 LP → Emerald II 45 LP" tooltip, plus a
  chevron chip tinted with the reached tier when the division or tier changes. It shows in every
  scoreboard row on the match page. `LolGameCard` (the game cards of the home feed and of the
  profile history) draws the same information as chips of its own, from the same helpers. Helpers live in `app/utils/lol-rank-change.ts`, built on `app/utils/lol-tier.ts`.
- **rAImmus** — the AI coach, named after Rammus, rendered by
  `app/components/lol/game/LolGameCoachReport.vue`. The persona is a UI skin only: the routes stay
  neutral (`GET`/`POST /lol/coach/{matchId}/player/{playerId}`) and the report text comes from the
  model, never from the front end. Generation is queued server-side, so neither route blocks:
  `GET` answers `200` with the report, `202` with a `LoLCoachQueueStatusDto`, or `404` when nobody
  has asked; `POST` is authenticated and answers `200` or `202`. The component owns five states —
  not generated yet, queued, report, abandoned, error — polls the `GET` every 5 s while queued, and
  the tab is only offered when the route carries a usable `playerId`.
- `/settings` — authenticated (`definePageMeta({ auth: true })`): edit nickname, full name, Riot ID
  and avatar (`PATCH /player/me`, then `POST /player/pp` only once the profile is saved); holders of
  the `gameon_admin` realm role get a link to the admin space.
- `/admin` — the admin space, built from the Claude Design mock-up "JungleDiff Admin v2", reserved to
  signed-in `gameon_admin` holders (`definePageMeta({ admin: true })`, see Authentication). Its own
  layout (`app/layouts/admin.vue`: "Admin" chip, "Retour au site", no crew search or mobile bar), a
  section rail, and four child routes over one store (`useAdminStore`, `app/stores/admin.ts`), which
  reads every account once — `GET /lol/summoner` with `includeOutOfCrew=true`, once per `archived`
  value — and re-reads it after every write:
  - `/admin` — Vue d'ensemble: counters (crew, smurfs, hors crew, archivés) deep-linking into the
    players filter, maintenance (`PATCH /lol/summoner/ranks`, `POST /lol/queue/sync`), the four
    accounts synced the longest ago, and "Pas encore possible", what no route allows yet.
  - `/admin/players` — every account, filtered by status (in the URL, `?filter=`) and searched by
    Riot ID, nickname or name; per row a Riot refresh and "Gérer" (`AdminAccountModal`: nickname,
    full name through `PATCH /player`, archive through `PATCH /player/{id}/archived`, Riot ID
    through `PATCH /lol/summoner/{id}/admin`,
    crew membership through `PATCH /lol/summoner/{id}/crew`, link / unlink smurfs), plus "Lier un
    smurf" (`AdminLinkSmurfModal`, `POST /lol/summoner/{id}/smurfs`).
  - `/admin/games` — re-synchronise a match from Riot, import a custom game from the JSON the League
    client dumps (`app/utils/lol-custom-game.ts` reads the game, its `.timeline.json`, or both), and
    recompute the LP of ranked games for everyone or one account.
  - `/admin/coach` — read the state of a rAImmus analysis for a (match, player) pair, launch it, or
    regenerate an existing one (`?force=true`), then follow it; "Demandes de cette session" lists the
    requests made from the page, since the API cannot list its queue.
  Every action prints the API route it calls in mono under it, as the mock-up does.
- **NuzLoL** — a League Nuzlocke played on the crew's real games, ported from the standalone
  NuzLoL app (its import was declined: everyone starts from zero). Every crew member can run their
  own; anyone can read them. The **rule engine lives on the API** (`lol/nuzlol/...`, see the
  GameOn-API `CLAUDE.md`): the run is a JSON document the front renders and acts on, and it never
  decides a rule itself. Types in `app/lib/types/nuzlol.ts`, helpers in `app/utils/lol-nuzlol.ts`,
  components in `app/components/nuzlol/` (prefixed `Nuzlol`), shared state (patch data, toasts) in
  `useNuzlolStore`. Linked from the header and the mobile bar, both with a « Bêta » chip (canopy in the
  header, outlined on the night bar). It wears its own skin, the standalone
  app's (see Design System, "NuzLoL skin").
  - `/nuzlol` — the crew leaderboard (best run of each player, server-rendered: it is anonymous
    upstream), then, after mount, the viewer's runs in progress (`me.activeRunIds`), the runs set aside
    with « Reprendre », the form that starts one (queue: Solo/Duo, Flex or Normale with a virtual MMR
    rank) and their memorial — the three latest ended runs (the API lists them newest first), the others
    behind « Voir les N autres ».
  - **Several runs, one played per queue.** A player keeps as many runs as they like, but only one per
    queue takes games. Starting a run, or taking one back (`activate`), sets the run played in that queue
    aside (status `parked`, after a confirmation) — nothing is archived any more. A parked run takes no
    game, and taken back it ignores the games played meanwhile (`run.activeSince`). The run page's menu
    offers « Mettre de côté » (`park`) and « Reprendre la run »; the desktop relay syncs every active run.
  - **Rules version 2 (2026-12-09).** Runs carry the engine version they were created under
    (`run.version`); an older one is badged « Ancienne version » (`dto.outdated`, `card.outdated`) and
    keeps its own rule values. Never break an existing run: the API upgrades what can be on read
    (`UpgradeRun`: whims cleared, the PC limit lifted once) and gates the stricter rules — team wipe,
    Challenger, whole rune page, spells, live items — to version 2.
  - **Rules are an admin setting.** Only `gameon_admin` holders edit them: on `/nuzlol` (the profile's
    last rules, sent with the new run) and in a run's Règles tab. Everyone else never sees them —
    no rules toggle on `/nuzlol`, no Règles tab on a run — and starts on the defaults. The API enforces it: `POST runs`
    drops a non-admin's `rules`, the `rules` action answers 403, `GET me` offers the defaults.
  - `/nuzlol/run/[id]` — read after mount (`canEdit` depends on the session): a sticky game bar, as
    the standalone app's header (under the site header, `top-[57px]`) — the NuzLoL logo, the run pill
    (player, run number, mode; its menu: all runs, undo, abandon), the tabs (red underline, glowing),
    then pause, the voice toggle, the sync pill (`POST runs/{id}/sync?refresh=true`) and the run's
    rank; a paused run gets a gold band with « Reprendre la run ». Below `lg:` the tabs scroll on a row
    of their own; from `lg:` they sit in the bar, centred only while they fit (`justify-center-safe`),
    and up to `2xl:` the bar is compact (tighter tabs; the player's name and the rank wait for `2xl:`, the
    sync label for `xl:`, and the client is a dot that the site header names) so an admin's eight tabs never
    slide under the pill. The site header
    likewise keeps its search to an icon below `lg:` and its labels (download, client, account name)
    for `xl:`. Then the starter reveal while the
    run is in `starter`, else seven tabs (eight for the owner of a run in progress) — Aventure (laid out as the zip's: banners for an open wheel,
    a champion about to leave and a finished run, then `NuzlolScene` across the whole width, then the
    team cards, the next round card — big number, V1…Vn or LP gauge, next event, rests — the recent
    journal and the eggs in incubation; a step clicked on the mountain opens the Journal on that game,
    `focus`), En game (`NuzlolInGame`, the owner's while the run is active or paused: what a team
    champion may take and nothing else — its summoner spells, each build's rune page, its items — as the API's
    end-of-game check allows them, version 1 runs showing the keystone alone and no spell; the champion of the
    game in progress is picked on its own inside the app, matched on its uid *and* champion, since uids are
    run-local, and `NuzlolLiveBand` links to it), Équipe (team and
    PC, swaps), Roue (`NuzlolWheel`, the case-opening strip; a spun wheel is kept — « Relâcher » and
    the `wheel-release` action are gone since 2026-12-10, an old run's released wheels stay listed), Mémorial (`NuzlolMemorial`, the
    standalone app's headstones: the run's toll — fallen, games, LP, games per death, the nemesis —
    the last fallen on a large arched stone over a night plate, the others on small stones that pick it,
    and a revive from the bag), Boutique (shop, bag, incubator), Journal (games and events) and Règles. `NuzlolCaseStrip` is the case-opening strip itself, shared by the
    wheel and the eggs: loading-screen tiles (champion art with its skin, falling back to the base art
    when Data Dragon lacks a skin's), gliding for a `duration` — 11 s on the wheel, 7 s per egg parent.
    The wheel's tiles mix the candidates with the skins the player owns of them (`dto.ownedSkins`) and
    land on the winner in the skin drawn. A wheel of `kind` `any` draws among every champion not in
    the run, once every champion never faced is already in it. A champion opens `NuzlolChampionSheet` (build, extra items,
    runes, level perks, the level-10 evolution). Its final choices (an extra item, a keystone, an extra
    spell) go through `NuzlolPicker`, inline under the slot: icons, a search in French or English (or
    by initials: « IE », « BotRK »; under three letters only word starts count), item categories on Data
    Dragon's tags, and a detail panel (stats, passives, description) whose own button fixes the choice.
    Options are built in `app/utils/lol-nuzlol-picker.ts` from the meta, then enriched by the catalog
    (`useNuzlolStore().fetchCatalog()`, read on the first opening; without it, French names only).
    Every action is `POST runs/{id}/actions/{action}` and answers the run plus toasts.
    The page re-reads the run every 60 s; the API applies new games itself every 3 min.
  - **Fusion eggs.** The three eggs differ only by who picks the parents: "Œuf mystère" draws both,
    "Œuf croisé" lets the player pick one, "Œuf sur mesure" both. `NuzlolEggDialog` picks them, sends
    `buy` with `parents`, then rolls one `NuzlolCaseStrip` per drawn parent to the API's draw and
    shows the egg — nothing of the draw before the last strip lands: a strip gets its winner only when
    its own roll starts (one resting on it would give the parent away), and the page drops the `buy`
    toast of an egg, which names the parents. It then shows the egg (`NuzlolEggCard`: parents with their position and region, what may hatch — a
    champion sharing a parent's main position or region — and the two goals tied to the parents). A
    parent waits `rules.eggCooldown` games (5) before another egg; the sheet says so. Positions and
    regions come from the API's meta (OP.GG and Riot Universe, read server-side: no CSP change). A
    streak bonus gives an egg coupon, which pays instead of gold.
  - **MVP bonus.** The game's MVP earns `rules.mvpGold` (50) for the shop and one extra level; the
    journal notes it.
  - **Something happens every game.** `run.nextEvent` is what the next valid game is worth, planned by
    the API: the capture game when a round is open, and every game of the placements
    (`rules.placementGames`, 5: capture games and nothing else, `nuzlolNextIsCapture`; Aventure counts
    them down), else a rare double XP game
    (`rules.doubleXpChance`, 8 %) or an objective paid in shop gold (win with N kills, the dragon soul,
    a Baron, deathless…). Aventure's "Prochaine game" shows it, and each
    game keeps its `event` (`done` once played). A win is one level, +1 in double XP, +1 for the MVP —
    the bonuses add up, they do not multiply: 3 levels at most (`game.xp`). Rounds open every 100 LP
    (70 for runs created from 2026-12-07 to 2026-12-10, which keep their stored rules). `dto.upcoming`
    announces the next ten games (the API's draw is deterministic: only a round opened by LP can turn
    one into a capture game), drawn on the mountain's steps ahead.
  - **Rest, no more caprice.** A champion whose affinity reaches `rules.obedienceLimit` (5) rests for
    `rules.restGames` (2) games that count (`champion.restLeft`): it cannot be played — a game with it
    does not count, and `POST me/live` says so — then comes back one point under the limit. The front
    draws it locked (`NuzlolPortrait`'s `rest`, « Au repos · N games »). `championStatus.resting` means
    resting; the "Potion de calme" ends the rest. Whims are gone, cleared on read in older runs; a game
    record's `whim` only survives in old journals.
  - **Sadness counts to a sure leave.** At 0 affinity a champion is sad from `rules.neglectAfter` (4)
    games without being played and leaves for sure at `rules.leaveAfter` (10, `leaveChance` 100): the
    risk `kind` `sad` reads « TRISTE 4/10 » and is drawn red (`nuzlolRiskRed`, `nuzlolSadCount`).
  - **Defeat when the team falls (v2).** The run is lost once no champion of the team is alive; the PC
    does not count until it joins the team, and the last champion of the team cannot be sent to the PC.
  - **Challenger ends the run (v2).** Reaching it sets `run.won` (a gold banner, a « Challenger » chip
    on the card). A run started at Challenger keeps the tier with simulated LP (`run.simulatedLp`).
  - **The whole build is imposed (v2): items, summoner spells, the full rune page.** The kit carries its
    two `spells` (OP.GG's pair, else the role's default; fixed by the first game when unknown) and its
    `page` (keystone, both trees' runes, shards: `badRunes` when they differ, the keystone's
    substitutes only checking shards). Extra spells unlock at levels 3, 5 and 8 (action `spell`,
    `champion.extraSpells`; level 8 is our choice for the third), offered on version 2 runs only: an
    older run imposes no spells, so an extra one would allow nothing. `NuzlolKit` draws the spells and the
    page — the meta's trees carry their minor `runes` for it.
  - **Items are watched during the game (v2, desktop app 1.1.0).** The app sends the items held with
    `POST me/live`; one outside the build gives `itemWarning`, and `NuzlolLiveBand` (and, from app 1.2.0,
    the `item` overlay) warns that the game will earn nothing if it is still there at the end. Since 2026-12-10 it is a warning only — no
    countdown, nothing cancelled during the game: the end-of-game check judges the final items.
    `secondsLeft`, `late` and `buildCheck.lateItems` only survive on games applied before.
  - **Levels 5 and 10.** Level 5 changes the six items once — runes and extra items stay. Level 10
    evolves (action `evolve` with a `skin` among `dto.ownedSkins`, or 0): a second life, and its next
    death sends it back to level 1 as it was before (`preEvolution`, `game.devolved`).
  - **A kill drop wears the skin of the champion killed** when the player owns it, the base skin
    otherwise. The enemy's `skinNum` comes from the League client (`POST me/live`), which only the
    desktop app reads (see "Desktop app"): in a plain browser every drop wears the base skin.
  - **Team changes.** One is earned every `rules.teamChangeEvery` valid games (10), won or lost — no
    longer every 5 wins. A run created before keeps the value its rules were saved with.
  - **A build is fixed before the first game, always.** A champion arrives with the API's memorised
    OP.GG build (`kit.from` `snapshot`, shipped with the API for every champion) or, failing that, its
    archetype alone (`archetype`, items filled in by games); OP.GG replaces it while the champion has
    not played. A game played with a champion whose build is not fixed does not count (the API's
    `POST me/live` says so during the game, inside the desktop app). No position is ever imposed: the front never shows the kit's role.
  - **The build check is lenient.** Item order never matters; a part of the build, a component or an
    upgrade respects it; once every build item is there, extra items from a long game do not count; a
    support item is ignored (short game, ended up support) unless the player has six finished items.
    Starting items are never judged (the Doran's, the Dark Seal, the Cull, a jungle pet until it is
    finished); Mejai's Soulstealer is judged like any finished item. The item a completed role quest
    moves out of the six slots (a bot laner's boots, match-v5's `roleBoundItem`) counts as held. A drawn
    build holds one item of each group the game sells one of (Last Whisper — Lord Dominik's, Mortal
    Reminder, Black Cleaver…; Lifeline, Spellblade, Cleave, Void…; read from the game's own data), and
    "Support AP/AD" is only given to a kit with the support item.
  - **Playing together shows.** The API adds `dto.mates` (by `matchId`) on every run read: the other
    crew runs that have the same game — who, `ally` or facing, their champion and result for *their*
    run, and their rank and team **today**. Nothing is stored, so a mate whose run syncs later still
    appears. `NuzlolJournal` puts an "À N nuzlockers" chip on the game and a row per mate with a link
    to their run. `mates` is optional: older API builds lack it.
  - **The PC is never left (2026-12-10).** A champion on the PC never leaves, whatever
    `rules.pcLeaveAfter` says (ignored, gone from the rules form): every counted game takes it one affinity
    point, down to 0 and no lower — no neglect, no sadness there, and a resting one's affinity waits. The
    sheet says so; `pcIdle` no longer counts, and `deathCause` `pc` only survives in older memorials.
  - **Nicknames as in Pokémon, at the moment of arrival.** A starter and a wheel capture are named in
    their reveal; a drop or an egg in `NuzlolUnlock`, which then shows a field and waits (the toast
    carries the champion's `uid`): closing it without a name sends `rename` with `nickname: null`,
    which ends the chance. Afterwards only an evolved champion (`preEvolution`) can be renamed, from
    its sheet. The API closes arrival chances left open by earlier builds (`RepairNicknames`).
  - **Shop**: the Rappel costs 2000, the Lien d’amitié (`bond`, 350) gives +3 affinity without reaching
    the rest. Shiny odds are 1/1000. A game of another queue never counts.
  - **Voices, and one chime.** A starter reveal, a capture and the sheet play the champion's pick line
    from CommunityDragon (`champion-choose-vo`, French first). The one sound effect is the unlock
    chime, asked for by the players: a champion joining the run (a kill drop or a
    hatched egg — toasts of kind `drop`) is not a toast but `NuzlolUnlock`, a queued popup with a
    short arpeggio synthesized by Web Audio (`useNuzlolVoice().chime`: nothing downloaded, no CSP
    entry), under half a second. No voice on a drop, and no other bleep. The toggle ("Son activé / coupé") mutes both and is remembered in
    `localStorage` (`jd-nuzlol-voice`).
  - **API texts are rendered through `nuzlolPlainText`.** Riot's data carries client markup in a few
    item names (Gangplank's upgrades: `<rarityLegendary>…<br>…`). The API now strips it from its
    catalogue, but journals written before keep it: journal lines, notes, toasts, the sync message and
    item names go through the helper.
  - **NuzLoL and the League client** go through the desktop app below. A plain browser still plays a
    full run: games arrive through the API's background job (every 3 min) or "Synchroniser", owned
    skins stay unknown and there is no live status. The run page shows the client's state in its game
    bar and, to the owner, `NuzlolLiveBand` while a game is in progress (`POST me/live`, asked by
    `useNuzlolLive`, see "In-game overlays" below).
- **Desktop app** (`desktop/`, Tauri 2, macOS and Windows, decided 2026-12-09) — the site in its own
  window plus a native side that reads the League client, which no page can (random port and password
  in the `lockfile`, a certificate signed by Riot's own root, closed CORS, and Chrome's local network
  prompt). A Node bridge polled on `127.0.0.1` was tried and removed on 2026-12-07; the desktop app
  replaces it and calls nothing on the loopback from the page.
  - **The window loads the live site** (`https://junglediff.fr`, `http://localhost:3000` in a debug
    build): sign-in, cookies and the proxy work as in a browser, and a site deploy needs no new app
    version. A release build always loads junglediff.fr (`JUNGLEDIFF_URL` only steers a debug build: the
    release capability names junglediff.fr alone, so any other host would load without the bridge).
    Navigation is kept to the site and Keycloak (`ALLOWED_HOSTS` in `lib.rs`, the Keycloak host written
    there too — a brokered identity provider would need adding); any other link, and every
    `target="_blank"` link (`on_new_window`), opens in the system browser, **and only if it is `http(s)`**:
    `file:`, `smb:` or a protocol handler would launch something on the player's machine.
  - **The native side (Rust) reads**, trusting Riot's root only (`certs/riotgames.pem`, through rustls
    and `RiotRootVerifier` in `lcu.rs`: macOS's own TLS refuses the client's certificate, whose validity
    exceeds Apple's maximum, and the certificate carries no name usable for 127.0.0.1, the one check
    waived): the signed-in
    account and its platform, the gameflow phase, the game in progress (Live Client Data, port 2999,
    with the items the player holds since 1.1.0),
    owned skins, the ranked reading at game start and once the counters moved, and a custom game's
    history and timeline. It never writes to the client.
  - **The contract is `app/lib/types/desktop.ts`**, mirrored by `desktop/src-tauri/src/model.rs`, and
    versioned by `DESKTOP_PROTOCOL`: commands `desktop_status`, `desktop_outbox`, `desktop_ack`,
    `desktop_client_data`, `desktop_import_custom`, `desktop_sync_history`, `desktop_install_update`, the
    overlays' `desktop_overlay_state`, `desktop_overlay_push`, `desktop_overlay_arrange`,
    `desktop_overlay_enable`, `desktop_overlay_reset`, `desktop_overlay_opacity` and `desktop_overlay_hit` (1.2.0,
    announced by `status.overlays`), events
    `jd://status`, `jd://outbox` and `jd://overlay`. The capability (`capabilities/junglediff-site.json`)
    grants them to junglediff.fr only (`app.withGlobalTauri`, read as `window.__TAURI__`), in the main window;
    the overlay windows get `junglediff-overlay.json` (read their state, report what they draw at rest, end a
    placement or a move, move and resize themselves).
  - **In-game overlays (app 1.2.0, 2026-12-10).** Three small windows over the game, each drawn by the site's
    `/overlay/{kind}` (`app/pages/overlay/[kind].vue`: no layout, a transparent page, `html.jd-overlay`),
    framed by `NuzlolOverlay`: `build` (the items the champion played may hold: its six, its extra items in
    gold — one per level from level 2, nine at level 10 — and the level-8 build, up to 21 icons in the default
    window; no runes and no summoner spells, set before the game, on purpose: `NuzlolOverlayBuild`), `drop` (the
    kill drops so far: `NuzlolOverlayDrop`) and `item` (an item held outside the build: `NuzlolOverlayItem`).
    Their contents scale with the window (`em` off container units). `drop` and `item` only show when they have
    something to say, always at the place the player chose.
    - **Faint and compact at rest, whole on hover.** At rest each card is `compact` (the champion and its six
      items with a "+N"; the dropped champions' faces; the warning sign and the items) at the opacity set on
      `/desktop` (`idleOpacity`, 30 % by default, 10–100 %: `desktop_overlay_opacity`). The mouse resting on it
      (three ticks, so a sweep in a fight opens nothing) opens it up, whole and opaque, from the same corner, until
      the cursor leaves the card. Both forms hug their content (the rest of the window stays empty): the build keeps
      to the side of its window nearest the screen's edge, `drop` and `item` sit on the left and open to the right
      (asked by the players); vertically, an overlay low on the screen opens upwards.
    - **The windows never take the mouse; the app follows it.** `overlay.rs`'s tracker reads the cursor and the
      buttons every 50 ms while something shows (`GetCursorPos`, `GetAsyncKeyState` on Windows, Core Graphics on
      macOS: reading only, no hook, nothing ever sent to the game), against what each page draws, at rest and open
      (`desktop_overlay_hit` with `opened`, from the overlay's own window — the label names it — `null` when it
      shows nothing; open, the card and the compact one it opened from, so a card that opens smaller never closes
      under the cursor),
      and tells the pages (`hovered`, `moving` in the state). So every click, left or right, reaches League. A
      left click on an overlay makes it movable (`moving`): that window alone takes the mouse — dragged to move,
      by its corner to resize — until the cursor leaves it or a right click (which that one window catches: the
      next goes to the game); then its place is kept and the window that had the focus (the game) gets it back
      (`SetForegroundWindow`; not on macOS). The left click that unlocks it reaches the game too.
    - **One poll feeds everything.** `useNuzlolLive` (started by `plugins/desktop.client.ts`, main window
      only) asks `POST me/live` at once on a kill or an item bought (4 s apart at most), every 15 s anyway,
      every 60 s for a game that does not count; `NuzlolLiveBand` reads it. While the game counts, the answer
      (which now carries `build` and the icons' `version`) is pushed to the app (`desktop_overlay_push`), and
      `null` once it ends or stops counting: a player with no run never gets an overlay.
    - **The app only relays and places.** `overlay.rs` keeps the last push, re-emits it (`jd://overlay`) and
      remembers each overlay's place and whether it is on (`overlays.json` in the app's data folder; a place
      off every screen falls back to the default). The windows open at the first game that shows something,
      or the first placement, never before; they then stay open, transparent and click-through
      (`set_ignore_cursor_events`): nothing is shown or hidden during a game, which could take the focus
      from League. Closing the main window quits the app.
    - **Placement**: `DesktopOverlayPanel` on `/desktop` turns each overlay on or off, sets the opacity at rest,
      starts the placement of all three at once (the overlays take the mouse, open, with a preview of the two that
      only show when needed) and ends it (« Terminer », there or on an overlay), or puts them back. A game
      starting ends a placement left open.
    - **An overlay window loads the site too**: `isDesktopMainWindow` keeps it from relaying the outbox or
      polling. League must run « Sans bordure »: nothing draws over exclusive fullscreen. Transparent windows
      need `macOSPrivateApi` (and the `macos-private-api` feature) on macOS.
  - **The page relays, the app never calls the API.** `useDesktopClient` (started by
    `plugins/desktop.client.ts`) drains the outbox while signed in, every 30 s and on each `jd://outbox`:
    skins → `POST lol/nuzlol/me/skins`; a finished matchmade game → `POST lol/match/{id}/import` 90 s
    after its end, then a sync of the active run; a ranked reading → `POST lol/match/{id}/client-rank`;
    a custom game → `POST lol/match/custom/client`. An item is acknowledged once relayed or refused
    with a final 4xx; anything else stays for the next pass (the app drops items after 6 h). A kind the
    page does not know (an app newer than the page) throws, so it stays for a page that knows it rather
    than being acknowledged as done. A drain asked for while one runs is not dropped: the running pass
    is followed by one more, and every caller awaits both (`drain()` returns the pass in progress).
    The match import retries on purpose: match-v5 serves a game a minute or two after it ends, the
    API's import answers 5xx meanwhile, and since API 8.0.0 a later import fills the stub the failed one
    left. The status listener is attached before the first status is read, so none is missed.
  - **What the client says is the player's word.** The API checks it: skins only for one of the
    player's accounts (main or smurf), a rank reading only when it agrees with match-v5's result (and
    stored apart, so a resync or a recompute never loses it), a custom game only when one of the
    player's accounts played it and when it is really a custom game (a matchmade game is never
    imported from the client: match-v5's data is richer). A custom game already stored is only replaced
    by a copy that brings the timeline it lacks.
  - **The player sees the connection**: inside the app only, the header carries a "Client LoL" link
    with a `UiStatusDot` (grey: client closed, green: connected, red and pulsing: in a game) to
    `/desktop`, the status page — client state and phase, account and platform, the game in progress,
    what waits in the outbox (with "Envoyer maintenant") and the latest relays with what the API did
    (`relayLog` in `useDesktopClient`, kept by the page, lost on reload). In a plain browser `/desktop`
    is the download page. Wording helpers live in `app/utils/desktop.ts`.
  - **Missed games are caught up.** Besides the end-of-game path, the app reads the client's last 20
    games at its first connection, then every 10 minutes (never during a game) and on demand
    ("Synchroniser maintenant" on `/desktop`, `desktop_sync_history`): any game of the last 14 days, at
    least 3 minutes old, not handed over yet is queued — a matchmade one as `game-ended` (the API's
    import is a no-op for a match it has), a complete custom one read whole. A game is handed over once
    the page relayed it; the app remembers those match ids on disk (`handed-off.json` in its data
    folder, `history.rs`), so a restart sends nothing twice. The page syncs the NuzLoL run once per
    drain, not once per game.
  - **The game renamed its raw champion names** (seen on 2026-12-10): the Live Client Data's `rawChampionName` is
    now `Character_Aatrox_Name`, no longer `game_character_displayname_Aatrox`. `parse::champion_id` reads both
    from app 1.2.0; the API's `DataDragonCatalog.ChampionById` reads both too, so the apps already installed (which
    send the raw name, which no champion matched: no live band, no drop) work again as soon as the API is deployed.
  - **The client also lists a separate mode's champions** (ids 60001 and up, aliases `Jade_…`, skins
    named "… Classic"): Data Dragon has no art for them and no Rift game uses them, so `parse.rs` leaves
    every champion key from 1000 up out of the skins sent and shown. A skin tile whose art is missing
    (Data Dragon a patch behind) falls back to the champion's name.
  - **What the client knows can be browsed**: `/desktop` (in the app, client connected) mounts
    `DesktopClientPanels` (`app/components/desktop/`), filled on demand by `desktop_client_data`, which
    the app reads fresh and never stores (`client_data.rs`): the ranked reading (Solo/Duo, Flex), the
    owned skins with the client's French names (`skins-minimal` and `champions-minimal`, searchable,
    Data Dragon loading art), and the completed custom games of the last 100 games of history (practice
    tool and unfilled lobbies left out). Every read supersedes the previous one (a late answer is dropped,
    its checks cancelled). Each custom game is checked against JungleDiff
    (`GET lol/match/{id}`, a `204` meaning absent): a link to it when stored, "Importer" otherwise —
    `desktop_import_custom` reads it with its timeline and queues it in the outbox like one that just
    ended, and the page relays it to `POST lol/match/custom/client` (so the API's checks apply: a crew
    account must have played it).
  - **Outside the app, the site asks for it.** In a plain browser the header carries "Télécharger
    l'app" (from `md:`, its label from `xl:`) and the footer "Application de bureau", both to `/desktop`, whose download
    button goes to `runtimeConfig.public.desktopDownloadUrl` (the repository's latest GitHub release,
    `NUXT_PUBLIC_DESKTOP_DOWNLOAD_URL`). NuzLoL says it louder, since it is built around the app:
    `NuzlolDesktopCallout` sits under the hub's hero for everyone ("Pour la meilleure expérience de
    jeu"), and as a band on the owner's live run, where the app's window shows `NuzlolLiveBand`
    instead. All of them test `useDesktopClient().inApp` — `window.__TAURI__`, known at once, so the
    app's window never flashes an invitation — inside `<ClientOnly>` or after mount, since the server
    cannot tell a browser from the app.
  - **Building it needs Rust** (`rustup`) and `npm ci` in `desktop/`: `npm run dev` (against
    `nuxt dev`), `npm run build` (`.app`/`.dmg` on macOS, `--target universal-apple-darwin` for Intel
    too; the Windows `.exe` must be built on Windows). **The procedure is `desktop/BUILD.md`** (in French,
    for the maintainer): prerequisites per OS, the signing key, build, `npm run release:manifest`
    (`desktop/scripts/manifest.mjs`: gathers the installers, the updater packages and `latest.json` into
    `desktop/release/`, refusing a package signed for another version), the GitHub release (tag
    `desktop-vX.Y.Z`, created as a pre-release until Windows is in it, then marked *Latest*, since
    `releases/latest` is the download button's default and the repository also holds a site release),
    and a player's first launch. Players install nothing else (WKWebView on
    macOS, WebView2 on Windows, fetched by the installer if missing). Not signed by Apple or Microsoft:
    the first launch goes through "Ouvrir quand même" (macOS) or SmartScreen's "Exécuter quand même".
  - **Versions**: the app has its own (1.0.0 on 2026-12-09; 1.1.0 on 2026-12-10, which adds the items
    held to `live` for NuzLoL's item check; 1.2.0 on 2026-12-10, the in-game overlays), the same in `desktop/package.json`, `Cargo.lock`,
    `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`. A site deploy needs no new app; a new app
    is published only when `src-tauri/` changes. Deploy order: API, then site, then app.
  - **The app updates itself** (`tauri-plugin-updater`, driven from `updater.rs` only: no capability
    grants the site the plugin's own commands). A minute after launch then every six hours, never during
    a game, it asks `https://junglediff.fr/api/desktop/update` (`server/api/desktop/update.get.ts`), which
    serves the `latest.json` of the repository's highest published `desktop-vX.Y.Z` release — not
    GitHub's *Latest*, which a site release can take — read at most every ten minutes, or `204` when
    there is none. A newer release is downloaded in the background and verified; `status.update` then
    tells the page, the header's "Client LoL" link gains an arrow, and `/desktop` offers "Redémarrer et
    mettre à jour" (`desktop_install_update`, after a drain: refused during a game, or while the outbox,
    which lives in memory, holds a rank reading — skins are read again at the next connection and
    finished games come back through the history catch-up, but a game's exact LP would be lost). Otherwise it installs when the app quits — never
    under the player's feet. A package is installed only if the maintainer's key signed it **for that
    version** (`plugins.updater.pubkey`, `requireSignedVersion`): a forged manifest can neither push a
    foreign package nor replay an old one (both checked on 2026-12-09). The private key never enters the
    repository; losing it ends updates. `JUNGLEDIFF_UPDATE_URL` overrides the manifest's address, for a
    test; a debug build checks nothing without it. Windows installs in passive mode.
  - **Finding the client**: the lockfile is looked up through the Riot client's own list of installs
    (`RiotClientInstalls.json`, `associated_client`: `C:\ProgramData\Riot Games\` on Windows,
    `/Users/Shared/Riot Games/` on macOS), then the usual folders, then the `LeagueClientUx` command line.
  - **Icon**: `src-tauri/icons/source/icon.html` draws the macOS rounded square (824 px in 1024, the
    margin holding its shadow) around the site's turtle; render it to `icon-1024.png` (Playwright,
    transparent background) and run `npm run icons`. Never feed `tauri icon` the PWA icon: full-bleed
    and square, it looks broken in the Dock.
  - **Debug builds trace the bridge** on stderr (`[desktop] …`: lockfile, client status, outbox reads
    and acknowledgements, LCU failures); release builds print nothing.
  - **Status (2026-12-09)**: runs on macOS against `nuxt dev` and a local API (its jobs off, see the
    API's `BACKGROUND_JOBS_DISABLED`): Keycloak sign-in in the window, the client read (account, phase,
    ranks, skins), skins relayed, the history catch-up queuing and relaying custom games without
    duplicating them. The release `.dmg` builds (4.4 MB, ad hoc signature). The Windows installer builds
    on Windows 11 (NSIS, 2.2 MB, signed for the updater) and installs; releases `desktop-v1.0.0` and
    `desktop-v1.1.0` carry both platforms (the Windows installer built on a PC, the macOS universal
    build on a Mac, one `latest.json` completed by each run of `release:manifest`). Not yet seen: a full ranked game (live band, import, LP reading).
    1.2.0 (the overlays) compiles on Windows 11 (no warning, clippy clean, 21 tests) and was run as a debug build
    against `nuxt dev` and a mock API (2026-12-10): placement opens the three overlays, a resize and « Terminer »
    are saved to `overlays.json`, a pushed game shows in all three, they stay topmost and click-through
    (`WS_EX_TRANSPARENT`), and closing the main window quits the app. A debug run beside an installed JungleDiff
    needs its own `WEBVIEW2_USER_DATA_FOLDER`: both would share one WebView2 profile, which refuses a second
    browser started with other arguments (`0x8007139F`). Then over a practice tool game (Windows 11, League
    « Sans bordure »), fed by a test relay since the app does not read a custom game live: the overlays show over
    the game, the hover areas reach the app, the opacity set on `/desktop` reaches the overlays and is saved
    (30 tests). Not yet seen: a counting game, the macOS build.
  - **Still to do**: a release workflow (Windows has to be built by hand), the champion select advice (`me/live` before the lock), and a
    tray icon.

## Directory Layout

- `app/pages/` — orchestrate data loading with `useAsyncData` and own the page layout.
- `app/components/ui/` — generic, domain-free UI.
- `app/components/home/`, `app/components/lol/`, `app/components/lol/game/` — business components.
- `app/components/admin/` — the admin space's components, all prefixed `Admin`.
- `app/components/nuzlol/` — NuzLoL's components, all prefixed `Nuzlol`.
- `app/components/desktop/` — the desktop app's status page panels, all prefixed `Desktop`.
- `app/composables/` — reusable logic and API client injection.
- `app/stores/` — Pinia setup stores.
- `app/lib/api/` — typed HTTP clients built on `BaseApiService`.
- `app/lib/types/` — domain interfaces, re-exported through `app/lib/types/index.ts`.
- `app/utils/` — pure helpers.
- `shared/types/` — contracts used by both Nitro and the app, imported via `#shared`.
- `shared/utils/` — logic both sides run, imported explicitly via `#shared/utils/...`
  (`admin-access.ts`: `ADMIN_ROLE`, `isAdminPath`).
- `server/api/`, `server/routes/`, `server/middleware/`, `server/plugins/`, `server/utils/` — Nitro.
- `tests/` — Playwright specs.
- `desktop/` — the Tauri desktop app (its own `package.json`, Rust under `src-tauri/`), see "Desktop app".

## Naming Conventions

- **Components**: PascalCase filenames. Nuxt auto-imports every component under `app/components/`
  using its directory path as a prefix, de-duplicating overlap — `ui/AppImage.vue` becomes
  `<UiAppImage>`, `lol/game/LolGameDetailsPlayer.vue` stays `<LolGameDetailsPlayer>`. In practice
  `ui/` components are always used through their prefixed auto-import name, while pages import
  domain components explicitly so they keep their short name (`<ChampionsAside>`, not
  `<LolChampionsAside>`). Both are valid; follow whichever the surrounding file already uses.
- **Component prefixes by domain**: components representing a LoL entity are prefixed `Lol`
  (`LolGameCard`, `LolPlayerHeader`); everything under `lol/game/` is prefixed `LolGame`.
  Panels rendered beside the profile end in `Aside` (`ChampionsAside`, `RolesAside`, `DuosAside`).
- **Stores**: file `app/stores/<domain>.ts` exporting `use<Domain>Store` — `lol.ts` → `useLolStore`.
- **Composables**: file named after the function — `useGameOnLol.ts` → `useGameOnLol`.
- **Utils**: kebab-case filenames; LoL-domain helpers carry a `lol-` prefix (`lol-tier.ts`,
  `lol-awards.ts`, `lol-timeline-event.ts`). Generic ones do not (`theme.ts`, `async-data.ts`).
  Despite `app/utils/` being auto-imported, the codebase **imports these explicitly** everywhere —
  match that.
- **Types**: LoL domain types are prefixed `LoL` (capital L, capital L — `LoLGameDto`,
  `LoLHomeStatsDto`). API payload shapes end in `Dto`. `LeaguePlayer` and `LeagueOfLegendsRank`
  predate the convention and keep their names.
- **Server routes**: `<name>.<method>.ts` — `session.get.ts`, `logout.post.ts`. The method suffix is
  what restricts the verb; omitting it accepts every verb.
- **Server utils**: kebab-case, imported by **relative path** (`../../utils/session`) rather than
  through Nitro's auto-import, so the dependency is visible at the top of the file.
- **Props and events in templates**: kebab-case (`:hero-player`, `@player-selected`), camelCase in
  `<script setup>`. ESLint enforces this; `v-model` pairs use `update:<prop>`.
- **Design tokens**: `app/assets/css/main.css` defines raw OKLCH values on `:root` (`--paper`,
  `--surface`, `--ink`) and on `:root.dark`, and maps them in `@theme` to the names Tailwind exposes
  (`--color-paper`, `--color-surface`, `--color-ink`). Write `bg-surface`, `text-ink-2`,
  `border-line` — never a raw hex, `rgb()`, `oklch()` or named colour in a component
  (`rg -n "#[0-9a-fA-F]{3,8}\b|rgba?\(|oklch\(|hsl\(" app --glob '*.vue'` stays empty; `color-mix()`
  over tokens is fine). Shadows and scrims are `@utility` classes over theme variables
  (`shadow-card`, `shadow-float`, `shadow-hair`, `bg-overlay`, `bg-scrim-side`, `bg-scrim-rise`,
  `bg-photo-scrim`). Tier colours (`tierTint`, `TIER_TINTS`) are data colours in `lol-tier.ts`, not
  tokens: OKLCH values handed to CSS through an inline custom property
  (`:style="{ '--tier': tierTint(tier) }"`, read as `var(--tier, var(--tier-none))`); only `--on-tier`
  and `--tier-none` are tokens, because they depend on the theme.
  The match page's data colours are tokens, because every chart and chip needs them as utilities:
  the two sides (`side-blue` / `side-red`, each with `-ink` and `-soft`), the damage types
  (`dmg-physical`, `dmg-magic`, `dmg-true`), the ACE accolade (`violet-ink`, `violet-soft`) and a
  picked row (`picked`). A side is not a result: `side-red` shares `loss`'s values but the red team
  can win. Ratings map to tones through `ratingTone` / `ratingToneClass` in `lol-match.ts`.

## Authentication (no token ever reaches the browser)

- Tokens live in `httpOnly` + `SameSite=Lax` cookies set by Nitro. The browser never reads one.
- `offline_access` is requested on purpose: it backs the ~30-day persistent session so users are not
  asked to sign in again every day. It is safe here **because** the refresh token stays server-side.
- `app/stores/auth.ts` holds only `isAuthenticated`, the `SessionUser` profile and its roles. It has
  no `getToken()` and must never gain one.
- All data calls go to `/api/gameon/...`; the proxy attaches the bearer. Never call the GameOn API
  directly from the browser — the only exception is anonymous `<img src>` URLs built from
  `config.public.gameOnApiUrl`.
- The CSP (`server/utils/csp.ts`) keeps `connect-src` to our origin and the Riot CDNs. `media-src`
  allows CommunityDragon for the NuzLoL champion voices.
- The desktop app needs no CSP entry: the page reaches its native side through Tauri's IPC, not the
  network, and only junglediff.fr is granted it. It never holds a token; the page relays with its session.
- `ALLOWED_PREFIXES` in the proxy bounds what the front end may reach. Widen it deliberately.
  `DELETE` is allowlisted by exact path shape on top (`DELETE_PATHS`, today only
  `lol/summoner/smurfs/{id}`); any other `DELETE` is a `405`.
- Roles come from the session, not from decoding a token client-side: `authStore.isAdmin` checks the
  `gameon_admin` realm role (`ADMIN_ROLE` in `shared/utils/admin-access.ts`).
- Pages are public by default. `definePageMeta({ auth: true })` requires a session and is checked on
  the client only. `admin: true` (implies `auth`) requires `gameon_admin` and is **also checked
  during SSR**, so a non-admin never receives the admin shell: `server/middleware/admin-session.ts`
  resolves the session on admin page requests (`isAdminPath`, which normalises case and
  percent-encoding the way vue-router matches) into `event.context.sessionUser`, and
  `app/middleware/auth.global.ts` reads it — anonymous → `302` to `/api/auth/login`, signed in
  without the role → a real `403` through `error.vue` ("Accès réservé"). The session is resolved in
  Nitro middleware rather than by an SSR call to `/api/auth/session` because a refresh there rotates
  the refresh token, and an internal sub-request would drop the rotated cookie. The GameOn API still
  checks the role on every admin route; this guard only decides who gets the page.

## Data Flow

- The browser and SSR both talk to Nitro, never to an upstream directly. `server/api/gameon/` proxies
  the GameOn API with the session bearer; `server/api/ddragon/versions.get.ts` serves Riot's version
  list from a one-hour server cache with a 24-hour stale window; `server/api/ddragon/catalog.get.ts`
  (`?version=`, one of the 20 latest patches of that cached list, else a `404`: the route is
  anonymous and an unknown version is never cached, so nothing else may reach the CDN) serves NuzLoL's pickers one
  patch of items, runes and summoner spells named in French and English, with stats and descriptions
  (`DdragonCatalog` in `shared/types/`, built by `server/utils/ddragon-catalog.ts` from six Data
  Dragon files; Rift items only — a six-digit id is another mode's copy, such as 323190, a Locket of the Iron
  Solari at 2600 gold beside the real 3190, still flagged for map 11, and is left out, as the API's meta now
  does, `RepairRiftItems` mending a run that picked one), cached a day with a week's stale window; `server/api/desktop/update.get.ts` serves
  the desktop app's update manifest from GitHub the same way (ten minutes, see "Desktop app").
- `app/lib/api/BaseApiService` gives every call a 120 s timeout, one retry on reads and none on
  writes, maps failures to `AppError`, and encodes path segments via `encodePathSegment`. The ceiling
  is deliberately wide: the GameOn API is slow on its aggregates and is expected to stay that way
  (`/lol/Stats/global` unfiltered measures 65–73 s, `/lol/Home` 7–13 s). The former 8 s cut those
  calls mid-flight and the UI reported an unreachable API for one that was merely answering slowly.
  The same 120 s is set as `UPSTREAM_TIMEOUT_MS` in the proxy, and **the two must move together** —
  whichever is lower is the one that actually cuts the call. A single call may still override through
  `RequestOptions.timeout`, and nothing does today; it is now mainly useful to *shorten* a ceiling.
- Data that must stay fresh (`lol` store: home stats, ladder players, last matches) is cached behind
  a 60 s window rather than for the whole SPA session, and its `useAsyncData` callers pass
  `getCachedData: cacheOnlyDuringHydration` (`app/utils/async-data.ts`) so the handler is replayed on
  client navigation without breaking hydration. Both halves are required: the store window alone
  never runs, and forcing the handler alone breaks the SSR match.
- `usePatchStore` is a read-only view over `useLolStore.versions`. There is one version list per
  request, not one per store.
- `/` and `/stats` are served through Nitro's SWR cache (60 s); `/settings`, `/admin/**` and
  `/api/auth/**` are explicitly `no-store`.
- **Authenticated reads run after mount.** Nuxt's global `$fetch` does not forward the browser's
  cookies on an SSR call to `/api/gameon`, so a read made during SSR reaches the API anonymously.
  `/settings` and the admin space therefore load their data in `onMounted`; server-render only what
  is anonymous upstream.
- The home page's reload chip calls `useLolStore().invalidateDashboard()` then `refreshNuxtData` on
  `homeStats`, `players` and `lastMatches`: it re-reads the API, it does not ask the API to
  re-synchronise with Riot. Its "Synchro il y a X min" is the latest `lolRefreshedOn` of the crew.
- A page of recent games is `RECENT_MATCHES_PAGE_SIZE` (6, in `app/stores/lol.ts`), shared by the
  SSR preload and the feed's pagination so the offsets line up.

## Design System

- The site runs on **Canopée** (v8), specified in `docs/canopee/` (`DESIGN-SYSTEM.md` for the rules in
  French, `reference/` for the offline mock-ups whose CSS holds the exact values, `BRIEF.md` for the
  migration that brought it in). It replaced the v7 look ("JungleDiff Accueil v7") on every page.
- **Colour**: OKLCH neutrals biased to the shell green (hue 165) — `paper` (page), `surface` (cards),
  `sunken`, `raised`, `line` / `line-strong`, text in `ink` / `ink-2` / `ink-3` (`ink-3` is the
  lightest grey allowed for text). Brand `canopy` (links, selected state, focus in light), `shell`
  (logo only). **Gold** (`gold`, `gold-ink`, `gold-soft`) only marks the #1 of the ladder, "Vous",
  the mobile search button and the focus ring in dark — not MVPs, not primary buttons. **Result
  colours** (`win*`, `loss*`) only on what is won or lost; a decorative figure is `ink`. `night`
  (`bg-night`, `text-on-night`, `text-on-night-2`, `text-on-night-win|loss|gold|blue`) is the band that
  stays dark in both themes: footer, tooltips, the mobile bar, the heroes, pills over art. `ink` is
  body text and flips with the theme — `bg-ink text-paper` is the inverted primary button.
- **Type**: Archivo with its width axis (wdth 62–125, served by `@nuxt/fonts` through
  `variableAxis`) and Geist Mono. Roles: `type-d1` / `type-d2` / `type-d3` (wide 118 % titles),
  `type-title` (card titles), `type-body`, `type-small`, `type-label` (eyebrows), `fig` (every figure:
  condensed 72 %, tabular) and `type-mono` (times, durations, patches, Riot tags, ids).
- **Radii** `rounded-1` 4 px (text badges, items) · `rounded-2` 6 px (buttons, fields, segmented
  controls) · `rounded-3` 10 px (palette, tooltips, bands) · `rounded-4` 14 px · `rounded-5` 18 px
  (cards). A child is never rounder than its parent. `rounded-full` is reserved for avatars, number
  chips (LP, gap, win rate, level, position), player filter chips and the live dot.
- **Surfaces**: cards are `rounded-5 bg-surface shadow-card` with a faint line (`UiPanel`). The
  floating shadow (`shadow-float`) is for the search palette, modals, menus and tooltips only.
- **Text over splash art has no halo.** It sits over a scrim (`bg-scrim-side` on the heroes with the
  identity on the opaque side, `bg-scrim-rise` where art ends in the night band, `bg-photo-scrim` on
  the podium) or on a night pill (`bg-night/80 text-on-night`). The element holding the art carries
  `data-photo`, which `docs/canopee/tools/contrast-audit.mjs` uses to test the text over it against
  both a white and a black picture. Splash art appears on the podium, the player of the week, the
  three heroes (profile, match, NuzLoL run), NuzLoL's capture reveal and the NuzLoL hub's banner
  (the lead champion of the three best runs), nowhere else. NuzLoL's cards use the champions'
  loading-screen art instead (`NuzlolPortrait`, over the `nz-art-fade` gradient).
- **NuzLoL skin.** The NuzLoL pages (`/nuzlol`, `/nuzlol/run/[id]`) do not look like Canopée: they
  wear the standalone NuzLoL app's game-like look, which the players asked for. Its raw values are the
  `--nz-*` tokens in `main.css` (dark panels, red actions, gold accents, violet-pink shinies),
  identical in both themes — the NuzLoL space stays dark, like `night` — and mapped as `nz-*` colours
  (`bg-nz-panel`, `text-nz-gold`, `border-nz-line-2`…). Rules:
  - Each page's root is `nz-skin nz-stage`, full-bleed between the header and the footer. `.nz-skin`
    (in the base layer) re-points every Canopée name at the NuzLoL palette, so a `UiSwitch`, a
    `UiEmptyState` or a `text-ink` inside it draws dark without a second vocabulary. A teleported
    NuzLoL dialog (`NuzlolModal`) carries `nz-skin` itself, since it leaves the page's tree.
  - Its utilities: type `nz-huge` / `nz-title` / `nz-cond` / `nz-kicker` / `nz-label` / `nz-num`
    (the zip's own Barlow Condensed, in capitals; running text is Inter — both served by
    `@nuxt/fonts` and used only under `.nz-skin`, through `--nz-font-cond` / `--nz-font-sans`);
    surfaces `nz-panel`, `nz-panel-gold`, `nz-panel-red`; actions `nz-btn` (red, the call to
    action), `nz-btn-ghost`, `nz-btn-light`, sized by `nz-btn-sm` / `nz-btn-lg` (variables, so the
    order Tailwind emits them in never matters); `nz-input`, `nz-chip`, `nz-tag` (over art),
    `nz-art-fade`, `nz-card-back` (a face-down starter), `nz-coin`, `nz-ping`, `nz-holo`,
    `nz-shiny-frame`, `nz-shiny-tag`, `nz-glow-gold` / `nz-glow-red`, `nz-shadow`, `nz-stone-frame`,
    and the game bar's `nz-bar-btn` / `nz-menu-item`.
    NuzLoL components use native `<button class="nz-btn">` rather than `UiButton`.
  - Colour roles inside it: **red** is the action and the danger (buttons, the tab underline, the
    case-opening needle, a selected card, a loss); **gold** is NuzLoL's accent — wins, levels, shop
    gold, links, captures, the current palier — so Canopée's "four uses of gold" do not apply there;
    **violet-pink** (`nz-shiny`, `nz-holo`) marks a shiny and nothing else, never gold; green is a
    gain (LP, a met goal), amber a caprice or a risk, teal a shared game.
  - Motion is the zip's too, and only there: cards lift 2–6 px on hover, starters flip face up, the
    capture art arrives overexposed, and a few loops run (the open-wheel dot, the "here" pin, the shiny
    sheen, a rocking egg, a paused run's pulse). `prefers-reduced-motion` still stops them all.
  - **The mountain, `NuzlolScene`**, is a port of the zip's `scene.js`: `nuzlolScene()` in
    `app/utils/lol-nuzlol-scene.ts` builds the trail (one medallion per game, the weather of the last
    results, the road to Challenger) as SVG on a 600 px frame, and the component scales it to its
    height, pans it by drag and wheel (the wheel walks the trail until an end, then the page scrolls)
    and emits `game` on a step. Ten steps ahead (`dto.upcoming`, closer together, the last game held at
    40 % of the view so most of them show) carry what each game is worth — a wheel for a capture game,
    chevrons for double XP, a target and its gold for an objective — with the details on hover; without
    `upcoming` (an older API) they are question marks. It is a game screen: full bleed, frameless (no
    border, no radius), flush under the game bar.
    **Nothing in it is drawn by hand: League's own art, from Community Dragon.** A hand-drawn landscape
    was tried and rejected as AI slop; do not bring trees, rocks or flags back.
    - The landscape is the client's lobby paintings (`ART`): the Rift's valley by night (Unranked to
      Silver), the Rift at dusk (Gold to Emerald), the Howling Abyss (Diamond and up). The component
      cross-fades to the painting of the stretch in the middle of the view (`artZones`, `data-art`).
      The lobby screens carry the client's side panel and a top band, cropped off in CSS, and are
      dimmed for the client's UI, brought back up with a `filter`.
    - Tiers are the official rank emblems (`tierEmblemUrl`): a milestone per tier, a crest on a
      rank-up or a badge, Challenger's at the summit.
    - Easter eggs (`app/utils/lol-nuzlol-scene-monsters.ts`): jungle camps per tier (wolves, Krugs,
      buffs, the scuttle crab, drakes, the Herald, grubs, Atakhan, the Elder, the Poro King in the
      snow), a plant or a ward now and then, and Baron Nashor at the foot of Grandmaster. Each one is
      the game's round HUD portrait in a gold hextech frame, like the in-game camp icons, named on
      hover (`<title>`), in the band under the trail.
    - Over the art, the trail is client UI: a hextech gold route (dotted ahead), navy plates with a
      gold edge, medallions and callouts in the champions' UI colours.
    Its rules live in `app/assets/css/nuzlol-scene.css`; the client's UI colours (navy, hextech gold)
    and the weather are written in those two files, not as tokens. That is the one exception to the
    rule below.
  - Still no raw colour in a `.vue` file: a new NuzLoL colour is a `--nz-*` token first.
- **Motion**: state transitions 120–200 ms with `ease-out`; no spring, no hover lift, no decorative
  loop. The one orchestrated moment is the ladder reordering (620 ms, `ease-glide`, FLIP). The live dot
  and spinners are the only infinite animations. `prefers-reduced-motion` is honoured globally. The
  NuzLoL skin is the one exception (see "NuzLoL skin").
- **Primitives** live in `app/components/ui/` and are used through their `Ui` prefix: `UiButton`
  (primary / secondary / quiet / gold / night, sm / md / lg, `busy`), `UiSegmented` (`v-model`),
  `UiSwitch` (`role="switch"`), `UiPlayerChip`, `UiPanel` (props `title`, `heading-tag`, `title-id`,
  `meta`, `link-to`), `UiStatus` (Vous, Smurf, Archivé, En partie, +N), `UiSkeleton`, `UiEmptyState`
  and `UiErrorState` (props `title`, `description`, `retry-label`, or an `actions` slot). Domain
  indicators: `LolLpBadge`, `LolFormPills` (oldest game left), `LolRankEmblem`. The admin space keeps
  `AdminButton` / `AdminSwitch`, drawn like their `Ui` counterparts (an `AdminButton` that is `busy`
  is also disabled).
- **Light is the default theme**, and the `.dark` class on `<html>` switches every raw value. The
  toggle sits in the header; `public/theme-init.js` applies a stored `dark` choice before first paint
  (`error.vue` loads it too, since it replaces `app.vue`). Only the `dark:` variant exists.
- Read and write the theme through `app/utils/theme.ts`; never test the class by hand.
- Container queries over viewport breakpoints for anything that lives in columns of varying width
  (ladder 560 / 640 / 760 px, game card 600 / 700 px): `@container` on the parent, `@min-[560px]:` on
  the children.
- Custom breakpoint `rail:` (1100px, where the dashboard gains its side rail) is declared in **rem**
  (`68.75rem`). Tailwind cannot sort a px breakpoint against its rem ones: in px it was emitted
  before `md:`, which then always won.
- Any section or value rendered without a backing API field MUST be flagged with
  `app/components/ui/MockBadge.vue` (place it inside a `relative` parent; it self-positions
  top-right). Never present fabricated data as if it were live. Nothing currently needs it: the home
  page used it while `/lol/Home` lacked the per-day data, active players, last week's win rate, live
  games and top players, until the API shipped them (2026-09-25).

## Code Quality Constraints

- Always use `import type` for type-only imports.
- Prioritise Tailwind utility classes over inline styles.
- Avoid heavy transformations in templates; use computed properties or composables.
- Map errors to `AppError`; ignore deliberate cancellations with `isAbortError`.
- Long-running or filterable views must pass an `AbortSignal` so a late response cannot overwrite
  newer state. Every `GameOnClient` method accepts one.
- `eslint .` and `vue-tsc --noEmit` must both be clean before a change is considered done.

## Build, Checks & Tests

There is **no CI pipeline**: delivery is manual, so these checks only run when someone runs them.
Treat the list below as the gate before any deploy, and run all of it — nothing else will.

```bash
npm run lint            # must be 0 errors and 0 warnings
npx vue-tsc --noEmit    # must be clean
npm run sync:rules:check  # generated instruction files still match their source
npm audit --omit=dev --audit-level=high
npm run build           # required before the e2e suite; it boots .output
npm run test:e2e
node docs/canopee/tools/contrast-audit.mjs http://localhost:3000/ http://localhost:3000/stats \
  http://localhost:3000/summoner/<id> http://localhost:3000/game/<matchId>/<playerId>
```

- The contrast audit (last line, against a running server) checks every visible text against WCAG
  AA at 1440 and 375 px in both themes, through scrims and pills; it exits 1 on any failure.
- Tests target the **production build**, not `nuxt dev`: the CSP nonce, SWR route rules and real 404
  status codes all behave differently under Vite's dev middleware.
- `tests/smoke.spec.ts` needs **no upstream and no secrets** — it passes with no GameOn API and no
  Keycloak. Keep it that way: it is the part of the suite that can always be run. The specs needing
  live data skip themselves when `NUXT_PUBLIC_GAME_ON_API_URL` is unset, so source `.env` first to
  exercise those.
- `reuseExistingServer` is on, so a server already listening on the port is reused — and with it a
  possibly stale `.output`. Rebuild before a run whose result has to be trusted.
- The Dockerfile uses `npm ci`, Node 24 LTS, runs as `USER node`, and carries a HEALTHCHECK against
  `/healthz`. The runtime image holds only `.output` — no `node_modules`, no package manager.
  **Nothing builds or boots this image automatically**; verify it by hand when it changes.
- No `NUXT_PUBLIC_*` value is baked in at build time; all are read from the environment at container
  start, so one image is promotable across environments. Do not reintroduce build args for them.

## Pitfalls

Each of these is easy to reintroduce and hard to diagnose.

- **`useSeoMeta` must come after the refs it reads.** Placing it above a `const` it dereferences hits
  the temporal dead zone; unhead then has no head entry and crashes on unmount with
  `Cannot read properties of undefined (reading 'dispose')`, taking hydration down with it.
- **Register lifecycle hooks before any top-level `await`.** After an await there is no active
  component instance and the hook is silently dropped.
- **`createError` inside a `useAsyncData` handler never reaches Nuxt.** `useAsyncData` captures it
  into `error`, so the response stays 200. Inspect `error.value` after the call and throw at setup
  level to get a real 404.
- **The GameOn API answers `204 No Content` for unknown ids**, not 404. Treat an empty successful
  response as "not found".
- **Inline scripts need the CSP nonce.** Nuxt emits inline bootstrap scripts whose content changes
  per render, so `script-src 'self'` alone breaks hydration. The nonce is issued in
  `server/plugins/csp.ts` during the render — not in middleware — so it stays in step with the
  SWR-cached HTML. `type="application/json"` blocks are inert and need no nonce.
- **Match DTOs key on `matchId`, not `id`.** `id` is absent on the paginated match endpoints, so
  reading it yields `undefined` and any derived URL is silently malformed.
- **Participants outside the crew have a `null` `playerId`.** Build `/game/<matchId>/<playerId>`
  links from a tracked player's own match list, not from `/lol/match/last`.
- **The game tabs are `<button role="tab">`.** Query them with the `tab` role; `getByRole('button')`
  finds nothing.
- **Custom games carry a poorer payload than match-v5.** They are imported from the LoL client, so
  ping counters, `consumablesPurchased` and the timeline's `championStats` are simply absent and
  read back as 0. A 0 from one of those fields means "never recorded", not "none": hide the value
  rather than rendering it. `bestParticipant` only sorts, so it happily crowns a random player when
  every score is 0 — guard on a value strictly above 0 before awarding anything.
- **Queue ids above 3000 are custom lobbies.** Riot does not document them, so only `QUEUE_LABELS`
  in `app/lib/utils/lol.ts` can name them. The `queues` fallback behind it needs `fetchQueues()` to
  have run on the current page — it is not loaded globally, and a page that forgets it falls all the
  way through to a raw `Queue <id>`.
- **Percent-encoded path traversal is the case that matters.** HTTP clients collapse a literal `../`
  before sending, so only `%2f`-encoded separators reach the proxy's guard.
- **The coach's first `404` is nominal, a later one is a failure.** On the initial read it means
  "nobody has asked for this analysis yet" and is the state that offers the button, so map
  `statusCode === 404` onto `null` inside the `useAsyncData` handler or the tab reads as broken. The
  same `404` seen *while polling a queued slot* means the opposite: the API gave up after five
  consecutive refusals from the model. Render the two differently, or an abandoned generation is
  indistinguishable from the starting state and the player re-clicks forever.
- **The coach queues, it no longer generates during the request.** A generation takes ~50 s and the
  model's free tier allows 5 requests/minute, so the API serialises the work behind one consumer.
  Both routes answer immediately; a `202` carries `LoLCoachQueueStatusDto` and `$fetch` resolves on
  it like any other body, which is why `getCoachReport`/`generateCoachReport` return the
  `LoLCoachResponse` union and every call site discriminates through `isCoachQueued`. The API
  deduplicates on `(matchId, playerId)`, so a second click returns the existing position.
- **`estimatedWaitSeconds` moves between polls.** It is a rolling average of the last ten real
  generations, not a constant: render whatever the latest poll carried instead of freezing the first
  value. Below ~90 s show seconds, above it minutes.
- **A `setInterval` poll must die with the component.** `onBeforeUnmount` clears the interval as well
  as calling `abort()`; an interval that survives keeps hitting the API for a destroyed view.
- **NuzLoL's randomness is the API's.** The wheel strip, the starter cards and the live drops only
  *show* a draw the API already made (deterministic seeds, so a reload or a second tab agree). Never
  roll anything in the browser: the strip's filler tiles are the one random thing, and they are
  decoration around a winner the API chose.
- **A NuzLoL refusal is a sentence for the player.** The API answers `{ message }` in French with a
  4xx (`NuzlolEngineException`); the run page shows it as a toast. A 5xx or a network failure gets a
  generic sentence instead.
- **The League client's PUUID is not JungleDiff's.** The client knows an account by its raw PUUID (a
  36-character UUID); the API stores the one Riot's web API serves, encrypted per API key (78
  characters). They never compare equal, so anything the desktop app sends names the account by its
  Riot ID too (`riotId`, "Name#TAG"), and the API resolves it with `LoLClientAccountResolver` (the
  player's main or smurfs, PUUID first, then Riot ID) before using the stored PUUID downstream. The
  custom game import already matched on Riot IDs for the same reason. A first build compared PUUIDs and
  refused every skins list as "un autre compte". The same holds in the page: `DesktopClientPanels` finds
  the player in a stored custom game by Riot ID, never by PUUID. The app only ever sends a full
  "Name#TAG" (`parse::riot_id`; no bare name, no empty tag), and a ranked reading after a game is only
  taken while the same account is still signed in, so a client restarted on another one never mixes
  two accounts.
- **Undo only covers deterministic steps.** The API drops the undo point on a wheel spin, a purchase
  or an item use, or undoing would re-roll them. `canUndo` says when it is offered.
- **rAImmus' `noteSur10` is not the header's rating.** The header shows
  `LoLGameParticipantStat.Rating`, computed and reproducible; the coach's is editorial and can
  diverge by several points on the same game. Render it explicitly as rAImmus' opinion, or not at all.
- **`pointsForts` is legitimately empty sometimes.** The coach is told not to invent a compliment, so
  an empty array is an answer: render a sentence for it rather than an empty list.
- **The two "inclure les smurfs" toggles are not the same mechanism, on purpose.** On `/stats` it is
  a real API parameter (`includeSmurfs`; at `false` the secondary accounts leave the records
  entirely, and `totalGamesAnalyzed` / `totalPlayersTracked` / `topChampions` move with them). **Both
  toggles default to excluding smurfs**, against the API's own default of `true`: the records rank
  the crew's main accounts, and a smurf in a low-elo bracket distorts every award it touches. Because
  the front-end default is the opposite of the API's, the query string carries the opt-**in**
  (`includeSmurfs=true`) while the client always sends `includeSmurfs=false` upstream — the two
  directions are easy to confuse. On `/` it is a
  **view filter inside `CrewLadder`** (`buildLadder` in `app/utils/lol-ladder.ts`) and must stay one: `useLolStore.fetchPlayers()` has to keep
  returning every account, because `LolPlayerHeader` and `LolGameDetailsPlayer` walk `players` to
  climb from a smurf to its main and the home feed (`buildFeed`) uses it to tell a crew participant
  from an outsider — filtering the store breaks the smurf badge and makes a smurf's games read as non-crew.
  The store's cache is temporal and ignores its arguments, so a `fetchPlayers(includeSmurfs)` would
  additionally serve the previous call's list for a minute. `/lol/Home` has no such parameter at all:
  its `crewRecords` always include smurfs, and passing one does nothing.
- **Crew scoping is already total; there is nothing to filter.** `GET /lol/summoner` takes
  `includeOutOfCrew` and defaults it to `false`, and `GameOnClient.getLeaguePlayers` pins it anyway so
  the assumption lives in the call. `GET /lol/Stats/global` has no crew parameter at all **because it
  needs none**: its records already contain only crew members (verified — none of the out-of-crew ids
  appears in any award). Do not add an `inCrew` filter on either side; there is nothing for it to
  remove, and on `/stats` no parameter exists to carry it.
- **A component that copies a prop into a `ref` freezes on the first value.** The former
  `home/StatCard.vue` did exactly that for its count-up animation and kept rendering the first figure
  it was mounted with, plainly wrong as soon as a filter re-queried the week. Count-ups now go through
  `useAnimatedNumber(() => value)`, which watches a getter. It starts on the real value rather than
  0, because the server already painted it; only later changes animate. Look for this pattern before
  blaming reactivity on the store or on `useAsyncData`.
- **Anything that depends on the viewer renders after mount on `/`.** The page is served from a
  shared SWR cache, so a "Vous", a "Vous êtes 3e" or a relative "il y a 4 min" rendered on the server
  would be cached and shown to everyone. `CrewLadder` resolves the current player behind an
  `isMounted` flag, the header keeps its account pill in `<ClientOnly>`, the sync chip only gets its
  clock in `onMounted`.
- **Under `nuxt dev`, the first load of `/` after an edit is the pre-edit render.** The SWR rule also
  applies in dev: the server answers with the cached HTML and revalidates behind it, so the client
  hydrates new code over old markup and logs hydration mismatches. Reload once more before chasing
  them — and if they persist, add a throwaway query string (`/?v=2`): the response carries
  `last-modified` without `max-age`, so the browser may replay its own heuristic cache of the old
  page even after the server has revalidated.
- **Entrance animations start from the server's state.** Bars, the win-rate ring and the rank-scale
  dots grow from 0 through `useEntered()`, a flag that is `false` on the server and on the first
  client render and flips after mount — so hydration matches and the transition plays from what was
  painted.
- **`/lol/Home` is asked for `window=Last7Days`, and everything it returns is ranked-only.** The
  API's default is the calendar week (Monday 00:00 Paris to now, against the previous full week —
  five days against seven on a Friday), which GameOn-Front still uses; the client writes `window`
  only when it departs from that default. With `Last7Days`, `weeklyActivity` and `factOfTheWeek` run
  from six days ago 00:00 Paris to now against the seven days before, and `windowStart` / `windowEnd`
  say so: the period chip is built from them, not from the reader's clock. Every figure counts
  Solo/Duo and Flex only, hence "parties classées". The ladder's `lpChange7Days*` is also a rolling
  7 days, on rank snapshots.
- **The window fields are optional on purpose.** `windowStart`, `days`, `activePlayers`,
  `winsLastWeek`/`lossesLastWeek` and `topPlayer` only exist on API builds from 2026-09-25; an older
  build ignores `window` and answers for the calendar week. Front and API ship separately, so the page
  degrades (no period chip, no per-day charts, no "surtout") instead of throwing — a missing
  `windowStart` fed to the date helpers is exactly what once turned `/` into a 500. **Deploy the API
  first.** `LiveStrip` likewise stops polling on a `404` from a build without `/lol/live`.
- **A day's `netLpChange` of `null` is not 0.** It means no account had a comparable pair of rank
  snapshots that day: the bar is simply not drawn. A genuine 0 is a flat grey tick.
- **`activePlayers` and `topPlayer.player` carry identity fields only** (ranks, form and
  `mainChampionName` are empty), and `mainChampionName` is only served by `GET /lol/summoner`: the
  podium and the player of the week read it from `useLolStore().players`, never from the DTO at
  hand. It replaced one `GET /lol/summoner/{id}?period=Month` per podium player.
- **`LiveStrip` is client-only and polls every 60 s**, the API's own cache duration: baked into the
  SWR-cached HTML of `/`, it would stack a minute of staleness on the API's. Its clock runs from
  `gameLengthSeconds` + the time since `retrievedOn`; `gameStart: null` means the loading screen.
- **Dates on the dashboard are Paris dates.** `app/utils/date.ts` formats and groups in
  `Europe/Paris` explicitly: a UTC server would put a 00:30 game under the previous day while the
  browser put it under the right one.
- **The smurf predicate lives in `app/utils/lol-smurf.ts` (`isSmurf` / `smurfIds`) and is the only
  copy.** It reads `!!primaryPlayerId && primaryPlayerId !== id && primaryPlayerId !== 0`; the two
  extra guards are load-bearing, because the API returns a self-referencing or zeroed
  `primaryPlayerId` on some mains and the short `!!primaryPlayerId` form would crown them smurfs.
  Import it, never re-inline it.
- **The home's smurf toggle is page state, not component state.** It lives in `index.vue` and reaches
  `CrewLadder` through `v-model:include-smurfs` and `RecentGames` through a plain prop, because one
  click has to move the whole dashboard. Only the ladder is still filtered in the browser, and only
  because the store has to keep every account for the smurf badge and the main-account links;
  `/lol/Home` and `/lol/Match/last` are both re-queried instead.
- **`/lol/Match/last` takes `includeSmurfs` and refills the page.** It drops a match only when
  **every** crew participant in it is a secondary account — a smurf playing alongside a main is still
  that main's game — and then tops the page back up with older matches, so a page of `size` stays a
  page of `size`. That refill is exactly what the earlier client-side filter could not do, and the
  reason this belongs in the request.
- **Changing that flag must reset the component's pagination.** `RecentGames` keeps its extra pages
  in a local `crewExtra`; those rows were fetched under the previous flag, so a `watch` on the prop
  clears them and sends `crewPage` back to 1 (and drops a smurf picked in the player chips). Without
  it, smurf-only games stay stranded in the list after being excluded and the next `loadMore` resumes
  from the wrong offset. `loadMore` forwards the flag too, or page 2 silently contradicts page 1.
- **The feed shows one card per game, not per crew member.** `/lol/Match/last` returns games, and a
  five-stack would otherwise fill the page with the same match. `buildFeed` (`app/utils/lol-feed.ts`)
  tells each game from its first crew member — a main account first when smurfs are excluded — and
  counts the others as a "+N" chip. A player chip switches the source to
  `/lol/match/player/{id}`, paginated separately, and the card then belongs to that player.
- **"Sans LP" is a statement, so it is only printed when true**: a remake or an unranked queue. A
  ranked game whose `rankChange` is `null` prints nothing, as everywhere else. A day heading sums the
  LP of its known games and omits the chip when none is known.
- **`GET /lol/Home` now takes `includeSmurfs` (default `true`) and `includeOutOfCrew` (default
  `false`)**, and the flag reaches the weekly activity, the fact of the week *and* `crewRecords`, so
  one re-query moves the whole dashboard. Note the API's Swagger document can lag behind the running
  build — the parameter bound and worked while `/swagger/v1/swagger.json` still listed none. Test the
  behaviour, not the schema.
- **A store loader that takes a filter must memoize that filter next to its timestamp.** `isFresh`
  only looks at the clock, so `fetchHomeStats` and `fetchLastMatches` each compare a stored flag
  (`homeStatsIncludeSmurfs`, `lastMatchesIncludeSmurfs`) as well; without it a toggle flip inside the
  60 s window is answered with the previous flag's data and the UI silently does nothing. The flag is returned from the store like the
  timestamps, so the hydrated client agrees with the SSR payload. The `useAsyncData` key stays static
  and `watch: [includeSmurfs]` is what re-runs the handler.
- **The coach keys on the route's `playerId`, not the selected player.** The Performance picker walks
  all ten participants, but eight of them have no GameOn `playerId` and the API answers 404.
- **A participant's `rankChange` is `null` far more often than not, and `null` is not 0.** The API
  sets it only for a tracked player on a Solo (420) or Flex (440) game whose LP it could pin to that
  game; several games between two rank refreshes leave it `null`. Render nothing for `null` — 0 is a
  genuine result (a loss at 0 LP under demotion protection) and gets its own neutral "0 LP" badge.
  Compare promotions on `divisionScore` (tier + division), never on the LP figure: Gold I 90 LP →
  Platinum IV 10 LP is a climb whose LP number drops. `rankBefore`/`rankAfter` are meaningless from
  Master upwards, which `tierLabel` and `divisionScore` already ignore.
- **The per-game LP bars keep every game, known or not.** `rank/changes` lists ranked games oldest
  first, and an entry with `rankChange: null` was played — only its LP are unknown. It keeps its slot
  on the axis as a grey bar straddling the baseline (a genuine 0 is a flat tick), and it is left out
  of the win/loss averages instead of counting as 0. Solo and Flex are two calls, not one
  `queue=All`: `limit` applies to the merged list, and a busy Solo queue would crowd Flex out of it.
  Both follow the page period through `days` (7 / 30 / none), like the sparkline.
- **Tier names are English on purpose.** `tierLabel` prints "Emerald II", matching the rank cards,
  the ladder and the LP charts; the LP badge reuses it rather than introducing a second, French
  vocabulary ("Émeraude") for the same tiers.
- **One game card for the home feed and the profile history: `LolGameCard`.** The home's version is
  the reference; the profile once had a card of its own and the two drifted apart (backgrounds,
  result label, LP column). Both lists feed it a `FeedEntry` from `buildFeed` — the profile passes
  its own `playerId`, so every card is that player's and the other crew members become the "+N"
  chip — and the profile sets `:show-player="false"`, titling the card with the champion instead of
  a name repeated on every row. Its breakpoints are container queries (600px for the KDA / clock
  columns, 700px for the items), so the list around it must be an `@container`: the profile's rail
  takes 376px from the history column on desktop.
- **`LolGameCard`'s text column needs its `minmax(0, 1fr)` track and `min-w-0` chain.** Without
  them the title's `truncate` never engages: its min-content width propagates up, and the chips
  beside the result push the KDA off the card.
- **The hero's splash is read once.** `LolPlayerHeader` prefers the crew list's `mainChampionName`
  and falls back to the profile's first `championStats` entry captured at setup — that list follows
  the period filter, and the backdrop must not change when the period does.
- **Charts drawn in a `preserveAspectRatio="none"` SVG stretch anything round.** The match page's
  line charts scale their 800×220 view box to the card, so a `<circle>` becomes an ellipse: their
  hover dot is an absolutely positioned `<span>` over the SVG, and their strokes carry
  `vector-effect="non-scaling-stroke"`. Keep both when adding a chart of that kind.
- **The gold race keeps one DOM order.** Its rows are laid out by `top` from their rank, but iterated
  in roster order: re-sorting the elements themselves would re-insert them and skip the slide.
- **Clip paths are document-wide ids.** `LolGameGoldChart` builds its two masks from `useId()`; a
  hard-coded id would be shared by any second instance.
- **A misspelt prop on a `Ui*` primitive fails silently.** Vue passes an undeclared prop through as
  an HTML attribute and `vue-tsc` does not flag it, so `<UiErrorState message="…">` rendered no
  description and `<UiPanel title-tag="h3">` the default `h3` by luck. Check the primitive's
  `defineProps` when using one.
- **`ink` means body text now.** The v7 always-dark band was renamed `night`; a `bg-ink` meant as a
  dark band paints the body-text colour, which inverts in dark. Use `bg-night` for what must stay
  dark in both themes.
- **Theme variables resolve on `:root`.** `@theme` names point at raw values that `:root.dark`
  redefines; moving the `dark` class to `<body>` would leave every token on its light value.

- **`PATCH /player` (admin) overwrites the whole account.** It writes `fullName`, `nickname`,
  `keycloakId` and `archived` from the body, so the admin space always sends the account as read —
  a partial body detaches the Keycloak user or blanks the name. Its model validation also rejects an
  empty `fullName` or `nickname`, which is why nickname and full name are only offered on an
  account with a Keycloak user (smurfs have no full name). It is called only when one of those two
  changed, with `archived` as read.
- **Archiving goes through `PATCH /player/{id}/archived?archived=`**, which touches that flag alone,
  for LoL and Valorant at once (PeekDiff drives the same flag, and the same crew and smurf fields:
  an account archived or taken out of the crew there is so here too, by design). API builds before
  the `features/valorant/admin-and-economy` merge lack the route and answer `404`; until it is
  deployed everywhere, `AdminAccountModal` falls back to `PATCH /player` on that `404`, which is also why the archive
  switch is still offered only on accounts with a Keycloak user.
- **`PATCH /player/me` answers `409` when the Riot ID belongs to another account, and then saves
  nothing**, nickname and full name included. Decide on the status: the body is an English sentence.
  `/settings` therefore uploads the picture only after a successful `PATCH`, or a refused save would
  still change it. Older API builds answer `200` with the account unchanged instead.
- **`PATCH /lol/summoner/{id}/admin` answers `200` even when it changed nothing** — when Riot does
  not know the Riot ID, or another account already holds it. Compare the Riot ID it returns with the
  one sent (`sameRiotId`) before reporting success.
- **The same route must not be used on an account without `keycloakId`.** The API looks the account
  up again by `keycloakId`, and a `null` one matches the first Keycloak-less account in the database
  — another smurf. The admin space disables the Riot ID field there; unlink and relink instead. This
  is an API bug, not a front-end rule to relax.
- **`GET /lol/summoner` filters `archived` by equality and drops accounts without a Riot PUUID.**
  There is no "both": the admin space asks for each value and concatenates. An account whose owner
  signed in but never set a Riot ID is invisible to it.
- **A forced coach regeneration is invisible to `GET`.** `GET /lol/coach/...` reads the stored report
  before the queue, so while a `force=true` slot waits it keeps answering `200` with the **old**
  report, never `202`. The admin space tracks it by `generatedOn` changing, with the `POST`'s own
  estimate as its only wait figure, and stops after `max(3 × estimate, 5 min)` ("Toujours l'ancien
  rapport"), since an abandoned regeneration leaves no trace at all. Never poll the `POST` instead:
  once the slot is done, a second `force` call pays for a second generation.
- **Link / unlink refusals are plain sentences.** `POST /lol/summoner/{id}/smurfs` answers two
  different `404`s and two different `409`s with an English message body; `linkSmurfErrorMessage`
  reads it only to tell them apart and words them in French.
- **A match resync on a match the API does not store is a `500`,** and so is one Riot does not serve
  (every custom game): the handler throws. The admin card says so rather than "server error".

## Known Gaps

- **No search by name on the API.** Only `GET /lol/summoner/{id:int}` exists, so the crew search
  palette resolves nicknames locally against the crew list (`filterPlayersByName` in
  `app/utils/player-search.ts`). It finds crew members only, and local resolution does not scale past
  the crew.
- **The feed filters count ranked games, the feed lists every queue.** A chip's count is the player's
  `activePlayers[].games` (ranked, 7 days); players seen in the feed without a ranked game get a chip
  without a count. There is no per-player "all queues over 7 days" figure upstream.
- **No CI pipeline.** Delivery is manual by choice; lint, types, audit, build and the e2e suite only
  run when someone runs them. Nothing verifies the Docker image builds or boots.
- **Only the desktop app reads the League client**, released for macOS and Windows (`desktop-v1.1.0`,
  see "Desktop app" under Features). In a browser, NuzLoL has no live status, no owned skins and no sync
  the moment a game ends.
- **NuzLoL's run lock is in-process.** The API serialises actions on a run with an in-memory lock,
  which holds only while the API runs as a single instance.
- **No error tracking.** Failures are reported through `console.error` only, which in production goes
  to stdout and is lost. This is the largest remaining hole.
- **No rate limiting on `/api/gameon`.** The allowlist bounds paths, not request volume. The coach
  `POST` is the one endpoint where that actually costs money; the API's own queue and its
  `(matchId, playerId)` deduplication now bound the spend, and only the crew's own authentication
  stands in front of the endpoint itself.
- **Only the admin space regenerates a coach report.** The API takes `?force=true` on the `POST` but
  honours it only for `gameon_admin`; the match page never sends it, so there a report written from a
  bad payload stays as it is and the button only ever reloads the stored one. `/admin/coach` does.
- **The admin space cannot see everything the mock-up would like**: no operations log, no full
  coach queue, no health or quota figures, no Keycloak user or role management, no cache purge
  ("Pas encore possible" on its overview), and no API version to print beside the front's. The API
  also manages the changelog (`/Changelog`, admin writes) and serves `GET /Admin/dashboard`, but the
  mock-up uses neither and the proxy allows neither prefix.
- **A `404` on the coach `POST` means the API does not have that match**, or that player did not play
  it — not that the endpoint is missing, and not the abandoned-generation `404` the poll can see. Check which API the server is actually proxying before
  reading it as a front-end bug: `NUXT_PUBLIC_GAME_ON_API_URL` in the process environment wins over
  the one in `.env`, and an older deployment answers `404` to the coach routes at every verb.
- **No sitemap; `robots.txt` allows everything.** No image optimisation pipeline either.
- **`app/components/home/LiveGameCard.vue` is unreferenced.** Left in place because the name suggests
  an in-progress feature; ask before deleting.
- The GameOn API itself (open CORS, mostly anonymous LoL endpoints) is a separate repository and out
  of scope — `GameOn-Front` consumes it too, so changes there need its own discussion.

## Environment

Required: `NUXT_PUBLIC_GAME_ON_API_URL`, `NUXT_PUBLIC_KEYCLOAK_AUTHORITY`,
`NUXT_PUBLIC_KEYCLOAK_CLIENT_ID`, `NUXT_PUBLIC_KEYCLOAK_REALM`.
Optional: `NUXT_GAME_ON_API_URL` (overrides the proxy target server-side),
`NUXT_KEYCLOAK_CLIENT_SECRET` (only for a confidential Keycloak client; empty means public + PKCE),
`NUXT_PUBLIC_PEEK_DIFF_URL` (target of the PeekDiff button, `https://val.junglediff.fr` by default),
`NUXT_PUBLIC_DESKTOP_DOWNLOAD_URL` (the desktop app's download, the repository's latest GitHub release by
default), `NUXT_DESKTOP_RELEASES_REPO` (the repository whose `desktop-v*` releases feed the updater,
`LeadOn/Jungle-Diff` by default).
The Keycloak client must allow `<origin>/api/auth/callback` as a redirect URI.

`typescript` is pinned to `^6.0.3` on purpose: `typescript-eslint` (via `@nuxt/eslint-config`) still
declares `typescript >=4.8.4 <6.1.0` and crashes under the v7 "Corsa" line. Re-check that peer range
before bumping.

`overrides` in `package.json` force two transitive dependencies past advisories their parents' ranges
cannot reach (2026-12-07, version 1.10.0): `tar` `^8.1.5` under `@mapbox/node-pre-gyp` (which asks for
`^7`; Nitro's file tracer only uses its binary lookup, never `tar`) and `minimatch` `^11.0.11` under
`readdir-glob`. Both are build-time only. Drop each one as soon as its parent allows the fixed range,
and rerun `npm audit` and `npm run build` after touching them.
