# Fase 6 – CV, lettere, LinkedIn, colloqui

Obiettivo: per ogni candidatura, documenti su misura generati dall'archivio dei fatti, in pochi minuti e senza errori.

## Indice
1. Analizzare l'annuncio
2. Il generatore di CV
3. Regole del CV
4. Lettere ed email
5. Allegati
6. LinkedIn
7. Preparazione al colloquio
8. Dopo il colloquio o il rifiuto
9. Dossier per coach o consulente

---

## 1. Analizzare l'annuncio

Prima di scrivere, leggi l'annuncio completo e annota:

- requisiti **obbligatori** e **preferiti**; strumenti; lingue; anni di esperienza; titolo di studio;
- parole chiave (le useranno anche i filtri automatici);
- lingua dell'annuncio (= lingua del CV e della lettera);
- a chi riporta il ruolo, dimensione del team, segnali sullo stipendio;
- se chiede lettera, foto, certificati, portfolio, pretesa salariale;
- riferimento dell'annuncio, scadenza, modalità di invio.

Poi la **mappa di copertura**: per ogni obbligatorio, il fatto dell'archivio che lo copre, oppure "manca". Un obbligatorio mancante quasi sempre vuol dire non candidarsi o candidarsi sapendo che è un tentativo; dillo alla persona in una frase.

## 2. Il generatore di CV

Lo spazio di lavoro ha un generatore in `cv/` (A4, colonna singola, compatibile ATS, `.docx` e `.pdf`).

- Ogni versione è un file di contenuti in `cv/variants/<nome>.js` (vedi `cv/variants/esempio-it.js`).
- `node build.js <nome>` genera `out/<file>.docx` e `.pdf` (il PDF richiede LibreOffice).
- Le lettere stanno in `cv/letters/<nome>.js`: `node letter.js <nome>`.
- **Senza Node.js** (per esempio ChatGPT nel browser): scrivi gli stessi contenuti in un file `.json` con le stesse chiavi e usa `python headhunter.py cv <file>.json` o `lettera <file>.json`. L'impaginazione è la stessa. `contact` è una lista di righe nel CV e una riga sola nella lettera. Se mancano telefono o indirizzo scrivi `[telefono]`: lo script ricorda di completarlo.
- **Se il generatore si ferma**, ha trovato nel testo qualcosa della tabella "Da non dichiarare" di `CONTESTO.md`, o un fatto segnato `[?]`. Togli la frase. Se invece è vera, fattelo confermare dalla persona e correggi la tabella (colonna "Salvo se c'è"). Non aggirare il controllo creando il documento in un altro modo. Se il CV lo scrivi in un altro formato, rileggi tu la tabella prima di consegnare.
- Per una candidatura nuova: copia la versione più vicina, dai un nome nuovo al file e cambia `file`, poi adatta titolo, profilo, ordine delle competenze e dei punti.
- Tieni in `cv/README.md` una tabella delle versioni (nome, file, uso).
- Opzioni di una versione: `photo` (percorso di un PNG quadrato, ritagliato tondo o no), `bodySize` (20 = 10pt, 21 = 10.5pt), `airy` (più interlinea, per le versioni su due pagine), `extra` (sezione aggiuntiva).

## 3. Regole del CV

- **Ogni riga viene dall'archivio.** Se per l'annuncio serve un fatto che non c'è, chiedilo alla persona; non scriverlo.
- **Titolo (headline):** il ruolo target e il posizionamento, mai un titolo mai avuto.
- **Titoli delle esperienze:** funzionale con il contrattuale tra parentesi quando il contrattuale è fuorviante.
- **Profilo (3-4 righe):** chi è, la prova più forte, cosa porta a *questo* ruolo. Niente aggettivi vuoti ("dinamico", "motivato").
- **Competenze:** raggruppate per etichetta, con i livelli dichiarati; prima quelle chieste dall'annuncio.
- **Esperienze:** 2-4 punti per ruolo, ordinati per pertinenza con l'annuncio; un numero dove esiste; i ruoli meno pertinenti in una riga sola.
- **Periodi vuoti:** una riga, con cosa si è fatto in quel periodo.
- **Se i fatti sono pochi, il CV è corto.** Mezza pagina vera vale più di una pagina riempita: niente frasi che la persona non ha detto. Il rimedio è tornare alla fase 2 e fare altre domande, non scrivere di più.
- **Lunghezza:** una pagina a 10pt, oppure due pagine a 10.5pt con `airy: true` e la seconda piena almeno a metà. Controlla il numero di pagine nel PDF.
- **ATS:** colonna singola, intestazioni standard, niente testo dentro immagini o caselle, parole chiave dell'annuncio (solo se vere), file `.pdf` (e `.docx` se richiesto).
- **Dati personali e foto:** secondo le norme del paese (vedi `paesi/`). In alcuni paesi foto e data di nascita sono attese, in altri vanno tolte.
- **Controllo finale:** date coerenti con i certificati, nessun dato riservato, nessun refuso nei nomi delle aziende, lingua uniforme.

