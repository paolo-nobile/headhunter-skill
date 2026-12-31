// Tutte le prove del repository in un comando. Esce con 1 se una fallisce o non si può eseguire.
// Uso: node strumenti/controlla.js
// Lo lanciano da soli crea_pacchetti.js, git prima di ogni invio (strumenti/hooks/pre-push) e GitHub dopo.
//   Per attivare quello di git, una volta: git config core.hooksPath strumenti/hooks
// strumenti/.privato (mai in Git) dice quali dati personali cercare: {"cartelle": ["C:/percorso/ricerca-privata/kb"], "parole": ["nome da non pubblicare"]}
const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");
const zlib = require("zlib");
const vm = require("vm");
const { spawn } = require("child_process");
const { leggiCsv, leggiJson, normale } = require("../headhunter/scripts/lib/comune");
const { valuta } = require("../headhunter/scripts/lib/calcolo");
const { SETTORI, settore } = require("../headhunter/scripts/lib/settori");
const { FALSO } = require("../headhunter/scripts/lib/carriere");
const Avanzamento = require("../headhunter/scripts/lib/avanzamento");
const Portali = require("../headhunter/scripts/lib/portali");
const zonaDi = require("../headhunter/scripts/lib/zona");
const { misuratore, tabelle } = require("../headhunter/scripts/lib/luoghi");
const { leggiRegole, problemi } = require("../headhunter/assets/spazio/cv/controllo");

const radice = path.join(__dirname, ".."), qui = (...p) => path.join(radice, ...p);
const leggi = (f) => fs.readFileSync(qui(f), "utf8").replace(/^\ufeff/, "").replace(/\r\n/g, "\n");
const LASCIA = new Set([".git", "node_modules", "__pycache__", "out", ".DS_Store"]);
const cammina = (d) => fs.readdirSync(qui(d), { withFileTypes: true }).filter((x) => !LASCIA.has(x.name)).flatMap((x) => (x.isDirectory() ? cammina(path.join(d, x.name)) : [path.join(d, x.name).split(path.sep).join("/")]));
const mostra = (x) => JSON.stringify(x).slice(0, 260);
const differenza = (x, y) => { const i = x.findIndex((v, k) => !uguali(v, y[k])); return `${mostra(x[i])}\n      ${mostra(y[i])}`; };
const uguali = (x, y) => JSON.stringify(x) === JSON.stringify(y);

const lancia = (programma, argomenti) => new Promise((fatto) => {
  let testo = "";
  const p = spawn(programma, argomenti, { env: { ...process.env, PYTHONUTF8: "1", PYTHONDONTWRITEBYTECODE: "1" } });
  for (const s of [p.stdout, p.stderr]) s.setEncoding("utf8").on("data", (x) => (testo += x));
  p.on("error", (e) => fatto({ ok: false, testo: e.message })).on("close", (n) => fatto({ ok: n === 0, testo: testo.trim() }));
});
let trovato;
const python = () => (trovato ??= (async () => {
  for (const p of ["python3", "python", "py"]) if (/^Python 3/.test((await lancia(p, ["--version"])).testo)) return p;
  throw new Error("serve Python 3 per confrontare le due versioni");
})());
const provvisoria = async (fai) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "headhunter-")); try { return await fai(d); } finally { fs.rmSync(d, { recursive: true, force: true }); } };

async function sintassi() {
  const file = cammina("."), male = [];
  for (const f of file.filter((x) => x.endsWith(".js"))) try { new vm.Script(`(function () {${leggi(f)}\n})`, { filename: f }); } catch (e) { male.push(`${f}: ${e.message}`); }
  const py = file.filter((x) => x.endsWith(".py")), r = await lancia(await python(), ["-c", "import ast,sys\nfor f in sys.argv[1:]: ast.parse(open(f,encoding='utf-8').read(), f)", ...py.map((f) => qui(f))]);
  if (!r.ok) male.push(r.testo.split("\n").slice(-3).join(" "));
  for (const f of file.filter((x) => x.endsWith(".json"))) try { JSON.parse(leggi(f)); } catch (e) { male.push(`${f}: ${e.message}`); }
  return { male, detto: `${file.filter((x) => /\.(?:js|py|json)$/.test(x)).length} file` };
}

// Schede a caso, anche scritte male, ma sempre le stesse: un problema trovato oggi si ritrova domani
function schedeACaso(criteri, quante) {
  let seme = 20261221;
  const caso = () => { seme = (seme + 0x6d2b79f5) | 0; let t = Math.imul(seme ^ (seme >>> 15), 1 | seme); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const uno = (...x) => x[Math.floor(caso() * x.length)], volte = (n, f) => Array.from({ length: Math.floor(caso() * (n + 1)) }, (_, i) => f(i));
  const voto = () => { const c = caso(), prova = uno("prova", "prova", "prova", ""); return c < 0.12 ? null : c < 0.18 ? { voto: null, prova: "manca" } : c < 0.23 ? { voto: "na", prova } : c < 0.27 ? 7 : c < 0.31 ? { voto: uno(-1, 11, "molto"), prova } : c < 0.45 ? { stelle: uno(1, 2.4, 3.7, 4.55, 5, 6), recensioni: uno(0, 3, 10, 250, undefined), prova } : { voto: uno(0, 1, 2.5, 5, 6, 7, 8, 9, 10, "8"), prova, certezza: uno("verificato", "stima", undefined, "forse") }; };
  const requisito = (i) => ({ testo: `requisito ${i}`, tipo: uno("obbligatorio", "obbligatorio", "preferenziale", "Preferenziale", "boh"), copertura: uno(0, 0, 0.5, 1, 1, null, undefined, 2), prova: uno("prova", "prova", ""), principale: i === 0 && caso() < 0.8, ambito: uno(undefined, undefined, undefined, "lingue", "formazione", "generico", "altro") });
  const scheda = (s, base) => ({ ...base, voti: Object.fromEntries(s.gruppi.flatMap((g) => g.criteri).filter(() => caso() < 0.85).map((c) => [c.id, voto()]).concat(caso() < 0.05 ? [["inventato", { voto: 5, prova: "x" }]] : [])), tetti: volte(1, () => uno(...Object.keys(s.tetti), "sconosciuto")) });
  const aziende = Array.from({ length: quante }, (_, i) => scheda(criteri.aziende, { nome: `Azienda ${i} SA` }));
  const annunci = Array.from({ length: quante }, (_, i) => ({ ...scheda(criteri.annunci, { titolo: `Ruolo ${i}`, azienda: `Azienda ${uno(i, i, 9999)} SA` }), requisiti: volte(9, requisito) }));
  return JSON.parse(JSON.stringify({ aziende, annunci }));
}

let risposte; // le due prove sotto usano le stesse risposte di Python
const domande = () => { const criteri = JSON.parse(leggi("headhunter/assets/spazio/ricerche/dati/criteri.json")), d = JSON.parse(leggi("strumenti/prove/documenti.json")); return { criteri, ...schedeACaso(criteri, 400), ricerche: ricercheACaso(300), contesto: d.contesto, documenti: d.casi }; };
const daPython = (d) => (risposte ??= provvisoria(async (t) => {
  fs.writeFileSync(path.join(t, "domande.json"), JSON.stringify(d));
  const r = await lancia(await python(), [qui("strumenti/prove/confronta.py"), path.join(t, "domande.json"), path.join(t, "risposte.json")]);
  if (!r.ok) throw new Error(`headhunter.py non risponde: ${r.testo.split("\n").slice(-2).join(" ")}`);
  return JSON.parse(fs.readFileSync(path.join(t, "risposte.json"), "utf8"));
}));

async function calcoli() {
  const d = domande(), suoi = await daPython(d), male = [];
  const esito = (x) => [x.punteggio, x.prima_dei_tetti, x.da, x.a, x.affidabilita, x.fascia, x.livello, x.gruppi.map((g) => g.punteggio), x.tetti_applicati.map((t) => t.nome), x.da_sapere, [...x.avvisi].sort()];
  const az = d.aziende.map((x) => valuta(x, d.criteri.aziende)), an = d.annunci.map((x) => valuta(x, d.criteri.annunci, { aziende: new Map(az.map((x) => [normale(x.nome), x])) }));
  for (const [tipo, miei] of [["aziende", az.map(esito)], ["annunci", an.map(esito)]]) {
    const diversi = miei.map((m, i) => [i, m, [...suoi[tipo][i].slice(0, -1), suoi[tipo][i].at(-1).sort()]]).filter(([, m, s]) => !uguali(m, s));
    if (diversi.length) male.push(`${diversi.length} ${tipo} su ${miei.length} con esito diverso tra calcolo.js e headhunter.py. Il primo, il numero ${diversi[0][0]}:\n      ${differenza(diversi[0][1], diversi[0][2])}`);
  }
  return { male, detto: `${az.length} aziende e ${an.length} annunci a caso, stessi esiti nelle due versioni` };
}

async function documenti() {
  const d = domande(), suoi = (await daPython(d)).documenti, regole = leggiRegole(d.contesto), male = [];
  d.documenti.forEach((c, i) => {
    const miei = problemi(c.dati, regole).map((p) => [p.dove, p.parola]);
    if (!uguali(miei.map((p) => p[1]), c.trova)) male.push(`"${c.nome}": doveva trovare ${mostra(c.trova)}, controllo.js trova ${mostra(miei)}`);
    if (!uguali(miei, suoi[i])) male.push(`"${c.nome}": controllo.js trova ${mostra(miei)}, headhunter.py ${mostra(suoi[i])}`);
  });
  if (leggiRegole("# Contesto\n\n### Competenze\n") !== null) male.push("senza la sezione \"Da non dichiarare\" il documento deve fermarsi");
  const modello = leggiRegole(leggi("headhunter/assets/spazio/CONTESTO.md"));
  if (!modello || modello.length) male.push("nel modello di CONTESTO.md la tabella deve esserci, con sole righe d'esempio");
  await generatori(male);
  return { male, detto: `${d.documenti.length} casi, e i generatori si fermano davvero` };
}

// Le regole non bastano se nessuno le chiama: qui i generatori girano davvero, con una libreria docx finta (non serve npm install)
const generatori = (male) => provvisoria(async (t) => {
  const cv = path.join(t, "cv"), scrivi = (f, testo) => { fs.mkdirSync(path.dirname(path.join(t, f)), { recursive: true }); fs.writeFileSync(path.join(t, f), testo); };
  fs.cpSync(qui("headhunter/assets/spazio/cv"), cv, { recursive: true, filter: (f) => !/node_modules|[\\/]out$/.test(f) });
  scrivi("cv/node_modules/docx/index.js", 'const x = new Proxy(function () {}, { get: (_, k) => (k === "toBuffer" ? async () => Buffer.from("x") : k === Symbol.toPrimitive ? () => "" : x), construct: () => ({}) });\nmodule.exports = x;\n');
  scrivi("cv/soffice.js", 'module.exports = () => { throw new Error("niente PDF in questa prova"); };\n');
  scrivi("CONTESTO.md", "### Da non dichiarare\n\n| Parole | Solo insieme a | Salvo se c'è | Perché |\n|---|---|---|---|\n| Parolavietata | | | prova |\n");
  const casi = [["build.js", "variants", "esempio-it", "cv", "headline"], ["letter.js", "letters", "esempio", "lettera", "subject"]].flatMap(([programma, cartella, modello, comando, campo]) =>
    [true, false].map((vietata) => ({ programma, cartella, comando, vietata, nome: vietata ? "rotta" : "buona", dati: { ...require(path.join(cv, cartella, modello)), file: `${comando}_${vietata}`, [campo]: vietata ? "Uso Parolavietata" : "Testo pulito" } })));
  for (const c of casi) { scrivi(`cv/${c.cartella}/${c.nome}.js`, `module.exports = ${JSON.stringify(c.dati)};\n`); scrivi(`${c.comando}_${c.nome}.json`, JSON.stringify(c.dati)); }
  await Promise.all(casi.flatMap((c) => [
    lancia(process.execPath, [path.join(cv, c.programma), c.nome]).then((r) => {
      const creato = fs.existsSync(path.join(cv, "out", `${c.dati.file}.docx`));
      if (creato === c.vietata) male.push(`${c.programma} ${c.vietata ? "crea un documento con una parola vietata" : "non crea un documento pulito: " + r.testo.slice(0, 200)}`);
    }),
    python().then((p) => lancia(p, [qui("headhunter/scripts/headhunter.py"), c.comando, path.join(t, `${c.comando}_${c.nome}.json`), "--cartella", t, "--uscita", path.join(t, "out")])).then((r) => {
      if ((!r.ok && r.testo.includes("NON creato")) !== c.vietata) male.push(`headhunter.py ${c.comando} ${c.vietata ? "non ferma una parola vietata" : "ferma un documento pulito"}: ${r.testo.slice(0, 200)}`);
    }),
  ]));
});

async function ordine() {
  const profili = JSON.parse(leggi("strumenti/prove/profili.json")), male = [];
  await Promise.all(profili.map((p) => provvisoria(async (t) => {
    const elenchi = await Promise.all(["js", "py"].map(async (v) => {
      const dati = path.join(t, v, "ricerche", "dati");
      fs.mkdirSync(dati, { recursive: true });
      // Con solo_luoghi la versione JavaScript si prova nella forma in un comando solo, quella indicata in SKILL.md
      const f = p.filtri, unico = v === "js" && f.solo_luoghi && ["--territorio", "ticino", "--settori", f.settori_preferiti.join("; "), "--parole", f.parole_attivita.join("; "), "--luoghi", f.luoghi.join("; ")];
      if (!unico) fs.writeFileSync(path.join(dati, "ricerca.json"), JSON.stringify(f));
      const passi = unico ? [[process.execPath, [qui("headhunter/scripts/preseleziona.js"), ...unico, "--cartella", path.join(t, v)]]] : [[process.execPath, [qui("headhunter/scripts/territorio_pronto.js"), "ticino", "--file", qui("dati/ticino/aziende.csv"), "--cartella", path.join(t, v)]],
        v === "js" ? [process.execPath, [qui("headhunter/scripts/preseleziona.js"), "--cartella", path.join(t, v)]] : [await python(), [qui("headhunter/scripts/headhunter.py"), "preseleziona", "--quante", "1", "--cartella", path.join(t, v)]]];
      for (const [x, y] of passi) { const r = await lancia(x, y); if (p.avviso !== undefined && y.join().includes("preseleziona") && r.testo.includes("INCOMPLETO") !== p.avviso) male.push(`${p.nome}: l'avviso sugli elenchi ufficiali ${p.avviso ? "manca" : "non serve"} (${v})`); if (!r.ok || /ATTENZIONE|Non sono comuni/.test(r.testo)) throw new Error(`${p.nome}: ${r.testo.split("\n").slice(-3).join(" ")}`); if (unico) for (const n of p.in_vista || []) if (!r.testo.includes(`  ${n} | `)) male.push(`${p.nome}: ${n} non è tra le aziende che il comando mostra`); }
      return leggiCsv(path.join(dati, "preselezione.csv"));
    }));
    const mappa = (l) => l.map((r) => `${r.uid || r.nome}|${r.punti}|${r.motivi}`).sort();
    const [js, py] = elenchi.map(mappa), altri = new Set(py), soli = js.filter((x) => !altri.has(x));
    if (js.length !== py.length || soli.length) male.push(`${p.nome}: ${js.length} aziende in JavaScript, ${py.length} in Python, ${soli.length} diverse. ${soli[0] || ""}`);
    const fuori = elenchi[0].slice(0, p.primi).filter((r) => (p.tutti_in && !p.tutti_in.includes(r.settore)) || (p.nessuno_in || []).includes(r.settore));
    const aiuti = (n) => elenchi[0].find((r) => r.nome === n)?.motivi.includes("solo aiuti in denaro");
    for (const n of p.solo_aiuti || []) if (aiuti(n) !== true) male.push(`${p.nome}: ${n} dà solo contributi, ma l'elenco non lo dice`);
    for (const n of p.non_solo_aiuti || []) if (aiuti(n) !== false) male.push(`${p.nome}: ${n} manca o risulta un fondo che dà solo contributi`);
    for (const [n, parola] of Object.entries(p.con_parola || {})) if (!elenchi[0].find((r) => r.nome === n)?.motivi.includes(parola)) male.push(`${p.nome}: ${n} dichiara "${parola}" ma resta fuori dalle aziende in linea`);
    for (const [n, parola] of Object.entries(p.senza_parola || {})) if (elenchi[0].find((r) => r.nome === n)?.motivi.includes(parola)) male.push(`${p.nome}: ${n} non è "${parola}", eppure conta come tale`);
    if (p.mai && elenchi[0].some((r) => r.motivi.includes(p.mai))) male.push(`${p.nome}: "${p.mai}" sta in troppe aziende per dire qualcosa, eppure conta`);
    if (fuori.length) male.push(`${p.nome}: tra le prime ${p.primi} c'è ${fuori.map((r) => `${r.nome} (${r.settore})`).join(", ")}`);
  })));
  return { male, detto: `${profili.length} profili inventati, stesso ordine nelle due versioni e nessun settore fuori posto in cima, avviso su ciò che manca` };
}

function esempio() {
  return provvisoria(async (t) => {
    fs.cpSync(qui("esempi/cruscotto-inventato"), t, { recursive: true });
    const r = await lancia(process.execPath, [qui("headhunter/scripts/punteggi.js"), "--cartella", t]), senzaData = (s) => s.replace(/\r\n/g, "\n").replace(/data-creato="\d+"/, "").replace(/\d{4}-\d{2}-\d{2}|\d{1,2}\.\d{1,2}\.\d{4}/g, "DATA");
    if (!r.ok) return { male: [r.testo] };
    const male = ["Classifica.md", "Cruscotto.html"].filter((f) => senzaData(fs.readFileSync(path.join(t, "ricerche", f), "utf8")) !== senzaData(leggi(`esempi/cruscotto-inventato/ricerche/${f}`)));
    return { male: male.map((f) => `${f} pubblicato non è quello che lo script crea oggi. Se il cambiamento è voluto: node headhunter/scripts/punteggi.js --cartella esempi/cruscotto-inventato`), detto: "cruscotto e classifica pubblicati uguali a quelli ricreati" };
  });
}

// Lo slider può nascondere solo ciò che è lontano di sicuro. Qui niente rete: località e minuti inventati.
function distanze() {
  const male = [], t = tabelle([["Bern", "3011", "Bern", "BE", 5], ["Fribourg", "1700", "Fribourg", "FR", 30], ["Biel/Bienne", "2502", "Biel/Bienne", "BE", 37], ["Zürich", "8001", "Zürich", "ZH", 90], ["Giubiasco", "6512", "Bellinzona", "TI", 160], ["Bellinzona", "6500", "Bellinzona", "TI", 155],
    ["Buchs AG", "5033", "Buchs (AG)", "AG", 60], ["Buchs SG", "9470", "Buchs (SG)", "SG", 120], ["Wald", "3086", "Wald (BE)", "BE", 20], ["Wald", "8636", "Wald (ZH)", "ZH", 100]].map(([nome, cap, comune, cantone, minuti]) => ({ nome, cap, comune, cantone, minuti })));
  const minuti = misuratore(t);
  for (const [luogo, atteso] of [["Berna", 5], ["Bern, Svizzera", 5], ["Stadt Bern", 5], ["3011 Bern", 5], ["Friburgo", 30], ["Bienne", 37], ["Biel/Bienne", 37], ["Zurigo o Berna", 5], ["Zürich", 90], ["Zurigo ZH", 90], ["Giubiasco", 160], ["Buchs SG", 120], ["Buchs (AG)", 60],
    ["Buchs", null], ["Wald", null], ["Zurigo o remoto", null], ["Berna o da concordare", null], ["Como", null], ["Svizzera", null], ["", null], [undefined, null]]) if (minuti(luogo) !== atteso) male.push(`"${luogo}": ${minuti(luogo)} minuti invece di ${atteso}`);
  if (misuratore(null) !== null || minuti("Bern", "8001") !== 90) male.push("senza distanze.json non si misura niente, e il codice postale vince sul nome");
  return provvisoria(async (d) => {
    const dati = path.join(d, "ricerche", "dati"), mette = (f, x) => fs.writeFileSync(path.join(dati, f), typeof x === "string" ? x : JSON.stringify(x));
    fs.mkdirSync(dati, { recursive: true });
    mette("aziende.json", [["Vicina", "Berna"], ["Lontana", "Zurigo"], ["Ignota", "Buchs"]].map(([nome, luogo]) => ({ nome, luogo, voti: {} })));
    mette("siti.csv", "uid;nome;comune;settore;tipo;sito;stato_sito;carriere\nA;Uno;Bern;Altro;operativa;https://example.com;confermato;https://example.com/jobs\nB;Due;Zürich;Altro;operativa;;;\n");
    const crea = async () => { const r = await lancia(process.execPath, [qui("headhunter/scripts/punteggi.js"), "--cartella", d]); if (!r.ok) throw new Error(r.testo); return fs.readFileSync(path.join(d, "ricerche", "Cruscotto.html"), "utf8"); };
    if (/id="viaggio"|<details[^>]*data-min|per distanza/.test(await crea())) male.push("lo slider compare anche senza distanze.json");
    mette("distanze.json", { da: "Berna", minuti: 45, fonte: "auto", ...t });
    const pagina = await crea(), min = (n) => new RegExp(`<details[^>]*data-nome="${n}"`).exec(pagina)[0].match(/data-min="(\d+)"/)?.[1];
    if (!uguali([min("vicina"), min("lontana"), min("ignota") ?? "sempre visibile"], ["5", "90", "sempre visibile"])) male.push(`minuti sulle schede: ${[min("vicina"), min("lontana"), min("ignota")]}`);
    if (!/id="viaggio"[^>]*value="45"/.test(pagina)) male.push("lo slider manca o non parte dai minuti detti dalla persona");
    const fasce = JSON.parse(/data-fasce="([^"]*)"/.exec(pagina)[1].replace(/&quot;/g, '"'));
    if (!uguali([fasce.settori[0][0][1], fasce.settori[0][0][18], fasce.settori[0][3][1]], [1, 1, 1])) male.push("i numeri del territorio non sono divisi per distanza");
    const senza = await lancia(process.execPath, [qui("headhunter/scripts/censimento.js"), "--distanza", "--cartella", path.join(d, "altro")]);
    if (senza.ok || !senza.testo.includes("distanze.js")) male.push("censimento.js --distanza deve fermarsi se mancano i tempi di viaggio");
    return { male, detto: "luoghi riconosciuti in più lingue; ciò che non si riconosce resta visibile" };
  });
}

