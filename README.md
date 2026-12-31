# Headhunter – a job-search skill for Claude and ChatGPT

**EN** · An AI skill (Claude Code, Claude apps, ChatGPT desktop, Codex, and a [version for ChatGPT in the browser](chatgpt/README.md)) that runs a job search the way a top executive-search consultant would, working *for the candidate*: assessment, achievement mining, positioning, local company mapping with 1–100 scores, tailored CVs and a complete job-ad search across every main job board.
**IT** · Una skill per Claude e ChatGPT che conduce una ricerca di lavoro come un headhunter di alto livello che lavora *per il candidato*.

**▶ [Come si usa, in 39 secondi](https://cdn.jsdelivr.net/gh/paolo-nobile/headhunter-skill@main/esempi/come-si-usa.mp4)** · *How it works, in 39 seconds (video in Italian, invented data)*

**Cerchi lavoro in Ticino?** L'elenco delle aziende è già pronto, con le pagine "lavora con noi" divise per settore: **[Aziende del Canton Ticino](dati/ticino/README.md)**. Si può usare anche senza AI.

> The skill is written in Italian and talks to each person in their own language. Swiss rules (work certificates, unemployment office, salaries, notice periods) are included; other countries can be added as one file.

---

## English

### What it does

| Phase | Output |
|---|---|
| 1. Intake and assessment | hard constraints, search-funnel diagnosis, competency interview, a 12-section executive-search **assessment report** |
| 2. Achievement mining | every result dug out with 14 probing "lenses", tagged with its source (certificate, written feedback, data, self-reported) |
| 3. Portfolio | inventory of everything the person produced, what can be shown, a PDF portfolio |
| 4. Strengths and positioning | skills matrix, strengths backed by independent evidence, work-style profile, distinctive positioning, ready-to-learn pitches |
| 5. Local market map | a **census of every registered company** in the region (what it does, website, "work with us" page), then a **1–100 score** for the ones that matter |
| 6. Documents | ATS-friendly CVs and cover letters (`.docx` + `.pdf`) generated from one source of truth, LinkedIn brief, interview prep |
| 7. Automation | a **complete** read-only search of every main job board **and of the companies' own careers pages**, with a live progress bar, a 1–100 match score for every ad worth reading, CVs pre-built for the best matches, monthly application tracker |

### Scores you can open and argue with

Companies and job ads get a score from 1 to 100, and every score opens into the votes behind it: criterion, vote, weight, evidence, source.

[![Dashboard with invented data](esempi/cruscotto.png)](esempi/cruscotto-inventato/ricerche/Cruscotto.html)

- **Criteria come from the people who do this for a living:** must-have vs nice-to-have requirements from recruiters' scorecards, workplace categories from Glassdoor and kununu, "do they need you here?" from executive search. The weights are this project's own choice, stated openly and editable in one file.
- **Claude votes, code computes.** Every vote needs evidence; the total is always calculated by the script, so two ads read weeks apart stay comparable.
- **It shows what it doesn't know.** Missing data widens the range (*64, 43–87*) instead of being guessed; a missing must-have caps the score, however good the rest is, and missing the core one (the years in that very function) sends the ad to the discard pile, as a recruiter would.

### It doesn't stop at the first page

The great job is often on page nine, under a title you would not have typed. So the default search is the full one:

- **37 Swiss job boards**, general, regional and by sector, from Job-Room to the small ones. 27 are read automatically, page after page, to the last. The other 10 don't allow it or need a login: the assistant asks to open them in your own browser, or lists them as not read.
- **All the roles your profile can carry**, not just your last job title: at least four families, taken from the assessment and the portfolio.
- **A progress bar in the dashboard** that moves while it works, plus a "Trovati" (found) tab with every ad seen and what happened to it, including the discarded ones and why.
- **It can't say "done" too early.** The script refuses to close a search while a page, a company or an ad is still unread, and what could not be read is listed with the reason.

The first run takes hours, because it also looks up the websites of the companies in your field. It runs in the background and picks up where it stopped.

### Every company in the region, not just the famous ones

The region is measured in minutes, not in borders: say which town you live in, and a **travel slider** in the dashboard hides everything that is too far by car.

For Switzerland, one command downloads all the companies of a canton from the open commercial register, a second one removes the obviously irrelevant ones, then Claude researches and scores the ones that matter (in parallel, if you want), and the search above finds the other websites and careers pages and reads them every time. **Ticino is already done:** [the operating companies of the canton](dati/ticino/README.md) with sector, activity, website and careers page, free to use. The list holds facts, not ratings, and is the same for everyone; the order and the scores come from each person's own assessment. No dependencies, public pages only, `robots.txt` respected, and a steady pace that a home connection can take. For other countries the guide explains which open registers to look for.

### What makes it different

- **One source of truth.** Every fact lives in `CONTESTO.md`; every CV, letter and message is generated from it.
- **No invented facts.** Numbers, titles and tools must have a source. "Designed" is never written as "ran", a job title never held is never claimed.
- **Honest, recruiter's-eye view.** It tells the person what a recruiter sees in six seconds, and gives ready-to-use texts instead of advice.
- **The person stays in control.** It prepares; it never sends applications or messages, and reads job boards only.

### See it in action

All examples use invented people.

- [Assessment of a fictional candidate](esempi/assessment-candidata-inventata/Assessment.md), from her old CV and a few notes ([input](esempi/assessment-candidata-inventata/)). Her CV said "administrative assistant"; the assessment shows that the communication role she took over in 2022, missing from the CV, is her strongest asset, and flags a claim she could not prove yet.
- [Example CV](esempi/CV_esempio.pdf) · [cover letter](esempi/Lettera_esempio.pdf) · [portfolio](esempi/Portfolio_esempio.pdf) produced by the bundled generator.

### Install

**Claude Code** (any folder, any project):

```
git clone https://github.com/paolo-nobile/headhunter-skill.git
cp -r headhunter-skill/headhunter ~/.claude/skills/
```

On Windows: `xcopy /E /I headhunter-skill\headhunter "%USERPROFILE%\.claude\skills\headhunter"`.

Then, in an empty folder, ask Claude: *"Use the headhunter skill: I want to start a job search."*

**Claude apps:** download [`headhunter.skill`](headhunter.skill) and upload it where you manage your skills. Where Node.js is missing, scores and documents use the bundled Python script.

**ChatGPT desktop app and Codex:** copy the same `headhunter` folder to `~/.agents/skills/` and restart. **ChatGPT in the browser:** use [`headhunter-chatgpt.zip`](headhunter-chatgpt.zip) in a project. Steps for both: [`chatgpt/`](chatgpt/README.md).

**Requirements:** Node.js 18+ for scores, census and documents (or Python 3.9+ for scores and documents); LibreOffice for CV PDFs; Chrome or Edge for the portfolio PDF.

---

## Italiano

### Cosa fa

Sette fasi, ognuna con la sua guida: intake e assessment in stile executive search, scavo dei risultati che la persona dà per scontati, portfolio, forze e posizionamento, mappa delle aziende della regione, CV e lettere su misura, ricerca completa degli annunci con registro delle candidature.

### Punteggi e territorio

- **Un punteggio da 1 a 100** per ogni azienda e per ogni annuncio, che si apre nei singoli voti: criterio, peso, prova, fonte. I criteri sono quelli di recruiter, Glassdoor, kununu e headhunter; i pesi sono una scelta dichiarata di questo progetto e si cambiano in un file.
- **Claude dà i voti, il codice fa i conti.** Un dato mancante allarga l'intervallo invece di essere inventato, e un requisito obbligatorio scoperto mette un tetto al totale: se è quello principale, l'annuncio si scarta.
- **Tutte le aziende del territorio:** in Svizzera il censimento parte dal registro di commercio. Un prefiltro toglie quelle chiaramente fuori, Claude valuta quelle che contano e uno script cerca sito e pagina "lavora con noi" delle altre.
- **Quanto sei disposto a viaggiare?** Dici il comune in cui abiti e nel cruscotto muovi uno slider in minuti d'auto: aziende e annunci troppo lontani spariscono. Il censimento segue i minuti, non i confini cantonali: da Berna arriva anche a Friburgo e Soletta.
- **Il Ticino è già pronto:** [`dati/ticino/`](dati/ticino/README.md). Sono dati uguali per tutti, senza voti: l'ordine delle aziende e i punteggi nascono dall'assessment di ogni persona.

### La ricerca non si ferma alla prima pagina

Il posto giusto spesso è a pagina nove, con un titolo che non avresti scritto. Per questo la ricerca normale è quella completa:

- **37 portali svizzeri,** generali, regionali e di settore, da Job-Room ai più piccoli. 27 si leggono da soli fino all'ultima pagina. Gli altri 10 non lo permettono o chiedono l'accesso: l'assistente chiede di aprirli nel tuo browser, oppure li segna come non letti.
- **Tutti i ruoli che il tuo profilo regge,** non solo l'ultimo mestiere: almeno quattro famiglie, prese dall'assessment e dal portfolio.
- **Una barra nel cruscotto** che si muove mentre lavora, e la scheda "Trovati" con ogni annuncio visto e che fine ha fatto, anche quelli scartati e perché.
- **Non può dire "finito" troppo presto.** Lo script rifiuta di chiudere la ricerca finché resta una pagina, un'azienda o un annuncio da leggere. Ciò che non si è potuto leggere è elencato con il motivo.

La prima volta dura ore, perché cerca anche i siti delle aziende del tuo settore. Lavora in sottofondo e riprende da dove si era fermata.

### Principi

- Un'unica fonte di verità (`CONTESTO.md`), da cui si generano tutti i documenti.
- Mai inventare fatti, numeri, titoli o strumenti; ogni fatto ha la sua fonte. Ciò che hai segnato in "Da non dichiarare" blocca il documento: CV e lettera non vengono creati finché c'è.
- Franchezza da headhunter, niente adulazione, testi pronti invece di consigli.
- La skill prepara, la persona invia: sui portali si legge e basta.

### Installare

In Claude Code: copia la cartella `headhunter` in `~/.claude/skills/` (Windows: `%USERPROFILE%\.claude\skills\`). Poi, in una cartella vuota: *"Usa la skill headhunter: voglio iniziare una ricerca di lavoro."*

Nelle app di Claude: carica il file [`headhunter.skill`](headhunter.skill) dove gestisci le skill.

Con ChatGPT: la guida è in [`chatgpt/`](chatgpt/README.md). Nell'app desktop si usa la stessa skill, nel browser un progetto con 3 file.

---

## Structure

```
headhunter/
├── SKILL.md                 principles, phases, how to start
├── references/              one guide per phase, scoring and census guides, country rules (paesi/svizzera.md)
├── assets/spazio/           workspace templates, CV/letter/tracker generator, portfolio template
├── scripts/
│   ├── crea_spazio.js       creates a workspace without overwriting anything
│   ├── punteggi.js          computes the scores, writes the dashboard
│   ├── territorio_pronto.js loads a ready-made region (Ticino)
│   ├── distanze.js          driving minutes from home to every Swiss municipality, for the dashboard slider
│   ├── censimento.js        all companies of Swiss cantons, or within those minutes, from the open register
│   ├── preseleziona.js      orders them by the person's assessment, drops the irrelevant ones
│   ├── schede.js            starts the cards of the chosen companies, without votes
│   ├── ricerca.js           the complete search: every board, every page, every careers page; won't close until done
│   ├── portali/             the job boards of a country, one file each (svizzera.json)
│   ├── agenzie.js           licensed staffing agencies, from the federal list: read first
│   ├── trova_carriere.js    finds their websites and careers pages
│   ├── giro_carriere.js     reads those pages, reports only new ads
│   └── headhunter.py        scores, ordering, search ledger and documents without Node.js
└── evals/                   test cases (run with `claude plugin eval`)
chatgpt/                     guide and instructions for ChatGPT
dati/ticino/                 companies of Canton Ticino: aziende.csv and a readable page
strumenti/                   for maintainers: `node strumenti/controlla.js` runs every check (scores in Node.js and
                             Python, document block, links, privacy, packages); `crea_pacchetti.js` builds the
                             packages only if they pass, and GitHub reruns them on every push
```

## Author

Created by **Paolo Nobile** · [LinkedIn](https://www.linkedin.com/in/paolo-nobile-791813135) · built with Claude Code.

## License

Code and guides: [MIT](LICENSE). Company data in `dati/`: from the Swiss commercial register (Federal Office of Justice, Zefix, via LINDAS), open use with source attribution; details in [`dati/ticino/`](dati/ticino/README.md).
