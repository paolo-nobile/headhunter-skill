// Censimento delle aziende di un territorio dal registro di commercio ufficiale (Svizzera, dati aperti).
// Uso: node censimento.js --cantone TI [--comuni "Lugano,Manno"] [--cartella <spazio di lavoro>]
//      node censimento.js --cantone BE,FR,SO            più cantoni insieme
//      node censimento.js --distanza [60]               tutti i comuni entro quei minuti, in qualunque cantone (prima: distanze.js)
// Scrive ricerche/dati/censimento.csv con TUTTE le aziende iscritte. Se il file esiste già, conserva
// siti, pagine carriere e note, aggiunge le aziende nuove e segna quelle uscite dal registro.
// Per un altro paese vedi references/territorio.md: basta produrre un CSV con le stesse colonne.
const fs = require("fs");
const path = require("path");
const { COLONNE_CENSIMENTO, argomenti, attendi, inParallelo, leggiCensimento, leggiCsvTesto, leggiJson, normale, oggi, salvaSiti, scarica, scriviCsv } = require("./lib/comune");
const { settore } = require("./lib/settori");

const ENDPOINT = "https://ld.admin.ch/query";
const CANTONI = { ZH: 1, BE: 2, LU: 3, UR: 4, SZ: 5, OW: 6, NW: 7, GL: 8, ZG: 9, FR: 10, SO: 11, BS: 12, BL: 13, SH: 14, AR: 15, AI: 16, SG: 17, GR: 18, AG: 19, TG: 20, TI: 21, VD: 22, VS: 23, NE: 24, GE: 25, JU: 26 };
const FORME = { "0101": "Ditta individuale", "0103": "Società in nome collettivo", "0104": "Società in accomandita", "0105": "Accomandita per azioni", "0106": "SA", "0107": "Sagl", "0108": "Cooperativa", "0109": "Associazione", "0110": "Fondazione", "0111": "Succursale estera", "0113": "Forma speciale", "0114": "Fondo (SAcCol)", "0115": "Fondo (SICAV)", "0116": "Fondo (SICAF)", "0117": "Ente di diritto pubblico", "0118": "Procura", "0119": "Comunione", "0151": "Succursale svizzera" };

async function sparql(query, tentativi = 3) {
  for (let t = 1; ; t++) {
    try {
      const r = await scarica(ENDPOINT, { method: "POST", timeout: 90000, massimo: 1e8, headers: { Accept: "text/csv", "Content-Type": "application/x-www-form-urlencoded" }, body: "query=" + encodeURIComponent(query) });
      if (!r.ok) throw new Error("risposta " + r.stato);
      return leggiCsvTesto(r.testo);
    } catch (e) {
      if (t >= tentativi) throw new Error(`Il registro non risponde (${e.message}). Riprova tra qualche minuto.`);
      await attendi(3000 * t);
    }
  }
}

function tipo(nome, forma, scopo, via) {
  const n = nome.toLowerCase(), s = scopo.toLowerCase();
  if (/in liquidazione|in liquidation|en liquidation/.test(n)) return "in liquidazione";
  if (["0114", "0115", "0116", "0118", "0119"].includes(forma)) return "veicolo";
  if (forma === "0101" || forma === "0103" || forma === "0104") return "ditta personale";
  const set = settore(nome, scopo);
  if (set === "Previdenza e fondi") return "veicolo";
  if (forma === "0109") return "associazione";
  if (/^\s*c\/o\b/i.test(via)) return "solo recapito (c/o)";
  if (set === "Veicolo o immobiliare" && !/costruzion|gestione alberg|promozione turist/.test(s.slice(0, 200))) return "veicolo";
  return "operativa";
}

