# CV, lettere e registro

Ogni versione del CV è un file di contenuti in `variants/`. `render.js` impagina tutte le versioni nello stesso modo (A4, colonna singola, compatibile ATS).

| Versione | File | Uso |
|---|---|---|
| `esempio-it` | `out/CV_Anna_Esempio_Marketing_IT` | esempio con dati inventati: da copiare |

## Installare (una volta)

Servono Node.js e, per i PDF, LibreOffice (`soffice`; si può indicare il percorso con la variabile `SOFFICE`).

```
npm install
```

## Generare i file

```
node build.js                 # tutte le versioni
node build.js esempio-it      # una sola versione
node letter.js esempio        # una lettera da letters/esempio.js
node registro.js ../ricerche/Registro_candidature.xlsx 12   # registro con obiettivo di 12 candidature al mese
```

Per una nuova candidatura: copia la versione più vicina in `variants/`, cambia `file` e adatta i testi all'annuncio, usando solo i fatti verificati di `CONTESTO.md`. Poi aggiungi una riga alla tabella qui sopra.

Opzioni di ogni versione: `photo` (`true` per `foto.png`, oppure un percorso), `bodySize` (20 = 10pt, 21 = 10.5pt), `airy` (più interlinea, per le versioni su due pagine), `extra` (sezione aggiuntiva).

Il generatore si ferma se nel testo c'è qualcosa della tabella "Da non dichiarare" di `CONTESTO.md`, o un fatto ancora segnato `[?]` (il controllo è in `controllo.js`).

Regola delle pagine: una pagina piena a 10pt, oppure due pagine a 10.5pt con `airy: true` e la seconda piena almeno a metà.
