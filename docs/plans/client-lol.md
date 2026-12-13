# Client LoL : la page /desktop redessinée, et ce que le client sait sur le profil

Plan rédigé le 2026-12-13 à partir de la maquette validée
([canvas « Client LoL, proposition de redesign »](https://claude.ai/artifact/SVyQHx7cC7WK4npw6tP9Ch), artboards
« Page /desktop » et « D'où vient chaque donnée »), comparée au code de `main` (`1182c61`, site), de l'app 1.4.1
(`desktop/src-tauri`) et de l'API 8.9.0 (`GameOn-API`, `5e9dc3f`). Rien n'est encore implémenté. Mis à jour le même jour : splits relevés sur le client, import OP.GG par son MCP officiel, prémades abandonnés ; puis les apports du MCP d'OP.GG ([opgg-mcp.md](opgg-mcp.md), lot D).

Le découpage en livraisons, le contrat entre l'API et le site et les fichiers à écrire de chaque côté sont dans
[client-lol-implementation.md](client-lol-implementation.md), qui fait foi pour les versions et les migrations.

Trois chantiers : l'**API** (stocker, servir, lire Riot et OP.GG), l'**app de bureau** (lire plus du client), le
**site** (la page /desktop, le profil, la page de match). Ordre de livraison habituel : API, puis site, puis app.

---

## 0. Principes

1. **Une donnée, une source.** Ce que l'API publique de Riot donne (maîtrise, défis, niveau, icône, rang
   actuel) vient de Riot, par l'API GameOn, pour **tous** les comptes du crew, avec ou sans l'app. Le client ne
   sert qu'à ce que Riot ne publie nulle part. On ne lit jamais la même donnée par deux chemins.
2. **On stocke ce qu'on ne peut pas reconstruire.** Un historique (fin de saison, pic de saison) se perd si on
   ne le relève pas ; un état du moment (file, sélection, partie en cours, banque d'inactivité)
   est périmé dès qu'il est écrit : il s'affiche sur /desktop et ne se stocke pas.
3. **Rien de privé sur un profil public.** Les profils sont lisibles par tous : ni portefeuille (RP, essences),
   ni liste d'amis. La liste d'amis ne quitte jamais la machine : la page la filtre au crew et ne l'envoie pas.
4. **L'app reste en lecture seule**, protocole 1 inchangé : chaque ajout est un champ optionnel, absent d'une
   app plus ancienne, et la page se dégrade sans lui. `null` veut dire « inconnu », jamais 0.
5. **Le front ne décide rien** (règle de l'API) : ce qu'un front devrait calculer de partagé est servi.
6. **OP.GG seulement par son MCP officiel**, et seulement pour ce que ni Riot, ni le client, ni nos parties ne
   donnent. Seul l'API l'appelle, **depuis des jobs** : ce qui s'historise (saisons, place au classement, méta par
   patch, duels, promotions, rang moyen d'une partie) est stocké dans la base de JungleDiff, daté, et les pages ne
   lisent que la base. Aucune requête d'un joueur n'appelle OP.GG. S'il ne répond plus, on garde la dernière valeur
   et son historique.

---

## 1. Inventaire : chaque donnée, sa source, ce qu'on en fait

| Donnée | Source | /desktop | Stockée | Profil |
| - | - | - | - | - |
| Riot ID, serveur, phase, partie en cours (temps, objets, poste, kills) | client, **déjà lu** | oui | non | — |
| Niveau, icône | Riot `summoner-v4`, **déjà stocké** (`Player.LolSummonerLevel`, `LolIconId`) | oui | déjà | déjà |
| XP vers le niveau suivant | client `current-summoner` | oui | non | — |
| Rang, LP, bilan | client et Riot `league-v4`, **déjà** | oui (+ « même lecture ») | déjà | déjà |
| Pic du split en cours, fin et pic du split précédent | client `current-ranked-stats` | oui | **oui** | **oui** |
| Plus bas d'un split | nos relevés (`LeagueOfLegendsRankHistory`), calculé | — | non (calculé) | **oui** |
| Splits passés, avant l'app | OP.GG, **import unique** | — | **oui** | **oui** |
| Banque d'inactivité (Diamond+) | client | oui | non (périmé tout de suite) | — |
| Honneur (niveau, jalon) | client `lol-honor-v2` (pas chez Riot) | oui | **oui** | **oui** |
| Maîtrise des champions | Riot `champion-mastery-v4` | oui, **depuis l'API** | **oui** | **oui** |
| Défis (points, niveau, titre) | Riot `challenges-v1` | oui, **depuis l'API** | **oui** | **oui** |
| Essences, RP | client `lol-inventory` | oui | **non** (privé) | — |
| Skins et champions possédés | client, **déjà stocké** (`NuzlolProfile`, par compte) | oui | déjà | **oui** (nouveau) |
| Rareté d'un skin | CommunityDragon `skins.json` | oui | non (dérivable) | oui |
| Historique du client (toutes files) | client, **déjà lu** (100 parties, filtré aux perso) | oui | non (match-v5 l'a) | — |
| Salon, file, sélection des champions | client | oui | non | — |
| Score, sbires, or, objectifs en partie | Live Client Data, même réponse que déjà lue | oui | non (match-v5 l'a à la fin) | — |
| Maîtrise gagnée, honneurs reçus en fin de partie | client `eog-stats-block` | oui | non | — |
| Crew en ligne | client `lol-chat/v1/friends` | oui | **non** | — |
| Mode d'affichage (sans bordure) | client `lol-game-settings` | oui | non | — |
| Position des overlays | app (`overlays.json`), **non exposée** | oui | non | — |
| Enjeu LP, « ta soirée », stats du champion en sélection | API, **déjà là** | oui | — | — |
| Partenaires de file (prémades) | client (salon) | oui (salon) | non (abandonné, § 2) | — |
| Place au classement du serveur | OP.GG (Riot ne la donne pas) | oui | **oui** (un relevé par jour) | **oui** |
| Seuils Grandmaster / Challenger | Riot `league-v4` (listes apex) | oui | **oui** (un relevé par jour) | oui (Master+) |
| Rang moyen des 10 joueurs d'une partie | OP.GG | oui (dernière partie) | **oui** (sur `LoLGame`) | cartes de partie, match |
| Méta du champion (palier, build, counters, synergies, duel de lane) | OP.GG | oui (sélection) | **oui** (par patch, figée à sa fin) | — |
| Skins en promotion | OP.GG | oui (Collection) | **oui** (les promos passées restent) | onglet Collection |

Résultat : **deux choses nouvelles à stocker depuis le client** (pics et fins de split, honneur), **deux depuis
Riot** (maîtrise, défis), **un import unique** (les splits passés, depuis OP.GG) et **une chose à exposer** (la
collection, déjà stockée). Depuis OP.GG, en continu et **tout stocké** par des jobs : place au classement, rang
moyen d'une partie, méta par patch, duels et synergies, promotions ; depuis Riot, les seuils apex du jour. Tout est public : un profil se lit sans compte, collection comprise.

---

## 1 bis. Saisons et splits : comment Riot les numérote

Relevé le 2026-12-13 sur un vrai client, sur un compte non classé puis sur un compte classé (Solo/Duo et Flex,
pendant le split 23). Réponses brutes hors git.

- **Riot numérote les splits, pas les années.** Un `seasonId` entier par split : 21, 22 et 23 sont les trois
  splits de 2026 (8 janv. → 28 avr., 29 avr. → 28 juil., 29 juil. → 6 janv. 2027), 24 commence le 7 janvier 2027.
  Ce que le client appelle « saison précédente » est **le split précédent**.
- `/lol-ranked/v1/current-ranked-stats` :
  - par file (`queueMap.RANKED_SOLO_5x5`, `RANKED_FLEX_SR`) : `tier`, `division`, `leaguePoints`, `wins`,
    `losses`, `highestTier` / `highestDivision` (pic du split en cours), `previousSeasonEndTier` /
    `previousSeasonEndDivision`, `previousSeasonHighestTier` / `previousSeasonHighestDivision`, `warnings`
    (inactivité), `isProvisional`, `provisionalGamesRemaining`, `ratedTier` ;
  - au niveau racine : `seasons.<file>.currentSeasonId` (23), `currentSeasonEnd`, `nextSeasonStart` (en ms),
    `currentSeasonSplitPoints`, `previousSeasonSplitPoints`, `highestPreviousSeasonEndTier`, `rankedRegaliaLevel`.
  - Exemple réel en Solo/Duo : `PLATINUM II 84 LP`, `highestTier/Division` = `PLATINUM I`,
    `previousSeasonEndTier/Division` = `GOLD III`, `previousSeasonHighestTier/Division` = `GOLD II`.
  - `wins` / `losses` (248 / 229) couvrent plus que le split, `currentSeasonWinsForRewards` (99) le split seul :
    ne pas présenter les premiers comme le bilan du split.
  - `currentSeasonSplitPoints` vaut 0 et `splitsProgress` est vide : les points de split ne servent plus, on
    les laisse tomber. `warnings` vaut `null` hors inactivité (forme à relever sur un compte Diamond+).
  - Pas de LP au pic, ni de plus bas. Une division absente vaut `"NA"`, un palier absent `""` : à lire comme `null`.
- `/lol-seasons/v1/season/product/LOL` : `seasonId`, `seasonStart`, `seasonEnd`, `metadata.currentSplit` (3) et
  `totalSplit` (3) ; `metadata.year` et `publicName` sont vides : **le nom « 2026 · Split 3 » se calcule** (année
  du début, rang du split dans l'année).
- `/lol-challenges/v1/seasons` : **tous** les `seasonId` depuis 2011, avec leurs dates. De quoi remplir une fois la
  table des splits.
- `/lol-summoner-profiles/v1/get-lol-eos-rewards-view` **confirme la clé** : `seasonId: 22` et
  `highestRankPerQueueId` (`420` → `GOLD II`, `440` → `GOLD IV`), soit exactement les `previousSeasonHighest*`.
  C'est la lecture à envoyer pour le split précédent : elle nomme son `seasonId` au lieu de le supposer.
- `/lol-honor-v2/v1/profile` : `honorLevel` (4), `checkpoint` (-1 = aucun, à lire comme `null`).
- `/lol-ranked/v1/splits-config` n'existe plus (404). `/lol-ranked/v1/ranked-stats/{puuid}` lit les rangs d'un
  autre joueur (pic et split précédent compris).
- L'API publique de Riot (`league-v4`) ne donne que le rang actuel : **aucun historique de split n'existe chez
  Riot**. D'où l'import OP.GG pour le passé, puis le client et nos relevés pour la suite.
- **Un split n'est pas toujours une remise à zéro.** En 2025 et 2026, le rang continue d'un split à l'autre :
  248 V / 229 D couvrent toute l'année 2026, et OP.GG ne connaît qu'une saison « S2026 ». En 2023 et 2024, chaque
  split remettait le rang à zéro (« S2023 S1 », « S2024 S3 »). Il y a donc deux grains :
  - la **saison classée** (d'une remise à zéro à la suivante) : c'est elle qui a une fin, celle qu'OP.GG garde ;
  - le **split** (`seasonId` de Riot) : celui dont le client donne le pic.

## 1 ter. OP.GG : ce qu'il garde, et par où le lire

Relevé le 2026-12-13 sur le compte LeadOn#EUW.

- **Les conditions d'utilisation interdisent le scraping** du site (« scraping or data mining », « automated
  scripts to collect information »). Pas de script qui lit les pages d'op.gg.
- **OP.GG publie un serveur MCP officiel** (`https://mcp-api.op.gg/mcp`, dépôt `opgginc/opgg-mcp`), fait pour
  les applications : il demande juste un `client_app` pour savoir qui s'en sert. Son outil
  `lol_get_summoner_profile` (Riot ID et serveur) renvoie, avec `desired_output_fields` :
  - `previous_season_tiers[]` : `season_id` (numérotation d'OP.GG) et, par file (`SOLORANKED`, `FLEXRANKED`),
    `rank_info` (**la fin** : palier, division, LP, `created_at` = date du relevé) et `high_rank_info` (**le pic**,
    avec ses LP et sa date) ;
  - `current_season_high_tiers` : le pic de la saison en cours, **vu par OP.GG** (Platine 2 84 LP, quand le client
    dit Platine 1) : on ne le prend pas.
- Ce qu'il contient pour LeadOn : **12 saisons en Solo/Duo**, de S5 (2015) à S2025 ; la Flex depuis S2024 S3.
  Le pic n'existe qu'à partir de S2024 S3 (Bronze 2 65 LP, puis Argent 1 59 LP en S2025). Pas de plus bas.
- Numérotation d'OP.GG (`season_id`) : 33 = S2026, 31 = S2025, 29 = S2024 S3, 23 = S2023 S2, 21 = S2023 S1,
  19 = S2022 … 5 = S5. Elle ne suit pas celle de Riot ; on la traduit par la date de `created_at`, que les relevés
  de fin portent au lendemain de la remise à zéro (heure coréenne, `+09:00`).

---

## 2. API (GameOn-API, à partir de 8.11.0)

Une migration par livraison (voir [client-lol-implementation.md](client-lol-implementation.md) § 8). Tout est nullable.

### Lot A — Riot, sans l'app (indépendant du reste, livrable seul)

- **External** : `ChampionMasteryV4Service` (`/lol/champion-mastery/v4/champion-masteries/by-puuid/{puuid}`,
  route plateforme comme `summoner-v4`) et `ChallengesV1Service` (`/lol/challenges/v1/player-data/{puuid}`,
  plus `/challenges/config` pour le nom des titres, mis en cache un jour). Échecs en `ExternalApiException`.
- **Domain** : `LoLChampionMastery` (`PlayerId`, `ChampionId`, `ChampionLevel`, `ChampionPoints`,
  `LastPlayTime`, `ChampionSeasonMilestone`, `MarksRequired`, `UpdatedOn`), unique sur (`PlayerId`,
  `ChampionId`), mis à jour sur place : un état, pas un historique. Sur `Player` : `LolChallengePoints`,
  `LolChallengeLevel`, `LolChallengePercentile`, `LolTitle` (le nom déjà résolu, borné), `LolExtrasRefreshedOn`.
- **Job** : `RefreshLeaguePlayerExtrasJob`, sur le modèle de `RefreshValorantPlayerExtrasJob` : les comptes
  suivis (smurfs compris, archivés exclus) une fois toutes les 6 h, deux appels par compte. Erreurs logguées par
  tick. Coupé par `BACKGROUND_JOBS_DISABLED`.
- **Lecture** : `GET lol/summoner/{id}/mastery?limit=` (anonyme, trié par points) ; les champs de défis dans le
  DTO du compte (`GET lol/summoner/{id}`). Une valeur à 0 reste affichable ici (0 point de maîtrise n'arrive pas :
  un champion jamais joué n'a pas de ligne).
- **Tests** : le mapping des réponses Riot (fixtures hors git), la sélection des comptes par le job.

### Lot B — ce que dit le client

- **Domain** :
  - `LoLSeason` : `Id` (le `seasonId` de Riot), `StartsOn`, `EndsOn`, `Year`, `Split`, `RankedSeason` (la saison
    classée qui le contient : « S2026 », « S2024 S3 », « S9 », écrite à la main dans la migration, puisque rien ne
    dit où tombent les remises à zéro). Remplie une fois depuis `/lol-challenges/v1/seasons` (relevé de la phase 0),
    complétée quand le client annonce un nouveau `seasonId` (alors rangé dans la saison classée du précédent, à
    corriger par l'admin si Riot remet le rang à zéro). Le nom affiché (« 2026 · Split 3 ») est calculé.
  - `LoLRankedSeason` : `PlayerId` (le compte), `QueueType`, `SeasonId` (FK `LoLSeason`), `EndTier`,
    `EndDivision`, `EndLp` (null pour le split en cours), `HighestTier`, `HighestDivision`, `HighestLp`, `Source`
    (`client`, `opgg`, `admin`), `ReadOn`. Unique sur (`PlayerId`, `QueueType`, `SeasonId`). Le split en cours ne
    porte que le pic, réécrit à chaque lecture ; le précédent reçoit sa fin et son pic. Une ligne OP.GG porte sur
    le **dernier split** de sa saison classée (sa fin est celle de la saison, son pic celui de toute la saison).
    **Le client l'emporte** : une lecture du client remplace une ligne OP.GG, jamais l'inverse. Le plus bas n'est
    pas stocké : il se calcule.
  - Sur `Player` : `LolHonorLevel`, `LolHonorCheckpoint`, `LolHonorReadOn`.
- **Écriture** : `POST lol/summoner/client-profile` (authentifié), corps `{ puuid, riotId, honor, ranked: {
  season, queues[] } }`. Le compte se retrouve par Riot ID (`LoLClientAccountResolver`) et doit appartenir à
  l'appelant (son compte ou un de ses smurfs), comme les skins. Résultat typé (`applied`, `unknown_account`,
  `not_yours`) traduit en 200 / 404 / 403. Paliers, divisions et files passés par liste blanche, saison bornée :
  sinon un 500, et l'app retente en boucle. Idempotent : renvoyer deux fois la même lecture ne change rien.
- **Lecture** :
  - `GET lol/summoner/{id}/seasons` (anonyme) : par file, les saisons classées, la plus récente d'abord, chacune
    avec sa fin, son pic, **son plus bas** et ses splits (le pic de chacun quand le client l'a donné). Le pic vient du client ou d'OP.GG, à défaut du plus haut relevé de
    `LeagueOfLegendsRankHistory` entre les dates du split. Le plus bas vient toujours de ces relevés, donc
    seulement pour les splits que l'API a suivis. Chaque valeur dit sa source (`client`, `opgg`, `snapshots`) ;
    le front n'a rien à recalculer.
  - L'honneur dans le DTO du compte, avec sa date de lecture.
  - `GET lol/summoner/{id}/collection` (anonyme) : lu dans `NuzlolProfile` (déjà par compte) — nombre de
    champions et de skins, les clés de champions possédés, les skins par champion, la date de lecture. `204`
    tant que l'app n'a rien envoyé. Pas de nouvelle table.
- **Tests** : la fusion d'une lecture dans `LoLRankedSeason` (première lecture, nouvelle saison, relecture), la
  liste blanche, le pic « snapshots » quand le client n'a rien dit.

### Lot C — l'historique OP.GG, une fois

OP.GG garde, pour chaque compte, la fin de chaque saison classée depuis 2015 et le pic depuis fin 2024 (§ 1 ter) :
c'est le seul endroit où ce passé existe encore. On l'importe **une fois**, par son serveur MCP officiel (jamais
en lisant les pages, que ses conditions interdisent), puis le client et nos relevés prennent le relais.

- **Par le client MCP du lot D**, une action admin en deux temps : `POST lol/admin/ranked-seasons/opgg-preview`
  appelle `lol_get_summoner_profile` (seulement `previous_season_tiers`) pour chaque compte suivi, smurfs
  compris, un appel à la fois, et renvoie ce qu'il écrirait, compte par compte, avec ce qu'il n'a pas su placer ;
  `POST lol/admin/ranked-seasons/opgg-import` l'écrit. Relançable sans risque : il ne touche qu'aux lignes
  `opgg`. Une page admin (`/admin/games` ou une nouvelle `/admin/seasons`) montre l'aperçu avant l'import.
- **Correspondance des saisons** : pour chaque relevé de fin, l'API prend le `seasonId` Riot dont la fin précède
  `created_at` (converti en UTC) de moins de trois jours, et vérifie qu'il est le dernier split de sa saison classée
  (`LoLSeason.RankedSeason`). Il refuse ce qu'il ne sait pas placer. La table du § 1 ter sert de contrôle.
- **Écriture** en `Source = opgg`, sans jamais écraser une ligne `client`. `PUT lol/admin/ranked-seasons/{id}`
  sert aux corrections à la main (`Source = admin`).
- **Ce qu'OP.GG ne donne pas** : le plus bas (personne ne le garde), le pic avant S2024 S3, le pic de chaque split
  dans une année sans remise à zéro. On n'invente rien : `null`.
- `current_season_high_tiers` n'est pas importé : c'est ce qu'OP.GG a vu, pas le vrai pic que donne le client.

### Lot D — OP.GG en continu, par son MCP : des jobs écrivent, les pages lisent la base

Détail des outils et des champs : [opgg-mcp.md](opgg-mcp.md).

**Règle** : tout ce que le MCP donne et qui peut s'historiser est **stocké dans la base de JungleDiff**, daté
(`ReadOn`) et, pour la méta, rattaché à son patch. Ce sont des jobs qui appellent le MCP, à leur rythme, un appel à
la fois ; **aucune requête d'un joueur n'appelle OP.GG** : les routes lisent la base. Si OP.GG ne répond plus, les
pages montrent la dernière valeur avec sa date, et l'historique déjà stocké reste.

- **External** : `OpggMcpClient` dans `GameOn.External/OpGg` — ouvre la session (`initialize`), appelle
  `tools/call` avec `client_app: "JungleDiff/<version de l'API>"` et la liste fermée de champs, délai 15 s, échecs en
  `ExternalApiException`. `OpggMcpTextParser` (statique, pur) lit le format texte (déclarations de classes, puis
  tuples) en arbre ; un mapping par outil en tire des records typés. Tests xUnit sur les réponses relevées (hors
  git pour celles qui portent un Riot ID, une copie anonymisée dans les tests) ; toute forme inconnue est une
  erreur, jamais une valeur devinée. Pas de cache : la base en tient lieu.
- **Jobs** (tous coupés par `BACKGROUND_JOBS_DISABLED`, erreurs logguées par tick, une pause entre deux appels) :
  - `RefreshLoLChampionMetaJob`, une fois par jour : la tier list de tous les postes, puis l'analyse détaillée
    des couples champion × poste qui comptent (joués par le crew sur 90 jours, présents dans une run NuzLoL en
    cours), puis les duels de lane et synergies de ces couples, puis les demandes en attente (D5). Environ
    150 à 300 appels par jour.
  - `RefreshLeaguePlayerExtrasJob` (lot A) : la place au classement, avec la maîtrise et les défis.
  - `RefreshLoLApexCutoffsJob` (Riot) et `RefreshLoLSkinSalesJob` : une fois par jour.
  - `FillLoLGameAverageRankJob` (D6) : après chaque import.
  - `ProcessLoLMetaRequestsJob` : toutes les 30 s, les demandes de duel en attente (D5), cinq au plus par passage.

- **D1. Méta des champions, par patch** — `LoLChampionMeta` : `Patch`, `ChampionId`, `Position`, `Tier`,
  `Rank`, `RankPrevPatch`, `Games`, `WinRate`, `PickRate`, `BanRate`, `RoleRate`, `Kda`, `DamageType`, puis,
  quand l'analyse détaillée a été lue : `StarterItems`, `Boots`, `CoreItems`, `LateItems` (4e, 5e, 6e objets),
  `Runes`, `Spells`, `SkillOrder`, `Counters`, `WinRateByLength` (colonnes JSON, ids seulement, avec parties et
  victoires), `ReadOn`. Unique sur (`Patch`, `ChampionId`, `Position`). Réécrite chaque jour tant que le patch
  est en cours, **figée ensuite** : c'est l'historique de la méta (« Zoé était palier 2 au 16.24 »).
  - **NuzLoL** lit ses builds imposés dans cette table, plus en HTTP : `OpggBuildService` et l'adresse interne
    `lol-api-champion.op.gg` (que les conditions d'OP.GG interdisent) disparaissent. Avant de basculer : comparer
    les deux sources sur une vingtaine de champions, avec les règles de `NuzlolBuildPool` (parties minimum par
    poste) ; les échantillons du MCP semblent plus petits. Un champion d'une run dont la méta manque encore est
    demandé (D5) et prend l'archétype en attendant, comme aujourd'hui quand OP.GG échoue.
- **D2. Place au classement** — `LoLLadderSnapshot` : `PlayerId`, `QueueType`, `Rank`, `Total`, `ReadOn`, une
  ligne par compte et par jour (`lol_get_summoner_profile`, seulement `ladder_rank`). Le DTO du compte sert la
  dernière ; l'historique permet une courbe de la place au classement.
- **D3. Seuils apex** — `LoLApexCutoff` : `Day`, `Platform`, `QueueType`, `Tier` (Grandmaster, Challenger),
  `Places`, `MinLp`, une ligne par jour, **lus chez Riot** (`league-v4` `grandmasterleagues` /
  `challengerleagues`, plus petit LP de la liste ; OP.GG les a aussi, mais Riot est la source).
  `GET lol/ranked/apex?queue=` (anonyme) sert le dernier jour, et l'historique sur demande.
- **D4. Promotions** — `LoLSkinSale` : `SkinId`, `ChampionId`, `CostRp`, `DiscountRate`, `StartsOn`, `EndsOn`,
  unique sur (`SkinId`, `StartsOn`) ; les noms viennent de CommunityDragon, pas d'OP.GG. Les promos passées
  restent (« dernière promo de ce skin : mars »). `GET lol/shop/sales` (anonyme) sert celles en cours ;
  `GET lol/summoner/{id}/collection` (lot B) y ajoute `onSale` : celles que le compte **ne possède pas**.
- **D5. Duels de lane et synergies** — `LoLChampionMatchup` : `Patch`, `ChampionId`, `OpponentId`, `Position`,
  `Games`, `Wins`, `LaneFavoriteId`, `SoloKillFavoriteId`, `Tip` (le conseil d'OP.GG, **en anglais**, dit comme
  tel), `ReadOn` ; `LoLChampionSynergy` : `Patch`, `ChampionId`, `Position`, `AllyPosition`, la liste des
  alliés (JSON : id, parties, victoires, palier de synergie), `ReadOn`. Mêmes règles de patch que D1.
  - `GET lol/meta/champions/{championId}?position=&opponentId=&allyJunglerId=` (anonyme) **lit la base** : la ligne
    D1, le duel et la synergie s'ils sont stockés. Un duel absent est enregistré comme demande
    (`LoLMetaRequest` : patch, champion, adversaire, poste) et la réponse le dit (`matchup: "pending"`) ; le job le
    lit dans la minute, et le panneau de sélection, qui relit toutes les 15 s, l'affiche dès qu'il est là. La
    demande suivante pour ce duel, du même patch, trouve la ligne en base.
  - Noms d'objets, de runes et de sorts en français depuis Data Dragon.
- **D6. Rang moyen d'une partie** — sur `LoLGame`, `AverageTier`, `AverageDivision`, `AverageRankReadOn`
  (classées seulement), écrit une fois : une partie finie ne change plus. `FillLoLGameAverageRankJob` le lit par
  `lol_get_summoner_game_detail` (seulement `average_tier_info`), une partie à la fois, les 30 derniers jours au
  premier passage. Servi dans les DTO de partie (`/lol/Match/...`, page de match). Dans les stats du profil :
  l'écart moyen entre le rang du joueur et celui de ses parties (« tu joues 1,3 division au-dessus de ton rang »),
  calculé par l'API. **Conditionnel** : l'outil de parties d'OP.GG a renvoyé vide pour LeadOn ; il faut d'abord
  savoir quel id de partie il attend et s'il répond (phase 0 OP.GG).
- **D7. rAImmus** : le contexte envoyé au modèle gagne le duel de lane (`LoLChampionMatchup`, avec le conseil
  d'OP.GG, que le modèle reformule en français) et le rang moyen de la partie (D6), **lus en base** ; un duel absent
  est demandé pour la prochaine fois, jamais attendu. Leur absence ne bloque jamais un rapport.
- **Ce qui n'est pas stocké** : le pic de la saison vu par OP.GG (le client donne le vrai), son OP Score (notre
  `Rating` existe, et l'outil de parties est vide), ses stats agrégées de champions et son lane score
  (calculables sur nos parties), ce que Data Dragon donne, l'esport, les joueurs pro, les augments.
- **Tests** : le parseur sur chaque réponse relevée ; la correspondance des saisons (lot C) ; le gel d'une ligne de
  méta au changement de patch ; le choix des couples du job ; une demande de duel qui ne se duplique pas ; le plus
  petit LP apex ; l'unicité d'une promo ; le filtre `onSale` sur la collection.

### Prémades : abandonné

Les duos du profil comptent aujourd'hui tout membre du crew dans la même équipe. En Solo/Duo, deux membres du
crew ne tombent presque jamais ensemble par hasard ; en Flex, un groupe du crew est de toute façon prémade. Lire
le salon avec l'app ne corrigerait que des cas rarissimes, et seulement pour les parties jouées avec l'app.

### Docs API

`AGENTS.md` (pièges : source client vs Riot, liste blanche, OP.GG seulement par le MCP, lu par des jobs, jamais
par une page), README (tableau Versions), les cinq
endroits de la version.

---

## 3. App de bureau (1.5.0)

### 3.1 Phase 0 : relever les réponses

Faite le 2026-12-13 pour les rangs, les splits et l'honneur (§ 1 bis). Reste à relever en vrai : `warnings`
(inactivité, sur un compte Diamond+), le salon à deux, la file, la
sélection, la fin de partie, les amis, la maîtrise gagnée. Fixtures hors git (PUUID, Riot ID).

### 3.2 Contrat (`app/lib/types/desktop.ts` ↔ `src-tauri/src/model.rs`, protocole 1, tout optionnel)

Sur `DesktopStatus` (poussé par `jd://status`, lu par le watcher selon la phase) :

| Champ | Route LCU | Quand |
| - | - | - |
| `lobby` (file, membres par Riot ID, postes, chef) | `/lol-lobby/v2/lobby` | phase `Lobby`, toutes les 3 s |
| `queue` (temps écoulé, estimé, pénalité, `readyCheck` et son minuteur) | `/lol-matchmaking/v1/search` | `Matchmaking`, `ReadyCheck`, 1 s |
| `champSelect` (ton équipe : cellule, champion survolé ou verrouillé, poste, Riot ID quand le client le montre ; bans ; phase et temps restant) | `/lol-champ-select/v1/session` | `ChampSelect`, 1 s |
| `liveStats` (K/D/A, sbires, or, niveau, score et objectifs des deux équipes) | Live Client Data, **la réponse déjà lue** | en partie, à la cadence actuelle |
| `endOfGame` (maîtrise gagnée, honneurs reçus) | `/lol-end-of-game/v1/eog-stats-block` | `EndOfGame`, une fois |
| `friends` (Riot ID, disponibilité, statut de jeu, champion, file, début) | `/lol-chat/v1/friends` | client connecté, toutes les 30 s |
| `windowMode` | `/lol-game-settings/v1/game-settings` | à la connexion, puis en fin de partie |

`liveStats` reste à côté de `live` : `live` est exactement le corps de `POST me/live`, il ne bouge pas.

Sur `DesktopClientData` (lu à la demande, `desktop_client_data`) :

- `account.xpSinceLastLevel`, `account.xpUntilNextLevel` ;
- par file classée : `highestTier`, `highestDivision`, `previousSeasonEndTier`, `previousSeasonEndDivision`,
  `previousSeasonHighestTier`, `previousSeasonHighestDivision` (`"NA"` et `""` traduits en `null` côté Rust),
  `decayDays` (lu dans `warnings`, null sous Diamond) ;
- `season` : `id` (`seasons.RANKED_SOLO_5x5.currentSeasonId`), `split`, `totalSplits`, `start`, `end`
  (`/lol-seasons/v1/season/product/LOL`), `previousSplit` (lu dans `get-lol-eos-rewards-view` : son `seasonId` et le pic par file) ;
- `honor` (`level`, `checkpoint`), `wallet` (essence bleue, orange, RP) ;
- `ownedChampionIds` (en plus du nombre) ;
- `games` : **toutes** les parties de l'historique déjà lu (file, résultat, champion, K/D/A, durée, date,
  `custom`), plus `customGames` gardé tel quel pour une page plus ancienne.

Sur `DesktopOverlayState` : `places` (position et taille de chaque overlay, en fraction de l'écran), pour la
miniature.

### 3.3 Nouvel élément d'envoi : `client-profile`

Le watcher le met dans la boîte d'envoi à la connexion du client et après chaque classée finie : honneur, saison,
pic et fin de saison par file. Dédoublonné par empreinte (comme les skins) : rien n'est renvoyé si rien n'a
changé. La page le relaie à `POST lol/summoner/client-profile` ; un `404` d'une API plus ancienne est un refus
final (acquitté, journalisé « API trop ancienne »), pas un nouvel essai.

### 3.4 Ce qui ne change pas

Aucune écriture dans le client, aucune nouvelle commande ni capacité (tout passe par le statut, la lecture à la
demande et la boîte d'envoi existantes). La liste d'amis ne sort pas de la page.

### 3.5 Tests et livraison

`parse.rs` : un test par nouveau parseur, sur les fixtures de la phase 0 (réponses partielles, champs absents,
sélection anonymisée). `cargo test`, `cargo clippy --all-targets`. Version 1.5.0 aux quatre endroits,
`npm run changelog:release` dans `desktop/`, `desktop/BUILD.md`. À essayer sur macOS (jamais fait depuis 1.2.0).

---

## 4. Site

### 4.1 La page /desktop

`app/pages/desktop.vue` ne garde que la mise en page et le choix app / navigateur. Composants dans
`app/components/desktop/` :

- `DesktopHero` : bande sombre (Riot ID, icône et niveau de l'API, XP du client, compte principal ou smurf via
  `useLolStore().players`), état du client, quatre faits (app, session, envois, historique).
- `DesktopNowPanel` et un composant par phase : `DesktopNowClosed`, `…Idle` (dernière partie depuis l'API avec son rang
  moyen, capture NuzLoL, banque d'inactivité), `…Lobby` (duo du crew depuis les duos de l'API), `…Queue`, `…ChampSelect` (stats du
  joueur sur le champion, sa place dans la run NuzLoL, ses skins, le spécialiste du crew, et la méta d'OP.GG :
  palier du champion au patch, duel contre l'adversaire de lane quand le client le montre, synergie avec le
  jungler allié, build et runes du patch, en `DesktopChampMeta` ; tout lu en base par l'API, un duel pas
  encore lu s'affiche « en cours » et arrive à la relecture suivante),
  `…InGame` (`live`, `liveStats`, `NuzlolLiveBand`, enjeu LP), `…EndOfGame` (l'envoi regroupé par partie). Les
  phases sans donnée (app 1.4) retombent sur l'affichage d'aujourd'hui.
- Onglets (`role="tablist"`, comme la page de run) : `DesktopAccountTab` (rangs du client + « même lecture »
  contre l'API, saisons, split, place au classement et distance au palier apex suivant pour un Master+ ; maîtrise et
  défis **depuis l'API** ; honneur, essences du client),
  `DesktopCollectionTab` (reprend la grille de `DesktopClientPanels`, plus les non possédés, la rareté
  CommunityDragon et « En promo cette semaine » sur les skins non possédés, depuis `onSale`), `DesktopHistoryTab` (toutes les parties, filtre par file, état dans JungleDiff vérifié par lot,
  import des perso), `DesktopAppTab` (mise à jour, journal des envois, `DesktopOverlayPanel` + miniature,
  diagnostics, « ce que l'app ne fait jamais »).
- Colonne : `DesktopCrewOnline` (amis filtrés au crew par Riot ID, contre `useLolStore().players`),
  `DesktopTonight` (parties du jour depuis l'API, jour de Paris), `DesktopNuzlolCard`.
- Helpers purs, testés dans `tests/unit/` : `app/utils/desktop.ts` (phases, libellés), `desktop-champ-select.ts`
  (cellules → crew, ordre, anonymes), `lol-lp-stakes.ts` (moyenne des gains et pertes sur les 10 dernières, null
  sans assez de parties), `desktop-crew-online.ts` (amis → crew, statut, tri).
- `DesktopClientPanels.vue` disparaît (son contenu passe dans les onglets).

### 4.2 Le profil (`/summoner/[id]`)

- **En-tête** : titre de défi et points (« Platine · 8 420 »), honneur quand il a été lu (« Honneur 4 », avec
  « lu il y a 3 j » en info-bulle).
- **Cartes de rang** : « Pic du split » et « Plus bas » sous chaque file, et le split précédent (depuis
  `seasons`), la source dite en info-bulle. Sur la carte Solo/Duo, la place au classement (« #836 264 · top 21,7 % »)
  et, pour un Master+, les LP qui manquent pour Grandmaster ou Challenger (`lol/ranked/apex`).
- **Panneau KPI** : « Niveau de tes parties » (l'écart moyen avec ton rang, servi par l'API) quand D6 tourne.
- **`SeasonsAside`** : une saison classée par ligne et par file (« S2025 », « S2024 S3 », emblème de fin, pic, plus
  bas quand on l'a ; les splits d'une année dépliables), dix ans d'historique dès l'import OP.GG, puis une ligne de
  plus à chaque remise à zéro.
- **`MasteryAside`** : les 5 premiers champions en maîtrise, à côté de `ChampionsAside` (qui reste sur les stats
  JungleDiff) ; une puce de niveau de maîtrise sur ses lignes.
- **Onglet « Collection »** (`?tab=collection`, à côté de « Parties » et « NuzLoL ») : champions possédés et non
  possédés, skins (grille de /desktop, rareté, promotions sur les non possédés), date de lecture ; état vide « Lu par l'application de bureau du
  joueur » quand l'API répond `204`. Un smurf a sa propre collection, comme sa propre run.
- Tout est lu après le montage ou en SSR anonyme (les trois routes sont anonymes) ; une API plus ancienne répond
  `404` : le bloc disparaît.

### 4.2 bis Les parties et la page de match

- `LolGameCard` : une puce « Moy. Émeraude 2 » (teinte du palier, `tierTint`) sur les classées qui ont un rang
  moyen ; rien sinon.
- `LolGameHeader` : « Partie de niveau Émeraude 2 » dans les faits du héros.
- Rien d'autre sur la page de match : l'OP Score n'est pas repris, notre note reste la seule.

### 4.3 Dégradation

| Situation | Effet |
| - | - |
| App 1.4.x | /desktop comme aujourd'hui pour les phases sans donnée ; Compte et Collection sans les champs nouveaux ; une ligne « Mets l'app à jour pour voir la sélection et le crew en ligne » |
| API 8.9 | pas de maîtrise, défis, saisons, honneur ni collection sur le profil ; `client-profile` refusé et acquitté |
| Compte sans app | profil complet sauf honneur, saisons lues par le client (le pic vient des snapshots) et collection |
| OP.GG ne répond pas ou change | rien ne disparaît : chaque bloc montre la dernière valeur stockée avec sa date (méta du patch, place au classement, promos) ; seuls les duels jamais lus restent absents ; NuzLoL garde les builds du patch stockés, puis l'archétype sur un nouveau patch |

### 4.4 Docs et livraison

`AGENTS.md` (Pages and features : /desktop et profil ; Desktop app : contrat ; Pitfalls : la liste d'amis ne
part pas), README, fragments `.changes/` (site) et `desktop/.changes/` (app) en français pour les joueurs. Le gate
complet, l'audit de contraste avec `/desktop` (vue navigateur) et un profil qui a les nouveaux blocs.

---

## 5. Découpage en livraisons

Retenu le 2026-12-13 : deux phases. Le détail (fichiers, contrat, versions, migrations) est dans
[client-lol-implementation.md](client-lol-implementation.md).

**Phase 1 — tout ce qui vient du client, et de Riot ; aucun appel à OP.GG.**

1.1. **API lot A** (maîtrise, défis), **seuils apex** (Riot `league-v4`) et **collection** (lue dans
     `NuzlolProfile`), puis **site : profil** (en-tête, `MasteryAside`, onglet Collection sans promos).
1.2. **Site : /desktop redessinée** avec les données d'aujourd'hui. En parallèle de 1.1.
1.3. **App 1.5.0** (contrat, lectures, `client-profile`), **API lot B** (splits, honneur, correction admin),
     puis **site** : /desktop en direct (salon, file, sélection sans méta, partie, fin de partie, crew en ligne),
     profil (cartes de rang, `SeasonsAside` sur le split en cours, le précédent et nos relevés, honneur).

**Phase 2 — OP.GG par son MCP, stocké dans la base de JungleDiff ; les pages ne lisent que la base.**

2.0. **Essais** (rien en prod) : l'outil de parties, la méta comparée au site et à l'adresse interne de NuzLoL,
     les réponses relevées pour les tests du parseur.
2.1. **Client MCP**, **lot C** (saisons passées, import admin), **D2** (place au classement), **D4** (promotions),
     **D1** (méta par patch, builds NuzLoL), puis **site** : profil, Collection, `/admin/seasons`.
2.2. **D5** (méta en sélection : duels, synergies, demandes en file) puis **site** : `DesktopChampMeta`.
2.3. **D6 et D7** (rang moyen des parties, contexte de rAImmus), si 2.0 l'a permis, puis **site** : cartes de
     partie, en-tête de match, KPI du profil.

---

## 6. Questions ouvertes

- **OP.GG** : son serveur MCP est public et documenté pour les applications, mais ses conditions générales ne
  parlent que du site (usage personnel, non commercial). JungleDiff est privé et non commercial, et l'usage reste
  léger (un import, puis 150 à 300 appels par jour depuis des jobs, un à la fois, et rien à la demande d'un joueur) :
  ça semble dans l'esprit, sans garantie écrite. Aucun quota n'est affiché : stocker plutôt que relire, et un appel
  à la fois, sont la seule protection.
- **Outil de parties vide** : sans lui, pas de rang moyen des parties (D6). La phase 0 OP.GG tranche.
- **Échantillons de la méta** : 1 337 parties pour Zoé tous paliers, counters absents faute de parties. Si le site
  montre beaucoup plus, D1 et D5 attendent ou affichent la taille d'échantillon.
- **Remplir les autres avec un seul client** : `/lol-ranked/v1/ranked-stats/{puuid}` lit le pic et le split
  précédent de n'importe quel joueur. L'app d'un membre pourrait remplir ceux du crew qui ne l'ont pas. Utile, mais
  à garder pour plus tard : ça demande de retrouver le PUUID du client de chacun par son Riot ID.
- **Sélection anonymisée** : en classée, le client masque les autres joueurs non prémades ; la sélection n'en
  montre que le poste et le champion (prévu dans la maquette : « Invocateur 3 »).
- **Quota Riot** : deux appels de plus par compte toutes les 6 h, une vingtaine de comptes : négligeable, mais
  c'est le seul limiteur devant Riot avec `LoLLiveGameCache`.
