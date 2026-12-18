# Comprendre le code — guide commenté

## Ordre de chargement des pages qui utilisent la caméra

1. Supabase JS est chargé depuis le CDN.
2. `config.js` définit l'URL et la clé publique du projet.
3. ZXing Browser est chargé depuis jsDelivr.
4. `scanner.js` expose `window.PinceauScanner`.
5. `app.js` crée le client Supabase, vérifie la session puis démarre la page.

L'ordre est volontaire : `scanner.js` et `app.js` dépendent des bibliothèques chargées avant eux.

## Pourquoi séparer les fichiers ?

- Un bug caméra se corrige dans `scanner.js`.
- Une règle visuelle se corrige dans un fichier `.css`.
- Une recherche ou un formulaire se corrige dans `app.js`.
- La disposition de l'inventaire se corrige dans `inventory-map.js`.
- Les fichiers Excel se corrigent dans `inventory-tools.js`.

Cela évite qu'un changement de caméra modifie accidentellement le formulaire ou l'inventaire.

## Flux du scanner

1. L'utilisateur appuie sur Scanner : le navigateur autorise alors la demande caméra.
2. Le code demande en priorité la caméra arrière.
3. Le flux vidéo est affecté à la balise `<video>`.
4. ZXing analyse les images et retourne le texte du code.
5. Le scanner arrête ses contrôles et les pistes caméra.
6. La page qui a lancé le scanner reçoit le texte et remplit son champ.

## Authentification et données

`app.js` vérifie la session Supabase avant de révéler `#appContent`.
Les fonctions d'accès aux données passent par `window.PinceauApp`.
La sécurité réelle est appliquée côté serveur par les politiques RLS, pas par le JavaScript.

## CSS

`personnalisation.css` ne contient que les variables : couleurs, largeurs, rayons et espacements.
`style.css` contient toutes les règles visuelles.
Les pages HTML ne contiennent aucun attribut `style` et les fichiers JS ne définissent pas de styles.
