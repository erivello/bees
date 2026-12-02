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

Al push su `main` il workflow di deploy (`.github/workflows/deploy.yml`) riesegue gli stessi controlli, costruisce il sito e lo pubblica su GitHub Pages (`https://erivello.github.io/bees/`, sottocartello `/bees/`). Va impostato una tantum nelle impostazioni del repo: Settings → Pages → Source: **GitHub Actions**.

## Regole sul 3D

- Le misure dell'arnia stanno **solo** in `shared/dimensions.json`: nessun numero magico nel codice o negli script Blender.
- I modelli si generano **solo** dagli script in `blender/`: non modificare i GLB a mano. Se cambi uno script, rigenera e committa i GLB nella stessa PR.
- Il contenuto delle celle lo genera il codice dallo stato della colonia (SPEC 4), non è nei modelli.
- Molti oggetti uguali (celle, opercoli, larve, api) si disegnano con **istanziazione**, mai come mesh separate.
- Le prestazioni su mobile sono un requisito: niente regressioni evidenti senza motivazione nella PR.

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
