// Le candidature già inviate, lette dal registro Excel: un annuncio per cui ci si è già candidati non deve tornare come nuovo.
// Un .xlsx è uno zip di file XML: per leggerne una tabella bastano le funzioni di Node, senza installare niente.
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const { decodifica, normale } = require("./comune");

function apriZip(file) {
  const b = fs.readFileSync(file), out = {};
  let fine = b.length - 22; while (fine >= 0 && b.readUInt32LE(fine) !== 0x06054b50) fine--;
  if (fine < 0) throw new Error("non è un file Excel");
  for (let i = 0, p = b.readUInt32LE(fine + 16); i < b.readUInt16LE(fine + 10); i++) {
    const [come, quanti, nome, extra, nota, dove] = [b.readUInt16LE(p + 10), b.readUInt32LE(p + 20), b.readUInt16LE(p + 28), b.readUInt16LE(p + 30), b.readUInt16LE(p + 32), b.readUInt32LE(p + 42)];
    const da = dove + 30 + b.readUInt16LE(dove + 26) + b.readUInt16LE(dove + 28), pezzo = b.subarray(da, da + quanti);
    out[b.toString("utf8", p + 46, p + 46 + nome)] = () => (come ? zlib.inflateRawSync(pezzo) : pezzo).toString("utf8");
    p += 46 + nome + extra + nota;
  }
  return out;
}
const testi = (x) => decodifica([...x.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(""));

function tabella(file, foglio) {
  const z = apriZip(file), leggi = (n) => (z[n] ? z[n]() : ""), libro = leggi("xl/workbook.xml");
  const fogli = [...libro.matchAll(/<sheet\s[^>]*>/g)].map((m) => ({ nome: decodifica(/name="([^"]*)"/.exec(m[0])?.[1] || ""), id: /r:id="([^"]*)"/.exec(m[0])?.[1] }));
  const scelto = fogli.find((f) => normale(f.nome) === normale(foglio)) || fogli[0];
  const legame = [...leggi("xl/_rels/workbook.xml.rels").matchAll(/<Relationship\s[^>]*>/g)].map((m) => m[0]).find((r) => r.includes(`Id="${scelto?.id}"`)) || "";
  const dove = /Target="\/?(?:xl\/)?([^"]*)"/.exec(legame)?.[1]; if (!dove) throw new Error("foglio non trovato");
  const comuni = [...leggi("xl/sharedStrings.xml").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => testi(m[1]));
  return [...leggi("xl/" + dove).matchAll(/<row\s[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)].map((r) => {
    const riga = {};
    for (const c of (r[1] || "").matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const col = /r="([A-Z]+)/.exec(c[1])?.[1], tipo = /\bt="(\w+)"/.exec(c[1])?.[1], v = /<v>([\s\S]*?)<\/v>/.exec(c[2] || "")?.[1];
      const testo = tipo === "inlineStr" ? testi(c[2] || "") : tipo === "s" ? comuni[+v] : decodifica(v || "");
      if (col && testo) riga[col] = testo.trim();
    }
    return riga;
  });
}

const data = (v) => { const n = +v; if (n > 20000) { const d = new Date(Math.round((n - 25569) * 864e5)); return `${d.getUTCDate()}.${d.getUTCMonth() + 1}.${d.getUTCFullYear()}`; } return String(v || "").trim(); };
const VUOTE = new Set("sa ag sagl gmbh ltd srl spa sarl inc group gruppo the e ed di del della dei il la lo i le per un una con al and for of und fur der die das de et du des en in im m w d f h x mfd cliente tramite svizzera schweiz suisse switzerland ref rif".split(" "));
const parole = (s) => new Set(normale(String(s || "").replace(/\([^)]*\)/g, " ")).split(" ").filter((p) => p && !VUOTE.has(p) && !/^\d+$/.test(p)));
const ditta = (s) => new Set(normale(s).split(" ").filter((p) => p && !VUOTE.has(p)));
const comuni = (a, b) => [...a].filter((x) => b.has(x)).length;
const simili = (a, b) => { const c = comuni(a, b); return c ? c / (a.size + b.size - c) : 0; };

// Le righe davvero inviate: con una data, oppure con un esito che la presuppone. "Pronta da inviare" non conta
function leggiRegistro(ricerche, nome = "Registro_candidature.xlsx") {
  const file = path.join(ricerche, nome); if (!fs.existsSync(file)) return [];
  let t; try { t = tabella(file, "Candidature"); } catch (e) { return Object.assign([], { errore: `${nome} non si legge (${e.message}): non so quali candidature sono già partite` }); }
  const testa = t.shift() || {}, col = (re) => Object.keys(testa).find((k) => re.test(normale(testa[k])));
  const C = { data: col(/^data$/), azienda: col(/^azienda/), posto: col(/^posto|^ruolo/), esito: col(/^esito|^stato/), note: col(/^note/) };
  if (!C.azienda || !C.posto) return Object.assign([], { errore: `${nome}: mancano le colonne "Azienda" e "Posto"` });
  return t.map((r) => ({ data: data(r[C.data]), azienda: r[C.azienda] || "", posto: r[C.posto] || "", esito: r[C.esito] || "", note: r[C.note] || "" }))
    .filter((r) => r.azienda && r.posto && !/da inviare/i.test(r.esito) && (r.data || r.esito))
    .map((r) => ({ ...r, ditta: ditta(r.azienda), titolo: parole(r.posto), stato: `inviata ${r.data ? "il " + r.data : "(data da completare)"}${/^(?:|inviata|in attesa)$/i.test(r.esito) ? "" : ", " + r.esito.toLowerCase()}` }));
}

// certa: è la stessa candidatura. forse: stessa azienda e posto simile, oppure è passato più di un anno: lo guarda una persona
function giaInviata(annuncio, registro) {
  const d = ditta(annuncio.azienda), t = parole(annuncio.titolo), link = String(annuncio.link || "").replace(/^https?:\/\/(?:www\.)?|[?#].*$|\/$/g, "");
  const stessa = registro.map((r) => ({ r, s: link.includes("/") && link.length > 25 && r.note.includes(link) ? 1 : comuni(d, r.ditta) ? simili(t, r.titolo) : 0 })).filter((x) => x.s >= 0.4).sort((a, b) => b.s - a.s)[0];
  if (!stessa) return null;
  const [g, m, a] = stessa.r.data.split(".").map(Number), vecchia = a && Date.now() - Date.UTC(a, m - 1, g) > 365 * 864e5;
  return { ...stessa.r, certa: stessa.s >= 0.7 && !vecchia };
}
module.exports = { giaInviata, leggiRegistro };
