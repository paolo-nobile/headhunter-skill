# Il censimento del territorio

Obiettivo: partire da **tutte** le aziende della regione, non da quelle che vengono in mente. Per ognuna: cosa fa, il sito, se ha una pagina "lavora con noi". Quelle pagine entrano poi nel giro degli annunci, accanto ai portali.

Perché: molte aziende medie pubblicano solo sul proprio sito. Chi guarda soltanto i portali non le vede, e compete dove competono tutti.

## Indice
1. Il percorso in cinque passi
2. Il censimento: già pronto o dal registro
3. Il prefiltro: qui entra l'assessment
4. Dalle migliaia alle decine: scegliere e valutare
5. Siti e pagine carriere in automatico
6. Il giro sulle pagine carriere
7. Altri paesi
8. Limiti da dire alla persona

---

## 1. Il percorso in cinque passi

```
distanze.js           ->  distanze.json      i minuti da casa a ogni comune, per scegliere la zona e per lo slider (secondi)
territorio_pronto.js  ->  censimento.csv     le regioni già fatte, con siti e pagine carriere (secondi)
  o censimento.js     ->  censimento.csv     tutte le aziende, cosa fanno, dove sono (secondi)
preseleziona.js       ->  preselezione.csv   le stesse aziende, nell'ordine che dice l'assessment (secondi)
lettura e ricerca     ->  aziende.json       chi conta davvero, con prove e punteggio (la parte lunga)
trova_carriere.js     ->  censimento.csv     sito e pagina "lavora con noi" delle altre (in sottofondo)
giro_carriere.js      ->  annunci/<data>_carriere.md   solo le novità, a ogni giro
```

Gli script stanno in `<skill>/scripts/`, richiedono Node.js 18 o più recente e nessuna installazione. `--cartella` è lo spazio di lavoro della persona.

## 2. Il censimento: già pronto o dal registro

**Ticino: è già fatto.** Nel repository della skill ci sono le aziende operative del cantone con settore, attività, sito e pagina "lavora con noi" dove sono stati trovati:

```
node preseleziona.js --territorio ticino --settori "Fiduciarie, legale e revisione" --parole "contabil; revision" --luoghi "Mendrisio; Chiasso; Balerna" --cartella <spazio>
```

