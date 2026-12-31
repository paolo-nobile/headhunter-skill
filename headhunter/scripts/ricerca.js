// La ricerca completa: tutti i portali, tutte le pagine, i siti delle aziende in linea e le loro pagine "lavora con noi".
// Non si dichiara finita finché resta qualcosa da leggere o un annuncio da guardare. Solo lettura: nessun modulo, nessun login, nessuna candidatura.
//
//   node ricerca.js [--cartella <spazio>]      legge tutto e riprende da dove era rimasta (--nuovo ricomincia, --minuti N si ferma prima)
//   node ricerca.js --stato                    la barra e che cosa manca; esce con errore finché la ricerca non è completa
//   node ricerca.js --da-guardare [60]         i titoli ancora da guardare, prima quelli vicini ai ruoli cercati
//   node ricerca.js --testo <id>               il testo intero di un annuncio
//   node ricerca.js --scarta "id id" --perche "..."          annunci guardati e lasciati (quelli valutati in annunci.json si riconoscono da soli)
//   node ricerca.js --da-aprire                portali e pagine che si leggono solo nel browser della persona
//   node ricerca.js --letto <id> [--annunci file.json] [--perche "in parte: ..."]      aperto nel browser; file.json: [{ titolo, azienda, luogo, link, data }]
//   node ricerca.js --non-letto <id> --perche "..." [--sempre]                          non si è potuto leggere: resta scritto nel cruscotto
//   node ricerca.js --chiudi                   scrive il riepilogo, e solo se non manca niente
//
// Impostazioni che restano: ricerche/dati/ricerca.json -> famiglie, portali_esclusi { id: motivo }, portali_paese, aziende_limite, senza_censimento_perche.
const { spawn, spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const { argomenti, attendi, inParallelo, leggiCensimento, leggiCsv, leggiJson, normale, oggi, testoDaHtml } = require("./lib/comune");
const A = require("./lib/avanzamento");
const { inOrdine, RIPROVATO, daRiprovare, testoAnnuncio } = require("./lib/carriere");
const { dalLink } = require("./lib/luoghi");
const { MASSIMO_PAGINE, leggi, ricerche } = require("./lib/portali");
const { giroCarriere } = require("./giro_carriere");
const { agenzie } = require("./agenzie");
const zona = require("./lib/zona");

const a = argomenti(), spazio = path.resolve(a.cartella || "."), dati = path.join(spazio, "ricerche", "dati");
const basta = (m) => { console.error(m); process.exit(1); };
const lista = (x) => String(x === true ? "" : x || "").split(/[\s,;]+/).filter(Boolean);
const elencoPortali = (f) => { const file = path.join(__dirname, "portali", `${f.portali_paese || "svizzera"}.json`), propri = path.join(dati, "portali.json"); return [...(fs.existsSync(file) ? leggiJson(file).portali : []), ...(leggiJson(propri, { portali: [] }).portali)]; };

// ---------- gli annunci trovati ----------
function archivio(trovati, vecchi = {}) {
  const per = new Map(), titoli = new Map(), oggiE = oggi();
  const registra = (id) => { const x = trovati[id], t = A.titoloNudo(x.titolo); A.chiavi(x).forEach((k) => per.set(k, id)); if (!titoli.has(t)) titoli.set(t, new Set()); titoli.get(t).add(id); };
  Object.keys(trovati).forEach(registra);
  // Lo stesso posto su un portale che non dice l'azienda: stesso titolo, e il nome dell'altra compare lì accanto
  const senzaAzienda = (x) => [...(titoli.get(A.titoloNudo(x.titolo)) || [])].find((id) => { const y = trovati[id], n = A.aziendaNuda(x.azienda || y.azienda), vicino = normale(x.azienda ? y.attorno : x.attorno); return !(x.azienda && y.azienda) && n.length > 2 && vicino.includes(n); });
  return (x, fonte, parola) => {
    for (const k of ["titolo", "azienda", "luogo"]) if (/<\/?[a-z]|&(?:#\d+|[a-z]+);/i.test(x[k] || "")) x = { ...x, [k]: testoDaHtml(String(x[k]).replace(/<\/?[a-z][^>]*$/i, "")).replace(/\s+/g, " ").trim() }; // alcuni portali lasciano il codice della pagina in mezzo, a volte tagliato a metà
    if (!x.titolo || !x.link) return false;
    const gia = A.chiavi(x).map((k) => per.get(k)).find(Boolean) || senzaAzienda(x);
    const id = gia || A.codice(A.chiavi(x)[0]), y = trovati[id] || (trovati[id] = { titolo: String(x.titolo).slice(0, 180), azienda: "", luogo: "", link: x.link, data: "", dal: vecchi[id]?.dal || oggiE, fonti: [], parole: [] });
    for (const k of ["azienda", "luogo", "cap", "data", "gemello", "attorno"]) if (!y[k] && x[k]) y[k] = k === "attorno" ? String(x[k]).slice(0, 300) : x[k];
    if (x.testo && !y.testo) y.testo = String(x.testo).slice(0, 6000);
    if (x.zona !== undefined && y.zona !== true) y.zona = x.zona;
    if (!x.sede && x.luogo && y.sede) { y.luogo = x.luogo; delete y.sede; } else if (x.sede && y.luogo === x.luogo && y.fonti.every((f) => f === fonte)) y.sede = true; // il luogo è solo la sede dell'azienda: il posto può essere altrove
    if (y.zona === true) delete y.oltre; else if (x.oltre) y.oltre = x.oltre;
    if (!y.fonti.includes(fonte)) y.fonti.push(fonte);
    if (parola && !y.parole.includes(parola)) y.parole.push(parola);
    registra(id);
    return !gia;
  };
}

// ---------- la lettura ----------
async function lettura() {
  const tutto = A.carica(dati), { filtri } = tutto, parole = A.paroleCerca(filtri), fam = A.famiglie(filtri);
  if (!parole.length) basta('In ricerca.json mancano le famiglie di ruoli: "famiglie": [{ "nome": "...", "cerca": ["parola nelle lingue della regione", ...] }]. Vanno prese da tutto il profilo e dal portfolio, non da un solo mestiere (automazione.md, sezione 2).');
  if (fam.length < A.POCHE && !filtri.poche_famiglie_perche) basta(`Le famiglie di ruoli sono ${fam.length}: ne servono almeno ${A.POCHE}, altrimenti la ricerca guarda una strada sola. Aggiungi quelle vicine che il profilo regge, oppure scrivi il motivo in "poche_famiglie_perche".`);
  const distanze = leggiJson(path.join(dati, "distanze.json"), null), cens = leggiCensimento(dati);
  if (!distanze && (filtri.portali_paese || "svizzera") === "svizzera") basta('Manca la zona: lancia prima distanze.js (--da "<comune>" --minuti 45, oppure --km 50). Senza, non si distingue un annuncio vicino da uno lontano.');
  const Z = zona(filtri, distanze, filtri.solo_luoghi ? [] : [...new Set(cens.righe.map((r) => r.comune))]);
  if (!Z.cantoni.length) basta('Non so in quali regioni cercare: scrivi "cantoni": ["...", ...] in ricerca.json, con le sigle usate in portali/.');

  let c = tutto.copertura;
  const viva = c && c.pid && c.pid !== process.pid && Date.now() - (c.battito || 0) < 90000 && (() => { try { process.kill(c.pid, 0); return true; } catch { return false; } })();
  if (viva) basta("Una lettura è già in corso su questa cartella: segui la barra con --stato.");
  const nuovo = !c || a.nuovo || c.chiusa, vecchi = tutto.trovati, trovati = nuovo ? {} : tutto.trovati, oraIso = new Date().toISOString();
  if (nuovo) c = { giro: oraIso.slice(0, 16), portali: {}, siti: {}, carriere: {} };
  delete c.fine;
  Object.assign(c, { pid: process.pid, cantoni: Z.cantoni, famiglie: fam.map((f) => f.nome) });
  const fine = +a.minuti ? Date.now() + a.minuti * 60000 : Infinity;

  // Un luogo prima incerto può essere diventato chiaro: le tabelle dei luoghi migliorano, e chi guarda non deve ripassarli
  for (const x of Object.values(trovati)) { const l = x.sede && dalLink(x.link, distanze); if (l) { x.luogo = l; x.zona = Z.dentro({ luogo: l }) === false ? null : Z.dentro({ luogo: l }); delete x.sede; } }
  for (const [id, x] of Object.entries(trovati)) if (x.zona === null && !x.sede && Z.dentro(x) === false) { delete trovati[id]; c.fuori_zona = (c.fuori_zona || 0) + 1; }
  const aggiungi = archivio(trovati, vecchi); // solo ora: l'indice non deve puntare a voci appena tolte
  if (distanze && !distanze.omonimi) console.log("Rilancia distanze.js con la stessa partenza: riconosce anche i luoghi con lo stesso nome in più cantoni, e gli annunci da guardare calano.");
  // Che cosa leggere: i portali della zona, meno quelli esclusi con un motivo
  const solo = a.portali ? lista(a.portali) : null, esclusi = filtri.portali_esclusi || {}, elenco = elencoPortali(filtri), lavori = [];
  if (!elenco.length) basta(`Nessun elenco di portali per "${filtri.portali_paese}": crea portali/${filtri.portali_paese}.json con gli stessi campi di portali/svizzera.json.`);
  const validi = new Set();
  for (const p of elenco) {
    if (p.cantoni && !p.cantoni.some((x) => Z.cantoni.includes(x))) continue;
    if (esclusi[p.id]) continue;
    validi.add(p.id);
    const v = (c.portali[p.id] ||= {});
    Object.assign(v, { nome: p.nome, tipo: p.tipo });
    if (p.browser) { Object.assign(v, { modo: "browser", perche: p.perche, url: p.browser }); continue; }
    Object.assign(v, { modo: "auto", ...(p.parziale && { parziale: p.parziale }) });
    const r = ricerche(p, parole, Z), prima = v.ricerche || {};
    v.ricerche = Object.fromEntries(r.map((x) => [x.chiave, prima[x.chiave] || {}]));
    if (!solo || solo.includes(p.id)) lavori.push({ p, v, r });
  }
  for (const id of Object.keys(c.portali)) if (!validi.has(id)) delete c.portali[id];
  c.esclusi = esclusi;

  // Salva e aggiorna la barra
  let detto = 0; const ruoli = A.paroleTitolo(filtri);
  const salva = (forza) => {
    Object.assign(c, { aggiornato: Date.now(), battito: Date.now() });
    A.scrivi(dati, "copertura", c); A.scrivi(dati, "trovati", trovati);
    const s = A.pubblica(dati);
    if (forza || Date.now() - detto > 30000) { detto = Date.now(); console.log(A.riga(s)); }
  };
  salva(true);
  const orologio = setInterval(() => salva(false), 5000);
  // regione: i cantoni del portale o della ricerca. Se stanno tutti nella zona, un luogo non riconosciuto è comunque in zona
  const arriva = ({ dopo, cantone, ...x }, fonte, parola, regione) => {
    if (cantone) regione = [cantone];
    const dentro = Z.dentro({ ...x, dopo }) ?? (!regione?.length ? null : regione.every((k) => Z.interi.has(k)) ? true : cantone && !Z.cantoni.includes(cantone) ? false : null);
    const oltre = dentro === false && A.contiene(A.titoloNudo(x.titolo), ruoli) ? Z.oltre({ ...x, dopo }) : null; // appena oltre il limite: resta solo se il titolo è vicino ai ruoli cercati
    if (dentro === false && !oltre) { c.fuori_zona = (c.fuori_zona || 0) + 1; return; }
    aggiungi({ ...x, zona: dentro, ...(oltre && { oltre }) }, fonte, parola);
  };

  const unPortale = async ({ p, v, r }) => {
    for (const x of r) {
      const s = v.ricerche[x.chiave];
      if (s.fatto || Date.now() > fine) continue;
      Object.assign(s, { lette: 0, pagine: 1, annunci: 0 }); delete s.errore;
      try {
        for await (const g of leggi(p, x, Z)) {
          Object.assign(s, { lette: g.pagina, pagine: g.pagine, annunci: s.annunci + g.annunci.length });
          g.annunci.forEach((y) => arriva(y, p.id, x.parola, p.cantoni || (x.cantone && [x.cantone])));
          if (Date.now() > fine) throw new Error("fermata per il limite di tempo");
        }
        s.fatto = oggi(); if (s.lette >= MASSIMO_PAGINE) s.tronca = true;
      } catch (e) {
        s.errore = String(e.message).slice(0, 120);
        if (e.blocco) { for (const y of r) if (!v.ricerche[y.chiave].fatto) v.ricerche[y.chiave].errore = s.errore; return; } // il sito ha detto di no: non si insiste
      }
    }
  };
  // Il cruscotto si rifà quando i portali sono letti e alla fine, così gli annunci trovati ci entrano da soli
  const rifai = () => { salva(false); const r = spawnSync(process.execPath, [path.join(__dirname, "punteggi.js"), "--cartella", spazio], { encoding: "utf8" }); if (r.status) console.warn("Cruscotto non aggiornato: " + (r.stderr || "").trim().slice(0, 300)); };
  if (!fs.existsSync(path.join(spazio, "ricerche", "Cruscotto.html"))) rifai();
  const portali = inParallelo(lavori, 40, unPortale).then(() => rifai());

  // Le pagine già note subito, i siti nuovi intanto, le loro pagine alla fine
  const k = c.carriere, giroA = { cartella: spazio, insieme: 8, ...(Number.isFinite(fine) && { minuti: Math.max(0.1, (fine - Date.now()) / 60000) }) };
  const giro = async () => {
    const r = await giroCarriere(giroA, { giro: c.giro, Z, avanza: (lette, totale) => Object.assign(k, { lette, totale }), guardata: (url, dal) => { const e = esiti().aperti; return [e[A.codice(url)], e.carriere].some((x) => x && (x.sempre || String(x.giro) >= dal)); }, trovato: (x) => arriva(x, "sito dell'azienda") });
    const aMano = [...r.esito.browser.map((x) => ({ ...x, motivo: x.errore || "si compone nel browser" })), ...r.esito.vietate.map((x) => ({ ...x, motivo: "non accetta letture automatiche" })), ...r.esito.cambiate.map((x) => ({ ...x, motivo: "titoli non riconosciuti" }))], inLinea = (x) => x.valutata || AFFINI.has(normale(x.nome)), altre = aMano.filter((x) => !inLinea(x));
    Object.assign(k, { totale: r.totale, lette: r.lette,
      da_aprire: aMano.filter(inLinea).map((x) => ({ id: A.codice(x.url), nome: x.nome, url: x.url, motivo: x.motivo })),
      non_lette: [...(altre.length ? [{ nome: "Aziende fuori dai settori cercati", perche: `${altre.length} pagine "lavora con noi" si leggono solo a mano e non sono state aperte: ${altre.map((x) => x.nome).join(", ")}` }] : []), ...r.esito.errori.map((x) => ({ nome: x.nome, perche: `pagina "lavora con noi" non letta: ${x.errore}`, url: x.url }))] });
  };
  const AFFINI = new Set();
  const aziende = async () => {
    if (solo && !solo.includes("aziende")) return;
    const pre = path.join(dati, "preselezione.csv"), completo = cens.completo;
    let ag = {};
    if (completo && (filtri.portali_paese || "svizzera") === "svizzera") try { ag = { agenzie_fuori: (await agenzie(dati)).filter((x) => x.censita === "no").map((x) => x.nome) }; } catch (e) { ag = { agenzie_errore: e.message }; }
    if (completo) { // i filtri possono essere cambiati: l'ordine si rifà ogni volta, è veloce
      const r = spawnSync(process.execPath, [path.join(__dirname, "preseleziona.js"), "--cartella", spazio, "--mostra", "0"], { encoding: "utf8" });
      if (r.status) console.warn("Preselezione non riuscita: " + (r.stderr || r.stdout).trim().slice(0, 200));
    }
    const affini = fs.existsSync(pre) ? inOrdine(leggiCsv(pre)) : [];
    affini.forEach((x) => AFFINI.add(normale(x.nome)));
    const limite = +filtri.aziende_limite || 0, coda = limite ? affini.slice(0, limite) : affini, uid = new Set(coda.map((x) => x.uid));
    const conta = () => leggiCensimento(dati).righe.filter((x) => uid.has(x.uid) && x.controllato_il && !daRiprovare(x)).length;
    const silenzi = () => { if (!completo) return; const l = leggiCensimento(dati).righe.filter((x) => uid.has(x.uid)); Object.assign(c.siti, { mute: l.filter((x) => x.stato_carriere === RIPROVATO).length, vietate: l.filter((x) => x.stato_sito === "lettura automatica non permessa").length }); };
    c.siti = completo ? { totale: coda.length, fatte: conta(), ...ag, ...(limite && affini.length > limite && { limite, tutte: affini.length }) } : { assente: filtri.senza_censimento_perche || "", manca: !filtri.senza_censimento_perche };
    silenzi();
    await giro();
    if (!completo || c.siti.fatte >= c.siti.totale) return;
    // Se si spegne per un guasto riparte da dove era: una ricerca di ore non deve finire in silenzio a un terzo
    for (let prova = 1, codice = 1; codice && prova <= 3 && Date.now() < fine; prova++) {
    const gia = c.siti.fatte = conta(), partita = Date.now();
    codice = await new Promise((ok) => {
      const figlio = spawn(process.execPath, [path.join(__dirname, "trova_carriere.js"), "--cartella", spazio, "--preselezione", "--affini", ...(limite ? ["--primi", String(limite)] : []), ...(Number.isFinite(fine) ? ["--minuti", String(Math.max(0.1, (fine - Date.now()) / 60000))] : [])], { stdio: ["ignore", "pipe", "inherit"] });
      figlio.stdout.on("data", (b) => { const m = /(\d+) controllate/.exec(b); if (m) { c.siti.fatte = Math.min(c.siti.totale, gia + +m[1]); c.adesso = +m[1] > 20 ? A.quanto(((c.siti.totale - c.siti.fatte) / +m[1]) * ((Date.now() - partita) / 60000)) : ""; } });
      figlio.on("close", ok);
      process.on("exit", () => figlio.kill());
    });
    if (codice) console.warn(`La ricerca dei siti si è interrotta (prova ${prova} di 3).`);
    }
    c.siti.fatte = conta(); silenzi(); c.adesso = "";
    if (Date.now() < fine) await giro();
  };
  await Promise.all([portali, aziende()]);
  clearInterval(orologio);
  delete c.pid;
  if (!solo && Date.now() < fine) c.fine = new Date().toISOString(); // fermata prima: la lettura non è conclusa
  salva(false); rifai();
  resoconto(A.stato(dati));
}

// ---------- i comandi di chi guarda ----------
const esiti = () => ({ annunci: {}, aperti: {}, aggiunti: {}, ...leggiJson(path.join(dati, "esiti.json"), {}) });
const segna = (e) => { e.aggiornato = Date.now(); A.scrivi(dati, "esiti", e); A.pubblica(dati); };
function resoconto(s) {
  if (!s) basta("Nessuna ricerca in questa cartella: lancia node ricerca.js --cartella <spazio>.");
  console.log(A.riga(s));
  if (s.finita) console.log("Ricerca completa: tutto quello che si poteva leggere è stato letto, e ogni annuncio ha un esito.");
  else console.log("NON è finita. Manca:\n" + s.manca.map((x) => "  - " + x).join("\n"));
  if (s.nonLetti.length) console.log(`Non letti, con il motivo (${s.nonLetti.length}):\n` + s.nonLetti.slice(0, 25).map((x) => `  - ${x.nome}: ${x.perche}`).join("\n") + (s.nonLetti.length > 25 ? `\n  ... e altri ${s.nonLetti.length - 25}` : ""));
}
const trova = (tutto, id) => tutto.trovati[id] || tutto.esiti.aggiunti[id];

async function comando() {
  const tutto = A.carica(dati), c = tutto.copertura;
  if (!c) basta("Nessuna ricerca in questa cartella: lancia node ricerca.js --cartella <spazio>.");
  if (a["da-guardare"]) {
    const q = A.coda(tutto), n = +a["da-guardare"] || 60;
    console.log(`Trovati ${q.totale}. Valutati ${q.valutate}, scartati ${q.scartate}, esclusi dalle parole_escluse ${q.parola}, da guardare ${q.da.length}.`);
    for (const x of q.da.slice(0, n)) console.log(`${x.id} ${x.inLinea ? "*" : " "} ${x.titolo} | ${x.azienda || (x.attorno || "").replace(x.titolo, "").slice(0, 90)} | ${x.luogo || (x.zona ? "in zona" : "luogo da verificare")}${x.sede ? " (sede dell'azienda: LUOGO DEL POSTO DA VERIFICARE)" : ""}${x.oltre ? ` (${x.oltre} min: POCO OLTRE IL LIMITE, decide la persona)` : ""} | ${x.data || ""}${x.simile ? ` | ATTENZIONE, stessa azienda nel registro: ${x.simile}` : ""}`);
    if (q.da.length > n) console.log(`... e altri ${q.da.length - n}. L'asterisco segna i titoli vicini ai ruoli cercati.`);
  } else if (a.testo) {
    const x = trova(tutto, String(a.testo)); if (!x) basta("Nessun annuncio con questo codice.");
    console.log(`${x.titolo} | ${x.azienda} | ${x.luogo} | ${x.data}\n${x.link}\n`);
    const corto = (t) => t.trim().length < 900 && console.log("\nATTENZIONE: questo è solo l'inizio. Prima di dare i voti apri la pagina nel browser: requisiti e scadenza stanno lì.");
    if (x.testo) { console.log(x.testo); corto(x.testo); return; }
    let pezzo; try { pezzo = await testoAnnuncio(x.link, x.titolo); } catch (e) { basta(e.message); }
    console.log(pezzo); corto(pezzo);
  } else if (a.scarta) {
    const e = esiti(), perche = typeof a.perche === "string" && a.perche.trim(); if (!perche) basta('Serve un motivo: --perche "..."');
    const ids = lista(a.scarta), ignoti = ids.filter((id) => !trova(tutto, id));
    for (const id of ids) if (trova(tutto, id)) e.annunci[id] = perche;
    segna(e); console.log(`Scartati ${ids.length - ignoti.length}.${ignoti.length ? " Codici sconosciuti: " + ignoti.join(" ") : ""} ${A.riga(A.stato(dati))}`);
  } else if (a["da-aprire"]) {
    const e = tutto.esiti, aperto = (id) => { const x = e.aperti[id]; return x && (x.giro === c.giro || x.sempre); };
    for (const [id, p] of Object.entries(c.portali)) if (p.modo === "browser" && !aperto(id)) console.log(`${id} | ${p.nome} | ${p.url} | ${p.perche}`);
    for (const x of c.carriere.da_aprire || []) if (!aperto(x.id) && !aperto("carriere")) console.log(`${x.id} | ${x.nome} | ${x.url} | ${x.motivo}`);
  } else if (a.letto || a["non-letto"]) {
    const e = esiti(), perche = typeof a.perche === "string" ? a.perche.trim() : "", noti = new Set([...Object.keys(c.portali), ...(c.carriere.da_aprire || []).map((x) => x.id), "carriere"]);
    if (a["non-letto"] && perche.length < 8) basta('Serve il motivo, in parole che la persona capisca: --perche "..."');
    for (const id of lista(a.letto || a["non-letto"])) {
      if (!noti.has(id)) basta(`"${id}" non è tra i portali o le pagine di questa ricerca: guarda --da-aprire.`);
      e.aperti[id] = { esito: a.letto ? "letto" : "non letto", perche, giro: c.giro, quando: oggi(), ...(a.sempre && { sempre: true }) };
    }
    let nuovi = 0;
    if (typeof a.annunci === "string") {
      const l = leggiJson(path.resolve(a.annunci)), base = { ...tutto.trovati, ...e.aggiunti }, prima = new Set(Object.keys(base)), metti = archivio(base);
      for (const x of l) if (metti({ ...x, zona: null }, lista(a.letto)[0])) nuovi++;
      for (const id of Object.keys(base)) if (!prima.has(id)) e.aggiunti[id] = base[id];
      console.log(`Annunci ricevuti ${l.length}, nuovi ${nuovi}.`);
    }
    segna(e); console.log(A.riga(A.stato(dati)));
  } else if (a.chiudi) {
    const s = A.stato(dati, tutto); resoconto(s);
    if (!s.finita) process.exit(1);
    c.chiusa = new Date().toISOString(); A.scrivi(dati, "copertura", c); A.pubblica(dati);
    const righe = Object.values(c.portali).map((p) => `| ${p.nome} | ${p.modo === "browser" ? "nel browser" : `${Object.keys(p.ricerche).length} ricerche, ${Object.values(p.ricerche).reduce((t, x) => t + (x.lette || 0), 0)} pagine`} | ${p.modo === "browser" ? "" : Object.values(p.ricerche).reduce((t, x) => t + (x.annunci || 0), 0)} |`);
    const file = path.join(spazio, "ricerche", "annunci", `${oggi()}_copertura.md`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, [`# Che cosa è stato letto – ${oggi()}`, "", `Ruoli cercati: ${s.famiglie.join(", ")}. Cantoni: ${c.cantoni.join(", ")}.`, "", "| Portale | Come | Annunci visti |", "|---|---|---|", ...righe, "", `Siti di aziende controllati: ${c.siti.fatte || 0} su ${c.siti.totale || 0}. Pagine "lavora con noi" lette: ${c.carriere.lette || 0} su ${c.carriere.totale || 0}.`, "", `## Non letto, e perché (${s.nonLetti.length})`, "", ...(s.nonLetti.length ? s.nonLetti.map((x) => `- ${x.nome}: ${x.perche}`) : ["Niente."])].join("\n") + "\n");
    console.log("Scritto " + file);
  } else { const s = A.pubblica(dati); resoconto(s); process.exit(s.finita ? 0 : 1); }
}
const guarda = ["stato", "da-guardare", "testo", "scarta", "da-aprire", "letto", "non-letto", "chiudi"].some((k) => a[k]);
(guarda ? comando() : lettura()).then(() => attendi(50)).then(() => process.exit(0), (e) => { console.error(e.stack || e.message); process.exit(1); });
