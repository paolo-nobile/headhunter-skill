// Calcola i punteggi da 1 a 100 di aziende e annunci e crea le due viste.
// Uso: node punteggi.js [--cartella <spazio di lavoro>]
// Legge  ricerche/dati/{criteri,aziende,annunci}.json e, se ci sono, censimento.csv o siti.csv, distanze.json (per lo slider dei minuti di viaggio) e i file di ricerca.js
// Scrive ricerche/Cruscotto.html (da aprire nel browser) e ricerche/Classifica.md (per le sessioni e per Git)
const fs = require("fs");
const path = require("path");
const { argomenti, leggiCensimento, leggiJson, normale, oggi, protocolloVecchio, salvaSiti } = require("./lib/comune");
const { controllaCriteri, valuta } = require("./lib/calcolo");
const cruscotto = require("./lib/cruscotto");
const { conMinuti, misuratore } = require("./lib/luoghi");
const A = require("./lib/avanzamento");
const { giaInviata, leggiRegistro } = require("./lib/registro");

const a = argomenti();
const spazio = path.resolve(a.cartella || ".");
const base = path.join(spazio, "ricerche");
const dati = path.join(base, "dati");

let criteri, aziende, annunci, distanze;
try {
  // Senza criteri propri si parte da quelli predefiniti, copiati nello spazio: così la persona può cambiarne i pesi
  const mio = path.join(dati, "criteri.json"), base0 = path.join(__dirname, "..", "assets", "spazio", "ricerche", "dati", "criteri.json");
  if (!fs.existsSync(mio)) { fs.mkdirSync(dati, { recursive: true }); fs.copyFileSync(base0, mio); }
  criteri = leggiJson(mio);
  controllaCriteri(criteri);
  const lista = (nome) => { const x = leggiJson(path.join(dati, nome + ".json"), []); return Array.isArray(x) ? x : x[nome] || []; };
  aziende = lista("aziende");
  annunci = lista("annunci");
  distanze = leggiJson(path.join(dati, "distanze.json"), null);
} catch (e) {
  console.error("Dati non leggibili: " + e.message);
  process.exit(1);
}

const perPunteggio = (x, y) => y.punteggio - x.punteggio || y.affidabilita - x.affidabilita;
const az = aziende.map((x) => valuta(x, criteri.aziende));
const mappa = new Map(az.flatMap((x) => [x.nome, ...(x.altri_nomi || [])].map((n) => [normale(n), x])));
const an = annunci.map((x) => valuta(x, criteri.annunci, { aziende: mappa })).sort(perPunteggio);
az.sort(perPunteggio);
// I minuti di viaggio filtrano e ordinano, ma non toccano il punteggio: quanto pesa la sede lo dice già il suo criterio
const misura = misuratore(distanze);
if (misura) for (const x of [...az, ...an]) x.minuti = misura(x.luogo);

const { righe: censimento, completo } = leggiCensimento(dati);
if (completo) salvaSiti(dati, censimento);

// Le candidature già partite le dice il registro, non chi compila annunci.json
const registro = leggiRegistro(base);
if (registro.errore) console.warn("Attenzione: " + registro.errore);
for (const x of an) {
  const r = giaInviata(x, registro); if (!r) continue;
  if (!r.certa) { x.avvisi.push(`${x.titolo}, ${x.azienda}: nel registro c'è una candidatura simile (${r.posto}, ${r.stato}). Controlla che non sia la stessa`); continue; }
  if (!/^inviat/i.test(x.stato || "")) x.avvisi.push(`${x.titolo}, ${x.azienda}: in annunci.json è "${x.stato || "senza stato"}", ma il registro dice "${r.stato}". Vale il registro`);
  x.stato = r.stato;
}

// CV e lettera già pronti: percorsi dallo spazio di lavoro, solo PDF o Word che esistono davvero
for (const x of an) {
  const pronti = {};
  for (const k of ["cv", "lettera"]) {
    const f = x.documenti && x.documenti[k];
    if (!f) continue;
    const p = path.resolve(spazio, String(f));
    if (p.startsWith(spazio + path.sep) && /\.(pdf|docx)$/i.test(p) && fs.existsSync(p)) pronti[k] = path.relative(base, p).split(path.sep).map(encodeURIComponent).join("/");
    else x.avvisi.push(`${x.titolo}, ${x.azienda}: "documenti.${k}" non è un PDF o un Word dentro lo spazio di lavoro (${f})`);
  }
  x.documenti = pronti;
}

// La ricerca in corso o l'ultima fatta: la fascia in alto e l'elenco di tutto ciò che è stato trovato
const tutto = A.carica(dati), ricerca = A.stato(dati, tutto);
const visti = ricerca ? A.conEsito(tutto, an).map((x) => ({ ...x, minuti: misura ? misura(x.luogo, x.cap) : null })) : [];

