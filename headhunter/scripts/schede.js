// Prepara in ricerche/dati/aziende.json le schede delle aziende scelte, con i soli dati oggettivi già noti:
// nome, luogo, settore, attività, sito, pagina "lavora con noi". I voti restano da dare, persona per persona (punteggi.md).
// Uso: node schede.js --aziende "Nome uno; CHE123456789; Nome tre" [--cartella <spazio>]
// Non tocca le schede che ci sono già.
const path = require("path");
const { argomenti, leggiCsv, leggiJson, normale, scriviJson } = require("./lib/comune");

const a = argomenti();
if (!a.aziende || a.aziende === true) { console.error('Indica le aziende, es.: node schede.js --aziende "Rossi SA; CHE123456789"'); process.exit(1); }
const dati = path.join(path.resolve(a.cartella || "."), "ricerche", "dati"), file = path.join(dati, "aziende.json");
const righe = leggiCsv(path.join(dati, "censimento.csv")).filter((r) => !["in liquidazione", "uscita dal registro"].includes(r.tipo));
const archivio = leggiJson(file, { aziende: [] });
const presenti = new Set(archivio.aziende.flatMap((x) => [x.nome, ...(x.altri_nomi || [])]).map(normale));
const forma = (s) => normale(s.replace(/,.*$/, "")).replace(/\b(?:sa|ag|sagl|gmbh|ltd|sarl)\b/g, " ").replace(/\s+/g, " ").trim();
let nuove = 0;
for (const chiesta of a.aziende.split(";").map((s) => s.trim()).filter(Boolean)) {
  const uid = chiesta.replace(/[^a-z0-9]/gi, "").toUpperCase();
  const trovate = righe.filter((r) => (r.uid && r.uid === uid) || normale(r.nome) === normale(chiesta));
  const simili = trovate.length ? trovate : righe.filter((r) => forma(r.nome) === forma(chiesta));
  const r = simili.sort((x, y) => !!y.carriere - !!x.carriere || !!y.sito - !!x.sito)[0];
  if (!r) { console.warn(`Non trovata nel censimento: ${chiesta}. Aggiungila a mano in aziende.json.`); continue; }
  if (presenti.has(normale(r.nome))) { console.log(`Già presente: ${r.nome}`); continue; }
  presenti.add(normale(r.nome));
  const sicura = r.stato_sito !== "probabile";
  archivio.aziende.push({
    nome: r.nome, luogo: r.comune, settore: r.settore, sito: r.sito || "", carriere: r.carriere || "", cosa_fa: r.attivita, ruoli: [], aggiornato: "",
    voti: r.carriere ? { canale: { voto: 10, certezza: sicura ? "verificato" : "stima", prova: "ha una pagina \"lavora con noi\"", fonte: r.carriere } } : {},
  });
  nuove++;
}
scriviJson(file, archivio);
console.log(`${nuove} schede nuove in ${file}. Mancano i voti: finché non ci sono, il punteggio sta vicino a 50 e non dice niente.`);
