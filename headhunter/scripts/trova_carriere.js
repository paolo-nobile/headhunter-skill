// Per ogni azienda del censimento cerca il sito ufficiale, cosa dice di fare e la pagina "lavora con noi".
// Uso: node trova_carriere.js [--cartella <spazio>] [--settori "A,B"] [--comuni "X,Y"] [--tipi "operativa,..."]
//      [--limite 500] [--minuti N] [--insieme 12] [--rifai] [--preselezione]
// --preselezione controlla solo le aziende di preselezione.csv, in quell'ordine (consigliato: vedi preseleziona.js)
// Con --preselezione --affini solo quelle in linea con il profilo (segnalate, del settore o con l'attività giusta): è la scelta di ricerca.js (--primi N: solo le prime N).
// Senza --minuti va avanti fino alla fine. Si può interrompere e rilanciare: riparte da dove era arrivato. Le aziende controllate finiscono anche in siti.csv,
// il file piccolo da tenere in Git.
//
// Come trova il sito: prova gli indirizzi più probabili costruiti dal nome (nome.ch, nome.com, ...) e accetta
// solo quelli la cui pagina nomina davvero l'azienda. Livelli in "stato_sito":
//   confermato  la pagina riporta il nome e il comune, il CAP o il numero IDI dell'azienda
//   probabile   la pagina riporta il nome e la Svizzera (o un +41), ma non il comune: da guardare
//   dubbio      stesso nome ma nessun legame con la Svizzera: spesso è un omonimo estero
//   non raggiunto il sito c'è ma non ha risposto: alla fine del giro si riprova con più pazienza, poi in un altro giorno
//   non trovato nessun indirizzo convincente: NON vuol dire che il sito non esista
const { Resolver } = require("dns").promises;
const path = require("path");
const { argomenti, collegamenti, decodifica, eRete, entro, imposta, inParallelo, leggiCensimento, leggiCsv, normale, oggi, permesso, risponde, salvaSiti, scarica, scriviCsv, testoDaHtml } = require("./lib/comune");
const { ADULTI, inOrdine, INDIRIZZO, RIPROVATO, daRiprovare, linkCarriere } = require("./lib/carriere");

const FORMA = /\b(?:in liquidazione|in liquidation|en liquidation|succursale(?: di| ticino)?.*|zweigniederlassung.*|filiale.*|succursale.*|s\.?a\.?g\.?l\.?|s\.?a\.?r\.?l\.?|s[aà]rl|gmbh|gmbh & co|ag|s\.?a\.?|ltd|limited|llc|inc|s\.?r\.?l\.?|s\.?p\.?a\.?|kg|co|sa)\b\.?/gi;
const PARCHEGGIO = /domain (?:is )?for sale|buy this domain|dominio (?:è )?in vendita|domain kaufen|diese domain|this domain|parked|hugedomains|sedo\.com|dan\.com|under construction|sito in costruzione|coming soon|default web page|apache2? .{0,20}default|welcome to nginx|index of \/|websitecreator|website im aufbau|site en construction|diese website ist|this site is under/i;

function nucleo(nome) {
  const senza = nome.replace(/\([^)]*\)/g, " ").replace(/,.*$/, " ").replace(/\b([a-z])\.(?=[a-z]\.?)/gi, "$1").replace(FORMA, " ");
  const corto = normale(senza).replace(/ e /g, " ");
  const senzaPaese = corto.replace(/\b(?:switzerland|svizzera|suisse|schweiz|swiss|ticino|international|holding|group|gruppo)\b/g, " ").replace(/\s+/g, " ").trim();
  return { intero: corto || normale(nome), breve: senzaPaese };
}

function indirizzi({ intero, breve }) {
  const out = new Set();
  for (const n of [intero, breve]) {
    const p = n.split(" ").filter(Boolean);
    if (!p.length || n.length < 3) continue;
    const forme = [p.join(""), p.join("-")];
    if (p.length > 2) forme.push(p.slice(0, 2).join(""), p.slice(0, 2).join("-"));
    if (p.length > 1 && p[0].length >= 5) forme.push(p[0]);
    for (const f of forme) if (f.length >= 3 && f.length <= 50) { out.add(f + ".ch"); out.add(f + ".com"); }
  }
  return [...out].slice(0, 12);
}