// ---------- Classifica.md ----------
const scala = (s) => (s.livelli ? ["Come leggerli: " + s.livelli.map((l, i) => `**${Math.max(1, l.da)}–${i ? s.livelli[i - 1].da - 1 : 100}** ${l.nome.toLowerCase()}`).join(" · ") + `. ${s.livelli_nota || ""}`, ""] : []);
const n1 = (x) => (Math.round(x * 10) / 10).toString().replace(".", ",");
const luogo = (x) => cella(conMinuti(x.luogo, x.minuti));
const cella = (s) => String(s ?? "").replace(/\|/g, "/").replace(/\s+/g, " ").trim();
const link = (t, u) => (/^https?:\/\//.test(u || "") ? `[${cella(t)}](${u})` : cella(t));

function tabella(lista, sezione, testa, riga) {
  const gruppi = sezione.gruppi.map((g) => g.nome);
  return [
    `| Punteggio | Fascia | ${testa.join(" | ")} | ${gruppi.join(" | ")} | Dati certi |`,
    `|${"---|".repeat(testa.length + gruppi.length + 3)}`,
    ...lista.map((x) => `| **${x.punteggio}** (${x.da}–${x.a}) | ${x.fascia} | ${riga(x).join(" | ")} | ${x.gruppi.map((g) => g.punteggio ?? "–").join(" | ")} | ${x.affidabilita}% |`),
  ].join("\n");
}

// Le voci che non si applicano escono dal conto: senza questa riga i punti in tabella non tornano con il punteggio
function totale(x) {
  const [punti, peso] = ["punti", "peso"].map((k) => x.gruppi.reduce((s, g) => s + g[k], 0));
  return `| **Totale** |  | ${peso} | ${n1(punti)} | ${n1(punti)} su ${peso} = ${x.prima_dei_tetti} su 100 |`;
}

function dettaglio(x, titolo) {
  const voto = (c) => (c.na ? "non si applica" : c.nd ? "n.d. (conta 5)" : n1(c.voto) + (c.certezza === "stima" ? " (stima)" : ""));
  return [
    `### ${titolo} – ${x.punteggio}/100`,
    x.tetti_applicati.length ? `Senza limiti sarebbe ${x.prima_dei_tetti}: ${x.tetti_applicati.map((t) => `${t.nome} (massimo ${t.massimo})`).join("; ")}.` : "",
    x.altri_limiti.length ? `Pesa comunque: ${x.altri_limiti.map((t) => t.nome).join("; ")}.` : "",
    ...x.da_sapere.map((t) => t + "."),
    x.documenti && (x.documenti.cv || x.documenti.lettera) ? "Documenti pronti: " + [["CV", x.documenti.cv], ["lettera", x.documenti.lettera]].filter(([, f]) => f).map(([t, f]) => `[${t}](${f})`).join(", ") + "." : "",
    ...(x.requisiti.length ? ["", ...x.requisiti.map((r) => `- ${r.ignota ? "da chiarire" : r.copertura >= 1 ? "coperto" : r.copertura > 0 ? "in parte" : "**manca**"}: ${cella(r.testo)} (${r.tipo}${r.principale ? ", principale" : ""})${r.prova ? " – " + cella(r.prova) : ""}`)] : []),
    "", "| Criterio | Voto | Peso | Punti | Perché |", "|---|---|---|---|---|",
    ...x.gruppi.flatMap((g) => g.criteri.map((c) => `| ${c.nome} | ${voto(c)} | ${c.peso} | ${c.punti === null ? "–" : n1(c.punti)} | ${cella(c.prova)}${c.fonte ? " " + link("fonte", c.fonte) : ""} |`)),
    totale(x),
    "",
  ].join("\n");
}

const md = [
  `# Classifica – ${oggi()}`, "",
  "File generato da `punteggi.js`: non modificarlo a mano. I voti stanno in `ricerche/dati/`, i pesi in `ricerche/dati/criteri.json`. Tra parentesi l'intervallo in cui può muoversi il punteggio, vista la parte stimata o mancante.", "",
  `## Annunci (${an.length})`, "", ...scala(criteri.annunci),
  an.length ? tabella(an, criteri.annunci, ["Ruolo", "Azienda", "Luogo", "Stato"], (x) => [link(x.titolo, x.link), cella(x.azienda), luogo(x), cella(x.stato)]) : "Nessun annuncio valutato.", "",
  `## Aziende (${az.length})`, "", ...scala(criteri.aziende),
  az.length ? tabella(az, criteri.aziende, ["Azienda", "Luogo", "Carriere"], (x) => [link(x.nome, x.sito), luogo(x), x.carriere ? link("pagina", x.carriere) : "–"]) : "Nessuna azienda valutata.", "",
  "---", "", "# Dettaglio dei voti", "",
  "## Annunci", "", ...an.map((x) => dettaglio(x, `${x.titolo}, ${x.azienda}`)),
  "## Aziende", "", ...az.map((x) => dettaglio(x, x.nome)),
].join("\n");

fs.mkdirSync(base, { recursive: true });
fs.writeFileSync(path.join(base, "Classifica.md"), md);
fs.writeFileSync(path.join(base, "Cruscotto.html"), cruscotto({ az, an, censimento, completo, criteri, data: oggi(), distanze: misura && distanze, misura, ricerca, visti, creato: Date.now() }));
if (ricerca) A.pubblica(dati, ricerca);

// ---------- riepilogo ----------
for (const w of [protocolloVecchio(spazio), ...[...an, ...az].flatMap((x) => x.avvisi)].filter(Boolean)) console.warn("Attenzione: " + w);
function elenco(titolo, lista, nome) {
  console.log(`\n${titolo}`);
  for (const x of lista.slice(0, 15)) console.log(`  ${String(x.punteggio).padStart(3)}  (${x.da}-${x.a})  ${x.fascia.padEnd(12)} ${nome(x)}  [dati certi ${x.affidabilita}%]`);
  if (lista.length > 15) console.log(`  ... e altre ${lista.length - 15}`);
}
if (an.length) elenco(`Annunci (${an.length})`, an, (x) => `${x.titolo} – ${x.azienda}`);
if (az.length) elenco(`Aziende (${az.length})`, az, (x) => x.nome);
console.log(`\nCreati: ${path.join(base, "Cruscotto.html")}\n        ${path.join(base, "Classifica.md")}`);
