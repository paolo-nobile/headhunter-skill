// Il giro sulle pagine "lavora con noi": legge gli annunci di ogni azienda e segnala solo le novità.
// Uso: node giro_carriere.js [--cartella <spazio>] [--minuti N] [--insieme 8] [--solo-valutate]. Senza --minuti legge tutte le pagine.
// Di solito lo chiama ricerca.js, che conta anche i portali e gli annunci ancora da guardare.
// Aziende: quelle con un link "carriere" in ricerche/dati/aziende.json e tra i siti trovati (censimento.csv, o siti.csv dove il primo non c'è)
// Filtri:  ricerche/dati/ricerca.json   Memoria: ricerche/dati/carriere_stato.json
// Scrive ricerche/annunci/AAAA-MM-GG_carriere.md (poi _carriere-2.md se si rifà nello stesso giorno). Solo lettura: nessun modulo, nessun login, nessuna candidatura.
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { argomenti, entro, imposta, inParallelo, leggiCensimento, leggiJson, normale, oggi, permesso, protocolloVecchio, scriviJson } = require("./lib/comune");
const { leggiCarriere, sistema } = require("./lib/carriere");
const { ALTRI_NOMI, dalLink } = require("./lib/luoghi");
const zona = require("./lib/zona");
const { paroleTitolo } = require("./lib/avanzamento");

// Città che, se compaiono nel titolo, dicono che il posto è altrove (salvo che siano tra i "luoghi" cercati)
const ALTROVE = ["zurich", "zuerich", "zurigo", "bern", "berna", "berne", "basel", "basilea", "bale", "genf", "geneva", "geneve", "ginevra", "lausanne", "losanna", "luzern", "lucerna", "st gallen", "san gallo", "winterthur", "zug", "zugo", "chur", "coira", "fribourg", "friburgo", "neuchatel", "milano", "milan", "roma", "torino", "paris", "parigi", "london", "londra", "berlin", "berlino", "munchen", "monaco di baviera", "frankfurt", "madrid", "barcelona", "barcellona", "amsterdam", "vienna", "wien", "singapore", "dubai", "new york", "hong kong", "shanghai", "tokyo"];
const elenco = (x) => (x || []).map(normale).filter(Boolean);
// Le parole corte (es. "crm", "seo") devono essere parole intere; le altre bastano come inizio di parola
const contiene = (testo, parole) => parole.some((p) => ` ${testo} `.includes(p.length <= 4 ? ` ${p} ` : ` ${p}`));