function dati() {
  const righe = leggiCsv(qui("dati/ticino/aziende.csv")), male = [], visti = new Set(), readme = leggi("dati/ticino/README.md");
  const colonne = ["uid", "nome", "forma", "comune", "settore", "attivita", "indizi", "sito", "stato_sito", "carriere", "stato_carriere", "controllato_il"];
  if (!uguali(Object.keys(righe[0]), colonne)) male.push(`colonne diverse da quelle previste: ${Object.keys(righe[0]).join(", ")}`);
  const valido = new Set([...SETTORI, "Immobiliare"]), segna = (prova, cosa) => { const x = righe.filter(prova); if (x.length) male.push(`${x.length} righe ${cosa}, es. ${x[0].nome} ${x[0].carriere || x[0].sito}`); };
  segna((r) => !r.nome || !r.comune, "senza nome o comune");
  segna((r) => !valido.has(r.settore), "con un settore sconosciuto");
  segna((r) => r.uid && (visti.has(r.uid) || !visti.add(r.uid)), "doppie");
  segna((r) => [r.sito, r.carriere].some((u) => u && !/^https?:\/\/[^\s]+$/.test(u)), "con un link non valido");
  segna((r) => r.carriere && r.stato_carriere !== "aggiunta a mano" && FALSO.test(r.carriere), "con un link che non è una pagina di lavoro");
  segna((r) => r.sito && r.stato_sito !== "confermato", "con un sito non confermato");
  const n = [righe.length, righe.filter((r) => r.sito).length, new Set(righe.map((r) => r.carriere).filter(Boolean)).size], scritti = (/\*\*([\d'’]+) aziende[\s\S]*?\*\*([\d'’]+)\*\* con il sito[\s\S]*?\*\*([\d'’]+) pagine/.exec(readme) || []).slice(1).map((x) => +x.replace(/\D/g, ""));
  if (!uguali(n, scritti)) male.push(`dati/ticino/README.md dice ${scritti.join(", ")}, il file ha ${n.join(", ")}`);
  return { male, detto: `${n[0]} aziende, ${n[1]} siti, ${n[2]} pagine carriere` };
}

function link() {
  const md = cammina(".").filter((f) => f.endsWith(".md")), male = [];
  const ancore = (f) => { const conta = {}; return new Set((leggi(f).replace(/```[\s\S]*?```/g, "").match(/^#{1,6}\s.+$/gm) || []).map((r) => { const b = r.replace(/^#+\s+/, "").trim().replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s/g, "-"), k = (conta[b] = (conta[b] ?? -1) + 1); return k ? `${b}-${k}` : b; })); };
  let quanti = 0;
  for (const f of md) for (const [, dove] of leggi(f).replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, "").matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^(?:https?:|mailto:)|[<>]/.test(dove)) continue;
    quanti++;
    const [file, ancora] = decodeURIComponent(dove).split("#"), meta = file ? path.posix.normalize(path.posix.join(path.posix.dirname(f), file)) : f;
    if (!fs.existsSync(qui(meta))) male.push(`${f}: ${dove} non esiste`);
    else if (ancora && meta.endsWith(".md") && !ancore(meta).has(ancora)) male.push(`${f}: ${dove}, il titolo non c'è`);
  }
  return { male, detto: `${quanti} link interni (quelli verso altri siti non si provano)` };
}

function guide() {
  const male = [], testa = /^---\n([\s\S]*?)\n---/.exec(leggi("headhunter/SKILL.md"))?.[1] || "", nome = /^name:\s*(.+)$/m.exec(testa)?.[1], descrizione = /^description:\s*([\s\S]*?)(?=\n\w+:|$(?![\s\S]))/m.exec(testa)?.[1] || "";
  if (nome !== "headhunter") male.push(`SKILL.md: name è "${nome}", deve essere come la cartella`);
  if (!descrizione || descrizione.length > 1024) male.push(`SKILL.md: description ha ${descrizione.length} caratteri, il massimo è 1024`);
  // Un comando citato in una guida deve esistere
  const script = new Set(cammina(".").filter((f) => /\.(?:js|py)$/.test(f)).map((f) => path.basename(f)));
  const guideMd = cammina(".").filter((f) => f.endsWith(".md") && !f.includes("/evals/"));
  for (const f of guideMd) for (const [, s] of leggi(f).matchAll(/(?:node|python3?)\s+(?:[^\s`]*\/)?([\w-]+\.(?:js|py))/g)) if (!script.has(s)) male.push(`${f}: cita ${s}, che non esiste`);
  for (const f of guideMd.filter((x) => x.startsWith("headhunter/"))) for (const [, s] of leggi(f).matchAll(/`((?:references|scripts|assets)\/[\w./-]+\.\w+)`/g)) if (!fs.existsSync(qui("headhunter", s))) male.push(`${f}: cita ${s}, che non esiste`);
  const casi = fs.readdirSync(qui("headhunter/evals"));
  for (const c of casi) {
    const base = `headhunter/evals/${c}`, giudici = fs.existsSync(qui(base, "graders")) ? fs.readdirSync(qui(base, "graders")) : [];
    if (!fs.existsSync(qui(base, "prompt.md")) || !giudici.length || !new RegExp(`^name: ${c}$`, "m").test(leggi(`${base}/case.yaml`))) male.push(`${base}: servono prompt.md, almeno un giudizio in graders/ e in case.yaml lo stesso nome della cartella`);
  }
  return { male, detto: `${guideMd.length} guide, ${casi.length} casi di prova` };
}

function dentro(zip) { // legge i pacchetti già creati
  const file = new Map();
  let i = zip.readUInt32LE(zip.length - 6);
  for (let n = zip.readUInt16LE(zip.length - 12); n > 0; n--) {
    const lungo = zip.readUInt32LE(i + 20), nome = zip.readUInt16LE(i + 28), da = zip.readUInt32LE(i + 42), corpo = da + 30 + zip.readUInt16LE(da + 26) + zip.readUInt16LE(da + 28);
    file.set(zip.toString("utf8", i + 46, i + 46 + nome), zlib.inflateRawSync(zip.subarray(corpo, corpo + lungo)));
    i += 46 + nome + zip.readUInt16LE(i + 30) + zip.readUInt16LE(i + 32);
  }
  return file;
}
function pacchettiAggiornati() {
  const male = [], tutti = Object.entries(require("./crea_pacchetti").pacchetti());
  for (const [nome, file] of tutti) {
    const c = fs.existsSync(qui(nome)) ? dentro(fs.readFileSync(qui(nome))) : new Map();
    const vecchi = file.filter(([f, d]) => !c.get(f)?.equals(Buffer.from(d))).map(([f]) => f), tolti = [...c.keys()].filter((f) => !file.some(([x]) => x === f));
    if (vecchi.length || tolti.length) male.push(`${nome} non è aggiornato (${[...vecchi, ...tolti].slice(0, 4).join(", ")}${vecchi.length + tolti.length > 4 ? "…" : ""}). Rilancia: node strumenti/crea_pacchetti.js`);
  }
  return { male, detto: `${tutti.map(([n]) => n).join(" e ")} uguali ai file` };
}

function privacy() {
  const male = [], file = cammina(".").filter((f) => f !== "strumenti/.privato"), testuali = file.filter((f) => !/\.(?:pdf|png|jpe?g|mp4|docx|xlsx|zip|skill)$/.test(f));
  const testi = [...testuali.map((f) => [f, leggi(f)]), ...require("./crea_pacchetti").pacchetti()["headhunter-chatgpt.zip"].map(([f, d]) => [`headhunter-chatgpt.zip > ${f}`, d.toString()])];
  const generici = [["un numero di telefono", /(?:\+41|\b0041)[\s\d]{9,}|\b0(?:7[5-9]|91)[ ]?\d{3}[ ]?\d{2}[ ]?\d{2}\b/g], ["un indirizzo email", /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g], ["una cartella del computer", /[A-Z]:[\\/]+Users[\\/]+\w+|(?<![\w.\/-])\/(?:home|Users)\/(?!<)\w+/g]];
  const inventato = /@(?:[\w-]+\.)*(?:example\.(?:com|org|ch)|esempio\.ch)$|noreply|^[+\d\s]*(?:00\s?){3,}$/;
  for (const [f, t] of testi) for (const [cosa, re] of generici) for (const [x] of t.matchAll(re)) if (!inventato.test(x)) male.push(`${f}: contiene ${cosa} (${x.slice(0, 6)}…)`);
  const conf = qui("strumenti/.privato");
  if (!fs.existsSync(conf)) {
    if (!process.env.CI) male.push("non eseguita la ricerca dei dati personali: crea strumenti/.privato (esempio in cima a controlla.js), anche vuoto: {}");
    return { male, detto: "solo telefoni, email e cartelle: i dati personali si cercano sul computer di chi pubblica" };
  }
  const { cartelle = [], parole = [] } = JSON.parse(leggi("strumenti/.privato")), privati = new Set(parole);
  for (const c of cartelle) {
    if (!fs.existsSync(c)) { male.push("strumenti/.privato: una cartella non esiste più"); continue; }
    for (const f of fs.readdirSync(c, { recursive: true }).map(String).filter((x) => /\.(?:md|txt|js|json)$/.test(x) && !x.includes("node_modules"))) {
      const t = fs.readFileSync(path.join(c, f), "utf8");
      for (const re of [/\+41[ \d]{9,14}/g, /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, /\b[Vv]ia [A-Z][\w'à-ú]+(?: [A-Z][\w'à-ú]+)* \d+/g]) for (const [x] of t.matchAll(re)) privati.add(x.trim());
    }
  }
  for (const [f, t] of testi) for (const x of privati) if (t.includes(x)) male.push(`${f}: contiene un dato personale (${x.slice(0, 3)}…)`);
  return { male, detto: `${testi.length} testi, ${privati.size} dati personali cercati (non si leggono ${file.length - testuali.length} file tra PDF, immagini, video e pacchetti)` };
}

// Lo stato della ricerca, a caso ma sempre uguale: le due versioni devono dire le stesse cose, soprattutto quando manca qualcosa
function ricercheACaso(quante) {
  let seme = 20261230;
  const caso = () => { seme = (seme * 1103515245 + 12345) % 2147483648; return seme / 2147483648; }, uno = (...x) => x[Math.floor(caso() * x.length)], fino = (n) => Math.floor(caso() * (n + 1));
  const mestieri = ["Falegname", "Schreiner:in 80-100%", "Scenografa (m/f/d)", "Docente di laboratorio", "Stage in segheria", "Restauratore di mobili, 60%", "Autista", "Relazioni internazionali", "Intern, bottega"];
  const annuncio = (i) => ({ titolo: uno(...mestieri), azienda: uno("Legno Esempio SA", "Bottega Prova Sagl", "jobup.ch", ""), link: uno(`https://www.jobs.ch/it/offerte/detail/00000000-0000-4000-8000-${String(fino(9)).padStart(12, "0")}/`, `https://esempio.ch/a?id=${fino(9)}`, `https://esempio.ch/posto/${i}/`), data: uno("2026-12-01", "2026-12-20", ""), parole: uno([], ["falegname"], ["falegname", "legno"]) });
  return Array.from({ length: quante }, () => {
    const giro = "2026-12-30T10:00", trovati = Object.fromEntries(Array.from({ length: fino(8) }, (_, i) => [`t${i}`, annuncio(i)])), fine = uno("2026-12-30T12:00:00.000Z", null);
    const letta = () => uno({ fatto: "2026-12-30", lette: 3, pagine: 3, annunci: fino(3) }, { lette: fino(4), pagine: 5, annunci: 2, errore: "il sito risponde 500" }, { fatto: "2026-12-30", lette: 300, pagine: 300, annunci: 9, tronca: true }, {});
    const portali = Object.fromEntries(Array.from({ length: fino(5) }, (_, i) => [`p${i}`, uno({ nome: `Portale ${i}`, modo: "browser", perche: "chiede l'accesso" }, { nome: `Portale ${i}`, modo: "auto", ...(caso() < 0.3 && { parziale: "solo gli ultimi 50" }), ricerche: { a: letta(), ...(caso() < 0.6 && { b: letta() }) } })]));
    const pagine = Array.from({ length: fino(3) }, (_, i) => ({ id: `c${i}`, nome: `Azienda ${i}`, url: "https://esempio.ch", motivo: "si compone nel browser" })), siti = fino(9);
    const aperto = () => ({ esito: uno("letto", "non letto"), perche: uno("", "letta la pagina 1 di 6", "in parte: letta la pagina 1 di 6"), giro: uno(giro, giro, "2026-01-01T10:00"), ...(caso() < 0.2 && { sempre: true }) });
    const finita = caso() < 0.25; // una su quattro senza niente in sospeso
    if (finita) { for (const x of Object.values(portali)) if (x.ricerche) for (const k of Object.keys(x.ricerche)) x.ricerche[k] = { fatto: "2026-12-30", lette: 3, pagine: 3, annunci: 2 }; }
    return JSON.parse(JSON.stringify({
      filtri: { famiglie: ["Legno", "Scena", "Scuola", "Restauro", "Vuota"].slice(0, 1 + fino(4)).map((nome) => ({ nome, cerca: nome === "Vuota" ? [] : [nome.toLowerCase()], titoli: uno([], ["falegnam", "schreiner"], ["docent"]) })), parole_escluse: uno([], ["stage", "autista"], ["intern", "autista"]), ...(caso() < (finita ? 1 : 0.3) && { poche_famiglie_perche: "una sola strada, scelta sua" }) },
      copertura: { giro, fine: finita ? "2026-12-30T12:00:00.000Z" : fine, portali, siti: finita ? { totale: 5, fatte: 5, limite: 5, tutte: 9 } : uno({}, { totale: 9, fatte: siti, mute: fino(2), vietate: fino(2), ...uno({}, { agenzie_fuori: [] }, { agenzie_fuori: ["Lavoro Esempio SA", "Personal Muster AG"] }, { agenzie_errore: "elenco delle agenzie non letto" }) }, { totale: 5, fatte: 5, limite: 5, tutte: 9 }, { assente: "niente censimento" }, { assente: "", manca: true }), carriere: finita ? { totale: 4, lette: 4, da_aprire: pagine, non_lette: [] } : uno({}, { totale: 4, lette: fino(4), da_aprire: pagine, non_lette: [{ nome: "Azienda X", perche: "non risponde" }] }) },
      trovati, valutati: Object.values(trovati).filter(() => caso() < 0.3), esiti: { annunci: Object.fromEntries(Object.keys(trovati).filter(() => caso() < (finita ? 1 : 0.3)).map((k) => [k, "troppo lontano dal profilo"])), aggiunti: !finita && caso() < 0.3 ? { z1: annuncio(99) } : {}, aperti: Object.fromEntries([...Object.keys(portali), ...pagine.map((x) => x.id), "carriere"].filter(() => caso() < (finita ? 1 : 0.35)).map((k) => [k, { ...aperto(), ...(finita && { giro }) }])) },
    }));
  });
}
async function contoRicerca() {
  const casi = domande().ricerche, suoi = (await daPython(domande())).ricerche, male = [];
  const miei = casi.map((t) => { const { aggiornato, adesso, ...s } = Avanzamento.stato(null, t), q = Avanzamento.coda(t); return JSON.parse(JSON.stringify([s, Avanzamento.riga(s), q.da.map((x) => x.id), q.scartate, q.parola, Object.values(t.trovati).map((x) => Avanzamento.chiavi(x))])); });
  const diversi = miei.filter((m, i) => !uguali(ordinato(m), ordinato(suoi[i])));
  if (diversi.length) { const i = miei.indexOf(diversi[0]); male.push(`${diversi.length} ricerche su ${casi.length} con un conto diverso tra avanzamento.js e headhunter.py. La numero ${i}:\n      ${differenza(ordinato(miei[i]), ordinato(suoi[i]))}`); }
  const finite = miei.filter((m) => m[0].finita).length;
  if (!finite || finite === casi.length) male.push(`casi poco utili: ${finite} finiti su ${casi.length}`);
  // La barra deve dire il lavoro che resta: con metà dei siti da leggere non può sembrare quasi finita
  const meta = Avanzamento.stato(null, { ...casi[0], esiti: { annunci: {}, aperti: {}, aggiunti: {} }, trovati: { x: { titolo: "Falegname", link: "x", fonti: [] } }, copertura: { giro: "g", portali: { p: { nome: "P", modo: "auto", ricerche: { a: { fatto: true, annunci: 1, lette: 1, pagine: 1 } } } }, siti: { totale: 8000, fatte: 4000 }, carriere: { totale: 300, lette: 300 } } }).perc;
  if (meta > 75) male.push(`con metà dei siti da leggere la barra dice ${meta}%`);
  // Una parola esclusa non deve nascondere una parola diversa che comincia allo stesso modo
  for (const [parola, titolo, via] of [["intern", "Relazioni internazionali", false], ["intern", "Internal Communications", false], ["intern", "Intern, bottega", true], ["sales", "Salesforce Administrator", false], ["elettricist", "Elettricista AFC", true]]) if ((Avanzamento.classifica({ filtri: { parole_escluse: [parola] }, trovati: { x: { titolo, link: "x" } }, esiti: { annunci: {}, aggiunti: {} }, valutati: [] })[0].stato === "escluso") !== via) male.push(`la parola esclusa "${parola}" ${via ? "non toglie" : "nasconde"} "${titolo}"`);
  for (const [m, detto] of [[0, ""], [3, "Mancano pochi"], [38, "circa 40 minuti"], [62, "circa un'ora"], [88, "Manca circa un'ora e mezza"], [125, "circa 2 ore di"], [155, "circa 2 ore e mezza"]]) if (detto ? !Avanzamento.quanto(m).includes(detto) : Avanzamento.quanto(m)) male.push(`tempo che manca, ${m} minuti: "${Avanzamento.quanto(m)}"`);
  return { male, detto: `${casi.length} ricerche a caso, ${finite} complete: stesso conto e stesse mancanze nelle due versioni` };
}
const ordinato = (x) => (Array.isArray(x) ? x.map(ordinato) : x && typeof x === "object" ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, ordinato(x[k])])) : x);

// La ricerca vera, dall'inizio alla fine, su un sito finto acceso qui sul computer: legge fino in fondo, riprende, e non si lascia chiudere prima
function ricercaCompleta() {
  const male = [], chiede = [], deve = (vero, cosa) => { if (!vero) male.push(cosa); };
  const annuncio = (titolo, luogo) => `<li><a href="/annuncio/${titolo.toLowerCase().replace(/ /g, "-")}">${titolo}</a> Bottega Esempio ${luogo}</li>`;
  const LISTA = [[annuncio("Falegname di palco", "3011 Bern"), annuncio("Verniciatore lontano", "8001 Zürich"), annuncio("Falegname appena oltre", "3700 Spiez"), annuncio("Lattoniere appena oltre", "3700 Spiez")], [annuncio("Autista furgone", "3011 Bern"), annuncio("Costruttrice scenografie", "3011 Bern")], [annuncio("Restauratrice mobili", "Localita Sconosciuta")]];
  let zoppa = 0;
  const sito = http.createServer((q, r) => {
    const u = new URL(q.url, "http://x"), p = +(u.searchParams.get("p") || 1), manda = (testo, stato = 200) => { r.writeHead(stato, { "Content-Type": "text/html; charset=utf-8" }); r.end(testo); };
    if (u.pathname !== "/robots.txt") chiede.push(q.url);
    if (u.pathname === "/robots.txt") return manda("User-agent: *\nDisallow: /vietato");
    if (u.pathname === "/lista") return manda(`<ul>${(LISTA[p - 1] || LISTA[2]).join("")}</ul>`); // dopo l'ultima ripete l'ultima
    if (u.pathname === "/catena") return manda(`<html><head><title>3 posti</title><link rel="next" href="/catena?p=${p + 1}"></head><ul>${[1, 2].map((i) => annuncio(p * 2 - 2 + i <= 3 ? `Docente laboratorio ${"abc"[p * 2 - 3 + i]}` : `Riempitivo numero ${p}${i}`, "3011 Bern")).join("")}</ul></html>`);
    if (u.pathname === "/jobs" && !zoppa++) return manda(`<script id="__NEXT_DATA__">${JSON.stringify({ props: { pageProps: { jobsSSR: { errorText: "riprova" } } } })}</script>`); // la prima volta la pagina arriva senza elenco
    if (u.pathname === "/jobs") return manda(`<script id="__NEXT_DATA__">${JSON.stringify({ props: { pageProps: { jobsSSR: { resultCount: 1, pageSize: 20, jobs: [{ title: "<div class=X><h1>Ebanista di teatro</h1></div>", companyName: "Bottega &amp; Esempio", location: "3011 Bern </span", jobId: "9" }] } } } })}</script>`);
    if (u.pathname === "/carriere") return manda(`<h1>Posti</h1><a href="/posti/assistente-di-scena-${"abc"[p - 1]}">Assistente di scena ${"abc"[p - 1]}</a>${p < 3 ? `<a href="/carriere?p=${p + 1}">Avanti</a>` : ""}`);
    if (u.pathname === "/parziale") return manda(`<p>Visualizzati: 1 di 7</p><a href="/posti/assistente-al-restauro">Assistente al restauro</a><button>Mostra altri lavori</button>`);
    if (u.pathname === "/lavora") return manda(`<h1>Lavora con noi</h1><a href="/posti/tecnica-di-laboratorio-legno">Tecnica di laboratorio legno</a>`);
    return manda("no", 403);
  });
  return provvisoria(async (d) => {
    await new Promise((ok) => sito.listen(0, "127.0.0.1", ok));
    try {
      const base = `http://127.0.0.1:${sito.address().port}`, dati = path.join(d, "ricerche", "dati"), mette = (f, x) => fs.writeFileSync(path.join(dati, f), JSON.stringify(x)), legge = (f) => JSON.parse(fs.readFileSync(path.join(dati, f), "utf8"));
      fs.mkdirSync(dati, { recursive: true });
      const R = (...x) => lancia(process.execPath, [qui("headhunter/scripts/ricerca.js"), "--cartella", d, ...x]);
      const filtri = { portali_paese: "prova", cantoni: ["BE"], luoghi: ["Bern"], senza_censimento_perche: "prova senza aziende", parole_escluse: ["autista"], famiglie: ["Legno", "Scena", "Scuola", "Restauro"].map((nome) => ({ nome, cerca: [nome], titoli: ["falegnam"] })) };
      const elenco = (id, cerca, altro) => ({ id, nome: `Portale ${id}`, tipo: "generale", motore: "elenco", cerca: base + cerca, annuncio: "/annuncio/", ...altro });
      mette("portali.json", { portali: [elenco("lista", "/lista?p={p}"), elenco("catena", "/catena", { seguente: true }), elenco("chiuso", "/chiuso"), { id: "codice", nome: "Portale codice", tipo: "generale", motore: "next", url: base }, elenco("vietato", "/vietato"), elenco("altrove", "/altrove", { cantoni: ["GE"] }), { id: "mano", nome: "Portale mano", tipo: "generale", browser: base, perche: "chiede l'accesso" }] });
      mette("distanze.json", { da: "Berna", minuti: 45, fonte: "auto", ...tabelle([["Bern", "3011", "Bern", "BE", 5], ["Spiez", "3700", "Spiez", "BE", 52], ["Zürich", "8001", "Zürich", "ZH", 90]].map(([nome, cap, comune, cantone, minuti]) => ({ nome, cap, comune, cantone, minuti }))) });
      mette("aziende.json", [{ nome: "Falegnameria Esempio", luogo: "Berna", carriere: `${base}/lavora`, voti: {} }, { nome: "Teatro Esempio", luogo: "Berna", carriere: `${base}/carriere`, voti: {} }, { nome: "Restauri Esempio", luogo: "Berna", carriere: `${base}/parziale`, voti: {} }]);
      // Non parte se guarda una strada sola
      for (const [f, cosa] of [[{ ...filtri, famiglie: [] }, "senza famiglie di ruoli"], [{ ...filtri, famiglie: filtri.famiglie.slice(0, 3) }, "con tre famiglie e nessun motivo"]]) { mette("ricerca.json", f); deve(!(await R()).ok, `la ricerca parte ${cosa}`); }
      mette("ricerca.json", filtri);
      deve(!(await R("--stato")).ok, "--stato dice bene senza nessuna ricerca");
      // Interrotta e ripresa: non è finita, e non rilegge
      const inizio = await R("--portali", "lista");
      const meta = await R("--stato");
      deve(!meta.ok && /NON è finita/.test(meta.testo), "una lettura interrotta risulta finita");
      // Un luogo prima incerto e ora chiaramente lontano esce alla ripresa, senza portarsi via l'annuncio vicino con lo stesso titolo; e il posto scritto nel link vale anche per chi c'era già
      const doppio = { titolo: "Tecnica di laboratorio legno", azienda: "", luogo: "Zürich", link: "https://esempio.ch/annuncio/x1", data: "", dal: "2026-01-02", fonti: ["prova"], parole: [], zona: null };
      mette("trovati.json", { ...legge("trovati.json"), aaaaaaa1: doppio, aaaaaaa2: { ...doppio, titolo: "Falegname altrove", azienda: "Bottega Prova", luogo: "Bern", link: "https://esempio.ch/posti/falegname_zuerich_12/", zona: true, sede: true } });
      const primo = chiede.filter((x) => x.startsWith("/lista")).length, intera = await R();
      deve(chiede.filter((x) => x.startsWith("/lista")).length === primo, `la ripresa rilegge le pagine già lette. La prima lettura diceva: ${inizio.testo.slice(-250)}`);
      const titoli = Object.values(legge("trovati.json")).map((x) => x.titolo), c = legge("copertura.json");
      for (const t of ["Falegname di palco", "Costruttrice scenografie", "Restauratrice mobili", "Docente laboratorio a", "Docente laboratorio c", "Tecnica di laboratorio legno", "Falegname appena oltre", "Ebanista di teatro", "Assistente di scena a", "Assistente di scena c", "Assistente al restauro"]) deve(titoli.includes(t), `annuncio perso: ${t}. Trovati: ${titoli.join(", ")}. ${intera.testo.slice(-900)}`);
      deve(Object.values(legge("trovati.json")).some((x) => x.sede && x.fonti.join() === "sito dell'azienda") && /LUOGO DEL POSTO DA VERIFICARE/.test((await R("--da-guardare", "50")).testo), "un'azienda non scrive il luogo del posto, e la sua sede passa per il luogo di lavoro");
      deve(!titoli.includes("Falegname altrove") && Object.values(legge("trovati.json")).find((x) => x.titolo === doppio.titolo)?.azienda === "Falegnameria Esempio", "alla ripresa resta un posto che il link dice lontano, o si perde quello vicino con lo stesso titolo");
      const ebanista = Object.values(legge("trovati.json")).find((x) => x.titolo === "Ebanista di teatro");
      deve(ebanista?.luogo === "Bern" && ebanista.azienda === "Bottega & Esempio", `il codice della pagina resta nel luogo o nel nome dell'azienda: ${ebanista?.luogo}, ${ebanista?.azienda}`);
      deve(!titoli.includes("Verniciatore lontano") && !titoli.includes("Lattoniere appena oltre"), "un annuncio fuori zona resta in elenco");
      deve(Object.values(legge("trovati.json")).find((x) => x.titolo === "Falegname appena oltre")?.oltre === 52 && /POCO OLTRE/.test((await R("--da-guardare", "50")).testo), "un posto adatto a pochi minuti dal limite sparisce, o non si dice che è oltre");
      deve(!titoli.some((t) => /Riempitivo numero 3/.test(t)), "un portale che ricomincia con annunci qualsiasi non viene fermato");
      deve(!c.portali.altrove && !chiede.some((x) => /altrove|vietato/.test(x)), "letto un portale di un'altra zona, o una pagina vietata da robots.txt");
      deve(/Restauri Esempio.*mostra 1 annunci su 7/.test((await R("--da-aprire")).testo) && !/Teatro Esempio/.test((await R("--da-aprire")).testo), "una pagina di azienda letta solo in parte passa per letta");
      const s = await R("--stato");
      for (const n of ["Portale chiuso", "Portale vietato", "Portale mano", "annunci da guardare"]) deve(!s.ok && s.testo.includes(n), `--stato non dice che manca: ${n}`);
      deve(/id="ricerca"/.test(fs.readFileSync(path.join(d, "ricerche", "Cruscotto.html"), "utf8")) && fs.existsSync(path.join(dati, "avanzamento.js")), "nel cruscotto manca la barra della ricerca");
      // Chi guarda: niente chiusura e niente scarti senza motivo
      deve(!(await R("--chiudi")).ok && !legge("copertura.json").chiusa, "--chiudi accetta una ricerca incompleta");
      const id = (t) => Object.entries(legge("trovati.json")).find(([, x]) => x.titolo === t)[0];
      deve(!(await R("--scarta", id("Falegname di palco"))).ok, "si può scartare un annuncio senza motivo");
      deve(!(await R("--non-letto", "chiuso")).ok, "si può saltare un portale senza motivo");
      mette("annunci.json", [{ titolo: "Falegname di palco", azienda: "Bottega Esempio", link: `${base}/annuncio/falegname-di-palco`, voti: {}, requisiti: [] }]);
      fs.writeFileSync(path.join(d, "visti.json"), JSON.stringify([{ titolo: "Tecnico di scena", azienda: "Teatro Esempio", luogo: "Berna", link: "https://esempio.ch/scena" }]));
      deve((await R("--letto", "mano", "--annunci", path.join(d, "visti.json"))).ok && Object.values(legge("esiti.json").aggiunti).some((x) => x.titolo === "Tecnico di scena"), "gli annunci letti nel browser non entrano nell'elenco");
      deve(/pagine di aziende da aprire a mano: 1/.test((await R("--chiudi")).testo), "si chiude con pagine di aziende lette a metà"); await R("--non-letto", "carriere", "--perche", "si guarda la prossima volta");
      await R("--non-letto", "chiuso,vietato", "--perche", "il sito non accetta letture automatiche");
      const quasi = await R("--chiudi"); deve(!quasi.ok && /annunci da guardare: 14 su/.test(quasi.testo), `con gli annunci ancora da guardare la chiusura deve fallire: ${quasi.testo.slice(0, 300)}`);
      await R("--scarta", [...Object.keys(legge("trovati.json")), ...Object.keys(legge("esiti.json").aggiunti)].join(","), "--perche", "prova");
      const chiusa = await R("--chiudi"), cartella = path.join(d, "ricerche", "annunci"), riepilogo = fs.existsSync(cartella) && fs.readdirSync(cartella).find((f) => f.endsWith("_copertura.md"));
      deve(chiusa.ok && riepilogo, `una ricerca completa non si chiude: ${chiusa.testo.slice(0, 400)}`);
      if (riepilogo) deve(fs.readFileSync(path.join(d, "ricerche", "annunci", riepilogo), "utf8").includes("Portale chiuso"), "il riepilogo non dice che cosa non è stato letto");
    } finally { sito.closeAllConnections?.(); sito.close(); }
    return { male, detto: "legge fino all'ultima pagina, riprende senza rileggere, rispetta i divieti e si chiude solo quando non manca niente" };
  });
}

// Workday scrive il totale solo nella prima risposta: chi non lo sa si ferma alla seconda pagina
async function sistemiLunghi() {
  const vero = globalThis.fetch, male = [], prova = async (ferma) => {
    globalThis.fetch = async (_, o) => { const da = JSON.parse(o.body).offset; if (da >= ferma) return new Response("no", { status: 500 }); return new Response(JSON.stringify({ total: da ? 0 : 65, jobPostings: Array.from({ length: Math.min(20, 65 - da) }, (_, i) => ({ title: `Posto ${da + i}`, locationsText: "Bern", externalPath: `/job/${da + i}` })) })); };
    return (await require("../headhunter/scripts/lib/carriere").leggiCarriere("https://esempio.wd3.myworkdayjobs.com/lavoro")).annunci;
  };
  try {
    const tutti = await prova(Infinity), meta = await prova(40);
    if (tutti.length !== 65 || tutti.parziale) male.push(`Workday: letti ${tutti.length} annunci su 65`);
    if (meta.length !== 40 || !/40 annunci su 65/.test(meta.parziale || "")) male.push(`Workday interrotto a metà: ${meta.length} annunci, avviso "${meta.parziale}"`);
    // Il sistema di candidatura sta dentro la pagina, ma il primo indirizzo che si incontra è un servizio tecnico
    const html = (x) => new Response(x, { headers: { "content-type": "text/html" } }), { leggiCarriere } = require("../headhunter/scripts/lib/carriere");
    globalThis.fetch = async (u) => { u = String(u); if (/robots/.test(u)) return html(""); if (/statistiche\.recruitee/.test(u)) return new Response("no", { status: 404 });
      if (/bottega\.recruitee/.test(u)) return new Response(JSON.stringify({ offers: Array.from({ length: 12 }, (_, i) => ({ title: `Falegname di laboratorio ${i}`, city: "Bern", careers_url: `https://posti.esempio.ch/o/${i}` })) }));
      return html('<script src="https://statistiche.recruitee.com/x.js"></script><a href="/o/1">Falegname di laboratorio 1</a><a href="https://bottega.recruitee.com/o/libera">Libera</a>'); };
    const dentro = (await leggiCarriere("https://posti.esempio.ch/l/it/")).annunci; if (dentro.length !== 12) male.push(`sistema di candidatura dentro la pagina: letti ${dentro.length} annunci su 12`);
    // Una pagina che non risponde al primo colpo non è la fine dell'elenco
    let colpi = 0; globalThis.fetch = async (u) => { u = String(u); if (/robots/.test(u)) return html(""); if (/page=1/.test(u) && ++colpi < 2) return new Response("no", { status: 503 });
      return html(/page=1/.test(u) ? '<a href="/posti/tornitrice">Tornitrice in legno (m/f)</a>' : '<a href="/posti/falegname">Falegname di bottega (m/f)</a><a href="/posti?page=1">Next page</a>'); };
    const lenta = (await leggiCarriere("https://lento.esempio.ch/posti")).annunci; if (lenta.length !== 2 || lenta.parziale) male.push(`una pagina lenta chiude l'elenco: letti ${lenta.length} annunci su 2, "${lenta.parziale || ""}"`);
    // I posti stanno dietro un secondo link: si segue, ma la prima pagina del sito non è un elenco e un titolo solo non basta per dire "letta"
    const dietro = async (primo, altri) => { globalThis.fetch = async (u) => { const p = new URL(String(u)).pathname; return html(/robots/.test(p) ? "" : altri[p] ?? `<p>${"La bottega lavora il legno da tre generazioni. ".repeat(20)}</p>${primo}`); }; return (await leggiCarriere("https://passo.esempio.ch/lavora-con-noi")).annunci; };
    const due = '<a href="/posti/1">Falegname di bottega (m/f)</a><a href="/posti/2">Tornitrice in legno (m/f)</a>';
    const seguito = await dietro('<a href="/posti">Posizioni vacanti</a>', { "/posti": due }), casa = await dietro('<a href="/">Offene Stellen</a>', { "/": due }), uno = await dietro('<a href="/posti">Open positions</a>', { "/posti": '<a href="/corso">Corso per falegname formatore (m/f)</a>' });
    if (seguito.length !== 2 || seguito.parziale) male.push(`i posti dietro un secondo link non si leggono: ${seguito.length} su 2`);
    if (casa.length) male.push("la prima pagina del sito passa per un elenco di posti");
    // Un riquadro ripetuto in ogni pagina non fa sfogliare all'infinito un elenco finito
    let sfogliate = 0; globalThis.fetch = async (u) => { u = String(u); if (/robots/.test(u)) return html(""); const n = +(/pagina\/(\d+)/.exec(u)?.[1] || 1); sfogliate = Math.max(sfogliate, n);
      return html(`${n < 3 ? `<a href="/annunci/7710${n}">Intagliatore numero ${n}</a>` : ""}<h3>Tornitrice in legno (m/f)</h3><a href="/annunci/pagina/${n + 1}">Next page</a>`); };
    const riquadro = (await leggiCarriere("https://riquadro.esempio.ch/annunci")).annunci;
    if (riquadro.length !== 3 || riquadro.parziale || sfogliate > 3) male.push(`un riquadro ripetuto fa sfogliare ${sfogliate} pagine invece di 3: ${riquadro.length} annunci, "${riquadro.parziale || ""}"`);
    // L'elenco sta in un riquadro di un altro sistema: si legge quello, tutte le pagine, e non i titoli attorno
    const casaPosti = (r) => async (u) => { u = String(u); if (/robots/.test(u)) return html(""); const h = new URL(u).host;
      if (/umantis/.test(h)) { const n = +(/tc1=p(\d)/.exec(u)?.[1] || 1); return html(`<a href="/Vacancies/900${n}/Description/1">Doratore laboratorio ${n} (m/f)</a><p>1 - 1 of 3</p>${n < 3 ? `<a href="?tc1=p${n + 1}&amp;t=9#x"><i></i></a>` : ""}<a href="/Vacancies/9009/Application/1">Unsolicited application 100%</a>`); }
      if (/intervieweb/.test(h)) return html(/iframeAnnunci/.test(u) && /k=chiave/.test(u) && /[?&]d=riquadri\.esempio\.ch(?:&|$)/.test(u) ? '<a href="/app.php?act1=1&amp;IdAnnuncio=47">Rilegatrice</a>' : "");
      return html(`<p>${"La bottega lavora il legno. ".repeat(30)}</p><a href="/servizi">Consulente per i restauri</a>${r}`); };
    for (const [nome, r, quanti] of [["Umantis", '<iframe data-src="https://prova.umantis.com/Jobs/All"></iframe>', 3], ["Intervieweb", '<script src="https://prova.intervieweb.it/integration/register_js.php?k=no"></script><script src="https://prova.intervieweb.it/integration/announces_js.php?&k=chiave&d=altronome.ch&LAC=x"></script>', 1], ["indirizzo nel codice", '<script>{"u":"https:\\/\\/prova.umantis.com\\/Jobs\\/All"}</script>', 3]]) {
      globalThis.fetch = casaPosti(r); const l = (await leggiCarriere("https://riquadri.esempio.ch/lavora-con-noi")).annunci;
      if (l.length !== quanti || l.some((x) => /restauri|unsolicited/i.test(x.titolo))) male.push(`${nome}, elenco in un riquadro: ${l.length} annunci su ${quanti} (${l.map((x) => x.titolo).join(", ")})`);
    }
    // Tre passi: la pagina "lavora con noi", il link "Posizioni aperte", e l'elenco in un riquadro che sta solo lì, anche su un indirizzo dell'azienda
    for (const casa of ["ohws.prospective.ch/public/v1/careercenter/1/", "recruiting.passi.esempio.ch/it/"]) {
      globalThis.fetch = async (u) => { const x = new URL(String(u)); if (/robots/.test(x.pathname)) return html(""); if (!/^passi\./.test(x.host)) return html('<a href="/posti/4001">Vetraia di bottega 80 - 100 %</a><a href="/posti/4002">Accordatore di pianoforti (m/f)</a>'); return html(/posizioni/.test(x.pathname) ? `<p>Ecco i posti</p><iframe src="https://${casa}"></iframe>` : `<p>${"La nostra casa. ".repeat(60)}</p><a href="/posizioni-aperte">Posizioni aperte</a>`); };
      const l = (await leggiCarriere("https://passi.esempio.ch/lavora-con-noi")).annunci; if (l.length !== 2) male.push(`elenco in un riquadro dietro "Posizioni aperte" (${casa.split("/")[0]}): ${l.length} annunci su 2`);
    }
    globalThis.fetch = async (u) => html(/robots/.test(String(u)) ? "" : '<a href="/Vacancies/9001/Description/1">Doratore di laboratorio (m/f)</a><p>1 - 1 of 3</p>');
    const zitta = (await leggiCarriere("https://zitta.umantis.com/Jobs/All")).annunci; if (!/1 annunci su 3/.test(zitta.parziale || "")) male.push(`un elenco che dice "1 - 1 of 3" passa per completo: "${zitta.parziale || ""}"`);
    // Un mestiere di una parola sola è un posto se l'indirizzo porta il numero di un annuncio; un pulsante o un reparto no
    globalThis.fetch = async (u) => html(/robots/.test(String(u)) ? "" : '<a href="/annuncio-di-lavoro/48211-liutaio/">Liutaio</a><a href="/annuncio-di-lavoro/48212-ebanista/">Ebanista</a><a href="/jobs/48216">Addetta stampa</a><a href="/jobs/48217">Stampa</a><a href="/jobs/48213">Jobdetails anzeigen</a><a href="/jobs/48214">Learn more &gt;</a><a href="/laboratori/restauro">Restauro</a><a href="/jobs/48215-x">Cesellatrice Bottega Esempio, Svizzera, Aarau, Ag</a>');
    const soli = (await leggiCarriere("https://parola.esempio.ch/lavora-con-noi")).annunci;
    if (soli.map((x) => x.titolo).join("|") !== "Liutaio|Ebanista|Addetta stampa|Cesellatrice Bottega Esempio") male.push(`titoli di una parola sola: letti "${soli.map((x) => x.titolo).join("|")}"`);
    if (soli[3]?.luogo !== "Aarau, AG") male.push(`il luogo in coda al titolo non si legge: "${soli[3]?.luogo}"`);
    if ((await dietro('<a href="https://www.bamboohr.com/">Powered by</a>', { "/": due })).length) male.push("il sito di chi vende il sistema di candidatura passa per un elenco di posti");
    if (!/un solo titolo/.test(uno.parziale || "")) male.push("un solo titolo trovato dietro un secondo link basta per dire che la pagina è letta");
    // Sistema di candidatura su un indirizzo dell'azienda: si riconosce dal codice, e l'elenco intero sta nel feed, un posto per ogni lingua
    const voce = (t, n) => `<item><title>${t}</title><link>https://carriera.esempio.ch/job/${n}/</link></item>`;
    globalThis.fetch = async (u) => { const p = new URL(String(u)).pathname; return html(/robots/.test(p) ? "" : /sitemal/.test(p) ? voce("Falegname &amp; tornitore (m/f) (Thun, BE, CH, 3600)", 1) + voce("Falegname &amp; tornitore (m/f) (Thun, BE, CH, 3600)", 2) + voce("Restauratrice (Siena, IT)", 3) + voce("Custode (m/f)", 4) : '<script src="https://rmkcdn.successfactors.com/x.js"></script><a href="/job/1/">Falegname di bottega (m/f)</a>'); };
    const sf = (await leggiCarriere("https://carriera.esempio.ch/search")).annunci.map((x) => `${x.titolo}|${x.luogo}`);
    if (!uguali(sf, ["Falegname & tornitore (m/f)|Thun, BE, CH, 3600", "Restauratrice|Siena, IT", "Custode (m/f)|"])) male.push(`SuccessFactors: l'elenco completo non si legge bene: ${mostra(sf)}`);
    // Il gestionale delle agenzie: apre solo a chi conserva la sessione, dichiara il totale, e un totale non raggiunto si dice
    const agenzia = async (dichiarati, vietato) => {
      const riga = (n) => `<a href="../job/view-job.php?id=${n}-posto&language=it"><h3>Falegname ${n}</h3></a><table><tr><th><label>Luogo di lavoro:</label></th><td><span>Svizzera</span>, <span>Berna</span>, <span>Thun</span> - Agenzia Finta SA</td></tr></table>`;
      globalThis.fetch = async (u, o) => { const x = new URL(String(u)); if (/robots/.test(x.pathname)) return html(vietato ? "User-agent: *\nDisallow: /jobs.php" : "");
        if (!x.searchParams.has("source")) return html("<script>var urlToUse = window.location.href; window.location.href = urlToUse + \"?source=\" + 'direct';</script>");
        if (!/s=1/.test(o?.headers?.Cookie || "")) return new Response("<script>window.location.reload(true);</script>", { headers: { "content-type": "text/html", "set-cookie": "s=1; path=/" } });
        if (/view-job/.test(x.pathname)) return html(`<h1>Falegname 1</h1><p>${"Si restaurano scale e porte antiche. ".repeat(40)}</p>`);
        const n = +x.searchParams.get("page") || 1; return html(`<p>${dichiarati} Annunci totali</p>${n <= 2 ? riga(n * 2 - 1) + riga(n * 2) : ""}`); };
      return leggiCarriere(`https://${vietato ? "chiusa" : "agenzia"}.esempio.ch/jobs.php`);
    };
    const quattro = await agenzia(4), sei = await agenzia(6), zero = await agenzia(0, true);
    if (quattro.annunci.length !== 4 || quattro.annunci.parziale || quattro.annunci[0].luogo !== "Svizzera, Berna, Thun") male.push(`agenzie con jobs.php: letti ${quattro.annunci.length} annunci su 4, il primo è ${mostra(quattro.annunci[0])}`);
    if (!/4 annunci su 6/.test(sei.annunci.parziale || "")) male.push("agenzie con jobs.php: mancano annunci e non si dice");
    if (zero.annunci.length || !zero.daBrowser) male.push("agenzie con jobs.php: un sito che vieta la lettura automatica viene letto, o non risulta da aprire");
    await agenzia(4); if (!/scale e porte/.test(await require("../headhunter/scripts/lib/carriere").testoAnnuncio("https://agenzia.esempio.ch/job/view-job.php?id=1-posto", "Falegname 1"))) male.push("agenzie con jobs.php: il testo di un annuncio non si legge");
    // "H/F" basta a riconoscere un posto anche quando il mestiere non è tra quelli noti
    globalThis.fetch = async (u) => html(/robots/.test(String(u)) ? "" : '<a href="/x/1">Bottier harnacheur H/F</a><a href="/x/2">Rempailleuse f/h/d</a>');
    if ((await leggiCarriere("https://atelier.esempio.ch/postes")).annunci.length !== 2) male.push("un titolo francese con H/F non si riconosce");
    // jobs.ch: un annuncio registrato senza cantone esce solo se non si chiede al portale di filtrare
    const chiesti = [];
    globalThis.fetch = async (u) => { chiesti.push(String(u)); return new Response(/robots/.test(u) ? "" : `<script>__INIT__ = ${JSON.stringify({ vacancy: { results: { main: { meta: { fetched: true, numPages: 1 }, results: /location=/.test(u) ? [] : [{ id: "a1", title: "Restauratrice di mobili", company: { name: "Bottega Prova" }, place: "Thun null", locations: [] }, { id: "a2", title: "Restauratore di cornici", company: { name: "Bottega Prova" }, place: "Zürich", locations: [{ city: "Zürich", cantonCode: "ZH", postalCode: "8001" }, { city: "Bern", cantonCode: "BE", postalCode: "3011" }] }] } } } })}</script>`, { headers: { "content-type": "text/html" } }); };
    const visti = []; for await (const g of Portali.leggi({ id: "jc", motore: "jobcloud", url: "https://jobcloud.esempio.ch/" }, { parola: "restauro", cantone: "BE" }, {})) visti.push(...g.annunci);
    if (visti[1]?.luogo !== "Zürich / Bern" || visti[1].cantone || visti[1].cap) male.push(`jobs.ch: un posto con due sedi ne perde una: ${JSON.stringify(visti[1])}`);
    if (visti[0]?.luogo !== "Thun") male.push(`jobs.ch: un annuncio senza cantone si perde o ha un luogo sbagliato: ${JSON.stringify(visti)}, chiesto ${chiesti.slice(-1)}`);
    // Sui siti delle aziende un luogo scritto in modo insolito non fa sparire il posto: esce solo chi è fuori di sicuro
    await provvisoria(async (d) => {
      const C = require("../headhunter/scripts/lib/comune"), dati = path.join(d, "ricerche", "dati"), { tabelle } = require("../headhunter/scripts/lib/luoghi"), avvisi = console.log;
      fs.mkdirSync(dati, { recursive: true }); const mette = (f, x) => fs.writeFileSync(path.join(dati, f), JSON.stringify(x));
      mette("ricerca.json", { luoghi: ["Bern"], famiglie: [{ nome: "Legno", cerca: ["falegname"] }] }); mette("aziende.json", [{ nome: "Bottega Prova", luogo: "Bern", carriere: "https://bottega.esempio.ch/lavoro" }]);
      mette("distanze.json", { da: "Berna", minuti: 45, ...tabelle([["Bern", "3011", "Bern", "BE", 5], ["Bethlehem", "3027", "Bern", "BE", 12], ["Greifensee", "8606", "Greifensee", "ZH", 95]].map(([nome, cap, comune, cantone, minuti]) => ({ nome, cap, comune, cantone, minuti }))) });
      const posti = [["remoto", "Remote job"], ["paese", "Switzerland"], ["quartiere", "Bethlehem"], ["codici", "EMEA > CHE > Bern > Sede"], ["svezia", "Uppsala, se"], ["italia", "Siena, Toscana, Italy"], ["codice estero", "EMEA > BEL > Gent > Sede"], ["sigla", "Borgo Ignoto, BE"]];
      globalThis.fetch = async (u) => html(/robots/.test(String(u)) ? "" : `<script type="application/ld+json">${JSON.stringify([...posti.map(([n, l], i) => ({ "@type": "JobPosting", title: `Falegname ${n}`, url: `/posti/${i}`, jobLocation: { address: { addressLocality: l } } })), { "@type": "JobPosting", title: "Falegname nel link vicino", url: "/posti/falegname_bethlehem_1/" }, { "@type": "JobPosting", title: "Falegname nel link lontano", url: "/posti/falegname_greifensee_2/" }])}</script>`);
      const presi = []; console.log = () => {}; try { await require("../headhunter/scripts/giro_carriere").giroCarriere({ cartella: d }, { trovato: (x) => presi.push(x) }); } finally { console.log = avvisi; }
      const nomi = presi.map((x) => x.titolo.replace("Falegname ", "")).sort(), attesi = ["codici", "nel link vicino", "paese", "quartiere", "remoto", "sigla"];
      if (!uguali(nomi, attesi)) male.push(`siti delle aziende: arrivano [${nomi}] invece di [${attesi}]`);
      const link = presi.find((x) => /vicino/.test(x.titolo)); if (link && (link.sede || link.luogo !== "Bethlehem")) male.push(`il posto scritto nel link non si legge: ${JSON.stringify(link)}`);
      // Un indirizzo messo a mano vale sempre, in qualunque dei due file sia
      const riga = (carriere, stato_carriere, controllato_il) => ({ uid: "CHE1", nome: "Bottega Prova", comune: "Bern", carriere, stato_carriere, controllato_il });
      for (const [grande, piccolo] of [[riga("https://x.ch/vecchio", "trovata", "2026-01-02"), riga("https://x.ch/mano", "aggiunta a mano", "2026-01-02")], [riga("https://x.ch/mano", "aggiunta a mano", "2026-01-02"), riga("https://x.ch/vecchio", "trovata", "2026-01-09")]]) {
        C.scriviCsv(path.join(dati, "censimento.csv"), [grande], C.COLONNE_CENSIMENTO); C.scriviCsv(path.join(dati, "siti.csv"), [piccolo], Object.keys(piccolo));
        const r = C.leggiCensimento(dati).righe[0]; if (!/mano/.test(r.carriere)) male.push(`un indirizzo messo a mano si perde: resta ${r.carriere}`);
      }
    });
    // Un locale per adulti con lo stesso nome non è il sito dell'azienda
    const { ADULTI } = require("../headhunter/scripts/lib/carriere");
    if (!ADULTI.test("Wochenplan Alle Girls Preise Ambiente") || ADULTI.test("Falegnameria: scale, porte e restauro di mobili antichi")) male.push("un sito per adulti con lo stesso nome passa per quello dell'azienda, o il contrario");
    // Il testo intero quando la pagina mostra solo codice
    const { testoAnnuncio } = require("../headhunter/scripts/lib/carriere"), lungo = "Si restaurano mobili antichi e si insegna il mestiere. ".repeat(8);
    globalThis.fetch = async (u) => /\/api\/offers\/restauratrice/.test(String(u)) ? new Response(JSON.stringify({ offer: { title: "Restauratrice", description: "<p>Mobili antichi</p>", requirements: "<p>Attestato di falegname</p>" } }))
      : html(/\/posti\//.test(String(u)) ? `<script type="application/ld+json">${JSON.stringify({ "@type": "JobPosting", title: "Restauratrice", description: `<p>${lungo}</p>` })}</script><div>${'"chiave": 1, '.repeat(40)}</div>` : "no");
    const [a, b] = [await testoAnnuncio("https://bottega.esempio.ch/o/restauratrice", "Restauratrice"), await testoAnnuncio("https://bottega.esempio.ch/posti/1", "Restauratrice")];
    if (!/Mobili antichi[\s\S]*Attestato/.test(a)) male.push(`testo di un annuncio nei dati del sistema: "${a.slice(0, 80)}"`);
    if (!/insegna il mestiere/.test(b) || /chiave/.test(b)) male.push(`testo di un annuncio nascosto nel codice: "${b.slice(0, 80)}"`);
  } finally { globalThis.fetch = vero; }
  return { male, detto: "un elenco lungo si legge fino in fondo, e se si interrompe lo dice; nessun posto sparisce per un luogo insolito" };
}

// Un file aperto in Excel o un guasto non fermano in silenzio una ricerca di ore
async function guasti() {
  const C = require("../headhunter/scripts/lib/comune"), male = [];
  return provvisoria(async (d) => {
    const vero = fs.renameSync, f = path.join(d, "prova.json");
    const chiuso = (volte) => { let n = 0; fs.renameSync = (...x) => { if (n++ < volte) throw Object.assign(new Error("EPERM"), { code: "EPERM" }); return vero(...x); }; try { C.scriviJson(f, { volte }); return "salvato"; } catch (e) { return e.message; } finally { fs.renameSync = vero; } };
    if (chiuso(3) !== "salvato" || JSON.parse(fs.readFileSync(f, "utf8")).volte !== 3) male.push("un file occupato per un attimo fa fallire il salvataggio");
    if (!/aperto in un altro programma/.test(chiuso(1000))) male.push("un file che resta aperto non viene spiegato a chi legge");
    // La ricerca dei siti si spegne: al primo colpo riparte
    const dati = path.join(d, "ricerche", "dati"), conto = path.join(d, "avvii.txt"), finto = path.join(d, "guasto.js");
    fs.mkdirSync(dati, { recursive: true });
    fs.writeFileSync(finto, `const fs = require("fs"); if (/trova_carriere/.test(process.argv[1] || "")) { fs.appendFileSync(${JSON.stringify(conto)}, "x"); process.exit(fs.readFileSync(${JSON.stringify(conto)}, "utf8").length < 2 ? 1 : 0); }`);
    fs.writeFileSync(path.join(dati, "portali.json"), JSON.stringify({ portali: [{ id: "uno", nome: "Uno", tipo: "generale", browser: "https://esempio.ch", perche: "prova di controllo" }] }));
    fs.writeFileSync(path.join(dati, "ricerca.json"), JSON.stringify({ portali_paese: "prova", cantoni: ["BE"], luoghi: ["Bern"], settori_preferiti: ["Media, editoria e audiovisivo"], famiglie: ["Legno", "Scena", "Scuola", "Restauro"].map((nome) => ({ nome, cerca: [nome], titoli: [nome] })) }));
    C.scriviCsv(path.join(dati, "censimento.csv"), [{ uid: "CHE1", nome: "Teatro Esempio SA", forma: "SA", comune: "Bern", settore: "Media, editoria e audiovisivo", tipo: "operativa", attivita: "Teatro" }], C.COLONNE_CENSIMENTO);
    const r = await new Promise((ok) => require("child_process").execFile(process.execPath, [qui("headhunter/scripts/ricerca.js"), "--cartella", d, "--portali", "aziende"], { env: { ...process.env, NODE_OPTIONS: `--require "${finto.replace(/\\/g, "/")}"` } }, (e, o, x) => ok(o + x)));
    const avvii = fs.existsSync(conto) ? fs.readFileSync(conto, "utf8").length : 0;
    if (avvii !== 2) male.push(`la ricerca dei siti si spegne e parte ${avvii} volte invece di 2: ${r.slice(-200)}`);
    if (!/interrotta/.test(r)) male.push("un'interruzione non viene detta");
    // Un sito che tace al primo colpo si riprova; se tace ancora, si dice. Vale anche per chi era rimasto in sospeso
    const rete = path.join(d, "rete.js"), aziende = ["Teatro Esempio SA", "Liuteria Muta SA", "Museo Sospeso SA"].map((nome, i) => ({ uid: `CHE10000000${i}`, nome, forma: "SA", comune: "Bern", cap: "3011", settore: "Media, editoria e audiovisivo", tipo: "operativa", attivita: "Teatro", ...(i === 2 && { controllato_il: C.oggi(), stato_sito: "non raggiunto", stato_carriere: "da cercare a mano" }) }));
    fs.writeFileSync(rete, `const E = require("events"), giri = {}; require("dns").promises.Resolver.prototype.resolve4 = async (h) => { if (/^(teatroesempio|liuteriamuta|museosospeso)\\.ch$/.test(h)) return ["127.0.0.1"]; throw Object.assign(new Error("no"), { code: "ENOTFOUND" }); };
      require("net").connect = () => { const e = new E(); e.destroy = () => {}; setImmediate(() => e.emit("error", new Error("no"))); return e; };
      globalThis.fetch = async (u) => { const h = new URL(u).host; giri[h] = (giri[h] || 0) + 1; if (/muta/.test(h) || (/teatro/.test(h) && giri[h] < 2)) throw Object.assign(new Error("no"), { cause: { code: "UND_ERR_CONNECT_TIMEOUT" } });
        return new Response(/robots/.test(u) ? "" : "<title>Teatro Esempio SA</title><p>Teatro Esempio SA, Museo Sospeso SA, 3011 Bern</p><a href='/lavora-con-noi'>Lavora con noi</a>", { headers: { "content-type": "text/html" } }); };`);
    C.scriviCsv(path.join(dati, "censimento.csv"), aziende, C.COLONNE_CENSIMENTO); fs.rmSync(path.join(dati, "siti.csv"), { force: true });
    const esce = await lancia(process.execPath, ["--require", rete, qui("headhunter/scripts/trova_carriere.js"), "--cartella", d]), [teatro, muta, sospeso] = C.leggiCensimento(dati).righe;
    if (teatro.stato_sito !== "confermato" || !/lavora-con-noi/.test(teatro.carriere)) male.push(`un sito che tace una volta si perde: "${teatro.stato_sito}". ${esce.testo.slice(-200)}`);
    if (sospeso.stato_sito !== "confermato") male.push(`un sito rimasto in sospeso oggi non si riprova: "${sospeso.stato_sito}"`);
    if (muta.stato_carriere !== "non risponde, provato due volte") male.push(`un sito che non risponde mai non viene segnato: "${muta.stato_carriere}"`);
    // Le aziende scelte da preseleziona.js si controllano tutte: una ditta individuale saltata tiene la ricerca aperta per sempre
    C.scriviCsv(path.join(dati, "censimento.csv"), [{ ...aziende[0], forma: "Ditta individuale", tipo: "ditta personale" }], C.COLONNE_CENSIMENTO); fs.rmSync(path.join(dati, "siti.csv"), { force: true });
    fs.writeFileSync(path.join(dati, "preselezione.csv"), `uid;nome\n${aziende[0].uid};Teatro Esempio SA\n`);
    await lancia(process.execPath, ["--require", rete, qui("headhunter/scripts/trova_carriere.js"), "--cartella", d, "--preselezione"]);
    if (!C.leggiCensimento(dati).righe[0].controllato_il) male.push("una ditta individuale scelta dalla preselezione non viene mai controllata");
    const { daRiprovare } = require("../headhunter/scripts/lib/carriere");
    if (daRiprovare(muta) || !daRiprovare({ stato_sito: "non raggiunto", stato_carriere: "da cercare a mano" })) male.push("un sito che non ha risposto conta come fatto prima del secondo tentativo");
    // Una pagina dove non si riconosce nessun titolo resta da aprire finché qualcuno non l'ha aperta, anche se il giro dopo è identica
    const g = path.join(d, "giri.js"), base = path.join(d, "giri"), chi = { nome: "Museo Zitto SA", carriere: "https://museozitto.ch/lavora-con-noi", luogo: "Bern" };
    fs.mkdirSync(path.join(base, "ricerche", "dati"), { recursive: true });
    fs.writeFileSync(path.join(base, "ricerche", "dati", "aziende.json"), JSON.stringify({ aziende: [chi] })); fs.writeFileSync(path.join(base, "ricerche", "dati", "ricerca.json"), "{}");
    fs.writeFileSync(g, `const { giroCarriere } = require(${JSON.stringify(qui("headhunter/scripts/giro_carriere.js"))}); let testo = "Il museo racconta la storia della valle. ".repeat(30);
      globalThis.fetch = async (u) => new Response(/robots/.test(u) ? "" : "<p>" + testo + "</p>", { headers: { "content-type": "text/html" } });
      (async () => { const n = async (giro, aperta) => (await giroCarriere({ cartella: ${JSON.stringify(base)} }, { giro, guardata: (_, dal) => !!aperta && aperta >= dal })).esito.cambiate.length, out = [];
        out.push(await n("1"), await n("2"), await n("2"), await n("3", "2")); testo += "Cerchiamo persone. "; out.push(await n("4", "2"), await n("5", "2"), await n("6", "4")); console.log("CONTO " + out.join(" ")); process.exit(0); })();`);
    const conto2 = (await lancia(process.execPath, [g])).testo;
    if (!/CONTO 1 1 1 0 1 1 0/.test(conto2)) male.push(`una pagina senza titoli riconosciuti e mai aperta conta come letta: ${(/CONTO.*/.exec(conto2) || [conto2.slice(-200)])[0]} invece di 1 1 1 0 1 1 0`);
    // Chi aggiorna la skill tiene la sua cartella: il protocollo stretto di prima non deve più poter partire in silenzio
    const protocollo = path.join(d, "ricerche", "Scansione_annunci.md"), giro = () => lancia(process.execPath, [qui("headhunter/scripts/giro_carriere.js"), "--cartella", d, "--solo-valutate"]);
    fs.writeFileSync(protocollo, "node giro_carriere.js, con i filtri di `ricerche/dati/ricerca.json`. Poi i portali, ultima settimana");
    const fermo = await giro(), avviso = await lancia(process.execPath, [qui("headhunter/scripts/punteggi.js"), "--cartella", d]);
    if (!/versione precedente/.test(fermo.testo) || !/versione precedente/.test(avviso.testo)) male.push("una cartella con il protocollo vecchio fa ancora la ricerca stretta senza dirlo");
    fs.copyFileSync(qui("headhunter/assets/spazio/ricerche/Scansione_annunci.md"), protocollo);
    if (/versione precedente/.test((await giro()).testo)) male.push("il protocollo nuovo viene preso per vecchio");
    return { male, detto: "un file aperto in Excel si aspetta, una lettura che si spegne riparte, un sito che tace si riprova, una pagina senza titoli resta da aprire, un protocollo vecchio si riconosce" };
  });
}

// Un'agenzia pubblica annunci di tanti datori di lavoro: nessuna deve restare fuori o in fondo alla coda, nemmeno se il registro non dice che cosa fa
async function agenzieDelPersonale() {
  const C = require("../headhunter/scripts/lib/comune"), { inOrdine } = require("../headhunter/scripts/lib/carriere"), male = [];
  return provvisoria(async (d) => {
    const dati = path.join(d, "ricerche", "dati"), rete = path.join(d, "rete.js"), chieste = path.join(d, "chieste.txt"), elenco = path.join(dati, "agenzie.csv");
    fs.mkdirSync(dati, { recursive: true });
    fs.writeFileSync(path.join(dati, "ricerca.json"), JSON.stringify({ settori_preferiti: ["Media, editoria e audiovisivo"] }));
    const az = (nome, attivita = "", settore = "Altro", tipo = "operativa", cap = "3011") => ({ uid: "CHE" + C.normale(nome).replace(/ /g, ""), nome, forma: "SA", comune: "Bern", cap, settore, tipo, attivita });
    const vere = [az("Muta Personal AG, succursale di Bern"), az("Recapito Lavoro SA", "La ricerca, selezione, reclutamento e messa a disposizione di personale", "Fiduciarie, legale e contabilità", "solo recapito (c/o)"), az("Quadri Esempio SA", "Il reclutamento di quadri e dirigenti", "Commercio e distribuzione"), az("Flexsis SA, succursale di Bern")];
    const altre = [az("Teatro Grande SA", "Teatro e produzione di film", "Media, editoria e audiovisivo"), az("Cura Esempio SA", "Fornitura di personale di cura", "Sanità e sociale"), az("Falegnameria Esempio SA", "Lavori di falegnameria", "Legno"), az("Lontana SA", "Deposito", "Altro", "operativa", "6300")];
    C.scriviCsv(path.join(dati, "censimento.csv"), [...altre, ...vere, ...Array.from({ length: 300 }, (_, i) => az(`Bottega Numero ${i} SA`, "Commercio di oggetti", "Commercio e distribuzione"))], C.COLONNE_CENSIMENTO);
    const risposta = (corpo) => fs.writeFileSync(rete, `globalThis.fetch = async (u) => { require("fs").appendFileSync(${JSON.stringify(chieste)}, u + "\\n"); return ${corpo}; };`);
    const legge = (...x) => lancia(process.execPath, ["--require", rete, qui("headhunter/scripts/agenzie.js"), "--cartella", d, ...x]);
    risposta('new Response("manutenzione", { status: 503 })');
    if ((await legge()).ok || fs.existsSync(elenco)) male.push("l'elenco ufficiale non risponde e il programma va avanti come se fosse vuoto");
    fs.rmSync(chieste);
    const pagina = (n, da) => Array.from({ length: n }, (_, i) => ({ id: da + i, firmenbezeichnung: ["Muta Personal AG", "Cura Esempio SA", "Non Censita Sagl"][da + i] || `Prestito ${da + i} AG`, plz: "3011", ort: "Bern" }));
    risposta(`new Response(JSON.stringify(/offset=0&/.test(u) ? ${JSON.stringify(pagina(200, 0))} : ${JSON.stringify(pagina(3, 200))}), { headers: { "content-type": "application/json" } })`);
    const esce = await legge(), lette = fs.existsSync(elenco) ? C.leggiCsv(elenco) : [], url = fs.readFileSync(chieste, "utf8");
    if (lette.length !== 203) male.push(`l'elenco ufficiale ha 203 imprese, lette ${lette.length}. ${esce.testo.slice(-150)}`);
    if (lette.find((x) => x.nome === "Muta Personal AG")?.censita !== "sì" || lette.find((x) => x.nome === "Non Censita Sagl")?.censita !== "no") male.push("non si sa quali agenzie autorizzate mancano dal censimento");
    if (!/region=30xx/.test(url) || /region=63xx/.test(url)) male.push("un'azienda con il recapito altrove porta le agenzie di un'altra regione");
    const versioni = [];
    for (const [v, x, y] of [["JavaScript", process.execPath, [qui("headhunter/scripts/preseleziona.js"), "--mostra", "0"]], ["Python", await python(), [qui("headhunter/scripts/headhunter.py"), "preseleziona", "--quante", "1"]]]) {
      const r = await lancia(x, [...y, "--cartella", d]), l = r.ok ? inOrdine(C.leggiCsv(path.join(dati, "preselezione.csv"))) : [], prime = l.slice(0, vere.length).map((x) => x.nome);
      for (const x of vere) if (!prime.includes(x.nome)) male.push(`${v}: ${x.nome} non è in testa alla coda (posto ${l.findIndex((y) => y.nome === x.nome) + 1 || "nessuno"})`);
      if (l.some((x) => x.nome === "Cura Esempio SA" && /agenzia/.test(x.motivi))) male.push(`${v}: chi presta personale di cura passa per agenzia`);
      if (!l.some((x) => x.nome === "Teatro Grande SA")) male.push(`${v}: le aziende in linea non seguono le agenzie`);
      versioni.push(l.map((x) => x.nome + x.motivi).sort());
    }
    if (!uguali(...versioni)) male.push("le due versioni riconoscono agenzie diverse");
    return { male, detto: "riconosciute dal testo, dal nome e dall'elenco ufficiale, lette per prime nelle due versioni" };
  });
}

// L'elenco dei portali: campi giusti, e i numeri scritti nelle guide sono quelli veri
function portali() {
  const p = JSON.parse(leggi("headhunter/scripts/portali/svizzera.json")).portali, male = [], motori = new Set(["jobroom", "jobcloud", "next", "schema", "prospective", "elenco"]), a = p.filter((x) => x.browser).length;
  if (new Set(p.map((x) => x.id)).size !== p.length) male.push("due portali con lo stesso id");
  for (const x of p) if (!x.id || !x.nome || !["generale", "regionale", "settore"].includes(x.tipo) || (x.browser ? !x.perche : !motori.has(x.motore) || !(x.url || x.cerca)) || (x.motore === "elenco" && !x.annuncio)) male.push(`portale ${x.id || x.nome}: campi mancanti`);
  for (const [f, re] of [["README.md", /\*\*(\d+) Swiss job boards\*\*[^\n]*?(\d+) are read automatically[^\n]*?other (\d+)/], ["README.md", /\*\*(\d+) portali svizzeri,\*\*[^\n]*?(\d+) si leggono da soli[^\n]*?altri (\d+)/], ["headhunter/references/mercato.md", /(\d+) portali in `scripts/]]) {
    const n = re.exec(leggi(f))?.slice(1).map(Number); if (!uguali(n, [p.length, p.length - a, a].slice(0, n?.length || 1))) male.push(`${f} dice ${n}, i portali sono ${p.length}: ${p.length - a} automatici e ${a} nel browser`);
  }
  // Il titolo si ritrova anche quando il link dice solo "Inserat ansehen"
  for (const [indirizzo, testo, atteso] of [["tischlerin-buehnenbau-80100", "Merken 1.12.2026 Tischler:in Bühnenbau, 80–100% Theater Muster", "Tischler:in Bühnenbau, 80–100%"], ["jobs-Schweiz-Bern-Restaurierung_und_Moebel", "Neu Restaurierung und Möbel Muster AG", "Restaurierung und Möbel"], ["altro-mestiere", "Falegname di palco", ""]]) {
    const t = Portali.dalNome(indirizzo.split(/[-_]+/), testo); if (t !== atteso) male.push(`titolo letto male: "${t}" invece di "${atteso}"`);
  }
  const letto = Portali.blocchi('<a href="/job/tischlerin-buehnenbau/12"><img></a> 1.12.2026 Tischler:in Bühnenbau Muster AG 3011 Bern <a href="/job/tischlerin-buehnenbau/12">Inserat ansehen</a>', "https://esempio.ch/", /\/job\//)[0];
  if (letto.titolo !== "Tischler:in Bühnenbau" || letto.cap !== "3011") male.push(`annuncio letto male: ${mostra(letto)}`);
  const Z = zonaDi({ luoghi: ["Bern"] }, { da: "Berna", minuti: 45, ...tabelle([{ nome: "Bern", cap: "3011", comune: "Bern", cantone: "BE", minuti: 5 }, { nome: "Zürich", cap: "8001", comune: "Zürich", cantone: "ZH", minuti: 90 }]) });
  for (const [luogo, atteso] of [["Bern", true], ["Berna", true], ["3011 Bern", true], ["Zürich", false], ["Ostschweiz", false], ["Mittelland", null], ["Svizzera", null], ["Paese Inventato", null]]) if (Z.dentro({ luogo }) !== atteso) male.push(`zona: "${luogo}" dà ${Z.dentro({ luogo })} invece di ${atteso}`);
  const omonimi = zonaDi({ luoghi: ["Wald", "Bern"] }, { da: "Berna", minuti: 45, ...tabelle([["Bern", "3011", "Bern", "BE", 5], ["Wald", "3086", "Wald (BE)", "BE", 20], ["Wald", "8636", "Wald (ZH)", "ZH", 100]].map(([nome, cap, comune, cantone, minuti]) => ({ nome, cap, comune, cantone, minuti }))) });
  // Lo stesso nome in più cantoni: se sono tutti lontani si scarta, se uno è vicino si tiene da verificare. E chi scrive "o da remoto" non sparisce
  const nomi = zonaDi({ luoghi: ["Bern"] }, { da: "Berna", minuti: 45, ...tabelle([["Bern", "3011", "Bern", "BE", 5], ["Wald", "3086", "Wald (BE)", "BE", 20], ["Wald", "8636", "Wald (ZH)", "ZH", 100], ["Haag", "9469", "Sennwald", "SG", 150], ["Haag", "8580", "Amriswil", "TG", 130], ["Greifensee", "8606", "Greifensee", "ZH", 95]].map(([nome, cap, comune, cantone, minuti]) => ({ nome, cap, comune, cantone, minuti }))) });
  for (const [luogo, atteso] of [["Haag", false], ["Wald", null], ["Haag / Wald", null], ["Haag / Bern", true], ["Quartiere-Greifensee", false], ["Vaduz", false], ["Nord vaudois", false], ["Greifensee o da remoto", null], ["Bern / Greifensee", true]]) if (nomi.dentro({ luogo }) !== atteso) male.push(`zona, nomi doppi: "${luogo}" dà ${nomi.dentro({ luogo })} invece di ${atteso}`);
  if (!uguali(omonimi.cantoni, ["BE"])) male.push(`un comune omonimo lontano allarga la ricerca ai cantoni ${omonimi.cantoni}`);
  // Appena oltre il limite: si cerca anche lì, si tiene e si dice. Vale per i minuti e per i chilometri
  const righe = [["Bern", "3011", "Bern", "BE", 5], ["Solothurn", "4500", "Solothurn", "SO", 49], ["Zürich", "8001", "Zürich", "ZH", 90]].map(([nome, cap, comune, cantone, minuti]) => ({ nome, cap, comune, cantone, minuti }));
  for (const [come, quanti, extra] of [["minuti", 49, {}], ["km", 70, { km: 30, cap_nel_raggio: ["3011"], poco_oltre: { cap: ["4500"], comuni: ["Solothurn"] } }]]) {
    const V = zonaDi({ luoghi: ["Bern"] }, { da: "Berna", minuti: 45, ...extra, ...tabelle(righe.map((r) => (r.cap === "4500" ? { ...r, minuti: quanti } : r))) }), l = (luogo) => V.oltre({ luogo });
    if (!uguali([V.dentro({ luogo: "Soletta" }), l("Soletta"), l("Zürich"), l("Bern"), V.oltre({ cap: "4500" }), V.cantoni], [false, quanti, null, null, quanti, ["BE", "SO"]])) male.push(`zona in ${come}: un posto appena oltre dà ${mostra([V.dentro({ luogo: "Soletta" }), l("Soletta"), l("Zürich"), l("Bern"), V.oltre({ cap: "4500" }), V.cantoni])}`);
  }
  const intero = zonaDi({ luoghi: ["Ticino"] }, { da: "Lugano", minuti: 45, ...tabelle([{ nome: "Lugano", cap: "6900", comune: "Lugano", cantone: "TI", minuti: 5 }, { nome: "Airolo", cap: "6780", comune: "Airolo", cantone: "TI", minuti: 75 }]) });
  if (!intero.dentro({ luogo: "Airolo" })) male.push("chi scrive un cantone intero perde i comuni oltre i minuti");
  // Se la lettura si ferma prima, ogni famiglia ha avuto la sua parte
  const giro = Avanzamento.paroleCerca({ famiglie: [{ nome: "A", cerca: ["a1", "a2"] }, { nome: "B", cerca: ["b1", "a1"] }, { nome: "C", peso: "principale", cerca: ["c1", "c2", "c3"] }] });
  if (!uguali(giro, ["a1", "b1", "c1", "c2", "a2", "c3"])) male.push(`le parole non si alternano tra le famiglie: ${giro}`);
  for (const [scopo, atteso] of [["L'attività di ideazione, sviluppo, creazione, produzione e distribuzione di contenuti creativi per marchi", "Marketing, comunicazione e pubblicità"], ["La produzione di film e documentari", "Media, editoria e audiovisivo"], ["La produzione di viti e la distribuzione di ricambi", "Industria e macchine"]]) if (settore("Esempio SA", scopo) !== atteso) male.push(`settore di "${scopo}": ${settore("Esempio SA", scopo)}`);
  const zona = { cantoni: ["BE", "FR"] }, chi = (id) => p.find((x) => x.id === id);
  if (Portali.ricerche(chi("jobs.ch"), ["uno", "due"], zona).length !== 2 || Portali.ricerche(chi("jobwinner.ch"), ["uno", "due"], zona).length !== 2) male.push("le ricerche non coprono ogni parola, oppure chiedono al portale di filtrare per cantone");
  return { male, detto: `${p.length} portali, ${a} da aprire nel browser` };
}

// Una candidatura già partita non deve tornare come annuncio nuovo: lo dice il registro Excel, non chi compila annunci.json
function excel(righe, condivise) { // il minimo di un .xlsx, con i testi nella cella o in tabella a parte come li salva Excel
  const testi = [], cella = (v, i, r) => {
    const dove = `r="${"ABCDEF"[i]}${r + 1}"`; if (v === "") return `<c ${dove} s="3"/>`; if (typeof v === "number") return `<c ${dove} s="7"><v>${v}</v></c>`;
    const x = String(v).replace(/&/g, "&amp;"); return condivise ? `<c ${dove} t="s"><v>${testi.push(x) - 1}</v></c>` : `<c ${dove} s="3" t="inlineStr"><is><t xml:space="preserve">${x}</t></is></c>`;
  };
  const foglio = `<worksheet><sheetData>${righe.map((r, n) => `<row r="${n + 1}">${r.map((v, i) => cella(v, i, n)).join("")}</row>`).join("")}<row r="99"/></sheetData></worksheet>`;
  const parti = [["xl/workbook.xml", `<workbook><sheets><sheet name="Riepilogo mensile" sheetId="1" r:id="rId1"/><sheet name="Candidature" sheetId="2" r:id="rId2"/></sheets></workbook>`], ["xl/_rels/workbook.xml.rels", `<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="/xl/worksheets/sheet2.xml"/></Relationships>`], ["xl/worksheets/sheet1.xml", "<worksheet><sheetData/></worksheet>"], ["xl/worksheets/sheet2.xml", foglio], ...(condivise ? [["xl/sharedStrings.xml", `<sst>${testi.map((x) => `<si><r><t>${x.slice(0, 3)}</t></r><r><t xml:space="preserve">${x.slice(3)}</t></r></si>`).join("")}</sst>`]] : [])];
  const pezzi = [], indice = []; let dove = 0;
  for (const [nome, testo] of parti) {
    const n = Buffer.from(nome), c = zlib.deflateRawSync(Buffer.from(testo)), t = Buffer.alloc(30), i = Buffer.alloc(46);
    t.writeUInt32LE(0x04034b50, 0); t.writeUInt16LE(8, 8); t.writeUInt32LE(c.length, 18); t.writeUInt16LE(n.length, 26);
    i.writeUInt32LE(0x02014b50, 0); i.writeUInt16LE(8, 10); i.writeUInt32LE(c.length, 20); i.writeUInt16LE(n.length, 28); i.writeUInt32LE(dove, 42);
    pezzi.push(t, n, c); indice.push(i, n); dove += 30 + n.length + c.length;
  }
  const ind = Buffer.concat(indice), fine = Buffer.alloc(22); fine.writeUInt32LE(0x06054b50, 0); fine.writeUInt16LE(parti.length, 8); fine.writeUInt16LE(parti.length, 10); fine.writeUInt32LE(ind.length, 12); fine.writeUInt32LE(dove, 16);
  return Buffer.concat([...pezzi, ind, fine]);
}
const giaInviate = () => provvisoria(async (d) => {
  const male = [], Av = require("../headhunter/scripts/lib/avanzamento"), dati = path.join(d, "ricerche", "dati"), mette = (n, x) => fs.writeFileSync(path.join(dati, n), JSON.stringify(x));
  fs.mkdirSync(dati, { recursive: true });
  const giorno = (fa) => Math.floor(Date.now() / 864e5) - fa + 25569, scritto = (fa) => { const x = new Date((giorno(fa) - 25569) * 864e5); return `${x.getUTCDate()}.${x.getUTCMonth() + 1}.${x.getUTCFullYear()}`; };
  const righe = [["Data", "Azienda", "Luogo", "Posto", "Esito", "Note"],
    [giorno(20), "Bottega Muster SA (per un cliente)", "Berna", "Falegname & restauratore (sostituzione)", "In attesa", ""], [giorno(30), "Teatro Esempio", "Berna", "Costruttrice di scene 80%", "Rifiutata", ""],
    ["", "Museo Finto", "Berna", "Custode delle sale", "Pronta da inviare", ""], [giorno(500), "Liuteria Prova", "Berna", "Liutaio", "In attesa", ""], [giorno(10), "Scuola Finta", "Berna", "Docente di intaglio per adulti", "In attesa", ""]];
  const annuncio = (titolo, azienda, n) => ({ titolo, azienda, luogo: "Bern", link: `https://esempio.ch/annuncio/${n}`, stato: "da decidere", requisiti: [{ testo: "Attestato", tipo: "obbligatorio", copertura: 1, prova: "attestato", principale: true }], voti: {} });
  const casi = [["Falegname e restauratore, 80-100%", "Muster Bottega AG", "già"], ["Costruttrice di scene", "Teatro Esempio Sagl", "già"], ["Custode delle sale", "Museo Finto", "nuovo"], ["Liutaio", "Liuteria Prova", "simile"], ["Docente di intaglio", "Scuola Finta", "simile"], ["Contabile", "Teatro Esempio", "nuovo"], ["Falegname e restauratore", "Altra Ditta", "nuovo"]];
  for (const condivise of [false, true]) {
    fs.writeFileSync(path.join(d, "ricerche", "Registro_candidature.xlsx"), excel(righe, condivise));
    mette("trovati.json", Object.fromEntries(casi.map(([t, a], i) => ["c" + i, { ...annuncio(t, a, i), fonti: [] }]))); mette("annunci.json", []);
    const viste = Av.classifica(Av.carica(dati)), come = (x) => (x.stato === "lasciato" && /già inviata il/.test(x.perche) ? "già" : x.simile ? "simile" : "nuovo");
    casi.forEach(([t, a, atteso], i) => { const x = viste.find((y) => y.id === "c" + i); if (come(x) !== atteso) male.push(`${condivise ? "registro salvato da Excel" : "registro"}: "${t}, ${a}" risulta ${come(x)}, atteso ${atteso}`); });
  }
  mette("annunci.json", casi.map(([t, a], i) => annuncio(t, a, i)));
  const r = await lancia(process.execPath, [qui("headhunter/scripts/punteggi.js"), "--cartella", d]), c = r.ok ? fs.readFileSync(path.join(d, "ricerche", "Classifica.md"), "utf8").split("\n").filter((x) => x.startsWith("| **")) : [];
  const riga = (t) => c.find((x) => x.includes(t)) || "";
  if (!riga("Falegname e restauratore, 80-100%").includes(`inviata il ${scritto(20)}`) || !riga("Costruttrice di scene").includes(`inviata il ${scritto(30)}, rifiutata`) || !riga("Custode").includes("da decidere")) male.push("il cruscotto non prende dal registro le candidature già inviate");
  if (!/Vale il registro/.test(r.testo) || !/candidatura simile/.test(r.testo)) male.push("punteggi.js non avvisa quando annunci.json e registro non dicono la stessa cosa");
  fs.writeFileSync(path.join(d, "ricerche", "Registro_candidature.xlsx"), "rotto"); mette("copertura.json", { giro: 1, portali: {}, siti: {}, carriere: {}, fine: 1 });
  if (!Av.stato(dati).manca.some((m) => /Registro_candidature/.test(m))) male.push("un registro che non si legge non viene detto");
  return { male, detto: `${casi.length} annunci contro il registro, nei due formati di Excel` };
});

async function esegui({ pacchetti = true } = {}) {
  const prove = [["Sintassi", sintassi], ["Calcoli", calcoli], ["Blocco di CV e lettere", documenti], ["Ordine delle aziende", ordine], ["Esempio pubblicato", esempio], ["Distanze", distanze], ["Portali", portali], ["Conto della ricerca", contoRicerca], ["Ricerca completa", ricercaCompleta], ["Elenchi lunghi", sistemiLunghi], ["Guasti a metà", guasti], ["Agenzie del personale", agenzieDelPersonale], ["Candidature già inviate", giaInviate], ["Dati del Ticino", dati], ["Link", link], ["Guide e casi di prova", guide], ["Dati personali", privacy], ...(pacchetti ? [["Pacchetti", pacchettiAggiornati]] : [])];
  risposte = undefined;
  let falliti = 0;
  const esiti = await Promise.all(prove.map(async ([nome, prova]) => {
    try { return [nome, await prova()]; } catch (e) { return [nome, { male: [`non eseguita: ${e.message}`] }]; } // una prova che non gira non è superata
  }));
  for (const [nome, r] of esiti) {
    if (r.male.length) falliti++;
    console.log(r.male.length ? `NO  ${nome}\n${r.male.slice(0, 8).map((m) => `    - ${m}`).join("\n")}${r.male.length > 8 ? `\n    … e altri ${r.male.length - 8}` : ""}` : `ok  ${nome}: ${r.detto}`);
  }
  console.log(falliti ? `\n${falliti} prove su ${prove.length} non superate.` : `\nTutte le ${prove.length} prove superate.`);
  return !falliti;
}

module.exports = { esegui };
if (require.main === module) esegui().then((bene) => process.exit(bene ? 0 : 1));
