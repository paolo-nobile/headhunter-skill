# Scansione annunci – protocollo

Da eseguire il **<giorni>** mattina. Frase da dare alla sessione: "Esegui `ricerche/Scansione_annunci.md`".

Prima di tutto leggi `CONTESTO.md`: obiettivi, soglie di stipendio, fatti verificati e ruoli da evitare sono lì.

> Modello da compilare dopo le fasi 4 e 5 della skill `headhunter`: sostituisci tutto ciò che è tra < >.

---

## 1. Regole di sicurezza (non negoziabili)

- **Solo lettura.** Apri ricerche e annunci, leggi, copia il testo. Niente altro.
- **Mai** cliccare "Candidati", "Easy Apply" o simili, mai salvare annunci, mai inviare messaggi o inviti, mai seguire aziende, mai modificare il profilo.
- **Ritmo umano:** un annuncio alla volta, qualche secondo tra una pagina e l'altra, al massimo **40 annunci aperti per sessione** su LinkedIn.
- Se compare un captcha, un avviso di "attività insolita" o una richiesta di login: **fermati subito** e avvisa <Nome>. Non tentare di aggirarlo.
- **Non inviare mai nessuna candidatura.** L'invio lo fa sempre <Nome>.

---

## 2. Dove cercare

### Prima: il giro sulle pagine "lavora con noi"

```
node <cartella della skill>/scripts/giro_carriere.js --cartella <spazio di lavoro>
```

Legge le pagine carriere delle aziende valutate e di tutte quelle trovate dal censimento, e scrive in `ricerche/annunci/AAAA-MM-GG_carriere.md` solo le novità. I filtri stanno in `ricerche/dati/ricerca.json`. Poi:
- apri e leggi per intero ogni annuncio in "Nuovi e in linea";
- apri a mano le pagine con la stella in "Pagine cambiate" e "Da aprire nel browser";
- segna `scaduto` in `dati/annunci.json` gli annunci spariti che erano già valutati.

### Poi: i portali

Filtra sempre su **ultima settimana** (o dall'ultima scansione) e sulla regione **<regione>** (<città principali>).

**LinkedIn Jobs**, una ricerca per ogni gruppo di parole chiave, località "<regione>", filtro "Past week":
`https://www.linkedin.com/jobs/search/?keywords=<parole>&location=<regione>&f_TPR=r604800`

| Gruppo | Parole chiave |
|---|---|
| <direzione principale> | <titoli come compaiono negli annunci, in tutte le lingue della regione> |
| <seconda strada> | <...> |
| <piano B, priorità bassa> | <...> |

**Altri portali:** segui `ricerche/Aziende_target.md`. Quando trovi il link ufficiale di una pagina carriere che manca, scrivilo in `dati/aziende.json` e nel censimento (`stato_carriere` = `aggiunta a mano`).

**Fuori regione (<città>, remoto):** solo ruoli che con buona probabilità pagano **almeno <soglia di trasferimento>**.

---

## 3. Doppioni

Prima di valutare un annuncio, controlla che non sia già in `ricerche/Registro_candidature.xlsx` (foglio "Candidature") né in `ricerche/dati/annunci.json`, né in una scansione precedente in `ricerche/annunci/`. Se c'è già, saltalo.

---

## 4. Come valutare ogni annuncio

Leggi **l'annuncio completo**, non solo il titolo. Poi segui `references/punteggi.md` della skill:

1. **Requisiti:** copiali uno per uno in `ricerche/dati/annunci.json`, obbligatori e preferenziali, con la copertura (1, 0.5, 0, oppure `null` se non si sa) e la prova presa dai **fatti verificati** di `CONTESTO.md`.
2. **Voti** da 0 a 10 sugli altri criteri, ognuno con una prova. Uno stipendio non dichiarato è `null`, o una **stima** se c'è una fonte.
3. **Tetti**, se servono: requisito eliminatorio, lingua mancante, stipendio sotto <minimo>, ruolo da evitare.
4. **Calcola:** `node <cartella della skill>/scripts/punteggi.js --cartella <spazio di lavoro>`.

| Punteggio | Match | Cosa si fa |
|---|---|---|
| 75-100 | **A** | si prepara la candidatura |
| 55-74 | **B** | va nella lista con il dubbio principale; decide <Nome> |
| 1-54 | **C** | si scarta, con una riga di motivo |

**Riferimenti per i voti:**
- Livello: <livelli adatti>. Non stage, non junior puro, salvo <eccezioni>.
- Stipendio: 5 = intorno a <minimo>, 8 = <obiettivo>, 10 = sopra.
- Direzione: 10 = <direzione principale>, 5 = <seconda strada>, 0 = <ruoli da evitare>.
- Lingue: <lingue e livelli>.

**Si scartano senza voti,** con una riga di motivo: <ruoli da evitare>, stage, professioni lontane, fuori regione sotto <soglia di trasferimento>.

---

## 5. Cosa produrre

### File di scansione
Crea `ricerche/annunci/AAAA-MM-GG.md` con:
1. **tabella A** (punteggio con la fascia, azienda, ruolo, luogo, link, stipendio stimato, cosa alza e cosa abbassa, CV preparato);
2. **tabella B** (punteggio con la fascia, azienda, ruolo, luogo, link, il dubbio principale);
3. **conteggio dei C** (numero e motivi principali);
4. **copertura:** fonti controllate e non controllate, da fare la volta dopo, più quante pagine carriere sono state lette e quante no;
5. per ogni A e B, il **testo completo dell'annuncio** in fondo al file.

### Per ogni match A
1. **CV:** copia la versione più vicina in `cv/variants/`, dai un nome nuovo, adatta titolo, profilo e ordine dei punti all'annuncio, usando **solo fatti verificati**. Lingua del CV = lingua dell'annuncio. Genera con `cd cv && node build.js <nome>` e controlla le pagine (1 piena, oppure 2 con la seconda almeno a metà).
2. **Lettera:** solo se l'annuncio la chiede o se la candidatura è via email: `cv/letters/<nome>.js`, poi `node letter.js <nome>`.
3. **Registro:** una riga con stato **"Pronta da inviare"**, data vuota, versione del CV e link nelle note.
4. Aggiungi la versione nuova alla tabella di `cv/README.md`.

### Alla fine
- Se la cartella è un repository git: commit (e push, se previsto).
- Riepilogo breve per <Nome>: quanti annunci letti, gli A con punteggio, link e file pronti, i B in una riga ciascuno, quante candidature mancano per l'obiettivo del mese (foglio "Riepilogo mensile").

---

## 6. Dopo l'invio

Quando <Nome> dice di aver inviato una candidatura: data di invio nel registro, stato "In attesa", tabella delle candidature in `CONTESTO.md` aggiornata.
