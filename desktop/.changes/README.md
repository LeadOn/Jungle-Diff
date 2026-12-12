# Fragments du changelog de l'application de bureau

Un fichier par changement que les joueurs remarquent **dans l'application** (`src-tauri/`), au format
de `../../.changes/README.md`. Ce qui change dans le site, même affiché dans l'application, va dans
le `.changes/` de la racine.

`npm run changelog:release` (depuis `desktop/`, après avoir changé la version, voir `BUILD.md`) les
rassemble dans `changelog.json` et `CHANGELOG.md` de ce dossier, puis les supprime.
