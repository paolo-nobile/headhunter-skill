// Le agenzie del personale autorizzate, dall'elenco pubblico della Confederazione (SECO), per le regioni postali del censimento.
// Il registro di commercio non basta: delle succursali non scrive l'attività, e un'agenzia resta fuori senza che nessuno lo sappia.
// ricerca.js lo lancia da solo e lo rinnova ogni 30 giorni. A mano: node agenzie.js [--cartella <spazio>] [--rifai]
const fs = require("fs");
const path = require("path");
const { argomenti, leggiCensimento, leggiCsv, nocciolo, scarica, scriviCsv } = require("./lib/comune");

const FONTE = "https://www.vzavg1.admin.ch/vzavg-verzeichnis-backend/betriebSuche";
const chiave = (nome) => nocciolo(nome).replace(/ /g, "");

async function agenzie(dati, { rifai = false } = {}) {
  const file = path.join(dati, "agenzie.csv");
  if (!rifai && fs.existsSync(file) && Date.now() - fs.statSync(file).mtimeMs < 30 * 864e5) return leggiCsv(file);
  const { righe } = leggiCensimento(dati), censite = new Set(righe.map((r) => chiave(r.nome))), tutte = new Map();
  // Qualche azienda tiene il recapito postale in un altro cantone: una regione conta solo se ci sta una parte vera del censimento
  const quante = {};
  for (const r of righe) if (/^\d{4}$/.test(String(r.cap || "").trim())) { const k = r.cap.trim().slice(0, 2); quante[k] = (quante[k] || 0) + 1; }
  const regioni = Object.keys(quante).filter((k) => quante[k] >= righe.length / 200).sort();
  for (const regione of regioni) for (let da = 0; ; da += 200) {
    const url = `${FONTE}?sort=&order=asc&max=200&offset=${da}&region=${regione}xx&gesuchstyp=all`;
    let pagina;
    for (let prova = 1; !pagina; prova++) try {
      const r = await scarica(url, { timeout: 20000 });
      if (!r.ok) throw new Error(`risposta ${r.stato || r.status || "non valida"}`);
      pagina = JSON.parse(r.testo);
      if (!Array.isArray(pagina)) { pagina = null; throw new Error("formato cambiato"); }
    } catch (e) { if (prova >= 3) throw new Error(`elenco delle agenzie non letto (regione ${regione}): ${e.message}`); }
    for (const x of pagina) if (x.firmenbezeichnung) tutte.set(x.id, { nome: x.firmenbezeichnung.trim(), cap: x.plz, luogo: x.ort, censita: censite.has(chiave(x.firmenbezeichnung)) ? "sì" : "no" });
    if (pagina.length < 200) break;
  }
  const elenco = [...tutte.values()].sort((x, y) => x.nome.localeCompare(y.nome));
  scriviCsv(file, elenco, ["nome", "cap", "luogo", "censita"]);
  return elenco;
}

module.exports = { agenzie };
if (require.main === module) {
  const a = argomenti();
  agenzie(path.join(path.resolve(a.cartella || "."), "ricerche", "dati"), { rifai: !!a.rifai })
    .then((l) => { const no = l.filter((x) => x.censita === "no"); console.log(`Agenzie e prestatori autorizzati: ${l.length}. Non sono nel censimento: ${no.length}${no.length ? " (" + no.map((x) => x.nome).join(", ") + ")" : ""}.`); })
    .catch((e) => { console.error(e.message); process.exit(1); });
}
