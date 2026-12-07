# Pont NuzLoL

Le pont local permet à la page NuzLoL de JungleDiff de lire le client League of Legends lancé sur ton
PC. Une page web ne peut pas le faire seule : l'API du client écoute sur un port aléatoire, derrière
un mot de passe écrit dans un fichier `lockfile` et un certificat auto-signé.

Il ne fait que **lire**, n'écoute que sur `127.0.0.1:47821`, et n'envoie rien nulle part : c'est la
page JungleDiff, connectée à ton compte du crew, qui relaie à l'API ce dont la run a besoin.

## Ce qu'il apporte

- **Synchro immédiate** : dès qu'une game se termine, la page demande à l'API de la lire (sinon la
  tâche de fond le fait en quelques minutes).
- **Tes skins** : les champions capturés reçoivent un de tes skins au hasard (sinon le skin de base).
- **Drops en direct** : les kills de la game en cours sont annoncés au moment où ils tombent.

Sans le pont, NuzLoL fonctionne quand même : les games arrivent par la synchro de l'API.

## Lancer

Node.js 18 ou plus. Double-clique `start.bat` (Windows), ou :

```bash
node tools/nuzlol-bridge/bridge.mjs
```

Laisse la fenêtre ouverte pendant que tu joues, et garde la page de ta run ouverte.

## Réglages (variables d'environnement)

| Variable             | Rôle                                                                   |
| -------------------- | ---------------------------------------------------------------------- |
| `LEAGUE_PATH`        | Dossier d'installation de LoL, si ce n'est pas `C:\Riot Games\...`     |
| `NUZLOL_ORIGINS`     | Sites autorisés à lire le pont, séparés par des virgules               |
| `NUZLOL_BRIDGE_PORT` | Port d'écoute (47821 par défaut ; la page attend ce port-là)           |

## Routes

- `GET /status` — `{ version, client, summoner, phase, live, lastEnded, skins }`
- `GET /skins` — `{ puuid, skins }`, les numéros de skins possédés par clé de champion

Une origine absente de `NUZLOL_ORIGINS` reçoit un `403`, un en-tête `Host` autre que
`127.0.0.1`/`localhost` un `421` (protection contre le DNS rebinding). Les pré-requêtes `OPTIONS`
répondent `Access-Control-Allow-Private-Network: true`, qu'exige Chrome pour qu'un site public
appelle une adresse locale.
