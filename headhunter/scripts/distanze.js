// Quanti minuti di viaggio ci sono da dove abita la persona a ogni comune svizzero. Serve allo slider del cruscotto e a scegliere i cantoni da censire.
// Uso: node distanze.js --da "Berna" --minuti 45 [--cartella <spazio>]
//      node distanze.js --da "Berna" --km 50 ...                       per chi ragiona in chilometri, in linea d'aria
//      node distanze.js --da 3011 ...                                   con il codice postale, più preciso in una città grande
//      node distanze.js --da "Como" --coordinate "45.81,9.08" ...       per chi abita oltre confine (latitudine, longitudine del comune)
// Basta il comune: l'indirizzo non serve, e non va dato. Al servizio dei tempi arrivano solo le coordinate del centro.
// Scrive ricerche/dati/distanze.json e, se la persona non ha già scelto i suoi, i comuni raggiungibili in ricerca.json ("luoghi").
// Tempi: in auto, senza traffico, da routing OSRM di FOSSGIS con dati OpenStreetMap (al massimo una richiesta al secondo, qui circa dieci in tutto).
// Località e codici postali: elenco ufficiale di swisstopo. Se il servizio dei tempi non risponde, si stima dalla linea d'aria e il cruscotto lo dice.
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const { argomenti, attendi, leggiCsvTesto, leggiJson, normale, oggi, scriviJson } = require("./lib/comune");
const { ALTRI_NOMI, tabelle } = require("./lib/luoghi");

