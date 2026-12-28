# Crumbants

Une petite fourmi, six gâteaux géants, six fèves à trouver. Jeu 3D pour navigateur, seul ou à plusieurs (jusqu'à 4), prévu pour CrazyGames.
Les règles et l'équilibrage sont décrits dans [GAME_DESIGN.md](GAME_DESIGN.md).

## Commandes
| Commande | Effet |
|---|---|
| `npm install` | installe les dépendances (une seule fois) |
| `npm run dev` | lance le jeu sur http://127.0.0.1:5199 |
| `npm test` | vérifie la simulation (ouvrières, usine, sauvegarde, éboulements, araignées, Arachna, coop…) ; `npm test coop` n'en lance qu'une |
| `npm run zip` | fabrique `crumbants-crazygames.zip`, à envoyer tel quel sur CrazyGames |
| `npm run texts` | liste les textes sans traduction |
| `npm run balance -- 1 0.7 6 60` | un robot joue une partie (graine, niveau, heures de jeu, secondes de calcul) |
| `npm run assets` | reconvertit `art/models/*.glb` en `public/models.bin` après une retouche dans Blender |

## Essais rapides (version de développement)
- `?play` : entre directement en jeu ; `?play&new` : partie neuve. **Attention, elle remplace la sauvegarde de ce navigateur.**
- **F9** : panneau d’essai (argent, gâteaux, raids, Arachna, vitesse…), absent de la version publiée.
- `?fakesdk=fr,user` : faux SDK CrazyGames, sans réseau (options dans `src/core/fake-sdk.ts`) ; `?crazy` : le vrai SDK, en mode essai.
- Dans la console, `dbg.g` est la partie en cours (`dbg.g.money = 1e6`), `dbg.app.simSpeed = 10` accélère le temps.
- `node tools/gpu.mjs dossier "?play&new" vue=` : capture d'écran automatique dans Edge (Windows), sur la vraie carte graphique.

## Essayer sur un téléphone ou une tablette
`npm run dev -- --host` affiche une adresse « Network » : l'ouvrir sur l'appareil, connecté au même Wi-Fi. Sous WSL, cette adresse n'est visible du reste du réseau qu'avec le mode réseau « mirrored » (`networkingMode=mirrored` dans `.wslconfig`). Sinon, dans Edge ou Chrome : F12, puis l'icône téléphone, puis recharger la page.

## Jouer à plusieurs
Un joueur ouvre sa colonie (touche C) et donne son code. Sa machine fait tourner la partie, les autres s'y connectent directement (WebRTC). Le service public [PeerJS](https://peerjs.com) sert seulement à se trouver, et n'est contacté que si on clique sur « Jouer à plusieurs ». Code : `src/net/`.

## Réglages
Tout l'équilibrage est dans `src/core/cfg.ts`, les textes des quatre langues dans `src/core/strings.ts`.

## Envoyer sur CrazyGames
Tout est dans [CRAZYGAMES.md](CRAZYGAMES.md) : fichier à envoyer, cases à cocher, textes et images.
