# Rob a Granny — Jeu d'infiltration 3D

Jeu d'infiltration 3D complet jouable directement dans le navigateur avec **Three.js**, **Vite**, **Web Audio API** et **LocalStorage** (100 % statique, compatible Cloudflare Pages).

## Fonctionnalités principales

- **Maison multi-étages navigable** : Entrée, Salon, Cuisine, Salle à manger, Chambre de Mamie, Salle de bain, Garage, **Pièce secrète** (derrière la bibliothèque coulissante du salon), **Grenier** et **Cave** accessibles par de vrais escaliers.
- **5 maisons à débloquer** : Maison Classique, Maison de Campagne, Villa Moderne, Manoir Hanté (lumières vacillantes) et Maison Futuriste.
- **3 ambiances lumineuses** : Journée, Fin de journée et Nuit avec brouillard, ombres et reflets PBR procéduraux.
- **IA de Mamie (machine à états)** : Endormie, Patrouille, Intriguée, Inspecte, Vous cherche, Vous poursuit, Retourne dormir — vision, audition, déplacement par portes, ouverture automatique des portes et répliques humoristiques en français.
- **Interactions & furtivité** : Portes battantes, vases fragiles bruyants, cachettes (armoire et sous le lit), lampe torche, sprint/accroupissement et extraction vers la camionnette.
- **Progression complète** : Boutique (8 améliorations), collection/codex, 10 succès, défis quotidiens, niveaux de difficulté et sauvegarde locale automatique.
- **Audio procédural** : Pas, portes, grincements, bris de vase, battements de cœur dynamiques, alertes, sons de ramassage selon la rareté et nappe d'ambiance.
- **Contrôles clavier, souris, manette et tactile** (joystick virtuel sur mobile).

## Contrôles

| Action | Touche |
| --- | --- |
| Se déplacer | `ZQSD` / `WASD` / Flèches |
| Regarder | Souris (clic pour verrouiller ou glisser) |
| Courir | `Shift` |
| S'accroupir | `Ctrl` ou `C` |
| Interagir / Se cacher | `E` |
| Lampe torche | `F` |
| Sortir d'une cachette | `H` (ou `E`) |
| Lâcher le dernier objet | `G` |
| Masquer/afficher le HUD | `Tab` |
| Pause | `Échap` |

## Développement & build local

```bash
npm install
npm run dev
npm run build
```

## Déploiement gratuit sur Cloudflare Pages

1. Connectez le dépôt GitHub sur [Cloudflare Pages](https://pages.cloudflare.com/).
2. Configurez :
   - **Build command** : `npm run build`
   - **Build output directory** : `dist`
3. Les fichiers `public/_headers` et `public/_redirects` sont automatiquement copiés dans `dist/`.