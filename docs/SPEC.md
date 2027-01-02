# Bees — Specifica

Simulatore 3D di apicoltura nel browser. L'utente è un apicoltore che, in un apiario, apre un'arnia Dadant-Blatt realistica, estrae i telaini e osserva favi, api operaie, fuchi e regina.

> Questo documento è la fonte di verità per tutti gli agenti che lavorano al progetto. Ogni scelta qui sotto è stata **decisa dall'utente**; se durante l'implementazione emerge un caso non coperto, va chiesto, non inventato. Le scelte marcate *(tecnica)* sono dettagli implementativi decisi in fase di progettazione e modificabili con motivazione nella PR.

---

## 1. Ambito

### 1.1 In ambito
- **Simulatore didattico** di ispezione: niente punteggi, missioni a tempo o game over (1.3)
- **Arnia Dadant-Blatt** completa, con misure reali e componenti separabili (3)
- **Telaini** estraibili con **favo realistico** generato dallo stato della colonia (4)
- **Api** operaie, fuchi e **regina**, animate e con comportamenti (5)
- **Interazione** con attrezzi (leva, affumicatore, spazzola), mani guantate visibili (6)
- **Prima persona** nell'apiario e **vista ravvicinata** per l'ispezione (6.1)
- **Apiario** in campagna con **stagioni e meteo** scelti dall'utente (7)
- **Audio** spaziale e interfaccia in italiano (8)
- **Desktop e mobile/tablet** nel browser (2)

### 1.2 Fuori ambito — esplicitamente esclusi
| Funzione | Note |
|---|---|
| VR / WebXR | Solo schermo, mouse e touch |
| Punture, game over, punteggi | Il nervosismo delle api è solo un feedback visivo e sonoro (5.4) |
| Tempo che scorre da solo | La stagione si sceglie a mano (7.2) |
| Simulazione della colonia giorno per giorno | Lo stato dipende dalla stagione scelta, non dalla storia delle azioni (4.1) |
| Malattie, sciamatura, raccolto del miele | Evoluzioni future |
| Più arnie apribili | Nell'apiario ce ne sono altre, ma solo una si apre (7.1) |
| Lingue diverse dall'italiano | Stringhe comunque centralizzate (8.2) |
| Backend, account, salvataggi | Sito statico |

---

## 2. Piattaforma e stack

| Parte | Tecnologia |
|---|---|
| Linguaggio | TypeScript |
| Rendering | **Three.js** con renderer **WebGPU** e shader in **TSL**, ricaduta automatica su WebGL 2 (senza framework UI 3D come React Three Fiber) (ADR 0007) |
| Animazioni | **GSAP** per tutte le animazioni della scena (ADR 0008) |
| Build | **Vite** |
| Modelli 3D | **Script Python per Blender** eseguiti in headless, esportati in GLB (9) |
| Test | Vitest *(tecnica)*; Playwright per i controlli nel browser *(tecnica)* |
| Deploy | Sito statico su **GitHub Pages** (Cloudflare Pages come alternativa compatibile) (11.3) |
| Dispositivi | Browser desktop e mobile/tablet; riferimento mobile: **Xiaomi Redmi Note 12 Pro 5G** (12.1) |

### 2.1 Struttura del repo *(tecnica)*
```
bees/
├── src/
│   ├── core/            # renderer, loop, input, caricamento asset, i18n
│   ├── domain/          # logica pura: misure, colonia, favi, comportamenti (testata)
│   └── features/        # hive, frame, comb, bees, inspection, tools, environment, audio, ui
├── blender/             # script Python che generano i modelli
├── public/models/       # GLB generati e committati
├── shared/dimensions.json  # misure Dadant-Blatt lette da Blender e da TypeScript
├── docs/
│   ├── SPEC.md
│   └── adr/
└── .github/workflows/
```

---

## 3. L'arnia Dadant-Blatt

### 3.1 Componenti
Dal basso verso l'alto:

| Componente | Presenza | Note |
|---|---|---|
| Fondo antivarroa a rete con cassettino | sempre | Cassettino in **lamiera zincata** che si sfila dal retro; clip metalliche da nomadismo ai quattro angoli; **due traversi in legno** sotto i lati lunghi che sollevano l'arnia |
| Predellino di volo | sempre | |
| Riduttore di porticina | sempre | Striscia metallica zincata a pettine |
| Nido da 10 telaini | sempre | Maniglia metallica pieghevole su ciascun lato lungo; clip da nomadismo ai quattro angoli; **tettoia in lamiera sopra la porticina, su due paretine laterali in legno** |
| Diaframma | **opzionale, assente di default** | |
| Tavola divisoria | **opzionale, assente di default** | |
| Nutritore a tasca | **opzionale, assente di default** | |
| Griglia escludiregina | sempre | Acciaio zincato **a barrette**, senza cornice |
| Melario con i suoi telaini | uno di default, aggiungibile e rimovibile (6.3) | Incavo per la mano su ciascun lato lungo; clip da nomadismo ai quattro angoli |
| Coprifavo a cassetta | sempre | Cassetta da 75 mm con cornice in legno, tavola di fondo e foro centrale rotondo per il nutritore |
| Tetto in lamiera | sempre | Lamiera zincata piegata su un telaio in legno visibile da sotto |

Ogni componente è un oggetto separato che si toglie e si rimette.

Il **cavalletto portatelai** non fa parte dell'arnia: è un attrezzo dell'apiario, **sempre presente** nella scena a destra dell'arnia guardando la porticina, con posto per tutti i 19 telaini del nido e del melario (6.3). È un modello generato dagli script Blender come gli altri; le sue misure sono valori di partenza in `shared/dimensions.json` (§12).

### 3.2 Misure
- Misure **reali** della Dadant-Blatt, in millimetri, raccolte in un unico file condiviso (`shared/dimensions.json`) letto sia dagli script Blender sia dal codice *(tecnica)*.
- L'arnia è una **Dadant-Blatt da 10 telaini**. Le misure esterne vengono dal disegno Pitarresi "Nomadismo 10 T" (decisione dell'utente, 2026-12-03):

| Componente | Larghezza (lato porticina) | Profondità (fronte‑retro) | Altezza |
|---|---|---|---|
| Tetto | 485 | 550 | 100 |
| Coprifavo a cassetta | 435 | 500 | 75 |
| Melario | 435 | 500 | 173 |
| Nido | 435 | 500 | 345 |
| Fondo antivarroa, predellino incluso | 435 | 580 | 50 |

