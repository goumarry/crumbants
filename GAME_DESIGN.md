# 🐜👑 CRUMBANTS — Document de game design complet

> Un gâteau géant. Des millions de miettes. **Une seule fève.**
> Des fourmis croquent le gâteau miette par miette, s'organisent en colonie, construisent des usines… et cherchent la fève.

Ce document rassemble **toutes les idées du jeu**, son fonctionnement détaillé et **l'équilibrage chiffré** tel qu'il est codé aujourd'hui.
Tous les chiffres viennent de `src/core/cfg.ts` et de `src/sim/`. Si vous modifiez l'équilibrage, c'est là qu'il faut aller, et ce document devra être mis à jour.

---

## Sommaire

1. [Concept et intentions](#1-concept-et-intentions)
2. [Boucle de jeu](#2-boucle-de-jeu)
3. [Le monde](#3-le-monde)
4. [Le gâteau en blocs (voxels)](#4-le-gâteau-en-blocs-voxels)
5. [La fourmi du joueur](#5-la-fourmi-du-joueur)
6. [Récolte à la main et trouvailles rares](#6-récolte-à-la-main-et-trouvailles-rares)
7. [Économie et vente](#7-économie-et-vente)
8. [Les améliorations (boutique)](#8-les-améliorations-boutique)
9. [Les ouvrières](#9-les-ouvrières)
10. [Les bâtiments](#10-les-bâtiments)
11. [Tapis roulants et logistique](#11-tapis-roulants-et-logistique)
12. [La chaîne d'usines](#12-la-chaîne-dusines)
13. [La fève](#13-la-fève)
14. [Progression des gâteaux](#14-progression-des-gâteaux)
15. [Mode de jeu](#15-mode-de-jeu--web-seul-ou-à-plusieurs-crazygames)
16. [Interface (HUD)](#16-interface-hud)
17. [Commandes](#17-commandes)
18. [Analyse d'équilibrage](#18-analyse-déquilibrage)
19. [Technique](#19-technique)
20. [Historique des décisions](#20-historique-des-décisions)
21. [Pistes et idées pour la suite](#21-pistes-et-idées-pour-la-suite)
22. [Version 2.1 : la menace, la fin et la suite](#22-version-21--la-menace-la-fin-et-la-suite)
23. [Version 2.3 : CrazyGames et interface](#23-version-23--crazygames-et-interface)
24. [Version 2.4 : confort et lieux](#24-version-24--confort-et-lieux)

---

## 1. Concept et intentions

### Le pitch
On incarne une **fourmi** au milieu d'un pique-nique. Sur la couverture trônent **six gâteaux géants**, faits de millions de miettes. Chacun cache **une fève**.
- Au début, seule la **galette** est accessible : les cinq autres attendent sous des **cloches de verre**.
- On croque à la main, miette par miette, et on rapporte son butin à la **fourmilière** pour le vendre.
- Puis on recrute des **ouvrières**, on pose des **mandibules automatiques**, des **tapis roulants** et des **entrepôts**, et enfin des **usines** qui reconstituent des gâteaux (boulettes, petits gâteaux, gâteaux royaux) vendus beaucoup plus cher.

Rapporter la fève d'un gâteau à la fourmilière rapporte une couronne, un gros bonus et **débloque le gâteau suivant** : sa cloche s'envole et une **traînée de sable** se trace jusqu'à lui. Chaque gâteau a 2× plus de miettes que le précédent, et ses miettes valent 2× plus. Une **gestionnaire** répartit les ouvrières entre les gâteaux. Le but : trouver **les six fèves**.

### Inspirations
- **Moon Sweepers** et **Find The Needle** : une récolte difficile et lente au début, puis une automatisation qui fait exploser les gains, avec un objectif caché à trouver dans une masse énorme.
- Les jeux d'usine (Factorio, Satisfactory) pour les tapis et les chaînes de transformation, en version très simplifiée.
- Les incrementals (Cookie Clicker…) pour les prix qui montent de façon exponentielle et les multiplicateurs.
- Minecraft pour le côté « creuser des blocs et faire des galeries ».

### Intentions de design
| Intention | Comment le jeu y répond |
|---|---|
| **Satisfaction immédiate** | Bruit de croc, particules de miettes, pièces qui volent, gros chiffres qui montent |
| **Progrès visible** | Le gâteau se creuse réellement : galeries, cratères des machines, tunnels des ouvrières |
| **Coopération** | Porte-monnaie **commun** : tout achat profite à toute la colonie |
| **Simple à prendre en main** | Un seul bouton pour croquer, une vente automatique en passant à la fourmilière |
| **Jouable partout** | Jeu web solo (three.js) publié sur CrazyGames, sauvegarde automatique |
| **Ton humoristique « pâtisserie »** | Fève, couronne en carton, trophées, « Pub à la télé fourmi », « Chefs pâtissiers »… |

---

## 2. Boucle de jeu

```
            ┌────────────────────────────────────────────┐
            ▼                                            │
  Croquer le gâteau ──► Sac plein ──► Fourmilière (vente) ──► 🪙 Pièces
            │                                            │
            │ (rare) pépite / amande                   ▼
            │                                     Boutique commune
            ▼                                     (améliorations,
   Creuser vers la fève                            bâtiments)
            │                                            │
            ▼                                            ▼
     👑 FÈVE RAPPORTÉE ──► bonus + gâteau suivant      Automatisation :
        débloqué (×2 miettes, ×2 valeur)          ouvrières, mandibules,
        → la gestionnaire répartit les ouvrières   tapis, usines
```

### Les quatre phases d'une partie
1. **La main (0 – 400 🪙)** : on croque 1 miette à la fois avec un sac de 3. On achète d'abord mandibules et sac.
2. **Les premières ouvrières (60 🪙 et plus)** : elles font l'aller-retour toutes seules. C'est le premier revenu passif.
3. **L'ingénierie (400 🪙)** : elle débloque tapis, grues, entrepôts et roues à fourmi. Les revenus se mesurent alors en dizaines puis en centaines de pièces par seconde.
4. **Les usines (4 000 🪙 et plus)** : compacteur, puis four, puis décorateur. La valeur par miette passe de ×1,6 à ×5.

À tout moment, **chercher la fève du gâteau en cours** est l'objectif de fond. Les six fèves trouvées, la partie est gagnée (on peut continuer à faire tourner la colonie).

---

## 3. Le monde

### Le pique-nique
- Code : `src/decor.js` (décor), `src/layout.js` (positions de tout), `src/picnic.js` (cloches, chemin de fourmis, gestionnaire). Échelle : 1 unité ≈ 2 mm.
- Une **couverture de pique-nique vichy** posée à même le sol (x de −222 à 201, z de −320 à 42,6 : resserrée pour que le pique-nique ne paraisse pas vide). La **fourmilière est juste après sa lisière sud, dans l'herbe**, entourée de touffes. Le sol est parfaitement plat jusqu'au bord (il est percé sous la couverture) et le bord du tissu descend dans le sol : aucun jour entre la couverture et l'herbe.
- Couverture : relief du tissage, ourlet replié avec piqûre rouge, franges. **8 grands plis** (bourrelets de tissu de 2,4 à 3,5 de haut, `FOLDS` dans `layout.js`) cassent la platitude : ta fourmi les **escalade** (le sol suit la hauteur du tissu), on ne peut pas **construire** dessus, et les ouvrières ne les traversent pas (leurs trajets vers un entrepôt les évitent). Ailleurs, la couverture est plate.
- **Herbe uniquement autour de la couverture** (bande de 112 unités, ~70 000 brins instanciés, moitié moins en qualité basse). Rase dans la clairière devant le nid (à hauteur de fourmi), elle monte jusqu'à ~150 unités et forme un mur qui cache l'horizon. Les brins ondulent au vent, s'écartent entre la caméra et la fourmi, et **ne poussent pas à travers les bâtiments** (texture d'occupation des cases). Pâquerettes, pissenlits, aigrettes, trèfles et épis d'herbes folles. Au-delà : un sol plat et des cimes d'arbres dans la brume.
- L'ombre du soleil suit la fourmi (zone de 250 × 250).
- **Objets géants**, placés entre les gâteaux et les traînées (positions et encombrement dans `PROPS`, `src/layout.js`) : **panier en osier** entrouvert (torchon vichy, baguette, pomme), **couronne en carton dorée**, **couteau**, **bolée** et **bouteille de cidre**, **serviette et fourchette**, **pot de confiture de cerise**, **cerises**, **coupe de clémentines**, **assiette en faïence peinte avec une part de galette**, **morceaux de sucre** empilés, **bouchon** de liège, **grandes feuilles mortes** (plates, on marche dessus), **serpentins**, confettis et grosses miettes. Les plus gros objets (panier, coupe, assiette) sont réduits pour rester à l'échelle des gâteaux ; les positions ont été calculées automatiquement pour laisser de la place autour des gâteaux et du chemin. On s'y cogne et on ne construit pas dessous. **Collisions ajustées** sur les vrais modèles (`COLLIDERS` dans `layout.js` : cercles et rectangles orientés, avec une grille de recherche) : le pied de la coupe, le corps du pot, la lame et le manche du couteau, la serviette, la fourchette, chaque serpentin, les morceaux de sucre, les plus grosses miettes. Les machines sont solides aussi (pas les tapis : on marche dessus).
- **Finitions** : couverts en acier poli (fourchette galbée et cintrée à quatre dents, couteau à lame courbe et manche en bois à rivets en laiton), serviette de lin brodée (point de croix, monogramme, coin rabattu), coupe en faïence peinte, ombres de contact douces sous chaque objet et chaque machine, reflets de l'environnement renforcés.

### Les six gâteaux
| N° | Recette | Position (x, z) | Miettes | Valeur d'une miette |
|---|---|---|---|---|
| 1 | Galette frangipane | (0, 0), à côté du nid | 3,12M | ×1 |
| 2 | Forêt-noire | (119, −43) | 6,25M | ×2 |
| 3 | Fraisier | (106, −175) | 12,5M | ×4 |
| 4 | Matcha impérial | (−29, −162) | 25M | ×8 |
| 5 | Citron meringué | (−134, −77) | 50M | ×16 |
| 6 | Myrtille cosmique | (−140, −239) | 100M | ×32 |
- Même taille pour tous (**rayon 38 cases, 12 blocs de haut**) : c'est le nombre de miettes **par bloc** qui double (60, 120, 240…).
- Chacun repose sur une **semelle dorée** festonnée et une semelle de pâte sombre (le sol des galeries). Un **panneau** (poteaux plantés derrière la planche, chapeau en bois) planté devant indique son numéro, sa recette et son état (🔒 « Rapporte la fève n°… », ou ses multiplicateurs).
- **Cloche de verre** sur chaque gâteau verrouillé (rayon 43, parois droites et dôme, 37 de haut : aucun décor de gâteau ne la touche) : on voit le gâteau, mais on ne peut ni l'approcher, ni le croquer, ni construire autour, ni l'atteindre avec une grue. Au déblocage, elle se soulève, vacille et s'envole.
- **Chemin de fourmis** : un sentier discret (bande étroite à peine tassée, traces de pas en quinconce, quelques grains) relie les gâteaux débloqués. Chaque tronçon part de la porte du gâteau précédent, **longe ce gâteau**, puis file vers le suivant : mis bout à bout, ils forment un seul chemin continu. Il se trace au déblocage. C'est une **autoroute** : la fourmi joueuse y court ×1,8, les ouvrières y filent ×4 (`TRAIL_BOOST`, `ROUTE_SPEED`, tronçons dans `PATH_SEGS`).
- **Pas de relais** : la seule fourmilière est le nid. Pour éviter les grands allers-retours depuis les gâteaux lointains, on construit des **entrepôts** (voir §10).

### Où aller, où construire
- **Se déplacer** : partout sur la couverture et dans la clairière d'herbe rase devant le nid (rayon 58,5 autour du premier gâteau, `MOVE_LIMIT`), sauf dans les cloches et les objets.
- **Construire** : partout sur la couverture et dans la clairière (rayon 60, `PLATE_R`), sauf sur les gâteaux, sous les objets, autour des cloches, sur le nid et le bureau de la gestionnaire. En mode construction, une **grille** s'affiche autour du curseur, seulement là où l'on peut construire. Une vieille sauvegarde qui aurait des bâtiments mal placés les voit retirés et remboursés à 100 %.

### La fourmilière (dépôt / vente)
- Elle est en **(0, 47)**, juste au sud du premier gâteau, dans l'herbe, avec un rayon de 3.
- C'est une vraie fourmilière des bois (`src/render/nest.ts`, relief dans `nestH`) : un **monticule de terre irrégulier** (bosses, ravines, cône décentré) adossé à une **vieille souche fendue**, couvert d'aiguilles de pin, avec des racines, des marches en rondins, plusieurs bouches de tunnel qui s'enfoncent, champignons, glands et guirlandes de lanternes. **On peut grimper dessus**. Devant : un portique de branches avec lanternes et fanions, le panneau « Fourmilière », et un **rayon doré** visible de loin, qui s'efface quand la caméra est tout près.
- **Vente automatique** : dès qu'une fourmi chargée passe à moins de 4,8 unités du centre, son sac est vendu (au plus une vente toutes les 0,5 s). En touchant un **entrepôt**, elle y vide son sac (sans être payée : les miettes repartent par sa sortie).
- Un tapis qui débouche dans la fourmilière y vend aussi ses objets.
- C'est **là qu'on rapporte les fèves**.

### La gestionnaire
- À côté du nid, en (10, 50,5) : une fourmi violette à lunettes, un crayon derrière l'antenne, assise sur une **chaise en bois tourné à coussin vichy** derrière son bureau, une **boîte d'allumettes** (grattoirs bruns sur les grands côtés, bouts imprimés, tiroir entrouvert plein d'allumettes à tête rouge, carnet de comptes, papiers, crayon, encrier en capsule, plaque « Gestion des ouvrières »). Elle porte des **lunettes rondes** devant les yeux et un crayon (gomme rose, bague dorée) calé sur le côté de la tête.
- Elle **dort** (tête sur le bureau, « Z z z ») tant qu'il n'y a qu'un gâteau. Elle **se réveille** quand le 2e gâteau est débloqué : un « ! » rebondit au-dessus d'elle tant qu'on ne lui a pas parlé. Éveillée, elle regarde la fourmi qui approche et note des choses dans son carnet.
- **E** à moins de 5 unités : ouvre sa fenêtre de **répartition des ouvrières** (voir §9).

### Point d'apparition
- La fourmi apparaît en (4, 41), entre la fourmilière et le premier gâteau.
- La caméra est placée derrière elle, face au gâteau.

---

## 4. Le gâteau en blocs (voxels)

### Structure
- Le gâteau est une **grille 3D de blocs de 1 × 1 × 1 unité** : 78 × 78 cases au sol × 12 de haut, soit 73 008 emplacements, dont **52 248 blocs** remplis au départ.
- **Chaque bloc contient des miettes** :
  - 60 miettes par bloc sur le 1er gâteau, puis **×2 à chaque nouveau gâteau** (120, 240, 480…), avec un plafond à 60 × 2²².
  - Total du 1er gâteau : **3,13 millions de miettes**.
- Quand un bloc tombe à 0 miette, il **disparaît et laisse un trou**. On peut creuser de vraies **galeries**, s'y faufiler, faire des cratères ou des tunnels…
- **Le gâteau est affiché lisse, pas en cubes** : sa surface est extraite de la grille de blocs (technique « surface nets »), avec des normales adoucies. Les galeries et cratères ont l'air creusés dans une vraie pâte.
- Un bloc **entamé** se creuse progressivement (6 paliers visibles). Il reste solide (on ne peut pas passer à travers) tant qu'il n'est pas vide.

### Apparence (matériau du gâteau)
Matériau physique (ombres portées, lumière du soleil, reflets) enrichi d'un shader procédural :
- **Dessus d'origine** : croûte dorée glacée et brillante, scarifiée en losanges, avec des zones plus caramélisées.
- **Couches** : pâte feuilletée en bas et en haut (fines strates ondulées), garniture au milieu, **bande de crème ou de confiture** ondulée au milieu de la hauteur, **morceaux** arrondis (couleur « chunk »).
- **Relief de miettes** : un relief procédural donne un grain poreux à toutes les surfaces creusées.
- **Occlusion ambiante** par sommet : les creux, recoins et tunnels sont assombris.
- **Sous terre** : le soleil est bloqué par les ombres portées, et la lumière ambiante est réduite sous le gâteau. Les galeries sont donc sombres.
- **Lampe frontale** : une lumière chaude suit la fourmi en vue fourmi et quand elle est sous terre.

### Stabilité et effondrements
Le gâteau tient debout… à condition de ne pas le saper. **Objectif** : pousser à manger par le dessus, tout en gardant la liberté de creuser des galeries.
- **Solidité d'un bloc** (de 0 à `SUPPORT` = 4) :
  - posé sur l'assiette → 4 ;
  - posé sur un bloc → il hérite de la solidité de ce bloc ;
  - en porte-à-faux (vide dessous) → solidité de son meilleur voisin − 1 ;
  - à **0, il tombe**.
- Conséquence : **une galerie tient jusqu'à 6 cases de large environ**, au-delà le plafond (et tout ce qu'il y a au-dessus) s'écroule. Saper le bord sur plus de 3 cases fait aussi tomber le flanc. (Tolérance relevée de 3 à 4 pour laisser plus de vide aux galeries.)
- **Éboulis** : un bloc qui tombe **perd la moitié de ses miettes** (`RUBBLE_KEEP`), chute avec la gravité et se pose sur ce qu'il y a dessous. Il forme un tas qu'on peut remanger. La croûte glacée reste sur le dessus de l'éboulis. La fève suit son bloc.
- **Écrasement** : un éboulis qui atterrit sur la fourmi joueuse la **sonne 1,6 s** (impossible de bouger ou de croquer) et lui fait **perdre la moitié de son sac**. Une ouvrière est sonnée 3 s et perd sa charge. Les machines sont hors du gâteau et ne risquent rien.
- **Avertissement** : un plafond au bord de la rupture (solidité 1, vide dessous) **laisse tomber de la poussière** et **craque** quand on passe dessous.
- **Retour** : grondement, secousse de caméra selon la distance, nuages de poussière, bannière « Ça s'effondre ! » la première fois.
- Le calcul est local (zone de 7 × 7 colonnes au-dessus du bloc vidé, avec réactions en chaîne) : environ 10 ms pour vider 441 blocs d'un coup.

### Thèmes (un par gâteau)
| N° | Nom | Croûte | Garniture | Accent | Particularité |
|---|---|---|---|---|---|
| 1 | Galette frangipane | dorée | crème d'amande | jaune | le classique |
| 2 | Forêt-noire | chocolat noir | chocolat | chantilly | morceaux de cerise |
| 3 | Fraisier | biscuit | crème rose pâle | fraise | morceaux de fraise |
| 4 | Matcha impérial | sablé | thé vert | crème | morceaux verts |
| 5 | Citron meringué | pâte sablée | citron | meringue blanche | glaçage crème |
| 6 | Myrtille cosmique | violet | myrtille | lavande | morceaux bleu nuit |

Les six gâteaux sont sur la couverture en même temps, chacun avec sa recette.

---

## 5. La fourmi du joueur

### Apparence
- Fourmi à carapace en relief (`src/render/bugs.ts`) : plaques d'abdomen qui se chevauchent, écaille du pétiole, épines du thorax, tête en cœur avec un sillon et des arcades au-dessus des yeux, mandibules dentées, antennes en perles, pattes à genouillères et piquants. Creux assombris et arêtes éclaircies. Elle est à **la couleur choisie** à l'accueil (10 couleurs) : abdomen, pétiole, thorax, tête, yeux, antennes coudées, mandibules, 6 pattes à deux segments.
- **Marche en trépied** (3 pattes au sol, 3 en l'air), calée sur la distance parcourue : pas de patinage. Le corps rebondit et roule légèrement, l'abdomen se balance.
- Les mandibules claquent et la tête plonge quand elle croque. Les antennes bougent en permanence, et la fourmi respire à l'arrêt. Elle se cabre en escaladant.
- Les **ouvrières** ont le même squelette animé, dessiné en instances (une soixantaine d'ouvrières pour environ 30 appels de dessin). Elles mâchonnent en grignotant et portent leur miette dans les mandibules.
- Une **charge de miettes** est visible devant la tête quand le sac n'est pas vide. Elle grossit avec le remplissage.
- Une ombre douce au sol, en plus des ombres portées.
- Une **couronne dorée** sur la tête si le joueur a déjà trouvé une fève.

### Déplacements et physique
- La fourmi est une boîte de collision de **0,56 × 0,55** (rayon 0,28). Elle passe dans un tunnel d'un seul bloc.
- **Gravité** de 22 unités/s², vitesse de chute plafonnée à 20.
- **Escalade** : quand on avance contre un mur, la fourmi l'escalade à 70 % de sa vitesse. **Dans une pente, c'est le chemin réellement parcouru qui est limité à sa vitesse** (avant, seule la distance à plat comptait : elle montait le bord du gâteau beaucoup trop vite). Le corps se cabre visuellement. Elle s'arrête si quelque chose bloque au-dessus (plafond d'une galerie).
- **Saut** (Espace) : impulsion de 6,5, seulement quand la fourmi est posée au sol.
- Déplacement case par case, axe par axe : on glisse le long des murs.
- Si un bloc apparaît dans la fourmi (cas rare), elle est remontée au-dessus.

- **Dans les galeries**, la fourmi **marche** : corps ramassé, elle longe les parois et franchit les bosses. Elle ne grimpe que si on pousse un quart de seconde contre un mur ET que cela mène à un rebord ou au ciel (`exit` dans `player.ts`). Jamais au plafond.

- **Collisions sur la surface lisse** : la fourmi entre en collision avec la surface affichée du gâteau (iso 0,5 du même champ de densité que le maillage, interpolé en trilinéaire), testée en 27 points autour de son corps. Elle ne traverse jamais les textures, et n'est plus arrêtée par des cubes invisibles dans les creux arrondis. Elle se pose exactement sur la surface (recherche par dichotomie).

### Caméras
| Mode | Fonctionnement |
|---|---|
| **3e personne** (par défaut) | Orbite autour de la fourmi, **à distance constante** : rien ne pousse la caméra. Ce qui cache la fourmi **se perce en rond** autour d'elle (`uCut` dans `gfx.ts`), et l'herbe se tasse. Le nid et les grottes des araignées restent pleins (`solidMat`) : la caméra bascule vers le haut, à la même distance, pour voir par-dessus. La souris vise à travers ce qui est percé. |
| **Dans les galeries** | Même distance : on voit la galerie **en coupe**, parois coupées à mi-hauteur, pâte tranchée autour, lampe chaude. |
| **Vue fourmi** (touche **V**) | 1re personne à hauteur de la tête (0,3, champ de vision 72°) avec un viseur au centre et une lampe frontale. La fourmi est cachée ; seules **deux mandibules symétriques** (`src/fpview.js`, accrochées à la caméra) entrent par les bords bas de l'écran et s'ouvrent à chaque coup de dent. Un clic capture la souris, puis la souris oriente le regard et le clic croque ce qui est visé. **Échap** libère la souris. |

---

## 6. Récolte à la main et trouvailles rares

### Croquer
- **Clic gauche maintenu** sur un bloc à portée. Les morsures s'enchaînent selon la cadence.
- **Portée** : 3,4 unités entre la fourmi (à 0,3 au-dessus de ses pieds) et le centre du bloc. Le serveur tolère 4,9.
- Un bloc visé est **surligné en blanc** s'il est à portée, en rouge s'il est trop loin. En vue fourmi, le viseur devient doré.
- Chaque morsure prend `min(morsure, place dans le sac, miettes du bloc)`.
- **Sac plein** : message « 🎒 Sac plein ! Va vendre à la fourmilière », un son, et la pastille du sac clignote en rouge.
- Retour visuel : particules de la couleur de la couche croquée, bruit de croc et mandibules qui claquent.

### Trouvailles rares (seulement en croquant à la main !)
Chaque miette croquée par une **fourmi joueuse** fait un tirage. Les ouvrières et les machines ne trouvent jamais rien : c'est la raison de continuer à croquer soi-même en fin de partie.

| Trouvaille | Probabilité par miette | Gain | Gain moyen par miette croquée |
|---|---|---|---|
| 🍫 Pépite de chocolat | 1 / 300 | 50 × multiplicateur | +0,167 |
| 🌰 Amande entière | 1 / 1 500 | 300 × multiplicateur | +0,200 |

- **Trophées** (remplacent les figurines, version Godot) : un trophée par gâteau, gagné quand le gâteau est mangé à **100 %**. Chaque trophée donne **+10 % sur tous les gains** (6 trophées : +60 %).
- Collection complète : **+60 % de revenus**, permanent pour toute l'équipe.
- Toutes les trouvailles affichent une explosion de particules et un texte flottant. Les amandes sont aussi annoncées à tous dans le fil d'actualité.
- **Bilan** : une miette croquée à la main rapporte en moyenne **environ 1,7×** sa valeur de base grâce aux trouvailles.

---

## 7. Économie et vente

### Le porte-monnaie commun
- **Un seul porte-monnaie pour toute la colonie.** Tout ce qui est gagné y va, tout achat en est retiré.
- Les améliorations sont **communes** : si quelqu'un achète « Sac à dos », toutes les fourmis joueuses ont un plus grand sac.

### Prix de vente
```
prix = valeur de base de l'objet × quantité × valeur des miettes × (1 + 0,25 × niveau de Pub) × (1 + 0,10 × trophées)
valeur des miettes = 2^(n° du gâteau d'où elles viennent − 1)
```
- **Chaque miette garde la valeur de son gâteau.** Débloquer un nouveau gâteau ne double que les miettes de ce nouveau gâteau : les anciens continuent de rapporter comme avant. Le sac de la fourmi, les charges des ouvrières, les objets des tapis et les fournées des usines retiennent cette valeur.
- **Dans les usines**, des miettes de gâteaux différents se mélangent : la fournée prend leur valeur moyenne (pondérée par les quantités).
- Les **trouvailles rares** et le **bonus de fève** utilisent la valeur du gâteau où on les trouve.

| Objet | Valeur de base | Miettes dedans | Valeur par miette |
|---|---|---|---|
| Miette | 1 | 1 | ×1 |
| Boulette de pâte | 40 | 25 | **×1,6** |
| Petit gâteau | 260 | 100 | **×2,6** |
| Gâteau royal | 1 500 | 300 | **×5** |

Le panneau **Prix (touche P, ou clic sur le porte-monnaie)** a un **sélecteur de gâteau** en haut : on choisit sur quelles miettes faire les calculs (les gâteaux verrouillés sont grisés). Il rappelle aussi le tableau des six gâteaux (miettes, valeur, fève trouvée ou non).

### Sources de revenus (encadré « 📈 Revenus »)
Moyenne glissante sur 10 secondes, par source :
- 🫵 **Toi** : tes ventes à la fourmilière et tes trouvailles ;
- 🐜 **Ouvrières** ;
- **Tapis → nid** : tout ce que les tapis livrent à la fourmilière ;

Le bonus de fève et les remboursements de démolition comptent dans le total mais dans aucune source.

---

## 8. Les améliorations (boutique)

Touche **B**. Le coût du niveau `n` (en partant de 0) est `base × croissance^n`.

### Tableau complet
| Amélioration | Effet | Base | Croissance | Max | Prérequis |
|---|---|---|---|---|---|
| Mandibules affûtées | miettes par morsure | 15 | ×1,75 | 40 | — |
| Sac à dos | capacité du sac | 10 | ×1,8 | 40 | — |
| Mâchoire nerveuse | morsures plus rapides | 25 | ×1,9 | 12 | — |
| Pattes de sprinteuse | vitesse de course | 30 | ×2,0 | 10 | — |
| Recruter une ouvrière | +1 ouvrière | 60 | ×1,3 | 60 | — |
| Entraîner les ouvrières | ouvrières plus fortes | 300 | ×2,15 | 20 | 1 ouvrière |
| Ingénierie fourmi | débloque tapis, grues, entrepôts et roues à fourmi | 400 | — | 1 | — |
| Grues turbo | +50 % de cadence des grues, +1 de portée | 2 500 | ×2,25 | 15 | Ingénierie |
| Tapis huilés | +30 % de vitesse des tapis | 3 000 | ×2,4 | 8 | Ingénierie |
| Plan : Compacteur | débloque le compacteur | 4 000 | — | 1 | Ingénierie |
| Plan : Four | débloque le four | 30 000 | — | 1 | Compacteur |
| Plan : Décorateur | débloque le décorateur | 250 000 | — | 1 | Four |
| Chefs pâtissiers | +40 % de vitesse des usines | 20 000 | ×2,5 | 10 | Compacteur |
| Pub à la télé fourmi | +5 % sur tous les prix | 2 500 | ×2,6 | 20 | — |
| Taxi bourdon | vole d'un gâteau à l'autre | 400 000 | — | 1 | Gâteau 2 |
| Recruter une guerrière | +1 guerrière (perdue si elle meurt) | 150 000 | ×1,9 | 20 | Gâteau 2 |
| Dressage de combat | guerrières et canons plus forts | 350 000 | ×2,4 | 12 | Gâteau 2 |
| Plan : Canon à chantilly | débloque le canon | 500 000 | — | 1 | Gâteau 2 |
| Infirmerie | +10 % de chances de survivre à un coup fatal | 3 M | ×2,5 | 6 | Gâteau 3 |
| Sirop de miel | coccinelles +15 %, frénésie +3 s | 6 M | ×2,6 | 8 | Gâteau 3 |
| Chantilly pimentée | canons : +15 % de cadence, +1,5 case | 40 M | ×2,4 | 6 | Gâteau 4 |
| Armure de sucre | +1 cœur | 30 M | ×4 | 3 | Gâteau 4 |
| Gelée de croissance | morsure et sac ×1,5 | 500 M | ×3,2 | 6 | Gâteau 5 |

### Coûts à quelques niveaux
| Amélioration | niv 0 | niv 1 | niv 2 | niv 5 | niv 10 | niv 20 | dernier niveau | Total pour tout acheter |
|---|---|---|---|---|---|---|---|---|
| Mandibules | 15 | 26 | 46 | 246 | 4,04k | 1,09M | 45,1Md (niv 39) | 105Md |
| Sac | 10 | 18 | 32 | 189 | 3,57k | 1,27M | 90,3Md (niv 39) | 203Md |
| Mâchoire | 25 | 48 | 90 | 619 | 15,3k | — | 29,1k (niv 11) | 61,5k |
| Pattes | 30 | 60 | 120 | 960 | — | — | 15,4k (niv 9) | 30,7k |
| Ouvrière | 60 | 78 | 101 | 223 | 827 | 11,4k | 316M (niv 59) | 1,37Md |
| Tapis huilés | 3k | 7,2k | 17,3k | 238k | — | — | 1,38M (niv 7) | 2,36M |
| Chefs pâtissiers | 20k | 50k | 125k | 1,95M | — | — | 76,3M (niv 9) | 127M |

*(k = mille, M = million, Md = milliard, T = billion)*

### Formules des effets
```
Morsure             = arrondi((1 + niv) × 1,2^niv)
Sac                 = arrondi((3 + 3 × niv) × 1,25^niv)
Délai entre morsures = 0,45 s × 0,9^niv
Vitesse             = 4,5 × 1,1^niv              (unités/s)   — au moins +10 % par niveau sur chaque amélioration

Nombre d'ouvrières  = niv de « Recruter »
Charge d'une ouvrière   = arrondi(4 × 1,6^niv)
Cadence d'une ouvrière  = 1,5 × 1,5^niv          (miettes/s)
Vitesse d'une ouvrière  = 3 + 0,3 × niv

Cadence d'une mandibule auto = 3 × 1,5^niv       (miettes/s)
Portée d'une mandibule auto  = 5 + niv           (cases, à l'horizontale)
Vitesse des tapis   = 2 × 1,3^niv                (cases/s)
Vitesse des usines  = 1,4^niv
```

### Valeurs des effets
| Niveau | Morsure | Sac | Délai | Vitesse | Charge ouv. | Cadence ouv. | Vitesse ouv. | Cadence mand. | Portée mand. | Tapis | Usines |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 0 | 1 | 3 | 0,45 s | 4,5 | 4 | 1,5/s | 3,0 | 3/s | 5 | 2,0 | ×1 |
| 1 | 2 | 7 | 0,42 s | 5 | 6 | 2,3/s | 3,3 | 4,5/s | 6 | 2,6 | ×1,4 |
| 2 | 4 | 11 | 0,39 s | 5,5 | 10 | 3,4/s | 3,6 | 6,8/s | 7 | 3,4 | ×1,96 |
| 3 | 6 | 17 | 0,36 s | 6 | 16 | 5,1/s | 3,9 | 10/s | 8 | 4,4 | ×2,7 |
| 5 | 11 | 33 | 0,31 s | 7 | 42 | 11/s | 4,5 | 23/s | 10 | 7,4 | ×5,4 |
| 8 | 22 | 72 | 0,25 s | 8,5 | 172 | 38/s | 5,4 | 77/s | 13 | 16,3 (max) | ×14,8 |
| 10 | 34 | 112 | 0,22 s | 9,5 (max) | 440 | 87/s | 6,0 | 173/s | 15 | — | ×28,9 (max) |
| 12 | 51 | 169 | 0,19 s (max) | — | 1 126 | 195/s | 6,6 | 389/s | 17 | — | — |
| 15 | 88 | 300 | — | — | 4 612 | 657/s | 7,5 | 1 314/s (max) | 20 (max) | — | — |
| 20 | 203 | 726 | — | — | 48 357 (max) | 4 988/s (max) | 9,0 (max) | — | — | — | — |
| 30 | 929 | 3 638 | — | — | — | — | — | — | — | — | — |
| 40 | 3 815 | 16 332 | — | — | — | — | — | — | — | — | — |

**Principe d'équilibrage** : la fourmi du joueur progresse **doucement**, pour que l'automatisation reste le vrai moteur. Les ouvrières et les machines progressent **exponentiellement**. Voir [§20](#20-historique-des-décisions).

---

## 9. Les ouvrières

- Ce sont de petites fourmis brunes (taille ×0,75) qui sortent de la fourmilière. Il y en a autant que le niveau de « Recruter une ouvrière », jusqu'à 60.
- **Répartition entre les gâteaux** (fenêtre de la gestionnaire, touche **E** près d'elle) :
  - par défaut, toutes sont sur le gâteau 1 ;
  - une ligne par gâteau débloqué : **−** / **+** (Maj + clic : par 5), **Toutes** (tout envoyer ici), et le bouton **recrues** qui choisit où arrivent les nouvelles recrues (gâteau 1 au départ) ; les gâteaux verrouillés sont grisés ;
  - une ligne **Au repos, au nid** : elles flânent autour de la fourmilière et ne rapportent rien ;
  - **+** prend d'abord celles au repos, sinon celles du gâteau le plus peuplé ; **Répartir équitablement** partage entre tous les gâteaux débloqués qui ont encore des miettes ;
  - chaque ligne indique la valeur des miettes, ce qui reste du gâteau, la fève et le nombre d'ouvrières **en route**.
- **Changer de gâteau** : une ouvrière en plein travail finit son voyage (elle dépose sa charge), puis part par l'**autoroute** du chemin de fourmis (×4) jusqu'à son nouveau gâteau.
- **Où déposer** : sac plein, une ouvrière ressort des galeries puis va au **point de dépôt le plus rapide à atteindre** : le nid (en longeant le gâteau jusqu'à sa porte, puis par l'autoroute), ou un **entrepôt** qui a encore de la place (en longeant le gâteau jusqu'en face de lui, puis tout droit, si aucun gâteau, cloche ou objet ne barre la route). Revenue à vide, elle repart directement de là où elle est.
- **Effet mesuré** (20 ouvrières sur le gâteau 4, 5 min) : 12 500 pièces en rapportant au nid, **90 000** avec un entrepôt au bord du gâteau relié au nid par des tapis.
- **Gâteau entièrement mangé** : ses ouvrières partent d'elles-mêmes sur le dernier gâteau débloqué qui a encore des miettes (message dans le fil).
- **Elles creusent des galeries au ras de l'assiette.**
  - **Elles creusent un vrai réseau de galeries en 3D**, qui monte et descend dans le gâteau :
  - **Galeries de 2 cases de large et 2 de haut** (sections de 2 × 2 colonnes, organisées en grille) : on y circule facilement avec sa fourmi. Chaque avancée vide une section de 8 blocs. Les ouvrières marchent au centre, sur un sol plat.
  - **Sol plat** : sous un plafond, le maillage lisse pose le sol à sa vraie hauteur (sinon un couloir d'une case aurait un sol arrondi un quart de bloc trop haut, et les fourmis paraîtraient enfoncées).
  - **Rampes lisses** : dans les galeries, le bas et le haut de chaque marche sont rapprochés d'un demi-bloc, si bien que les rampes sont rendues comme des pentes continues et non comme des escaliers. Les ouvrières suivent la pente (légère surélévation au centre des cases de rampe).
  - **Pentes** : tout droit, en montée ou en descente, d'une couche par section (2 cases). Elles montent volontiers tant qu'elles sont dans les 4 couches du bas et redescendent près de la croûte : les galeries s'étagent de la couche 0 à la couche 6. Au pied d'une rampe, le couloir d'où l'on part n'est pas compté comme une salle.
  - **Règles** :
    - **pas de salle** : une nouvelle section touche au plus UNE autre galerie sur ses côtés (une jonction entre deux couloirs), cette galerie ne doit pas être collée au couloir d'où l'on vient (pas de bloc 2 × 2), et pas d'empilement juste au-dessus ou en dessous d'une autre galerie ; les diagonales sont permises ;
    - toujours 2 blocs pleins au-dessus (la croûte n'est jamais percée) ;
    - à partir de la couche 2, pas d'ouverture sur les flancs ni sur une cuvette (au ras de l'assiette, ce sont des entrées) ;
    - prudence de stabilité, évaluée sur la section entière.
  - **Itinéraires** : carte des chemins sur les macro-cases (rampes comprises), partagée et recalculée au plus une fois par seconde.
  - **Ordre de recherche d'un chantier** :
    1. prolonger sa propre galerie ;
    2. un chantier dans les galeries larges accessibles **sans faire le tour du gâteau** ;
    3. passer par les **galeries étroites** (vieux tunnels, tunnels de la joueuse : une fourmi y passe) et **élargir** une section là où le gâteau est solide, en commençant par le fond ;
    4. seulement en dernier recours, une entrée de l'autre côté du gâteau, en le contournant par l'assiette.
  - **Entrées tout autour du gâteau** (dernier recours) : une entrée invisible depuis la fourmilière se rejoint en contournant le gâteau par l'assiette (le détour compte dans le coût). Ouvrir une nouvelle entrée coûte plus cher que prolonger une galerie, pour que les couloirs s'enfoncent. Près du bord, on s'enfonce d'abord vers le centre avant de monter.
  - **Règle de forme** : seules les vraies galeries praticables et les chantiers en cours des autres ouvrières comptent. Les simples trous (vieux tunnels étroits d'une ancienne partie, chantiers abandonnés, morsures de la joueuse) peuvent être traversés ou élargis.
  - **Marge de stabilité** : rien ne doit tomber, et le plafond de la nouvelle section doit rester solide (≥ 2).
  - **Diversité** : chaque ouvrière a une **direction de prédilection** autour du gâteau, et une sur quatre est **exploratrice** (elle préfère les fronts lointains). Le choix d'un chantier combine la distance, l'écart avec sa direction, une **pénalité de foule** (les chantiers déjà occupés attirent moins) et un peu de hasard. Résultat : une douzaine de chantiers actifs en même temps pour 30 ouvrières, contre 2 à 3 sans ces règles.
  - **Mémoire** : chaque ouvrière retient **sa** galerie. Après chaque vente, elle y retourne pour la prolonger (environ 95 % des départs) ; elle n'en cherche une autre que si la sienne est bouchée.
  - **Au contact** : avant chaque morsure, elle va se placer juste devant le bloc, dans l'axe de sa colonne, la tête contre la paroi. Elle monte sur la marche quand le bloc est en hauteur et que le dessous est dégagé. Dans une descente, elle commence par le bloc du haut.
  - **Organisation** : une ouvrière prolonge sa galerie tant qu'elle peut. Sinon, elle cherche le chantier le plus proche sans ressortir, ou elle aide une collègue. Sac plein, elle ressort par le plus court chemin. Dernier recours : le dessus du gâteau, par escalade.
- **Ne jamais ralentir** (décembre 2026). Avant, il fallait attendre que TOUTES les ouvrières soient bloquées pour que la suite se déclenche, et le rendement s'effondrait bien avant. Maintenant :
  - **Trois paliers par ouvrière** : une galerie dans les règles, puis des règles de forme assouplies, puis encore plus. Un palier épuisé est oublié 15 s. À aucun palier une section ne fait tomber quoi que ce soit.
  - **Par le dessus** : sans galerie possible, elle grimpe la paroi extérieure et grignote le gâteau de haut en bas, deux couches à la fois, toujours sans éboulement. Il reste donc toujours du travail.
  - **Pas de voyage inutile** : si la galerie suivante est très loin (plus de 95 cases aller-retour) et qu'un flanc est presque deux fois plus près, elle prend le flanc. Sac déjà bien rempli, elle va vendre avant de changer de chantier.
  - **Mesuré** (60 ouvrières niveau 12, trois parties) : la moitié du gâteau est mangée en 14 à 15 min au lieu de 18 à 20, et le pire passage reste au-dessus de 50 000 miettes/min (24 000 à 29 000 sans la règle des voyages). Moins de 3 % du temps à attendre. Vérifié par `npm test flow`.
- **La fève est protégée** : une ouvrière qui tombe dessus ne la mange pas, elle la **signale** (voir §13).
- Écrasée par un éboulis, une ouvrière est sonnée puis ressort par son chemin.
- Elles vendent automatiquement en touchant la fourmilière.
- Elles peuvent trouver la fève (« Une ouvrière a trouvé la fève ! »), mais **jamais de trouvailles rares**.
- **Revenu d'une ouvrière débutante** : environ 18 unités aller-retour à 3 unités/s, soit 6 s de marche, plus 2,7 s pour croquer 4 miettes. Ça fait environ **0,45 🪙/s** par ouvrière. L'entraînement multiplie surtout la charge et la cadence.

---

## 10. Les bâtiments

On les débloque avec Ingénierie et les plans. Les touches 2 à 8 choisissent un bâtiment (tapis, grue, entrepôt, roue, compacteur, four, décorateur), clic pour poser, **R** pour tourner (avant ou après la pose), **9** pour démolir.

**Il n'y a plus de comptoir** : tout se ramène au nid (un tapis qui entre dans la fourmilière y vend ce qu'il porte). Les comptoirs d'une ancienne sauvegarde sont remboursés au chargement.

**Tapis à formes adaptatives** : un tapis alimenté par un seul côté (rien derrière) devient un **virage arrondi** (quart de cercle, la bande et son motif suivent la courbe) ; un tapis rejoint par le côté ouvre son rail (**jonction en T**, poteaux d'angle) ; un **embout** ferme le début et la fin d'une ligne. Les objets suivent une courbe de Bézier entre leur bord d'entrée et leur bord de sortie, donc ils tournent avec le tapis. Une variante = un lot d'instances (`beltShape` dans `world.js`).

**Style des machines** : socles de pierre chanfreinés avec liseré rayé et boulons, tôles peintes rivetées (texture + relief), bois veiné, chromes et laitons, briques en relief. Compacteur à quatre colonnes chromées, vérin, trémie et groupe hydraulique ; four cerclé de fer avec porte en fonte, cheminée à chapeau et thermomètre ; décorateur sur piédestal de marbre avec portique, chariot et réservoir de crème ; roue à fourmi à double cerclage, marches en bois et dynamo à ailettes ; tapis montés sur pieds avec flancs rivetés, rails jaunes et rouleaux. Les pièces fixes de chaque bâtiment sont fusionnées par matériau (`mergeStatic`) pour limiter les appels de dessin.

| Bâtiment | Rôle | Coût de base | Hausse par exemplaire | Prérequis |
|---|---|---|---|---|
| ➡️ Tapis roulant | transporte 1 objet par case | 5 | aucune (toujours 5) | Ingénierie |
| 🦾 Grue | grignote le dessus du gâteau, la partie la plus proche d'abord | 250 | ×1,24 | Ingénierie |
| ⚡ Roue à fourmi | électricité pour tapis et usines à moins de 8 cases | 300 | ×1,3 | Ingénierie |
| 📦 Entrepôt | point de dépôt des ouvrières, renvoie les miettes par sa sortie | 400 | ×1,35 | Ingénierie |
| 🗜️ Compacteur | 25 miettes → 1 boulette (1 s) | 2 000 | ×1,3 | Plan Compacteur |
| 🔥 Four | 4 boulettes → 1 petit gâteau (2 s) | 15 000 | ×1,3 | Plan Four |
| 🍒 Décorateur | 3 petits gâteaux → 1 gâteau royal (3 s) | 120 000 | ×1,3 | Plan Décorateur |

Le coût du n-ième exemplaire est `coût de base × hausse^(nombre déjà posé)` :

| Bâtiment | 1er | 2e | 6e | 11e | 21e |
|---|---|---|---|---|---|
| Mandibule auto | 250 | 293 | 548 | 1,2k | 5,78k |
| Compacteur | 2k | 2,6k | 7,43k | 27,6k | 380k |
| Four | 15k | 19,5k | 55,7k | 206k | 2,85M |
| Décorateur | 120k | 156k | 445k | 1,65M | 22,8M |

### Règles de construction
- Uniquement **sur l'assiette**, **hors du gâteau** et **hors de la fourmilière**, sur une case libre.
- Un aperçu « fantôme » vert s'affiche si c'est possible, rouge sinon.
- **Démolir** (touche 9) rembourse **50 %** du prix actuel.
- **Machines sur le gâteau** (vieille sauvegarde) : retirées et remboursées à 100 %.

### Grue-mandibule, en détail
- **Modèle** : grue à tour jaune sur socle de béton rayé, mât en treillis de 13,6 de haut (au-dessus du gâteau), cabine vitrée avec une **fourmi pilote casquée**, contre-flèche et contrepoids, haubans, flèche en treillis dont la longueur suit la portée, chariot, câble au bout duquel pend une **fourmi casquée, harnachée par les pattes arrière, la tête en bas** : elle descend sur le gâteau, ramasse les miettes avec ses pattes avant et ses mandibules, puis remonte.
- On la pose **près du gâteau**, à **au moins 10 cases d'une autre grue** (`CRANE_MIN_GAP`) : un cercle rouge montre la zone interdite quand on en pose une. Un cercle jaune montre sa **portée horizontale** (5 cases, +1 par turbo).
- **Cible** : le dessus du gâteau, **la partie la plus proche d'abord**. Elle choisit le sommet de colonne qui minimise distance horizontale + 1,3 × profondeur sous le haut. Elle creuse une cuvette depuis son pied, par le dessus, sans jamais passer à travers le gâteau (le câble descend verticalement).
- **Animation** : la flèche pivote, le chariot avance, le câble descend, la fourmi suspendue croque et remonte entre deux bouchées, les miettes volent.
- **Sortie** : devant elle (flèche jaune), sinon sur un tapis collé.
- **Électricité** : elle doit être dans la zone d'une roue à fourmi. Sans courant, elle s'arrête et affiche un éclair barré.
- Icônes : **💤** plus rien à portée, **⚠️** sortie bloquée.
- Elle peut trouver la fève.

### Entrepôt
- **Modèle** : grande caisse de bois ouverte (planches, montants, renfort en diagonale), pancarte « STOCK », un **tas de miettes** dont la hauteur suit le remplissage, une jauge sur le côté (verte → rouge), une **magasinière** à casquette et la flèche jaune de sortie.
- **Rôle** : les ouvrières y déposent leurs miettes quand il est plus rapide à atteindre que le nid (voir §9). La fourmi joueuse peut aussi y vider son sac en le touchant. Il accepte aussi les **miettes** qui arrivent par tapis.
- **Sortie** : la magasinière renvoie le stock par la flèche jaune, **3 paquets par seconde** (8 % du stock par paquet, 10 miettes au minimum), vers un tapis, une usine, le nid ou un autre entrepôt. Chaque miette garde la valeur de son gâteau (moyenne pondérée dans le stock).
- **Capacité** : 20 000 miettes (`STORE` dans `config.js`). Plein (ou mal relié, donc vite plein), il n'est plus choisi : les ouvrières rapportent au nid.
- Pas besoin d'électricité (mais les tapis qui partent de sa sortie, oui).

### Roue à fourmi (électricité)
- **Modèle** : socle et chevalets en bois, grande roue rouge à barreaux dans laquelle **une fourmi court** sans s'arrêter, dynamo à bobine de cuivre, éclair, ampoule qui clignote au rythme de la course.
- **Coût** : 300 (×1,3 par roue), débloquée par Ingénierie, touche **5**.
- **Effet** : alimente les **grues-mandibules, tapis et usines** (compacteur, four, décorateur) à moins de **8 cases** (`POWER_R`). Sans courant, un tapis est à l'arrêt (bande grisée), une usine affiche un **éclair barré** et ne produit rien. Une grue sans courant s'arrête aussi (éclair barré). Seuls les entrepôts n'en ont pas besoin.
- **Lisibilité** : un disque bleu montre la zone en posant une roue (ou un bâtiment électrique, pour la roue la plus proche), ou en survolant. Des **câbles** en chaînette relient chaque roue aux grues et usines qu'elle alimente.

### Le personnel
Chaque bâtiment a ses fourmis (dessinées en instances, avec leur couvre-chef) :
- **pilote** casquée de jaune dans la cabine de chaque grue (s'agite quand la grue travaille) ;
- **cuisinière à toque** au pupitre du compacteur, à la pelle devant le four, à côté du décorateur (mâchonne quand ça produit) ;
- **magasinière à casquette** dans l'entrepôt ;
- **coureuse à bandeau** dans la roue.

## 11. Tapis roulants et logistique

- **1 objet par case de tapis.** Un objet est une **pile** : il a un type et une quantité `q`. Par exemple, un paquet de 15 miettes est 1 seul objet, et il est visuellement plus gros quand la quantité est grande.
- Vitesse : **2 cases/s** au départ, ×1,3 par niveau de « Tapis huilés », jusqu'à 16,3 cases/s.
- **Glisser** en posant des tapis les oriente automatiquement dans le sens du geste.
- Un objet au bout d'un tapis entre dans la case **devant** :
  - un autre tapis s'il est libre ;
  - la fourmilière, qui le **vend** ;
  - une usine, si c'est le bon ingrédient et qu'elle a de la place.
  - Sinon, l'objet attend et le tapis se bloque.
- Les usines sortent leur production **devant elles**, dans le sens de la flèche.
- Les objets sont dessinés sur les tapis et glissent de façon fluide : miettes en éclats dorés, boulettes en boules crème, petits gâteaux roses, gâteaux royaux dorés et brillants.

---

## 12. La chaîne d'usines

```
 Mandibules ─► 🟫 miettes ─► 🗜️ Compacteur ─► 🟡 boulettes ─► 🔥 Four ─► 🧁 petits gâteaux ─► 🍒 Décorateur ─► 👑 gâteaux royaux ─► 💰
               ×1/miette        25 → 1            ×1,6/miette       4 → 1          ×2,6/miette           3 → 1             ×5/miette
```

| Usine | Entrée | Sortie | Temps de base | Stock max d'entrée | Débit max (sans Chefs pâtissiers) |
|---|---|---|---|---|---|
| Compacteur | 25 miettes | 1 boulette | 1 s | 1 250 miettes | 50 boulettes/s (1 250 miettes/s) |
| Four | 4 boulettes | 1 petit gâteau | 2 s | 200 boulettes | 25 petits gâteaux/s |
| Décorateur | 3 petits gâteaux | 1 gâteau royal | 3 s | 150 petits gâteaux | 16,7 gâteaux royaux/s |

- **Production par lots** : une usine traite jusqu'à **50 recettes d'un coup** par cycle. Une seule usine peut donc suivre un énorme flux, et on n'est pas obligé d'en aligner des dizaines.
- La sortie d'un lot est **un seul objet empilé** (par exemple « 50 boulettes »).
- « Chefs pâtissiers » accélère les cycles, jusqu'à ×28,9.
- Au survol : le stock (par exemple 18 / 25), la production en cours en %, ou ⚠️ si la sortie est bloquée.
- Animations : la presse du compacteur descend, la fenêtre du four rougeoie, la cerise du décorateur sautille.

### Pourquoi c'est rentable
Avec la même quantité de miettes croquées, la vente en gâteaux royaux rapporte **5 fois plus**. Le décorateur coûte 250k (plan) + 120k (bâtiment). Pour l'amortir, il faut transformer environ 92k miettes, ce qui va vite avec quelques mandibules turbo.

---

## 13. La fève

- **Une fève par gâteau**, à trouver dans l'ordre : on cherche toujours celle du premier gâteau débloqué dont la fève n'a pas encore été rapportée. Le **collier de six fèves** sous le HUD montre l'avancée (dorée = trouvée, blanche qui pulse = à chercher, cadenas = gâteau sous cloche).
- **Cachée dans un bloc** tiré au hasard à la création du gâteau, **à n'importe quelle hauteur** (couches 1 à avant-dernière : jamais dans la couche du sol, jamais dans le dessus), jusqu'à 3 cases du bord.
- **Un vrai objet du jeu** :
  1. **Déterrer** : quand son bloc est vidé (par la fourmi joueuse ou une grue), la fève **apparaît** : petite fève de porcelaine peinte avec sa couronne, qui tourne et brille. Elle **tombe** s'il n'y a rien dessous et remonte si un éboulis la recouvre. Bannière « Tu as déterré la fève ! » (ou « Une grue… »).
  2. **Ramasser** : touche **E** (ou clic dessus) à moins de 2,2 unités. La fourmi la **porte sur son dos**.
  3. **Rapporter** : en arrivant à la **fourmilière** avec la fève, elle est « trouvée » : couronne, bonus, célébration, et **le gâteau suivant se débloque** (la cloche s'envole et le chemin de fourmis se trace jusqu'à lui).
- **Aura** : dès qu'une ouvrière l'a signalée (ou qu'elle est déterrée et posée), une **aura dorée douce et permanente** marque la fève, visible à travers tout le gâteau.
- **Guidage** : un pilier de lumière dorée et un repère visible à travers le gâteau marquent la fève posée. L'**indicateur** à l'écran donne la distance, affiche « E ramasser » quand on est assez près, puis pointe vers le nid (« Au nid : 12 m ») quand on la porte.
- **Les ouvrières ne la mangent jamais.** Si l'une d'elles tombe dessus en creusant, elle la **signale** (bannière, halo doré dans le gâteau, mêmes repères). Il faut alors la déterrer : le clic sur son halo la cible directement, même à travers un bloc, et elle se dégage en environ 6 bouchées (même sac plein).
- **Récompense** : **+1 couronne 👑** (et une couronne sur la tête de la fourmi) et un **bonus** = `max(1 000, 30 % des miettes restantes de ce gâteau) × valeur de ses miettes × (Pub, trophées)` au moment de la livraison.
- **Les six fèves** : bannière de victoire (« Les six fèves sont à toi ! »). On peut continuer à jouer.
- La fève est sauvegardée (posée ou portée).

## 14. Progression des gâteaux

Les six gâteaux sont là dès le début. Rapporter la fève du gâteau n débloque le gâteau n + 1, qui :
- a sa propre **recette** (thème de couleurs) ;
- a **2× plus de miettes par bloc** que le précédent, avec la même taille à l'écran ;
- a des **miettes qui valent 2× plus**.

**Les gâteaux déjà débloqués restent en place et gardent leur valeur** : on continue à les faire manger (ouvrières, grues, usines) pendant qu'on attaque le nouveau. La gestionnaire sert à arbitrer : le nouveau gâteau rapporte plus par miette, mais il est plus loin et sa fève reste à trouver.

| Gâteau | Miettes par bloc | Total de miettes | Valeur d'une miette | Valeur brute totale |
|---|---|---|---|---|
| 1 | 60 | 3,12M | 1 | 3,12M |
| 2 | 120 | 6,25M | 2 | 12,5M |
| 3 | 240 | 12,5M | 4 | 50M |
| 4 | 480 | 25M | 8 | 200M |
| 5 | 960 | 50M | 16 | 800M |
| 6 | 1 920 | 100M | 32 | 3,2Md |

*(La valeur brute ne compte ni Pub, ni trophées, ni usines.)*

---

## 15. Mode de jeu : web, seul ou à plusieurs (CrazyGames)

- Le jeu tourne **entièrement dans le navigateur** : pas de serveur à nous. On y joue seul, ou jusqu'à 4 dans la même colonie (voir la section 22).
- **Le porte-monnaie et les améliorations** restent « de la colonie » : ouvrières, machines et joueuse partagent tout.
- **Panneau « Colonie »** : nom, miettes croquées, ouvrières, bâtiments, trophées, temps de jeu.
- **Fil d'actualité** : achats, trouvailles rares, fève, nouveau gâteau.
- Le nom et la couleur sont mémorisés dans le navigateur.
- **Persistance** : sauvegarde automatique toutes les **30 s**, quand l'onglet est masqué et à la fermeture. Elle passe par le module « data » du SDK CrazyGames s'il est disponible, sinon par `localStorage`. Format v3 : les six gâteaux sont compressés par plages (valeur, longueur), environ 120 Ko. Une sauvegarde de l'ancien format (un seul gâteau) est reprise : argent, améliorations, bâtiments et figurines sont conservés, et les fèves déjà trouvées débloquent autant de gâteaux.
  - Pour repartir de zéro : Aide (H) → « Recommencer de zéro ».
- **SDK CrazyGames** : voir la [section 23](#23-version-23--crazygames-et-interface). Si le SDK est absent, tout fonctionne quand même, sans publicité.

---

## 16. Interface (HUD)

Principe : **rien n'apparaît avant d'être utile**. Une nouvelle partie n'affiche que la bourse, le sac, le gâteau, l'objectif et le menu ; les autres boutons arrivent un par un, avec leur nom.

| Élément | Position | Contenu |
|---|---|---|
| Bourse | haut gauche | argent et revenu par seconde ; les pièces d'une vente y sautent. Un clic ouvre la colonie. |
| Sac | haut gauche | `charge / capacité`, rouge quand il est plein |
| Bonus en cours | sous la bourse | frénésie ×3 et goûter ×2, avec leur temps restant |
| Objectif | haut gauche | l'étape en cours et sa récompense ; le bouton à utiliser est montré par une flèche |
| Gâteau | haut centre | part du gâteau à ses couleurs, collier de fèves, part mangée. **L'humeur du pique-nique est une petite icône dans le collier**, son effet s'affiche au survol. Un clic ouvre les gâteaux. |
| État du combat | sous le gâteau | Arachna, araignées en vue et guerrières restantes, cœurs |
| Boutons | droite | boutique (pastille : achats possibles), objectifs, gâteaux, gelée royale, radiographie, coop, menu |
| Guide des premiers pas | bas centre | quatre images : marcher, croquer, vendre, acheter |
| Fil d'actualité | bas gauche | 7 derniers messages qui s'effacent tout seuls |
| Barre d'outils | bas centre | dès l'Ingénierie : les bâtiments débloqués, plus le prochain à débloquer |
| Info-bulles | à côté de la souris | détails d'un bâtiment, aperçu de construction |
| Viseur | centre | en vue fourmi seulement. Doré si le bloc est à portée. |
| Bannières | centre | bienvenue, fève, nouveau gâteau, trophée, enragement |
| Textes flottants | sur la scène | +🪙 de vente, trouvailles |
| Radiographie | bouton œil (G) — 3 modes en boucle : **galeries** · **fourmis** · **les deux** · coupé | toutes les cavités creusées dans le volume d'origine du gâteau, visibles à travers les murs, colorées selon la hauteur (bleu en bas → orange en haut) ; les cuvettes à ciel ouvert sont plus sombres ; les ouvrières aussi sont visibles à travers le gâteau |
| Panneaux | centre | Boutique (B), Objectifs (O), Gâteaux (T, ou E près de la gestionnaire), Gelée royale (J), Colonie et prix (P), Aide (H) |

### Sons (générés en direct, sans fichier audio)
Sons et musique sont synthétisés au chargement (`src/core/synth.worker.ts`) : aucun fichier à télécharger. La musique (`src/core/music.ts`) est composée au fil de la partie : un morceau différent à chaque fois, avec de vraies pauses, et une ambiance par situation (prairie, galeries, raid, Arachna, fin). Les sons de l'usine et des araignées viennent de leur place dans le décor. La touche **M** coupe le son. Pas de bruit de vent : il prenait toute la place.

---

## 17. Commandes

| Touche | Action |
|---|---|
| ZQSD / WASD / ↑↓ | avancer, reculer, aller à gauche ou à droite (on escalade en poussant contre un mur) |
| ← → | tourner la caméra |
| Espace | sauter |
| Clic gauche maintenu | croquer, construire (glisser pour poser des tapis), démolir |
| Clic droit + glisser | orienter la caméra |
| **V** | vue fourmi (1re personne) ou retour à la 3e personne |
| **E** | ramasser la fève · parler à la gestionnaire ou à un bourdon (juste à côté) · arracher une toile |
| 1 | mode Récolter |
| 2 à 9 | Tapis, Grue-mandibule, Entrepôt, Roue à fourmi, Compacteur, Four, Décorateur, Canon à chantilly |
| 0 | Démolir |
| G | radiographie : galeries → fourmis en rouge → les deux → coupé |
| R | tourner le bâtiment (survolé ou à poser) |
| B / P / H | Boutique, Colonie et prix, Aide |
| T | Gâteaux : répartir les ouvrières |
| O / J / C | Objectifs, Gelée royale, Jouer à plusieurs |
| M | couper ou remettre le son |
| Échap | annuler le mode, fermer les panneaux, libérer la souris |

### Téléphone et tablette (`src/ui/touch.ts`)
Détecté tout seul (écran tactile sans souris). Aucune règle ne change.
- **Pouce gauche** : manche flottant, il apparaît là où le pouce se pose. **Pouce droit** : glisser pour regarder, pincer pour s'éloigner. La caméra se replace doucement derrière la fourmi quand on marche.
- **Boutons à droite** : Croquer (gros, on le garde enfoncé, il **vise tout seul** le bloc le plus proche), Sauter, Vue, Construire. Un bouton vert apparaît seulement quand il y a quelque chose à faire (fève, gestionnaire, toile).
- **Construire** : on touche une case pour y placer le fantôme, puis Tourner, Poser ou Annuler. Les tapis se tracent d'un glissé.
- Boutons d'au moins 44 px, marges des écrans à encoche, vibrations (réglables), mode gaucher, portrait et paysage. Qualité et résolution réduites d'office.

---

## 18. Analyse d'équilibrage

### Parties jouées par le robot (`npm run balance`, décembre 2026)
Quatre parties simulées, de « débutante » à « habile ». Le robot n'explore pas et n'utilise pas les bonus : une vraie joueuse peut s'écarter de ces temps.

| Étape | Temps de jeu |
|---|---|
| Première rôdeuse | 2 à 5 min |
| Fève 1 | 14 à 22 min |
| Fève 2 | 38 à 53 min |
| Fève 3 | 62 à 79 min |
| Fève 5 | 75 à 123 min |
| Fève 6 | environ 2 h 20 (une seule partie menée jusque-là) |
| Arachna | 151 s, deux étoiles |

Guerrières mortes : presque aucune jusqu'à la fève 3, puis 30 à 45 vers 2 h de jeu.

### Le tout début (0 amélioration)
- Une morsure toutes les 0,45 s, 1 miette par morsure, sac de 3. On remplit le sac en environ 1,4 s.
- L'aller-retour gâteau ↔ fourmilière fait environ 2 × 9 unités à 4,5 unités/s, soit environ 4 s.
- **Revenu : environ 0,55 🪙/s** (un peu plus avec les trouvailles). C'est volontairement **dur**, comme dans Moon Sweepers.
- Les premiers achats (15, 10, 26, 18…) s'enchaînent en moins d'une minute : on ressent tout de suite le progrès.

### Les premières minutes
| Objectif | Prix | Remarque |
|---|---|---|
| Mandibules 1-2, Sac 1-2 | 15 – 46 | x2 à x4 sur la morsure, le sac passe de 3 à 11 |
| 1re ouvrière | 60 | environ 0,45 🪙/s de revenu passif |
| 5 ouvrières | environ 425 au total | environ 2,3 🪙/s |
| Ingénierie | 400 | débloque les mandibules auto |
| 1re mandibule auto + tapis jusqu'au nid | 250 + 5 par case | **3 🪙/s** : amortie en environ 2 min 15 |

### Le milieu de partie
- **Mandibules auto** : chacune rapporte 3 🪙/s au départ. Le turbo multiplie par 1,5 par niveau (×11 au niveau 6, pour environ 235k cumulés). Leur prix monte doucement (×1,24, moins vite que les roues ×1,3), donc **en poser beaucoup** autour du gâteau est la stratégie principale.
- **Pub** : +5 % pour 2 500, puis ×2,6 par niveau. C'est un petit plus régulier : ×1,7 vers la fin d'un pique-nique (×4,6 quand elle valait +20 %).
- **Usines** :
  - le compacteur (plan 4k + 2k) multiplie la valeur par 1,6 ;
  - le four (plan 30k + 15k) par 2,6 ;
  - le décorateur (plan 250k + 120k) par 5.
- Il faut un débit suffisant de miettes pour que ce soit rentable, donc plusieurs mandibules turbo regroupées vers une même ligne.

### La fin d'un gâteau
- Le 1er gâteau contient 3,13M miettes. Avec environ 20 mandibules à 23/s (turbo 5), on mange environ 460 miettes/s : il faut environ **1 h 50** pour tout manger, si la fève ne tombe pas avant. En pratique, la fève tombe en moyenne à mi-chemin.
- Chercher la fève **activement** (creuser des galeries vers le centre à plusieurs) raccourcit énormément la partie et rapporte un plus gros bonus (30 % du reste).

### Les gâteaux suivants
- Chaque gâteau rapporte ×4 (2× plus de miettes, 2× plus chères) et demande ×2 de travail. Les anciens gâteaux continuent de rapporter : on n'a pas intérêt à tout déplacer d'un coup.
- Les gâteaux sont de plus en plus loin du nid (jusqu'à ~630 unités de chemin pour le 6e) : l'**autoroute** aide, mais le vrai levier est l'**entrepôt** relié au nid par des tapis ou à une chaîne d'usines au bord de chaque gâteau. La fourmi joueuse court ×1,8 sur le chemin.
- Les améliorations de la fourmi joueuse plafonnent vite en utilité. Au gâteau 5, un bloc contient 960 miettes, et il faut environ 9 morsures au niveau 20 de mandibules pour le vider. La récolte manuelle sert surtout pour **les trouvailles rares** et **l'exploration vers la fève**.
- Simulation (60 ouvrières entraînées niveau 6, réparties sur les 6 gâteaux, 20 min) : environ 4,7M pièces, aucune ouvrière bloquée.

### Les leviers d'équilibrage principaux (`src/config.js`)
| Si… | Toucher à… |
|---|---|
| Le début est trop lent | `CPV` (miettes par bloc), base de Mandibules ou Sac, `REACH` |
| La fourmi devient trop forte | les formules `bite` / `cap` / `cooldown` de `computeStats` |
| Les machines sont trop fortes ou trop faibles | `hRate`, croissance de `harvturbo`, coût de la mandibule auto (`cost`, `growth`) |
| Les usines ne valent pas le coup | `ITEMS[].value`, `need` des recettes, prix des plans |
| Un gâteau dure trop longtemps | `CAKE_R`, `LAYERS`, `CPV`, le ×2 de `cpvOf` |
| Les gâteaux lointains sont trop pénibles | `ROUTE_SPEED`, `TRAIL_BOOST`, positions `CAKE_POS` (`src/layout.js`) |
| La fève est trop dure à trouver | sa zone dans `CakeSim.init()` (`src/sim.js`), ou réintroduire un indice |
| Les trouvailles sont trop rares | `DROPS[].p` |

---

## 19. Technique

Version 2 (décembre 2026) : TypeScript + three.js (WebGL 2) + Vite, entièrement dans le navigateur. Elle remplace la première version HTML et la version Godot, abandonnée parce que son export web ramait.

### Principes
- **Simulation à pas fixe (20 Hz)** dans `src/sim/`, sans aucun rendu : elle se teste seule (`npm test`). Le rendu interpole entre deux pas. Elle prévient le reste du jeu par des événements (`src/events.ts` : sons, éclats, messages).
- **Un seul modèle d'éclairage**, écrit pour le jeu (`src/render/glsl.ts`, `gfx.ts`) : soleil, ciel, reflets, matières translucides, contours d'encre ajoutés à la fin sur l'image. Les matériaux passent tous par `surf({ vert, frag, … })`.
- **Deux cartes d'ombre** : le décor (redessinée seulement quand il change) et ce qui bouge, autour de la joueuse.
- **Peu d'appels de dessin** : herbe, objets, bâtiments, tapis et fourmis sont instanciés (`pool.ts`). Le squelette des fourmis est animé par la carte graphique, avec trois niveaux de détail.
- **Gâteaux** : 78 × 78 × 12 blocs chacun, surface lissée calculée dans un Web Worker, par tranches. Les mêmes triangles servent aux collisions : ce qu'on voit est ce qu'on touche.
- **Adaptation à la machine** : la définition baisse par paliers sous 50 images/s et remonte si ça va mieux ; si ça ne suffit pas, la qualité passe à « Rapide » (sauf si la joueuse l'a choisie dans les options).
- **Shaders préparés pendant le chargement**, donc pas d'à-coup à la première construction.
- **Sauvegarde** : `localStorage` (`crumbants.save`), doublée du nuage CrazyGames ; au chargement, la partie la plus avancée des deux est reprise. Toutes les 30 s, onglet masqué, pause, fermeture et à chaque fève.

### Fichiers
| Dossier | Rôle |
|---|---|
| `src/main.ts`, `app.ts`, `events.ts`, `input.ts` | démarrage, boucle de jeu, réactions aux événements, clavier / souris / manette |
| `src/core/` | réglages et équilibrage (`cfg.ts`), langues, sons, options, SDK CrazyGames, collisions (`bvh.ts`) |
| `src/sim/` | gâteaux, galeries, ouvrières, usine, terrain, sauvegarde |
| `src/player/` | déplacement et escalade, collisions, caméras, construction |
| `src/render/` | tout l'affichage 3D |
| `src/ui/` | HUD, fenêtres, menus, style |
| `art/` | modèles sources (`models/*.glb`) et scripts Blender qui les fabriquent |
| `tools/` | conversion des modèles, tests, captures d'écran |

---

## 20. Historique des décisions

| Date | Décision | Pourquoi |
|---|---|---|
| 13/11/2026 | Concept « fourmis + gâteau + fève » choisi | Préféré aux autres pistes (crâne chevelu, piscine, papier bulle…) |
| 13/11/2026 | Mandibules auto : sortie sur n'importe quel tapis ou comptoir collé, plus les icônes ⚠️ / 💤 | En jeu, elles semblaient ne rien récolter : leur flèche pointait dans le gâteau |
| 13/11/2026 | Miettes ×2 par couche à chaque gâteau | Pour que chaque gâteau soit plus gros que le précédent |
| 13/11/2026 | Interdiction de construire sur le gâteau | Les machines posées dessus bloquaient le gâteau suivant |
| 13/11/2026 | `npm run reset` | Pour repartir de zéro proprement |
| 13/11/2026 | Revenus par source + panneau des prix | Pour comprendre d'où vient l'argent et l'intérêt des usines |
| 13/11/2026 | **Antennes à fève retirées** | La fève doit se chercher sans indice |
| 13/11/2026 | **Fourmi du joueur adoucie** (effets, pas les prix) | Elle devenait trop forte trop vite. Les ouvrières et les turbos étaient jugés corrects. |
| 13/11/2026 | **Gâteau en blocs, galeries, vue fourmi (V)** | La « pile de miettes qui descend » (colonnes qui baissent) ne plaisait pas. On voulait des trous et des galeries à explorer. |
| 13/11/2026 | **Version web solo pour CrazyGames** (plus de serveur Node) | Le moins cher pour valider le jeu auprès d'inconnus. La simulation reste séparée du rendu pour un futur multijoueur. |
| 14/11/2026 | **Assiette réduite (rayon 85 → 60), retour sur la table avec quelques objets en plus** | L'assiette était beaucoup trop grande par rapport au gâteau. La pelouse avec herbe géante a été essayée puis abandonnée (trop lourde à afficher) ; on garde la table, enrichie d'une serviette, d'une fourchette, d'un pot de confiture et de cerises. |
| 14/11/2026 | **La fève devient un objet à rapporter au nid + collisions sur la surface lisse** | Il fallait comprendre où « croquer » la fève ; maintenant on la déterre, on la ramasse (E) et on la porte jusqu'à la fourmilière. Les collisions suivent la surface affichée : on ne passe plus à travers les textures. |
| 13/11/2026 | **Automatisation « pilotée » + électricité** | Grues-mandibules à tour pilotées par des fourmis (par le dessus, la partie la plus proche d'abord, plus de bras à travers le gâteau), usines tenues par des cuisinières, roue à fourmi qui alimente tapis et usines. |
| 13/11/2026 | **Galeries 3D des ouvrières + fève signalée** | Des galeries qui montent et descendent sont plus belles à explorer. Comme les ouvrières fouillent alors tout le gâteau, la fève est protégée : elles la signalent au lieu de la manger, pour garder la recherche au cœur du jeu. |
| 13/11/2026 | **Effondrements + mandibules par le dessus + ouvrières prudentes** | On pouvait tout manger par le bas. Saper fait maintenant s'écrouler le gâteau (galeries jusqu'à 4 de large tolérées) ; les mandibules sont des grues ; les ouvrières gardent des piliers. |
| 14/11/2026 | **Six gâteaux sur la couverture, débloqués fève après fève + gestionnaire des ouvrières** | Remplace le gâteau unique qui changeait à chaque fève. On voit d'emblée l'objectif (six fèves), on peut continuer à exploiter les anciens gâteaux, et chaque miette garde la valeur de son gâteau (seul le nouveau gâteau vaut ×2). Autoroutes pour que les gâteaux lointains restent jouables. |
| 14/11/2026 | **Tapis à virages et jonctions, pique-nique resserré, plis de la couverture** | Tout faisait « cases de 1 × 1 » et la carte paraissait vide et plate. Les gâteaux gardent leur taille. |
| 14/11/2026 | **Comptoir supprimé, machines refaites, radiographie à 3 modes** | Tout doit revenir au nid ; les machines faisaient trop « cubes lisses » ; il fallait pouvoir suivre les ouvrières seules. |
| 14/11/2026 | **Relais supprimés, entrepôts à la place ; chemin de fourmis plus léger qui longe les gâteaux** | Les petits nids rendaient la distance sans enjeu. Avec les entrepôts, l'éloignement devient un problème de logistique à résoudre (entrepôt + tapis + usines jusqu'au nid), dans l'esprit des jeux d'usine. Les traînées de sable étaient trop lourdes visuellement. |
| 13/11/2026 | **Refonte graphique** : gâteau lisse, ombres, fourmis articulées, nouveaux modèles, icônes dessinées | Le rendu en cubes faisait « Minecraft », les animations étaient pauvres et les emojis faisaient « IA ». Cible : un style cartoon soigné. |
| 23/12/2026 | **Retour au HTML5** (TypeScript + three.js), Godot abandonné | L'export web de Godot ramait sur CrazyGames. Mêmes règles, même style d'interface, rendu et calculs réécrits pour le navigateur. |
| 23/12/2026 | **Araignées, Arachna, pique-niques sans fin, objectifs, coop** | Il manquait une vraie fin, une menace et une raison de revenir. Voir la section 22. |
| 26/12/2026 | **Enragement à la moitié du gâteau, ouvrières qui ne ralentissent plus** | Quelques ouvrières débloquaient sans cesse les autres : l'enragement n'arrivait jamais et le chantier tournait au ralenti. |
| 26/12/2026 | **Version tactile, nouvelle fourmilière, décor refait** | Jouer sur téléphone et tablette ; le nid était trop rond, les vieux objets trop simples. |
| 26/12/2026 | **Les guerrières meurent pour de bon, défense plus chère, pub à +20 %** | Elles ne perdaient jamais et coûtaient deux secondes de revenu. |
| 26/12/2026 | **Caméra à distance fixe, marche en galerie, terriers, taxi qui contourne, pub à +5 %** | Le zoom forcé et l'accrochage aux parois rendaient les galeries pénibles ; les araignées surgissaient de nulle part ; la pub écrasait les autres achats. |
| 26/12/2026 | **Interface refaite, démarrage direct en jeu, SDK CrazyGames complet** | L'écran était chargé dès la première seconde, et le badge d'humeur prenait le centre pour rien. |

---

## 21. Pistes et idées pour la suite

Ce ne sont que des idées : **rien de ce qui suit n'est codé.**

### Autour des galeries
- **Étais à construire** : un pilier en biscuit qu'on pose pour soutenir une grande caverne.
- **Valeur par couche** : le dessus (glaçage, crème) vaut plus que la pâte du fond (idée mise de côté pour l'instant).
- **Bonus d'exploration** : des poches de garniture (chocolat, confiture) cachées dans le gâteau, qui valent ×10.
- **Pièges** : des poches de crème fouettée qui ralentissent, des noyaux de cerise durs à croquer.
- **Mini-carte** en coupe, avec les galeries déjà creusées.
- **Ouvrières « éclaireuses »** qui creusent vers une zone qu'on désigne.

### Autour de la fève
- **Indice payant à usage unique** (« Radar à fève » : une zone de 10 × 10 où elle se trouve), plutôt que des antennes permanentes.
- **Fausses fèves** (cailloux dorés) pour faire rire.
- **Course** : un chronomètre par gâteau et des records.

### Économie et usines
- **Nouvelles recettes** : chocolatier (miettes + pépites → bonbons), crémier (crème → choux), et un « Gâteau des rois » final.
- **Séparateurs et fusionneurs de tapis**, et des tapis sur plusieurs niveaux.
- **Contrats** : « livrer 50 gâteaux royaux en 5 min » contre un gros bonus.

### Social
- **Équipes rivales** : deux colonies, deux couleurs, le premier qui trouve la fève gagne la manche.
- **Rôles** : creuseuse, ingénieure, marchande, avec de petits bonus par rôle.
- **Émotes** de fourmi (danse des antennes).

### Ambiance
- Un cycle jour/nuit sur la table (bougies d'anniversaire allumées la nuit).
- Des miettes qui tombent de la bouche d'un convive géant de temps en temps : un événement aléatoire.


## Règles ajoutées pendant la version Godot (novembre 2026), toutes reprises dans la version 2

- **Couleur des miettes** : chaque gâteau a une couleur de miettes (1 ambre, 2 chocolat, 3 rose fraise, 4 vert matcha, 5 jaune citron, 6 violet myrtille). Elle suit les miettes partout : sac de la fourmi, charge des ouvrières et des grutières, entrepôts (pile teintée), tapis, machines. Les machines gardent un **stock par gâteau** et ne mélangent jamais : une fournée = des ingrédients d'un même gâteau, et le produit (boulette, petit gâteau, gâteau royal) garde la couleur ET la valeur de ce gâteau. L'infobulle des entrepôts et des machines détaille le stock par gâteau (« G1 120 · G3 40 »).
- **Produits** : boulette de pâte (pâte claire teintée) → petit gâteau sorti du four (muffin doré dans une caissette dont le liseré est à la couleur du gâteau) → gâteau royal du décorateur (deux étages à la couleur du gâteau, glaçage blanc qui coule, perles de crème, cerise).
- **Enragement** : dès que **la moitié** d'un gâteau est mangée (`RAGE_AT`), ses ouvrières (celles affectées à CE gâteau seulement) s'enragent d'un coup : elles l'attaquent par le dessus, quitte à provoquer des éboulements, jusqu'à la dernière miette. Enragées, elles sont toujours sonnées par les éboulements mais **ne perdent pas leurs miettes**. Un bloc qui s'éboule garde 88 % de ses miettes : le reste (`RAGE_LOOSE`) s'éparpille en miettes à ramasser. La gestionnaire affiche « ENRAGÉES ».
- **La fève a une gravité** : jamais suspendue au-dessus du vide ; elle tombe entière et ce qu'elle portait s'effondre.
- **Les ouvrières (comme les grues) mangent aussi le bloc de la fève** : vidé, il libère la fève, qui tombe au sol (« Une ouvrière a déterré la fève ! »). Les ouvrières peuvent donc manger 100 % d'un gâteau seules ; **seule la joueuse ramasse la fève et la rapporte au nid**. Quand c'est la joueuse qui creuse le bloc de la fève, ses miettes ne vont pas dans le sac : elles sont **vendues sur-le-champ**, comme une amande (« Fève +X »). Elles traversent la fève (elle ne bloque pas leurs galeries).
- **Charge des ouvrières** : elles enchaînent les sections (en privilégiant les chantiers proches d'elles) jusqu'à remplir leur capacité (« Entraîner les ouvrières »), et ne rentrent plus après chaque section ; elles rentrent aussi si plus rien n'est creusable près d'elles. Rendement ×2,2 mesuré (à surveiller : on pourra réduire leur capacité).
- **Dépôts** : à chaque retour, l'ouvrière compare le vrai trajet (galeries comprises) vers le nid et vers les 2 entrepôts (pas pleins) les plus proches à vol d'oiseau, et prend le plus court. Elle sort par l'entrée la plus proche de sa destination et revient à son chantier par l'entrée la plus proche de l'entrepôt (plus de tour de l'assiette). Une ouvrière qui dépose en entrepôt ouvre ses nouvelles galeries de ce côté.
- **Guichets du nid** : un tapis n'entre que de face ; posé devant un guichet en arrivant en biais (bout de ligne), il se tourne tout seul vers le guichet.
- **Flèches des machines** (verte = sortie, rouges = entrées) : visibles en mode construction, et 1 s après avoir tourné une machine.
- **Caméra** : pas de zoom à la molette ; V fait défiler 3e personne proche → 3e personne large (construction) → vue fourmi.

---

## 22. Version 2.1 : la menace, la fin et la suite

### Les araignées (`src/sim/war.ts`)
- Premier raid **150 s** après l'ouverture du gâteau 2, puis un toutes les **240 à 380 s**, annoncé 14 s avant.
- **Voleuse** : prend des pièces et s'enfuit. Abattue avant de quitter la nappe, elle rend tout.
- **Tisseuse** : englue une machine 30 s. On l'arrache avec E, ou les guerrières s'en chargent.
- **Brute** : lente, solide, frappe fort.
- **Défense** : mordre soi-même, **guerrières** (bouclier-capsule et lance cure-dent), **canon à chantilly** (18 cases, ralentit, électrique). Sans courant ou englué, il ne tourne plus et sa poche pend vers le bas.
- La joueuse a 5 cœurs. À zéro, ses sœurs la ramènent au nid et la moitié du sac est perdue. Rien ne la touche pendant qu'une fenêtre est ouverte.

### Arachna, la vraie fin
Les six fèves rapportées, le ciel s'assombrit et Arachna sort de sa grotte, derrière le nid. Trois attaques, toujours annoncées au sol en rouge : le coup au sol (sauter ou s'éloigner), la charge (sortir du couloir), les toiles (éviter les cibles). Elle s'essouffle ensuite : c'est là qu'elle prend le plus de dégâts. Le générique donne une à trois étoiles selon le temps.

### Pique-niques sans fin (`src/sim/meta.ts`)
- Après Arachna, on peut étaler une nouvelle nappe : tout repart de zéro, gains **×2,5** à chaque fois, et une **humeur** au choix parmi trois (sept en tout) change les règles.
- La **gelée royale** gagnée paie neuf bonus permanents.
- **25 objectifs** guident la partie, **3 défis par jour**, **29 succès** (+1 % de gains chacun), une **coccinelle dorée** de temps en temps, et des gains au ralenti pendant l'absence.

### Miettes libres (`src/sim/loose.ts`)
Les éboulements éparpillent de vrais morceaux qui roulent, se posent et se ramassent en passant dessus (260 au plus : au-delà, le plus ancien laisse sa place au nouveau, si bien qu'il en tombe toujours, enragement compris).

### Coop (`src/net/`)
La machine de l'hôte simule tout et vérifie chaque geste des invités. Un invité joue ses gestes tout de suite chez lui, puis l'hôte confirme. Tout est partagé : caisse, boutique, usine, araignées. La partie personnelle d'un invité n'est jamais touchée.

## 23. Version 2.3 : CrazyGames et interface

### Défense
- Une guerrière sans vie **meurt** : elle bascule sur le dos, une marguerite pousse à sa place, et il faut la racheter. L'infirmerie donne jusqu'à 60 % de chances d'y échapper.
- Avant la première fève, des **rôdeuses** isolées viennent voler (dès 1 500 pièces gagnées) : elles apprennent à mordre sans compter comme un raid.
- La force des araignées suit le gâteau (×1,6), le nombre de raids (+6 % chacun, 27 au plus) et le pique-nique (+60 %).
- Une fève se sent (indice) quand 8, 6, 15, 28, 36 ou 45 % du gâteau est mangé, selon le gâteau.

### Bonus au choix
- **Le goûter de la reine** : gains ×2 pendant 10 min, contre 1 gelée royale ou une vidéo (toutes les 15 min).
- **Retour d'absence** : gains ×3 contre une vidéo, ou gains normaux avec le bouton de même taille.
- **Renforts** : une vidéo remplace les guerrières tombées au dernier raid.

### Publicités (`src/breaks.ts`)
- Une pause publicitaire seulement après une fève, un trophée ou au début d'un pique-nique, après 4 min de jeu, puis 5 min d'écart au moins. Jamais pendant un combat, un vol ou en coop.
- Un bouton vidéo n'apparaît que si une publicité a déjà répondu : aucun pendant le lancement d'essai, ni avec un bloqueur. Une vidéo refusée ou en erreur ne donne rien.
- Le jeu se fige dès la demande et ne se tait qu'au démarrage de la publicité.

### SDK (`src/core/crazy.ts`)
Chargement, début et fin de jeu, sauvegarde, nom du compte, langue, type d'appareil, son coupé par le site, pourcentage de progression, salon et lien d'invitation, partie à plusieurs immédiate, mode hors ligne.

### Relief des fourmis et des araignées (`src/render/bugs.ts`, décembre 2026)
- Le relief est **sculpté dans la forme** au chargement, avec deux valeurs par sommet (creux, arête). Il ne coûte presque rien pendant le jeu, donc il est aussi visible en qualité basse.
- Fourmi : trois niveaux de détail (environ 6 000, 1 700 et 600 triangles, contre 16 200, 2 200 et 640 avant). Le fichier `ant.glb` ne sert plus que pour la miette et le casque.
- Araignée : deux niveaux (environ 7 100 et 1 850 triangles). Poils hérissés, arcade froncée, palpes, manchons de poils en dents de scie sur les pattes. Chaque sorte a sa parure : cornes de la tisseuse, épines de la brute, dards d'Arachna.
- Scène d'essai (60 ouvrières, 24 araignées) : 42 % de triangles en moins en qualité basse, 26 % en qualité haute.

## 24. Version 2.4 : confort et lieux

### Terriers (`BURROWS` dans `cfg.ts`, forme dans `terrain.ts`, rendu dans `render/zones.ts`)
- Deux terriers au pied des hautes herbes, un de chaque côté du nid, porche tourné vers le nid : butte, racines, toiles, cocons, écriteau. On n'y bâtit pas.
- Avant un raid, un terrier s'agite pendant 14 s : des yeux s'allument, la terre vole, un repère « Elles sortent d'ici ! » le montre. Les araignées en sortent une à une. À partir du cinquième raid, elles sortent de deux terriers.
- Une voleuse rentre dans le terrier le plus proche. Son butin n'est perdu qu'une fois sous terre.

### Grotte d'Arachna (`CAVE` dans `cfg.ts`)
- Une grande butte rocheuse derrière le nid, au bout d'une allée (entrée à 38 du nid, clairière `GLADE`), 30 de large et 12 de haut, avec une vraie galerie où l'on peut entrer. On n'y bâtit pas : un bâtiment déjà posé là est remboursé au chargement.
- Quand Arachna s'annonce (45 s avant), huit yeux rouges s'ouvrent au fond et un repère montre la grotte. Elle en sort en 5 s, intouchable tant qu'elle n'est pas dehors.

### Nid
- Une cour de terre battue bordée de galets, un sentier vers le gâteau, un autre vers le bureau. Les galets s'effacent sous les bâtiments.
- Trois guichets seulement (devant, gauche, droite) : celui de l'arrière est supprimé.

### Taxi (`player/route.ts`)
- Décollage et atterrissage à la verticale. La route survole ou contourne gâteaux, cloches, objets et hautes herbes ; la caméra suit derrière et passe aussi au-dessus. Il refuse de décoller d'une galerie ou de sous un objet.

### Fève (`render/bean.ts`)
- Figurine de porcelaine : haricot au visage peint, frise bleue à fleurs de la couleur du gâteau, filet d'or, couronne sertie. Portée sur le dos, elle suit la pose affichée de la fourmi, donc sans saccade, en coop aussi.

### Devant le nid (suite de la 2.4)

- La galette est reculée de 3 cases (`CAKE_POS[0].z = −3`) : plus de place pour bâtir entre elle et le nid. Une partie d'avant (`map` absent de la sauvegarde) retrouve la fourmi devant le nid ; les bâtiments qui n'ont plus leur place et les grues devenues trop loin sont remboursés au prix payé, avec un message.
- La gestionnaire est devant le nid, à droite (en regardant la galette). Son bureau est réduit à 66 % (`MANAGER.s`).
- Un bourdon attend devant le nid, à gauche, et un autre au pied de chaque gâteau sauf la galette, que celui du nid dessert déjà (`BEES`), sur une marguerite, à côté d'un poteau « TAXI ». Il dort jusqu'à la première fève, et tant que son gâteau est sous cloche.
- Pour voler, on parle au bourdon (E, ou le bouton d'action) : il liste ses destinations, ou propose l'adoption. Il n'y a plus de bouton de vol dans la fenêtre Gâteaux. On atterrit à côté du bourdon d'arrivée.
- Rien ne se bâtit sur le bureau ni sur les stations.

### Panneau d'essai (développement seulement)

`npm run dev`, puis **F9** en jeu : `src/admin.ts` ouvre un panneau pour donner de l'argent, régler les améliorations, débloquer ou croquer un gâteau, lancer un raid ou Arachna, se déplacer, accélérer le temps… Le jeu continue derrière. La partie est mise de côté avant le premier essai (« Revenir à cette partie »). Rien de tout cela n'est dans le jeu publié.

### Caméra dans la pâte, bonus lisibles, insectes (suite de la 2.4)

- Quand la caméra se retrouve dans un gâteau, il reste **plein** : la pâte coupée est peinte devant elle (`CAP_GLSL`), percée du seul halo autour de la fourmi. Le halo part de tout l'écran et se referme à mesure que la caméra s'enfonce (`CameraRig.capping`). La souris vise alors ce qui est devant la fourmi.
- La fève enfouie n'est affichée que si une face de son bloc est à l'air libre. Rayon de ramassage : 1,9 (`FEVE_R`, 2,2 avant).
- **Tes bonus actifs** (`src/ui/bonus.ts`) : pique-niques terminés, humeur en cours, bonus permanents et succès, chacun avec son effet total. Au survol du bouton « Bonus » en haut, et en tête de la fenêtre Gelée royale. L'humeur ne vaut que pour le pique-nique en cours.
- Le bourdon et la coccinelle dorée sont dessinés dans `src/render/critters.ts` (fourrure affichée à moins de 32 cases).

## 25. Version 2.5 : gourmandise, garde-robe et lumière (28/12/2026)

### Friandises dans la pâte (`SWEETS`, `sweet()` dans `sim/cake.ts`, `render/sweets.ts`)

- Des **cerises confites**, **noisettes caramélisées** et **étoiles en sucre** sont cachées dans chaque gâteau (un bloc sur 70 ; un sur 30 près du bord du premier gâteau, pour en trouver une dès les premières minutes). Leur place est calculée, pas tirée au hasard : la même pour tous en coop, sans rien envoyer.
- On les voit briller dans la paroi dès qu'elles affleurent. Il faut les croquer soi-même ; elles sont payées aussitôt. L'étoile donne en plus tous les gains ×3 pendant 12 s.
- Une friandise mangée ou tombée ne revient jamais (`t` dans la sauvegarde).

### Croquer en rythme

- Chaque bouchée enchaînée monte d'un ton ; **la huitième compte double** (`COMBO`). Une pause casse le rythme.

### Garde-robe (`sim/hats.ts`, `render/hats.ts`)

- **12 chapeaux** : dix se gagnent en jouant (friandises, fève, araignées, bâtiments…), deux sont dans les cadeaux. Ils ne donnent aucun bonus. Onglet « Ma fourmi », avec la couleur. En coop, chacun voit ceux des autres.

### Cadeau du jour (`GIFTS`)

- Un cadeau par jour de jeu, sur un cycle de sept, en haut des Objectifs. **Sauter un jour ne fait rien perdre.** Signalé par une pastille et un seul message par visite, après les premiers objectifs.

### Image (`render/post.ts`)

- Lointain flou façon photo macro, halo sur ce qui brille, teintes chaudes et froides, coins assombris. La qualité « Rapide » garde seulement les contours et les teintes.
- Pollen le jour, **lucioles le soir**. Les fourmis clignent des yeux.
- Dans la pâte, le halo est plus large et la lampe plus forte : on voit la galerie, la cible et les friandises d'un coup d'œil.
- Arrivée en jeu plus basse et plus proche : la fourmi au pied d'un mur de gâteau.

### Téléphone

- En hauteur, seul l'onglet ouvert garde son nom ; le conseil « tourne ton téléphone » ne cache plus la fourmi.
