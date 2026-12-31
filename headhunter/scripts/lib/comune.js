// Funzioni condivise dagli script: CSV, richieste web educate, pulizia dei testi. Nessuna dipendenza (Node 18+).
const fs = require("fs");
const net = require("net");
const path = require("path");

const AGENTE = "Mozilla/5.0 (compatible; JobSearchHelper/1.0)";
const oggi = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// ---------- argomenti: --nome valore, --interruttore ----------
function argomenti(argv = process.argv.slice(2)) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith("--")) { out._.push(argv[i]); continue; }
    const nome = argv[i].slice(2);
    const segue = argv[i + 1];
    if (segue === undefined || segue.startsWith("--")) out[nome] = true;
    else { out[nome] = segue; i++; }
  }
  return out;
}

// ---------- CSV ----------
function leggiCsvTesto(testo, sep = ",") {
  const righe = [];
  let riga = [], campo = "", dentro = false;
  if (testo.charCodeAt(0) === 0xfeff) testo = testo.slice(1);
  for (let i = 0; i < testo.length; i++) {
    const c = testo[i];
    if (dentro) {
      if (c === '"') { if (testo[i + 1] === '"') { campo += '"'; i++; } else dentro = false; }
      else campo += c;
    } else if (c === '"') dentro = true;
    else if (c === sep) { riga.push(campo); campo = ""; }
    else if (c === "\n") { riga.push(campo.replace(/\r$/, "")); righe.push(riga); riga = []; campo = ""; }
    else campo += c;
  }
  if (campo !== "" || riga.length) { riga.push(campo); righe.push(riga); }
  const [testa, ...corpo] = righe;
  if (!testa) return [];
  return corpo.filter((r) => r.length > 1 || r[0]).map((r) => Object.fromEntries(testa.map((t, i) => [t, r[i] ?? ""])));
}
// Su Windows un file aperto in Excel, o letto in quel momento da un altro programma, non si può sostituire: si riprova per qualche secondo.
const attesa = new Int32Array(new SharedArrayBuffer(4));
function sostituisci(tmp, file, prove = 25) {
  for (let i = 1; ; i++) {
    try { return fs.renameSync(tmp, file); } catch (e) {
      if (!["EPERM", "EACCES", "EBUSY"].includes(e.code)) throw e;
      if (i >= prove) throw Object.assign(new Error(`Non riesco a salvare ${file}: è aperto in un altro programma (Excel?). Chiudilo.`), { code: "APERTO" });
      Atomics.wait(attesa, 0, 0, 200);
    }
  }
}

const leggiCsv = (file) => leggiCsvTesto(fs.readFileSync(file, "utf8"), ";");

// Separatore ";" e BOM: Excel in italiano, tedesco e francese lo apre correttamente con un doppio clic.
function scriviCsv(file, righe, colonne) {
  const cella = (v) => {
    const s = v === undefined || v === null ? "" : String(v).replace(/\s*[\r\n]+\s*/g, " ");
    return /[";]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const testo = "\ufeff" + [colonne.join(";"), ...righe.map((r) => colonne.map((c) => cella(r[c])).join(";"))].join("\r\n") + "\r\n";
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, testo);
  sostituisci(tmp, file);
}

// Le colonne di censimento.csv. "indizi" arriva dai territori già pronti, dove il registro completo non c'è (vedi territorio_pronto.js)
const COLONNE_CENSIMENTO = ["uid", "nome", "forma", "comune", "cap", "via", "settore", "tipo", "attivita", "indizi", "sito", "stato_sito", "descrizione_sito", "carriere", "stato_carriere", "controllato_il", "note", "registro", "nel_registro_dal_censimento"];
// censimento.csv ha tutte le aziende ed è troppo grande per Git; siti.csv ha solo quelle già controllate (sito, pagina
// "lavora con noi", note) ed è piccolo: va salvato, così la ricerca dei siti non si rifà mai da capo.
const COLONNE_SITI = ["uid", "nome", "comune", "settore", "tipo", "sito", "stato_sito", "descrizione_sito", "carriere", "stato_carriere", "controllato_il", "note"];
const chiave = (r) => r.uid || r.nome;
function leggiCensimento(dati) {
  const grande = path.join(dati, "censimento.csv"), piccolo = path.join(dati, "siti.csv");
  const siti = fs.existsSync(piccolo) ? leggiCsv(piccolo) : [];
  if (!fs.existsSync(grande)) return { righe: siti, completo: false };
  const righe = leggiCsv(grande), per = new Map(siti.map((r) => [chiave(r), r]));
  for (const r of righe) { // vince il controllo più recente; a parità di data vale censimento.csv, dove si corregge a mano
    const s = per.get(chiave(r));
    const mano = (x) => x?.stato_carriere === "aggiunta a mano"; // un indirizzo messo a mano vale sempre, in qualunque dei due file sia
    if (s && !mano(r) && (mano(s) || (s.controllato_il || "") > (r.controllato_il || ""))) for (const c of COLONNE_SITI.slice(5)) r[c] = s[c] || (c === "note" ? r[c] : "") || "";
  }
  return { righe, completo: true };
}
function salvaSiti(dati, righe) {
  const file = path.join(dati, "siti.csv"), presenti = new Set(righe.map(chiave));
  const altre = fs.existsSync(file) ? leggiCsv(file).filter((r) => !presenti.has(chiave(r))) : []; // es. comuni fuori da questo censimento
  const viste = [...righe.filter((r) => r.controllato_il || r.sito || r.carriere || r.note), ...altre];
  if (viste.length) scriviCsv(file, viste.sort((x, y) => (chiave(x) < chiave(y) ? -1 : 1)), COLONNE_SITI);
}

const leggiJson = (file, predefinito) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : predefinito);
function scriviJson(file, dati) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file + ".tmp", JSON.stringify(dati, null, 2) + "\n");
  sostituisci(file + ".tmp", file);
}

