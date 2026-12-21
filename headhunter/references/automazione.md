# Fase 7 – Automazione e ritmo

Obiettivo: una ricerca che va avanti anche nelle settimane in cui la persona ha poca energia. Una sessione legge gli annunci due volte a settimana, scarta il rumore, prepara CV e lettere per i match migliori e tiene il registro. La persona decide e invia.

## Indice
1. Il registro delle candidature
2. La scansione degli annunci
3. Farla partire da sola
4. Avvisi via email
5. Il ciclo mensile
6. Regole di sicurezza

---

## 1. Il registro delle candidature

`ricerche/Registro_candidature.xlsx`, creato con:

```
cd cv && node registro.js ../ricerche/Registro_candidature.xlsx 12
```

(l'ultimo numero è l'obiettivo mensile di candidature, es. quello richiesto dalla disoccupazione).

- **Foglio "Candidature":** Data, Azienda, Luogo, Posto, Persona di contatto, Modalità, Tramite servizio per l'impiego, N. posto, Versione CV, Esito, Data esito, Note.
- **Stati:** Da inviare, Pronta da inviare, In attesa, Colloquio, Rifiutata, Offerta, Ritirata.
- **Foglio "Riepilogo mensile":** candidature per mese contro l'obiettivo, con quante ne mancano.

Una candidatura preparata dalla scansione entra come "Pronta da inviare" senza data; quando la persona dice di averla inviata, si mette la data e lo stato "In attesa". Tieni la stessa informazione, in breve, nella tabella delle candidature di `CONTESTO.md`.

## 2. La scansione degli annunci

Il protocollo sta in `ricerche/Scansione_annunci.md` (il modello è nello spazio di lavoro). Compilalo con i dati della persona dopo le fasi 4 e 5: parole chiave per gruppo (dai ruoli target), soglie, fonti. Compila anche i filtri in `ricerche/dati/ricerca.json`. La persona poi dice a una sessione: "Esegui `ricerche/Scansione_annunci.md`".

Cosa fa la sessione, in breve:
1. legge `CONTESTO.md`;
2. **fa il giro delle pagine "lavora con noi"** con `node <skill>/scripts/giro_carriere.js --cartella <spazio>` (`territorio.md`, sezione 6), che segnala solo gli annunci nuovi;
3. cerca sui portali della mappa, solo annunci dall'ultima scansione (quali portali si leggono bene: sotto);
4. salta i doppioni (registro, scansioni precedenti, `annunci.json`);
5. legge ogni annuncio **per intero**, ne copia i requisiti uno per uno e dà i voti secondo `punteggi.md`, in `ricerche/dati/annunci.json`;
6. calcola con `punteggi.js`. Il punteggio da 1 a 100 decide la fascia:
   - **A (75 o più):** ci si candida;
   - **B (55-74):** c'è un dubbio, decide la persona;
   - **C (sotto 55):** si scarta. Per i casi evidenti (stage, professione lontana) basta una riga di motivo, senza voti;
7. scrive `ricerche/annunci/AAAA-MM-GG.md` con gli A e i B, punteggio e motivo principale, il conteggio dei C, la copertura delle fonti (cosa è stato controllato e cosa no) e il **testo completo** degli annunci A e B (serve alle sessioni che non possono aprire i portali);
8. per ogni A: CV su misura, lettera se serve, riga nel registro come "Pronta da inviare";
9. aggiunge al censimento e ad `aziende.json` i link delle pagine carriere trovate, e segna `scaduto` gli annunci spariti;
10. riassume: quanti annunci letti, gli A con punteggio, link e file pronti, i B in una riga, quante candidature mancano nel mese.

**Portali che si leggono senza browser.** Alcuni aggregatori regionali e diversi portali nazionali pubblicano elenchi aperti: controlla `robots.txt` e la mappa del sito (`/sitemap.xml`), che spesso contiene tutti gli annunci di una regione in un solo file. Filtra gli indirizzi con le parole dei ruoli e apri solo quelli. LinkedIn e i portali con login restano nel browser della persona.

