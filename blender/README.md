# Modelli 3D

I modelli si generano **solo** dagli script Python in questa cartella, eseguiti in
headless da Blender. I GLB risultanti vanno in `public/models/` e sono committati:
build e CI non richiedono Blender (ADR-0002).

## Comando

```sh
npm run models
```

Richiede Blender installato (`brew install --cask blender`). Lo script legge le
misure da `shared/dimensions.json` (millimetri), converte in metri ed esporta con
Y verso l'alto. Quando cambia una misura o uno script, rigenera i GLB e
committali nella stessa PR. Le misure esterne dell'arnia sono quelle del disegno
Pitarresi "Nomadismo 10 T" (SPEC §3.2); `broodBox`, `superBox` e `frameRest`
contengono le misure interne, la battuta (`rebateDepth`) e lo spazio ape
(`beeSpace`). Restano valori di partenza da confermare con l'utente la
larghezza della traversa inferiore, la scanalatura del foglio cereo, la
profondità orizzontale della battuta, lo spazio ape, il passo dei telaini di
nido e melario e le misure dei distanziatori (SPEC §12).

Sono ancora valori di partenza anche le misure del fondo antivarroa, del
cassettino (spessore della lamiera `traySheetThickness`, altezza dei bordi
ripiegati `trayRimHeight` e corsa `traySlideDistance`), dei traversi sotto il
fondo, del predellino, del riduttore di porticina (larghezza, altezza, spessore
e passo delle fessure a pettine), della tettoia sopra la porticina (sporgenza,
inclinazione, altezza di fissaggio, lamiera, risvolto, gocciolatoio, ali
laterali, paretine in legno e sezione del listello), dei fili e delle
traversine dell'escludiregina, del coprifavo a cassetta
(altezza, tavola di fondo, cornice e foro del nutritore), del tetto (orlo,
pieghe d'angolo e telaio) e della ferramenta (maniglie, incavi e clip), tutte da
confermare con l'utente (SPEC §12).

## Materiali e texture

Anche i materiali e le texture nascono dallo script, mai modificati a mano. Per
legno, cera/propoli e lamiera zincata lo script genera in Python (numpy) un set
PBR completo — colore base, normale, ruvidità e occlusione ambientale, più
metallo per la lamiera — e lo cuoce in immagini deterministiche. Ogni mappa
esce a **1024** per il livello Alto e **512** per i livelli inferiori, ed è
codificata in **KTX2** (Basis Universal, ETC1S, mipmap incluse). I file stanno
in `public/models/textures/<risoluzione>/`:

| Set                 | Mappe                                                 | Materiali GLB            |
| ------------------- | ----------------------------------------------------- | ------------------------ |
| `hive-wood`         | `basecolor`, `normal`, `roughness`, `ao`              | `HiveWood`               |
| `hive-wax-propolis` | `basecolor`, `normal`, `roughness`, `ao`              | `HiveWaxPropolis`        |
| `hive-metal`        | `basecolor`, `normal`, `roughness`, `ao`, `metalness` | `HiveMetal`              |
| `hive-paint`        | `basecolor`, `normal`, `roughness`, `ao`              | `HivePaint`              |
| `worker-bee`        | `basecolor` (con alfa), `normal`, `roughness`, `ao`   | `BeeBody`, `BeeWing`     |
| `drone-bee`         | `basecolor` (con alfa), `normal`, `roughness`, `ao`   | `DroneBody`, `DroneWing` |
| `queen-bee`         | `basecolor` (con alfa), `normal`, `roughness`, `ao`   | `QueenBody`, `QueenWing` |

L'elenco condiviso è in `shared/textures.json`, letto sia dallo script Blender
sia dal codice TypeScript. I GLB contengono solo geometria e valori PBR piatti
di ripiego; l'app carica il set della risoluzione giusta con `KTX2Loader` e lo
sovrappone ai materiali in base al livello di qualità attivo (ADR 0009,
`src/core/hive-textures.ts`). Nessuna texture supera 1024×1024 e l'intera
cartella `public/models/` resta intorno ai 3,6 MB.

Le facce esterne sono verniciate di giallo (SPEC §3.3): `HivePaint` è una
vernice satinata sopra l'abete, con la venatura appena visibile. Nelle pareti di
nido e melario e nei bordi del fondo la vernice va solo sulle facce laterali
rivolte all'esterno (`paint_material` di `add_boxes`); facce interne e bordi
superiori e inferiori restano abete. Paretine e listello della tettoia, traversi
del fondo e predellino sono verniciati per intero. Coprifavo, telaio del tetto,
telaini e incavi per la mano restano `HiveWood`.

Le facce superiori delle casse, dei bordi del fondo e del coprifavo usano
`HiveWaxPropolis`, con cera e propoli solo in una fascia sottile e discontinua
lungo i bordi lunghi, così le facce larghe (come il coprifavo) restano legno
pulito. I portafavi dei telaini usano la stessa texture su tutto il listello,
ripetuta anche attraverso la larghezza perché la cera resti visibile. La lamiera
del tetto, il cassettino piegato, la tettoia sopra la porticina, il riduttore di
porticina a pettine, le maniglie pieghevoli del nido, le clip da nomadismo di
fondo, casse e melario, i fili e le traversine dell'escludiregina e i
distanziatori dentellati sulle battute usano `HiveMetal`, con una piccola
environment map applicata solo ai materiali metallici per avere riflessi da
lamiera senza schiarire il resto della scena; il telaio del tetto, la cornice e il fondo del
coprifavo e gli incavi del melario restano `HiveWood`, mentre il listello e le
paretine della tettoia sono `HivePaint`. La rete antivarroa resta un metallo
scuro senza texture. Le venature del legno corrono lungo il lato più lungo di
ogni faccia.

L'**operaia** ha un solo set, `worker-bee`, condiviso da due materiali: `BeeBody`
(tutte le parti opache) e `BeeWing` (ali, frangia di peli e ombra di contatto,
che usano il canale alfa del colore base). La tabella `BEE_ATLAS` dello script
dice quale riquadro dell'immagine spetta a ogni parte: bande dell'addome, peli,
occhi e venature delle ali sono dipinti lì, non aggiunti come geometria.

Il **fuco** ha un set suo, `drone-bee`, per i materiali `DroneBody` e `DroneWing`.
Usa la stessa tabella `BEE_ATLAS` e la stessa funzione dell'operaia con altri
valori (`DRONE_LOOK`): addome più scuro con la punta pelosa, peli più grigi. I
suoi occhi sono geometria, quindi occupano il riquadro `eye`, che l'operaia non
usa.

La **regina** ha il set `queen-bee`, per i materiali `QueenBody` e `QueenWing`, con
i valori di `QUEEN_LOOK`. Nel riquadro `mark` c'è la vernice della marca, bianca:
l'app la tinge con il colore dell'anno di nascita (`src/domain/queen.ts`), quindi
cambiare anno non richiede di rigenerare i modelli.

### Encoder KTX2

La codifica richiede **Basis Universal**, non installato di default:

```sh
brew install basis_universal   # fornisce il comando `basisu`
```

I KTX2 committati sono stati codificati con `basisu` **v2.50.0**: una versione
diversa può produrre byte diversi, quindi per rigenerare file identici usa la
stessa versione (`basisu -version`).

`npm run models` cerca `basisu` nel `PATH` (oppure usa `BASISU=/percorso/basisu`)
e si ferma con un errore chiaro se manca. Per rigenerare:

```sh
npm run models
```

Lo script crea i PNG in una cartella temporanea e li codifica con
`basisu -ktx2 -mipmap -linear|-srgb [-normal_map]`. I colori base sono sRGB, le
mappe dati lineari. Semi fissi e nessun timestamp rendono i file identici byte
per byte a ogni esecuzione; i test verificano formato, risoluzione, mipmap,
trasferimento colore e budget totale, senza bisogno di Blender né dell'encoder.

I file del transcoder richiesti da `KTX2Loader` (`basis_transcoder.js` e
`basis_transcoder.wasm`) sono copiati in `public/basis/` da
`node_modules/three/examples/jsm/libs/basis/`, così vengono serviti sotto il
base path `/bees/` anche nella build di produzione. Non vanno rigenerati con i
modelli: si aggiornano solo quando cambia la versione di Three.js.

## Contratto dei nodi

Il codice TypeScript carica i GLB e cerca i nodi per nome. I nomi sono stabili e
documentati qui; cambiarli richiede di aggiornare codice e test insieme.

### `public/models/brood-box.glb`

| Nodo                          | Descrizione                                                       |
| ----------------------------- | ----------------------------------------------------------------- |
| `BroodBox`                    | radice del nido Dadant-Blatt aperto                               |
| `BroodBox_WallFront`          | parete anteriore (+Z), con la battuta per le alette del portafavo |
| `BroodBox_WallBack`           | parete posteriore (‑Z), con la battuta per le alette              |
| `BroodBox_WallLeft`           | parete sinistra (‑X)                                              |
| `BroodBox_WallRight`          | parete destra (+X)                                                |
| `BroodBox_CastellationsFront` | distanziatore metallico dentellato sulla battuta anteriore        |
| `BroodBox_CastellationsBack`  | distanziatore metallico dentellato sulla battuta posteriore       |
| `BroodBox_HandleLeft`         | maniglia metallica pieghevole sul lato lungo sinistro             |
| `BroodBox_HandleRight`        | maniglia metallica pieghevole sul lato lungo destro               |
| `BroodBox_CornerClips`        | clip metalliche da nomadismo ai quattro angoli                    |
| `BroodBox_Canopy`             | tettoia in lamiera zincata piegata, sulle paretine in legno       |
| `BroodBox_CanopyBatten`       | listello in legno sotto la tettoia, contro la parete anteriore    |
| `BroodBox_PorchLeft`          | paretina laterale in legno sotto la tettoia, a sinistra           |
| `BroodBox_PorchRight`         | paretina laterale in legno sotto la tettoia, a destra             |

I telaini sono **a freddo**: il portafavo corre in profondità (Z) e le alette
poggiano sulle battute ricavate nelle pareti anteriore e posteriore. Le battute
sono parte della mesh delle due pareti; i distanziatori dentellati, con un
incavo per telaino alla spaziatura di `dimensions.json`, sono nodi separati.

### `public/models/brood-frame.glb`

| Nodo                      | Descrizione                                            |
| ------------------------- | ------------------------------------------------------ |
| `BroodFrame`              | radice di un telaino da nido vuoto, orientato a freddo |
| `BroodFrame_TopBar`       | portafavo superiore con le due alette assottigliate    |
| `BroodFrame_SideBarLeft`  | montante sinistro                                      |
| `BroodFrame_SideBarRight` | montante destro                                        |
| `BroodFrame_BottomBar`    | traversa inferiore                                     |

### `public/models/bottom-board.glb`

| Nodo                      | Descrizione                                               |
| ------------------------- | --------------------------------------------------------- |
| `BottomBoard`             | radice del fondo antivarroa                               |
| `BottomBoard_RimFront`    | bordo anteriore (+Z) con apertura porticina               |
| `BottomBoard_RimBack`     | bordo posteriore (‑Z) con fessura cassettino              |
| `BottomBoard_RimLeft`     | bordo sinistro (‑X)                                       |
| `BottomBoard_RimRight`    | bordo destro (+X)                                         |
| `BottomBoard_Screen`      | rete antivarroa                                           |
| `BottomBoard_CornerClips` | clip metalliche da nomadismo ai quattro angoli            |
| `BottomBoard_RunnerLeft`  | traverso in legno sotto il lato sinistro, solleva l'arnia |
| `BottomBoard_RunnerRight` | traverso in legno sotto il lato destro                    |

### `public/models/tray.glb`

| Nodo        | Descrizione                                           |
| ----------- | ----------------------------------------------------- |
| `Tray`      | radice del cassettino estraibile in lamiera zincata   |
| `Tray_Base` | lamiera piegata con i bordi ripiegati su tutti i lati |

### `public/models/landing-board.glb`

| Nodo                 | Descrizione           |
| -------------------- | --------------------- |
| `LandingBoard`       | radice del predellino |
| `LandingBoard_Board` | piano del predellino  |

### `public/models/entrance-reducer.glb`

| Nodo                    | Descrizione                                  |
| ----------------------- | -------------------------------------------- |
| `EntranceReducer`       | radice del riduttore di porticina in lamiera |
| `EntranceReducer_Left`  | metà sinistra con le sue fessure a pettine   |
| `EntranceReducer_Right` | metà destra con le sue fessure a pettine     |

### `public/models/queen-excluder.glb`

| Nodo                   | Descrizione                                         |
| ---------------------- | --------------------------------------------------- |
| `QueenExcluder`        | radice della griglia escludiregina senza cornice    |
| `QueenExcluder_Straps` | traversine piatte trasversali, una per bordo        |
| `QueenExcluder_Wires`  | fili tondi fronte‑retro appoggiati sulle traversine |

### `public/models/super-box.glb`

| Nodo                          | Descrizione                                                       |
| ----------------------------- | ----------------------------------------------------------------- |
| `SuperBox`                    | radice del melario aperto                                         |
| `SuperBox_WallFront`          | parete anteriore (+Z), con la battuta per le alette del portafavo |
| `SuperBox_WallBack`           | parete posteriore (‑Z), con la battuta per le alette              |
| `SuperBox_WallLeft`           | parete sinistra (‑X)                                              |
| `SuperBox_WallRight`          | parete destra (+X)                                                |
| `SuperBox_CastellationsFront` | distanziatore metallico dentellato sulla battuta anteriore        |
| `SuperBox_CastellationsBack`  | distanziatore metallico dentellato sulla battuta posteriore       |
| `SuperBox_HandHoldLeft`       | incavo per la mano sul lato lungo sinistro                        |
| `SuperBox_HandHoldRight`      | incavo per la mano sul lato lungo destro                          |
| `SuperBox_CornerClips`        | clip metalliche da nomadismo ai quattro angoli                    |

### `public/models/super-frame.glb`

| Nodo                      | Descrizione                                               |
| ------------------------- | --------------------------------------------------------- |
| `SuperFrame`              | radice di un telaino da melario vuoto, orientato a freddo |
| `SuperFrame_TopBar`       | portafavo superiore con le due alette assottigliate       |
| `SuperFrame_SideBarLeft`  | montante sinistro                                         |
| `SuperFrame_SideBarRight` | montante destro                                           |
| `SuperFrame_BottomBar`    | traversa inferiore                                        |

### `public/models/inner-cover.glb`

| Nodo               | Descrizione                                          |
| ------------------ | ---------------------------------------------------- |
| `InnerCover`       | radice del coprifavo a cassetta da 75 mm             |
| `InnerCover_Rim`   | cornice in legno della cassetta                      |
| `InnerCover_Board` | tavola di fondo con il foro rotondo per il nutritore |

### `public/models/roof.glb`

| Nodo               | Descrizione                                     |
| ------------------ | ----------------------------------------------- |
| `Roof`             | radice del tetto in lamiera                     |
| `Roof_Top`         | lamiera superiore                               |
| `Roof_SkirtFront`  | fascia anteriore (+Z dopo l'esportazione Y up)  |
| `Roof_SkirtBack`   | fascia posteriore (‑Z dopo l'esportazione Y up) |
| `Roof_SkirtLeft`   | fascia sinistra (‑X)                            |
| `Roof_SkirtRight`  | fascia destra (+X)                              |
| `Roof_Hem`         | orlo ripiegato all'interno sul bordo inferiore  |
| `Roof_CornerFolds` | pieghe della lamiera ai quattro angoli          |
| `Roof_Frame`       | telaio in legno visibile da sotto               |

### `public/models/frame-rack.glb`

Il cavalletto portatelai su cui si appendono i telaini ispezionati (PRD #50,
R11). Sta a destra dell'arnia guardando la porticina e ha un posto per tutti i
19 telaini di nido e melario.

| Nodo               | Descrizione                                                   |
| ------------------ | ------------------------------------------------------------- |
| `FrameRack`        | radice del cavalletto in abete                                |
| `FrameRack_Rails`  | due guide orizzontali su cui poggiano le alette dei portafavi |
| `FrameRack_Legs`   | quattro gambe che sollevano le guide da terra                 |
| `FrameRack_Braces` | traversine di collegamento tra le gambe, una per estremità    |

### `public/models/worker-bee.glb`

L'operaia a misura reale: corpo di 12,4 mm più le antenne, piedi a Y = 0 e testa
verso +Z. Le zampe partono da dentro il torace e le ali poggiano sull'addome
senza attraversarlo. Il codice la appoggia su entrambe le facce del favo e
**unisce i nodi per materiale**, così una faccia di api costa due draw call. Le
misure stanno in `shared/dimensions.json` sotto `workerBee`. In tutto 395 vertici
e 615 triangoli.

| Nodo                      | Materiale | Descrizione                                               |
| ------------------------- | --------- | --------------------------------------------------------- |
| `WorkerBee`               |           | radice dell'operaia, piedi sull'origine                   |
| `WorkerBee_Abdomen`       | `BeeBody` | addome a goccia, bande nella texture                      |
| `WorkerBee_Thorax`        | `BeeBody` | torace peloso                                             |
| `WorkerBee_Head`          | `BeeBody` | testa triangolare, occhi composti nella texture           |
| `WorkerBee_Legs`          | `BeeBody` | sei zampe piegate alle articolazioni                      |
| `WorkerBee_Antennae`      | `BeeBody` | due antenne a gomito                                      |
| `WorkerBee_ContactShadow` | `BeeWing` | ombra morbida sul favo, al posto dell'ombra proiettata    |
| `WorkerBee_Fur`           | `BeeWing` | guscio di peli attorno al torace                          |
| `WorkerBee_Wings`         | `BeeWing` | ali piegate sull'addome, le anteriori sopra le posteriori |

### `public/models/drone-bee.glb`

Il fuco a misura reale: corpo di 15,6 mm più le antenne, con la stessa
convenzione dell'operaia (piedi a Y = 0, testa verso +Z). Nasce dalla stessa
funzione `build_bee` con un'altra forma (`DRONE_SHAPE`): più grosso e tozzo, occhi
enormi che si toccano in cima alla testa, torace largo e peloso, addome dalla
punta tonda e senza pungiglione, ali lunghe fino alla punta dell'addome, zampe
posteriori senza cestelle del polline. Le misure stanno in
`shared/dimensions.json` sotto `droneBee`. In tutto 547 vertici e 886 triangoli.

| Nodo                     | Materiale   | Descrizione                                            |
| ------------------------ | ----------- | ------------------------------------------------------ |
| `DroneBee`               |             | radice del fuco, piedi sull'origine                    |
| `DroneBee_Abdomen`       | `DroneBody` | addome largo a punta tonda, bande nella texture        |
| `DroneBee_Thorax`        | `DroneBody` | torace largo e molto peloso                            |
| `DroneBee_Head`          | `DroneBody` | testa fra i due occhi                                  |
| `DroneBee_Eyes`          | `DroneBody` | due grandi occhi composti che si toccano in cima       |
| `DroneBee_Legs`          | `DroneBody` | sei zampe piegate, senza cestelle del polline          |
| `DroneBee_Antennae`      | `DroneBody` | due antenne a gomito                                   |
| `DroneBee_ContactShadow` | `DroneWing` | ombra morbida sul favo, al posto dell'ombra proiettata |
| `DroneBee_Fur`           | `DroneWing` | guscio di peli attorno al torace                       |
| `DroneBee_Wings`         | `DroneWing` | ali piegate fino alla punta dell'addome                |

### `public/models/queen-bee.glb`

La regina a misura reale: corpo di 18,3 mm più le antenne, con la stessa
convenzione dell'operaia (piedi a Y = 0, testa verso +Z). Nasce dalla stessa
funzione `build_bee` con un'altra forma (`QUEEN_SHAPE`): addome lungo che si
assottiglia a punta, torace quasi senza peli, ali che coprono poco più di metà
dell'addome, zampe lunghe senza cestelle del polline. Le misure stanno in
`shared/dimensions.json` sotto `queenBee`. In tutto 536 vertici e 866 triangoli.

| Nodo                     | Materiale   | Descrizione                                            |
| ------------------------ | ----------- | ------------------------------------------------------ |
| `QueenBee`               |             | radice della regina, piedi sull'origine                |
| `QueenBee_Abdomen`       | `QueenBody` | addome lungo e affusolato, bande nella texture         |
| `QueenBee_Thorax`        | `QueenBody` | torace scuro, quasi senza peli                         |
| `QueenBee_Head`          | `QueenBody` | testa piccola, occhi nella texture                     |
| `QueenBee_Mark`          | `QueenBody` | marca di vernice sul torace, tinta dall'app            |
| `QueenBee_Legs`          | `QueenBody` | sei zampe lunghe, senza cestelle del polline           |
| `QueenBee_Antennae`      | `QueenBody` | due antenne a gomito                                   |
| `QueenBee_ContactShadow` | `QueenWing` | ombra morbida sul favo, al posto dell'ombra proiettata |
| `QueenBee_Fur`           | `QueenWing` | guscio di peli radi attorno al torace                  |
| `QueenBee_Wings`         | `QueenWing` | ali corte rispetto all'addome                          |

Il test `tests/models.test.ts` verifica che ogni GLB committato contenga i nodi
documentati, che le misure siano in metri e che l'asse Y sia quello verticale,
che tetto ed escludiregina usino `HiveMetal`, che cera e propoli siano sui bordi
e sui portafavi e che i GLB restino sotto 1 MB. `tests/textures.test.ts`
controlla che ogni set abbia le mappe dichiarate, che i file KTX2 esistano alla
risoluzione giusta, che siano Basis Universal con mipmap e trasferimento colore
corretto e che l'intero set resti entro il budget. Nessuno dei due richiede
Blender o l'encoder.