## 4. Lettere ed email

**Quando:** se l'annuncio la chiede, se la candidatura è via email, per le candidature spontanee.

**Struttura (4-5 paragrafi, una pagina; 3 se i fatti sono pochi):**
1. Per cosa ci si candida e perché proprio *questa* azienda (un fatto specifico, non un complimento generico).
2. La storia più forte, raccontata in modo che risponda al requisito principale dell'annuncio.
3. Il secondo asset (formazione in corso, competenza rara, lingue).
4. Cosa porterebbe al team e come lavora.
5. Chiusura sobria, disponibilità a un colloquio.

**Tono:** sobrio e fattuale, nessuna adulazione, nessuna frase da "LinkedIn motivazionale". Mai temi delicati (proprietari dell'azienda, vita privata, conflitti con ex datori di lavoro).

**Email di accompagnamento:** 3-5 righe, oggetto con il titolo del ruolo e il riferimento, elenco degli allegati. Prepara il testo completo; la persona la invia.

## 5. Allegati

- Certificati di lavoro: allega quelli buoni; quelli tiepidi solo se richiesti (valuta il tono con le regole del paese).
- Diplomi e attestati principali.
- Feedback scritti forti, se il formato lo permette.
- Portfolio, se il ruolo lo giustifica.
- Meglio un unico PDF ordinato che dieci file sparsi, se il portale lo consente.

## 6. LinkedIn

Prepara un **brief** in `linkedin/Brief_LinkedIn.md` che una sessione con accesso al browser possa seguire:

- **Titolo** (max 220 caratteri): posizionamento + ruoli target + formazione rilevante + lingue.
- **About** (max 2'600 caratteri): chi è, 3 risultati, cosa cerca, come contattarla. Prima persona, sobrio.
- **Esperienze:** titoli coerenti con il CV, descrizioni brevi (max 2'000 caratteri ciascuna), date corrette.
- **Open to work:** fino a 5 titoli, luoghi, modalità. Se la persona è ancora sotto contratto, visibilità "solo recruiter".
- **Competenze** in evidenza (5), foto professionale.

**Come lavorare sul profilo:** salva prima il testo attuale di ogni sezione; una sezione alla volta con l'ok della persona; disattiva la notifica alla rete per le correzioni minori; nessuna azione verso altre persone (messaggi, inviti, raccomandazioni, post) senza un ok esplicito.

## 7. Preparazione al colloquio

Per ogni colloquio, un file con:

- l'azienda in 10 righe (cosa fa, numeri, notizie recenti, chi è il responsabile del ruolo) da fonti pubbliche;
- l'annuncio con la mappa di copertura;
- 3-5 storie STAR scelte per i requisiti dell'annuncio;
- le risposte pronte (fase 4): parlami di te, perché cerchi, periodo vuoto, punto debole, pretesa salariale;
- le domande probabili sui punti deboli del CV, con la risposta;
- le tre domande da fare;
- logistica: luogo, orario, persone, cosa portare.

**Pretesa salariale:** una fascia basata sul ruolo e sul mercato (non sullo stipendio precedente), detta con una frase pronta.

## 8. Dopo il colloquio o il rifiuto

- **Email di ringraziamento** (entro 24 ore): breve, con un dettaglio della conversazione.
- **Sollecito** dopo 7-10 giorni lavorativi senza notizie, se appropriato.
- **Dopo un rifiuto:** chiedere un feedback (testo breve), aggiornare registro e `CONTESTO.md`, comunicare l'esito al servizio per l'impiego se il posto era assegnato da lì. Annotare cosa si impara (es. "filtro probabile sul titolo di studio").

## 9. Dossier per coach o consulente

Se la persona ha un coach (piano sociale, outplacement) o un consulente del servizio per l'impiego, prepara un dossier in PDF: situazione e obiettivi, archivio dei fatti, versioni del CV, portfolio, un esempio completo da annuncio a CV e lettera, candidature in corso, i punti su cui chiede un confronto. Fa risparmiare le prime due sedute.
