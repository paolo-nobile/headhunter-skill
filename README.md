# Headhunter – a Claude skill for job search

**EN** · A Claude skill (for Claude Code and the Claude apps) that runs a job search the way a top executive-search consultant would, working *for the candidate*: assessment, achievement mining, positioning, local company mapping with 1–100 scores, tailored CVs and an automated job-ad scan.
**IT** · Una skill per Claude che conduce una ricerca di lavoro come un headhunter di alto livello che lavora *per il candidato*.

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
| 7. Automation | twice-weekly read-only scan of job boards **and of the companies' own careers pages**, a 1–100 match score for every ad, CVs pre-built for the best matches, monthly application tracker |

### Scores you can open and argue with

Companies and job ads get a score from 1 to 100, and every score opens into the votes behind it: criterion, vote, weight, evidence, source.

[![Dashboard with invented data](esempi/cruscotto.png)](esempi/cruscotto-inventato/ricerche/Cruscotto.html)

- **Criteria come from the people who do this for a living:** must-have vs nice-to-have requirements from recruiters' scorecards, workplace categories from Glassdoor and kununu, "do they need you here?" from executive search. The weights are this project's own choice, stated openly and editable in one file.
- **Claude votes, code computes.** Every vote needs evidence; the total is always calculated by the script, so two ads read weeks apart stay comparable.
- **It shows what it doesn't know.** Missing data widens the range (*64, 43–87*) instead of being guessed; a missing must-have caps the score, however good the rest is, and missing the core one (the years in that very function) sends the ad to the discard pile, as a recruiter would.

### Every company in the region, not just the famous ones

For Switzerland, one command downloads all the companies of a canton from the open commercial register, a second one removes the obviously irrelevant ones, then Claude researches and scores the ones that matter (in parallel, if you want), a script looks for the other websites and careers pages, and another reads those pages at every scan and reports **only what is new**. No dependencies, public pages only, `robots.txt` respected, and a steady pace that a home connection can take. For other countries the guide explains which open registers to look for.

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

**Claude apps:** download [`headhunter.skill`](headhunter.skill) and upload it where you manage your skills. The guides work everywhere; the document generator needs Node.js, so it runs in Claude Code.

**Requirements:** Node.js 18+ for scores, census and documents; LibreOffice for CV PDFs; Chrome or Edge for the portfolio PDF.

---

## Italiano

### Cosa fa

Sette fasi, ognuna con la sua guida: intake e assessment in stile executive search, scavo dei risultati che la persona dà per scontati, portfolio, forze e posizionamento, mappa delle aziende della regione, CV e lettere su misura, scansione automatica degli annunci con registro delle candidature.

### Punteggi e territorio

- **Un punteggio da 1 a 100** per ogni azienda e per ogni annuncio, che si apre nei singoli voti: criterio, peso, prova, fonte. I criteri sono quelli di recruiter, Glassdoor, kununu e headhunter; i pesi sono una scelta dichiarata di questo progetto e si cambiano in un file.
- **Claude dà i voti, il codice fa i conti.** Un dato mancante allarga l'intervallo invece di essere inventato, e un requisito obbligatorio scoperto mette un tetto al totale: se è quello principale, l'annuncio si scarta.
- **Tutte le aziende del territorio:** in Svizzera il censimento parte dal registro di commercio. Un prefiltro toglie quelle chiaramente fuori, Claude valuta quelle che contano e uno script cerca sito e pagina "lavora con noi" delle altre.
- **Il giro degli annunci passa anche da lì,** non solo dai portali, e segnala solo le novità.

### Principi

- Un'unica fonte di verità (`CONTESTO.md`), da cui si generano tutti i documenti.
- Mai inventare fatti, numeri, titoli o strumenti; ogni fatto ha la sua fonte.
- Franchezza da headhunter, niente adulazione, testi pronti invece di consigli.
- La skill prepara, la persona invia: sui portali si legge e basta.

### Installare

In Claude Code: copia la cartella `headhunter` in `~/.claude/skills/` (Windows: `%USERPROFILE%\.claude\skills\`). Poi, in una cartella vuota: *"Usa la skill headhunter: voglio iniziare una ricerca di lavoro."*

Nelle app di Claude: carica il file [`headhunter.skill`](headhunter.skill) dove gestisci le skill.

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
│   ├── censimento.js        all companies of a Swiss canton, from the open register
│   ├── preseleziona.js      drops the obviously irrelevant ones
│   ├── trova_carriere.js    finds their websites and careers pages
│   └── giro_carriere.js     reads those pages, reports only new ads
└── evals/                   test cases (run with `claude plugin eval`)
```

## Author

Created by **Paolo Nobile** · [LinkedIn](https://www.linkedin.com/in/paolo-nobile-791813135) · built with Claude Code.

## License

[MIT](LICENSE)