// giro: il nome della ricerca in corso, per riprendere da dove si era; avanza(lette, totale) e trovato(annuncio) servono a ricerca.js.
// guardata(url, dal): qualcuno ha aperto quella pagina da quando ha il testo di adesso?
async function giroCarriere(a, { giro = "", Z = null, avanza = () => {}, trovato = () => {}, guardata = () => true } = {}) {
  const base = path.join(path.resolve(a.cartella || "."), "ricerche"), dati = path.join(base, "dati");
  const filtri = leggiJson(path.join(dati, "ricerca.json"), {});
  const stato = leggiJson(path.join(dati, "carriere_stato.json"), {});
  const az = leggiJson(path.join(dati, "aziende.json"), []), valutate = Array.isArray(az) ? az : az.aziende || [];
  const censimento = leggiCensimento(dati).righe;
  const ruoli = paroleTitolo(filtri), escluse = elenco(filtri.parole_escluse), settoriEsclusi = elenco(filtri.settori_esclusi);
  const distanze = leggiJson(path.join(dati, "distanze.json"), null);
  Z = Z || zona(filtri, distanze, filtri.solo_luoghi ? [] : [...new Set(censimento.map((r) => r.comune))]);
  const comuni = censimento.map((r) => normale(r.comune.replace(/\s*\(.*$/, "")));
  const scelti = new Set([...elenco(filtri.luoghi), ...comuni]);
  // Chi cerca a Bern vuole anche gli annunci che scrivono Berna o Berne
  const citta = new Set(Object.entries(ALTRI_NOMI).filter((x) => x.some((n) => scelti.has(n))).map(([, vero]) => vero));
  for (const [altro, vero] of Object.entries(ALTRI_NOMI)) if (citta.has(vero)) scelti.add(altro).add(vero);
  const luoghi = [...scelti].filter((l) => l.length > 2);
  const altrove = [...ALTROVE, ...elenco(filtri.luoghi_esclusi)].filter((c) => !luoghi.includes(c));
  if (!ruoli.length) console.warn('Attenzione: in ricerca.json mancano le famiglie di ruoli, quindi nessun annuncio risulterà "in linea".');

  // Prima le aziende valutate, poi il resto del territorio; ogni pagina una volta sola
  const pagine = new Map();
  const aggiungi = (r, valutata) => {
    if (!/^https?:\/\//.test(r.carriere || "")) return;
    const k = r.carriere.replace(/#.*$/, "").replace(/\/$/, "");
    if (!pagine.has(k)) pagine.set(k, { url: r.carriere, nome: r.nome, sede: r.luogo || r.comune || "", valutata });
  };
  valutate.forEach((r) => aggiungi(r, true));
  if (!a["solo-valutate"]) {
    censimento
      .filter((r) => !["in liquidazione", "uscita dal registro"].includes(r.tipo) && r.stato_sito !== "dubbio" && !settoriEsclusi.includes(normale(r.settore)))
      .forEach((r) => aggiungi(r, false));
  }

  const giorno = oggi(), fine = +a.minuti ? Date.now() + a.minuti * 60000 : Infinity, file = path.join(dati, "carriere_stato.json");
  const esito = { linea: [], altri: [], spariti: [], cambiate: [], browser: [], errori: [], vietate: [] };
  let lette = 0, gia = 0, totAnnunci = 0, prime = 0, fuori = 0, rimaste = 0, salvato = Date.now();
  console.log(`Pagine da leggere: ${pagine.size}`);

  // Un luogo che non si riconosce ("Remote job", "Svizzera", una frazione) resta da guardare: esce solo chi è fuori di sicuro
  const fuoriZona = (j, luogo) => { const t = normale(j.titolo); return contiene(t, luoghi) ? false : luogo ? Z.dentro({ luogo }) === false : contiene(t, altrove); };
  const consegna = (p, j) => {
    const luogo = j.luogo || dalLink(j.link, distanze);
    if (!fuoriZona(j, luogo)) trovato({ titolo: j.titolo, azienda: p.nome, luogo: luogo || p.sede, ...(!luogo && p.sede && { sede: true }), link: j.link, data: j.data || "" });
  };
  // Zero titoli riconosciuti non vuol dire zero annunci: finché nessuno l'ha aperta, la pagina resta da guardare anche se non cambia
  const muta = (k, p) => { const v = stato[k]; if (!v?.impronta || v.aprire || guardata(p.url, v.segnata || "")) return; esito.cambiate.push({ ...p }); v.aprire = "cambiate"; };
  const leggiUna = async ([k, p], ultima) => {
    if (giro && stato[k]?.giro === giro) { // letta prima di un'interruzione: gli annunci si riconsegnano, chi li riceve toglie i doppioni
      muta(k, p);
      if (stato[k].aprire !== "vietate") gia++; if (stato[k].aprire && !esito[stato[k].aprire].some((x) => x.url === p.url)) esito[stato[k].aprire].push({ ...p, ...(stato[k].motivo && { errore: stato[k].motivo }) });
      for (const j of Object.values(stato[k].annunci || {})) consegna(p, j);
      return;
    }
    if (Date.now() > fine) { rimaste++; return; }
    try {
      const si = sistema(p.url) ? true : await permesso(p.url);
      if (si === null) throw new Error("il sito non risponde");
      if (!si) { esito.vietate.push(p); stato[k] = { ...stato[k], nome: p.nome, annunci: stato[k]?.annunci || {}, giro, aprire: "vietate" }; return; }
      const r = await entro(240000, leggiCarriere(p.url));
      lette++;
      const prima = stato[k], nuovo = { nome: p.nome, ultimo: giorno, ...(giro && { giro }), come: r.come, annunci: {} };
      if (!prima) prime++;
      for (const j of r.annunci) {
        const t = normale(j.titolo), l = normale(j.luogo), id = `${t}|${l}`;
        if (!t || nuovo.annunci[id]) continue;
        const visto = prima?.annunci?.[id];
        nuovo.annunci[id] = { titolo: j.titolo.slice(0, 160), luogo: j.luogo || "", link: j.link, dal: visto?.dal || giorno };
        totAnnunci++;
        const luogo = j.luogo || dalLink(j.link, distanze), inZona = contiene(normale(luogo), luoghi) || contiene(t, luoghi);
        consegna(p, { ...nuovo.annunci[id], data: String(j.data || "").slice(0, 10) });
        if (visto) continue;
        if (fuoriZona(j, luogo)) { fuori++; continue; }
        const voce = { ...p, ...nuovo.annunci[id], data: String(j.data || "").slice(0, 10), incerto: !inZona };
        (contiene(t, ruoli) && !contiene(t, escluse) ? esito.linea : esito.altri).push(voce);
      }
      if (r.annunci.parziale) { esito.browser.push({ ...p, errore: r.annunci.parziale }); nuovo.aprire = "browser"; nuovo.motivo = r.annunci.parziale; }
      else for (const [id, v] of Object.entries(prima?.annunci || {})) {
        if (!nuovo.annunci[id] && contiene(normale(v.titolo), ruoli) && (!v.luogo || contiene(normale(v.luogo), luoghi))) esito.spariti.push({ ...p, ...v });
      }
      // Nessun titolo riconosciuto: si confronta il testo. Se cambia, la pagina va letta.
      if (r.daBrowser) { esito.browser.push(p); nuovo.aprire = "browser"; }
      else if (!r.annunci.length && r.testo) {
        nuovo.impronta = crypto.createHash("sha1").update(r.testo.replace(/\d+/g, "")).digest("hex").slice(0, 12);
        nuovo.segnata = prima?.impronta === nuovo.impronta ? prima.segnata || "" : giro;
        if (prima?.impronta !== nuovo.impronta) { esito.cambiate.push({ ...p, prima: !prima }); nuovo.aprire = "cambiate"; }
      }
      stato[k] = nuovo;
      muta(k, p);
    } catch (e) { if (ultima) esito.errori.push({ ...p, errore: String(e.message).slice(0, 80) }); else ritenta.push([k, p]); }
    avanza(lette + gia + esito.vietate.length + esito.errori.length, pagine.size);
    if (Date.now() - salvato > 20000) { salvato = Date.now(); scriviJson(file, stato); }
  };
  // Un sito che non risponde si riprova una volta alla fine, quando la rete è più libera
  const ritenta = [], insieme = imposta(a.insieme || 8);
  await inParallelo([...pagine], insieme, (x) => leggiUna(x, false));
  await inParallelo(ritenta, insieme, (x) => leggiUna(x, true));
  scriviJson(file, stato);

  // ---------- rapporto ----------
  for (const v of Object.values(esito)) v.sort((x, y) => (y.valutata ? 1 : 0) - (x.valutata ? 1 : 0) || x.nome.localeCompare(y.nome));
  const pulito = (s) => String(s ?? "").replace(/[|\r\n[\]]+/g, " ").replace(/\s+/g, " ").trim();
  const stella = (x) => (x.valutata ? "★ " : "");
  const riga = (x) => `| ${stella(x)}${pulito(x.nome)} | [${pulito(x.titolo)}](${x.link}) | ${pulito(x.luogo) || (x.incerto ? `da verificare (sede: ${pulito(x.sede)})` : "")} | ${x.data || ""} |`;
  const tabella = (l) => ["| Azienda | Ruolo | Luogo | Pubblicato |", "|---|---|---|---|", ...l.map(riga)].join("\n");
  const lista = (l, max = 60) => (l.length ? l.slice(0, max).map((x) => `- ${stella(x)}[${pulito(x.nome)}](${x.url})${x.errore ? ` – ${pulito(x.errore)}` : ""}`).join("\n") + (l.length > max ? `\n- ... e altre ${l.length - max}` : "") : "Nessuna.");
  const MASSIMO = 150;
  const md = [
    `# Pagine carriere – ${giorno}`, "",
    `Lette **${lette}** pagine su ${pagine.size}, con ${totAnnunci} annunci. ${prime ? `Per ${prime} è la prima lettura, quindi i loro annunci risultano tutti nuovi. ` : ""}★ = azienda già valutata.`, "",
    `## Nuovi e in linea (${esito.linea.length})`, "", "Titolo compatibile con le parole di `ricerca.json`. **Vanno aperti e letti per intero prima di dare un punteggio.**", "",
    esito.linea.length ? tabella(esito.linea) : "Nessuno.", "",
    `## Spariti dall'ultimo giro (${esito.spariti.length})`, "", esito.spariti.length ? tabella(esito.spariti) : "Nessuno.", "",
    `## Pagine cambiate, da leggere (${esito.cambiate.length})`, "", "Lo script non riconosce i titoli: apri quelle con la stella, le altre a campione.", "", lista(esito.cambiate), "",
    `## Da aprire nel browser (${esito.browser.length})`, "", "Pagine che si compongono solo nel browser, o di cui lo script vede solo una parte.", "", lista(esito.browser), "",
    `## Altri ruoli nuovi in zona (${esito.altri.length})`, "", esito.altri.length ? tabella(esito.altri.slice(0, MASSIMO)) + (esito.altri.length > MASSIMO ? `\n\n... e altri ${esito.altri.length - MASSIMO}, in \`dati/carriere_stato.json\`.` : "") : "Nessuno.", "",
    "## Copertura", "",
    `- Annunci nuovi fuori zona, ignorati: ${fuori}`, `- Pagine non lette per tempo: ${rimaste}`, "",
    `**Lettura automatica non permessa dal sito, da aprire a mano (${esito.vietate.length})**`, "", lista(esito.vietate, 30), "",
    `**Errori (${esito.errori.length})**`, "", lista(esito.errori, 30),
  ].join("\n");
  fs.mkdirSync(path.join(base, "annunci"), { recursive: true });
  // Un secondo giro nello stesso giorno non deve cancellare le novità trovate dal primo
  let uscita = path.join(base, "annunci", `${giorno}_carriere.md`);
  for (let i = 2; fs.existsSync(uscita); i++) uscita = path.join(base, "annunci", `${giorno}_carriere-${i}.md`);
  fs.writeFileSync(uscita, md + "\n");
  console.log(`Lette ${lette} pagine, ${totAnnunci} annunci. Nuovi in linea: ${esito.linea.length}; altri in zona: ${esito.altri.length}; fuori zona: ${fuori}; spariti: ${esito.spariti.length}; pagine cambiate: ${esito.cambiate.length}; da browser: ${esito.browser.length}; errori: ${esito.errori.length}; non permesse: ${esito.vietate.length}; non lette: ${rimaste}.`);
  console.log(`Scritto ${uscita}`);
  return { totale: pagine.size, lette: pagine.size - rimaste, esito };
}

module.exports = { giroCarriere };
if (require.main === module) (async (a) => { const vecchio = protocolloVecchio(a.cartella || "."); if (vecchio) throw new Error(vecchio); await giroCarriere(a); })(argomenti()).then(() => process.exit(0), (e) => { console.error(e.message); process.exit(1); });
