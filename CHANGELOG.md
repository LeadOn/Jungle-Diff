# Changelog

Ce qui change pour les joueurs de JungleDiff, version par version. Écrit par
`changelog.mjs release` à partir des fragments de `.changes/` : ne pas le modifier à la main.

## 2.11.0 — 2026-12-14

**2e page de runes et objet de support**

### Améliorations

- *nuzlol* — Au niveau 3, un champion gagne maintenant une **2e page de runes entière** (arbres, runes et fragments), choisie comme dans le client, et plus seulement une 2e rune majeure. Elle s'affiche dans sa fiche et dans « En game ».

### Corrections

- *nuzlol* — Pendant la game, les drops sur assist d'une game jouée support se lisent aussi quand le client de jeu ne donne pas ton poste : l'app reprend celui de la sélection des champions. C'est toujours le poste de la game qui compte, jamais le rôle prévu du champion.
- *nuzlol* — Tomber support ne coûte plus le build : l'objet de support est toujours accepté dans une game jouée support, et il n'entre jamais dans le build imposé du champion.

## 2.10.0 — 2026-12-13

**Client LoL, maîtrise et saisons**

### Nouveautés

- *application* — La page **Client LoL** de l'application est refaite : ce que fait ton client en ce moment (salon, file, sélection des champions avec le crew nommé, ton adversaire de lane et ton jungler, partie en cours avec le tableau des scores, fin de partie), ton compte (rangs, pics de split, honneur, maîtrise), ta collection, ton historique, le crew en ligne, ta soirée et tes runs NuzLoL. Le détail en direct demande l'application 1.5.0.
- *profil* — Le profil montre ta **maîtrise** (tes cinq meilleurs champions), tes **saisons** classées (pic, fin et plus bas rang de chaque split, en Solo/Duo et en Flex) et un onglet **Collection** avec tes skins et champions possédés. Sous chaque rang : le pic du split en cours, la fin du split précédent et, en Master et au-dessus, la distance au palier suivant.
- *profil* — L'en-tête du profil affiche ton titre, ton niveau de défis (avec ton classement en pourcentage) et ton honneur, lu par l'application de bureau.

### Améliorations

- *admin* — Les admins peuvent corriger à la main le pic et la fin d'un split d'un compte ; une correction n'est plus jamais réécrite par le client.

## 2.9.0 — 2026-12-13

**Échanges, événements rares et pages de runes**

### Nouveautés

- *nuzlol* — **Échanges entre joueurs** : propose un de tes champions contre celui d'une autre run de la même file, avec de l'or en plus d'un côté ou de l'autre (onglet Équipe). Le champion arrive avec son niveau, ses builds, ses runes et son skin si tu le possèdes, mais repart de zéro en affinité ; celui que tu donnes reste visible dans ta run, marqué « Échangé » et hors du mémorial. Un échange toutes les 5 games par run, et une run ne récupère jamais un champion qu'elle a déjà eu.
- *nuzlol* — **Glisser-déposer dans NuzLoL** : réordonne ton équipe dans Aventure, Équipe et En game (ou Alt + ← → sur une carte), fais entrer un champion du PC en le glissant sur une place libre, envoie-en un au PC, ou prépare un échange en glissant un champion du PC sur un membre de l'équipe. Dans la Boutique, glisse un objet du sac sur un champion pour l'utiliser.

### Améliorations

- *nuzlol* — Un nouveau champion arrive maintenant avec **0 d'affinité** (1 avant), sur les nouvelles runs.
- *nuzlol* — Les **double XP** et les **objectifs** qui rapportent de l'or reviennent, mais rarement : environ une game sur dix en porte un. La carte « Prochain round » et la montagne les annoncent à l'avance.
- *nuzlol* — Un champion **au repos reste jouable si personne d'autre ne peut l'être** : quand tous les autres champions de l'équipe sont au repos ou non possédés, il joue normalement et sa game compte (« Au repos · jouable »).
- *nuzlol* — Les **sorts d'invocateur ne font plus partie du build imposé**, sur toutes les runs : prends ceux que tu veux, une game n'est plus jugée dessus.
- *partie* — Les **pages de runes s'affichent comme dans le client** : les deux arbres en colonnes, toutes les runes de chaque rangée, celles choisies allumées dans la couleur de leur arbre, et les fragments en icônes. Sur la page d'une partie comme dans NuzLoL, et les choix de page de NuzLoL se font sur ce même rendu.

### Corrections

- *nuzlol* — Un champion que tu ne possèdes pas dans League est maintenant signalé partout : **« Non possédé »** sur sa fiche, et son icône en haut à droite de sa carte dans l'équipe de l'Aventure.

## 2.8.0 — 2026-12-13

### Nouveautés

- *nouveautes* — Après chaque mise à jour du site ou de l'application de bureau, une fenêtre « Quoi de neuf » présente ce qui a changé. Tout l'historique est sur la page **Nouveautés**, en bas de chaque page.

### Améliorations

- *parametres* — Dans les **Paramètres**, le pseudo s'arrête à 50 caractères et le nom complet à 100. Une photo de profil de plus de 5 Mo est refusée dès qu'on la choisit, et un refus de l'enregistrement dit maintenant quel champ pose problème.
- *profil* — Après un rafraîchissement, le bouton **Rafraîchir** d'un profil attend deux minutes avant de resservir, et dit dans combien de temps le réessayer : pendant ce délai, les données sont déjà à jour et Riot ne serait pas rappelé.