const dns = new Resolver({ timeout: 2000, tries: 2 });
const VENDITA = /adomino|domainprofi|sedo|dan\.com|afternic|hugedomains|godaddy|nicsell|domainmarket|parking|undeveloped|atom\.com|namecheap|register\.it/i;
const risolti = new Map();
function esiste(dominio) {
  if (!risolti.has(dominio)) risolti.set(dominio, (async () => {
    for (const h of [dominio, "www." + dominio]) {
      try { if ((await dns.resolve4(h)).length) return h; } catch (e) { if (e.code === "ENOTFOUND") return null; /* il dominio non esiste, inutile provare www */ }
    }
    return null;
  })());
  return risolti.get(dominio);
}

const pagine = new Map();
let pazienza = 1; // al secondo tentativo si aspetta di più
function pagina(host) {
  if (!pagine.has(host)) pagine.set(host, (async () => {
    for (const url of [`https://${host}/`, `http://${host}/`]) {
      try {
        const si = await permesso(url, 4000 * pazienza);
        if (si === null) { // non risponde nemmeno a robots.txt: resta da provare solo la porta senza https
          if (url.startsWith("https") && await risponde(host, 80)) continue;
          return { muta: true };
        }
        if (!si) return { vietata: true };
        const r = await scarica(url, { timeout: 7000 * pazienza, massimo: 1.5e6 });
        if (r.ok && /html/i.test(r.tipo || "html")) return r;
      } catch (e) { if (eRete(e)) return { muta: true }; /* altrimenti si prova senza https */ }
    }
    return null;
  })());
  return pagine.get(host);
}