- Le pareti sono spesse **25 mm** su ogni lato: interno **385 largo × 450 profondo**. Il tetto sporge di 25 mm per lato. Il fondo, con il predellino, è complessivamente 80 mm più profondo delle casse (435 × 580) e la fascia frontale è occupata dal predellino, che resta un componente separato (3.1); il fondo da solo ha l'impronta delle casse. Il coprifavo e l'escludiregina hanno l'impronta delle casse (435 × 500).
- La porticina è sul **lato corto (435)**. I telaini sono **a freddo**: il portafavo (470 mm) corre in profondità, attraversa i 450 mm interni e poggia 10 mm per lato su **battute** ricavate nelle pareti anteriore e posteriore. I 10 telaini del nido si affiancano lungo i 385 mm di larghezza; il melario ne tiene **9**, più distanziati e centrati sul nido. La spaziatura è fissata da **distanziatori metallici dentellati** sulle battute (10 incavi nel nido, 9 nel melario), parte del GLB della cassa.
- Telaini: nido 435 × 300 mm esterni (portafavo 470 mm), melario 435 × 160 mm. Sezioni dei listelli (decisione dell'utente, 2026-12-03):

| Parte | Sezione |
|---|---|
| Portafavo | 470 lungo, 25 largo, 20 spesso |
| Alette | 17,5 per lato, assottigliate a 10 di spessore |
| Montanti | 10 nel piano del telaino, **25 attraverso il favo** |
| Traversa inferiore | 16 spessa, 25 larga |
| Scanalatura del foglio cereo | circa 2 × 4 (non modellata) |
| Fili | schema a W nel nido, 6 fili diritti nel melario (non modellati) |

- Il telaino pende dalle **alette da 10 mm**, quindi la battuta e lo spazio ape sopra i portafavi si misurano dall'aletta. Lo spazio ape standard (circa 8–10 mm) resta sopra i portafavi e sotto le traverse inferiori: nel nido sopra la rete, nel melario sopra i telaini sottostanti, attraverso l'escludiregina. Nel melario (173 mm, telaino da 160) i portafavi stanno **10 mm sotto il bordo** e le traverse inferiori **3 mm sopra il fondo della cassa**, cioè sopra l'escludiregina (decisione dell'utente, 2026-12-03). La scanalatura del foglio cereo e i fili non sono modellati in questa fase.
- Cella da operaia circa 5,4 mm, cella da fuco circa 6,4 mm (`comb.cellSize` e `comb.droneCellSize` in `shared/dimensions.json`).
- Altezze degli opercoli, coppette reali e foglio cereo: il piano degli opercoli di covata opercolata e miele è **piatto e rialzato** di `comb.cappingHeight` (1,5 mm) da una base appena dentro l'apertura, quindi sporge di circa 1,1 mm oltre l'apertura; quello di covata maschile è **a cupola** e si rialza di `comb.droneCappingHeight` (3,2 mm), cioè circa 2,8 mm oltre l'apertura; le coppette reali vuote sono larghe `comb.queenCupWidth` (8 mm), profonde `comb.queenCupDepth` (9 mm) e sporgono dal favo abbassandosi sul bordo inferiore; sui telaini laterali il foglio cereo liscio non costruito copre la frazione `comb.foundationExtent` (60%) dell'altezza del favo. Valori di partenza (§12).
- **Tetto**: lamiera zincata piegata su un telaio in legno. La lamiera copre il piano superiore e si ripiega verso il basso su quattro fasce con **orlo ripiegato all'interno** e **pieghe visibili agli angoli**; il telaio in legno si vede da sotto. Il telaio poggia sul coprifavo a cassetta, quindi le fasce metalliche arrivano fino al bordo superiore del melario. La lamiera è spessa `sheetThickness`, l'orlo `hemHeight × hemDepth`, le pieghe d'angolo `cornerFoldWidth` e il telaio ha sezione `frameWidth` (valori di partenza, §12).
- **Coprifavo**: cassetta da 75 mm (435 × 500), con **cornice in legno**, **tavola di fondo** e **foro centrale rotondo** per il nutritore (Ø 40 mm, valore di partenza, §12). Resta un pezzo unico rimovibile. Il tetto poggia sulla cornice della cassetta.
- **Tettoia sopra la porticina** (decisione dell'utente, 2026-12-03, dal disegno Pitarresi "Nomadismo 12 T"): lamiera zincata inclinata, fissata con un listello in legno alla parete anteriore del nido sopra la porticina, sporgente in avanti. Fa parte del GLB del nido. Il tetto resta simmetrico (25 mm per lato). Come nel disegno Pitarresi "Nomadismo 10 T" (decisione dell'utente, 2026-12-04) la tettoia è fissata **in alto sul frontale**, poco sotto il bordo superiore e sotto le clip d'angolo, ed è una lamiera **piegata**: un risvolto risale contro la parete, il piano scende in avanti e il bordo anteriore si ripiega in basso a gocciolatoio. La tettoia poggia su due **paretine laterali in legno** (decisione dell'utente, 2026-12-04, dalle foto di riferimento Apirex e Casagrande): i fianchi della cassa proseguono oltre il frontale, a filo dei fianchi, dalla base del fondo fino sotto la lamiera, e formano un portichetto davanti alla porticina; sporgono quanto il predellino, che sta tra le due paretine. Fanno parte del GLB del nido. La lamiera è larga quanto la cassa più il proprio spessore per lato e le sue estremità si ripiegano in basso sull'esterno delle paretine, dove sono avvitate. Il listello sta sotto la lamiera, contro la parete, tra le paretine. La larghezza è derivata dalla cassa. Le misure (sporgenza, inclinazione, altezza di fissaggio, risvolto, gocciolatoio, ali e paretine laterali, listello) sono valori di partenza (§12). Dal 12 T si prendono **solo** la tettoia e il riduttore metallico: le misure esterne restano quelle del 10 T, niente finestra frontale a rete.
- **Cassettino**: in **lamiera zincata** piegata, con bordi ripiegati (decisione dell'utente, 2026-12-03); si sfila dal **retro** del fondo. Spessore della lamiera e altezza dei bordi sono valori di partenza (§12).
- **Traversi del fondo** (decisione dell'utente, 2026-12-04, dalle foto di riferimento): due listelli in legno sotto i lati lunghi del fondo, a filo dei fianchi, che **sollevano l'arnia** da terra. Corrono dal retro fino alla fronte del predellino, sotto il portichetto, e fanno parte del GLB del fondo. Sezione (`runnerWidth` × `runnerHeight`) valore di partenza (§12); la lunghezza è derivata (fondo più predellino).
- **Riduttore di porticina**: striscia di lamiera zincata a pettine (decisione dell'utente, 2026-12-03).
- **Escludiregina**: acciaio zincato **a barrette**, senza cornice (decisione dell'utente, 2026-12-03): come la griglia Apicomp 43 × 50 (foto di riferimento: https://www.apicomp.it/wp-content/uploads/2026/06/23-2968-escludiregina-in-acciaio-zincato-a-barrette-43x50-1-765x765.jpg). Impronta delle casse (435 × 500). I **fili tondi** corrono lungo il lato da 500, cioè fronte‑retro, **paralleli ai portafavi**; le **7 traversine piatte**, equidistanti e una per ciascun bordo, corrono lungo il lato da 435. I fili poggiano sulle traversine, quindi lo spessore complessivo è traversine + filo: 2 mm + Ø 2,2 mm = 4,2 mm, al posto degli 8 mm della vecchia cornice in legno. Le misure lette dalla foto (fili circa Ø 2,2 mm, passo circa 6,4 mm cioè fessura di circa 4,2 mm, traversine circa ogni 80 mm, larghe 10 mm e spesse 2 mm) sono valori di partenza (§12).
- **Ferramenta**: il nido ha una **maniglia metallica pieghevole** su ciascun lato lungo (i due lati da 500 mm); il melario ha un **incavo per la mano** su ciascun lato lungo; fondo, nido e melario hanno **clip metalliche da nomadismo** ai quattro angoli. Maniglie, incavi e clip fanno parte dei rispettivi GLB, non cambiano l'impronta usata per impilare i pezzi e non impediscono l'estrazione nell'ordine di ispezione (R9). Le misure (larghezza, altezza, spessore, profondità) sono valori di partenza in `shared/dimensions.json` (§12).

### 3.3 Aspetto
Legno con venature e usura, propoli e cera sui bordi e sui portafavi, lamiera zincata sul tetto e sulle ferramenta metalliche.

**Vernice gialla all'esterno** (decisione dell'utente, 2026-12-04, foto di riferimento Casagrande: https://casagrandeapicoltura.it/wp-content/uploads/2023/11/ART-265A-G.webp):
- Sono verniciate **solo le facce esterne** di nido, melario e fondo, più le paretine e il listello della tettoia, il predellino e i traversi del fondo.
- Restano in **abete naturale** gli interni, i bordi superiori e inferiori delle casse (dove stanno cera e propoli), gli incavi per la mano, il coprifavo, il telaio del tetto e i telaini.
- Finitura **come nella foto, nuova**: vernice coprente e satinata, giallo caldo (circa sRGB 235, 165, 8 nella foto), con la venatura del legno appena visibile sotto; niente usura né scrostature.

---

## 4. Colonia e favi

### 4.1 Stato della colonia
- Lo stato della colonia (popolazione di operaie e fuchi, estensione e fase della covata, scorte di miele e polline, celle reali, glomere) è **derivato dal mese e dal meteo scelti** con una simulazione semplice.
- Esempi: in primavera covata in espansione e presenza di fuchi; d'estate melario pieno; in inverno niente covata o quasi, api raccolte in glomere.
- Lo stato si calcola con **funzioni pure e deterministiche**, con un seme casuale fisso per ogni combinazione di mese e meteo, così la stessa scelta produce sempre la stessa arnia *(tecnica)*.
- **Fino alla fase 6 (11.4) la colonia è una primavera fissa** (decisione dell'utente, PRD #50): mese e meteo cambiano solo cielo e luce. Il modello stagionale di questo paragrafo arriva con la fase 6.

### 4.2 Contenuto dei favi
- Celle esagonali su entrambe le facce, con questi contenuti: vuota, **uova**, **larve** (giovani e mature), **covata opercolata**, **covata maschile** (opercoli a cupola), **polline** (in diversi colori), **nettare**, **miele opercolato**, **celle reali**.
- Distribuzione tipica: covata al centro dei telaini centrali, corona di polline attorno, miele nella parte alta e nei telaini laterali; covata maschile verso i bordi bassi.
- I telaini da melario contengono miele e nettare, mai covata (la regina non passa l'escludiregina).

### 4.3 Colonia di primavera della fase 2
- Nella fase 2 la colonia del nido è **una primavera fissa**, calcolata da **funzioni pure e deterministiche** in `src/domain/` con **un unico seme** (ADR 0004). Non dipende dal mese né dal meteo scelti: aprendo lo stesso telaino con due selezioni diverse, le celle sono identiche una per una.
- Il nido è una colonia forte in espansione, da un lato all'altro: **telaino laterale in costruzione, telaino di scorte, sei telaini di covata al centro, telaino di scorte, telaino laterale in costruzione** (numerate da sinistra guardando la porticina).
- I sei telaini centrali mostrano il nido di covata al centro, con la **covata opercolata** nel mezzo e, verso l'esterno mentre la regina depone, **larve mature**, **larve giovani** e infine le **uova**; attorno al nido c'è una **corona di polline in più colori** e nella parte alta stanno **nettare** e **miele opercolato**. Uova e larve giacciono sul fondo delle celle aperte e si vedono guardando il favo di sbieco. La **covata maschile** con **opercoli a cupola** sta verso i bordi bassi dei telaini di covata, dove pendono anche **alcune coppette reali vuote**, senza celle reali occupate o opercolate. I telaini di scorte hanno miele sopra celle vuote; i telaini laterali sono solo in parte costruiti, con **favo nuovo in alto** e **foglio cereo liscio non costruito sotto**. I melari contengono miele e nettare, **mai covata**.
- Ogni faccia del favo ha il proprio contenuto, generato dallo stesso stato della colonia: le due facce sono simili, non identiche cella per cella, perché i confini tra le zone sono irregolari e dipendono dalla faccia.
- In queste fette della fase 2 il contenuto delle celle distingue **vuota, uova, larve giovani e mature, covata opercolata, covata maschile con opercoli a cupola, polline in più colori, nettare, miele opercolato, coppetta reale vuota e foglio cereo non costruito**. Le coppette reali sono sempre vuote, mai occupate o opercolate. I nove telaini del melario hanno un **favo già costruito in passato**, in gran parte **vuoto**, con **nettare fresco nei telaini centrali** e **un po' di miele opercolato in alto** su ogni telaino; non contengono mai **uova, larve, covata né coppette reali**, perché la regina non passa l'escludiregina.
- Le celle da fuco (6,4 mm) e le coppette reali (8 mm) usano la loro misura maggiore, ma poggiano sulla stessa griglia delle celle da operaia, che resta il passo del favo *(tecnica)*.
- Il contenuto delle celle arriva dal dominio: il rendering legge lo stato e non decide mai cosa contiene una cella (ADR 0004). Le celle si disegnano con istanziazione (ADR 0005).

### 4.4 Colore della cera
- Il colore della cera segue l'**età del favo** (decisione dell'utente, R7 del PRD #50): i favi di covata vanno **dall'ambra al marrone**, perché le cere vecchie si scuriscono con i bozzoli; i favi del melario sono **giallo chiaro**; il favo nuovo dei telaini laterali in costruzione è **quasi bianco**.
- L'età della cera fa parte dello **stato della colonia** e si calcola in `src/domain/` in modo deterministico (ADR 0004): i telaini laterali hanno cera nuova, quelli di scorte cera ambra e i telaini di covata si scuriscono verso il centro del nido, dove la cera è più vecchia. Il rendering legge l'età e la traduce solo in colore, così non decide mai l'aspetto della colonia.
- I melari non hanno ancora un favo in questa fase; quando lo avranno, la loro cera giovane userà l'età «favo di melario» già prevista nello stato, così resterà **giallo chiaro**.
- I colori proposti sono valori di partenza da approvare con l'utente (§12), definiti in un unico punto del rendering per poterli ritoccare facilmente.

---

## 5. Api

### 5.1 Tipi
- **Operaie**, **fuchi**, una **regina** (più lunga, addome affusolato), con modelli realistici.
- La regina è **marcata** sul torace con il colore internazionale del suo anno di nascita: è nata nel **2025**, quindi **blu** (decisione dell'utente, R3). I colori sono bianco per gli anni che finiscono in 1 o 6, giallo per 2 o 7, rosso per 3 o 8, verde per 4 o 9, blu per 5 o 0. L'anno è un dato della colonia in `src/domain/queen.ts`, che ne ricava il colore; il modello dice solo dove sta la marca e l'app la tinge *(tecnica)*.
- La fase 3 arriva a fette: la prima (issue #80) mette sul telaino **solo operaie**; la successiva (#81) le anima sul favo; la terza (#82) aggiunge i **fuchi**; la quarta (#83) la **regina** con la sua corte. Gli altri comportamenti arrivano con le fette successive *(tecnica: divisione in fette)*.

### 5.2 Quantità e livelli di dettaglio
- **Migliaia** di api, in numero coerente con lo stato della colonia.
- Modelli completi sul telaino in mano; versioni semplificate e istanziate altrove *(tecnica: soglie dei livelli di dettaglio decise in base alle misure di prestazioni)*.
- Il numero di api per faccia, fuchi compresi, dipende dal ruolo del telaino nella colonia di primavera e si calcola in `src/domain/` in modo deterministico dal seme (ADR 0004): **circa 1000** sui telaini di covata centrali, **500** sui telaini di scorte, **300** sui telaini laterali in costruzione e **250** sui telaini del melario (valori di partenza, issue #80). Le due facce hanno api diverse perché il seme è diverso *(tecnica: numeri di partenza, da tarare con l'utente, §12.2)*.
- Ogni operaia è un'**istanza** dello stesso modello GLB, mai una mesh per ape (ADR 0005). Il modello è a misura reale (corpo di 12,4 mm, addome circa metà): addome a goccia con bande ambra e scure nella superficie, torace peloso, testa triangolare più stretta con grandi occhi composti, ali sottili e traslucide con venature piegate sull'addome, zampe piegate con le posteriori più lunghe *(tecnica)*. L'aspetto lo approva l'utente dagli screenshot nell'app (R2.b).
- I **fuchi** sono il **3–5%** di tutte le api della colonia, più numerosi vicino alla covata maschile (bordi bassi dei telaini di covata) e quasi assenti nel melario (R5.a). Fanno parte delle api di ogni faccia, non si aggiungono: il totale per faccia non cambia. Valori di partenza: **6%** delle api sui telaini di covata, **2,5%** su quelli di scorte, **1%** sui laterali, **0,2%** nel melario (zero o un fuco per faccia), cioè circa il **4%** della colonia. Quali posti della faccia vanno a un fuco lo decide un flusso del seme a parte, pesato sulla quantità di covata maschile entro due celle; lontano da questa il peso è 0,02, e due fuchi non occupano mai posti affiancati *(tecnica: valori da tarare, §12.2)*.
- Il **fuco** ha un modello suo a misura reale: corpo di 15,6 mm, più grosso e tozzo dell'operaia, occhi composti enormi che si toccano in cima alla testa, torace largo e peloso, addome scuro a bande dalla punta tonda e senza pungiglione, ali lunghe fino alla punta dell'addome, zampe posteriori senza cestelle del polline *(tecnica)*. L'aspetto lo approva l'utente dagli screenshot nell'app (R2.b).
- La **regina** è una sola in tutta la colonia, sempre sullo stesso telaino e sulla stessa faccia a parità di seme: uno dei sei telaini di covata centrali, dove ci sono uova, mai nel melario (R8). Con il seme della colonia di primavera è sul telaino **n. 6, faccia posteriore** *(tecnica: telaino e faccia li sceglie un flusso del seme a parte)*. Lei e la corte **fanno parte** del totale della faccia, che resta 1000; la quota di fuchi non cambia *(tecnica)*.
- Il modello della **regina** è a misura reale: corpo di 18,3 mm, torace appena più largo di quello dell'operaia, scuro e quasi senza peli, addome lungo e liscio che si assottiglia a punta, bruno rossiccio con bordi scuri sottili, ali che ne coprono poco più di metà, zampe lunghe color castagna senza cestelle del polline, marca rotonda di 2,9 mm in cima al torace *(tecnica)*. L'aspetto lo approva l'utente dagli screenshot nell'app (R2.b).
- Le parti del modello si uniscono per materiale, quindi una faccia costa **due draw call** per tipo di ape presente (corpo e parti traslucide): quattro con operaie e fuchi, due se non ci sono fuchi, come su molte facce del melario. Un'operaia ha 395 vertici indicizzati e 615 triangoli, un fuco 547 e 886: una faccia di covata con 940 operaie e 60 fuchi ne ha circa 404.000 e 631.000, a tutti i livelli di qualità. Solo la faccia della regina paga **quattro draw call in più**, otto in tutto: due per lei (536 vertici e 866 triangoli) e due per la corte *(tecnica)*.
- Le api poggiano sugli **opercoli** dove ci sono, e fra otto direzioni casuali ognuna sceglie quella che si sovrappone meno alle vicine, tenendo conto della lunghezza e della larghezza del corpo di ogni tipo; il fuco sta sempre tutto dentro il favo *(tecnica)*.
- Si disegnano solo le api della **faccia rivolta verso la camera**. Non proiettano né ricevono ombre dalla mappa: le ancora al favo un'ombra di contatto nel modello *(tecnica)*.
- In questa fetta le api compaiono **solo sul telaino in mano**: un telaino appeso al cavalletto mostra il favo senza api, finché la fetta dei livelli di dettaglio non aggiunge le versioni semplificate da usare altrove (ADR 0005). Alcune operaie camminano, le altre restano presso la propria cella e muovono antenne e ali *(tecnica)*. La posa con la testa in una cella arriva con la fetta dei ruoli (#85) *(tecnica: divisione in fette)*.

### 5.3 Comportamenti
- Le api **camminano** sulla superficie del favo, con zampe e ali animate.
- Sul telaino in mano una parte delle operaie cammina lentamente in direzioni diverse, scoprendo e ricoprendo celle di covata, polline e miele su entrambe le facce; molte restano ferme presso la propria cella e muovono antenne e ali *(issue #81)*. Il **28%** viene candidato al cammino, circa **17%** cammina effettivamente su un telaino di covata affollato: i percorsi troppo stretti o vicini ad altre api restano fermi. I percorsi sono chiusi, con la testa rivolta nella direzione del moto: raggio da 1,15 a 2,5 celle, velocità angolare di 0,3–0,6 radianti al secondo, cioè circa 2–8 mm/s; valori iniziali da tarare *(tecnica)*. I **fuchi** si muovono come le operaie, con le stesse regole e il loro ingombro maggiore: stando vicino ai bordi hanno spesso poco spazio, quindi si candida il **60%** e ne cammina circa il **16%** *(tecnica)*. Percorsi, velocità e fase sono determinati da un flusso del seme separato da quello della posizione, e valutabili anche dalla CPU; la traslazione e i piccoli movimenti alternati delle zampe, delle ali e delle antenne sono applicati per istanza in TSL, con lo stesso shader e lo stesso orologio per tutti i tipi di ape, su WebGPU e WebGL 2 *(tecnica)*. I percorsi restano dentro il favo costruito e il corpo mantiene la quota massima degli opercoli lungo il percorso *(tecnica)*.
- Entrano ed escono in volo dalla **porticina**.
- La regina è circondata dalla **corte**: **8–10 operaie** (fra le 8 e le 12 di R9) in cerchio, rivolte verso di lei.
- La regina cammina **lentamente da una cella all'altra** e si ferma su ciascuna 2–5 secondi. Parte da una cella con un uovo e segue un percorso chiuso di sette celle, che resta sempre sulla covata, a 1,8 mm/s di media e 2,7 al massimo; il giro dura circa 70–80 secondi. Cammina sempre a testa avanti, parte e si ferma senza scatti *(tecnica: valori da tarare)*.
- La corte **si ricompone** attorno a lei: l'anello è un ovale che segue il corpo della regina, ma ogni operaia conserva la propria direzione sul favo, quindi quando la regina si gira chi le stava di fianco si trova davanti e arretra. Chi è davanti cede subito il passo, chi resta indietro la segue con un ritardo fino a 1,1 secondi. Continuando a guardarla, le operaie fanno anche **piccoli passi di lato** o indietro, di solito a circa mezzo millimetro al secondo; con gli spostamenti più rapidi, quando la regina si gira, restano sotto i 7 mm/s. Non entrano mai nel corpo della regina e fra loro al massimo si sfiorano *(tecnica)*.
- Le altre api **non occupano né attraversano** il terreno che regina e corte coprono in un giro intero: i loro posti si distribuiscono sul resto della faccia e i percorsi che ci entrerebbero si scartano. Attorno alla corte si vede quindi un po' di favo libero *(tecnica)*.
- Posizione, direzione e quota di regina e corte sono funzioni pure del tempo in `src/domain/queen.ts`. Non sono percorsi circolari e riguardano circa dieci api, quindi le loro matrici di istanza si aggiornano a ogni disegno; passi, antenne e ali restano nello stesso shader TSL e seguono lo stesso orologio delle altre api *(tecnica)*.
- Quando si toglie il coprifavo, le api sui portafavi sono visibili e in movimento.

### 5.4 Nervosismo
- Senza fumo o con movimenti bruschi aumentano le api in volo e il volume del ronzio.
- Il fumo dell'affumicatore le calma per un certo tempo.
- **Niente punture** e nessuna conseguenza oltre al feedback visivo e sonoro.

---

## 6. Interazione

### 6.1 Viste
- **Prima persona** per muoversi nell'apiario: WASD + mouse su desktop, joystick virtuale e trascinamento su mobile.
- **Vista ravvicinata** quando si lavora sull'arnia o si tiene un telaino.
- Nelle prime fasi (11.4) si usa una **telecamera orbitale** attorno all'arnia; la prima persona arriva dopo.

### 6.2 Attrezzi
- **Leva**: stacca il coprifavo e i telaini incollati dalla propoli.
- **Affumicatore**: fumo visibile, calma le api (5.4).
- **Spazzola**: allontana le api da un telaino.
- **Mani guantate** e manica della tuta visibili in prima persona.

### 6.3 Operazioni sull'arnia e sui telaini
- Togliere e rimettere tetto, coprifavo, melario, escludiregina e componenti opzionali.
- Un componente **non torna sul suo box finché un telaino di quel box è fuori**, in mano o sul cavalletto (R13). Il tentativo lascia il componente dov'è e mostra un messaggio in italiano che chiede di rimettere prima i telaini _(tecnica: il messaggio compare in alto al centro e sparisce da solo dopo qualche secondo)_; quando tutti i telaini sono al loro posto il componente si rimette come sempre. Il blocco vale per l'escludiregina e il melario (telaini del nido) e per il coprifavo (telaini del melario); il tetto poggia sul coprifavo e non su un box di telaini. Il melario può tornare vuoto e poi ricevere i suoi telaini dal cavalletto, così non resta mai bloccato da telaini che non potrebbe accogliere da terra.
- Estrarre un telaino, **sollevarlo, ruotarlo, guardare entrambe le facce**, avvicinarsi. Un telaino si estrae **solo da una cassa in posizione sull'arnia**: i telaini del melario quando il coprifavo è tolto e il melario è ancora al suo posto, quelli del nido quando melario ed escludiregina sono tolti; una cassa appoggiata a terra non lascia estrarre i telaini. Ogni telaino si solleva toccandone il portafavo.
- **Appendere al cavalletto**: con il pulsante «Appendi al cavalletto» un telaino tenuto si appende al cavalletto portatelai a destra dell'arnia, sempre presente nella scena, così le mani restano libere e si può estrarre un altro telaino. Il cavalletto ha posto per tutti i 19 telaini (10 di nido e 9 di melario); il telaino prende il **primo posto libero** _(tecnica)_ e la camera torna alla vista salvata dopo l'operazione _(tecnica)_. I telaini appesi **mostrano il favo** con il suo contenuto (decisione dell'utente): il favo costruito quando il telaino è stato preso in mano resta sul telaino appeso e torna in mano con lui; si toglie quando il telaino rientra nell'arnia. Finché il telaino è appeso le celle istanziate non rispondono al tocco e un riquadro invisibile grande quanto il favo lo sostituisce, così toccare il favo riprende il telaino senza costi _(tecnica)_. Il costo di molti favi appesi rientra nella passata sulle prestazioni della fase (ADR 0010). Toccando un telaino appeso lo si riprende in mano nella vista ravvicinata. Ogni telaino torna **solo al proprio posto di origine**, sia dalla mano sia dal cavalletto (R11, R12); «Rimetti il telaino» compare **solo se la cassa del telaino è ancora sull'arnia e aperta come serve per estrarlo** (stessa condizione di R8), così un telaino non torna mai in una cassa chiusa o appoggiata a terra.
  - **Close-up del telaino in mano**: trascinandolo con il tasto sinistro del mouse o con un dito lo si ruota liberamente; la **rotella** o un **pizzico a due dita** avvicinano o allontanano la vista ravvicinata, entro una distanza minima e massima *(tecnica: da 0,4 a 2,2 volte la distanza del close-up)*. L'**etichetta discreta** del telaino tenuto è visibile solo mentre lo si tiene.
  - **Spostare la vista sul telaino in mano** (decisione dell'utente, 2027-01-02): con il tocco, il pizzico ingrandisce attorno al **punto fra le due dita** e **muovere le due dita insieme** sposta la vista, anche nello stesso gesto; con il mouse, la **rotella** ingrandisce verso il **puntatore** e il trascinamento con il **tasto destro** sposta la vista, senza aprire il menu del browser. Un dito o il tasto sinistro ruotano ancora il telaino e un tocco identifica ancora una cella. Il **centro della vista non esce mai dal telaino**, comunque sia girato. Il centro della vista è un punto del telaino, dentro il rettangolo del telaio senza le alette: ruotando il telaino la vista resta su quel punto, e lì cade anche la messa a fuoco *(tecnica)*. La vista torna al centro quando si solleva un telaino, quando si preme «Gira» (conservando lo zoom) e mentre il telaino si raddrizza per essere appeso o rimesso a posto *(tecnica)*. Con il telaino quasi di taglio lo **spostamento e lo zoom** seguono le dita o il puntatore solo in parte, per non saltare da un capo all'altro *(tecnica)*. La **camera non entra mai nel telaino**: quando, girandolo verso il taglio, la distanza scelta la porterebbe dentro il favo o le api, arretra lungo la propria linea di vista quanto basta, tenendo lo stesso punto al centro, e torna alla distanza scelta quando il telaino si riapre; finché è arretrata, uno zoom più vicino di così non ha effetto visibile *(tecnica)*. Dopo un gesto a due dita, il dito rimasto non ruota il telaino finché non lo si rialza *(tecnica)*. Mentre un telaino è in mano, il suggerimento a schermo spiega questi gesti al posto di quelli dell'arnia *(tecnica)*, su uno **sfondo chiaro** che lo rende leggibile anche sopra il favo (decisione dell'utente, 2027-01-02).
  - **«Gira»**: un pulsante volta il telaino di mezzo giro attorno all'asse verticale passante per il portafavo, così il favo non viene mai coricato dal giro (GSAP, ADR 0008). Ogni pressione aggiunge mezzo giro all'orientamento attuale, anche dopo una rotazione libera *(tecnica)*; le pressioni ripetute durante il giro sono ignorate *(tecnica)*. Il pulsante e l'etichetta compaiono solo mentre un telaino è in mano.
  - **Numerazione**: il telaino è indicato per cassa e numero, contando **da sinistra guardando la porticina**, per esempio «Nido — telaino 4 di 10» o «Melario — telaino 2 di 9» (R10).
  - **Messa a fuoco**: al livello Alto il telaino in mano è nitido e l'arnia dietro sfocata; appeso al cavalletto o rimesso a posto, la messa a fuoco torna al componente tolto per ultimo (§12.1, R14.a).
- **Identificare**: toccando una cella o un'ape compare cosa è (es. "larva di operaia", "fuco", "regina"). Nella fase 2 la scheda identifica le celle del telaino **tenuto in mano**: mostra il nome e una spiegazione di una riga (es. «Larva di operaia» con come viene nutrita e quando viene opercolata). Ogni contenuto delle celle — vuota, uovo, larve giovani e mature, covata opercolata, covata maschile, polline, nettare, miele opercolato, coppetta reale e foglio cereo non costruito — ha nome e spiegazione nei file di traduzione; le tre varianti di colore del polline condividono una scheda *(tecnica)*. La cella si riconosce tramite l'ID di istanza del favo istanziato (ADR 0005). I telaini ancora nell'arnia o appesi al cavalletto non mostrano la scheda (deciso il 2026-12-10): quando nessun telaino è in mano, toccare un telaino appeso lo riprende; con un telaino già in mano, il tocco chiude solo la scheda *(tecnica)*. La scheda si chiude con un tocco che non cade su una cella del telaino tenuto, con un trascinamento, con «Gira» e quando il telaino viene appeso o rimesso al suo posto *(tecnica)*. L'identificazione delle **api** arriva con la fase 3 (§11.4). (R15)
- **Trovare la regina** tra le operaie.
- **Spostare e riordinare** i telaini, aggiungere o togliere un melario.

---

## 7. Ambiente

### 7.1 Apiario
Prato in campagna, alberi, fiori, alcune arnie. **Una sola** è apribile; le altre sono decorative.

### 7.2 Stagioni e meteo
- **Selettore manuale** di mese e meteo (es. sole, nuvoloso, pioggia) e di **ora del giorno**, in un pannello impostazioni insieme al livello di qualità (12.1). Il pannello arriva nella fase 1b (11.4), prima della colonia (decisione dell'utente, 2026-12-03).
- Il **cielo è procedurale** (nessuna foto panoramica): sole, nuvole, colore e intensità della luce e ombre seguono ora, mese e meteo.
- Il sole è calcolato per una latitudine di **45° N** (nord Italia): altezza e direzione seguono l'ora e il mese, con luce e ombre coerenti; il colore della luce si scalda quando il sole è basso *(decisione dell'utente, 2026-12-03)*.
- Alla **prima visita** la scena apre a **maggio, sole, 10:00**; ora, mese e meteo si ricordano nel browser tra una visita e l'altra, come il livello di qualità *(decisione dell'utente, 2026-12-03)*.
- Nella fase 1b la scelta cambia **solo cielo e luce**. Pioggia visibile, vegetazione e fioriture arrivano nella fase 6; anche l'effetto su **stato della colonia** (4.1) arriva con la fase 6, perché fino ad allora la colonia resta la **primavera fissa** (§4.3), e l'effetto dell'ora sulle api si decide in quella fase.

---

## 8. Audio e interfaccia

### 8.1 Audio
Ronzio spaziale che cresce con il nervosismo, suoni dell'ambiente (vento, uccelli, pioggia), suoni degli attrezzi.

### 8.2 Interfaccia
- Testi **solo in italiano**, ma tutti in file di traduzione centralizzati, pronti per l'inglese *(tecnica: `src/core/i18n/it.json`)*.
- Interfaccia minimale sopra la scena: pannello impostazioni (livello di qualità, ora, mese e meteo), attrezzo in uso, scheda di identificazione.
- Il pannello impostazioni **ricorda le scelte nel browser** tra una visita e l'altra, compreso un livello di qualità forzato dall'utente (decisione dell'utente, 2026-12-03).
- Il pannello impostazioni è **richiudibile**: il suo titolo «Impostazioni» lo apre e lo chiude. Alla prima visita parte **chiuso sugli schermi stretti** (telefono) e aperto su desktop, così non copre i pulsanti del telaino in mano; poi ricorda nel browser se l'utente l'ha lasciato aperto o chiuso (decisione dell'utente, 2026-12-13). Uno schermo è stretto fino a 640 px di larghezza *(tecnica)*.

---

## 9. Modelli 3D *(tecnica, salvo dove indicato)*
- **Tutti** i modelli si generano da script Python per Blender (decisione dell'utente): arnia e componenti, telaini, **cavalletto portatelai**, api, regina, fuco, attrezzi, mani, elementi dell'ambiente.
- Gli script girano in headless (`blender -b -P`) con un comando npm; i GLB vanno in `public/models/` e **sono committati**, così build e CI non richiedono Blender.
- Le misure arrivano da `shared/dimensions.json` (3.2).
- Convenzioni: unità in metri nel GLB, asse Y verso l'alto, nomi dei nodi stabili e documentati perché il codice li cerca per nome, compressione della geometria (es. Draco o meshopt) se utile per il mobile.
- Il modello dell'**operaia** è `worker-bee.glb`, con radice `WorkerBee`, piedi a Y = 0 e testa verso +Z. I nodi sono nel contratto (`src/domain/model-contract.ts`) e in `blender/README.md`; le misure in `shared/dimensions.json` sotto `workerBee` sono valori di partenza (§12) *(tecnica)*. Ali, peli e ombra di contatto restano nascosti finché la loro texture non è caricata, perché il contorno sta nell'alfa *(tecnica)*.
- L'operaia ha un proprio set PBR in KTX2, `worker-bee`: un'unica immagine per tutte le parti, con la trasparenza di ali e peli nel canale alfa del colore base (ADR 0009) *(tecnica)*.
- Il modello del **fuco** è `drone-bee.glb`, con radice `DroneBee`, le stesse convenzioni e gli stessi nodi dell'operaia più `DroneBee_Eyes`, misure sotto `droneBee` e un proprio set PBR, `drone-bee`.
- Il modello della **regina** è `queen-bee.glb`, con radice `QueenBee`, le stesse convenzioni e gli stessi nodi dell'operaia più `QueenBee_Mark`, misure sotto `queenBee` e un proprio set PBR, `queen-bee`, dove la marca è bianca e prende il colore dall'app. Operaia, fuco e regina nascono dalla stessa funzione dello script, con forme e colori diversi *(tecnica)*.
- **Materiali PBR completi** (colore, rilievo, ruvidità, occlusione, metallo dove serve) generati e cotti negli script Blender, distribuiti come texture **KTX2**: 1K al livello Alto, 512 ai livelli inferiori (ADR 0009, decisione dell'utente).
- Il contenuto delle celle **non** è nel GLB: lo genera il codice a partire da 4.2.

---

## 10. Architettura del codice *(tecnica)*
- Logica di dominio pura in `src/domain/` (misure, stato della colonia, generazione dei favi, regole di comportamento), senza dipendenze da Three.js, con test unitari.
- Rendering e interazione in `src/features/<feature>`, servizi comuni in `src/core/`.
- Celle, opercoli, larve e api disegnati con **istanziazione** (InstancedMesh o shader) per reggere migliaia di elementi.
- Shader, materiali personalizzati e post-processing in **TSL** (ADR 0007); niente `ShaderMaterial` né GLSL scritto a mano.
- Il rendering avviene **su richiesta**: se nulla si muove, la scena non si ridisegna. Dalla fase 3, mentre sono visibili api vive (telaino in mano, cassa aperta, melario a terra, telaini sul cavalletto) la scena si disegna di continuo, perché le api non smettono di muoversi (decisione dell'utente, 2026-12-13, ADR 0011).
- Budget di prestazioni: vedi 12.1.

---

## 11. Qualità, processo e deploy

### 11.1 Test
- **Dominio**: misure, stato della colonia per mese e meteo, distribuzione dei contenuti dei favi (covata centrale, niente covata nel melario, determinismo del seme).
- **Browser** *(tecnica)*: controlli automatici che la scena si carichi, che l'arnia si apra e che un telaino si possa ispezionare.
- **Modelli**: gli script Blender esportano senza errori e i GLB contengono i nodi attesi.

### 11.2 Flusso di lavoro e Git
- Ogni fase del piano (11.4) diventa un **PRD** su GitHub (`/to-prd`), diviso in **ticket a fette verticali** (`/to-tickets`); le decisioni architetturali sono **ADR** in `docs/adr/` (`/to-adr`).
- I ticket si sviluppano con **auto-dev** (sviluppo + revisione con `/dev-loop`), una PR per ticket, PR impilate per i ticket dipendenti. Il merge lo fa sempre l'utente. Dettagli in `AGENTS.md`.
- CI su ogni PR: lint, formattazione, tipi, test, build.
- Ogni PR ha una **revisione da un agente indipendente** rispetto a ticket, ADR e questa specifica.

### 11.3 Deploy
- A ogni merge su `main` la CI costruisce il sito e lo pubblica su **GitHub Pages** (`erivello.github.io/bees`).
- Il build è statico e funziona anche su **Cloudflare Pages**, attivabile in seguito senza modifiche al codice.

### 11.4 Piano di lavoro
Ordine pensato per vedere presto l'arnia e un telaino ispezionabile. Le fasi 1–3 sono il **primo traguardo**.

| Fase | Contenuto | Risultato visibile |
|---|---|---|
| 0 | Questa specifica | — |
| 1 | Vite + TypeScript + Three.js, CI, deploy su Pages, `dimensions.json`, pipeline Blender, modelli dell'arnia, scena con telecamera orbitale, apertura dei componenti | Arnia Dadant online che si apre pezzo per pezzo |
| 1b | Qualità grafica e prestazioni: renderer WebGPU e TSL, GSAP, materiali PBR cotti in KTX2, livelli di qualità, cielo procedurale con ora, mese e meteo, pannello impostazioni, effetti per livello (12.1). Prima della fase 2, così celle e api nascono in TSL (decisione dell'utente, 2026-12-03) | Arnia realistica e fluida sul telefono di riferimento |
| 2 | Stato della colonia (primavera), generazione dei favi, telaini con celle istanziate, estrazione e ispezione del telaino | Telaino in mano con favo realistico |
| 3 | Modelli di operaia, fuco e regina; api istanziate che camminano sul favo con livelli di dettaglio; corte della regina; identificazione; trova la regina | Telaino coperto di api con la regina |
| 4 | Riordino dei telaini, melario aggiunto e tolto, componenti opzionali | Arnia gestibile come quella vera |
| 5 | Prima persona, attrezzi (leva, affumicatore, spazzola), mani guantate | L'apicoltore lavora con le mani |
| 6 | Apiario, vegetazione e fioriture per mese, pioggia visibile, stato della colonia per stagione (il selettore arriva nella fase 1b) | La stessa arnia a marzo e a dicembre |
| 7 | Nervosismo, volo dalla porticina, fumo, audio spaziale | Api che reagiscono a come si lavora |
| 8 | Comandi touch, rifinitura delle prestazioni su mobile | Simulatore usabile da tablet e telefono |

**Fase 2** è sviluppata a fette verticali (PRD #50). La prima fetta porta il percorso completo dominio → favo istanziato → estrazione → vista ravvicinata → ritorno: la colonia di primavera fissa di §4.3, le celle esagonali 3D del telaino in mano (vuota, opercolata, miele), il sollevamento di un telaino del nido con animazione GSAP quando melario ed escludiregina sono tolti, il sollevamento dei telaini del melario quando il coprifavo è tolto e il melario è ancora al suo posto, la rotazione libera nel close-up e il ritorno al proprio posto con un pulsante. Una fetta successiva aggiunge il pulsante «Gira», lo zoom con rotella o pizzico e l'etichetta del telaino tenuto con la numerazione (§6.3, R9, R10). Un'altra aggiunge il **cavalletto portatelai**, sempre presente a destra dell'arnia, su cui appendere i telaini ispezionati e da cui riprenderli in mano, con posto per tutti i 19 telaini e ritorno al proprio posto di origine (§3.1, §6.3, R11, R12). Un'altra impedisce di rimettere un componente mentre un telaino del suo box è fuori, in mano o sul cavalletto, con un messaggio che chiede di rimettere prima i telaini (§6.3, R13). Una fetta successiva aggiunge gli altri contenuti delle celle (§4.3). Un'altra aggiunge la scheda di identificazione delle celle del telaino tenuto (§6.3, R15). Un'altra fa mettere a fuoco la profondità di campo (livello Alto) sul telaino in mano, con ritorno al componente tolto per ultimo quando il telaino è appeso o rimesso a posto (§12.1, R14.a). Un'altra fetta porta il favo a tenere il budget su ogni livello: celle 3D sul telaino tenuto anche a Minimo, contenuti delle celle più semplici sui livelli bassi, telaini lasciati nell'arnia senza ombre a Basso e Minimo, e nuovi passi di estrazione, rotazione, appensione e rimessa dei telaini nella sequenza del benchmark (§12.1, R6, R16). Il resto del PRD arriva con le fette successive.

---

## 12. Prestazioni e punti aperti

### 12.1 Budget di prestazioni e livelli di qualità
Decisioni dell'utente, 2026-12-03 (ADR 0010, sostituita dalla ADR 0011 che le conferma):
- **Almeno 30 FPS** sul telefono di riferimento, **Xiaomi Redmi Note 12 Pro 5G**, e **60 FPS su desktop**. I 30 FPS valgono anche sulla ricaduta WebGL 2, per i dispositivi senza WebGPU.
- Quattro **livelli di qualità**, scelti in automatico in base al dispositivo e forzabili dal pannello impostazioni:

| Livello | Effetti | Contenuti del favo | Telaini nell'arnia | Texture |
|---|---|---|---|---|
| Alto | ombre morbide, occlusione nelle fessure (GTAO), antialiasing temporale, profondità di campo durante l'ispezione del telaino, bagliore (bloom) | celle 3D, dettaglio pieno *(tecnica)* | ombre | 1K |
| Medio | ombre morbide, antialiasing | celle 3D, dettaglio pieno *(tecnica)* | ombre | 1K o 512 *(tecnica)* |
| Basso | ombre semplici, niente post-processing | celle 3D, dettaglio ridotto *(tecnica)* | niente ombre *(tecnica)* | 512 |
| Minimo | niente ombre, risoluzione ridotta: quanto serve per i 30 FPS, anche senza WebGPU | celle 3D, dettaglio minimo *(tecnica)* | niente ombre (già spente) *(tecnica)* | 512 |

- Il **cielo procedurale** (skybox, sole e nuvole) è presente in **tutti** i livelli, Minimo incluso, e costa lo stesso su ogni livello *(tecnica)*.
- **Profondità di campo (livello Alto)**: mette a fuoco il **telaino in mano** mentre uno è tenuto, così il favo è nitido e l'arnia sullo sfondo sfocata; quando il telaino torna al suo posto o si appende al cavalletto, la messa a fuoco passa al **componente dell'arnia tolto per ultimo**, mentre è sollevato o appoggiato a terra, e si spegne quando non c'è né un telaino in mano né un componente tolto. Gli altri livelli (Medio, Basso, Minimo) non hanno profondità di campo (decisione dell'utente, 2026-12-10).
- Verifica: misura sul telefono di riferimento prima di chiudere una fase; durante lo sviluppo, rallentamento di CPU e GPU in Chrome *(tecnica)*.
- Da verificare sul telefono di riferimento: che Chrome abbia WebGPU attivo (`chrome://gpu`).
- Il pannello impostazioni ricorda nel browser il livello scelto, compreso quello forzato dall'utente: alla visita successiva riparte da lì invece che dalla scelta automatica (decisione dell'utente, 2026-12-03).
- Per i test, il parametro `?renderer=webgl` nell'URL forza la ricaduta WebGL 2; il backend attivo è scritto nella console *(tecnica)*.
- Per fissare il livello durante una misura, il parametro `?quality=high|medium|low|minimum` nell'URL ha la precedenza sulla scelta ricordata e non viene salvato *(tecnica)*.
- Per le misure, il parametro `?debug=1` nell'URL mostra un overlay con FPS, tempo per frame e numero di frame disegnati; la procedura di misura è in `AGENTS.md` *(tecnica)*.
- Scelta automatica del livello: su dispositivi touch (`navigator.maxTouchPoints > 0`) parte al massimo da Medio, e da Basso se ha meno di 4 core o meno di 4 GB; la ricaduta WebGL 2 parte sempre da Minimo. Soglie iniziali da tarare con le misure sul telefono di riferimento *(tecnica)*.
- L'occlusione nelle fessure (GTAO, livello Alto) non si applica al favo: il suo raggio è pensato per le fessure dell'arnia e renderebbe nere celle di pochi millimetri; le celle sono ombreggiate dalla loro geometria e dalle ombre, come agli altri livelli *(tecnica)*.
- Di notte (intensità del sole a zero) il sole non proietta ombre, così la scena non esegue un passaggio d'ombra inutile *(tecnica)*.
- Il parametro `?bench=1` nell'URL esegue una sequenza fissa (orbita, apertura dell'arnia, estrazione di un telaino, rotazione, appensione al cavalletto, rimessa e chiusura) e mostra FPS medi, 1% low, frame peggiore, backend, livello, draw call e superamento dei budget di 30 e 60 FPS; ogni passo dei telaini è una fase a sé nella tabella; si combina con `?renderer=webgl` e `?quality=` *(tecnica)*. Una seconda tabella dice, per ogni fase, **quando** cade il frame peggiore (ms dall'inizio della fase e se il telaino si prepara, qualcosa si muove o la scena è ferma), come si divide il suo tempo fra codice, disegno (JavaScript della chiamata di disegno) e attesa (GPU o browser), e quanti frame stanno sotto i 30 FPS *(tecnica, R16)*. La tabella dei risultati entra nello schermo del telefono tenuto in verticale e la finestra si può chiudere *(tecnica)*.
- Il **favo del telaino tenuto** ha celle esagonali 3D a **ogni livello**, compresi Minimo e la ricaduta WebGL 2 (decisione dell'utente, R6): le pareti e il fondo delle celle restano sempre 3D.
- Scendendo di livello diventano più semplici solo i contenuti nelle celle (uova, larve, polline, nettare) e le loro forme (opercoli a cupola, coppette reali): dettaglio pieno ad Alto e Medio, ridotto a Basso, minimo a Minimo *(tecnica)*.
- I **telaini lasciati nell'arnia** non hanno ancora il favo in questa fase, a nessun livello: la semplificazione è quindi la stessa ovunque. A Basso e Minimo non proiettano ombre (a Minimo le ombre sono già spente); il favo dei telaini **appesi al cavalletto** usa lo stesso dettaglio del livello attivo quando il telaino è stato estratto, perché si può riprendere in mano; a Minimo la scena intera è resa a scala ridotta, che semplifica anche il contenuto lontano *(tecnica, R6)*.
- Prima di chiudere la fase 2 la sequenza del benchmark con i passi sui telaini si misura sul telefono di riferimento e su desktop: ogni fase deve rispettare i 30 e i 60 FPS (R16). La misura sul telefono è obbligatoria; in sviluppo si usa il rallentamento della CPU in Chrome e la ricaduta WebGL 2 per il caso peggiore *(tecnica)*.
- Il giudizio sul budget tollera l'1% sotto la frequenza nominale (cioè passa da `target × 0,99` in su), per i display che aggiornano appena sotto (es. 59,94 Hz): con vsync, un'orbita a 59,94 FPS risulta comunque "sì" per i 60 FPS *(tecnica)*.
- Prima del primo frame interattivo la scena viene scaldata con tre disegni completi, ognuno in un frame di animazione distinto come nel ciclo vero, mentre è ancora visibile il messaggio di caricamento, poi si attende che la GPU abbia finito il lavoro accodato: così la compilazione degli effetti, l'upload delle texture e le pipeline rimandate al processo GPU non producono uno scatto al primo movimento *(tecnica)*. Durante la scaldata si disegna anche un favo di prova fuori scena, così il primo telaino sollevato non si blocca a compilare i materiali delle celle *(tecnica, R16)*.
- Il **favo di prova** resta in scena, nascosto, per tutta la sessione: i suoi oggetti di render tengono in cache la pipeline e il programma delle celle, che senza di essi verrebbero liberati e ricompilati al primo sollevamento vero (circa 200 ms sul telefono di riferimento). I materiali delle celle sono condivisi fra tutti i favi, così anche i sollevamenti successivi non ricompilano nulla *(tecnica, R16)*.
- Dopo la preparazione della faccia nascosta, durante il sollevamento e poi in mano, il **favo disegna per intero una sola faccia per volta**, quella che si apre verso la camera; dell'altra restano solo le celle del bordo (circa l'8%), perché dall'alto lo spessore del favo si vede nella fessura sotto il portafavo. Le due facce stanno ai due lati della nervatura mediana e hanno lo stesso profilo, quindi la silhouette non cambia e l'ombra cambia appena (perde solo la profondità delle celle nascoste), ma il renderer disegna circa metà delle celle. Vale anche per i telaini appesi al cavalletto: le due facce guardano in direzioni opposte, quindi la camera ne vede sempre una sola, e quella mostrata cambia mentre si orbita *(tecnica, R16)*.
- La **geometria delle celle è indicizzata**: gli angoli con stessa posizione, normale e colore sono un solo vertice, i fondi e gli opercoli piatti sono esagoni di quattro triangoli e i triangoli degeneri sono scartati. L'aspetto è identico, ma una faccia del telaino n. 4 passa da circa 519.000 a 204.000 vertici a Medio e da 381.000 a 186.000 a Minimo *(tecnica, R16)*.
- La **mappa delle ombre si ridisegna solo quando cambierebbe**: prima di ogni disegno si confrontano oggetti visibili, chi proietta ombra, posizioni e sole con il disegno precedente. Orbitare o tenere fermo un telaino non la ridisegna. Ciò che si muove solo dentro uno shader o nelle matrici delle istanze non è visto da questo confronto: chi lo introduce (per esempio le api che camminano, fase 3) deve chiedere l'aggiornamento o non proiettare ombra *(tecnica, R16)*.
- Prima della salita il telaino resta fermo nella cassa: la faccia rivolta verso la camera è costruita e inviata al renderer fuori dalla vista in più disegni. I primi disegni separano generazione della colonia, geometrie dei soli contenuti presenti e raggruppamento delle celle; poi ogni disegno invia al massimo **due mesh istanziate**, ciascuna con non più di **800 celle** (massimo 1600 celle per disegno). Una faccia si conclude prima di iniziare l'altra, anche se ha pochi tipi di celle. Di norma la salita comincia nel disegno successivo al completamento della prima faccia, senza aggiungere altre mesh in quel disegno; la seconda faccia viene preparata fuori dalla vista durante la salita, una mesh per disegno, e mostrata solo dopo il suo primo disegno completo. Se la camera parte **dietro** il telaino ma finisce davanti, si completano entrambe le facce prima di iniziare la salita, così nemmeno a un frame rate molto basso la camera attraversa un favo incompleto. In questo caso, a Medio, l'attesa dopo il tocco è di **26 disegni** per i telaini di covata dal n. 3 al n. 8 (circa 0,43 s a 60 FPS e 0,87 s a 30 FPS) e di 11–16 disegni per gli altri: l'attesa è accettata (decisione dell'utente, 2026-12-29). Fino alla preparazione completa la faccia già pronta resta visibile, così non si vede mai un favo che si riempie progressivamente e «Gira» e l'appensione non caricano la faccia nascosta per la prima volta. A Medio, con la camera davanti, il telaino di covata centrale n. 4 richiede **10 disegni prima della salita**, il laterale n. 1 **6**, il telaino da melario n. 5 **5**; anche gli altri telaini del nido e del melario seguono gli stessi limiti per mesh e per faccia. A 30 FPS sono rispettivamente circa 333, 200 e 167 ms prima della salita di 0,8 s (circa 24–25 disegni), che porta alla comparsa dei pulsanti; la faccia nascosta del n. 4 viene preparata in 15 disegni, entro la salita. Un favo ripreso dal cavalletto conserva i buffer già preparati. La preparazione procede solo nei disegni richiesti dal gesto e termina a favo completo; poi il telaino in mano continua a ridisegnarsi solo per le sue api vive (ADR 0011), mentre senza api in vista la scena resta a riposo. Geometrie e buffer delle istanze appartengono a ogni favo e vengono liberati al suo ritorno nell'arnia, anche se la preparazione è stata interrotta; i materiali restano condivisi *(tecnica, R16, ADR 0011)*.
- Le **api vive** cambiano la regola del disegno su richiesta (ADR 0011): con un telaino in mano il favo e le sue api sono sempre in vista, quindi la scena si disegna a ogni frame; con l'arnia chiusa e nessun telaino in mano, a riposo la scena non produce frame *(decisione dell'utente, R6.b, ADR 0011)*. In questa fetta le api vivono solo sul telaino in mano; il telaino appeso al cavalletto non mostra api (i loro buffer restano pronti per quando torna in mano) finché i livelli di dettaglio non portano le versioni semplificate, e allora la regola si estenderà al suo favo nel campo visivo. Le api delle due facce si preparano in disegni diversi: un disegno sceglie i posti dei fuchi e piazza tutte le api (due disegni distinti sulle facce con più di 500 api; la faccia della regina ne usa uno in più, prima, per il suo percorso e la corte), i successivi scelgono percorsi e quota degli opercoli per non più di 500 api ciascuno, e un altro crea i buffer delle istanze. Questi passi condividono i disegni già previsti per costruire il favo dopo i primi due più pesanti: i **10, 6 e 5 disegni prima della salita** del nido centrale, laterale e melario restano invariati. Ogni faccia appare soltanto dopo un disegno completo del favo con le sue api; interrompere la preparazione libera i buffer già creati. La scelta dei percorsi usa una griglia locale e posizioni campionate in cache, e un favo campione, con un'operaia, un fuco e la regina con la sua corte per faccia, scalda il codice dei percorsi e i materiali di tutti durante il caricamento; anche il percorso della regina e la sua corte si calcolano lì una volta sola, così sollevare il suo telaino non costa di più *(tecnica, R16)*. Il tempo dello shader avanza solo con i disegni visibili ed è limitato per disegno, così non salta dopo una scheda nascosta o un periodo di inattività; le api non proiettano ombre e gli spostamenti per istanza mantengono i vettori di moto dell'antialiasing temporale *(tecnica)*.

### 12.2 Punti aperti da verificare
- **Misure Dadant-Blatt** (3.2): le misure esterne sono decise (disegno Pitarresi "Nomadismo 10 T", 2026-12-03). Restano da confermare con l'utente:
  - larghezza della traversa inferiore (ora 25 mm);
  - sezione della scanalatura del foglio cereo (circa 2 × 4 mm, non modellata);
  - profondità **orizzontale** della battuta, cioè di quanto l'aletta entra nella parete (`rebateDepth`, ora 10 mm);
  - spazio ape (`beeSpace`, ora 10 mm);
  - passo dei telaini di nido (`frameSpacing`, ora 38,5 mm) e di melario (ora 42,7 mm);
  - spessore e altezza dei denti dei distanziatori (`castellationThickness` 1 mm, `castellationHeight` 4 mm).
- **Misure del fondo** (3.1–3.2): fondo antivarroa, cassettino, predellino e riduttore di porticina in `shared/dimensions.json` sono valori di partenza da confermare con l'utente. Anche la corsa del cassettino (`traySlideDistance`, 470 mm) e la sezione dei traversi (`runnerWidth` 40 × `runnerHeight` 30 mm) sono valori di partenza; il predellino è largo 395 mm per stare tra le paretine della tettoia. Il cassettino (lamiera zincata) si sfila dal retro attraverso una fessura nel bordo posteriore del fondo: direzione e materiale decisi dall'utente il 2026-12-03; la fessura e la corsa restano valori di partenza. Il cassettino è piegato in lamiera: lo spessore della lamiera (`traySheetThickness`, 2 mm) e l'altezza dei bordi ripiegati (`trayRimHeight`, 18 mm), che insieme danno l'altezza del cassettino (`trayHeight`, 20 mm), sono valori di partenza. Le sezioni dei telaini sono invece decise (3.2) e non sono più un punto aperto.
- **Misure della parte alta** (3.1–3.3): sono valori di partenza da confermare con l'utente, tutti in `shared/dimensions.json`:
  - escludiregina a barrette: diametro e passo dei fili e larghezza e spessore delle traversine (la struttura è decisa, 3.2);
  - tettoia sopra la porticina: sporgenza (`projection` 100 mm), inclinazione (`slopeDegrees` 10°), altezza di fissaggio dal fondo della cassa (`mountHeight` 265 mm), risvolto (`backFlangeHeight` 35 mm), gocciolatoio (`frontLipHeight` 20 mm), ali laterali della lamiera (`sideFlangeHeight` 25 mm), paretine laterali in legno (spessore `sidePanelThickness` 20 mm, sporgenza dal frontale `sidePanelDepth` 80 mm, quanto il predellino) e sezione del listello (`battenHeight` 40 × `battenDepth` 20 mm);
  - coprifavo a cassetta: altezza (75 mm), spessore della tavola di fondo (`boardThickness` 10 mm), larghezza della cornice (`rimWidth` 20 mm) e **diametro del foro del nutritore** (`holeDiameter` 40 mm, dal disegno di riferimento);
  - tetto: orlo inferiore (`hemHeight` 8 mm, `hemDepth` 5 mm), pieghe d'angolo (`cornerFoldWidth` 15 mm) e sezione del telaio in legno (`frameWidth` 25 mm); l'altezza del telaio è derivata perché le fasce arrivino al bordo del melario;
  - ferramenta: maniglia pieghevole (`handleWidth` 140 mm, `handleHeight` 60 mm, `handleThickness` 6 mm, `handleArmWidth` 16 mm, `handleGripHeight` 16 mm), incavo del melario (`handholdWidth` 140 mm, `handholdHeight` 50 mm, `handholdDepth` 12 mm, `handholdLinerThickness` 2 mm) e clip da nomadismo (`cornerClipWidth` 45 mm, `cornerClipHeight` 40 mm, `cornerClipThickness` 3 mm, sporgenza `cornerClipProud` 0,2 mm). Sul fondo le clip hanno gambe più corte (`bottomBoardCornerClipWidth` 15 mm) per lasciare liberi la porticina e la fessura del cassettino; le clip finiscono a filo del bordo superiore dei pezzi, così non invadono il pezzo sopra.
- **Spazio ape e battuta dei portafavi** (3.2): decisione presa il 2026-12-02 (issue #14). I telaini sono a freddo e stanno appesi con le alette del portafavo su battute ricavate nelle pareti della cassa, con spazio ape standard sotto le traverse inferiori e sopra i portafavi. Nel melario (173 mm, telaino da 160) la divisione è decisa dall'utente il 2026-12-03: 10 mm sopra i portafavi e 3 mm sotto le traverse inferiori; lo spazio ape vero e proprio sotto la traversa è quello sopra i telaini del nido, attraverso l'escludiregina (17,2 mm, con l'escludiregina a barrette da 4,2 mm).
- **Posizione dei componenti tolti dall'arnia** (6.3): `restClearance`, `restSpacing` e `liftHeight` in `shared/dimensions.json` e la disposizione in fila a terra sul lato sinistro (‑X), in ordine di ispezione, sono valori di partenza da confermare con l'utente.
- **Misure del cavalletto portatelai** (3.1, 6.3): sono valori di partenza da confermare con l'utente, tutti in `shared/dimensions.json` sotto `frameRack`: passo tra i telaini (`slotSpacing` 30 mm), margine alle estremità (`endMargin` 60 mm), sezione delle due guide e altezza del loro piano (`railWidth` 16 mm, `railThickness` 40 mm, `railHeight` 450 mm), sezione delle quattro gambe (`legWidth` 30 mm, `legDepth` 30 mm), traversine di collegamento (`braceHeight` 50 mm a `braceElevation` 120 mm) e distanza dall'arnia (`clearance` 150 mm). I posti sono derivati dai telaini delle due casse: 19 in tutto.
- **Misure del favo e della fase 2** (3.2, 4.3): sono valori di partenza da confermare con l'utente, tutti in `shared/dimensions.json`: profondità della cella (`comb.cellDepth` 12 mm), distanza dell'opercolo dall'apertura (`comb.wallThickness` 0,4 mm), spessore della nervatura mediana (`comb.midribThickness` 1 mm), margine del favo dal telaio (`comb.margin` 6 mm), altezza degli opercoli piatti (`comb.cappingHeight` 1,5 mm) e a cupola (`comb.droneCappingHeight` 3,2 mm), larghezza e profondità delle coppette reali (`comb.queenCupWidth` 8 mm, `comb.queenCupDepth` 9 mm), frazione di foglio cereo non costruito sui telaini laterali (`comb.foundationExtent` 60%), altezza di sollevamento del telaino (`inspection.frameLiftHeight` 450 mm, scelta perché un telaino ruotato passi sopra il bordo del nido) e distanza della vista ravvicinata (`inspection.closeUpDistance` 650 mm). La misura delle celle da operaia (5,4 mm) e quella delle celle da fuco (6,4 mm) sono invece decise (3.2).
- **Colore della cera** (4.4): i colori proposti nella PR della fase 2 sono valori di partenza da approvare con l'utente. Il rendering li definisce in un unico punto per poterli ritoccare facilmente.
- **Marcatura della regina** (5.1): **decisa dall'utente**: marcata, blu, nata nel 2025 (PRD #79, R3).
- **Misure e andatura della regina** (5.2, 5.3, 9): sono valori di partenza da confermare con l'utente; le misure sono in `shared/dimensions.json` sotto `queenBee` (corpo 18,3 mm: addome 11,6, torace 4,5, testa 2,2; ali anteriori 9,2 mm; marca 2,9 mm).
- **Misure dell'operaia** (5.2, 9): sono valori di partenza da confermare con l'utente, in `shared/dimensions.json` sotto `workerBee` (corpo 12,4 mm: addome 6,5, torace 3,9, testa 2).
- **Misure del fuco** (5.2, 9): sono valori di partenza da confermare con l'utente, in `shared/dimensions.json` sotto `droneBee` (corpo 15,6 mm: addome 8, torace 5, testa 2,6; ali anteriori 11 mm).
- **Quota di fuchi** per telaino (5.2): 6% covata, 2,5% scorte, 1% laterali, 0,2% melario sono valori di partenza da tarare con l'utente, entro il 3–5% della colonia.
- **Numero di api**: popolazione per stagione e quante api per faccia di telaino, da tarare con l'utente. Il ticket #80 parte da circa 1000 api per faccia sui telaini di covata centrali, 500 sui telaini di scorte, 300 sui telaini laterali e 250 sui telaini del melario (§5.2).
- **Cloudflare Pages**: decidere se usarlo al posto di, o insieme a, GitHub Pages.
