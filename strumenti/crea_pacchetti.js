// Per chi mantiene il repository: crea i due pacchetti da scaricare, partendo sempre dai file della skill.
//   headhunter.skill          la skill intera (Claude, e ChatGPT dove si possono caricare le skill)
//   headhunter-chatgpt.zip    i file per un progetto di ChatGPT nel browser: istruzioni, metodo, script Python, aziende del Ticino
// Uso: node strumenti/crea_pacchetti.js      (prima lancia controlla.js: se una prova fallisce i pacchetti non si creano)
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const radice = path.join(__dirname, ".."), skill = path.join(radice, "headhunter");
const leggi = (...p) => fs.readFileSync(path.join(radice, ...p), "utf8").replace(/^\ufeff/, "").replace(/\r\n/g, "\n");

// ---------- zip senza dipendenze ----------
const TAB = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b) => { let c = ~0; for (const x of b) c = TAB[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
function zip(file) {
  const pezzi = [], indice = [];
  let dove = 0;
  for (const [nome, contenuto] of file) {
    const n = Buffer.from(nome), dati = Buffer.from(contenuto), compressi = zlib.deflateRawSync(dati, { level: 9 });
    const comune = Buffer.alloc(26); // data fissa: lo stesso contenuto dà sempre lo stesso pacchetto
    comune.writeUInt16LE(20, 0); comune.writeUInt16LE(0x800, 2); comune.writeUInt16LE(8, 4); comune.writeUInt16LE(0, 6); comune.writeUInt16LE(0x5c21, 8);
    comune.writeUInt32LE(crc(dati), 10); comune.writeUInt32LE(compressi.length, 14); comune.writeUInt32LE(dati.length, 18); comune.writeUInt16LE(n.length, 22);
    pezzi.push(Buffer.from("PK\x03\x04", "latin1"), comune, n, compressi);
    const voce = Buffer.alloc(14); voce.writeUInt32LE(dove, 10);
    indice.push(Buffer.from("PK\x01\x02\x14\x00", "latin1"), comune, voce, n);
    dove += 30 + n.length + compressi.length;
  }
  const centrale = Buffer.concat(indice), fine = Buffer.alloc(22);
  fine.write("PK\x05\x06", 0, "latin1"); fine.writeUInt16LE(file.length, 8); fine.writeUInt16LE(file.length, 10); fine.writeUInt32LE(centrale.length, 12); fine.writeUInt32LE(dove, 16);
  return Buffer.concat([...pezzi, centrale, fine]);
}

// ---------- la skill ----------
const SALTA = new Set(["evals", "node_modules", "__pycache__", ".DS_Store", "out"]);
const cammina = (d) => fs.readdirSync(d, { withFileTypes: true }).sort((x, y) => (x.name < y.name ? -1 : 1)).filter((x) => !(SALTA.has(x.name)) && !x.name.startsWith("~$")).flatMap((x) => (x.isDirectory() ? cammina(path.join(d, x.name)) : [path.join(d, x.name)]));
// Fine riga sempre LF, così il pacchetto è uguale da qualunque computer lo si crei
const testo = (f) => (/\.(?:js|py|md|json|yaml|yml|sh|txt|csv|html|svg)$|\.gitignore$/.test(f) ? Buffer.from(fs.readFileSync(f, "latin1").replace(/\r\n/g, "\n"), "latin1") : fs.readFileSync(f));
const laSkill = () => cammina(skill).map((f) => [path.relative(radice, f).split(path.sep).join("/"), testo(f)]);

// ---------- la versione per ChatGPT ----------
function perChatGpt() {
const ref = (n) => leggi("headhunter", "references", n).trim();
const criteri = JSON.parse(leggi("headhunter", "assets", "spazio", "ricerche", "dati", "criteri.json"));
const tabella = (s) => ["| id | Criterio | Peso | Come si dà il voto |", "|---|---|---|---|", ...s.gruppi.flatMap((g) => g.criteri.map((c) => `| \`${c.id}\` | ${c.nome} | ${c.peso} | ${c.ancore ? Object.entries(c.ancore).map(([k, v]) => `${k} = ${v}`).join("; ") : "lo calcola lo script"} |`))].join("\n");
const esempio = (f) => { const nome = require.resolve(path.join(skill, "assets", "spazio", "cv", f)); return JSON.stringify(require(nome), null, 1); };
const settori = [...new Set(require("../headhunter/scripts/lib/comune").leggiCsv(path.join(radice, "dati", "ticino", "aziende.csv")).map((r) => r.settore))].sort((x, y) => x.localeCompare(y));
// La struttura delle cartelle non esiste in un progetto di ChatGPT: lì il modello elenca i file
const contesto = leggi("headhunter", "assets", "spazio", "CONTESTO.md").trim().replace(/## 5\. Lo spazio di lavoro\n[\s\S]*?\n---\n/, `## 5. I file del progetto

- \`metodo.md\`, \`headhunter.py\`, \`aziende_ticino.csv\`: il metodo, i calcoli, le aziende. Non cambiano.
- \`CONTESTO.md\` (questo), \`ricerca.json\`, \`aziende.json\`, \`annunci.json\`: la mia ricerca. Si sostituiscono a fine sessione.
- **Dati personali:** niente documenti interni dei datori di lavoro e niente lettere di disdetta nel progetto.

---
`);
if (!contesto.includes("I file del progetto")) throw new Error("CONTESTO.md: sezione 5 non trovata");
const PARTI = [
  ["FASE 1. Assessment", ref("assessment.md")],
  ["FASE 2. Risultati e prove", ref("risultati.md")],
  ["FASE 3. Portfolio", ref("portfolio.md")],
  ["FASE 4. Forze, competenze, posizionamento", ref("profilo.md")],
  ["FASE 5. Mappa del mercato", ref("mercato.md")],
  ["FASE 6. CV, lettere, LinkedIn, colloqui", ref("documenti.md")],
  ["FASE 7. Ritmo e automazione", ref("automazione.md")],
  ["PUNTEGGI da 1 a 100", `${ref("punteggi.md")}\n\n## Criteri per le aziende (aziende.json)\n\n${tabella(criteri.aziende)}\n\nLimiti massimi da segnare in "tetti": ${Object.entries(criteri.aziende.tetti).map(([k, v]) => `\`${k}\` (${v.nome}, massimo ${v.massimo})`).join("; ")}.\n\n## Criteri per gli annunci (annunci.json)\n\n${tabella(criteri.annunci)}\n\nLimiti massimi da segnare in "tetti": ${Object.entries(criteri.annunci.tetti).map(([k, v]) => `\`${k}\` (${v.nome}, massimo ${v.massimo})`).join("; ")}.`],
  ["AZIENDE: dall'assessment all'elenco", `\`aziende_ticino.csv\` è un file separato da punto e virgola. Colonne: uid, nome, forma, comune, settore, attivita (dallo scopo nel registro di commercio), indizi (segni di dimensione), sito, stato_sito, carriere, stato_carriere, controllato_il. Fonte: Zefix, Ufficio federale di giustizia. Settore, sito e pagina carriere sono stati trovati in automatico: controllali prima di affermarli.\n\nNomi dei settori da usare nei filtri: ${settori.map((s) => `"${s}"`).join(", ")}.\n\n\`ricerca.json\`, da compilare con ciò che è emerso nelle fasi 1-4:\n\n\`\`\`json\n${JSON.stringify({ settori_preferiti: ["Sanità e sociale"], parole_attivita: ["cure", "anzian", "clinic"], luoghi: ["Locarno", "Muralto", "Losone"], solo_luoghi: true, settori_esclusi: [], aziende_segnalate: [] }, null, 1)}\n\`\`\`\n\n\`parole_attivita\` sono inizi di parola in minuscolo, come le scriverebbe un'azienda nel proprio scopo. \`luoghi\` sono i comuni raggiungibili, scritti come nella colonna "comune"; con \`solo_luoghi\` a true restano solo quelli, altrimenti danno solo qualche punto in più. Se il mestiere esiste in molti settori (cucina, contabilità, pulizie, marketing) lascia vuoti i settori e usa le parole. \`python headhunter.py preseleziona --quante 80\` stampa i primi 80 e scrive \`preselezione.csv\` con tutti gli altri: leggili per settore, perché chi legge riconosce nomi che nessun filtro riconosce. Mancano i piccoli indipendenti, le associazioni e parte degli enti pubblici, comprese le case anziani comunali: cercali negli elenchi del Cantone e aggiungili a mano in \`aziende.json\`.\n\nChi non trovi nell'elenco può comunque esistere: chiedi sempre alla persona quali aziende ha già in mente.`],
  ["REGOLE DELLA SVIZZERA", ref(path.join("paesi", "svizzera.md"))],
  ["MODELLO di CONTESTO.md", contesto],
  ["MODELLO di cv.json (dati inventati)", `\`\`\`json\n${esempio("variants/esempio-it.js")}\n\`\`\`\n\nFacoltativi: \`photo\` (percorso di un'immagine quadrata, oppure false), \`bodySize\` (20 = 10 pt, 21 = 10,5 pt), \`airy\` (true per due pagine), \`extra\` ({"heading": "...", "bullets": ["..."]}). I nomi in \`labels\` vanno nella lingua del CV.`],
  ["MODELLO di lettera.json (dati inventati)", `\`\`\`json\n${esempio("letters/esempio.js")}\n\`\`\``],
];
const metodo = `# Il metodo headhunter, versione per ChatGPT

File creato in automatico dalla skill pubblica https://github.com/paolo-nobile/headhunter-skill (licenza MIT). È diviso in PARTI: leggi per intero quella che ti serve.

${PARTI.map(([t], i) => `- PARTE ${i + 1}. ${t}`).join("\n")}

Quando una guida nomina un file, eccolo: ${Object.entries({ "assessment.md": 1, "risultati.md": 2, "portfolio.md": 3, "profilo.md": 4, "mercato.md": 5, "documenti.md": 6, "automazione.md": 7, "punteggi.md": 8, "territorio.md": 9, "paesi/svizzera.md": 10 }).map(([f, n]) => `\`${f}\` = PARTE ${n}`).join(", ")}.

