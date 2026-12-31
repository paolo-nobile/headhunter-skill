# Headhunter con ChatGPT

*English summary at the bottom.*

ChatGPT usa lo stesso formato aperto di skill di Claude ([Agent Skills](https://agentskills.io)). Scegli la strada in base a dove lo usi.

| Dove usi ChatGPT | Cosa fare | Cosa ottieni |
|---|---|---|
| **App desktop** (o Codex) | installa la skill: strada 1 | tutto, compresa la ricerca automatica su portali e pagine "lavora con noi", con la barra di avanzamento |
| **Browser o telefono**, piano personale | crea un progetto: strada 2 | assessment, aziende del Ticino, punteggi, CV e lettere. I portali li apre ChatGPT uno per uno: è più lento, ma un conto dice che cosa manca |
| **Browser**, piano Business, Enterprise o Edu | carica [`headhunter.skill`](../headhunter.skill) da Plugins → Skills → Add → Upload from your computer | la skill dentro ChatGPT, se il tuo amministratore lo permette |

## Strada 1: app desktop di ChatGPT o Codex

1. Scarica il repository: [zip](https://github.com/paolo-nobile/headhunter-skill/archive/refs/heads/main.zip), oppure `git clone https://github.com/paolo-nobile/headhunter-skill.git`.
2. Copia la cartella `headhunter` in `.agents/skills`, dentro la tua cartella utente:

   Windows (PowerShell, dalla cartella del repository):

   ```powershell
   New-Item -ItemType Directory -Force "$HOME\.agents\skills" | Out-Null; Copy-Item -Recurse -Force headhunter "$HOME\.agents\skills"
   ```

   Mac e Linux:

   ```bash
   mkdir -p ~/.agents/skills && cp -r headhunter ~/.agents/skills/
   ```

3. Riavvia l'app, apri una cartella vuota e scrivi: *"Usa la skill headhunter: voglio iniziare una ricerca di lavoro."*

Servono Node.js 18 o più recente (oppure Python) e, per i PDF, LibreOffice.

## Strada 2: un progetto di ChatGPT nel browser

1. Scarica [`headhunter-chatgpt.zip`](../headhunter-chatgpt.zip) ed **estrailo**: i file vanno caricati uno per uno, non come zip.
2. In ChatGPT crea un progetto, per esempio "Ricerca di lavoro".
3. Impostazioni del progetto → Istruzioni: incolla tutto il testo di `1_istruzioni_da_incollare.txt`.
4. Aggiungi ai **file del progetto** (non alla singola chat): `metodo.md`, `headhunter.py` e, se cerchi in Ticino, `aziende_ticino.csv`.
5. Aggiungi il tuo CV e scrivi: *"Voglio iniziare una ricerca di lavoro."*

Il piano gratuito accetta 5 file per progetto: i 3 del pacchetto, il tuo CV e `CONTESTO.md`, che ChatGPT crea alla prima sessione. Quando le aziende sono scelte, `aziende_ticino.csv` e il CV si possono togliere per fare posto ad `aziende.json` e `annunci.json`.

**A fine sessione** scarica `CONTESTO.md` aggiornato (e `aziende.json`, `annunci.json` e `ricerca.json`, se ci sono) e sostituisci i file nel progetto. È la memoria della tua ricerca: senza, la volta dopo si riparte da capo.

## Da sapere

- **I calcoli sono gli stessi.** `headhunter.py` dà gli stessi punteggi della versione per Claude: prima di ogni pubblicazione i due programmi valutano le stesse 400 aziende e gli stessi 400 annunci inventati, e basta una differenza per fermarla.
- **Il metodo è nato e provato con Claude.** Gli script sono stati provati anche fuori, ma le conversazioni con ChatGPT no: se qualcosa non va, [segnalalo](https://github.com/paolo-nobile/headhunter-skill/issues).
- **Se ChatGPT dice che non trova un file,** controlla che sia tra i file del progetto e apri una chat nuova.
- **La tua privacy:** CV e certificati che carichi vanno a OpenAI. Nelle impostazioni puoi scegliere se le tue chat servono ad addestrare i modelli. Non caricare documenti interni del tuo datore di lavoro.
- **I tuoi dati non arrivano qui:** in questo repository ci sono solo il metodo e dati pubblici sulle aziende.

---

**English.** ChatGPT reads the same open skill format as Claude. In the desktop app (or Codex), copy the `headhunter` folder to `~/.agents/skills/` and restart. In the browser, unzip `headhunter-chatgpt.zip`, create a project, paste `1_istruzioni_da_incollare.txt` into its instructions and add the other files as project files (they fit the free plan's 5-file limit). At the end of each session, download the updated `CONTESTO.md` and put it back in the project. The careers-page crawler needs the desktop app or Codex. The scripts are tested; the method has been tried in conversation with Claude, not yet with ChatGPT.
