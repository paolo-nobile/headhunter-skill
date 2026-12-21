// Carica nello spazio di lavoro le aziende di un territorio già censito e pubblicato nel repository della skill,
// con attività, sito e pagina "lavora con noi". Sono dati uguali per tutti: nessun voto e nessuna preferenza.
// Uso: node territorio_pronto.js ticino [--cartella <spazio>] [--file aziende.csv | --da <indirizzo>]
// Scrive ricerche/dati/censimento.csv. Quello che c'è già (siti corretti a mano, note) non si tocca: si riempiono solo i vuoti.
// Dopo: compila ricerca.json con l'assessment e lancia preseleziona.js (territorio.md, sezione 3).
const fs = require("fs");
const path = require("path");
const { COLONNE_CENSIMENTO, argomenti, leggiCensimento, leggiCsvTesto, salvaSiti, scarica, scriviCsv } = require("./lib/comune");

const PUBBLICATI = "https://raw.githubusercontent.com/paolo-nobile/headhunter-skill/main/dati";
const SITO = ["sito", "stato_sito", "carriere", "stato_carriere", "controllato_il"];

(async () => {
  const a = argomenti(), territorio = String(a._[0] || "").toLowerCase();
  if (!/^[a-z-]+$/.test(territorio)) { console.error("Indica il territorio, es.: node territorio_pronto.js ticino"); process.exit(1); }
  const vicino = path.join(__dirname, "..", "..", "dati", territorio, "aziende.csv"); // chi ha clonato il repository
  let testo, da;
  if (a.file || (!a.da && fs.existsSync(vicino))) { da = path.resolve(a.file || vicino); testo = fs.readFileSync(da, "utf8"); }
  else {
    da = a.da || `${PUBBLICATI}/${territorio}/aziende.csv`;
    try {
      const r = await scarica(da, { timeout: 60000, massimo: 5e7 });
      if (!r.ok) throw new Error(r.stato === 404 ? "questo territorio non è ancora pubblicato" : "risposta " + r.stato);
      testo = r.testo;
    } catch (e) { console.error(`Dati non scaricati (${e.message}).\nScarica a mano ${da} e rilancia con --file <percorso>. In Svizzera puoi anche creare il censimento da zero con censimento.js.`); process.exit(1); }
  }
  const pronte = leggiCsvTesto(testo, ";");
  if (!pronte.length || !("uid" in pronte[0] && "comune" in pronte[0] && "settore" in pronte[0])) { console.error(`${da} non è un elenco di aziende valido.`); process.exit(1); }

  const dati = path.join(path.resolve(a.cartella || "."), "ricerche", "dati"), { righe } = leggiCensimento(dati);
  const per = new Map(righe.map((r) => [r.uid || r.nome, r]));
  let nuove = 0, siti = 0;
  for (const p of pronte) {
    const v = per.get(p.uid || p.nome);
    if (!v) { righe.push({ tipo: "operativa", ...p }); nuove++; continue; }
    if (!v.sito && !v.carriere && (p.sito || p.carriere)) { for (const c of SITO) v[c] = p[c]; siti++; }
    for (const c of Object.keys(p)) if (!v[c] && !SITO.includes(c)) v[c] = p[c];
  }
  righe.sort((x, y) => x.comune.localeCompare(y.comune) || x.nome.localeCompare(y.nome));
  scriviCsv(path.join(dati, "censimento.csv"), righe, COLONNE_CENSIMENTO);
  salvaSiti(dati, righe);
  const con = pronte.filter((r) => r.carriere).length;
  console.log(`${pronte.length} aziende da ${da}\n  ${nuove} aggiunte, ${siti} completate con il sito, ${con} con una pagina "lavora con noi".`);
  console.log("Ora compila ricerche/dati/ricerca.json con ciò che è emerso dall'assessment e lancia preseleziona.js: l'elenco è uguale per tutti, l'ordine no.");
})().catch((e) => { console.error(e.message); process.exit(1); });
