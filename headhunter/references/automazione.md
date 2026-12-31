# Fase 7 – Automazione e ritmo

Obiettivo: una ricerca che va avanti anche nelle settimane in cui la persona ha poca energia. Una sessione legge gli annunci due volte a settimana, scarta il rumore, prepara CV e lettere per i match migliori e tiene il registro. La persona decide e invia.

## Indice
1. Il registro delle candidature
2. La ricerca completa degli annunci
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

## 2. La ricerca completa degli annunci

**È la ricerca normale, non un extra.** Chi si ferma ai primi risultati può perdere proprio il posto da 80. Un comando solo legge tutti i portali della zona fino all'ultima pagina, trova i siti delle aziende in linea con il profilo e ne legge le pagine "lavora con noi":

```
node <skill>/scripts/ricerca.js --cartella <spazio>
```

Può durare ore la prima volta: lancialo in sottofondo, di' alla persona di tenere aperto `ricerche/Cruscotto.html` (la barra in alto si muove da sola) e nel frattempo lavora sugli annunci già trovati. Se si interrompe, lo stesso comando riprende da dove era.

### Prima: la zona e le famiglie di ruoli
- **Zona:** `distanze.js --da "<comune>" --minuti 45`, oppure `--km 50` se la persona ragiona in chilometri. Gli annunci adatti **appena oltre il limite** (un quinto in più) restano in elenco con i minuti scritti accanto: un posto perfetto a 49 minuti non si scarta in silenzio.
- **Portali del mestiere:** molte professioni hanno il loro (l'associazione di categoria, la rivista del settore). Cercane due o tre e aggiungili in `ricerche/dati/portali.json`, con gli stessi campi di `portali/svizzera.json`; se non si leggono da soli bastano `id`, `nome`, `tipo`, `browser` e `perche`.
- **Famiglie di ruoli:** in `ricerca.json`, prese da **tutto** il profilo e dal portfolio, non dall'ultimo mestiere. Chiediti che cosa la persona potrebbe fare domani con ciò che ha già dimostrato, anche con un altro titolo. Almeno quattro: la direzione principale, la seconda strada e quelle vicine. Mostrale alla persona in una riga ciascuna, poi restano salvate per ogni ricerca.

```json
"famiglie": [
  { "nome": "Cucina collettiva", "peso": "principale", "cerca": ["cuoco", "Koch", "cuisinier"], "titoli": ["cuoc", "koch", "cuisin"] },
  { "nome": "Economato e acquisti", "peso": "vicina", "cerca": ["economo", "Einkauf"], "titoli": ["econom", "einkauf", "acquist"] }
]
```

`cerca` sono le parole da scrivere nei portali, in tutte le lingue della regione, la più importante per prima: se il tempo è poco (`--minuti N`), si legge prima la prima parola di ogni famiglia, e due di quella con `"peso": "principale"`. Se la regione ha due lingue, alternale: la seconda parola della strada principale sta nell'altra lingua; `titoli` i pezzi di titolo che mettono un annuncio in cima alla lista.

### Poi: guardare tutto quello che è stato trovato
1. `--da-guardare 100` mostra i titoli, prima i più vicini. Se una professione lontana torna centinaia di volte, aggiungila a `parole_escluse`: toglie solo i titoli che non somigliano a nessuna famiglia.
2. Lascia con `--scarta "id id" --perche "..."` ciò che dal titolo è chiaramente fuori. Nel dubbio si apre: `--testo <id>`.
3. Gli altri si leggono **per intero** e si valutano secondo `punteggi.md`, in `annunci.json`. Il comando li riconosce da solo. Alcuni portali danno solo l'inizio del testo, e `--testo` lo dice: requisiti e scadenza si leggono aprendo la pagina.
4. **Verifica sul sito dell'azienda prima di dare un punteggio.** Gli aggregatori tengono in vita posti già assegnati e mostrano stipendi calcolati da loro. Se il sito ufficiale non lo elenca più, è chiuso; se non si legge, scrivi "da verificare se aperto".
5. `punteggi.js`: **A** da 75 (ci si candida), **B** 55-74 (decide la persona), **C** sotto. Uno stipendio senza fonte resta mancante. Se un'azienda mai valutata ha un annuncio adatto, valuta anche lei.
6. Scrivi `ricerche/annunci/AAAA-MM-GG.md` con A e B, il motivo principale e il **testo completo** di ognuno. Per ogni A: CV su misura, lettera se serve, riga nel registro come "Pronta da inviare".

### Ciò che si legge solo nel browser
`--da-aprire` elenca i portali e le pagine che non accettano letture automatiche o chiedono l'accesso. Non saltarli:
1. **Chiedi il permesso di usare il browser della persona**, e di' quali siti apri. Se manca il collegamento, spiegale come averlo: in Claude è l'estensione **Claude in Chrome** (claude.com/chrome, oppure "Claude" nel Chrome Web Store), in ChatGPT la sua modalità browser. Bastano due minuti.
2. L'accesso, i codici e i controlli "sei umano?" li fa lei. Tu leggi: niente candidature, salvataggi, messaggi. Su LinkedIn al massimo 40 annunci aperti per sessione, con calma.
3. **JobChannel** è una famiglia di portali di mestiere (marketing-job.ch, projektmanager-jobs.ch, logistiker-jobs.ch, npo-jobs.ch…). Ognuno si filtra per cantone nell'indirizzo: `https://<portale>/search?provinces=TI`. In fondo c'è una seconda lista, "Jobs aus der Websuche": leggi anche quella. Lì compaiono annunci di agenzie che altrove mancano, e il link porta al sito ufficiale. Controlla il luogo sul sito ufficiale: il portale a volte lo sbaglia.
4. Salva ciò che hai letto con `--letto <id> --annunci file.json` **prima** di dare i punteggi: il comando riconosce gli annunci già visti, così non li valuti due volte. Se non si può leggere, `--non-letto <id> --perche "..."`: resta scritto nel cruscotto, così la persona sa che cosa guardare da sola.

### Quando è finita
Mai dire "ho finito" o "non c'è altro" a memoria: lo dice `--stato`, e `--chiudi` rifiuta finché manca qualcosa. Alla fine riporta quanti annunci sono stati letti, gli A con punteggio e file pronti, i B in una riga, **che cosa non è stato letto e perché**, e quante candidature mancano nel mese.

**Se la ricerca non è finita, dillo nelle prime due righe**, non in fondo. I posti appena oltre il limite si nominano sempre, con minuti e scadenza: decide la persona. E il primo da guardare è quello che scade prima, tra quelli adatti.

| Regola | Chi la impone |
|---|---|
| tutte le pagine di tutti i portali della zona | `ricerca.js`: la ricerca resta aperta |
| i siti delle aziende in linea, le loro pagine "lavora con noi" | `ricerca.js`; un limite va scritto in `aziende_limite` e si vede nel cruscotto |
| ogni annuncio trovato ha un esito, con un motivo | `ricerca.js` |
| almeno quattro famiglie di ruoli, o il perché no | `ricerca.js` non parte |
| un luogo non riconosciuto ("Remote job", "Svizzera", una frazione) non fa sparire l'annuncio, né sui portali né sui siti delle aziende | `lib/zona.js` e `giro_carriere.js`: resta "da verificare". Esce solo ciò che è fuori di sicuro, estero compreso |
| il posto scritto solo nel link si legge | `lib/luoghi.js` |
| un annuncio registrato senza cantone non sparisce | `lib/portali.js`: jobs.ch e jobup.ch si leggono per tutta la Svizzera, la zona si guarda dopo |
| la sede dell'azienda non passa per il luogo del posto | `ricerca.js`: "luogo del posto da verificare", anche nel cruscotto |
| un posto adatto appena oltre il limite non sparisce | `lib/zona.js` e `ricerca.js`: resta, con i minuti accanto |
| un'azienda che dichiara i ruoli cercati è in linea, anche con il settore sbagliato | `preseleziona.js`: contano anche le parole delle famiglie |
| le agenzie del personale sono sempre in linea e si leggono per prime: pubblicano annunci di altre aziende | `agenzie.js` prende l'elenco ufficiale della SECO, `preseleziona.js` e `ricerca.js` le mettono in testa. Quelle che mancano dal censimento compaiono tra i non letti |
| un indirizzo messo a mano non viene sovrascritto | `lib/comune.js`: vale in `censimento.csv` e in `siti.csv` |
| una candidatura già inviata non torna come annuncio nuovo | `lib/registro.js`: legge `Registro_candidature.xlsx`, e nel cruscotto vale il registro, non `annunci.json` |
| un sito che non risponde si riprova alla fine del giro, e se tace ancora compare tra i non letti | `trova_carriere.js`, `ricerca.js` |
| chi aveva già una cartella non resta alla ricerca stretta: protocollo e distanze di prima si riconoscono, e il programma dice che cosa rifare | `giro_carriere.js`, `punteggi.js`, `ricerca.js` |
| una pagina "lavora con noi" da cui non esce nessun titolo non conta come letta | `ricerca.js`: resta tra quelle da aprire, con il motivo, finché qualcuno la guarda |
| i posti stanno dietro un altro link, o in un riquadro di un altro sito, o tutti e due | `lib/carriere.js` segue il link "Posizioni aperte" e legge il riquadro |
| un elenco letto a metà non passa per completo ("1 - 10 di 22", "mostra altri") | `lib/carriere.js`: sfoglia fino in fondo, o la pagina resta "in parte" |
| un mestiere di una parola sola ("Grafico") si riconosce, un bottone o una candidatura spontanea no | `lib/carriere.js`: guarda il numero dell'annuncio nell'indirizzo |
| il sito trovato è proprio di quell'azienda, non di un'altra con lo stesso nome | `trova_carriere.js` scrive "confermato" solo se trova anche il comune, altrimenti "probabile": quelli si guardano aprendo la pagina |
| un file aperto in Excel o un guasto non fermano la ricerca in silenzio | `lib/comune.js` aspetta e riprova, `ricerca.js` fa ripartire la lettura |
| un portale escluso ha un motivo | `portali_esclusi` in `ricerca.json`, con il motivo accanto |
| le famiglie sono quelle giuste per questa persona | nessuno: si guarda con lei |
| uno scarto dal titolo è giusto | nessuno: la scheda "Trovati" li mostra tutti, con il motivo |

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
