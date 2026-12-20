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

Filtra sempre su **ultima settimana** (o dall'ultima scansione) e sulla regione **<regione>** (<città principali>).

**LinkedIn Jobs**, una ricerca per ogni gruppo di parole chiave, località "<regione>", filtro "Past week":
`https://www.linkedin.com/jobs/search/?keywords=<parole>&location=<regione>&f_TPR=r604800`

| Gruppo | Parole chiave |
|---|---|
| <direzione principale> | <titoli come compaiono negli annunci, in tutte le lingue della regione> |
| <seconda strada> | <...> |
| <piano B, priorità bassa> | <...> |

**Altri portali e pagine carriere:** segui `ricerche/Aziende_target.md` (portali, aziende con priorità e frequenza). Quando trovi il link ufficiale di una pagina carriere, scrivilo nella tabella.

**Fuori regione (<città>, remoto):** solo ruoli che con buona probabilità pagano **almeno <soglia di trasferimento>**.

---

## 3. Doppioni

Prima di valutare un annuncio, controlla che non sia già in `ricerche/Registro_candidature.xlsx` (foglio "Candidature") né in una scansione precedente in `ricerche/annunci/`. Se c'è già, saltalo.

---

## 4. Come valutare ogni annuncio

Leggi **l'annuncio completo**, non solo il titolo.

### A – Match ottimo (si prepara la candidatura)
Deve valere **tutto** questo:
- **Ruolo** nella direzione principale o nella seconda strada.
- **Livello** <livelli adatti>. Non stage, non junior puro, salvo <eccezioni>.
- **Stipendio** stimato o dichiarato **almeno <minimo>** (meglio <obiettivo> o più). Considera settore, dimensione e livello.
- **Requisiti:** <Nome> copre gli obbligatori con i **fatti verificati** di `CONTESTO.md`. Un "plus" mancante va bene; un obbligatorio mancante no.
- **Lingue** compatibili (<lingue e livelli>).

### B – Match discreto (va solo nella lista)
In linea per ruolo, ma con un dubbio: stipendio incerto o basso, contratto a termine, azienda piccola, un requisito importante parziale, ruolo vicino ma non centrale.

### C – Da scartare (basta una riga di motivo)
- <ruoli da evitare>;
- stipendio probabile sotto <soglia>;
- requisiti obbligatori che <Nome> non ha;
- fuori regione sotto <soglia di trasferimento>.

Gli stipendi stimati sono **stime**: scrivilo.

---

## 5. Cosa produrre

### File di scansione
Crea `ricerche/annunci/AAAA-MM-GG.md` con:
1. **tabella A** (azienda, ruolo, luogo, link, stipendio stimato, perché è un match, CV preparato);
2. **tabella B** (azienda, ruolo, luogo, link, il dubbio principale);
3. **conteggio dei C** (numero e motivi principali);
4. **copertura:** fonti controllate e fonti non controllate, da fare la volta dopo;
5. per ogni A e B, il **testo completo dell'annuncio** in fondo al file.

### Per ogni match A
1. **CV:** copia la versione più vicina in `cv/variants/`, dai un nome nuovo, adatta titolo, profilo e ordine dei punti all'annuncio, usando **solo fatti verificati**. Lingua del CV = lingua dell'annuncio. Genera con `cd cv && node build.js <nome>` e controlla le pagine (1 piena, oppure 2 con la seconda almeno a metà).
2. **Lettera:** solo se l'annuncio la chiede o se la candidatura è via email: `cv/letters/<nome>.js`, poi `node letter.js <nome>`.
3. **Registro:** una riga con stato **"Pronta da inviare"**, data vuota, versione del CV e link nelle note.
4. Aggiungi la versione nuova alla tabella di `cv/README.md`.

### Alla fine
- Se la cartella è un repository git: commit (e push, se previsto).
- Riepilogo breve per <Nome>: quanti annunci letti, gli A con link e file pronti, i B in una riga ciascuno, quante candidature mancano per l'obiettivo del mese (foglio "Riepilogo mensile").

---

## 6. Dopo l'invio

Quando <Nome> dice di aver inviato una candidatura: data di invio nel registro, stato "In attesa", tabella delle candidature in `CONTESTO.md` aggiornata.
