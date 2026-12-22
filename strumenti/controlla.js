// Tutte le prove del repository in un comando. Esce con 1 se una fallisce o non si può eseguire.
// Uso: node strumenti/controlla.js
// Lo lanciano da soli crea_pacchetti.js, git prima di ogni invio (strumenti/hooks/pre-push) e GitHub dopo.
//   Per attivare quello di git, una volta: git config core.hooksPath strumenti/hooks
// strumenti/.privato (mai in Git) dice quali dati personali cercare: {"cartelle": ["C:/percorso/ricerca-privata/kb"], "parole": ["nome da non pubblicare"]}
const fs = require("fs");
const os = require("os");
const path = require("path");
const zlib = require("zlib");
const vm = require("vm");
const { spawn } = require("child_process");
const { leggiCsv, leggiJson, normale } = require("../headhunter/scripts/lib/comune");
const { valuta } = require("../headhunter/scripts/lib/calcolo");
const { SETTORI } = require("../headhunter/scripts/lib/settori");
const { FALSO } = require("../headhunter/scripts/lib/carriere");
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
const domande = () => { const criteri = JSON.parse(leggi("headhunter/assets/spazio/ricerche/dati/criteri.json")), d = JSON.parse(leggi("strumenti/prove/documenti.json")); return { criteri, ...schedeACaso(criteri, 400), contesto: d.contesto, documenti: d.casi }; };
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
    if (fuori.length) male.push(`${p.nome}: tra le prime ${p.primi} c'è ${fuori.map((r) => `${r.nome} (${r.settore})`).join(", ")}`);
  })));
  return { male, detto: `${profili.length} profili inventati, stesso ordine nelle due versioni e nessun settore fuori posto in cima, avviso su ciò che manca` };
}

function esempio() {
  return provvisoria(async (t) => {
    fs.cpSync(qui("esempi/cruscotto-inventato"), t, { recursive: true });
    const r = await lancia(process.execPath, [qui("headhunter/scripts/punteggi.js"), "--cartella", t]), senzaData = (s) => s.replace(/\r\n/g, "\n").replace(/\d{4}-\d{2}-\d{2}|\d{1,2}\.\d{1,2}\.\d{4}/g, "DATA");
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

async function esegui({ pacchetti = true } = {}) {
  const prove = [["Sintassi", sintassi], ["Calcoli", calcoli], ["Blocco di CV e lettere", documenti], ["Ordine delle aziende", ordine], ["Esempio pubblicato", esempio], ["Distanze", distanze], ["Dati del Ticino", dati], ["Link", link], ["Guide e casi di prova", guide], ["Dati personali", privacy], ...(pacchetti ? [["Pacchetti", pacchettiAggiornati]] : [])];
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
