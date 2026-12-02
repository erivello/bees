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
Y verso l'alto.

## Contratto dei nodi

Il codice TypeScript carica i GLB e cerca i nodi per nome. I nomi sono stabili e
documentati qui; cambiarli richiede di aggiornare codice e test insieme.

### `public/models/brood-box.glb`

| Nodo                 | Descrizione                                     |
| -------------------- | ----------------------------------------------- |
| `BroodBox`           | radice del nido Dadant-Blatt                    |
| `BroodBox_Floor`     | fondo solido                                    |
| `BroodBox_WallFront` | parete anteriore (+Z dopo l'esportazione Y up)  |
| `BroodBox_WallBack`  | parete posteriore (‑Z dopo l'esportazione Y up) |
| `BroodBox_WallLeft`  | parete sinistra (‑X)                            |
| `BroodBox_WallRight` | parete destra (+X)                              |

Il test `tests/models.test.ts` verifica che il GLB committato contenga questi
nodi, che le misure siano in metri e che l'asse Y sia quello verticale, senza
bisogno di Blender.
