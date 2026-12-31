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

## 2. La ricerca

Si legge **tutto**, a ogni giro: tutti i portali della zona fino all'ultima pagina, i siti delle aziende in linea e le loro pagine "lavora con noi".

```
node <cartella della skill>/scripts/ricerca.js --cartella <spazio di lavoro> --nuovo
```

1. Lanciala in sottofondo e apri `ricerche/Cruscotto.html`: la barra mostra a che punto è. Se si ferma, lo stesso comando senza `--nuovo` riprende.
2. `--da-guardare 100`: scarta dai titoli solo ciò che è chiaramente fuori (`--scarta "id id" --perche "..."`), leggi gli altri per intero.
3. `--da-aprire`: i portali che si leggono solo nel browser di <Nome>, con il suo permesso. Poi `--letto` oppure `--non-letto` con il motivo.
4. `--stato` dice che cosa manca, `--chiudi` scrive il riepilogo. Finché `--chiudi` rifiuta, la ricerca **non è finita** e non si dice che lo è.

Come si fa, passo per passo: `references/automazione.md` della skill, sezione 2.

**Zona:** <comune di partenza, minuti o chilometri>. **Famiglie di ruoli:** <elenco>, salvate in `ricerche/dati/ricerca.json`.

**Fuori zona (<città>, remoto):** solo ruoli che con buona probabilità pagano **almeno <soglia di trasferimento>**.

---

## 3. Doppioni

Gli stessi annunci su più portali sono già uniti. Prima di valutarne uno, controlla che non sia già in `ricerche/Registro_candidature.xlsx` (foglio "Candidature") né in `ricerche/dati/annunci.json`, né in una scansione precedente in `ricerche/annunci/`. Se c'è già, saltalo.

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
4. **che cosa non è stato letto, e perché** (lo scrive `--chiudi` in `<data>_copertura.md`);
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
