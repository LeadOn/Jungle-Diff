# OP.GG MCP : tout ce qu'il expose pour League of Legends, et ce qui nous manque

Inventaire du 2026-12-13. Liste des outils lue sur le serveur (`tools/list`), puis un appel réel par outil utile
(compte LeadOn#EUW, Zoé mid, Rammus jungle). Réponses brutes hors git. À lire avec
[client-lol.md](client-lol.md), dont le lot C (l'historique des saisons) vient d'ici.

---

## 0. Le serveur

- `https://mcp-api.op.gg/mcp`, JSON-RPC sur HTTP (« Streamable HTTP »), derrière Cloudflare. « OP.GG MCP Server »
  1.0.0, dépôt `opgginc/opgg-mcp` (licence MIT pour le code).
- **Sans clé ni compte.** Il demande seulement `client_app` (nom et version de l'appli). Aucun quota affiché.
- Réponses entre 0,2 et 2 s (10 s pour les skins en promotion).
- **Format** : un texte compact, des classes puis des tuples (`TierInfo("SILVER",3,72)`), pas du JSON. Seul le guide
  de matchup répond en JSON. Il faudra un parseur, testé sur les réponses relevées.
- La plupart des outils exigent `desired_output_fields`, une liste fermée : on ne reçoit que ce qu'on demande.
- Les conditions d'utilisation d'OP.GG interdisent de scraper le site. Le MCP est le canal qu'OP.GG publie pour les
  applications ; rien d'écrit ne règle l'usage de ses données.

**À noter** : l'API GameOn lit déjà OP.GG pour les builds de NuzLoL (`GameOn.External/OpGg/OpggBuildService.cs`),
par `lol-api-champion.op.gg`, une adresse interne non documentée. C'est ce que les conditions visent : le MCP
(`lol_get_champion_analysis`) donne les mêmes builds par le canal officiel.

---

## 1. Les 16 outils LoL

| Outil | Entrée | Ce qu'il renvoie |
| - | - | - |
| `lol_get_summoner_profile` | Riot ID, serveur | rang, saisons passées, place au classement, champions de la saison avec stats détaillées |
| `lol_list_summoner_matches` | Riot ID, serveur, 5 à 20 | dernières parties, avec OP Score et rang moyen de la partie |
| `lol_get_summoner_game_detail` | id de partie, date | une partie entière, OP Score minute par minute du joueur visé |
| `lol_get_champion_analysis` | champion, poste, file, palier | taux, builds, runes, sorts, ordre des compétences, counters, synergies, tendances par patch |
| `lol_get_lane_matchup_guide` | ton champion, l'adversaire, poste | tout ce qui précède pour ce duel, plus un conseil écrit et le favori de la lane |
| `lol_get_champion_synergies` | champion, ton poste, poste de l'allié | les 10 meilleurs alliés à ce poste, avec palier de synergie |
| `lol_list_lane_meta_champions` | poste | tier list : palier, rang, rang au patch précédent, taux |
| `lol_list_champion_leaderboard` | serveur, champion | les meilleurs joueurs Master+ du champion |
| `lol_list_skin_stats_for_champion` | champion, tri | skins classés par parties jouées ou par possession (rang seul, sans chiffres) |
| `lol_list_discounted_skins` | (champion) | skins en promotion : prix, réduction, début, fin |
| `lol_list_champion_details` | 1 à 10 champions | compétences, stats, lore, conseils (Data Dragon) |
| `lol_list_champions` | — | id, clé, nom, date de sortie |
| `lol_list_items` | carte | objets, recettes, prix |
| `lol_list_aram_augments` | champion | augments ARAM palier 3+, performance, popularité |
| `lol_get_pro_player_riot_id` | alias de pro | Riot ID et équipe d'un joueur pro |
| `lol_esports_list_schedules`, `lol_esports_list_team_standings` | ligue, équipe | calendrier, résultats, classements esport |

### 1.1 `lol_get_summoner_profile`, champ par champ

- **Identité** : `game_name`, `tagline`, `puuid`, `level`, `profile_image_url`, `updated_at`, `renewable_at`,
  `revision_at`.
- **Rang actuel** (`league_stats[]`, par file, Arena comprise) : palier, division, LP, V/D, `is_hot_streak`,
  `is_veteran`, `is_fresh_blood`, `is_inactive`, `series`.
- **Seuils du sommet** (`league_stats[].high_leagues[]`) : pour Challenger et Grandmaster, le nombre de places, les
  LP qu'il faut, les candidats à la promotion et à la relégation. Ex. Solo/Duo EUW : Challenger 300 places à
  2 484 LP, Grandmaster 700 places à 1 876 LP.
- **Place au classement** (`ladder_rank`) : rang sur le serveur et nombre de classés.
- **Saisons passées** (`previous_season_tiers[]`) : fin et pic par file et par saison (voir client-lol.md § 1 ter).
- **Pic de la saison vu par OP.GG** (`current_season_high_tiers`).
- **Champions classés de la saison** (`ranked_most_champions`, 546 parties pour LeadOn en 2026), par champion :
  - `basic` : K/D/A, participation aux kills, dégâts et part des dégâts de l'équipe, CS, or, vision, balises
    posées et détruites, **OP Score** et son rang, **MVP**, **ACE**, **lane score**, **lane lead**, multi-kills ;
  - `extend` : dégâts subis, atténués, soins et boucliers donnés, dégâts physiques, magiques, bruts, aux objectifs,
    tours et bâtiments, tours et inhibiteurs, vols d'objectifs, score de contrôle, solo kills, invasions, buffs
    volés, carapateurs, CS de jungle et de lane à 10 min, **avance en lane à 7 min**, plaques, alliés sauvés,
    évolutions (Viktor, Kai'Sa…), quête de support.
- `most_champions` (toutes files), `recent_champion_stats`, `lp_histories` (**vide** pour LeadOn), highlights et
  infos de joueur pro.

### 1.2 Parties (`lol_list_summoner_matches`, `lol_get_summoner_game_detail`)

Par partie : file, carte, durée, date, **rang moyen des 10 joueurs** (`average_tier_info`), bans, stats d'équipe
(dont Atakhan et larves). Par joueur : champion, poste, sorts, runes principales, objets, K/D/A, CS, or, dégâts,
soins, vision, contrôle, **OP Score (0 à 10) et son rang dans la partie**, et pour le joueur visé
`op_score_timeline` (minute par minute). Clips des applis OP.GG.

**Vide pour LeadOn** : trois appels, `[]` à chaque fois. Le détail d'une partie n'a donc pas pu être testé non plus
(il demande un id de partie qu'on n'a pas obtenu). À revérifier avant de compter dessus.

### 1.3 Champions (`analysis`, `matchup_guide`, `synergies`, `lane_meta`)

- Taux de victoire, de sélection, d'exclusion, KDA, palier (1 = OP à 5) et rang, rang au patch précédent.
- Par poste et par classe (Mage, Contrôleur…).
- Builds : objets de départ, bottes, trio principal, 4e, 5e, 6e objets, avec taux et nombre de parties ; runes
  (pages et variantes) ; sorts ; ordre des compétences.
- Counters forts et faibles avec le taux de chaque côté ; synergies par poste (palier 0 = OP à 4).
- Tendances par patch (victoire, sélection, exclusion) ; **taux de victoire par durée de partie** (0-25, 25-30…
  40+ min).
- Guide de matchup : conseil écrit contre l'adversaire (**en anglais** même avec `lang: fr_FR`), le favori de la
  lane et des solo kills, le style conseillé (`even`).
- **Échantillons petits** : Zoé tous paliers, 1 337 parties ; ses counters manquent faute de parties. À comparer
  avec le site avant d'afficher des taux.

### 1.4 Skins

- **Promotions de la semaine** : skin, champion, prix en RP, réduction, dates (11 skins du 7 au 14 décembre).
- **Popularité** des skins d'un champion, par parties jouées ou par possession : rang seulement.

---

## 2. Ce qu'on a déjà, ce qui nous manque

L'API stocke **tout match-v5** pour chaque partie du crew (les 10 participants, `ParticipantDto` complet, les
« challenges » de Riot, les équipes, la timeline image par image), le rang par relevés (`league-v4`), les LP par
partie, la note maison (`Rating`), le MVP et l'ACE maison. Data Dragon donne champions, objets, runes et sorts.

| Donnée OP.GG | Chez nous | Verdict |
| - | - | - |
| Saisons passées : fin et pic | rien (Riot ne le publie pas) | **manque** : lot C de client-lol.md |
| Rang moyen des 10 joueurs d'une partie | seulement le rang des membres du crew | **manque** |
| Place au classement du serveur | rien | **manque** |
| Seuils Grandmaster / Challenger | rien (Riot les donne, on ne les lit pas) | **manque**, mais Riot l'a |
| Tier list, taux, palier par patch | rien (nos chiffres ne portent que sur le crew) | **manque** |
| Counters, synergies, duel de lane | rien hors crew | **manque** |
| Builds, runes, sorts, compétences | lus par l'adresse interne pour NuzLoL | **à remplacer** par le MCP |
| Taux de victoire par durée de partie | rien | manque (secondaire) |
| Conseil écrit de matchup | rien | manque, mais en anglais |
| Skins en promotion | rien | **manque** |
| Popularité des skins | rien | manque (secondaire) |
| OP Score par partie et minute par minute | notre `Rating`, notre MVP / ACE | autre mesure : à voir, outil vide |
| Champions de la saison (stats agrégées) | calculables sur nos parties | doublon, sauf parties jamais importées |
| Lane score, avance à 7 min, CS à 10 min | timeline + challenges (`LaningPhaseGoldExpAdvantage`…) | doublon (calculable) |
| Rang actuel, V/D, séries | `league-v4` et nos relevés | doublon |
| Stats de partie, objets, runes, bans | match-v5 | doublon |
| Compétences, objets, champions, lore | Data Dragon | doublon |
| Meilleurs joueurs d'un champion | rien | hors sujet |
| Esport, joueurs pro, augments ARAM, clips | rien | hors sujet |

---

## 3. Ce que ça pourrait apporter

Retenu le 2026-12-13 : tout, dans [client-lol.md](client-lol.md) (lots C et D), en **phase 2** de
[client-lol-implementation.md](client-lol-implementation.md), après tout ce que donne le client.

1. **Le passé de chaque compte** (déjà au plan) : dix ans de fins de saison et les pics depuis fin 2024.
2. **Le niveau de chaque partie** : « partie moyenne Émeraude 2 » sur la carte de partie et l'en-tête du match ; une
   stat de profil « tu joues au-dessus / en dessous de ton rang ». Une valeur par partie, stockée sur `LoLGame` à
   l'import, si l'outil de parties répond.
3. **La sélection des champions sur /desktop** : palier et taux du champion verrouillé, counters de l'adversaire de
   lane, synergie avec le jungler, build et runes du patch. Stocké par patch par un job, lu en base.
4. **rAImmus** : donner au coach le duel de lane (favori, conseil, build attendu) et le niveau de la partie.
5. **NuzLoL** : passer les builds imposés sur le MCP, au lieu de l'adresse interne.
6. **Collection** : « En promo cette semaine » sur les skins que le joueur ne possède pas.
7. **Profil** : la place au classement du serveur (« top 21,7 % ») et la distance au seuil Grandmaster.

Règle retenue : tout ce qui s'historise est stocké dans la base de JungleDiff par des jobs (la méta par patch, figée
à sa fin), et aucune page n'appelle OP.GG. À ne pas faire : recopier ce qu'on a déjà (stats, rang, Data Dragon),
dépendre de l'OP Score tant que l'outil de parties renvoie vide.

---

## 4. Avant de construire dessus

- Comprendre pourquoi `lol_list_summoner_matches` renvoie vide (autre compte du crew, après une mise à jour du
  profil sur op.gg).
- Comparer les taux du MCP avec le site (taille d'échantillon, palier par défaut).
- Un seul client MCP dans l'API (`GameOn.External/OpGg`), avec son parseur et des tests sur les réponses relevées,
  des jobs qui écrivent en base et des routes qui ne lisent que la base : si OP.GG change ou refuse, on garde la
  dernière valeur stockée.
