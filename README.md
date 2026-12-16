# Pulp! — boutique 3D de jus de fruits

Projet Next.js, TypeScript, React Three Fiber et Three.js. Le modèle GLB partagé, les textures WebP et les fichiers de présentation prêts à servir se trouvent dans `public/`. Le site ne fait appel à aucun service distant pour les images, les modèles ni les polices.

## Démarrage

Avec Node.js 22 et npm, lancer ces commandes depuis la racine.

```sh
npm ci
npm run dev -- -p 3001
```

Ouvrir [localhost:3001](http://localhost:3001). Pour la production, utiliser `npm run build` puis `npm start -- -p 3001`.

## Commandes 3D

- Faire glisser la canette pour la tourner sur les deux axes. Les flèches du clavier fonctionnent aussi quand le modèle a le focus.
- Cliquer sur « Glisser pour pivoter » pour basculer en mode déplacement. On peut aussi maintenir Maj, utiliser le bouton droit ou déplacer deux doigts ensemble.
- Utiliser les loupes, les touches + et −, Maj et la molette ou un pincement à deux doigts pour ajuster le zoom.
- Cliquer sur la flèche circulaire ou presser 0 pour retrouver la vue de départ.
- La molette seule et les gestes hors de la canette font défiler la page. Sur grand écran, le défilement vers la fiche entraîne le produit et modifie son éclairage.

Le panier utilise le stockage local du navigateur. Les prix et les données nutritionnelles sont fictifs. Il n’y a ni paiement ni transmission de commande.

## Régénération

Les scripts ont été exécutés avec Blender 5.3 en ligne de commande, Python 3, NumPy et Pillow. Les dépendances JavaScript du générateur sont installées par npm. Avec ces outils dans le PATH, `npm run assets` refait l’ensemble, y compris les aperçus et les rendus Cycles.

| Commande | Sources et sorties |
| --- | --- |
| `npm run art` | `app/products.json`, `scripts/art.mjs` et `scripts/fruit.mjs` dessinent les étiquettes SVG et les mascottes. Les caractères Anton et Barlow Condensed sont convertis en tracés. `scripts/finish.py` produit les textures WebP optimisées dans `public/models/` (`drops.webp` et une étiquette par saveur), les textures Cycles dans `textures/` et le studio HDR compressé RLE dans `public/art/`. |
| `npm run models` | `scripts/model.py` crée dans Blender un unique modèle partagé `public/models/canette.glb` (4 maillages fusionnés par matériau, compressé Meshopt) utilisé par les quatre saveurs. |
| `npm run models -- -- render` | Exporte aussi trois angles de contrôle dans `validation/` et les quatre vues de démarrage transparentes en WebP. |
| `npm run splash` | `scripts/splash.py` forme une nappe paramétrique de liquide, la remaille, ajoute les gouttes et rend une couche avec transparence pour la fiche produit. |
| `npm run lineup` | Assemble les quatre aperçus de la gamme dans `validation/gamme.png`. |

Le corps de la canette est une surface de révolution lissée. La condensation est simulée par une carte partagée (`drops.webp`) et un shader PBR studio léger (`app/studio.ts`) avec environnement cubemap préfiltré généré de manière procédurale. Les mouvements, la lumière et les changements de parfum utilisent la boucle WebGL dans `app/Viewer.tsx` à résolution constante. Les gestes sont traités dans `app/controls.ts`. Une vue Cycles assure l’affichage initial et reste visible si WebGL 2 est absent.

## Validation

Dans un second terminal, avec le serveur actif, exécuter `npx playwright install chromium` si Chromium est absent, puis `npm test`. La variable URL permet de changer de serveur. Les tests contrôlent les GLB intégrés, le rendu WebGL, les gestes tactiles émulés, les changements de produit, le panier, la persistance et la FAQ. Les captures sont enregistrées dans `validation/`.

### Reflets et ombres

Le studio HDR et les GLB restent neutres. Dans `app/studio.ts`, le shader utilise les couleurs CSS du site et la hauteur du changement de fond dans le canevas. La position de chaque fragment, sa normale perturbée par les gouttes et le type de matériau déterminent la lumière réfléchie. Le cadre de référence est l’écran, même pendant les rotations ou le déplacement de deux canettes.

L’ombre utilise la projection de 64 points du profil de chaque modèle visible. La boucle anime la position, la taille et l’opacité d’un dégradé CSS, sans passe 3D supplémentaire. Si les dimensions du modèle changent, actualiser les quatre couples hauteur/rayon dans `app/studio.ts`.

La commande `npm run test:studio` vérifie le suivi des ombres et enregistre cinq étapes du défilement dans `validation/studio/`.
