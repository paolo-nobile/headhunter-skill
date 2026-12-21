// Ferma CV e lettere che contengono qualcosa della tabella "Da non dichiarare" di CONTESTO.md, o un fatto ancora segnato [?].
// build.js e letter.js lo chiamano da soli: se trova qualcosa il documento non si crea. Se la frase è vera, la persona
// lo conferma e si corregge la tabella. Le stesse regole sono in headhunter.py, e strumenti/controlla.js le confronta.
const fs = require("fs");
const path = require("path");

const SEZIONE = /non dichiarare|do not (?:claim|declare)|nicht angeben|ne pas (?:d[ée]clarer|mentionner)/i;
const TITOLI = /^(?:titol[oi]|titles?|titel|titres?)\s*:\s*/i;
// Dati di chi scrive e di chi riceve: il nome di un'azienda destinataria non è una competenza dichiarata
const ESCLUSI = new Set(["file", "photo", "labels", "name", "contact", "recipient", "date", "dates", "greeting", "closing"]);

const piatto = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function cerca(parola) {
  const inizio = parola.endsWith("*"), corpo = piatto(inizio ? parola.slice(0, -1) : parola).trim();
  if (!corpo) throw new Error(`"Da non dichiarare": parola non valida "${parola}"`);
  const pezzi = corpo.split(/[\s-]+/).filter(Boolean).map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return { parola, re: new RegExp(`(?:^|[^a-z0-9])${pezzi.join("[\\s-]+")}${inizio ? "" : "(?![a-z0-9])"}`) };
}

// La tabella: | Parole | Solo insieme a | Salvo se c'è | Perché |. null = la sezione non c'è
function leggiRegole(contesto) {
  const righe = contesto.split(/\r?\n/), da = righe.findIndex((r) => /^#{1,6}\s/.test(r) && SEZIONE.test(r));
  if (da < 0) return null;
  const fine = righe.findIndex((r, i) => i > da && /^#{1,6}\s/.test(r));
  const tabella = righe.slice(da + 1, fine < 0 ? undefined : fine).filter((r) => r.trim().startsWith("|"));
  const elenco = (cella) => (cella || "").split(",").map((p) => p.trim().replace(/^[`"«“]+|[`"»”]+$/g, "").trim()).filter(Boolean).map(cerca);
  return tabella.slice(2).flatMap((r) => {
    const [parole = "", insieme, salvo, perche] = r.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
    if (/^<.*>$/.test(parole) || !(parole + (insieme || "") + (salvo || "") + (perche || ""))) return [];
    if (!parole) throw new Error(`"Da non dichiarare": riga senza parole: ${r.trim()}`);
    return [{ titoli: TITOLI.test(parole), parole: elenco(parole.replace(TITOLI, "")), insieme: elenco(insieme), salvo: elenco(salvo), perche: perche || "fatto non verificato" }];
  });
}

// Ogni testo del documento, una frase alla volta: "solo insieme a" e "salvo se c'è" valgono dentro la stessa frase
function* frasi(dato, dove = "", titolo = false) {
  if (typeof dato === "string") for (const f of dato.split(/(?<=[.!?;])\s+/)) yield { dove, titolo, frase: f };
  else if (Array.isArray(dato)) for (const x of dato) yield* frasi(dove === "skills" && Array.isArray(x) ? x.join(": ") : x, dove, titolo);
  else if (dato && typeof dato === "object") for (const [k, x] of Object.entries(dato)) if (!ESCLUSI.has(k)) yield* frasi(x, dove ? `${dove} > ${k}` : k, k === "title");
}

function problemi(dati, regole) {
  const trovati = [];
  for (const { dove, titolo, frase } of frasi(dati)) {
    const testo = piatto(frase), c = (x) => x.re.test(testo);
    if (frase.includes("[?]")) trovati.push({ dove, frase, parola: "[?]", perche: "fatto ancora da verificare" });
    for (const r of regole) {
      const parola = (!r.titoli || titolo) && r.parole.find(c);
      if (parola && (!r.insieme.length || r.insieme.some(c)) && !r.salvo.some(c)) trovati.push({ dove, frase, parola: parola.parola, perche: r.perche });
    }
  }
  return trovati;
}

// true = il documento si può creare
function viaLibera(dati, nome) {
  const file = path.join(__dirname, "..", "CONTESTO.md");
  const regole = fs.existsSync(file) ? leggiRegole(fs.readFileSync(file, "utf8")) : null;
  if (!regole) {
    console.error(`${nome}: NON creato. In CONTESTO.md manca la sezione "### Da non dichiarare" con la sua tabella: senza, non posso controllare cosa c'è scritto.`);
    return false;
  }
  if (!regole.length) console.warn(`${nome}: la tabella "Da non dichiarare" di CONTESTO.md è vuota, quindi ho cercato solo i fatti segnati [?].`);
  const trovati = problemi(dati, regole);
  if (!trovati.length) return true;
  console.error(`${nome}: NON creato, ${trovati.length} ${trovati.length === 1 ? "cosa" : "cose"} da togliere (tabella "Da non dichiarare" di CONTESTO.md). I file già in out/ sono quelli vecchi.`);
  for (const t of trovati) console.error(`  - ${t.dove}: "${t.parola}", ${t.perche}\n      ${t.frase.slice(0, 160)}`);
  return false;
}

module.exports = { leggiRegole, problemi, viaLibera };
