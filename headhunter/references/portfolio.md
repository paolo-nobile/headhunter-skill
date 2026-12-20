# Fase 3 – Il portfolio

Obiettivo: prove concrete del livello della persona, da allegare alle candidature e da mostrare ai colloqui. Serve soprattutto a chi ha lavorato sopra il proprio titolo: il portfolio dimostra ciò che il titolo non dice.

## 1. Inventario: tutto ciò che la persona ha prodotto

Chiedi, ruolo per ruolo e fuori dal lavoro: cosa hai fatto che si può vedere, leggere o usare? Le persone ricordano le campagne, ma dimenticano la presentazione rifatta per la direzione, le procedure scritte, la dashboard, il video girato con il telefono per un evento, il sito fatto per un'associazione.

| Pezzo | Ruolo / anno | Cosa ho fatto io | Risultato | Mostrabile? | File disponibili | Per quali ruoli |
|---|---|---|---|---|---|---|

**Mostrabile?**
- **Sì:** materiale pubblico o proprio.
- **Con permesso:** materiale interno di un ex datore di lavoro (chiedere per iscritto).
- **Da rifare:** materiale riservato. Si rifà da zero in forma anonima: struttura e ragionamento sì, dati interni no (nessun numero di clienti, nessun nome).
- **No:** contiene dati personali di altri, segreti aziendali, o si basa su dati con termini d'uso restrittivi.

Annota i crediti: foto di un fotografo, dati di una fonte esterna (con link e nome), lavoro fatto in gruppo.

## 2. Scegliere 4-6 pezzi

Per ogni direzione target, scegli i pezzi che dimostrano le competenze richieste più spesso negli annunci (vedi la lettura del mercato nell'assessment). Meglio quattro pezzi forti che dieci deboli. Un pezzo è forte se ha un problema chiaro, un ruolo personale chiaro e un risultato.

## 3. Struttura di ogni pezzo (una pagina)

1. **Titolo** che dice cosa e per chi.
2. **Il problema** di partenza (2-3 righe).
3. **Cosa ho fatto** (passi, scelte, strumenti).
4. **Risultato** con numeri verificati (2-3 riquadri con i numeri chiave).
5. **Cosa dimostra** per il ruolo target (una riga).
6. **Immagini** se ci sono (facoltative: il pezzo deve reggere anche senza).

La prima pagina ha nome, sottotitolo, una frase su come leggere il documento ("tutti i numeri sono verificati; non mostro materiale riservato"), l'indice e i contatti.

## 4. Produrre il PDF

Il modello è `portfolio/portfolio.html` (A4, stampabile). Si genera il PDF con:

```
cd portfolio && node build.js
```

Lo script usa Chrome o Edge in modalità headless, già presenti sulla maggior parte dei computer. Le immagini vanno in `portfolio/img/`; quelle mancanti vengono nascoste.

Versione online (facoltativa): lo stesso contenuto può diventare una pagina web privata da condividere con un link.

## 5. Regole

- Ogni numero del portfolio deve essere nell'archivio dei fatti verificati.
- I progetti personali si descrivono nello stato reale; ciò che è previsto si scrive come "prossimi passi".
- Se il pezzo è un case study riservato rifatto, dillo nella prima riga ("versione rifatta per questo documento: nessun dato interno").
- Il portfolio si aggiorna quando nasce un pezzo nuovo (un progetto di un corso, un lavoro per un amico, una nuova funzione dell'app).
