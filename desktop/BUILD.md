# Générer et publier l'application de bureau

Mode opératoire pour produire les exécutables macOS (`.dmg`) et Windows (`.exe`) de l'application
JungleDiff, puis les mettre à disposition des joueurs. L'application ne contient pas le site : elle
charge `https://junglediff.fr`. Un déploiement du site ne demande donc **aucune** nouvelle version de
l'application ; on n'en publie une que lorsque le code natif (`src-tauri/`) change.

Chaque plateforme se construit **sur elle-même** : le `.dmg` sur un Mac, le `.exe` sur un PC Windows.
Tauri ne sait pas compiler l'un depuis l'autre.

---

## 0. Avant de construire

1. **Ordre de mise en production** : API d'abord (avec ses migrations), puis le site, puis
   l'application. L'application ne parle qu'au site, et le site qu'à l'API : une application publiée
   avant l'API relaierait des données vers des routes qui n'existent pas encore.
2. **Contrat** : si les données échangées entre l'application et la page ont changé, `PROTOCOL` dans
   `src-tauri/src/model.rs` et `DESKTOP_PROTOCOL` dans `app/lib/types/desktop.ts` ont été incrémentés
   ensemble, et le site qui le porte est déjà en ligne. Une application d'un autre protocole affiche
   « Application à mettre à jour » sur `/desktop`.
3. **Version** : la même dans les trois fichiers (le build échoue ou ment sinon) :
   - `desktop/package.json` → `"version"`
   - `desktop/src-tauri/tauri.conf.json` → `"version"`
   - `desktop/src-tauri/Cargo.toml` → `version`

   Juste après, avant le commit et le tag, le changelog joueurs de l'application : depuis `desktop/`,

   ```bash
   npm run changelog:release
   ```

   rassemble les fragments de `desktop/.changes/` sous la nouvelle version dans `desktop/changelog.json`
   et `desktop/CHANGELOG.md`, puis les supprime (`-- --title "…"` pour un titre, `-- --allow-empty` si
   rien ne change pour les joueurs). Le site embarque ce fichier : la fenêtre « Quoi de neuf » de
   l'application l'annonce dès que le **site** qui le porte est en ligne et que le joueur a installé
   cette version (jamais une version au-dessus de la sienne). Le site se déploie donc avec ce commit.
4. **Contrôles** (sur la machine de build, depuis `desktop/src-tauri`) :

   ```bash
   cargo clippy --all-targets
   ```

   ```bash
   cargo test
   ```

   `clippy` ne doit rien signaler, les tests doivent tous passer.
5. **Clé de signature des mises à jour** (une fois pour toutes, voir 5.) : elle doit être présente sur
   chaque machine de build, et chargée dans le terminal avant `npm run build`, qui échoue sans elle :

   ```bash
   export TAURI_SIGNING_PRIVATE_KEY="$HOME/.tauri/junglediff.key"
   ```

   ```bash
   IFS= read -rs TAURI_SIGNING_PRIVATE_KEY_PASSWORD && export TAURI_SIGNING_PRIVATE_KEY_PASSWORD
   ```

   (`read -rs` saisit le mot de passe sans l'afficher ni l'écrire dans l'historique ; `-r` et `IFS=` le
   gardent tel quel, barres obliques inverses et espaces compris.) Sous Windows,
   dans PowerShell : `$env:TAURI_SIGNING_PRIVATE_KEY = "$HOME\.tauri\junglediff.key"` puis
   `$env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = Read-Host "Mot de passe de la clé"`.

---

## 1. macOS (`.dmg`)

### Prérequis (une fois)

- macOS 11 ou plus récent.
- Outils en ligne de commande d'Xcode :

  ```bash
  xcode-select --install
  ```

