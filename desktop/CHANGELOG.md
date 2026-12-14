# Changelog

Ce qui change pour les joueurs de l'application de bureau JungleDiff, version par version. Écrit par
`changelog.mjs release` à partir des fragments de `.changes/` : ne pas le modifier à la main.

## 1.5.1 — 2026-12-14

### Corrections

- *nuzlol* — Le glisser-déposer de NuzLoL (réordonner l'équipe, passer un champion au PC, utiliser un objet du sac) marche dans l'application : sous Windows, elle le bloquait.

## 1.5.0 — 2026-12-13

### Nouveautés

- L'application lit ton salon, ta file d'attente, ta sélection des champions, le tableau des scores de ta partie et ton écran de fin de partie, pour la page **Client LoL**. Elle affiche aussi les membres du crew connectés parmi tes amis League : ta liste d'amis ne quitte jamais l'application.
- Ton honneur, le pic du split en cours et la fin et le pic du split précédent sont envoyés à JungleDiff à chaque connexion et après tes parties : ton profil garde ainsi l'historique de tes saisons.

### Améliorations

- La page Client LoL prévient quand League n'est pas en mode « Sans bordure », le seul où les overlays s'affichent.

## 1.4.2 — 2026-12-13

Aucun changement visible pour les joueurs.

## 1.4.1 — 2026-12-12

### Corrections

- *overlays* — Les overlays gardent leur place et leurs réglages même si l'application se ferme pendant qu'elle les enregistre, et ne s'ouvrent plus en double au début d'une partie.
