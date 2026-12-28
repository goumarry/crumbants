// Textes : français | anglais | espagnol | allemand (une ligne par texte, la clé est le français).
export const TABLE = `
# ── Titre, menus, options ──
Un gâteau géant. Des millions de miettes. Une seule fève. | One giant cake. Millions of crumbs. Just one lucky charm. | Un pastel gigante. Millones de migas. Una sola haba. | Ein Riesenkuchen. Millionen Krümel. Nur eine Bohne.
Ta fourmi | Your ant | Tu hormiga | Deine Ameise
Son nom | Her name | Su nombre | Ihr Name
Fourmi | Ant | Hormiga | Ameise
{0} min | {0} min | {0} min | {0} Min.
Continuer | Continue | Continuar | Weiterspielen
Nouvelle partie | New game | Nueva partida | Neues Spiel
Sûr ? La partie sera effacée | Sure? Your game will be erased | ¿Seguro? La partida se borrará | Sicher? Der Spielstand wird gelöscht
Jouer | Play | Jugar | Spielen
Options | Options | Opciones | Optionen
{0} pour marcher · clic gauche pour croquer · {1} boutique · {2} aide | {0} to walk · left click to munch · {1} shop · {2} help | {0} para andar · clic izquierdo para morder · {1} tienda · {2} ayuda | {0} zum Laufen · Linksklick zum Knabbern · {1} Laden · {2} Hilfe
Pause | Paused | Pausa | Pause
Reprendre | Resume | Reanudar | Weiter
Sauvegarder et revenir à l'écran titre | Save and return to title | Guardar y volver al título | Speichern und zum Titel
Chargement… | Loading… | Cargando… | Wird geladen …
Ton navigateur ne prend pas en charge la 3D (WebGL 2). Mets-le à jour ou essaie Chrome, Edge ou Firefox. | Your browser does not support 3D (WebGL 2). Update it, or try Chrome, Edge or Firefox. | Tu navegador no admite 3D (WebGL 2). Actualízalo o prueba con Chrome, Edge o Firefox. | Dein Browser unterstützt kein 3D (WebGL 2). Aktualisiere ihn oder probiere Chrome, Edge oder Firefox.
Volume général | Master volume | Volumen general | Gesamtlautstärke
Musique | Music | Música | Musik
Effets sonores | Sound effects | Efectos de sonido | Soundeffekte
Sensibilité souris | Mouse sensitivity | Sensibilidad del ratón | Mausempfindlichkeit
Qualité | Quality | Calidad | Qualität
Rapide | Fast | Rápida | Schnell
Belle | Pretty | Bonita | Schön
Sublime | Stunning | Sublime | Prächtig
Plein écran | Fullscreen | Pantalla completa | Vollbild
Afficher les FPS (F3) | Show FPS (F3) | Mostrar FPS (F3) | FPS anzeigen (F3)
Langue | Language | Idioma | Sprache
Retour | Back | Volver | Zurück

# ── HUD ──
Gâteau {0} | Cake {0} | Pastel {0} | Kuchen {0}
Gâteau {0} · {1} | Cake {0} · {1} | Pastel {0} · {1} | Kuchen {0} · {1}
Miettes récoltées | Crumbs collected | Migas recogidas | Gesammelte Krümel
Colonie | Colony | Colonia | Kolonie
Toi | You | Tú | Du
Ouvrières | Workers | Obreras | Arbeiterinnen
Grues | Cranes | Grúas | Kräne
Boutique | Shop | Tienda | Laden
Radiographie | X-ray | Rayos X | Röntgen
Aide | Help | Ayuda | Hilfe
Croquer | Munch | Morder | Knabbern
Récolter | Harvest | Recolectar | Ernten
Démolir (50 % remboursés) | Demolish (50% refunded) | Demoler (50 % reembolsado) | Abreißen (50 % zurück)
Verrouillé | Locked | Bloqueado | Gesperrt
{0} FPS · {1} ms/image | {0} FPS · {1} ms/frame | {0} FPS · {1} ms/imagen | {0} FPS · {1} ms/Bild

# ── Boutique ──
Les ouvrières | Workers | Las obreras | Die Arbeiterinnen
L'usine | The factory | La fábrica | Die Fabrik
Commerce | Trade | Comercio | Handel
Trophées · {0} / 6 · +{1} % sur tous les gains | Trophies · {0} / 6 · +{1}% on all earnings | Trofeos · {0} / 6 · +{1} % en todas las ganancias | Trophäen · {0} / 6 · +{1} % auf alle Einnahmen
{0} % mangé | {0}% eaten | {0} % comido | {0} % gegessen
niv {0} | lvl {0} | nv {0} | Stufe {0}
acquis | owned | adquirido | erworben
Morsure : {0} → {1} miettes | Bite: {0} → {1} crumbs | Mordisco: {0} → {1} migas | Biss: {0} → {1} Krümel
Sac : {0} → {1} miettes | Bag: {0} → {1} crumbs | Mochila: {0} → {1} migas | Rucksack: {0} → {1} Krümel
Entre deux morsures : {0} s → {1} s | Between bites: {0} s → {1} s | Entre mordiscos: {0} s → {1} s | Zwischen zwei Bissen: {0} s → {1} s
Vitesse : {0} → {1} | Speed: {0} → {1} | Velocidad: {0} → {1} | Tempo: {0} → {1}
Ouvrières : {0} → {1} | Workers: {0} → {1} | Obreras: {0} → {1} | Arbeiterinnen: {0} → {1}
Charge {0} → {1} · cadence {2}/s → {3}/s | Load {0} → {1} · rate {2}/s → {3}/s | Carga {0} → {1} · ritmo {2}/s → {3}/s | Last {0} → {1} · Takt {2}/s → {3}/s
Grues : {0}/s → {1}/s · portée {2} → {3} | Cranes: {0}/s → {1}/s · reach {2} → {3} | Grúas: {0}/s → {1}/s · alcance {2} → {3} | Kräne: {0}/s → {1}/s · Reichweite {2} → {3}
Tapis : {0} → {1} cases/s | Belts: {0} → {1} tiles/s | Cintas: {0} → {1} casillas/s | Bänder: {0} → {1} Felder/s
Usines : ×{0} → ×{1} | Factories: ×{0} → ×{1} | Fábricas: ×{0} → ×{1} | Fabriken: ×{0} → ×{1}
Tous les prix : +{0} % → +{1} % | All prices: +{0}% → +{1}% | Todos los precios: +{0} % → +{1} % | Alle Preise: +{0} % → +{1} %

# Améliorations : nom | effet | prérequis
Mandibules affûtées | Sharpened mandibles | Mandíbulas afiladas | Geschärfte Mandibeln
Miettes par morsure | Crumbs per bite | Migas por mordisco | Krümel pro Biss
Sac à dos | Backpack | Mochila | Rucksack
Capacité du sac | Bag capacity | Capacidad de la mochila | Rucksackgröße
Mâchoire nerveuse | Twitchy jaw | Mandíbula nerviosa | Flinker Kiefer
Morsures plus rapides | Faster bites | Mordiscos más rápidos | Schnellere Bisse
Pattes de sprinteuse | Sprinter legs | Patas de velocista | Sprinterbeine
Vitesse de course | Running speed | Velocidad de carrera | Laufgeschwindigkeit
Recruter une ouvrière | Recruit a worker | Reclutar una obrera | Arbeiterin anwerben
+1 ouvrière | +1 worker | +1 obrera | +1 Arbeiterin
Entraîner les ouvrières | Train the workers | Entrenar a las obreras | Arbeiterinnen trainieren
Ouvrières plus fortes | Stronger workers | Obreras más fuertes | Stärkere Arbeiterinnen
1 ouvrière | 1 worker | 1 obrera | 1 Arbeiterin
Ingénierie fourmi | Ant engineering | Ingeniería hormiga | Ameisen-Ingenieurwesen
Débloque tapis, grues, entrepôts et roues à fourmi | Unlocks belts, cranes, storehouses and ant wheels | Desbloquea cintas, grúas, almacenes y ruedas de hormiga | Schaltet Bänder, Kräne, Lager und Ameisenräder frei
Ingénierie | Engineering | Ingeniería | Ingenieurwesen
Grues turbo | Turbo cranes | Grúas turbo | Turbokräne
+50 % de cadence des grues, +1 de portée | +50% crane rate, +1 reach | +50 % de ritmo de las grúas, +1 de alcance | +50 % Krantakt, +1 Reichweite
Tapis huilés | Oiled belts | Cintas engrasadas | Geölte Bänder
+30 % de vitesse des tapis | +30% belt speed | +30 % de velocidad de las cintas | +30 % Bandgeschwindigkeit
Plan : Compacteur | Blueprint: Compactor | Plano: Compactadora | Bauplan: Verdichter
Débloque le compacteur | Unlocks the compactor | Desbloquea la compactadora | Schaltet den Verdichter frei
Plan : Four | Blueprint: Oven | Plano: Horno | Bauplan: Ofen
Débloque le four | Unlocks the oven | Desbloquea el horno | Schaltet den Ofen frei
Plan : Décorateur | Blueprint: Decorator | Plano: Decoradora | Bauplan: Verzierer
Débloque le décorateur | Unlocks the decorator | Desbloquea la decoradora | Schaltet den Verzierer frei
Chefs pâtissiers | Pastry chefs | Chefs pasteleros | Konditormeister
+40 % de vitesse des usines | +40% factory speed | +40 % de velocidad de las fábricas | +40 % Fabriktempo
Le bourdon ne peut pas décoller d’ici : sors à l’air libre | The bumblebee can’t take off from here: go outside | El abejorro no puede despegar aquí: sal al aire libre | Die Hummel kann hier nicht starten: geh nach draußen
Elles sortent d’ici ! | They come out here! | ¡Salen de aquí! | Hier kommen sie raus!
Pub à la télé fourmi | Ant TV commercial | Anuncio en la tele hormiga | Werbung im Ameisen-TV

# ── Prix ──
Miettes du gâteau : | Crumbs from cake: | Migas del pastel: | Krümel von Kuchen:
Multiplicateur : ×{0} | Multiplier: ×{0} | Multiplicador: ×{0} | Multiplikator: ×{0}
Gâteau ×{0} · Pub +{1} % · trophées +{2} % | Cake ×{0} · Ads +{1}% · trophies +{2}% | Pastel ×{0} · Anuncio +{1} % · trofeos +{2} % | Kuchen ×{0} · Werbung +{1} % · Trophäen +{2} %
Objet | Item | Objeto | Gegenstand
Valeur | Value | Valor | Wert
Miettes | Crumbs | Migas | Krümel
Par miette | Per crumb | Por miga | Pro Krümel
Les six gâteaux | The six cakes | Los seis pasteles | Die sechs Kuchen
Gâteau | Cake | Pastel | Kuchen
Fève | Charm | Haba | Bohne
trouvée | found | encontrada | gefunden
signalée | spotted | localizada | entdeckt
à chercher | to find | por buscar | gesucht
sous cloche | under glass | bajo la campana | unter der Glocke
Miette | Crumb | Miga | Krümel
Boulette de pâte | Dough ball | Bolita de masa | Teigkugel
Petit gâteau | Cupcake | Pastelito | Törtchen
Gâteau royal | Royal cake | Pastel real | Königskuchen
Galette frangipane | Frangipane galette | Roscón de frangipane | Frangipane-Galette
Forêt-noire | Black Forest | Selva Negra | Schwarzwälder
Fraisier | Strawberry cake | Tarta de fresas | Erdbeertorte
Matcha impérial | Imperial matcha | Matcha imperial | Kaiserlicher Matcha
Citron meringué | Lemon meringue | Limón merengado | Zitronen-Baiser
Myrtille cosmique | Cosmic blueberry | Arándano cósmico | Kosmische Blaubeere
Pépite de chocolat | Chocolate chip | Pepita de chocolate | Schokostückchen
Amande entière | Whole almond | Almendra entera | Ganze Mandel
Pépite | Chocolate chip | Pepita | Schokostück
Amande | Almond | Almendra | Mandel

# ── Aide ──
Le but | The goal | El objetivo | Das Ziel
Six gâteaux, six fèves. Croque, vends tes miettes à la fourmilière, agrandis ta colonie, et rapporte chaque fève au nid pour débloquer le gâteau suivant. | Six cakes, six lucky charms. Munch, sell your crumbs at the anthill, grow your colony, and bring each charm back to the nest to unlock the next cake. | Seis pasteles, seis habas. Muerde, vende tus migas en el hormiguero, haz crecer tu colonia y lleva cada haba al nido para desbloquear el siguiente pastel. | Sechs Kuchen, sechs Bohnen. Knabbere, verkaufe deine Krümel am Ameisenhaufen, vergrößere deine Kolonie und bring jede Bohne zum Nest, um den nächsten Kuchen freizuschalten.
Sauter | Jump | Saltar | Springen
Agir | Act | Actuar | Aktion
Vue | View | Vista | Ansicht
Construire | Build | Construir | Bauen
Tourner | Rotate | Girar | Drehen
Annuler | Cancel | Cancelar | Abbrechen
Poser | Place | Colocar | Setzen
Tourne ton téléphone : on voit bien mieux le gâteau en largeur | Turn your phone: the cake looks much better in landscape | Gira el teléfono: el pastel se ve mucho mejor en horizontal | Dreh dein Handy: quer sieht man den Kuchen viel besser
Pouce gauche pour marcher · bouton Croquer pour manger · glisse à droite pour regarder | Left thumb to walk · Munch button to eat · swipe on the right to look | Pulgar izquierdo para andar · botón Morder para comer · desliza a la derecha para mirar | Linker Daumen zum Laufen · Knabbern-Knopf zum Essen · rechts wischen zum Umsehen
Sensibilité caméra | Camera sensitivity | Sensibilidad de la cámara | Kamera-Empfindlichkeit
Vibrations | Vibration | Vibración | Vibration
Commandes pour gaucher | Left-handed controls | Controles para zurdos | Linkshänder-Steuerung
Geste | Gesture | Gesto | Geste
Pouce gauche | Left thumb | Pulgar izquierdo | Linker Daumen
Glisser à droite | Swipe on the right | Deslizar a la derecha | Rechts wischen
Pincer | Pinch | Pellizcar | Zwei Finger
zoomer | zoom | acercar o alejar | zoomen
Croquer (maintenu) | Munch (hold) | Morder (mantener) | Knabbern (halten)
croquer le bloc devant toi, mordre les araignées ; glisse sans lâcher pour tourner | munch the block in front of you, bite spiders; keep holding and swipe to turn | morder el bloque de delante y las arañas; desliza sin soltar para girar | den Block vor dir knabbern, Spinnen beißen; gedrückt halten und wischen zum Drehen
Toucher un bloc | Tap a block | Tocar un bloque | Block antippen
le croquer | munch it | morderlo | ihn anknabbern
choisir un bâtiment, toucher la case, puis Poser ; glisser pour les tapis et la démolition | pick a building, tap the tile, then Place; drag for belts and demolition | elige un edificio, toca la casilla y pulsa Colocar; arrastra para las cintas y la demolición | Gebäude wählen, Feld antippen, dann Setzen; ziehen für Bänder und Abriss
Toucher un bâtiment | Tap a building | Tocar un edificio | Gebäude antippen
voir son état | see its status | ver su estado | seinen Zustand ansehen
Approche-toi et garde Croquer enfoncé pour mordre. Tes guerrières et tes canons à chantilly font le reste. | Get close and hold Munch to bite. Your warriors and whipped cream cannons do the rest. | Acércate y mantén Morder para atacar. Tus guerreras y tus cañones de nata hacen el resto. | Geh nah ran und halte Knabbern gedrückt, um zu beißen. Deine Kriegerinnen und Sahnekanonen erledigen den Rest.
Cidre doux | Sweet cider | Sidra dulce | Süßer Cidre
Cuvée de la Reine | The Queen’s Reserve | Reserva de la Reina | Cuvée der Königin
Confiture | Jam | Mermelada | Marmelade
de fraises des bois | wild strawberry | de fresas silvestres | Walderdbeere
Commandes | Controls | Controles | Steuerung
Touche | Key | Tecla | Taste
Action | Action | Acción | Aktion
flèches | arrows | flechas | Pfeiltasten
se déplacer (pousse contre un mur pour l'escalader) | move (push against a wall to climb it) | moverse (empuja contra una pared para trepar) | bewegen (gegen eine Wand drücken, um hochzuklettern)
Espace | Space | Espacio | Leertaste
sauter | jump | saltar | springen
Clic gauche maintenu | Hold left click | Mantener clic izquierdo | Linksklick halten
croquer · construire (glisser pour les tapis) · démolir (glisser : en chaîne) | munch · build (drag for belts) · demolish (drag: chain) | morder · construir (arrastra para las cintas) · demoler (arrastra: en cadena) | knabbern · bauen (ziehen für Bänder) · abreißen (ziehen: am Stück)
Clic droit + glisser | Right click + drag | Clic derecho + arrastrar | Rechtsklick + ziehen
orienter la caméra | turn the camera | girar la cámara | Kamera drehen
changer de vue : proche → large (construction) → fourmi | change view: close → wide (building) → ant | cambiar de vista: cerca → amplia (construcción) → hormiga | Ansicht wechseln: nah → weit (Bauen) → Ameise
récolter · bâtiments · démolir | harvest · buildings · demolish | recolectar · edificios · demoler | ernten · Gebäude · abreißen
tourner un bâtiment | rotate a building | girar un edificio | Gebäude drehen
Échap | Esc | Esc | Esc
fermer · pause | close · pause | cerrar · pausa | schließen · Pause
Astuces | Tips | Consejos | Tipps
La gestionnaire, à son bureau devant le nid, répartit tes ouvrières entre les gâteaux. | The manager, at her desk in front of the nest, assigns your workers to the cakes. | La gestora, en su escritorio delante del nido, reparte tus obreras entre los pasteles. | Die Verwalterin am Schreibtisch vor dem Nest teilt deine Arbeiterinnen auf die Kuchen auf.
Une grue posée au bord du gâteau grignote le dessus : relie-la au nid par des tapis, et alimente le tout avec une roue à fourmi. | A crane placed at the edge of a cake nibbles its top: link it to the nest with belts, and power it all with an ant wheel. | Una grúa al borde del pastel mordisquea la parte de arriba: conéctala al nido con cintas y aliméntalo todo con una rueda de hormiga. | Ein Kran am Kuchenrand knabbert die Oberseite an: Verbinde ihn mit Bändern zum Nest und versorge alles mit einem Ameisenrad.
Compacteur, puis four, puis décorateur : la même miette vaut jusqu'à 5 fois plus. | Compactor, then oven, then decorator: the same crumb is worth up to 5 times more. | Compactadora, luego horno, luego decoradora: la misma miga vale hasta 5 veces más. | Verdichter, dann Ofen, dann Verzierer: Derselbe Krümel ist bis zu 5-mal mehr wert.
Seule ta fourmi trouve des pépites et des amandes en croquant. | Only your ant finds chocolate chips and almonds while munching. | Solo tu hormiga encuentra pepitas y almendras al morder. | Nur deine Ameise findet beim Knabbern Schokostückchen und Mandeln.
Chaque gâteau mangé à 100 % rapporte un trophée : +10 % sur tous les gains. | Each cake eaten 100% earns a trophy: +10% on all earnings. | Cada pastel comido al 100 % da un trofeo: +10 % en todas las ganancias. | Jeder zu 100 % gegessene Kuchen bringt eine Trophäe: +10 % auf alle Einnahmen.

# ── Gestionnaire ──
Gestion des ouvrières | Worker management | Gestión de obreras | Arbeiterinnen-Verwaltung
{0} ouvrière | {0} worker | {0} obrera | {0} Arbeiterin
{0} ouvrières | {0} workers | {0} obreras | {0} Arbeiterinnen
{0} au repos | {0} resting | {0} descansando | {0} in Pause
Sous cloche | Under glass | Bajo la campana | Unter der Glocke
fève signalée ! | charm spotted! | ¡haba localizada! | Bohne entdeckt!
{0} en route | {0} on the way | {0} en camino | {0} unterwegs
ENRAGÉES | ENRAGED | FURIOSAS | WÜTEND
Toutes | All | Todas | Alle
Répartir équitablement | Spread evenly | Repartir por igual | Gleichmäßig verteilen
Elle dort profondément… Rapporte la fève du gâteau 1 pour la réveiller. | She's fast asleep… Bring back the charm from cake 1 to wake her up. | Duerme profundamente… Trae el haba del pastel 1 para despertarla. | Sie schläft tief und fest… Bring die Bohne aus Kuchen 1 zurück, um sie zu wecken.
Parler à la gestionnaire | Talk to the manager | Hablar con la gestora | Mit der Verwalterin sprechen
Le décor a changé : {0} bâtiment remboursé | The scenery has changed: {0} building refunded | El decorado ha cambiado: {0} edificio reembolsado | Die Umgebung hat sich geändert: {0} Gebäude erstattet
Le décor a changé : {0} bâtiments remboursés | The scenery has changed: {0} buildings refunded | El decorado ha cambiado: {0} edificios reembolsados | Die Umgebung hat sich geändert: {0} Gebäude erstattet
Parler au bourdon | Talk to the bumblebee | Hablar con el abejorro | Mit der Hummel sprechen
Le bourdon dort | The bumblebee is asleep | El abejorro duerme | Die Hummel schläft
Il dort… Rapporte la fève du gâteau 1 pour le réveiller. | It’s asleep… Bring back the bean from cake 1 to wake it up. | Está dormido… Trae la haba del pastel 1 para despertarlo. | Sie schläft … Bring die Bohne aus Kuchen 1 zurück, um sie zu wecken.
Il dort tant que son gâteau est sous cloche. | It sleeps as long as its cake is under glass. | Duerme mientras su pastel siga bajo la campana. | Sie schläft, solange ihr Kuchen unter der Glocke steht.
« Bzzz ! Je t’emmène où ? » | “Bzzz! Where to?” | «¡Bzzz! ¿Adónde te llevo?» | „Bsss! Wohin soll’s gehen?“
« Bzzz ! Adopte-nous, et nous te porterons d’un gâteau à l’autre. » | “Bzzz! Adopt us and we’ll carry you from cake to cake.” | «¡Bzzz! Adóptanos y te llevaremos de pastel en pastel.» | „Bsss! Adoptier uns, dann tragen wir dich von Kuchen zu Kuchen.“
S’envoler | Fly | Volar | Losfliegen
Elle dort · rapporte la fève n°1 | She's asleep · bring back charm #1 | Está dormida · trae el haba n.º 1 | Sie schläft · bring Bohne Nr. 1 zurück

# ── Bâtiments ──
Tapis roulant | Conveyor belt | Cinta transportadora | Förderband
Transporte 1 objet par case (électrique) | Carries 1 item per tile (electric) | Transporta 1 objeto por casilla (eléctrica) | Befördert 1 Gegenstand pro Feld (elektrisch)
Grue | Crane | Grúa | Kran
Grue pilotée par une fourmi (2 × 2 cases) : grignote le gâteau par le dessus et dépose les miettes sur son tapis de sortie (électrique) | Ant-operated crane (2 × 2 tiles): nibbles the cake from the top and drops the crumbs on its output belt (electric) | Grúa manejada por una hormiga (2 × 2 casillas): mordisquea el pastel por arriba y deja las migas en su cinta de salida (eléctrica) | Von einer Ameise gesteuerter Kran (2 × 2 Felder): knabbert den Kuchen von oben an und legt die Krümel auf sein Ausgangsband (elektrisch)
Entrepôt | Storehouse | Almacén | Lager
Les ouvrières y déposent leurs miettes s'il est plus près que le nid ; une magasinière les renvoie par le tapis de sortie (électrique) | Workers drop their crumbs here if it's closer than the nest; a storekeeper sends them out on the output belt (electric) | Las obreras dejan aquí sus migas si está más cerca que el nido; una almacenera las envía por la cinta de salida (eléctrico) | Arbeiterinnen bringen ihre Krümel hierher, wenn es näher als das Nest ist; eine Lageristin schickt sie über das Ausgangsband weiter (elektrisch)
Roue à fourmi | Ant wheel | Rueda de hormiga | Ameisenrad
Une fourmi court dans la roue (2 × 2 cases) : électricité pour les grues, tapis et usines à moins de 9 cases | An ant runs in the wheel (2 × 2 tiles): powers cranes, belts and factories within 9 tiles | Una hormiga corre en la rueda (2 × 2 casillas): electricidad para grúas, cintas y fábricas a menos de 9 casillas | Eine Ameise läuft im Rad (2 × 2 Felder): Strom für Kräne, Bänder und Fabriken im Umkreis von 9 Feldern
Compacteur | Compactor | Compactadora | Verdichter
25 miettes → 1 boulette (électrique) | 25 crumbs → 1 dough ball (electric) | 25 migas → 1 bolita (eléctrica) | 25 Krümel → 1 Teigkugel (elektrisch)
Four | Oven | Horno | Ofen
4 boulettes → 1 petit gâteau (électrique) | 4 dough balls → 1 cupcake (electric) | 4 bolitas → 1 pastelito (eléctrico) | 4 Teigkugeln → 1 Törtchen (elektrisch)
Décorateur | Decorator | Decoradora | Verzierer
3 petits gâteaux → 1 gâteau royal (électrique) | 3 cupcakes → 1 royal cake (electric) | 3 pastelitos → 1 pastel real (eléctrica) | 3 Törtchen → 1 Königskuchen (elektrisch)
Pas assez de place ({0} × {0} cases) | Not enough room ({0} × {0} tiles) | No hay sitio suficiente ({0} × {0} casillas) | Nicht genug Platz ({0} × {0} Felder)
Emplacement impossible | Can't build here | No se puede construir aquí | Hier kann nicht gebaut werden
Trop près d'une autre grue ({0} cases minimum) | Too close to another crane ({0} tiles minimum) | Demasiado cerca de otra grúa (mínimo {0} casillas) | Zu nah an einem anderen Kran (mindestens {0} Felder)
Pas assez de pièces | Not enough coins | No tienes suficientes monedas | Nicht genug Münzen
{0} : débloque d'abord « {1} » dans la boutique ({2}) | {0}: first unlock “{1}” in the shop ({2}) | {0}: primero desbloquea «{1}» en la tienda ({2}) | {0}: Schalte zuerst „{1}“ im Laden frei ({2})
Démoli · +{0} remboursés | Demolished · +{0} refunded | Demolido · +{0} reembolsado | Abgerissen · +{0} zurück
{0} constructions démolies · +{1} remboursés | {0} buildings demolished · +{1} refunded | {0} construcciones demolidas · +{1} reembolsado | {0} Bauten abgerissen · +{1} zurück
Grignote le gâteau par le dessus, la partie la plus proche d'abord, et dépose les miettes sur son tapis de sortie (à brancher). | Nibbles the cake from the top, nearest part first, and drops the crumbs on its output belt (connect it). | Mordisquea el pastel por arriba, primero la parte más cercana, y deja las migas en su cinta de salida (conéctala). | Knabbert den Kuchen von oben an, das Nächstgelegene zuerst, und legt die Krümel auf sein Ausgangsband (anschließen).
Stock : {0} / {1} miettes | Stock: {0} / {1} crumbs | Reserva: {0} / {1} migas | Vorrat: {0} / {1} Krümel
Stock : {0} / {1} {2} | Stock: {0} / {1} {2} | Reserva: {0} / {1} {2} | Vorrat: {0} / {1} {2}
G{0} | C{0} | P{0} | K{0}
Alimente grues, tapis et usines à moins de {0} cases. | Powers cranes, belts and factories within {0} tiles. | Alimenta grúas, cintas y fábricas a menos de {0} casillas. | Versorgt Kräne, Bänder und Fabriken im Umkreis von {0} Feldern.
Fournée : {0} × {1} du gâteau {2} · {3} % | Batch: {0} × {1} from cake {2} · {3}% | Hornada: {0} × {1} del pastel {2} · {3} % | Charge: {0} × {1} aus Kuchen {2} · {3} %
Transporte : {0} × {1} · gâteau {2} | Carrying: {0} × {1} · cake {2} | Transporta: {0} × {1} · pastel {2} | Befördert: {0} × {1} · Kuchen {2}
Vide | Empty | Vacía | Leer
Pas de courant : pose une roue à moins de {0} cases | No power: place a wheel within {0} tiles | Sin corriente: pon una rueda a menos de {0} casillas | Kein Strom: Stell ein Rad im Umkreis von {0} Feldern auf
Sortie bloquée | Output blocked | Salida bloqueada | Ausgang blockiert
Plus rien à portée | Nothing left in reach | No queda nada al alcance | Nichts mehr in Reichweite
En attente | Waiting | En espera | Wartet
En marche | Running | En marcha | In Betrieb
{0} : tourner · 0 : démolir | {0}: rotate · 0: demolish | {0}: girar · 0: demoler | {0}: drehen · 0: abreißen

# ── Messages en jeu ──
Bon retour, {0} ! | Welcome back, {0}! | ¡Bienvenida de nuevo, {0}! | Willkommen zurück, {0}!
{0} fève trouvée | {0} charm found | {0} haba encontrada | {0} Bohne gefunden
{0} fèves trouvées | {0} charms found | {0} habas encontradas | {0} Bohnen gefunden
Bienvenue, {0} ! Croque le gâteau, vends au nid, trouve la fève | Welcome, {0}! Munch the cake, sell at the nest, find the charm | ¡Bienvenida, {0}! Muerde el pastel, vende en el nido, encuentra el haba | Willkommen, {0}! Knabber den Kuchen, verkaufe am Nest, finde die Bohne
Son coupé | Sound off | Sonido apagado | Ton aus
Son activé | Sound on | Sonido activado | Ton an
Ramasser la fève | Pick up the charm | Recoger el haba | Bohne aufheben
Au nid : {0} m | To the nest: {0} m | Al nido: {0} m | Zum Nest: {0} m
Fève signalée · {0} m | Charm spotted · {0} m | Haba localizada · {0} m | Bohne entdeckt · {0} m
Rapporte la fève à la fourmilière ! | Bring the charm back to the anthill! | ¡Lleva el haba al hormiguero! | Bring die Bohne zum Ameisenhaufen!
Amande entière : +{0} | Whole almond: +{0} | Almendra entera: +{0} | Ganze Mandel: +{0}
Sac plein ! Va vendre à la fourmilière | Bag full! Go sell at the anthill | ¡Mochila llena! Ve a vender al hormiguero | Rucksack voll! Ab zum Verkaufen am Ameisenhaufen
Une ouvrière a déterré la fève ! | A worker dug up the charm! | ¡Una obrera ha desenterrado el haba! | Eine Arbeiterin hat die Bohne ausgegraben!
Une grue a déterré la fève ! | A crane dug up the charm! | ¡Una grúa ha desenterrado el haba! | Ein Kran hat die Bohne ausgegraben!
Tu as déterré la fève ! | You dug up the charm! | ¡Has desenterrado el haba! | Du hast die Bohne ausgegraben!
Ramasse-la (E) et rapporte-la au nid | Pick it up (E) and bring it back to the nest | Recógela (E) y llévala al nido | Heb sie auf (E) und bring sie zum Nest
Va la ramasser (E) et rapporte-la au nid | Go pick it up (E) and bring it back to the nest | Ve a recogerla (E) y llévala al nido | Heb sie auf (E) und bring sie zum Nest
Tu portes la fève ! Rapporte-la à la fourmilière | You're carrying the charm! Bring it back to the anthill | ¡Llevas el haba! Llévala al hormiguero | Du trägst die Bohne! Bring sie zum Ameisenhaufen
Fève n°{0} trouvée ! | Charm #{0} found! | ¡Haba n.º {0} encontrada! | Bohne Nr. {0} gefunden!
une couronne pour la colonie | a crown for the colony | una corona para la colonia | eine Krone für die Kolonie
Nouveau gâteau débloqué : {0} | New cake unlocked: {0} | Nuevo pastel desbloqueado: {0} | Neuer Kuchen freigeschaltet: {0}
Trophée : {0} ! | Trophy: {0}! | ¡Trofeo: {0}! | Trophäe: {0}!
Gâteau {0} mangé à 100 % · +10 % sur tous les gains (total +{1} %) | Cake {0} eaten 100% · +10% on all earnings (total +{1}%) | Pastel {0} comido al 100 % · +10 % en todas las ganancias (total +{1} %) | Kuchen {0} zu 100 % gegessen · +10 % auf alle Einnahmen (insgesamt +{1} %)
Gâteau {0} : déjà à moitié mangé, ses ouvrières sont ENRAGÉES ! Elles l'attaquent par le dessus jusqu'à la dernière miette. | Cake {0}: half eaten already, its workers are ENRAGED! They attack it from the top down to the last crumb. | Pastel {0}: ya medio comido, ¡sus obreras están FURIOSAS! Lo atacan por arriba hasta la última miga. | Kuchen {0}: schon halb aufgegessen, seine Arbeiterinnen sind WÜTEND! Sie greifen ihn von oben an bis zum letzten Krümel.
Les six fèves sont à toi ! | All six charms are yours! | ¡Las seis habas son tuyas! | Alle sechs Bohnen gehören dir!
Ça s'effondre ! | It's collapsing! | ¡Se derrumba! | Es stürzt ein!
Mange par le dessus, ou garde des piliers | Eat from the top, or leave pillars | Come por arriba o deja pilares | Iss von oben oder lass Säulen stehen
Écrasée par un éboulis ! -{0} miettes | Crushed by a cave-in! -{0} crumbs | ¡Aplastada por un derrumbe! -{0} migas | Von einem Einsturz erwischt! -{0} Krümel
Une ouvrière a trouvé la fève ! | A worker found the charm! | ¡Una obrera ha encontrado el haba! | Eine Arbeiterin hat die Bohne gefunden!
Gâteau {0} : suis le halo doré et déterre-la | Cake {0}: follow the golden glow and dig it up | Pastel {0}: sigue el halo dorado y desentiérrala | Kuchen {0}: Folge dem goldenen Schein und grab sie aus
{0} au stock | {0} stored | {0} al almacén | {0} eingelagert
Achat : {0} | Bought: {0} | Compra: {0} | Gekauft: {0}

# ── Radiographie ──
Radiographie coupée | X-ray off | Rayos X desactivados | Röntgen aus
Radiographie : galeries | X-ray: tunnels | Rayos X: galerías | Röntgen: Gänge
Radiographie : fourmis | X-ray: ants | Rayos X: hormigas | Röntgen: Ameisen
Radiographie : galeries et fourmis | X-ray: tunnels and ants | Rayos X: galerías y hormigas | Röntgen: Gänge und Ameisen

# ── Décor ──
Fourmilière | Anthill | Hormiguero | Ameisenhaufen
×{0} par miette | ×{0} per crumb | ×{0} por miga | ×{0} pro Krümel
Rapporte la fève n°{0} | Bring back charm #{0} | Trae el haba n.º {0} | Bring Bohne Nr. {0} zurück
Fève trouvée · tout croqué ! | Charm found · all eaten! | Haba encontrada · ¡comido entero! | Bohne gefunden · alles aufgegessen!
Fève trouvée ! | Charm found! | ¡Haba encontrada! | Bohne gefunden!
Fève à trouver | Charm to find | Haba por encontrar | Bohne versteckt
# ── Version 2.1 : araignées, objectifs, gelée royale, coop ──
Tu as quitté la partie | You left the game | Has salido de la partida | Du hast das Spiel verlassen
Pique-nique n°{0} | Picnic #{0} | Pícnic n.º {0} | Picknick Nr. {0}
+{0} gelée royale | +{0} royal jelly | +{0} jalea real | +{0} Gelée royale
{0} arrive ! | {0} is here! | ¡Llega {0}! | {0} ist da!
{0} est partie | {0} has left | {0} se ha ido | {0} ist gegangen
Nouveau pique-nique | New picnic | Nuevo pícnic | Neues Picknick
On remet la nappe ! | The blanket is laid again! | ¡Ponemos el mantel otra vez! | Die Decke wird neu ausgebreitet!
Bienvenue dans la colonie ! | Welcome to the colony! | ¡Bienvenida a la colonia! | Willkommen in der Kolonie!
Vous partagez les pièces, les gâteaux et les ennuis | You share the coins, the cakes and the trouble | Compartís las monedas, los pasteles y los líos | Ihr teilt Münzen, Kuchen und Ärger
Arracher la toile | Tear off the web | Arrancar la telaraña | Netz abreißen
L’hôte ne répond plus… | The host is not responding… | El anfitrión no responde… | Der Host antwortet nicht …
Impossible de joindre le service de mise en relation. Vérifie ta connexion. | Could not reach the matchmaking service. Check your connection. | No se puede contactar con el servicio de conexión. Revisa tu conexión. | Der Vermittlungsdienst ist nicht erreichbar. Prüfe deine Verbindung.
Aucune partie avec ce code. Vérifie-le avec ton hôte. | No game with this code. Check it with your host. | No hay partida con ese código. Compruébalo con tu anfitrión. | Kein Spiel mit diesem Code. Frag deinen Host.
Cette colonie est complète (4 fourmis maximum). | This colony is full (4 ants at most). | Esta colonia está completa (4 hormigas como máximo). | Diese Kolonie ist voll (höchstens 4 Ameisen).
Vos jeux n’ont pas la même version : rechargez la page tous les deux. | Your games are not the same version: both of you should reload the page. | Vuestros juegos no tienen la misma versión: recargad ambos la página. | Eure Spiele haben verschiedene Versionen: Ladet beide die Seite neu.
Connexion perdue avec l’hôte. | Lost connection to the host. | Conexión perdida con el anfitrión. | Verbindung zum Host verloren.
L’hôte a terminé la partie. | The host ended the game. | El anfitrión ha terminado la partida. | Der Host hat das Spiel beendet.
La fève est déterrée ! | The charm is dug up! | ¡El haba está desenterrada! | Die Bohne ist ausgegraben!
Une amie porte la fève : escorte-la ! | A friend carries the charm: escort her! | Una amiga lleva el haba: ¡escóltala! | Eine Freundin trägt die Bohne: Begleite sie!
Des araignées ont senti le sucre… Recrute des guerrières à la boutique ! | Spiders have smelled the sugar… Recruit warriors in the shop! | Las arañas han olido el azúcar… ¡Recluta guerreras en la tienda! | Spinnen haben den Zucker gerochen … Rekrutiere Kriegerinnen im Laden!
La colonie est royale… mais tout ce sucre a réveillé quelque chose. | The colony is royal… but all this sugar has woken something up. | La colonia es real… pero tanto azúcar ha despertado algo. | Die Kolonie ist königlich … aber all der Zucker hat etwas geweckt.
Des araignées approchent ! | Spiders are coming! | ¡Se acercan arañas! | Spinnen kommen!
Guerrières, à vos postes ! | Warriors, to your posts! | ¡Guerreras, a vuestros puestos! | Kriegerinnen, auf eure Posten!
Défends le nid à coups de mandibules | Defend the nest with your mandibles | Defiende el nido a mandibulazos | Verteidige das Nest mit deinen Mandibeln
Au voleur ! | Stop, thief! | ¡Al ladrón! | Haltet den Dieb!
Rattrape l’araignée avant qu’elle ne quitte la nappe : elle rendra tout | Catch the spider before it leaves the blanket: it will give everything back | Atrapa a la araña antes de que deje el mantel: lo devolverá todo | Fang die Spinne, bevor sie die Decke verlässt: Sie gibt alles zurück
Une araignée s’est enfuie avec {0} pièces | A spider got away with {0} coins | Una araña ha huido con {0} monedas | Eine Spinne ist mit {0} Münzen entkommen
Butin repris : +{0} | Loot recovered: +{0} | Botín recuperado: +{0} | Beute zurück: +{0}
Machine engluée ! Approche-toi et appuie sur {0} pour arracher la toile | Machine webbed! Get close and press {0} to tear off the web | ¡Máquina enredada! Acércate y pulsa {0} para arrancar la telaraña | Maschine eingesponnen! Geh hin und drück {0}, um das Netz abzureißen
Assommée ! | Knocked out! | ¡Noqueada! | K. o.!
Tes sœurs te ramènent au nid. La moitié du sac est perdue | Your sisters carry you back to the nest. Half your bag is lost | Tus hermanas te llevan al nido. Pierdes la mitad de la mochila | Deine Schwestern tragen dich ins Nest. Der halbe Rucksack ist weg
Le ciel s’assombrit… | The sky darkens… | El cielo se oscurece… | Der Himmel verdunkelt sich …
Arachna, la Veuve du pique-nique, arrive dans {0} s. Rassemble tes troupes ! | Arachna, the Picnic Widow, arrives in {0} s. Gather your troops! | Arachna, la Viuda del pícnic, llega en {0} s. ¡Reúne a tus tropas! | Arachna, die Picknick-Witwe, kommt in {0} s. Sammle deine Truppen!
Elle sort de sa grotte ! | She is leaving her cave! | ¡Sale de su cueva! | Sie kommt aus ihrer Höhle!
La grotte d’Arachna | Arachna’s cave | La cueva de Arachna | Arachnas Höhle
la Veuve du pique-nique | the Picnic Widow | la Viuda del pícnic | die Picknick-Witwe
Arachna appelle sa portée ! | Arachna calls her brood! | ¡Arachna llama a sus crías! | Arachna ruft ihre Brut!
Elle va frapper le sol : éloigne-toi, ou saute au bon moment ! | She is about to slam the ground: back off, or jump at the right time! | Va a golpear el suelo: ¡aléjate o salta en el momento justo! | Sie stampft gleich auf: Weg da, oder spring im richtigen Moment!
Elle va charger : sors du couloir rouge ! | She is about to charge: get out of the red lane! | Va a embestir: ¡sal del pasillo rojo! | Sie stürmt gleich los: Raus aus der roten Bahn!
Elle crache ses toiles : évite les cibles rouges ! | She is spitting webs: avoid the red targets! | Escupe telarañas: ¡evita las dianas rojas! | Sie spuckt Netze: Meide die roten Ziele!
Elle s’est cognée ! C’est le moment de mordre | She hit her head! Now is the time to bite | ¡Se ha golpeado! Es el momento de morder | Sie hat sich gestoßen! Jetzt zubeißen
Succès | Achievement | Logro | Erfolg
Défi du jour réussi | Daily challenge complete | Reto diario superado | Tagesaufgabe geschafft
{0} jour d’affilée | {0} day in a row | {0} día seguido | {0} Tag in Folge
{0} jours d’affilée | {0} days in a row | {0} días seguidos | {0} Tage in Folge
Gelée royale offerte | Free royal jelly | Jalea real de regalo | Gelée royale geschenkt
Une coccinelle dorée ! Attrape-la avant qu’elle ne s’envole | A golden ladybug! Catch it before it flies away | ¡Una mariquita dorada! Atrápala antes de que se vaya volando | Ein goldener Marienkäfer! Fang ihn, bevor er wegfliegt
Frénésie ! | Frenzy! | ¡Frenesí! | Rausch!
Trouvaille rare | Rare find | Hallazgo raro | Seltener Fund
Gelée royale | Royal jelly | Jalea real | Gelée royale
Objectif | Goal | Objetivo | Ziel
Objectifs | Goals | Objetivos | Ziele
Coop | Co-op | Cooperativo | Koop
Défendre le nid | Defend the nest | Defender el nido | Das Nest verteidigen
Guerrières : {0} → {1} | Warriors: {0} → {1} | Guerreras: {0} → {1} | Kriegerinnen: {0} → {1}
Force ×{0} → ×{1} · vie {2} → {3} | Strength ×{0} → ×{1} · health {2} → {3} | Fuerza ×{0} → ×{1} · vida {2} → {3} | Kraft ×{0} → ×{1} · Leben {2} → {3}
Pendant ton absence | While you were away | Durante tu ausencia | Während du weg warst
Objectif {0} / {1} | Goal {0} / {1} | Objetivo {0} / {1} | Ziel {0} / {1}
Tous les objectifs sont remplis. La colonie te doit une statue en sucre. | Every goal is done. The colony owes you a sugar statue. | Todos los objetivos cumplidos. La colonia te debe una estatua de azúcar. | Alle Ziele sind erreicht. Die Kolonie schuldet dir eine Zuckerstatue.
Défis du jour | Daily challenges | Retos del día | Tagesaufgaben
{0} de suite · chaque défi rapporte 1 gelée royale, de nouveaux défis arrivent à minuit | {0} in a row · each challenge earns 1 royal jelly, new ones arrive at midnight | {0} de racha · cada reto da 1 jalea real, a medianoche llegan otros nuevos | {0} in Folge · jede Aufgabe bringt 1 Gelée royale, um Mitternacht gibt es neue
{0} jour | {0} day | {0} día | {0} Tag
{0} jours | {0} days | {0} días | {0} Tage
Succès · {0} / {1} · +{0} % sur tous les gains | Achievements · {0} / {1} · +{0}% on all earnings | Logros · {0} / {1} · +{0} % en todas las ganancias | Erfolge · {0} / {1} · +{0} % auf alle Einnahmen
Gelée royale : {0} | Royal jelly: {0} | Jalea real: {0} | Gelée royale: {0}
Elle paie des bonus gardés pour toujours. On en gagne avec les pique-niques, les défis du jour et les coccinelles dorées. | It pays for bonuses you keep forever. Earn it with picnics, daily challenges and golden ladybugs. | Paga bonificaciones que conservas para siempre. Se gana con los pícnics, los retos del día y las mariquitas doradas. | Damit kaufst du Boni, die für immer bleiben. Du bekommst sie durch Picknicks, Tagesaufgaben und goldene Marienkäfer.
Trouve les six fèves et bats Arachna : tu pourras alors étaler une nouvelle nappe. Les gâteaux reviennent entiers, tout vaut 2,5 fois plus cher, et chaque pique-nique a son humeur. | Find the six charms and beat Arachna: then you can lay a new blanket. The cakes come back whole, everything is worth 2.5 times more, and every picnic has its own mood. | Encuentra las seis habas y vence a Arachna: entonces podrás poner un mantel nuevo. Los pasteles vuelven enteros, todo vale 2,5 veces más y cada pícnic tiene su propio ambiente. | Finde die sechs Bohnen und besiege Arachna: Dann kannst du eine neue Decke ausbreiten. Die Kuchen sind wieder ganz, alles ist 2,5-mal so viel wert, und jedes Picknick hat seine eigene Stimmung.
Seul l’hôte peut lancer un nouveau pique-nique. | Only the host can start a new picnic. | Solo el anfitrión puede empezar un nuevo pícnic. | Nur der Host kann ein neues Picknick starten.
Choisis l’humeur du prochain pique-nique. Tu repars de zéro (pièces, boutique, bâtiments), mais tu gardes la gelée, ses bonus et tes succès, et tous les gains sont multipliés par 2,5. | Choose the mood of the next picnic. You start from scratch (coins, shop, buildings), but you keep the jelly, its bonuses and your achievements, and all earnings are multiplied by 2.5. | Elige el ambiente del próximo pícnic. Empiezas de cero (monedas, tienda, edificios), pero conservas la jalea, sus bonificaciones y tus logros, y todas las ganancias se multiplican por 2,5. | Wähle die Stimmung des nächsten Picknicks. Du fängst von vorn an (Münzen, Laden, Gebäude), behältst aber das Gelée, seine Boni und deine Erfolge, und alle Einnahmen werden mit 2,5 multipliziert.
Sûr ? On remballe tout ! | Sure? We pack everything up! | ¿Seguro? ¡Lo recogemos todo! | Sicher? Alles wird eingepackt!
Étaler la nappe | Lay the blanket | Poner el mantel | Decke ausbreiten
Tes bonus actifs | Your active bonuses | Tus bonificaciones activas | Deine aktiven Boni
Aucun pour l’instant : achète un bonus permanent plus bas, ou termine un pique-nique. | None yet: buy a permanent bonus below, or finish a picnic. | Ninguna por ahora: compra una bonificación permanente más abajo o termina un pícnic. | Noch keine: Kauf unten einen dauerhaften Bonus oder beende ein Picknick.
Bonus | Bonuses | Bonus | Boni
Tous les gains : +{0} % | All earnings: +{0}% | Todas las ganancias: +{0} % | Alle Einnahmen: +{0} %
Tous les gains : ×{0} | All earnings: ×{0} | Todas las ganancias: ×{0} | Alle Einnahmen: ×{0}
Morsure et sac : +{0} % · combat : +{1} % | Bite and bag: +{0}% · combat: +{1}% | Mordisco y mochila: +{0} % · combate: +{1} % | Biss und Rucksack: +{0} % · Kampf: +{1} %
Vitesse et force des ouvrières : +{0} % | Worker speed and strength: +{0}% | Velocidad y fuerza de las obreras: +{0} % | Tempo und Kraft der Arbeiterinnen: +{0} %
Vie et force des guerrières : +{0} % | Warrior health and strength: +{0}% | Vida y fuerza de las guerreras: +{0} % | Leben und Kraft der Kriegerinnen: +{0} %
Au départ : {0} pièces | At the start: {0} coins | Al empezar: {0} monedas | Zu Beginn: {0} Münzen
Au départ : {0} ouvrières | At the start: {0} workers | Al empezar: {0} obreras | Zu Beginn: {0} Arbeiterinnen
Au départ : {0} | At the start: {0} | Al empezar: {0} | Zu Beginn: {0}
Pépites et amandes : +{0} % | Nuggets and almonds: +{0}% | Pepitas y almendras: +{0} % | Nuggets und Mandeln: +{0} %
Pendant ton absence : +{0} % de rendement, +{1} h | While you’re away: +{0}% output, +{1} h | En tu ausencia: +{0} % de rendimiento, +{1} h | Während deiner Abwesenheit: +{0} % Ertrag, +{1} Std.
{0} pique-nique terminé | {0} picnic finished | {0} pícnic terminado | {0} Picknick beendet
{0} pique-niques terminés | {0} picnics finished | {0} pícnics terminados | {0} Picknicks beendet
pour toujours | forever | para siempre | für immer
ce pique-nique seulement | this picnic only | solo este pícnic | nur dieses Picknick
Succès obtenus : {0} | Achievements earned: {0} | Logros conseguidos: {0} | Erreichte Erfolge: {0}
Bonus permanents | Permanent bonuses | Bonificaciones permanentes | Dauerhafte Boni
Merci les filles ! | Thanks, girls! | ¡Gracias, chicas! | Danke, Mädels!
Tes ouvrières ont continué au ralenti pendant {0}. | Your workers kept going at a slow pace for {0}. | Tus obreras han seguido a ritmo lento durante {0}. | Deine Arbeiterinnen haben {0} lang gemächlich weitergemacht.
{0} h {1} min | {0} h {1} min | {0} h {1} min | {0} Std. {1} Min.
Les réserves étaient pleines : le bonus « L’équipe de nuit » en prolonge la durée. | The stores were full: the “Night shift” bonus makes them last longer. | Las reservas estaban llenas: la bonificación «El turno de noche» alarga su duración. | Die Vorräte waren voll: Der Bonus „Die Nachtschicht“ verlängert die Dauer.
bonus ×{0} | bonus ×{0} | bonificación ×{0} | Bonus ×{0}
ramasser la fève · parler (gestionnaire, bourdon) · arracher une toile | pick up the charm · talk (manager, bumblebee) · tear off a web | recoger el haba · hablar (gestora, abejorro) · arrancar una telaraña | Bohne aufheben · sprechen (Verwalterin, Hummel) · Netz abreißen
1 · 2 à 9 · 0 | 1 · 2 to 9 · 0 | 1 · 2 a 9 · 0 | 1 · 2 bis 9 · 0
Les araignées | Spiders | Las arañas | Die Spinnen
Dès le deuxième gâteau, des araignées attaquent le nid : voleuses de pièces, tisseuses qui engluent tes machines, et grosses brutes. | From the second cake on, spiders attack the nest: coin thieves, weavers that web your machines, and big brutes. | A partir del segundo pastel, las arañas atacan el nido: ladronas de monedas, tejedoras que enredan tus máquinas y grandes brutas. | Ab dem zweiten Kuchen greifen Spinnen das Nest an: Münzdiebinnen, Weberinnen, die deine Maschinen einspinnen, und dicke Brocken.
Approche-toi et maintiens le clic pour mordre. Tes guerrières et tes canons à chantilly font le reste. | Get close and hold the click to bite. Your warriors and whipped cream cannons do the rest. | Acércate y mantén el clic para morder. Tus guerreras y tus cañones de nata hacen el resto. | Geh nah ran und halte die Maustaste, um zu beißen. Deine Kriegerinnen und Sahnekanonen erledigen den Rest.
Une voleuse abattue avant de quitter la nappe rend tout son butin. | A thief beaten before leaving the blanket gives back all her loot. | Una ladrona vencida antes de dejar el mantel devuelve todo el botín. | Eine Diebin, die du auf der Decke besiegst, gibt ihre ganze Beute zurück.
Quand les six fèves sont trouvées, Arachna descend. Fuis les zones rouges, saute quand elle frappe le sol, et mords-la quand elle s’essouffle. | When the six charms are found, Arachna comes down. Flee the red zones, jump when she slams the ground, and bite her when she is out of breath. | Cuando se encuentran las seis habas, baja Arachna. Huye de las zonas rojas, salta cuando golpee el suelo y muérdela cuando se quede sin aliento. | Sind alle sechs Bohnen gefunden, kommt Arachna herab. Meide die roten Zonen, spring, wenn sie aufstampft, und beiß zu, wenn sie außer Atem ist.
Les éboulements éparpillent des morceaux de gâteau : passe dessus pour les ramasser. | Cave-ins scatter chunks of cake: walk over them to pick them up. | Los derrumbes esparcen trozos de pastel: pasa por encima para recogerlos. | Einstürze verstreuen Kuchenstücke: Lauf darüber, um sie aufzusammeln.
Une coccinelle dorée passe de temps en temps. Touche-la : pièces, frénésie ou gelée royale. | A golden ladybug flies by from time to time. Touch it: coins, frenzy or royal jelly. | De vez en cuando pasa una mariquita dorada. Tócala: monedas, frenesí o jalea real. | Ab und zu fliegt ein goldener Marienkäfer vorbei. Berühr ihn: Münzen, Rausch oder Gelée royale.
Jouer à plusieurs | Play together | Jugar juntos | Zusammen spielen
Copié ! | Copied! | ¡Copiado! | Kopiert!
Code de ta colonie | Your colony’s code | Código de tu colonia | Code deiner Kolonie
Copier le code | Copy the code | Copiar el código | Code kopieren
Copier le lien | Copy the link | Copiar el enlace | Link kopieren
toi | you | tú | du
hôte | host | anfitrión | Host
ou | or | o | oder
Rejoindre | Join | Unirse | Beitreten
Tu joues dans la colonie de ton hôte. Ta propre partie t’attend, intacte. | You are playing in your host’s colony. Your own game is waiting, untouched. | Juegas en la colonia de tu anfitrión. Tu propia partida te espera, intacta. | Du spielst in der Kolonie deines Hosts. Dein eigenes Spiel wartet unverändert auf dich.
Donne ce code à tes amis (3 au maximum). Ils arrivent quand ils veulent, même en plein raid. Garde cet onglet au premier plan : c’est lui qui fait tourner la partie. | Give this code to your friends (3 at most). They can join anytime, even mid-raid. Keep this tab in front: it is the one running the game. | Dale este código a tus amigos (3 como máximo). Pueden entrar cuando quieran, incluso en pleno asalto. Mantén esta pestaña en primer plano: es la que hace funcionar la partida. | Gib diesen Code deinen Freunden (höchstens 3). Sie können jederzeit dazukommen, sogar mitten im Überfall. Lass diesen Tab im Vordergrund: Er hält das Spiel am Laufen.
Retour au jeu | Back to the game | Volver al juego | Zurück zum Spiel
Quitter cette colonie | Leave this colony | Dejar esta colonia | Diese Kolonie verlassen
Fermer la colonie aux invités | Close the colony to guests | Cerrar la colonia a invitados | Kolonie für Gäste schließen
Code de la colonie | Colony code | Código de la colonia | Code der Kolonie
Connexion… | Connecting… | Conectando… | Verbinde …
Inviter dans ma partie | Invite to my game | Invitar a mi partida | In mein Spiel einladen
Jusqu’à 4 fourmis dans la même colonie : mêmes gâteaux, même usine, mêmes araignées. | Up to 4 ants in the same colony: same cakes, same factory, same spiders. | Hasta 4 hormigas en la misma colonia: mismos pasteles, misma fábrica, mismas arañas. | Bis zu 4 Ameisen in derselben Kolonie: dieselben Kuchen, dieselbe Fabrik, dieselben Spinnen.
Les joueurs sont reliés directement entre eux : chacun peut donc voir l’adresse IP des autres. Un service public (PeerJS) sert à se trouver avec le code. Joue avec des gens que tu connais. | Players are connected directly to each other, so everyone can see the others’ IP address. A public service (PeerJS) is used to find each other with the code. Play with people you know. | Los jugadores se conectan directamente entre sí: cada uno puede ver la dirección IP de los demás. Un servicio público (PeerJS) sirve para encontrarse con el código. Juega con gente que conozcas. | Die Spieler sind direkt miteinander verbunden: Jeder kann also die IP-Adresse der anderen sehen. Ein öffentlicher Dienst (PeerJS) hilft, sich über den Code zu finden. Spiel mit Leuten, die du kennst.
À plusieurs | Together | Juntos | Gemeinsam
Un nouveau pique-nique | A new picnic | Un nuevo pícnic | Ein neues Picknick
Le festin est sauvé ! | The feast is saved! | ¡El festín está a salvo! | Das Festmahl ist gerettet!
Arachna a détalé sans demander son reste. Ce soir, toute la colonie dîne sur la nappe, et la reine a retrouvé ses six fèves. | Arachna ran off without looking back. Tonight the whole colony dines on the blanket, and the queen has her six charms again. | Arachna ha huido sin mirar atrás. Esta noche toda la colonia cena sobre el mantel y la reina ha recuperado sus seis habas. | Arachna ist Hals über Kopf geflohen. Heute Abend speist die ganze Kolonie auf der Decke, und die Königin hat ihre sechs Bohnen wieder.
pour la vaincre | to beat her | para vencerla | bis zum Sieg
miettes croquées | crumbs eaten | migas comidas | Krümel geknabbert
araignées battues | spiders beaten | arañas vencidas | Spinnen besiegt
bâtiments | buildings | edificios | Gebäude
gâteaux finis | cakes finished | pasteles acabados | Kuchen aufgegessen
pièces gagnées | coins earned | monedas ganadas | Münzen verdient
Et maintenant ? Étale une nouvelle nappe : gâteaux entiers, gains ×2,5, une humeur différente à chaque fois et une Arachna vexée. Ou reste ici finir les miettes. | What now? Lay a new blanket: whole cakes, earnings ×2.5, a different mood every time and a very offended Arachna. Or stay here and finish the crumbs. | ¿Y ahora? Pon un mantel nuevo: pasteles enteros, ganancias ×2,5, un ambiente distinto cada vez y una Arachna ofendida. O quédate aquí a acabar las migas. | Und jetzt? Breite eine neue Decke aus: ganze Kuchen, Einnahmen ×2,5, jedes Mal eine andere Stimmung und eine beleidigte Arachna. Oder bleib hier und iss die Krümel auf.
Rester encore un peu | Stay a little longer | Quedarse un poco más | Noch ein wenig bleiben
Réussi ! | Done! | ¡Hecho! | Geschafft!
Essoufflée : mords-la ! | Out of breath: bite her! | Sin aliento: ¡muérdela! | Außer Atem: Beiß zu!
Elle va frapper ! | She is about to slam! | ¡Va a golpear! | Sie stampft gleich!
Elle va charger ! | She is about to charge! | ¡Va a embestir! | Sie stürmt gleich los!
Elle va cracher ! | She is about to spit! | ¡Va a escupir! | Sie spuckt gleich!
Elle arrive dans {0} s | She arrives in {0} s | Llega en {0} s | Sie kommt in {0} s
Raid dans {0} s | Raid in {0} s | Asalto en {0} s | Überfall in {0} s
{0} araignée | {0} spider | {0} araña | {0} Spinne
{0} araignées | {0} spiders | {0} arañas | {0} Spinnen
Palais royal | Royal palace | Palacio real | Königspalast
+20 % sur tous les gains | +20% on all earnings | +20 % en todas las ganancias | +20 % auf alle Einnahmen
Mandibules de famille | Family mandibles | Mandíbulas de familia | Familienmandibeln
+25 % de morsure et de sac, +15 % en combat | +25% bite and bag, +15% in combat | +25 % de mordisco y mochila, +15 % en combate | +25 % Biss und Rucksack, +15 % im Kampf
Élevées à la gelée | Raised on jelly | Criadas con jalea | Mit Gelée großgezogen
Ouvrières +10 % plus rapides et plus fortes | Workers 10% faster and stronger | Obreras un 10 % más rápidas y fuertes | Arbeiterinnen 10 % schneller und stärker
Sang de guerrière | Warrior blood | Sangre de guerrera | Kriegerinnenblut
Guerrières +20 % de vie et de force | Warriors +20% health and strength | Guerreras +20 % de vida y fuerza | Kriegerinnen +20 % Leben und Kraft
Héritage | Inheritance | Herencia | Erbe
Chaque pique-nique commence avec un trésor de pièces | Each picnic starts with a treasure of coins | Cada pícnic empieza con un tesoro de monedas | Jedes Picknick beginnt mit einem Münzschatz
Vieilles amies | Old friends | Viejas amigas | Alte Freundinnen
Chaque pique-nique commence avec 2 ouvrières de plus | Each picnic starts with 2 more workers | Cada pícnic empieza con 2 obreras más | Jedes Picknick beginnt mit 2 Arbeiterinnen mehr
Mémoire des plans | Blueprint memory | Memoria de planos | Baupläne im Kopf
Commence avec Ingénierie, puis Compacteur, Four, Décorateur | Start with Engineering, then Compactor, Oven, Decorator | Empieza con Ingeniería, luego Compactadora, Horno, Decoradora | Beginne mit Ingenieurwesen, dann Verdichter, Ofen, Verzierer
Flair | Keen nose | Olfato | Spürnase
Pépites et amandes +50 % plus fréquentes | Chips and almonds 50% more often | Pepitas y almendras un 50 % más frecuentes | Schokostückchen und Mandeln 50 % häufiger
L'équipe de nuit | Night shift | El turno de noche | Die Nachtschicht
Pendant ton absence : +10 % de rendement et +2 h | While you are away: +10% output and +2 h | Durante tu ausencia: +10 % de rendimiento y +2 h | Während du weg bist: +10 % Ertrag und +2 Std.
Pluie de pépites | Chocolate chip rain | Lluvia de pepitas | Schokoregen
Pépites et amandes ×5, mais tout se vend 20 % moins cher | Chips and almonds ×5, but everything sells for 20% less | Pepitas y almendras ×5, pero todo se vende un 20 % más barato | Schokostückchen und Mandeln ×5, aber alles bringt 20 % weniger
Grand vent | Strong wind | Viento fuerte | Starker Wind
Ouvrières et tapis +40 % plus rapides, raids deux fois plus fréquents | Workers and belts 40% faster, raids twice as frequent | Obreras y cintas un 40 % más rápidas, asaltos el doble de frecuentes | Arbeiterinnen und Bänder 40 % schneller, Überfälle doppelt so häufig
Pâte moelleuse | Soft batter | Masa esponjosa | Fluffiger Teig
Morsures ×2, éboulements sans perte. Ouvrières : charge −20 % | Bites ×2, cave-ins lose nothing. Workers: load −20% | Mordiscos ×2, derrumbes sin pérdidas. Obreras: carga −20 % | Bisse ×2, Einstürze ohne Verlust. Arbeiterinnen: Traglast −20 %
Concours de pâtisserie | Baking contest | Concurso de repostería | Backwettbewerb
Usines deux fois plus rapides, mais tout se vend 15 % moins cher | Factories twice as fast, but everything sells for 15% less | Fábricas el doble de rápidas, pero todo se vende un 15 % más barato | Fabriken doppelt so schnell, aber alles bringt 15 % weniger
La nuée | The swarm | La plaga | Der Schwarm
Raids trois fois plus fréquents, butin ×5 | Raids three times as frequent, loot ×5 | Asaltos el triple de frecuentes, botín ×5 | Überfälle dreimal so häufig, Beute ×5
Fourmi géante | Giant ant | Hormiga gigante | Riesenameise
Toi : morsure ×2, sac ×3, vitesse +25 %. Ouvrières : charge −40 % | You: bite ×2, bag ×3, speed +25%. Workers: load −40% | Tú: mordisco ×2, mochila ×3, velocidad +25 %. Obreras: carga −40 % | Du: Biss ×2, Rucksack ×3, Tempo +25 %. Arbeiterinnen: Traglast −40 %
Bonne étoile | Lucky star | Buena estrella | Glücksstern
Coccinelles dorées trois fois plus fréquentes, tout se vend 10 % plus cher | Golden ladybugs three times as frequent, everything sells for 10% more | Mariquitas doradas el triple de frecuentes, todo se vende un 10 % más caro | Goldene Marienkäfer dreimal so häufig, alles bringt 10 % mehr
Croque des miettes du gâteau | Munch some cake crumbs | Muerde unas migas del pastel | Knabbere ein paar Kuchenkrümel
Rapporte ton sac à la fourmilière | Bring your bag back to the anthill | Lleva tu mochila al hormiguero | Bring deinen Rucksack zum Ameisenhaufen
Achète un sac à dos plus grand (B) | Buy a bigger backpack (B) | Compra una mochila más grande (B) | Kauf einen größeren Rucksack (B)
Affûte tes mandibules | Sharpen your mandibles | Afila tus mandíbulas | Schärfe deine Mandibeln
Recrute ta première ouvrière | Recruit your first worker | Recluta a tu primera obrera | Rekrutiere deine erste Arbeiterin
Réunis une petite équipe d’ouvrières | Gather a small team of workers | Reúne un pequeño equipo de obreras | Stell ein kleines Arbeiterinnen-Team auf
Découvre l'ingénierie fourmi | Discover ant engineering | Descubre la ingeniería hormiga | Entdecke das Ameisen-Ingenieurwesen
Pose une grue au bord du gâteau | Place a crane beside the cake | Coloca una grúa al borde del pastel | Stell einen Kran an den Kuchenrand
Alimente-la avec une roue à fourmi | Power it with an ant wheel | Aliméntala con una rueda de hormiga | Versorge ihn mit einem Ameisenrad
Livre des miettes au nid par tapis roulant | Deliver crumbs to the nest by conveyor belt | Lleva migas al nido por cinta transportadora | Liefere Krümel per Förderband ins Nest
Construis un compacteur | Build a compactor | Construye una compactadora | Bau einen Verdichter
Déterre la fève et rapporte-la au nid | Dig up the charm and bring it to the nest | Desentierra el haba y llévala al nido | Grab die Bohne aus und bring sie ins Nest
Recrute une guerrière : des araignées rôdent | Recruit a warrior: spiders are lurking | Recluta a una guerrera: hay arañas al acecho | Rekrutiere eine Kriegerin: Spinnen lauern
Repousse un raid d’araignées | Fend off a spider raid | Rechaza un asalto de arañas | Wehre einen Spinnenüberfall ab
Construis un four | Build an oven | Construye un horno | Bau einen Ofen
Trouve la fève de la Forêt-noire | Find the Black Forest charm | Encuentra el haba de la Selva Negra | Finde die Bohne der Schwarzwälder
Installe un canon à chantilly | Set up a whipped cream cannon | Instala un cañón de nata | Stell eine Sahnekanone auf
Fabrique des gâteaux royaux | Make royal cakes | Fabrica pasteles reales | Stell Königskuchen her
Trouve la troisième fève | Find the third charm | Encuentra la tercera haba | Finde die dritte Bohne
Aligne une vraie escouade de guerrières | Line up a real squad of warriors | Forma una auténtica escuadra de guerreras | Stell einen echten Kriegerinnen-Trupp auf
Mange un gâteau à 100 % | Eat a cake down to 100% | Cómete un pastel al 100 % | Iss einen Kuchen zu 100 % auf
Trouve la quatrième fève | Find the fourth charm | Encuentra la cuarta haba | Finde die vierte Bohne
Trouve la cinquième fève | Find the fifth charm | Encuentra la quinta haba | Finde die fünfte Bohne
Trouve la dernière fève | Find the last charm | Encuentra la última haba | Finde die letzte Bohne
Défends la couronne contre Arachna | Defend the crown against Arachna | Defiende la corona contra Arachna | Verteidige die Krone gegen Arachna
Première dent | First bite | Primer mordisco | Erster Biss
Croque {0} miettes toi-même | Munch {0} crumbs yourself | Muerde {0} migas tú misma | Knabbere selbst {0} Krümel
Grosse faim | Big appetite | Mucha hambre | Großer Hunger
Ogresse | Ogress | Ogresa | Nimmersatt
Chercheuse de pépites | Chip prospector | Buscadora de pepitas | Schokosucherin
Trouve {0} pépites ou amandes | Find {0} chips or almonds | Encuentra {0} pepitas o almendras | Finde {0} Schokostückchen oder Mandeln
Nez fin | Fine nose | Nariz fina | Feine Nase
Rien ne se perd | Waste not | Nada se pierde | Nichts verkommt
Ramasse {0} morceaux tombés | Pick up {0} fallen chunks | Recoge {0} trozos caídos | Sammle {0} heruntergefallene Stücke
Balayette | Little broom | Escobilla | Handfeger
Attention dessous | Look out below | Cuidado abajo | Achtung da unten
Provoque {0} éboulements | Cause {0} cave-ins | Provoca {0} derrumbes | Löse {0} Einstürze aus
Séisme | Earthquake | Terremoto | Erdbeben
Contremaître | Forewoman | Capataz | Vorarbeiterin
Pose {0} bâtiments | Place {0} buildings | Coloca {0} edificios | Stell {0} Gebäude auf
Empire industriel | Industrial empire | Imperio industrial | Industrieimperium
Pâtissière | Pastry cook | Pastelera | Konditorin
Fabrique {0} gâteaux royaux | Make {0} royal cakes | Fabrica {0} pasteles reales | Stell {0} Königskuchen her
Étoilée | Michelin ant | Con estrellas | Sterneküche
Chasseuse | Huntress | Cazadora | Jägerin
Bats {0} araignées | Beat {0} spiders | Vence a {0} arañas | Besiege {0} Spinnen
Terreur à huit pattes | Eight-legged terror | Terror de ocho patas | Achtbeiniger Schrecken
Sentinelle | Sentinel | Centinela | Wächterin
Repousse {0} raids | Fend off {0} raids | Rechaza {0} asaltos | Wehre {0} Überfälle ab
Muraille | Great wall | Muralla | Bollwerk
Porte-bonheur | Lucky find | Amuleto | Glücksbringer
Attrape {0} coccinelles dorées | Catch {0} golden ladybugs | Atrapa {0} mariquitas doradas | Fang {0} goldene Marienkäfer
Volière | Aviary | Pajarera | Voliere
Reine des fèves | Charm queen | Reina de las habas | Bohnenkönigin
Rapporte {0} fèves | Bring back {0} charms | Trae {0} habas | Bring {0} Bohnen zurück
Collier complet | Full necklace | Collar completo | Volle Kette
Assiette propre | Clean plate | Plato limpio | Leerer Teller
Mange {0} gâteaux entiers | Eat {0} whole cakes | Cómete {0} pasteles enteros | Iss {0} ganze Kuchen
Plus une miette | Not a crumb left | Ni una miga | Kein Krümel mehr
Tombeuse de veuve | Widow breaker | Vencedora de la viuda | Witwenbezwingerin
Bats Arachna {0} fois | Beat Arachna {0} times | Vence a Arachna {0} veces | Besiege Arachna {0}-mal
Ennemies jurées | Sworn enemies | Enemigas juradas | Erzfeindinnen
À plusieurs, c’est meilleur | Better together | Mejor en compañía | Gemeinsam schmeckt’s besser
Joue {0} minutes à plusieurs | Play {0} minutes together | Juega {0} minutos en compañía | Spiel {0} Minuten gemeinsam
Fidèle au poste | Always there | Siempre fiel | Immer zur Stelle
Joue {0} minutes en tout | Play {0} minutes in total | Juega {0} minutos en total | Spiel insgesamt {0} Minuten
Fais {0} achats en boutique | Make {0} purchases in the shop | Haz {0} compras en la tienda | Kauf {0}-mal im Laden ein
Joue {0} minutes | Play for {0} minutes | Juega {0} minutos | Spiel {0} Minuten
Recruter une guerrière | Recruit a warrior | Reclutar a una guerrera | Kriegerin rekrutieren
+1 guerrière | +1 warrior | +1 guerrera | +1 Kriegerin
Gâteau 2 | Cake 2 | Pastel 2 | Kuchen 2
Dressage de combat | Combat training | Entrenamiento de combate | Kampftraining
Guerrières et canons plus forts | Stronger warriors and cannons | Guerreras y cañones más fuertes | Stärkere Kriegerinnen und Kanonen
Plan : Canon à chantilly | Blueprint: Cream cannon | Plano: Cañón de nata | Bauplan: Sahnekanone
Débloque le canon à chantilly | Unlocks the cream cannon | Desbloquea el cañón de nata | Schaltet die Sahnekanone frei
Canon à chantilly | Cream cannon | Cañón de nata | Sahnekanone
Tire de la crème sur les araignées à moins de 18 cases : dégâts, et elles ralentissent (électrique, 2 × 2 cases) | Shoots cream at spiders within 18 tiles: damages and slows them (electric, 2 × 2 tiles) | Dispara nata a las arañas a menos de 18 casillas: las daña y las frena (eléctrico, 2 × 2 casillas) | Schießt Sahne auf Spinnen im Umkreis von 18 Feldern: Schaden, und sie werden langsamer (elektrisch, 2 × 2 Felder)
Engluée dans une toile | Stuck in a web | Atrapada en una telaraña | In ein Netz eingesponnen
Vise toute seule les araignées qui passent à portée. | Aims by itself at spiders within reach. | Apunta sola a las arañas que pasan a su alcance. | Zielt von selbst auf Spinnen in Reichweite.
Fait le guet | On the lookout | Al acecho | Hält Ausschau
# Version 2.3
Gâteaux | Cakes | Tartas | Kuchen
Menu | Menu | Menú | Menü
boutique · objectifs · gâteaux · gelée royale | shop · goals · cakes · royal jelly | tienda · objetivos · tartas · jalea real | Laden · Ziele · Kuchen · Gelée royale
colonie · aide · radiographie · son · jouer à plusieurs | colony · help · X-ray · sound · play together | colonia · ayuda · radiografía · sonido · jugar juntos | Kolonie · Hilfe · Röntgenblick · Ton · zusammen spielen
Une fois adopté à la boutique, le taxi bourdon t’emmène d’un gâteau à l’autre : parle à celui qui attend devant le nid ou près d’un gâteau. | Once adopted in the shop, the bumblebee taxi carries you from cake to cake: talk to the one waiting in front of the nest or near a cake. | Una vez adoptado en la tienda, el taxi abejorro te lleva de pastel en pastel: habla con el que espera delante del nido o junto a un pastel. | Einmal im Laden adoptiert, fliegt dich das Hummel-Taxi von Kuchen zu Kuchen: Sprich mit der Hummel vor dem Nest oder neben einem Kuchen.
À la boutique, garde un bouton enfoncé pour acheter en rafale. | In the shop, hold a button to keep buying. | En la tienda, mantén un botón para comprar en ráfaga. | Halte im Laden einen Knopf gedrückt, um in Serie zu kaufen.
Rapporte d’abord la fève de ce gâteau : les autres sont sous cloche | Bring back this cake’s bean first: the others are under glass | Primero trae la haba de esta tarta: las demás están bajo campana | Bring erst die Bohne dieses Kuchens zurück: Die anderen stehen unter Glas
Tu rejoins la colonie de ton amie… | Joining your friend’s colony… | Uniéndote a la colonia de tu amiga… | Du trittst der Kolonie deiner Freundin bei …
Une fève se cache dans ce gâteau. À table ! | A lucky bean hides in this cake. Dig in! | Una haba se esconde en esta tarta. ¡A comer! | In diesem Kuchen steckt eine Bohne. Guten Appetit!
La fourmilière | The anthill | El hormiguero | Der Ameisenhügel
Le gâteau | The cake | La tarta | Der Kuchen
Pose ton pouce à gauche et glisse | Put your thumb on the left and slide | Pon el pulgar a la izquierda y desliza | Leg links den Daumen auf und wische
Marche vers le gâteau | Walk to the cake | Camina hacia la tarta | Lauf zum Kuchen
Tu as assez de pièces : ouvre la boutique ({0}) | You have enough coins: open the shop ({0}) | Tienes bastantes monedas: abre la tienda ({0}) | Du hast genug Münzen: Öffne den Laden ({0})
Sac plein ! Rapporte-le à la fourmilière | Bag full! Bring it to the anthill | ¡Mochila llena! Llévala al hormiguero | Rucksack voll! Bring ihn zum Ameisenhügel
Garde Croquer enfoncé | Hold Munch | Mantén Morder pulsado | Halte Knabbern gedrückt
Garde le clic enfoncé sur le gâteau | Hold the mouse button on the cake | Mantén el clic sobre la tarta | Halte die Maustaste auf dem Kuchen
Un instant… | One moment… | Un momento… | Einen Moment …
Pas de vidéo pour le moment, réessaie plus tard | No video right now, try again later | No hay vídeo ahora, prueba más tarde | Gerade kein Video, versuch es später
Gains triplés, merci les filles ! | Earnings tripled, thank you girls! | ¡Ganancias triplicadas, gracias chicas! | Einnahmen verdreifacht, danke, Mädels!
Le goûter de la reine | The queen’s snack | La merienda de la reina | Der Imbiss der Königin
Tous les gains ×2 pendant 10 minutes | All earnings ×2 for 10 minutes | Todas las ganancias ×2 durante 10 minutos | Alle Einnahmen ×2 für 10 Minuten
Renforts ! | Reinforcements! | ¡Refuerzos! | Verstärkung!
+{0} guerrières | +{0} warriors | +{0} guerreras | +{0} Kriegerinnen
Nouveau à la boutique : {0} | New in the shop: {0} | Novedad en la tienda: {0} | Neu im Laden: {0}
Ça sent la fève ! | You can smell the bean! | ¡Huele a haba! | Es riecht nach Bohne!
Une voleuse ! | A thief! | ¡Una ladrona! | Eine Diebin!
Une araignée en veut à tes pièces : approche et garde Croquer enfoncé | A spider wants your coins: get close and hold Munch | Una araña quiere tus monedas: acércate y mantén Morder | Eine Spinne will deine Münzen: Geh ran und halte Knabbern
Une araignée en veut à tes pièces : approche et garde le clic enfoncé | A spider wants your coins: get close and hold the mouse button | Una araña quiere tus monedas: acércate y mantén el clic | Eine Spinne will deine Münzen: Geh ran und halte die Maustaste
Une araignée rôde près du nid… | A spider is prowling near the nest… | Una araña ronda cerca del nido… | Eine Spinne schleicht ums Nest …
Raid terminé : une guerrière est tombée | Raid over: one warrior fell | Fin de la incursión: ha caído una guerrera | Überfall vorbei: Eine Kriegerin ist gefallen
Raid terminé : {0} guerrières sont tombées | Raid over: {0} warriors fell | Fin de la incursión: han caído {0} guerreras | Überfall vorbei: {0} Kriegerinnen sind gefallen
Raid repoussé sans aucune perte ! | Raid repelled without a single loss! | ¡Incursión rechazada sin ninguna baja! | Überfall ohne Verluste abgewehrt!
Plus une seule guerrière ! | Not a single warrior left! | ¡No queda ni una guerrera! | Keine einzige Kriegerin mehr!
Recrutes-en à la boutique, le nid est sans défense | Recruit some in the shop, the nest is defenseless | Recluta en la tienda, el nido está indefenso | Rekrutiere welche im Laden, das Nest ist schutzlos
Une guerrière est morte au combat. Il n’en reste qu’une | A warrior died in battle. Only one is left | Una guerrera murió en combate. Solo queda una | Eine Kriegerin ist gefallen. Nur eine ist übrig
Une guerrière est morte au combat. Il en reste {0} | A warrior died in battle. {0} are left | Una guerrera murió en combate. Quedan {0} | Eine Kriegerin ist gefallen. {0} sind übrig
Tous les gains ×3 pendant {0} secondes | All earnings ×3 for {0} seconds | Todas las ganancias ×3 durante {0} segundos | Alle Einnahmen ×3 für {0} Sekunden
Infirmerie | Infirmary | Enfermería | Krankenstation
+10 % de chances de survivre à un coup fatal | +10% chance to survive a fatal blow | +10 % de probabilidad de sobrevivir a un golpe mortal | +10 % Chance, einen tödlichen Treffer zu überleben
Gâteau 3 | Cake 3 | Tarta 3 | Kuchen 3
Gâteau 4 | Cake 4 | Tarta 4 | Kuchen 4
Gâteau 5 | Cake 5 | Tarta 5 | Kuchen 5
Chantilly pimentée | Spicy whipped cream | Nata picante | Scharfe Schlagsahne
Canons plus rapides et de plus longue portée | Faster cannons with longer range | Cañones más rápidos y de mayor alcance | Schnellere Kanonen mit mehr Reichweite
Armure de sucre | Sugar armor | Armadura de azúcar | Zuckerrüstung
+1 cœur | +1 heart | +1 corazón | +1 Herz
Taxi bourdon | Bumblebee taxi | Taxi abejorro | Hummel-Taxi
Parle à un bourdon pour voler d’un gâteau à l’autre | Talk to a bumblebee to fly from cake to cake | Habla con un abejorro para volar de pastel en pastel | Sprich mit einer Hummel, um von Kuchen zu Kuchen zu fliegen
Sirop de miel | Honey syrup | Sirope de miel | Honigsirup
Coccinelles dorées plus fréquentes, frénésie plus longue | More golden ladybugs, longer frenzy | Más mariquitas doradas, frenesí más largo | Mehr goldene Marienkäfer, längerer Rausch
Gelée de croissance | Growth jelly | Jalea de crecimiento | Wachstumsgelee
Morsure et sac +50 % | Bite and bag +50% | Mordisco y mochila +50 % | Biss und Rucksack +50 %
+5 % sur tous les prix | +5% on all prices | +5 % en todos los precios | +5 % auf alle Preise
{0} % mangé · chaque miette vaut ×{1} | {0}% eaten · each crumb is worth ×{1} | {0} % comida · cada miga vale ×{1} | {0} % gegessen · jeder Krümel zählt ×{1}
Chances de survie : {0} % → {1} % | Survival chance: {0}% → {1}% | Supervivencia: {0} % → {1} % | Überlebenschance: {0} % → {1} %
Cadence +{0} % → +{1} % · portée {2} → {3} | Fire rate +{0}% → +{1}% · range {2} → {3} | Cadencia +{0} % → +{1} % · alcance {2} → {3} | Feuerrate +{0} % → +{1} % · Reichweite {2} → {3}
Cœurs : {0} → {1} | Hearts: {0} → {1} | Corazones: {0} → {1} | Herzen: {0} → {1}
Coccinelles +{0} % → +{1} % · frénésie {2} s → {3} s | Ladybugs +{0}% → +{1}% · frenzy {2} s → {3} s | Mariquitas +{0} % → +{1} % · frenesí {2} s → {3} s | Marienkäfer +{0} % → +{1} % · Rausch {2} s → {3} s
Morsure et sac : ×{0} → ×{1} | Bite and bag: ×{0} → ×{1} | Mordisco y mochila: ×{0} → ×{1} | Biss und Rucksack: ×{0} → ×{1}
Bientôt | Coming soon | Próximamente | Demnächst
Terminé | Completed | Completado | Fertig
niveau maximum | max level | nivel máximo | Höchststufe
Regarder | Watch | Ver | Ansehen
Renforts | Reinforcements | Refuerzos | Verstärkung
Remplace la guerrière tombée au dernier raid | Replaces the warrior who fell in the last raid | Sustituye a la guerrera caída en la última incursión | Ersetzt die im letzten Überfall gefallene Kriegerin
Remplace les {0} guerrières tombées au dernier raid | Replaces the {0} warriors who fell in the last raid | Sustituye a las {0} guerreras caídas en la última incursión | Ersetzt die {0} im letzten Überfall gefallenen Kriegerinnen
Niveau {0} / {1} | Level {0} / {1} | Nivel {0} / {1} | Stufe {0} / {1}
Tripler | Triple it | Triplicar | Verdreifachen
Prix de vente | Selling prices | Precios de venta | Verkaufspreise
miettes ×{0} | crumbs ×{0} | migas ×{0} | Krümel ×{0}
Retirer une ouvrière | Remove a worker | Quitar una obrera | Arbeiterin abziehen
Ajouter une ouvrière | Add a worker | Añadir una obrera | Arbeiterin hinzufügen
Toutes les ouvrières ici | All workers here | Todas las obreras aquí | Alle Arbeiterinnen hierher
Les nouvelles recrues iront ici | New recruits will go here | Las nuevas reclutas irán aquí | Neue Rekrutinnen kommen hierher
Partager les ouvrières entre les gâteaux | Share the workers between the cakes | Repartir las obreras entre las tartas | Arbeiterinnen auf die Kuchen verteilen
La fève est trop lourde pour le bourdon : rapporte-la à pied ! | The bean is too heavy for the bumblebee: carry it home on foot! | La haba pesa demasiado para el abejorro: ¡llévala a pie! | Die Bohne ist der Hummel zu schwer: Trag sie zu Fuß heim!
Vendre son sac, défendre le nid | Sell your bag, defend the nest | Vaciar la mochila, defender el nido | Rucksack verkaufen, Nest verteidigen
pièces par seconde | coins per second | monedas por segundo | Münzen pro Sekunde
ouvrières | workers | obreras | Arbeiterinnen
guerrières | warriors | guerreras | Kriegerinnen
temps de jeu | play time | tiempo de juego | Spielzeit
# ── Friandises, chapeaux, cadeaux ──
Cerise confite | Candied cherry | Cereza confitada | Kandierte Kirsche
Noisette pralinée | Praline hazelnut | Avellana garrapiñada | Pralinen-Haselnuss
Étoile en sucre | Sugar star | Estrella de azúcar | Zuckerstern
Croc ! | Chomp! | ¡Ñam! | Haps!
Miam ! | Yum! | ¡Qué rico! | Mjam!
Scrontch ! | Crunch! | ¡Crac! | Knusper!
Une friandise ! Il y en a d’autres cachées dans la pâte : creuse pour les dénicher | A treat! More are hidden inside the cake: dig to find them | ¡Una golosina! Hay más escondidas en la masa: excava para encontrarlas | Eine Leckerei! Im Teig stecken noch mehr: grab sie aus
Déniche {0} friandises dans la pâte | Dig up {0} treats in the cakes | Encuentra {0} golosinas en la masa | Finde {0} Leckereien im Teig
Bec sucré | Sweet tooth | Golosa | Naschkatze
Chasse au trésor | Treasure hunt | Caza del tesoro | Schatzsuche
Nouveau chapeau | New hat | Sombrero nuevo | Neuer Hut
Grand nœud | Big bow | Gran lazo | Große Schleife
Chapeau de fête | Party hat | Gorro de fiesta | Partyhut
Marguerite | Daisy | Margarita | Margerite
Casque de mineuse | Miner's helmet | Casco de minera | Bergwerkshelm
Champignon | Mushroom | Seta | Pilz
Casque viking | Viking helmet | Casco vikingo | Wikingerhelm
Chapeau de paille | Straw hat | Sombrero de paja | Strohhut
Haut-de-forme | Top hat | Sombrero de copa | Zylinder
Toque de cheffe | Chef's hat | Gorro de chef | Kochmütze
Chantilly | Whipped cream | Nata montada | Schlagsahne
Couronne d’Arachna | Arachna's crown | Corona de Arachna | Arachnas Krone
Rapporte ta première fève | Bring back your first bean | Trae tu primera haba | Bring deine erste Bohne zurück
Dans le cadeau du jour n°{0} | Inside daily gift no. {0} | En el regalo diario n.º {0} | Im Tagesgeschenk Nr. {0}
Mange un gâteau entier | Eat a whole cake | Cómete un pastel entero | Iss einen ganzen Kuchen
Attrape une coccinelle dorée | Catch a golden ladybug | Atrapa una mariquita dorada | Fang einen goldenen Marienkäfer
Bats Arachna | Beat Arachna | Vence a Arachna | Besiege Arachna
Ma fourmi | My ant | Mi hormiga | Meine Ameise
Sa couleur | Her color | Su color | Ihre Farbe
Ses chapeaux · {0} / {1} | Her hats · {0} / {1} | Sus sombreros · {0} / {1} | Ihre Hüte · {0} / {1}
Tête nue | No hat | Sin sombrero | Ohne Hut
Porté | Worn | Puesto | Getragen
Mettre | Wear | Ponérselo | Aufsetzen
Cadeau du jour | Daily gift | Regalo diario | Tagesgeschenk
Ouvrir | Open | Abrir | Öffnen
gains ×2 | earnings ×2 | ganancias ×2 | Einnahmen ×2
chapeau | hat | sombrero | Hut
Reviens demain pour la case suivante. Si tu manques un jour, elle t’attend. | Come back tomorrow for the next one. If you miss a day, it will wait for you. | Vuelve mañana a por el siguiente. Si te saltas un día, te espera. | Komm morgen für das nächste wieder. Wenn du einen Tag auslässt, wartet es auf dich.
Il t’attend dans Objectifs | It's waiting in Goals | Te espera en Objetivos | Es wartet unter Ziele
Des pièces ! | Coins! | ¡Monedas! | Münzen!
`;