**Ogni annuncio si verifica sul sito dell'azienda prima di dargli un punteggio.** Gli aggregatori tengono in vita posti già assegnati, cambiano la data a ogni aggiornamento e mostrano fasce di stipendio calcolate da loro. Se il sito ufficiale non lo elenca più, è chiuso, anche se tre portali lo mostrano: scrivilo nella scansione, così la persona non ci perde una serata. Se il sito ufficiale non è leggibile, segna "da verificare se aperto".

**Classificazione onesta:** uno stipendio si stima solo con una fonte, e si segna come stima; altrimenti resta mancante. Se un requisito obbligatorio non è coperto dai fatti verificati, l'annuncio non è un A, anche se il resto è perfetto: lo script mette un tetto a 74, e a 54 se manca del tutto il requisito principale.

## 3. Farla partire da sola

Opzioni, dalla più semplice:
- **A mano:** la persona apre la sessione il lunedì e il giovedì e scrive la frase. Trenta secondi.
- **Attività programmata nell'app desktop di Claude** (se la versione la offre): lunedì e giovedì alle 8:00 con il testo "Aggiorna il repository, poi esegui `ricerche/Scansione_annunci.md`". Il computer deve essere acceso, con il browser aperto se servono portali con login.
- **Attività programmata nell'app desktop di ChatGPT o in Codex** (se la versione la offre): stesso testo, stessa cartella.
- **Attività programmata nel cloud:** funziona solo con fonti pubbliche, senza login (molti portali nazionali e pagine carriere sì, LinkedIn no). Il risultato arriva come file nel repository.

Spiega alla persona cosa funziona dove; non promettere un'automazione che il suo ambiente non permette.

## 4. Avvisi via email

Un'alternativa robusta: la persona attiva gli avvisi email sui portali (con le parole chiave della fase 5), e la sessione legge quelle email in sola lettura (se c'è un collegamento alla posta), apre gli annunci e li classifica. Così la scansione non deve navigare i portali uno per uno.

## 5. Il ciclo mensile

- **Ogni settimana:** due scansioni; invio dei "Pronta da inviare" che la persona approva; solleciti.
- **Ogni mese:** conteggio contro l'obiettivo; modulo delle ricerche per il servizio per l'impiego; esiti dei posti assegnati entro le scadenze.
- **Bilancio mensile** (scrivilo in `CONTESTO.md`):
  - imbuto del mese: candidature → risposte → colloqui → offerte, per direzione;
  - cosa funziona (quali versioni di CV, quali fonti, quali settori);
  - cosa cambiare: direzioni, soglie, aziende, parole chiave;
  - decisioni prese con le date (es. "entro fine trimestre: se arriva un'offerta sopra il minimo in un ruolo accettabile, accettarla").
- **Ogni mese:** rilanciare `censimento.js` (aziende nuove e uscite dal registro).
- **Ogni 1-2 mesi:** rivedere i voti delle aziende, i pesi e i filtri della scansione. Se gli A non portano colloqui e i B sì, i pesi vanno corretti: è l'unica verifica vera del punteggio.

## 6. Regole di sicurezza

Valgono per ogni sessione automatica, e vanno scritte anche nel protocollo della scansione:

- **Solo lettura** sui portali: niente "Candidati", "Easy Apply", salvataggi, messaggi, inviti, aziende seguite, modifiche al profilo.
- **Ritmo umano sui portali:** un annuncio alla volta, qualche secondo tra le pagine, al massimo circa 40 annunci aperti per sessione su LinkedIn.
- **Captcha, avvisi di "attività insolita" o richieste di login:** fermarsi e avvisare la persona. Non aggirarli.
- **Nessuna candidatura inviata** dalla sessione, mai.
- **Pagine carriere:** il giro automatico legge solo pagine pubbliche e rispetta `robots.txt`. Dove la lettura automatica è vietata, si apre la pagina a mano.
- I dati della persona non vanno inseriti in moduli o siti diversi da quelli che lei ha indicato.