Un comando solo: carica le aziende (è `territorio_pronto.js`, che si può lanciare anche da solo), scrive i filtri in `ricerca.json` e mostra le prime 40 in ordine. In `--luoghi` metti tutti i comuni raggiungibili, separati da punto e virgola. Prende i dati da GitHub (o da `--file <percorso>`, se la rete non c'è) e riempie `censimento.csv` senza toccare ciò che la persona ha già corretto. **Sono fatti, non giudizi:** l'elenco è uguale per tutti e non contiene voti. Se la persona chiede "quali sono le aziende migliori del Ticino", la risposta è che dipende dal suo profilo: passa dalla sezione 3. Un settore con poche pagine trovate non è un settore che non assume: vuol dire che lì la ricerca automatica è arrivata meno.

`censimento.js --cantone TI` resta utile una volta al mese, per le aziende nuove e quelle uscite: conserva i siti già trovati.

**Prima la zona: minuti, non cantoni.** Chi abita a Berna può lavorare anche a Friburgo o a Soletta, e un censimento del solo cantone non li mostrerebbe. Chiedi due cose, se non sono già in `CONTESTO.md`: in che comune abita (basta quello, mai l'indirizzo) e quanti minuti in auto è disposta a fare **al massimo**.

```
node distanze.js --da "Berna" --minuti 45 --cartella <spazio>
node censimento.js --distanza --cartella <spazio>
```

Il primo comando calcola i minuti verso ogni comune svizzero, dice quali cantoni sono a portata e scrive i comuni raggiungibili in `luoghi` di `ricerca.json` (se la persona ne ha già scelti di suoi, non li tocca). Il secondo scarica le aziende di quei comuni, in tutti i cantoni. Nella prova da Berna: 5 cantoni, 373 comuni e circa 98'000 iscrizioni, in meno di un minuto. In Ticino usa il territorio già pronto e lancia solo `distanze.js`.

Da quel momento nel cruscotto c'è lo **slider**: la persona lo muove e annunci, aziende e numeri del territorio troppo lontani spariscono; si può anche ordinare per distanza. Da dire alla persona:
- i tempi sono **in auto e senza traffico**. I mezzi pubblici non sono calcolati: per i posti che contano, controlla l'orario;
- lo slider **filtra, non cambia i punteggi**: quanto pesa la sede lo dice il suo criterio, e i minuti sono la prova da citare;
- un luogo che non si riconosce con certezza (da remoto, oltre confine, un nome che esiste in più cantoni) **resta sempre visibile**. In `luogo` scrivi il comune, e "Buchs SG" invece di "Buchs";
- chi abita oltre confine aggiunge le coordinate del suo comune: `--da "Como" --coordinate "45.81,9.08"`. Le aziende censite restano quelle svizzere;
- se il servizio dei tempi non risponde, lo script usa una stima dalla linea d'aria e il cruscotto lo scrive: rilancialo più tardi.

**Tutta la Svizzera** (dati aperti del registro di commercio, circa 800'000 iscrizioni):

```
node censimento.js --cantone TI --cartella <spazio>
node censimento.js --cantone TI --comuni "Lugano,Mendrisio" --cartella <spazio>
```

Dura pochi secondi anche per un cantone intero e scrive `ricerche/dati/censimento.csv` (si apre con Excel). Le colonne principali: nome, forma giuridica, comune, settore, tipo, attività come dichiarata nel registro, sito, pagina carriere, note.

- **`settore`** è assegnato in automatico leggendo lo scopo dichiarato. Sbaglia, soprattutto con scopi generici o molto lunghi: usalo per filtrare, non per affermare cosa fa un'azienda.
- **`tipo`** separa le aziende operative da ciò che di solito non assume: ditte personali, veicoli (holding, immobiliari), chi ha solo un recapito presso terzi, associazioni, società in liquidazione. Alcune holding però sono la sede di un gruppo vero: controlla quelle con un nome noto.
- **Rilanciarlo aggiorna** il file: segna le aziende nuove e quelle uscite dal registro, e conserva siti, pagine carriere e note. Una volta al mese basta. Le aziende appena iscritte meritano uno sguardo: chi apre una sede può avere bisogno di persone.

## 3. Il prefiltro: qui entra l'assessment

Cercare sul web ogni iscritto sarebbe lento e inutile, e un ordine uguale per tutti non servirebbe a nessuno. `ricerche/dati/ricerca.json` è il ponte tra la persona e il territorio: **compilalo tu con ciò che è già in `CONTESTO.md` e in `profilo/`**, senza rifare le domande. Se l'assessment non c'è ancora, fai almeno l'intake rapido (fase 1, vincoli duri e direzione).

| Campo | Da dove viene | Esempio per un'infermiera |
|---|---|---|
| `settori_preferiti` | direzione principale e seconda strada, esperienza di settore. Usa i nomi della colonna `settore`, scritti uguali | "Sanità e sociale" |
| `parole_attivita` | posizionamento e competenze rare, come **inizi di parola** che un'azienda scriverebbe nel proprio scopo: "anzian" trova anziani e anziane | "cure", "anzian", "clinic" |
| `luoghi` | area di pendolarismo: comuni e città, scritti come nella colonna `comune` (le frazioni stanno sotto il loro comune: Giubiasco è Bellinzona). Li scrive `distanze.js`, se il campo è vuoto | "Locarno", "Muralto", "Losone" |
| `solo_luoghi` | `true` se la distanza è un vincolo duro: restano solo quei comuni. Altrimenti la zona dà solo qualche punto in più | `true` |
| `settori_esclusi` | "da evitare" e vincoli etici o di salute | "Moda, lusso e gioielli" |
| `aziende_segnalate` | rete della persona, aziende che ha già in mente | |
| `parole_ruolo`, `parole_escluse` | ruoli target e ruoli da evitare: servono al giro degli annunci (sezione 6) | "infermier", "pflege" |

**Se il mestiere esiste in molti settori** (cucina, contabilità, pulizie, marketing, informatica interna), i settori portano fuori strada: lascia vuoto `settori_preferiti` e usa `parole_attivita` per i posti dove quel mestiere si fa alle condizioni volute. Una cuoca che vuole orari diurni cerca "anzian", "ospedal", "clinic", non "ristorant". Evita le parole che stanno negli scopi di tutti, come "mense" per i ristoranti.

**Poi guarda i primi 30.** Se più di un terzo non c'entra con la persona, i filtri sono sbagliati: cambiali e rilancia, sono pochi secondi. Lo script avvisa quando un settore, un comune o un'azienda segnalata non esiste nell'elenco.

Mostra alla persona i filtri in due righe prima di usarli: se il ponte è sbagliato, lo è tutto il resto. Poi:

```
node preseleziona.js --cartella <spazio>
```

Mette davanti chi è in linea con il profilo, poi chi dà segni di essere un datore di lavoro vero (questi segni valgono metà per chi non c'entra con il profilo). Toglie i mestieri a piccola scala (studi medici, saloni, bar, imprese di pittura), **a meno che la persona cerchi proprio lì**, e le piccole società senza nessun indizio. Usa segnali che il registro contiene senza dirlo: un **fondo di previdenza intitolato al personale** di una ditta indica molti dipendenti; **più sedi** iscritte con lo stesso nome anche; **decine di società allo stesso indirizzo** indicano di solito una fiduciaria.

**L'ordine non è un giudizio.** Il registro non dice quante persone lavorano in un'azienda: nella prova sul Ticino diverse sedi di gruppi con centinaia di dipendenti erano a metà lista. Per questo il passo successivo è leggere i nomi, tutti.

## 4. Dalle migliaia alle decine: scegliere e valutare

1. **Leggi la preselezione per settore**, prima solo nome e comune; poi, per ogni nome che proponi alla persona, anche `attivita`. Un nome come "Fondazione per anziani" può essere una casa con cento dipendenti o un fondo che distribuisce contributi. Chi legge riconosce marchi, gruppi e grandi datori di lavoro che nessun filtro può riconoscere. Attenzione ai settori assegnati in automatico: la sede europea di un marchio di moda è spesso registrata come "Commercio", un gruppo di ingegneria come "Costruzioni".
2. **Completa con il web e con `mercato.md`, sezione 2:** i maggiori datori di lavoro, chi ha pubblicato ruoli simili, le notizie. Aggiungi **ciò che il registro non contiene**: amministrazione cantonale e comuni, molte scuole, case anziani comunali ed enti. In sanità, scuola ed enti pubblici questo passo non si salta: quando serve, `preseleziona.js` lo scrive; gli elenchi ufficiali sono in `paesi/svizzera.md`, sezione 5. Le aziende che mancano si aggiungono a mano in `aziende.json`.
3. **Verifica che l'azienda sia ancora attiva in zona.**
4. **Prepara le schede delle scelte** con `node schede.js --aziende "Nome uno; Nome due" --cartella <spazio>`: copia in `aziende.json` nome, luogo, attività, sito e pagina carriere, così la ricerca parte dai voti. I voti li dai tu, per questa persona: non riusare mai quelli dati per un'altra.
5. **Per ognuna cerca** sito, pagina che elenca i posti, voti dei dipendenti con il numero di recensioni, annunci adatti, notizie. Poi dai i voti secondo `punteggi.md`.
6. **Chiedi alla persona chi manca.** Conosce la zona: due nomi suoi valgono più di cento righe del registro.

**Con più agenti in parallelo** (se la persona è d'accordo: consuma parecchio) il lavoro si divide per gruppi di settori. Cosa serve perché i voti restino confrontabili:
- lo stesso incarico scritto per tutti, con un profilo **anonimo**, il metro per ogni criterio (es. quanti punti vale ogni comune, quale stipendio per settore) e il formato di `aziende.json`;
- un file di uscita per agente, mai un file in comune;
- la regola "un dato mancante si omette", e il divieto di scrivere dati della persona nelle ricerche;
- un controllo tuo, alla fine: i link rispondono? i voti estremi hanno una fonte? qualcuno ha lavorato poco?

Meglio 60 aziende con dati solidi che 300 con stime. Alla persona mostra la scheda "Territorio" del cruscotto (quante aziende per settore, quante controllate, quante con pagina carriere) e poi la classifica.

## 5. Siti e pagine carriere in automatico

Per tutte le altre lo script prova gli indirizzi più probabili costruiti dal nome, accetta solo quelli la cui pagina nomina davvero l'azienda, e cerca il link "lavora con noi", "Karriere", "jobs" e simili.

```
node trova_carriere.js --cartella <spazio> --preselezione --limite 2000 --minuti 60
node trova_carriere.js --cartella <spazio> --settori "Farmaceutica e biotecnologie,Tecnologia medica"
```

- **Tempi:** circa 40 aziende al minuto, cioè 2'000 in poco meno di un'ora. Va lasciato in sottofondo; se si interrompe, riparte da dov'era.
- **Il ritmo è limitato apposta** (4 connessioni nuove al secondo, dopo una riserva iniziale). Un modem di casa ne accetta qualche centinaio, poi comincia a rifiutarle: i siti sembrano spenti, il risultato è falso e la rete di casa rallenta per tutti. Non alzare il limite e non avviare due copie insieme.
- **`siti.csv` è il file da tenere in Git:** contiene solo le aziende già controllate, con sito, pagina "lavora con noi" e note, e si aggiorna da solo a ogni giro. `censimento.csv` è troppo grande e resta sul computer. Se manca (altro computer, sessione nel cloud) `giro_carriere.js` e `punteggi.js` lavorano con `siti.csv`, e `censimento.js` riprende da lì i siti già trovati: la ricerca non si rifà da capo.
- **Mentre gira, non aprire `censimento.csv` con Excel:** lo script riscrive il file ogni 45 secondi.

| `stato_sito` | Significa |
|---|---|
| `confermato` | la pagina riporta il nome e il comune, il CAP o il numero d'impresa |
| `probabile` | il nome c'è, il luogo no: **spesso è un'altra azienda svizzera con un nome simile**. Confronta `descrizione_sito` con `attivita` prima di usarlo (nella prova sul Ticino un'azienda di acciaio era finita sul sito di un marchio di barbecue) |
| `dubbio` | stesso nome, nessun legame con il paese: spesso è un omonimo straniero |
| `non raggiunto` | il sito esiste ma non ha risposto: si riprova da solo un altro giorno |
| `non trovato` | nessun indirizzo convincente. **Non vuol dire che il sito non esista** |
| `lettura automatica non permessa` | il sito la vieta: si apre a mano |

Un'azienda può usare un dominio che non somiglia al nome del registro, o avere il portale carriere su un altro sito. Quando trovi a mano il link giusto, scrivilo nel CSV con `stato_carriere` = `aggiunta a mano`: da quel momento lo script non lo tocca più.

## 6. Il giro sulle pagine carriere

```
node giro_carriere.js --cartella <spazio>
```

Prima compila `ricerche/dati/ricerca.json`: `parole_ruolo` (pezzi di titolo in tutte le lingue della regione, dai ruoli target), `parole_escluse` (stage, professioni lontane), `luoghi`, `settori_esclusi`.

Legge le pagine delle aziende valutate e poi quelle del censimento, riconosce i sistemi di candidatura più diffusi (Greenhouse, Lever, SmartRecruiters, Recruitee, Workable, Personio, Ashby, Teamtailor, Workday) e i dati strutturati degli annunci, e si ricorda cosa ha già visto. Il file `ricerche/annunci/<data>_carriere.md` contiene:

- **Nuovi e in linea:** da aprire, leggere per intero e valutare. Lo script guarda solo il titolo: non dare mai un punteggio da qui;
- **Spariti:** annunci chiusi. Se la persona si era candidata, è il momento di un sollecito; se era tra i valutati, segna `scaduto`;
- **Pagine cambiate** e **da aprire nel browser:** pagine senza titoli riconoscibili. Apri quelle delle aziende valutate (★);
- **Copertura:** errori, siti che vietano la lettura automatica, pagine non lette per tempo. Riportala alla persona: un giro che ha saltato metà delle pagine non è "nessuna novità".

Al primo giro risulta tutto nuovo. Dal secondo restano solo le novità. Fa parte della scansione: vedi `automazione.md`.

**Solo lettura.** Gli script leggono pagine pubbliche, rispettano `robots.txt`, non compilano moduli, non accedono a nulla e non si candidano. Non modificarli per aggirare un blocco.

## 7. Altri paesi

`censimento.js` legge solo il registro svizzero. Altrove serve una fonte ufficiale e un file con le stesse colonne: da lì in poi gli altri script funzionano uguale (la conferma del sito però cerca segnali svizzeri: fuori dalla Svizzera gli stati "probabile" e "dubbio" sono meno affidabili).

- **Francia:** l'API pubblica `https://recherche-entreprises.api.gouv.fr/search?code_commune=<codice>` dà nome, attività e fascia di dipendenti, ottima per filtrare.
- **Regno Unito:** Companies House pubblica l'elenco completo su `https://download.companieshouse.gov.uk/en_output.html`.
- **Altri paesi:** cerca "registro imprese open data" più il nome del paese e verifica licenza e contenuto prima di prometterlo. Se i dati sono a pagamento o chiusi, dillo e costruisci l'elenco dalle fonti di `mercato.md`.

Colonne minime: `uid;nome;forma;comune;cap;settore;tipo;attivita;sito;stato_sito;descrizione_sito;carriere;stato_carriere;controllato_il;note`, separate da punto e virgola, con `tipo` = `operativa`. Quando funziona, annota il procedimento in `references/paesi/<paese>.md`.

## 8. Limiti da dire alla persona

- "Tutte le aziende" vuol dire **tutte quelle iscritte nel registro**. Enti pubblici e piccoli indipendenti possono mancare.
- Il registro **non dice quante persone lavorano** in un'azienda: una SA può avere 500 dipendenti o nessuno.
- La ricerca automatica trova il sito di una parte delle aziende; molte piccole non ne hanno uno.
- Una pagina carriere trovata non significa posti aperti, e una non trovata non significa che non assumano.