// ---------- testi ----------
const ENTITA = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", agrave: "à", egrave: "è", eacute: "é", igrave: "ì", ograve: "ò", ugrave: "ù", auml: "ä", ouml: "ö", uuml: "ü", ccedil: "ç", ecirc: "ê", rsquo: "'", lsquo: "'", ndash: "–", mdash: "—", hellip: "…", middot: "·", bull: "•", laquo: "«", raquo: "»", euro: "€", copy: "©", reg: "®", trade: "™", ldquo: "“", rdquo: "”", szlig: "ß", iacute: "í", oacute: "ó", uacute: "ú", aacute: "á", acirc: "â", icirc: "î", ocirc: "ô", Uuml: "Ü", Auml: "Ä", Ouml: "Ö", shy: "" };
const decodifica = (s) => String(s)
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => { const n = parseInt(h, 16); return n <= 0x10ffff ? String.fromCodePoint(n) : ""; })
  .replace(/&#(\d+);/g, (_, n) => (+n <= 0x10ffff ? String.fromCodePoint(+n) : ""))
  .replace(/&([a-z]+);/gi, (m, n) => ENTITA[n] ?? ENTITA[n.toLowerCase()] ?? m);
const testoDaHtml = (html) => decodifica(String(html)
  .replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, " ")
  .replace(/<!--[\s\S]*?-->/g, " ")
  .replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const normale = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/ß/g, "ss").replace(/&/g, " e ").replace(/[^a-z0-9]+/g, " ").trim();

function collegamenti(html, base) {
  const out = [];
  // Un attributo tra virgolette può contenere il simbolo >
  const re = /<a\b((?:"[^"]*"|'[^']*'|[^>"'])*)>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html))) {
    const href = /href\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(m[1]);
    if (!href) continue;
    const grezzo = decodifica(href[2] ?? href[3] ?? href[4] ?? "").trim();
    if (!grezzo || /^(mailto|tel|javascript|data):/i.test(grezzo)) continue;
    try {
      const url = new URL(grezzo, base);
      if (!/^https?:$/.test(url.protocol)) continue;
      const etichetta = /(?:aria-label|title)\s*=\s*"([^"]*)"/i.exec(m[1]);
      out.push({ url: url.href, testo: testoDaHtml(m[2]) || decodifica(etichetta?.[1] || "") });
    } catch { /* indirizzo non valido */ }
  }
  return out;
}

// ---------- rete ----------
const attendi = (ms) => new Promise((r) => setTimeout(r, ms));

// Limite rigido: se una promessa non finisce in tempo, si va avanti lo stesso.
function entro(ms, promessa, messaggio = "tempo scaduto") {
  let t;
  return Promise.race([promessa, new Promise((_, no) => { t = setTimeout(() => no(new Error(messaggio)), ms); })]).finally(() => clearTimeout(t));
}

