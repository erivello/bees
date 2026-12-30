# Bees — istruzioni per gli agenti

Simulatore 3D di apicoltura nel browser (Three.js + TypeScript + Vite): un apicoltore apre un'arnia Dadant-Blatt realistica e ispeziona telaini, favi, api e regina.

## Fonte di verità

- **[docs/SPEC.md](docs/SPEC.md)** contiene tutte le decisioni di prodotto e di architettura. Leggi le sezioni che riguardano il tuo lavoro prima di iniziare.
- Le scelte non marcate _(tecnica)_ sono **decise dall'utente**: non cambiarle.
- Le scelte _(tecnica)_ si possono cambiare, motivandolo nella descrizione della PR.
- Se un caso non è coperto dalla specifica, **chiedi, non inventare**. Se la decisione viene presa, aggiorna la specifica nella stessa PR.

## Struttura

```
src/core/          renderer, loop, input, asset, i18n
src/domain/        logica pura (misure, colonia, favi, comportamenti)
src/features/      hive, frame, comb, bees, inspection, tools, environment, audio, ui
blender/           script Python che generano i modelli GLB
public/models/     GLB generati (committati)
shared/            dimensions.json, condiviso tra Blender e TypeScript
docs/              SPEC.md, adr/ (ADR)
```

## Comandi

> Node LTS (versione esatta in `.nvmrc`: usa `nvm use` prima di `npm install`, così `package-lock.json` resta allineato alla CI). Blender serve solo per rigenerare i modelli (`brew install --cask blender`).

```sh
nvm use            # allinea Node alla versione di .nvmrc
npm ci             # installa le dipendenze dal lockfile
npm run dev        # server di sviluppo (http://localhost:5173/bees/)
npm run build      # typecheck + build di produzione in dist/
npm run preview    # anteprima della build
npm run lint       # ESLint
npm run format     # Prettier, scrive i file
npm run format:check  # Prettier, solo controllo (usato dalla CI)
npm run typecheck  # TypeScript senza emit
npm test           # test unitari con Vitest
npm run models     # rigenera i GLB in public/models/ (richiede Blender)
```

La CI (`.github/workflows/ci.yml`) esegue lint, controllo formattazione, tipi, test e build su ogni pull request e su ogni push a `main`. Non richiede Blender: i GLB sono committati.

Al push su `main` il workflow di deploy (`.github/workflows/deploy.yml`) riesegue gli stessi controlli, costruisce il sito e lo pubblica su GitHub Pages (`https://erivello.github.io/bees/`, sottocartella `/bees/`). Va impostato una tantum nelle impostazioni del repo: Settings → Pages → Source: **GitHub Actions**.

## Regole sul 3D

- Le misure dell'arnia stanno **solo** in `shared/dimensions.json`: nessun numero magico nel codice o negli script Blender.
- I modelli si generano **solo** dagli script in `blender/`: non modificare i GLB a mano. Se cambi uno script, rigenera e committa i GLB nella stessa PR.
- Il contenuto delle celle lo genera il codice dallo stato della colonia (SPEC 4), non è nei modelli.
- Molti oggetti uguali (celle, opercoli, larve, api) si disegnano con **istanziazione**, mai come mesh separate.
- Le prestazioni su mobile sono un requisito: niente regressioni evidenti senza motivazione nella PR.

## Misura delle prestazioni

La scena si disegna solo su richiesta (SPEC 12.1, ADR 0011): a riposo, senza api vive in vista, non produce frame; con api in vista si disegna di continuo. Per controllarlo e per misurare i 30/60 FPS:

- **Benchmark scriptato**: apri `http://localhost:5173/bees/?bench=1`. Esegue sempre la stessa sequenza (orbita per 4 s, apre l'arnia in ordine di ispezione, estrae un telaino, lo gira, lo appende al cavalletto, lo rimette e richiude l'arnia) e alla fine mostra FPS medi, 1% low, frame peggiore, backend attivo (WebGPU o WebGL 2), livello di qualità, draw call massime e se ogni fase rispetta i budget di 30 e 60 FPS; i passi sui telaini sono fasi a sé nella tabella. Una seconda tabella dice quando cade il frame peggiore di ogni fase e come si divide fra codice, disegno e attesa di GPU o browser: usala per trovare la causa di uno scatto prima di correggerlo. Si combina con `?renderer=webgl` e con `?quality=high|medium|low|minimum` per fissare il livello. Il benchmark usa il rendering continuo solo mentre gira: quando finisce la scena torna a disegnarsi su richiesta.
- **Overlay di debug**: apri `http://localhost:5173/bees/?debug=1`. Mostra FPS, tempo per frame e numero di frame disegnati. A scena ferma il contatore non cresce; durante orbita, zoom, lo smorzamento finale e le animazioni cresce in continuazione. Funziona anche insieme a `?renderer=webgl`.
- **Telefono di riferimento** (Xiaomi Redmi Note 12 Pro 5G): apri la build su Chrome, verifica in `chrome://gpu` che WebGPU sia attivo, poi esegui `?bench=1` al livello automatico e ripeti con `?renderer=webgl&quality=minimum`. Registra la tabella finale e annota WebGPU attivo o no nella PR.
- **Su desktop**: apri `?bench=1` al livello Alto (automatico o `?quality=high`) e verifica 60 FPS; ripeti con `?renderer=webgl&quality=minimum` per il caso peggiore. Con Chrome DevTools, scheda Performance, usa il _CPU throttling_ a 4× o 6× per simulare un telefono lento; Chrome non offre un throttling GPU diretto, quindi la ricaduta WebGL 2 con `?renderer=webgl` resta il caso peggiore del budget.
- La misura sul telefono di riferimento è obbligatoria prima di chiudere una fase; le misure fatte in sviluppo con il throttling e in headless (SwiftShader) sono indicative, non rappresentative di una GPU reale.

## Codice e test

- Logica di dominio pura in `src/domain/`, senza dipendenze da Three.js, con test unitari.
- La generazione della colonia e dei favi è **deterministica** a parità di seme.
- Interfaccia solo in italiano, ma con tutte le stringhe nei file di traduzione.
- Nessun segreto nel repo.

## Flusso di lavoro

- Il lavoro parte da **ticket su GitHub**: PRD (issue con label `prd`) → ticket a fette verticali (sub-issue), creati con `/to-prd` e `/to-tickets`. I ticket sono in inglese e includono criteri di accettazione e vincoli ADR.
- **ADR** in [docs/adr/](docs/adr/): le decisioni architetturali accettate sono vincoli. Violarne una è un problema bloccante in revisione; per cambiarla serve un nuovo ADR che la sostituisca, deciso dall'utente.
- Sviluppo automatico con `auto-dev <numero PRD>`: un ticket per giro, sviluppo + revisione con `/dev-loop`, una PR per ticket.

## Flusso Git

- Branch di default: `main`. Mai push diretti su `main`, mai merge da parte degli agenti: ogni PR la revisiona e la unisce l'utente.
- Branch per ticket: `auto-dev/<n>-<slug>` (creati da auto-dev) o `feature/<n>-<slug>` se a mano. Un ticket bloccato da un altro con PR aperta parte dal branch di quella PR (PR impilate).
- La descrizione della PR contiene `Closes #<n>`.
- Commit in stile Conventional Commits (`feat(scope): ...`, `fix(scope): ...`).
- Ogni PR deve avere la CI verde e una revisione indipendente rispetto a ticket, ADR e specifica, con i problemi risolti prima del merge.
- Il tracker è indicato nel blocco `## Ticketing` di `CLAUDE.md`.
