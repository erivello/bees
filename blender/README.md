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

Anche i materiali e le texture nascono dallo script, mai modificati a mano. Lo
script genera in Python (numpy) tre immagini procedurali e le salva come JPEG,
poi le assegna a materiali PBR Principled BSDF che finiscono dentro i GLB:

| Texture                 | Dimensione | Usata per                                                                                                   |
| ----------------------- | ---------- | ----------------------------------------------------------------------------------------------------------- |
| `hive-wood.jpg`         | 512×512    | abete chiaro con venature dritte, pochi nodi e usura lieve                                                  |
| `hive-wax-propolis.jpg` | 256×256    | cera e propoli in una fascia sottile lungo i bordi                                                          |
| `hive-metal.jpg`        | 256×256    | lamiera zincata del tetto, cassettino, tettoia d'ingresso, riduttore a pettine e metallo dell'escludiregina |

Le facce superiori delle casse, dei bordi del fondo e del coprifavo usano
`HiveWaxPropolis`, con cera e propoli solo
in una fascia sottile e discontinua lungo i bordi lunghi, così le facce larghe
(come il coprifavo) restano legno pulito. I portafavi dei telaini usano
la stessa texture su tutto il listello, ripetuta anche attraverso la larghezza
perché la cera resti visibile. La lamiera del tetto, il cassettino piegato,
la tettoia sopra la porticina, il riduttore di porticina a pettine, le
maniglie pieghevoli del nido, le clip da nomadismo di fondo, casse e melario, i
fili e le traversine dell'escludiregina e i
distanziatori dentellati sulle battute usano `HiveMetal`, con una piccola
environment map applicata solo ai materiali
metallici per avere riflessi da lamiera senza schiarire il resto della scena;
il telaio del tetto, il listello e le paretine della tettoia, la cornice del coprifavo, il
fondo del coprifavo e gli incavi del melario restano `HiveWood`. La rete
antivarroa resta un metallo scuro
senza texture. Le venature
del legno corrono lungo il lato più lungo di ogni faccia. Nessuna texture supera
i 512×512 e l'intera cartella `public/models/` resta intorno agli 0,5 MB.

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

Il test `tests/models.test.ts` verifica che ogni GLB committato contenga i nodi
documentati, che le misure siano in metri e che l'asse Y sia quello verticale,
che le primitive testurizzate abbiano `TEXCOORD_0`, che le texture siano JPEG
non più grandi di 512×512, che tetto ed escludiregina usino `HiveMetal`, che
cera e propoli siano sui bordi e sui portafavi e che l'intera cartella resti
sotto 1 MB, senza bisogno di Blender.