// Ritmo delle connessioni. Un modem di casa accetta qualche centinaio di connessioni nuove, poi comincia a rifiutarle
// finché non si liberano le vecchie. Misurato sul campo: 336 di fila senza perdite, poi oltre l'80% perso; a 4 al secondo nessuna perdita.
// I siti persi così sembrerebbero spenti, e nel frattempo rallenta tutta la casa. Quindi: una riserva per i giri brevi, poi 4 al secondo.
const RISERVA = 120, AL_SECONDO = 4;
const rete = { alSecondo: AL_SECONDO, gettoni: RISERVA, aggiornata: Date.now(), insieme: 12, attive: 0, coda: [], pausa: 0, ultime: [], buone: 0 };
const imposta = (n) => (rete.insieme = Math.max(2, Math.min(24, +n || 12)));
async function passo() {
  const adesso = Date.now();
  rete.gettoni = Math.min(RISERVA, rete.gettoni + ((adesso - rete.aggiornata) / 1000) * rete.alSecondo) - 1;
  rete.aggiornata = adesso;
  const attesa = Math.max(rete.pausa - adesso, rete.gettoni < 0 ? (-rete.gettoni / rete.alSecondo) * 1000 : 0);
  if (attesa > 0) await attendi(attesa);
}
async function turno() {
  while (rete.attive >= rete.insieme) await new Promise((r) => rete.coda.push(r));
  rete.attive++;
  await passo();
}
function fine(scaduta) {
  rete.attive--;
  rete.coda.shift()?.();
  // Dopo un rallentamento si risale un passo alla volta, solo se quasi tutto risponde
  rete.buone = scaduta ? Math.max(0, rete.buone - 10) : rete.buone + 1;
  if (rete.buone >= 200) { rete.buone = 0; if (rete.alSecondo < AL_SECONDO) rete.alSecondo++; }
  rete.ultime.push(scaduta ? 1 : 0);
  if (rete.ultime.length > 40) rete.ultime.shift();
  if (rete.ultime.length === 40 && rete.ultime.reduce((s, x) => s + x, 0) >= 20) { rete.ultime = []; controlla(); }
}

// Connessione semplice a un sito: true se risponde entro il tempo dato
async function risponde(host, porta = 443, ms = 3000) {
  await passo();
  return new Promise((ok) => {
    const s = net.connect({ host, port: porta });
    const chiudi = (v) => { clearTimeout(t); s.destroy(); ok(v); };
    const t = setTimeout(() => chiudi(false), ms);
    s.on("connect", () => chiudi(true)); s.on("error", () => chiudi(false));
  });
}

// Molte connessioni scadute possono voler dire due cose: siti spenti (normale, si va avanti) o rete in difficoltà.
// Lo dicono sei siti sicuramente attivi: se anche solo due non rispondono, il problema è la rete.
async function controlla() {
  const prove = await Promise.all(["www.admin.ch", "www.wikipedia.org", "www.ti.ch", "www.google.com", "www.cloudflare.com", "www.sbb.ch"].map((h) => risponde(h)));
  if (prove.filter((x) => !x).length < 2) return;
  rete.alSecondo = Math.max(1, Math.floor(rete.alSecondo / 2));
  rete.pausa = Date.now() + 60000; rete.gettoni = 0; rete.buone = 0;
  console.warn(`  La rete fatica: pausa di un minuto, poi ${rete.alSecondo} connessioni al secondo.`);
}
const eRete = (e) => /tempo scaduto|CONNECT_TIMEOUT|ECONNRESET|EAI_AGAIN|ENETUNREACH|EHOSTUNREACH/.test(`${e?.message} ${e?.cause?.code}`);

async function scarica(url, opzioni) {
  await turno();
  let scaduta = false;
  try { return await leggi(url, opzioni); } catch (e) { scaduta = eRete(e); throw e; } finally { fine(scaduta); }
}

