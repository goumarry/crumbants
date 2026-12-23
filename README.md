# Crumbants

Une petite fourmi, six gâteaux géants, six fèves à trouver. Jeu 3D solo pour navigateur, prévu pour CrazyGames.
Les règles et l'équilibrage sont décrits dans [GAME_DESIGN.md](GAME_DESIGN.md).

## Commandes
| Commande | Effet |
|---|---|
| `npm install` | installe les dépendances (une seule fois) |
| `npm run dev` | lance le jeu sur http://127.0.0.1:5199 |
| `npm test` | vérifie la simulation (ouvrières, usine, sauvegarde, éboulements…) |
| `npm run zip` | fabrique `crumbants-crazygames.zip`, à envoyer tel quel sur CrazyGames |
| `npm run assets` | reconvertit `art/models/*.glb` en `public/models.bin` après une retouche dans Blender |

## Essais rapides (version de développement)
- `?play` : entre directement en jeu ; `?play&new` : partie neuve. **Attention, elle remplace la sauvegarde de ce navigateur.**
- **F9** : +1 million de pièces (absent de la version publiée).
- Dans la console, `dbg.g` est la partie en cours (`dbg.g.money = 1e6`), `dbg.app.simSpeed = 10` accélère le temps.
- `node tools/gpu.mjs dossier "?play&new" vue=` : capture d'écran automatique dans Edge (Windows), sur la vraie carte graphique.

## Réglages
Tout l'équilibrage est dans `src/core/cfg.ts`, les textes des quatre langues dans `src/core/strings.ts`.