const ELENCO = "https://data.geo.admin.ch/ch.swisstopo-vd.ortschaftenverzeichnis_plz/ortschaftenverzeichnis_plz/ortschaftenverzeichnis_plz_4326.csv.zip";
const TEMPI = "https://router.project-osrm.org/table/v1/driving/";
const INTESTAZIONI = { "User-Agent": "Mozilla/5.0 (compatible; JobSearchHelper/1.0)" }, LOTTO = 450;
const chiedi = async (url) => { const r = await fetch(url, { headers: INTESTAZIONI, signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error("risposta " + r.status); return r; };

function dalloZip(b) { // il primo CSV dentro lo zip
  let i = b.readUInt32LE(b.lastIndexOf(Buffer.from("PK\x05\x06", "latin1")) + 16);
  while (b.readUInt32LE(i) === 0x02014b50) {
    const lungo = b.readUInt32LE(i + 20), n = b.readUInt16LE(i + 28), da = b.readUInt32LE(i + 42), nome = b.toString("utf8", i + 46, i + 46 + n);
    if (/\.csv$/i.test(nome)) { const corpo = da + 30 + b.readUInt16LE(da + 26) + b.readUInt16LE(da + 28); return zlib.inflateRawSync(b.subarray(corpo, corpo + lungo)).toString("utf8"); }
    i += 46 + n + b.readUInt16LE(i + 30) + b.readUInt16LE(i + 32);
  }
  throw new Error("elenco delle località in un formato nuovo");
}

async function localitaUfficiali() {
  const righe = leggiCsvTesto(dalloZip(Buffer.from(await (await chiedi(ELENCO)).arrayBuffer())), ";");
  const out = righe.map((r) => ({ nome: r.Ortschaftsname, cap: r.PLZ4, comune: r.Gemeindename, cantone: r["Kantonskürzel"], lon: +r.E, lat: +r.N, quota: parseFloat(r.Adressenanteil) || 0 }))
    .filter((l) => l.cantone && l.comune && l.lon > 5 && l.lon < 11 && l.lat > 45 && l.lat < 48 && !/\s\d+$/.test(l.nome)); // "Lausanne 25" è un ufficio postale, non un posto
  if (out.length < 3000) throw new Error("elenco delle località incompleto");
  return out;
}

function partenza(detto, localita) {
  const n = normale(detto), nomi = [n, ALTRI_NOMI[n]].filter(Boolean);
  let v = /^\d{4}$/.test(n) ? localita.filter((l) => l.cap === n) : localita.filter((l) => nomi.includes(normale(l.nome)));
  if (!v.length) v = localita.filter((l) => nomi.includes(normale(l.comune)));
  if (!v.length) {
    const simili = [...new Set(localita.filter((l) => normale(l.nome).startsWith(n.slice(0, 4))).map((l) => l.nome))].slice(0, 12);
    throw new Error(`"${detto}" non è nell'elenco delle località svizzere.${simili.length ? ` Forse: ${simili.join(", ")}.` : ""} Per un posto oltre confine aggiungi --coordinate "latitudine,longitudine".`);
  }
  const cantoni = [...new Set(v.map((l) => l.cantone))];
  const proprio = v.filter((l) => normale(l.comune) === normale(l.nome)); // Lugano città prima delle sue frazioni
  if (cantoni.length > 1 && !proprio.length) throw new Error(`"${detto}" esiste in più cantoni (${cantoni.join(", ")}): indica il codice postale.`);
  if (proprio.length) v = proprio;
  const media = (k) => v.reduce((s, l) => s + l[k], 0) / v.length, lat = media("lat"), lon = media("lon");
  return v.reduce((m, l) => ((l.lat - lat) ** 2 + (l.lon - lon) ** 2 < (m.lat - lat) ** 2 + (m.lon - lon) ** 2 ? l : m)); // il punto più centrale
}

function lineaDAria(a, b) {
  const r = Math.PI / 180, h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
const stima = (km) => Math.round(5 + (km * 1.35) / (km < 15 ? 0.7 : 1.1)); // strade più lunghe del 35%, 42 km/h vicino e 66 lontano

async function tempi(da, punti) {
  const out = [];
  for (let i = 0; i < punti.length; i += LOTTO) {
    const url = `${TEMPI}${[da, ...punti.slice(i, i + LOTTO)].map((p) => `${p.lon.toFixed(5)},${p.lat.toFixed(5)}`).join(";")}?sources=0&annotations=duration`;
    for (let t = 1; ; t++) {
      if (i || t > 1) await attendi(t > 1 ? 5000 : 1100);
      try { const j = await (await chiedi(url)).json(); if (j.code !== "Ok") throw new Error(j.code); out.push(...j.durations[0].slice(1)); break; } catch (e) { if (t >= 3) throw e; }
    }
    process.stdout.write(`\r  ${out.length} di ${punti.length} località`);
  }
  console.log("");
  return out;
}

(async () => {
  const a = argomenti(), detto = typeof a.da === "string" ? a.da.trim() : "", km = +a.km || 0;
  let minuti = Math.round(+a.minuti || 45);
  if (!detto) { console.error('Indica da dove si parte, es.: node distanze.js --da "Berna" --minuti 45'); process.exit(1); }
  const dati = path.join(path.resolve(a.cartella || "."), "ricerche", "dati"), localita = await localitaUfficiali();
  const nome = /\d/.test(detto) ? "" : detto[0].toUpperCase() + detto.slice(1); // come lo scrive la persona: "Berna", non "Bern"
  let da;
  if (typeof a.coordinate === "string") {
    const [lat, lon] = a.coordinate.split(",").map(Number);
    if (!(lat > 44 && lat < 49.5 && lon > 4 && lon < 12)) throw new Error('Coordinate non valide: servono latitudine e longitudine, es. --coordinate "45.81,9.08"');
    da = { nome: detto, cantone: "", lat, lon };
  } else da = { ...partenza(detto, localita), ...(nome && { nome }) };

  // Un punto per ogni coppia codice postale e località; se tocca più comuni, i minuti valgono per tutti
  const punti = [...localita.reduce((m, l) => { const k = l.cap + l.nome, v = m.get(k); return !v || l.quota > v.quota ? m.set(k, l) : m; }, new Map()).values()];
  let durate, fonte = "auto";
  console.log(`Da ${da.nome}: chiedo i tempi in auto...`);
  try { durate = await tempi(da, punti); } catch (e) {
    fonte = "stima"; durate = [];
    console.warn(`\nATTENZIONE: il servizio dei tempi non risponde (${e.message}). Uso una stima dalla linea d'aria, poco affidabile in montagna e attorno ai laghi: rilancia più tardi.`);
  }
  const per = new Map(punti.map((p, i) => [p.cap + p.nome, durate[i] == null ? stima(lineaDAria(da, p)) : Math.round(durate[i] / 60)]));
  const t = tabelle(localita.map((l) => ({ ...l, minuti: per.get(l.cap + l.nome) })));
  // Con un raggio la zona sono i comuni che lo toccano; lo slider parte dai minuti del più scomodo, così non ne nasconde nessuno
  const nelRaggio = new Set(km ? localita.filter((l) => lineaDAria(da, l) <= km).map((l) => l.comune + l.cantone) : []), dentro = (c) => (km ? nelRaggio.has(c.nome + c.cantone) : c.minuti <= minuti);
  if (km) minuti = Math.max(minuti, ...t.comuni.filter(dentro).map((c) => c.minuti));
  const prima = leggiJson(path.join(dati, "distanze.json"), {});
  const nuovo = { da: da.nome, minuti, ...(km && { km, cap_nel_raggio: [...new Set(localita.filter((l) => nelRaggio.has(l.comune + l.cantone)).map((l) => l.cap))] }), fonte, calcolato_il: oggi(), ...(prima.da === da.nome && prima.censimento_fino_a ? { censimento_fino_a: prima.censimento_fino_a } : {}), ...t };
  const vicini = t.comuni.filter(dentro), cantoni = {};
  for (const c of vicini) cantoni[c.cantone] = (cantoni[c.cantone] || 0) + 1;
  console.log(`Entro ${km ? km + " km" : minuti + " minuti"}: ${vicini.length} comuni. ${Object.entries(cantoni).sort((x, y) => y[1] - x[1]).map(([k, n]) => `${k} ${n}`).join(", ")}.`);

  if (km) nuovo.scritti = vicini.map((c) => c.nome);
  // Appena oltre il raggio (un quinto in più): ricerca.js tiene i posti adatti e lo dice, invece di scartarli in silenzio
  if (km) { const l = localita.filter((x) => !nelRaggio.has(x.comune + x.cantone) && lineaDAria(da, x) <= km * 1.2); nuovo.poco_oltre = { cap: [...new Set(l.map((x) => x.cap))], comuni: [...new Set(l.map((x) => x.comune))] }; }
  fs.mkdirSync(dati, { recursive: true });
  fs.writeFileSync(path.join(dati, "distanze.json"), JSON.stringify(nuovo) + "\n");

  // I luoghi scritti da questo script si aggiornano; quelli scelti o corretti dalla persona no
  const file = path.join(dati, "ricerca.json"), filtri = leggiJson(file, {}), scritti = (x) => [...x].sort().join("|"), miei = scritti(prima.scritti || (prima.comuni || []).filter((c) => c.minuti <= prima.minuti).map((c) => c.nome));
  if (!(filtri.luoghi || []).length || scritti(filtri.luoghi) === miei) { scriviJson(file, { ...filtri, luoghi: vicini.map((c) => c.nome) }); console.log("Comuni raggiungibili scritti in ricerca.json (luoghi)."); }
  else console.log(`In ricerca.json ci sono già ${filtri.luoghi.length} luoghi scelti a mano: non li tocco.`);
  console.log(`Ora: node censimento.js --distanza scarica le aziende di questi comuni, in tutti i cantoni raggiunti; node punteggi.js mette lo slider nel cruscotto.`);
})().catch((e) => { console.error(e.message); process.exit(1); });
