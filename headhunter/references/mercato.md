# Fase 5 – Mappa del mercato locale

Obiettivo: sapere dove guardare. La zona, le famiglie di ruoli da cercare e le aziende della regione, con un **punteggio da 1 a 100** che dice quanto conviene cercare lì e il link alla pagina carriere. Il risultato sono i dati in `ricerche/dati/`, le due viste `ricerche/Cruscotto.html` e `ricerche/Classifica.md`, e `ricerche/Aziende_target.md` per portali, ruoli e frequenze.

Perché: molte aziende grandi pubblicano prima, o solo, sul proprio portale carriere; molti posti locali non arrivano mai su LinkedIn; e mandare candidature a freddo nel posto sbagliato è il modo più rapido per fare centinaia di candidature e pochissimi colloqui.

## Indice
1. Il perimetro
2. L'universo delle aziende: dove trovarle
3. Il punteggio delle aziende
4. Portali e fonti di annunci
5. Ruoli da cercare
6. Mercato nascosto: rete e candidature spontanee
7. Come fare la ricerca
8. Modello di `Aziende_target.md`

---

## 1. Il perimetro

Dai vincoli della fase 1:
- **Area principale:** comuni raggiungibili entro il pendolarismo massimo.
- **Fuori area:** solo sopra la soglia di trasferimento (es. "fuori regione solo ruoli che pagano almeno X").
- **Remoto o ibrido:** per aziende di altre regioni, con quanti giorni in sede.
- **Lingue** in cui la persona può lavorare.

## 2. L'universo delle aziende: dove trovarle

**Se la regione ha un registro delle imprese aperto, parti da lì:** il censimento completo, con attività, sito e pagina "lavora con noi" di ogni azienda, è descritto in `territorio.md` (per il Ticino è già fatto, per il resto della Svizzera si crea con un comando). Così nessuna azienda iscritta viene dimenticata.

Il registro però non dice chi ha bisogno del profilo. Per scegliere quali aziende valutare, e per aggiungere quelle che il registro non contiene, usa queste fonti, in ordine di utilità:

1. **Chi ha già assunto il profilo.** Cerca su LinkedIn persone con i titoli target nella regione (es. "digital marketing" + città): le aziende dove lavorano hanno la funzione **in loco**. È il segnale più forte, perché molte multinazionali hanno nella regione solo logistica o produzione.
2. **Chi ha pubblicato ruoli simili negli ultimi 6-12 mesi** sui portali (anche annunci scaduti): la funzione esiste e ruota.
3. **Elenchi dei maggiori datori di lavoro** della regione: ufficio di statistica, camera di commercio, agenzia di promozione economica, classifiche dei giornali locali.
4. **Settori caratteristici della regione** (distretti, poli, cluster): ogni regione ha i suoi, spesso poco visibili da fuori (es. sedi europee della moda, società di trading, raffinerie, pharma, centri di ricerca).
5. **Settore pubblico e para-pubblico:** amministrazione regionale e comunale, università, ospedali, aziende di trasporto ed energia. Spesso stipendi buoni e strutture chiare.
6. **Ecosistemi in crescita:** incubatori, parchi tecnologici, startup finanziate, programmi pubblici di innovazione.
7. **Notizie:** nuove sedi, trasferimenti, espansioni, ma anche **chiusure e riduzioni** (un'azienda famosa può aver lasciato la regione: va sempre verificato che sia ancora attiva lì).
8. **Rete della persona:** ex colleghi, compagni di studio, conoscenti: dove lavorano oggi?

## 3. Il punteggio delle aziende

Le 30-60 aziende più promettenti si valutano per prime. **Le altre non si lasciano:** `ricerca.js` legge anche i loro siti, e un'azienda con un annuncio adatto si valuta quel giorno. Ognuna riceve un punteggio da 1 a 100, calcolato dallo script su 15 criteri in quattro gruppi: *hanno bisogno di te? ti conviene? come si sta dentro? riesci a entrarci?* Criteri, pesi, regole per i voti e formato dei dati sono in **`punteggi.md`: leggilo prima di dare il primo voto.**

In breve:
1. per ogni azienda raccogli le prove (sezione 7) e scrivile in `ricerche/dati/aziende.json`, con un voto da 0 a 10 e la fonte per ogni criterio;
2. lascia vuoto ciò che non sai: conta come neutro e allarga la fascia;
3. lancia `node <skill>/scripts/punteggi.js --cartella <spazio>`;
4. mostra alla persona il cruscotto e chiedile di correggere i voti che non la convincono. Spesso conosce l'azienda meglio delle fonti pubbliche.

**Presenza non confermata:** se non è certo che l'azienda sia attiva in zona, scrivi "(verificare)" nelle note e non dare il voto a `funzione_in_loco`. La prima scansione lo chiarisce.

**Un contatto diretto vale più del punteggio:** un'azienda dove qualcuno può segnalare la persona va seguita ogni settimana anche se è in priorità 2.

## 4. Portali e fonti di annunci

**In Svizzera l'elenco c'è già:** 37 portali in `scripts/portali/svizzera.json`, generali, regionali e di settore, con quelli che si leggono solo nel browser. `ricerca.js` sceglie quelli della zona e li legge tutti. Per escluderne uno scrivi `"portali_esclusi": { "<id>": "<motivo>" }` in `ricerca.json`; per aggiungerne uno trovato con la persona, `ricerche/dati/portali.json` con gli stessi campi.

**In un altro paese** cerca i principali e crea `scripts/portali/<paese>.json` sullo stesso modello, poi `"portali_paese": "<paese>"`. Prima di usarne uno leggi il suo `robots.txt`. Copri tutti questi tipi:

- portali generalisti nazionali e il più grande portale della regione;
- portale del servizio pubblico per l'impiego (in alcuni paesi certi posti sono riservati per qualche giorno agli iscritti);
- concorsi pubblici regionali e nazionali, università;
- aggregatori (Indeed e simili);
- portali di nicchia del settore (media e comunicazione, ONG, tecnologia);
- **agenzie di collocamento e di selezione:** anche il loro sito, non solo i portali. Gli annunci arrivano sui portali tardi, o mai. In Svizzera serve un'autorizzazione e l'elenco è pubblico: `ricerca.js` lo prende dalla SECO e le legge per prime;
- **newsletter e giornali locali** che pubblicano posti che non sono online altrove.

## 5. Ruoli da cercare

Per ogni direzione della fase 4, i titoli esatti come compaiono negli annunci, in tutte le lingue usate nella regione, con dove hanno più senso e quanto sono in linea. Questi titoli diventano le **famiglie di ruoli** della ricerca (`automazione.md`, sezione 2). Aggiungi i titoli **da evitare**, che spesso somigliano ai buoni (es. "marketing" che in realtà è vendita).

## 6. Mercato nascosto: rete e candidature spontanee

Per le aziende di priorità 1 senza posti aperti:

- **Candidatura spontanea** mirata: lettera breve che nomina un problema dell'azienda e come la persona lo risolve.
- **Contatti:** chi è il responsabile della funzione (titolo, non per forza il nome)? C'è un contatto in comune? Prepara il messaggio di presentazione o di richiesta di consiglio (al massimo 300 caratteri per una richiesta di contatto su LinkedIn).
- **Segnalazioni:** chiedi alla persona chi, nella sua rete, potrebbe segnalarla internamente. Le segnalazioni portano colloqui molto più spesso delle candidature a freddo.

Tutti i messaggi sono bozze: li invia la persona.

## 7. Come fare la ricerca

- Usa la ricerca web per settori, in parallelo (un sotto-agente per settore se disponibile), chiedendo per ogni azienda: sede nella regione e cosa ci si fa, ruoli target pubblicati di recente, link ufficiale alla pagina carriere, eventuali chiusure, voti dei dipendenti (Glassdoor, kununu, Indeed) con il numero di recensioni.
- **Cita le fonti** e segna le stime come stime. Un'azienda con presenza non confermata va segnata "(verificare)", non presentata come certa.
- Non accedere a contenuti dietro login con strumenti automatici. LinkedIn si legge nel browser della persona, se lei lo permette, a ritmo umano e in sola lettura.
- La mappa è una prima versione: la scansione degli annunci la completa (scrive i link delle pagine carriere trovate) e va rivista ogni 1-2 mesi.

## 8. Modello di `Aziende_target.md`

Le aziende e i loro voti stanno in `ricerche/dati/aziende.json`, la classifica si genera. In `Aziende_target.md` resta ciò che non è un punteggio:

```markdown
# Portali e aziende da controllare – <regione>

## 1. Portali e fonti
| Portale | Note |

## 2. Aziende
Classifica e dettaglio dei voti: Cruscotto.html e Classifica.md. Qui solo una lettura per settore:
### <Settore>
<Una riga sul settore nella regione, sui ruoli realistici per la persona e sulle aziende da guardare per prime.>

## 3. Frequenza
## 4. Ruoli da cercare (per direzione) e da evitare
## 5. Mercato nascosto: aziende per candidatura spontanea e contatti
```

Senza Node.js usa `scripts/headhunter.py`, che fa gli stessi conti in Python (comandi `preseleziona` e `punteggi`). Se non si può eseguire niente, usa gli stessi criteri e pesi di `punteggi.md`, scrivi i voti in una tabella con il loro perché, e di' chiaramente che il totale è stato calcolato a mano.