function riconosci(az, r, nomi) {
  const titolo = decodifica((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(r.testo) || [])[1] || "").replace(/\s+/g, " ").trim();
  const testo = testoDaHtml(r.testo);
  if (/websitecreator|default-page/.test(r.url)) return null;
  const host = new URL(r.url).host.replace(/^www\./, "");
  if (VENDITA.test(host)) return null;
  if (testo.length < 3000 && PARCHEGGIO.test(titolo + " " + testo.slice(0, 1500))) return null;
  const t = " " + normale(titolo + " " + testo) + " ", attaccato = t.replace(/ /g, "");
  const nome = [nomi.intero, nomi.breve].filter((n) => n.length >= 3).some((n) => t.includes(` ${n} `) || (n.length >= 7 && attaccato.includes(n.replace(/ /g, ""))));
  if (!nome) return null;
  const cifre = az.uid.replace(/\D/g, "");
  const posto = (cifre.length === 9 && r.testo.replace(/[.\s-]/g, "").includes(cifre)) || (az.cap && new RegExp(`\\b${az.cap}\\b`).test(testo)) || (az.comune && t.includes(` ${normale(az.comune.replace(/\s*\(.*$/, ""))} `));
  // Un indirizzo che rimanda a un sito con un altro nome vale solo se il posto coincide
  const suoNome = [nomi.intero, nomi.breve].some((n) => n.split(" ").some((p) => p.length >= 3 && host.replace(/[^a-z0-9]/g, "").includes(p)));
  if (!posto && !suoNome) return null;
  if (!posto && ADULTI.test(testo.slice(0, 5000))) return null; // un locale con lo stesso nome, da un'altra parte
  const svizzera = host.endsWith(".ch") || host.endsWith(".swiss") || /\+41|0041|\b(?:svizzera|schweiz|suisse|switzerland|swiss|ticino|lugano)\b/i.test(testo);
  const meta = /<meta[^>]+(?:name|property)=["'](?:og:)?description["'][^>]*>/i.exec(r.testo);
  const descr = meta ? decodifica((/content=(?:"([^"]*)"|'([^']*)')/i.exec(meta[0]) || []).slice(1).find(Boolean) || "") : "";
  return { posto: !!posto, svizzera, titolo, descrizione: (descr || titolo).replace(/\s+/g, " ").trim().slice(0, 300) };
}

async function esamina(az) {
  const nomi = nucleo(az.nome);
  let scelto = null;
  const host = [];
  if (az.sito) host.push(new URL(az.sito).host);
  else for (const d of indirizzi(nomi)) { const h = await esiste(d); if (h && !host.some((x) => x.replace(/^www\./, "") === d)) host.push(h); }
  let vietata = false, muta = false;
  for (const h of host.slice(0, 4)) {
    const r = await pagina(h);
    if (!r) continue;
    if (r.muta) { muta = true; continue; }
    if (r.vietata) { vietata = true; continue; }
    const ok = az.sito ? riconosci(az, r, nomi) || { posto: false, svizzera: true, descrizione: "" } : riconosci(az, r, nomi);
    if (!ok) continue;
    // Il recapito spesso sta solo nella pagina dei contatti: una lettura in più
    if (!ok.posto) {
      const c = collegamenti(r.testo, r.url).find((l) => /contatt|contact|kontakt|impressum/i.test(l.testo + " " + l.url) && new URL(l.url).host.replace(/^www\./, "") === new URL(r.url).host.replace(/^www\./, ""));
      if (c) { try { const rc = await scarica(c.url, { timeout: 8000, massimo: 1e6 }); if (rc.ok && riconosci(az, { ...rc, testo: rc.testo + " " + az.nome }, nomi)?.posto) ok.posto = true; } catch { /* resta probabile */ } }
    }
    const forza = (o) => (o.posto ? 2 : o.svizzera ? 1 : 0);
    if (!scelto || forza(ok) > forza(scelto.ok)) scelto = { r, ok };
    if (ok.posto) break;
  }
  az.controllato_il = oggi();
  if (!scelto) { az.stato_sito = vietata ? "lettura automatica non permessa" : muta ? "non raggiunto" : "non trovato"; az.stato_carriere = "da cercare a mano"; return; }
  const { r, ok } = scelto;
  az.sito = new URL(r.url).origin + "/";
  az.stato_sito = ok.posto ? "confermato" : ok.svizzera ? "probabile" : "dubbio";
  az.descrizione_sito = ok.descrizione;
  if (az.stato_sito === "dubbio") { az.carriere = ""; az.stato_carriere = "da verificare prima il sito"; return; }
  let link = linkCarriere(r.testo, r.url);
  if (!link) { // la mappa del sito, una lettura sola
    try {
      const m = await scarica(new URL("/sitemap.xml", r.url).href, { timeout: 7000, massimo: 2e6 });
      if (m.ok) link = [...m.testo.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((x) => decodifica(x[1])).filter((u) => { try { return INDIRIZZO.test(new URL(u).pathname); } catch { return false; } }).sort((x, y) => x.length - y.length)[0] || null;
    } catch { /* nessuna mappa */ }
  }
  az.carriere = link || "";
  az.stato_carriere = link ? "trovata" : "nessuna sul sito";
}

(async () => {
  const a = argomenti();
  const file = path.join(path.resolve(a.cartella || "."), "ricerche", "dati", "censimento.csv");
  const { righe, completo } = leggiCensimento(path.dirname(file));
  if (!completo) { console.error("Manca ricerche/dati/censimento.csv: crealo con censimento.js. I siti già trovati si riprendono da siti.csv."); process.exit(1); }
  const colonne = require("fs").readFileSync(file, "utf8").replace(/^\ufeff/, "").split(/\r?\n/)[0].split(";");
  const elenco = (x) => (x ? String(x).split(",").map((s) => normale(s)) : null);
  const settori = elenco(a.settori), comuni = elenco(a.comuni);
  // Anche "veicoli" e "solo recapito" si controllano: tra loro si nascondono sedi di gruppi veri
  const tipi = elenco(a.tipi) || ["operativa", "associazione", "solo recapito c o", "veicolo"];
  const scelte = a.preselezione && !a.tipi; // le ha già scelte preseleziona.js, ditte individuali comprese: qui non se ne scarta nessuna, o la ricerca non si chiude mai
  const ordine = (r) => tipi.indexOf(normale(r.tipo));
  const grande = (r) => (["SA", "Ente di diritto pubblico", "Fondazione", "Cooperativa", "Succursale svizzera", "Succursale estera"].includes(r.forma) ? 1 : 0); // prima le forme che di solito assumono
  let coda = righe.filter((r) => (scelte || tipi.includes(normale(r.tipo))) && r.stato_carriere !== "aggiunta a mano" && r.settore !== "Previdenza e fondi" && (!settori || settori.includes(normale(r.settore))) && (!comuni || comuni.includes(normale(r.comune))) && (a.rifai || !r.controllato_il || daRiprovare(r) || (["non raggiunto", "errore di lettura"].includes(r.stato_sito) && r.controllato_il < oggi())))
    .sort((x, y) => ordine(x) - ordine(y) || grande(y) - grande(x));
  if (a.preselezione) {
    const pre = leggiCsv(path.join(path.dirname(file), "preselezione.csv")), posto = new Map((a.affini ? inOrdine(pre) : pre).slice(0, +a.primi || Infinity).map((r, i) => [r.uid, i]));
    coda = coda.filter((r) => posto.has(r.uid)).sort((x, y) => posto.get(x.uid) - posto.get(y.uid));
  }
  const totale = coda.length;
  if (a.limite) coda = coda.slice(0, +a.limite);
  const fine = +a.minuti ? Date.now() + a.minuti * 60000 : Infinity;
  console.log(`Da controllare: ${totale}. In questo giro: fino a ${coda.length}${a.minuti ? `, al massimo ${a.minuti} minuti` : ""}.`);
  let fatte = 0, ultimo = Date.now();
  const insieme = imposta(a.insieme);
  // I due file si salvano ognuno per conto suo: se uno è aperto in Excel, il lavoro fatto resta nell'altro e la lettura va avanti
  const salva = (ultima) => { for (const f of [() => salvaSiti(path.dirname(file), righe), () => scriviCsv(file, righe, colonne)]) try { f(); } catch (e) { if (e.code !== "APERTO") throw e; console.warn(e.message + (ultima ? " Poi rilancia." : " Intanto continuo.")); } };
  const una = async (az, tempo) => {
    if (Date.now() > fine) return;
    try { await entro(tempo, esamina(az)); } catch { az.controllato_il = oggi(); az.stato_sito = "errore di lettura"; az.stato_carriere = "da cercare a mano"; }
    if (pazienza > 1 && daRiprovare(az)) az.stato_carriere = RIPROVATO;
    if (!daRiprovare(az)) fatte++; // chi non ha risposto non è ancora fatto
    if (Date.now() - ultimo > 20000) { ultimo = Date.now(); salva(); console.log(`  ${fatte} controllate...`); }
  };
  await inParallelo(coda.filter((r) => !daRiprovare(r)), insieme * 2, (az) => una(az, 60000));
  // Con molte letture insieme qualche sito tace per il traffico, non perché è spento: alla fine si riprovano tutti, con meno fretta
  const mute = coda.filter(daRiprovare);
  if (mute.length && Date.now() < fine) {
    console.log(`Secondo tentativo per ${mute.length} siti che non hanno risposto.`);
    pazienza = 2; for (const [h, p] of pagine) if ((await p)?.muta) pagine.delete(h);
    await inParallelo(mute, insieme, (az) => una(az, 150000));
  }
  salva(true);
  const viste = coda.filter((r) => r.controllato_il);
  const n = (f) => viste.filter(f).length;
  console.log(`Controllate ${fatte}. Siti confermati ${n((r) => r.stato_sito === "confermato")}, probabili ${n((r) => r.stato_sito === "probabile")}, dubbi ${n((r) => r.stato_sito === "dubbio")}, non raggiunti ${n((r) => r.stato_sito === "non raggiunto")}, non trovati ${n((r) => r.stato_sito === "non trovato")}. Pagine carriere trovate: ${n((r) => r.carriere)}.`);
  if (totale > fatte) console.log(`Ne restano ${totale - fatte}: rilancia lo stesso comando per continuare.`);
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