## Differenze in questo ambiente

Le guide sono scritte per uno spazio di lavoro su computer con Node.js. Qui:

| Nelle guide | Qui |
|---|---|
| \`node punteggi.js\` | \`python headhunter.py punteggi\` (stessi conti, stessi punteggi) |
| \`node preseleziona.js\`, censimento, territorio pronto | \`python headhunter.py preseleziona\` su \`aziende_ticino.csv\` |
| \`distanze.js\` e slider dei minuti nel cruscotto | non ci sono: qui il servizio dei tempi non si raggiunge. Chiedi quali comuni sono raggiungibili e scrivili in \`luoghi\` di \`ricerca.json\` |
| \`node build.js\`, \`node letter.js\` | \`python headhunter.py cv file.json\`, \`python headhunter.py lettera file.json\` |
| cambiare i pesi in \`criteri.json\` | \`python headhunter.py criteri\` crea il file, poi si modifica |
| bottoni del cruscotto ("Prepara CV e lettera", "Copia la richiesta") | non ci sono: si chiede in chat |
| cartelle \`profilo/\`, \`ricerche/dati/\`, \`cv/\` | tutti i file nella stessa cartella |
| \`giro_carriere.js\`, \`trova_carriere.js\` | non ci sono: usa la ricerca web, aprendo le pagine della colonna \`carriere\` |
| \`Registro_candidature.xlsx\` | una tabella in \`CONTESTO.md\`, o un foglio Excel creato da te |
| i file restano da soli | i file vanno scaricati e rimessi nel progetto a fine sessione |

${PARTI.map(([t, corpo], i) => `\n\n${"=".repeat(80)}\nPARTE ${i + 1}. ${t}\n${"=".repeat(80)}\n\n${corpo}`).join("")}
`;
const py = leggi("headhunter", "scripts", "headhunter.py");
const segno = "CRITERI_INCLUSI = None  # nella versione per ChatGPT qui ci sono i criteri predefiniti";
if (!py.includes(segno)) throw new Error("headhunter.py: manca il punto dove inserire i criteri");
const segnoPortali = "PORTALI_INCLUSI = None  # e qui l'elenco dei portali";
if (!py.includes(segnoPortali)) throw new Error("headhunter.py: manca il punto dove inserire i portali");
const testoCriteri = JSON.stringify(criteri), testoPortali = JSON.stringify(JSON.parse(leggi("headhunter", "scripts", "portali", "svizzera.json")).portali.map(({ id, nome, tipo, cantoni, sito, url, cerca, browser, perche }) => ({ id, nome, tipo, cantoni, url: sito || url || (cerca && new URL(cerca).origin), browser, perche })));
if (testoPortali.includes("'''") || testoPortali.includes("\\")) throw new Error("svizzera.json: caratteri da controllare");
if (testoCriteri.includes("'''") || testoCriteri.includes("\\")) throw new Error("criteri.json: caratteri da controllare");
const istruzioni = leggi("chatgpt", "istruzioni.md").trim();
if (istruzioni.length > 7500) throw new Error(`istruzioni.md è troppo lungo: ${istruzioni.length} caratteri`);
return [
  ["LEGGIMI.txt", "1. Crea un progetto in ChatGPT.\n2. Impostazioni del progetto > Istruzioni: incolla tutto il testo di 1_istruzioni_da_incollare.txt\n3. File del progetto: carica metodo.md, headhunter.py e aziende_ticino.csv (solo per il Ticino).\n4. Aggiungi il tuo CV e scrivi: Voglio iniziare una ricerca di lavoro.\n\nGuida completa: https://github.com/paolo-nobile/headhunter-skill/tree/main/chatgpt\n"],
  ["1_istruzioni_da_incollare.txt", "\ufeff" + istruzioni + "\n"],
  ["metodo.md", metodo],
  ["headhunter.py", py.replace(segno, () => `CRITERI_INCLUSI = r'''${testoCriteri}'''`).replace(segnoPortali, () => `PORTALI_INCLUSI = r'''{"portali":${testoPortali}}'''`)],
  ["aziende_ticino.csv", testo(path.join(radice, "dati", "ticino", "aziende.csv"))],
];
}

const pacchetti = () => ({ "headhunter.skill": laSkill(), "headhunter-chatgpt.zip": perChatGpt() });
module.exports = { pacchetti };

if (require.main === module) require("./controlla").esegui({ pacchetti: false }).then((bene) => {
  if (!bene) { console.error("\nPacchetti NON creati: prima correggi i problemi qui sopra."); process.exit(1); }
  for (const [nome, file] of Object.entries(pacchetti())) {
    const dati = zip(file);
    fs.writeFileSync(path.join(radice, nome), dati);
    console.log(`Creato ${nome}: ${file.length} file, ${(dati.length / 1e6).toFixed(2)} MB`);
  }
});