async function leggi(url, { timeout = 12000, massimo = 3e6, ...opzioni } = {}) {
  // Non si usa AbortSignal.timeout: con molte richieste insieme a volte non scatta e la lettura resta appesa.
  const stop = new AbortController();
  const lettura = (async () => {
    let res;
    for (let salti = 0; ; salti++) { // ogni reindirizzamento è un'altra connessione: si segue a mano per contarla
      res = await fetch(url, {
        redirect: "manual", signal: stop.signal, ...opzioni,
        headers: { "User-Agent": AGENTE, "Accept-Language": "it,de;q=0.8,fr;q=0.7,en;q=0.6", ...(opzioni.headers || {}) },
      });
      const verso = [301, 302, 303, 307, 308].includes(res.status) && res.headers.get("location");
      if (!verso || salti >= 6) break;
      await res.body?.cancel();
      const nuovo = new URL(verso, url);
      if (!/^https?:$/.test(nuovo.protocol)) break;
      if (nuovo.host !== new URL(url).host || nuovo.protocol !== new URL(url).protocol) await passo();
      if (res.status === 303) opzioni = { ...opzioni, method: "GET", body: undefined };
      url = nuovo.href;
    }
    // Si legge a pezzi per non riempire la memoria con un file enorme
    const pezzi = [];
    let totale = 0;
    if (res.body) for await (const p of res.body) {
      pezzi.push(p); totale += p.length;
      if (totale > massimo) break;
    }
    const buffer = Buffer.concat(pezzi);
    const tipo = res.headers.get("content-type") || "";
    const inizio = buffer.subarray(0, 2048).toString("latin1");
    const charset = (/charset=["']?([\w-]+)/i.exec(tipo) || /<meta[^>]+charset=["']?([\w-]+)/i.exec(inizio) || [])[1] || "utf-8";
    let testo;
    try { testo = new TextDecoder(charset).decode(buffer); } catch { testo = buffer.toString("utf8"); }
    return { ok: res.ok, stato: res.status, url, tipo, testo, sessione: (res.headers.getSetCookie?.() || []).map((x) => x.split(";")[0]).join("; ") };
  })();
  lettura.catch(() => {});
  try { return await entro(timeout, lettura); } catch (e) { stop.abort(); throw e; }
}

// robots.txt: una lettura per sito. true = si può leggere (anche se il file manca), false = no, null = il sito non risponde.
const robotsCache = new Map();
async function permesso(url, timeout = 4000) {
  const u = new URL(url);
  if (!robotsCache.has(u.origin)) robotsCache.set(u.origin, (async () => {
    try {
      const r = await scarica(u.origin + "/robots.txt", { timeout, massimo: 3e5 });
      if (!r.ok || /<html/i.test(r.testo.slice(0, 500))) return [];
      const regole = [];
      let vale = false, inIntestazione = false;
      for (const riga of r.testo.split(/\r?\n/)) {
        const m = /^\s*([a-z-]+)\s*:\s*([^#]*)/i.exec(riga);
        if (!m) continue;
        const chiave = m[1].toLowerCase(), valore = m[2].trim();
        if (chiave === "user-agent") {
          if (!inIntestazione) vale = false;
          inIntestazione = true;
          if (valore === "*") vale = true;
        } else {
          inIntestazione = false;
          if (vale && (chiave === "allow" || chiave === "disallow") && valore) regole.push({ si: chiave === "allow", valore });
        }
      }
      return regole;
    } catch (e) { return eRete(e) ? null : []; }
  })());
  const regole = await robotsCache.get(u.origin);
  if (!regole) { robotsCache.delete(u.origin); return null; } // un silenzio non si ricorda: la prossima volta si richiede
  const percorso = u.pathname + u.search;
  let scelta = null;
  for (const r of regole) {
    const re = new RegExp("^" + r.valore.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$"));
    if (re.test(percorso) && (!scelta || r.valore.length > scelta.valore.length || (r.valore.length === scelta.valore.length && r.si))) scelta = r;
  }
  return !scelta || scelta.si;
}

// Esegue fn su tutti gli elementi, al massimo n alla volta.
async function inParallelo(elementi, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, elementi.length) }, async () => {
    while (i < elementi.length) { const k = i++; await fn(elementi[k], k); }
  }));
}

// Una cartella nata prima di ricerca.js ha ancora il protocollo che si fermava all'ultima settimana e a pochi portali: si riconosce perché non la nomina
function protocolloVecchio(spazio) {
  const file = path.join(spazio, "ricerche", "Scansione_annunci.md");
  if (!fs.existsSync(file) || /ricerca\.js(?!on)/.test(fs.readFileSync(file, "utf8"))) return ""; // non ricerca.json, che c'era già
  return `ricerche/Scansione_annunci.md viene da una versione precedente e legge solo una parte del mercato. Riscrivilo dal modello ${path.join(__dirname, "..", "..", "assets", "spazio", "ricerche", "Scansione_annunci.md")}, tenendo i dati della persona, poi lancia ricerca.js.`;
}

// "Rossi & Co. SA, succursale di Lugano" -> "rossi co"
const nocciolo = (nome) => normale(nome.replace(/,.*$/, "").replace(/\b(?:in liquidazione|succursale.*|zweigniederlassung.*)$/i, "")).replace(/\b(?:sa|ag|sagl|gmbh|ltd|sarl|srl|spa)\b/g, " ").replace(/\s+/g, " ").trim();

module.exports = { protocolloVecchio, nocciolo, COLONNE_CENSIMENTO, argomenti, attendi, collegamenti, decodifica, eRete, entro, imposta, inParallelo, leggiCensimento, leggiCsv, leggiCsvTesto, leggiJson, normale, oggi, permesso, risponde, salvaSiti, scarica, scriviCsv, scriviJson, testoDaHtml };
