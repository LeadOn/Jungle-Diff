# Fragments du changelog joueurs

Chaque PR qui change quelque chose **pour les joueurs** ajoute ici un fichier Markdown, au nom libre en
kebab-case (`filtre-par-saison.md`). Une PR peut en ajouter plusieurs, ou aucun si rien ne change pour eux.
Un changement de l'application de bureau (`desktop/src-tauri/`) va dans `desktop/.changes/`, même format.

```markdown
---
kind: feature
scope: stats
---
Les statistiques se filtrent maintenant par saison.
```

- `kind` (obligatoire) : `feature` (nouveauté), `improvement` (amélioration) ou `fix` (correction).
- `scope` (facultatif) : la zone touchée, en slug (`a-z`, `0-9`, tirets, 40 caractères au plus) :
  `nuzlol`, `profil`, `partie`, `coach`, `accueil`, `stats`…
- Le texte : **en français, pour un joueur** (ni nom de composant, ni « refacto »), Markdown simple
  (gras, italique, code, liens, listes), une à trois phrases, 1 000 caractères au plus.

Une nouveauté venue de l'API GameOn! (règles NuzLoL, coach, imports du client) s'écrit ici aussi :
l'API n'a pas de changelog, c'est le front qui l'expose qui l'annonce.

- `npm run changelog:check` valide les fragments ; `-- --base main` vérifie aussi que la branche en
  ajoute au moins un (`--allow-empty` si elle ne change rien pour les joueurs).
- À la release, `npm version` les rassemble dans `changelog.json` et `CHANGELOG.md` puis les supprime
  (voir « Players' changelog and releasing » dans le `README.md` du dépôt).