- Rust, via rustup (https://rustup.rs) :

  ```bash
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
  ```

- Node.js 24 LTS.
- Pour un `.dmg` qui tourne aussi sur les Mac Intel, la cible Intel de Rust :

  ```bash
  rustup target add x86_64-apple-darwin
  ```

### Construire

Depuis la racine du dépôt :

```bash
cd desktop && npm ci
```

Puis, au choix :

- **Apple Silicon seulement** (M1 et suivants), le plus rapide :

  ```bash
  npm run build
  ```

  Résultat : `src-tauri/target/release/bundle/dmg/JungleDiff_<version>_aarch64.dmg`
  (et l'application seule dans `src-tauri/target/release/bundle/macos/JungleDiff.app`).

- **Universel** (Apple Silicon et Intel), celui à publier :

  ```bash
  npm run build -- --target universal-apple-darwin
  ```

  Résultat : `src-tauri/target/universal-apple-darwin/release/bundle/dmg/JungleDiff_<version>_universal.dmg`.

Le build produit aussi le paquet de mise à jour (`bundle/macos/JungleDiff.app.tar.gz`) et sa signature
(`.sig`). Rassembler ensuite la release :

```bash
npm run release:manifest -- --notes "Ce qui change, en une phrase pour les joueurs"
```

Le script copie dans `desktop/release/` le `.dmg`, le paquet de mise à jour et écrit `latest.json`,
le manifeste que lisent les applications installées. Il refuse un paquet signé pour une autre version
(un build oublié) et dit quelles plateformes manquent encore.

Le premier build compile toutes les dépendances (quelques minutes) ; les suivants sont incrémentaux.
L'avertissement `skipping app notarization` est attendu : la notarisation demande un compte
développeur Apple, que le projet n'a pas.
Pendant la création du `.dmg`, le Finder s'ouvre brièvement pour en dessiner la fenêtre : ne pas y
toucher.

### Vérifier

1. Ouvrir le `.dmg`, glisser JungleDiff dans Applications, le lancer.
2. Se connecter, ouvrir `/desktop` (lien « Client LoL » dans l'en-tête) : avec le client League
   lancé, le point passe au vert et le compte s'affiche.
3. La signature ad hoc doit être présente (Tauri la pose, `signingIdentity: "-"`) :

   ```bash
   codesign -dv src-tauri/target/release/bundle/macos/JungleDiff.app
   ```

   La sortie doit contenir `Signature=adhoc`.

---

## 2. Windows (`.exe`)

### Prérequis (une fois)

- Windows 10 ou 11, 64 bits.
- **Visual Studio Build Tools 2022** (https://visualstudio.microsoft.com/fr/visual-cpp-build-tools/),
  charge de travail « Développement Desktop en C++ » (compilateur MSVC et SDK Windows).
- **Rust** via rustup (https://rustup.rs), chaîne par défaut `stable-x86_64-pc-windows-msvc` (celle
  que propose l'installeur).
- **Node.js 24 LTS** et **Git**.
- WebView2 : déjà présent sur Windows 11 et sur un Windows 10 à jour.

Les deux premiers s'installent aussi avec winget (accepter l'élévation UAC des Build Tools : la
refuser fait échouer l'installation avec le code 1602) :

```powershell
winget install --id Microsoft.VisualStudio.2022.BuildTools --exact --override "--passive --wait --norestart --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
```

```powershell
winget install --id Rustlang.Rustup --exact
```

Ouvrir ensuite un nouveau terminal, pour que `cargo` soit dans le `PATH`.

### Construire

Dans PowerShell :

```powershell
git clone https://github.com/LeadOn/Jungle-Diff.git
cd Jungle-Diff\desktop
npm ci
npm run build
```

Résultat : `src-tauri\target\release\bundle\nsis\JungleDiff_<version>_x64-setup.exe`, et sa signature
`.sig` : l'installeur sert aussi de paquet de mise à jour.

Pour l'ajouter au manifeste du Mac, récupérer d'abord le `latest.json` publié en pré-version (voir 3.)
dans `desktop\release\`, puis :

```powershell
gh release download desktop-v1.0.0 --repo LeadOn/Jungle-Diff --pattern latest.json --dir release
npm run release:manifest
```

L'installeur s'installe pour l'utilisateur courant (pas de droits administrateur), en français, et
télécharge WebView2 s'il manque.

### Vérifier

1. Lancer le `.exe`, installer, ouvrir JungleDiff depuis le menu Démarrer.
2. Même contrôle qu'en 1. : connexion, puis `/desktop` avec le client League lancé.
3. Si le client n'est jamais détecté : l'application trouve League grâce à la liste d'installations du
   client Riot (`C:\ProgramData\Riot Games\RiotClientInstalls.json`), puis dans les dossiers usuels,
   puis par la ligne de commande du processus `LeagueClientUx`. Lancer un build de debug
   (`npm run dev`, contre un `nuxt dev` local) affiche dans le terminal où elle a cherché
   (`[desktop] …`).

### Vérifier les overlays (depuis 1.2.0, sur les deux plateformes)

1. Sur `/desktop`, « Disposer les overlays » : trois cadres dorés apparaissent par-dessus tout
   (« Build imposé », « Drop sur kill », « Objet hors build »), en aperçu vide.
2. Les déplacer en les faisant glisser, les redimensionner par leur coin : le contenu suit la taille.
3. « Terminer », quitter l'application, la relancer, redisposer : ils reviennent où on les a laissés
   (`overlays.json` dans le dossier de données de l'application).
4. Lancer une game NuzLoL qui compte avec League en « Sans bordure » : le build imposé s'affiche en
   réduit, pâle (l'opacité réglée sur `/desktop`) ; « Drop sur kill » et « Objet hors build » seulement
   quand il y en a un. Un clic droit ou gauche à travers un overlay atteint bien League.
5. Laisser la souris sur un overlay : il s'ouvre en entier depuis son coin (« Objet hors build » et
   « Drop sur kill » depuis la gauche, vers la droite), sans espace vide sous son contenu. La retirer : il
   se referme.
6. Un clic gauche à travers un overlay réduit (sans s'y arrêter) ne le déplace pas. Laisser la souris
   dessus jusqu'à ce qu'il s'ouvre, puis clic gauche : il passe en déplacement (cadre doré), on le fait glisser et on le
   redimensionne par son coin ; sortir la souris (ou un clic droit) le relâche, garde sa place et rend
   le focus à League.
7. Depuis 1.3.0 : un overlay ouvert par la souris porte une croix à son coin haut droit. Un clic dessus le
   ferme sans le déplacer, et le clic suivant au même endroit atteint League. `/desktop` affiche
   « Fermé pour cette game » avec « Réafficher » ; à la game suivante, il revient tout seul.
8. En support, une assist sur un champion qui n'est pas dans la run peut le faire dropper pendant la game
   (bandeau et overlay « Drop sur kill »).
9. Depuis 1.4.0 : `/desktop`, journal des relais, affiche « N skins et M champions enregistrés ». Dans
   NuzLoL, l'équipe, le PC et la roue disent « Possédé » ou « Non possédé » pour chaque champion ; un
   champion acheté dans le client (pas un loué ni la rotation gratuite) apparaît au relevé suivant (10 min au plus, ou au redémarrage).
10. Fermer la fenêtre principale : l'application doit quitter (les overlays ne la gardent pas ouverte).

### Vérifier le client en direct (depuis 1.5.0)

Les formes du salon, de la file, de la sélection, des amis et de la fin de partie n'ont pas encore été
relevées dans un vrai client : chaque lecture est optionnelle, et un champ manquant laisse son bloc vide sans
rien casser. À vérifier une fois, en notant ce qui manque :

1. `/desktop`, « Maintenant » : un salon à deux (membres, chef, postes demandés), la file (temps, estimation,
   partie trouvée, acceptée), une sélection (cellules, survol puis verrouillage, bannis, minuteur, adversaire de
   lane et jungler en draft), une partie (KDA, sbires, or, tours, dragons, hérauts, barons), l'écran de fin
   (résultat, KDA, maîtrise gagnée).
2. « Crew en ligne » : un membre du crew ami sur League apparaît, en partie avec son champion.
3. « Application » : avec League en plein écran ou fenêtré, l'avertissement « Sans bordure » s'affiche.
4. Journal des relais : « Honneur et saisons du client » part à la connexion, puis environ deux minutes après une
   partie si un pic a changé, jamais deux fois à l'identique. Le profil montre ensuite le pic du split en cours,
   la fin et le pic du précédent, et l'honneur (API 8.12.0).
5. Un compte Diamond ou plus proche de l'inactivité : « perte de LP dans N j » sous son rang (onglet Compte).

---

## 3. Publier

Deux choses lisent les releases GitHub du dépôt :

- **les joueurs qui téléchargent**, depuis le bouton de `/desktop`, qui pointe sur
  `NUXT_PUBLIC_DESKTOP_DOWNLOAD_URL`, par défaut `https://github.com/LeadOn/Jungle-Diff/releases/latest` ;
- **les applications installées**, qui demandent `https://junglediff.fr/api/desktop/update` toutes les
  six heures. Le site y sert le `latest.json` de la release `desktop-vX.Y.Z` publiée la plus haute
  (ni brouillon, ni pré-version), relu sur GitHub au plus toutes les dix minutes. Le marqueur
  *Latest* n'y joue aucun rôle.

Une release se publie donc en deux temps, en **pré-version** tant que Windows n'y est pas : les
applications installées ne la voient pas encore.

1. Sur le Mac, après le build universel et `npm run release:manifest` :

   ```bash
   gh release create desktop-v1.0.0 release/* --repo LeadOn/Jungle-Diff --prerelease --title "JungleDiff pour ordinateur 1.0.0" --notes "Première version de l'application de bureau : skins, suivi en partie, LP exacts et parties personnalisées depuis ton client League."
   ```

   Les notes peuvent venir du changelog joueurs (`--silent` garde npm hors de la sortie) :

   ```bash
   npm run --silent changelog:notes | gh release create desktop-v1.5.0 release/* --repo LeadOn/Jungle-Diff --prerelease --title "JungleDiff pour ordinateur 1.5.0" --notes-file -
   ```

2. Sur le PC, après le build et `npm run release:manifest` (qui a repris le `latest.json` du Mac) :

   ```powershell
   gh release upload desktop-v1.0.0 release\JungleDiff_1.0.0_x64-setup.exe release\latest.json --repo LeadOn/Jungle-Diff --clobber
   ```

3. Vérifier que `latest.json` de la release liste bien `darwin-aarch64`, `darwin-x86_64` et
   `windows-x86_64`, puis la publier :

   ```bash
   gh release edit desktop-v1.0.0 --repo LeadOn/Jungle-Diff --prerelease=false --latest
   ```

4. **Attention à « Latest »**, pour le bouton de téléchargement seulement : `releases/latest` désigne la
   dernière release marquée *Latest* du dépôt, quelle qu'elle soit, et le dépôt en contient déjà une
   du site (« First release! », 1.0.0). Publier les releases de l'application avec `--latest` et
   celles du site avec `--latest=false` ; ou pointer `NUXT_PUBLIC_DESKTOP_DOWNLOAD_URL` sur la release
   précise et la changer à chaque version (variable lue au démarrage du conteneur : un redémarrage
   suffit).
5. Vérifier depuis un navigateur privé que le bouton « Télécharger » de `/desktop` mène bien aux
   fichiers, et que `https://junglediff.fr/api/desktop/update` sert le nouveau manifeste (dans les dix
   minutes).

---

## 4. Première ouverture chez un joueur

L'application n'est signée ni par Apple ni par Microsoft : chaque système avertit au premier
lancement. Le texte de `/desktop` le dit déjà ; pour mémoire :

- **macOS** : au premier lancement, macOS refuse d'ouvrir. Aller dans Réglages Système →
  Confidentialité et sécurité, tout en bas, « Ouvrir quand même », puis confirmer. Si macOS dit que
  l'application « est endommagée » (attribut de quarantaine sur un téléchargement), dans un terminal :

  ```bash
  xattr -cr /Applications/JungleDiff.app
  ```

- **Windows** : SmartScreen affiche « Windows a protégé votre ordinateur ». Cliquer sur
  « Informations complémentaires », puis « Exécuter quand même ».

---

## 5. Mises à jour automatiques

Les applications installées se mettent à jour seules à partir de 1.0.0 :

- une minute après le lancement, puis toutes les six heures, l'application demande au site la
  dernière version, **jamais pendant une partie** ;
- si elle est plus récente, elle la télécharge en arrière-plan et vérifie sa signature ;
- `/desktop` affiche alors « Version X prête » et un bouton « Redémarrer et mettre à jour », refusé
  pendant une partie et tant que les LP exacts d'une partie classée attendent d'être envoyés (le reste
  de ce qui attend revient tout seul après le redémarrage) ; sinon la mise à jour
  s'installe quand le joueur ferme l'application. Elle ne s'installe jamais sous ses yeux.

Sous Windows, l'installeur se lance en mode passif (une barre de progression, aucun clic) ; sous macOS,
l'application est remplacée en place. Les données locales (`handed-off.json`) sont conservées.

### La clé de signature

Une application n'installe qu'un paquet signé par la clé dont elle porte la moitié publique
(`plugins.updater.pubkey` dans `tauri.conf.json`), **et pour la version annoncée**
(`requireSignedVersion`) : un manifeste falsifié ne peut ni pousser un paquet étranger ni faire
réinstaller une vieille version. Elle se génère une fois, depuis `desktop/` (où le CLI Tauri est
installé par `npm ci`) :

```bash
npx tauri signer generate -w ~/.tauri/junglediff.key
```

La commande demande un mot de passe, écrit la clé privée dans `~/.tauri/junglediff.key` et la clé
publique dans `junglediff.key.pub`, dont le contenu va dans `pubkey`.

- La clé privée et son mot de passe ne vont **jamais** dans le dépôt. Les garder dans un gestionnaire
  de mots de passe, et copier la clé sur le PC Windows de build.
- **Perdre la clé, c'est perdre les mises à jour** : les applications installées refuseront tout
  paquet signé par une autre. Il faudrait alors publier une version avec une nouvelle clé, que chaque
  joueur réinstalle à la main.
- Pour tester une mise à jour sans rien publier : `JUNGLEDIFF_UPDATE_URL` remplace l'adresse du
  manifeste au lancement de l'application. La signature reste exigée.

## Limites connues

- Pas de signature Apple ni Microsoft : les avertissements de la partie 4 restent.
- Pas de workflow de release : les deux plateformes se construisent à la main, chacune sur sa machine.
- Les overlays ne s'affichent pas par-dessus League en plein écran exclusif : le joueur doit choisir
  « Sans bordure » dans les options vidéo du jeu. Sur macOS, les fenêtres transparentes demandent
  `macOSPrivateApi` (et la fonctionnalité `macos-private-api` de `tauri`), ce qui exclut le Mac App
  Store, où JungleDiff n'est pas.