(async () => {
  const a = argomenti();
  const file = path.join(path.resolve(a.cartella || "."), "ricerche", "dati", "censimento.csv"), fileDistanze = path.join(path.dirname(file), "distanze.json");
  let sigle = String(a.cantone || "").toUpperCase().split(/[,; ]+/).filter(Boolean), limite = 0, vicini;
  const distanze = a.distanza ? leggiJson(fileDistanze, null) : null;
  if (a.distanza) {
    if (!distanze) { console.error('Prima servono i tempi di viaggio: node distanze.js --da "<comune>" --minuti 45'); process.exit(1); }
    limite = Math.round(a.distanza === true ? distanze.minuti : +a.distanza);
    if (!(limite > 0)) { console.error("Indica i minuti, es.: --distanza 60"); process.exit(1); }
    const dentro = distanze.comuni.filter((c) => c.minuti <= limite && (!sigle.length || sigle.includes(c.cantone)));
    vicini = new Set(dentro.map((c) => normale(c.nome)));
    sigle = [...new Set(dentro.map((c) => c.cantone))].filter((s) => CANTONI[s]);
  }
  if (!sigle.length || sigle.some((s) => !CANTONI[s])) { console.error(a.distanza ? `Nessun comune entro ${limite} minuti.` : "Indica il cantone, es.: node censimento.js --cantone TI"); process.exit(1); }

  const comuni = (await Promise.all(sigle.map((sigla) => sparql(`PREFIX schema: <http://schema.org/>
SELECT ?m ?n (COUNT(?c) AS ?tot) WHERE { ?m a <https://schema.ld.admin.ch/PoliticalMunicipality> ; schema:containedInPlace <https://ld.admin.ch/canton/${CANTONI[sigla]}> ; schema:name ?n .
GRAPH <https://lindas.admin.ch/foj/zefix> { ?c <https://schema.ld.admin.ch/municipality> ?m } } GROUP BY ?m ?n ORDER BY DESC(?tot)`)))).flat();
  const voluti = a.comuni ? String(a.comuni).split(",").map(normale) : null;
  const scelti = comuni.filter((c) => (!voluti || voluti.includes(normale(c.n))) && (!vicini || vicini.has(normale(c.n))));
  if (voluti && scelti.length < voluti.length) console.warn("Comuni non trovati: " + voluti.filter((v) => !comuni.some((c) => normale(c.n) === v)).join(", "));
  const attese = scelti.reduce((s, c) => s + +c.tot, 0);
  console.log(`${sigle.join(", ")}: ${scelti.length} comuni${limite ? ` entro ${limite} minuti da ${distanze.da}` : ""}, ${attese} aziende iscritte. Scarico...`);

  // Lotti da circa 2500 aziende; i comuni grandi si dividono per forma giuridica
  const lotti = [];
  let lotto = [], n = 0;
  for (const c of scelti) {
    if (+c.tot > 4000) { for (const g of [["0106"], ["0107"], Object.keys(FORME).filter((f) => f !== "0106" && f !== "0107")]) lotti.push({ comuni: [c], forme: g }); continue; }
    if (n + +c.tot > 2500 && lotto.length) { lotti.push({ comuni: lotto }); lotto = []; n = 0; }
    lotto.push(c); n += +c.tot;
  }
  if (lotto.length) lotti.push({ comuni: lotto });

  const nomeComune = Object.fromEntries(scelti.map((c) => [c.m, c.n]));
  const trovate = new Map();
  await inParallelo(lotti, 3, async (l) => {
    const righe = await sparql(`PREFIX schema: <http://schema.org/>
SELECT ?c ?m ?nome ?scopo ?forma ?via ?cap ?id WHERE { VALUES ?m { ${l.comuni.map((c) => `<${c.m}>`).join(" ")} } ${l.forme ? `VALUES ?forma { ${l.forme.map((f) => `<https://ld.admin.ch/ech/97/legalforms/${f}>`).join(" ")} }` : ""}
GRAPH <https://lindas.admin.ch/foj/zefix> { ?c <https://schema.ld.admin.ch/municipality> ?m ; schema:legalName ?nome ; schema:additionalType ?forma ; schema:identifier ?id .
FILTER(CONTAINS(STR(?id), "/UID/")) OPTIONAL { ?c schema:description ?scopo } OPTIONAL { ?c schema:address ?ad . OPTIONAL { ?ad schema:streetAddress ?via } OPTIONAL { ?ad schema:postalCode ?cap } } } }`);
    for (const r of righe) {
      const uid = r.id.split("/UID/")[1];
      if (trovate.has(uid)) continue;
      const forma = r.forma.split("/").pop(), scopo = r.scopo.replace(/\s+/g, " ").trim();
      trovate.set(uid, {
        uid, nome: r.nome, forma: FORME[forma] || forma, comune: nomeComune[r.m] || "", cap: r.cap, via: r.via.replace(/\s*\n\s*/g, ", "),
        settore: settore(r.nome, scopo), tipo: tipo(r.nome, forma, scopo, r.via), attivita: scopo.length > 400 ? scopo.slice(0, 397) + "..." : scopo,
        registro: `https://www.zefix.admin.ch/it/search/entity/list/firm/${r.c.split("/").pop()}`, nel_registro_dal_censimento: oggi(),
      });
    }
    process.stdout.write(`\r  ${trovate.size} di ${attese}`);
  });
  console.log("");

  // Aggiornamento: il lavoro già fatto (siti, carriere, note) non si perde, nemmeno se è rimasto solo siti.csv
  let nuove = 0, uscite = 0;
  const prima = leggiCensimento(path.dirname(file));
  if (prima.righe.length) {
    const inScelta = new Set(scelti.map((c) => c.n));
    const vecchie = new Map(prima.righe.map((r) => [r.uid || r.nome, r]));
    for (const [uid, r] of trovate) {
      const v = vecchie.get(uid);
      if (!v) { nuove++; continue; }
      for (const c of ["sito", "stato_sito", "descrizione_sito", "carriere", "stato_carriere", "controllato_il", "note", "nel_registro_dal_censimento"]) if (v[c]) r[c] = v[c];
    }
    for (const [uid, v] of vecchie) if (!trovate.has(uid)) {
      if (v.uid && inScelta.has(v.comune) && v.tipo !== "uscita dal registro") { v.tipo = "uscita dal registro"; uscite++; }
      trovate.set(uid, v); // anche le righe aggiunte a mano (enti senza iscrizione) restano
    }
  }
  const righe = [...trovate.values()].sort((x, y) => x.comune.localeCompare(y.comune) || x.nome.localeCompare(y.nome));
  scriviCsv(file, righe, COLONNE_CENSIMENTO);
  salvaSiti(path.dirname(file), righe);
  if (limite && !a.cantone && !voluti) fs.writeFileSync(fileDistanze, JSON.stringify({ ...distanze, censimento_fino_a: Math.max(limite, distanze.censimento_fino_a || 0) }) + "\n"); // così lo slider dice fin dove arriva l'elenco

  const conta = (campo, filtro = () => true) => Object.entries(righe.filter(filtro).reduce((o, r) => ((o[r[campo]] = (o[r[campo]] || 0) + 1), o), {})).sort((x, y) => y[1] - x[1]);
  console.log(`Scritte ${righe.length} aziende in ${file} (${prima.completo ? `${nuove} nuove, ` : ""}${uscite} uscite dal registro).`);
  if (trovate.size < attese) console.warn(`Attenzione: ne mancano ${attese - trovate.size} rispetto al conteggio del registro.`);
  console.log("\nPer tipo:"); for (const [k, v] of conta("tipo")) console.log(`  ${String(v).padStart(6)}  ${k}`);
  console.log("\nOperative per settore:"); for (const [k, v] of conta("settore", (r) => r.tipo === "operativa")) console.log(`  ${String(v).padStart(6)}  ${k}`);
  console.log("\nIl registro non contiene i numeri dei dipendenti né gli enti senza iscrizione (Cantone, Comuni, molte scuole): aggiungili a mano nel CSV.");
})().catch((e) => { console.error(e.message); process.exit(1); });
