# Portali e aziende da controllare – <regione>

Lista per la scansione degli annunci (`ricerche/Scansione_annunci.md`), costruita con il metodo della fase 5 della skill `headhunter`.

- **Classifica delle aziende, da 1 a 100, con tutti i voti:** `Cruscotto.html` (nel browser) o `Classifica.md`. I dati stanno in `dati/aziende.json`.
- **Priorità 1** (70 o più): si seguono da vicino e si cerca un contatto. **Priorità 2** (55-69) e **da osservare** (40-54): bastano i loro annunci.
- **Tutte le aziende della regione,** con attività, sito e pagina "lavora con noi": `dati/censimento.csv` (solo su questo computer); quelle già controllate stanno in `dati/siti.csv`, che va in Git.
- **(verificare):** presenza in regione o della funzione da confermare alla prima scansione.

Quando una sessione trova la pagina carriere ufficiale di un'azienda, **scrive il link in `dati/aziende.json`** e nel censimento, con `stato_carriere` = `aggiunta a mano`.

---

## 1. Portali e fonti

I portali della zona li legge `ricerca.js`, e il cruscotto dice quali non ha potuto leggere. Qui solo ciò che non sta su un portale: agenzie, concorsi comunali, giornali, newsletter.

| Fonte | Note |
|---|---|
| | |

---

## 2. Aziende

Punteggi e link sono nella classifica. Qui una lettura per settore.

### <Settore>
<Una riga sul settore nella regione, sui ruoli realistici e sulle aziende da guardare per prime.>

---

## 3. Frequenza

- **<giorni>:** la ricerca completa (`Scansione_annunci.md`): portali, siti delle aziende e pagine "lavora con noi".
- **Una volta a settimana:** a mano, le fonti della sezione 1.
- **Una volta al mese:** aggiornamento del censimento (`censimento.js`).

---

## 4. Ruoli da cercare

### <Direzione principale>
| Ruolo | Dove ha più senso | Quanto è in linea |
|---|---|---|

### <Seconda strada>
| Ruolo | Dove ha più senso | Quanto è in linea |
|---|---|---|

### Da evitare

---

## 5. Mercato nascosto

| Azienda | Perché scriverle senza un annuncio | Contatto possibile | Stato |
|---|---|---|---|
