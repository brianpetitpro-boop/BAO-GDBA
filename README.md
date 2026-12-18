# Pinceau Finder — version 2 restructurée

## Organisation des fichiers

- `index.html` : recherche rapide.
- `recherche+.html` : recherche multicritère.
- `ajouter.html` : création et modification d'une fiche.
- `inventaire.html` : inventaire visuel et outils Excel.
- `config.js` : URL Supabase et clé publique.
- `app.js` : connexion, données, affichage des fiches et initialisation des pages.
- `scanner.js` : caméra et lecture des codes-barres via ZXing.
- `inventory-map.js` : rendu de l'inventaire visuel.
- `inventory-tools.js` : import/export Excel.
- `personnalisation.css` : variables visuelles faciles à modifier.
- `style.css` : toutes les règles CSS.
- `schema.sql` : schéma de référence pour une nouvelle base.
- `migration_v2.sql` : mise à niveau d'une base déjà utilisée, sans effacer les fiches.
- `synchronisation_supabase.sql` : fonction serveur appelée par l'import Excel.

## Avant de publier

1. Fais une sauvegarde de la base Supabase.
2. Conserve `image_temporaire.png` dans le dépôt si tu veux garder le favicon actuel.
3. Vérifie les deux paramètres de `config.js`. La clé doit être une clé `publishable`/`anon`, jamais `service_role`.
4. Dans Supabase SQL Editor, exécute `migration_v2.sql` sur la base existante.
5. Exécute ensuite `synchronisation_supabase.sql`.
6. Déploie les fichiers du ZIP dans la racine du dépôt GitHub Pages.
7. Teste la connexion, la recherche, l'ajout, la modification, l'inventaire et Excel.

## Scanner sur iPhone

Le scanner utilise `@zxing/browser` au lieu de dépendre de `BarcodeDetector`.
Il nécessite :
- HTTPS (GitHub Pages répond en HTTPS) ;
- une autorisation caméra dans Safari ;
- une connexion Internet lors du chargement initial de la bibliothèque CDN.

Le flux vidéo est arrêté lorsque le code est lu ou lorsque le bouton Fermer est utilisé.

## Sécurité

La clé `publishable` est visible par conception dans le navigateur. Les règles RLS de Supabase sont indispensables : elles limitent chaque compte à ses propres fiches. Ne jamais publier une clé `service_role`.

## Attention à l'import Excel

Le classeur importé représente l'inventaire complet. Une synchronisation confirmée supprime les fiches absentes du classeur. Faire une sauvegarde avant toute synchronisation importante.
