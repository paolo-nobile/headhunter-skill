// Il calcolo dei punteggi. I voti li dà chi valuta, con una prova; il totale lo fa sempre questo codice,
// così a parità di voti il numero è identico e si può rifare a mano.
const { normale } = require("./comune");

const CERTEZZE = ["verificato", "stima"];
const TIPI = ["obbligatorio", "preferenziale"];
// Requisiti che si mostrano ma non entrano nella quota: lingue e titoli hanno già un criterio loro,
// le qualità generiche ("spirito di squadra") le dichiara chiunque
const AMBITI = ["lingue", "formazione", "generico"];

// Media di stelle (1-5) con poche recensioni: si avvicina a 5/10 finché le recensioni non bastano
function daStelle(stelle, recensioni) {
  const v = ((stelle - 1) / 4) * 10, n = Math.max(0, +recensioni || 0);
  return (v * n + 5 * 10) / (n + 10);
}

function controllaCriteri(criteri) {
  for (const sezione of ["aziende", "annunci"]) {
    const s = criteri[sezione].gruppi.flatMap((g) => g.criteri).reduce((t, c) => t + c.peso, 0);
    if (Math.abs(s - 100) > 0.001) throw new Error(`criteri.json: i pesi di "${sezione}" sommano a ${s}, devono fare 100.`);
    // La legenda (facoltativa) deve seguire le fasce, altrimenti "Ottimo" potrebbe coprire sia un A sia un B
    const { livelli, fasce } = criteri[sezione];
    const fuori = livelli ? fasce.filter((f) => !livelli.some((l) => l.da === f.da)) : [];
    if (fuori.length) throw new Error(`criteri.json: in "${sezione}" la fascia ${fuori.map((f) => `${f.nome} (da ${f.da})`).join(", ")} non ha un livello della legenda che inizia allo stesso punto.`);
  }
}

function valuta(scheda, sezione, contesto = {}) {
  const avvisi = [], nome = scheda.nome || `${scheda.titolo} – ${scheda.azienda}`;
  const noti = new Set(sezione.gruppi.flatMap((g) => g.criteri.map((c) => c.id)));
  for (const id of Object.keys(scheda.voti || {})) if (!noti.has(id)) avvisi.push(`${nome}: criterio sconosciuto "${id}", ignorato`);
  for (const [id, v] of Object.entries(scheda.voti || {})) if (noti.has(id) && v !== null && typeof v !== "object") avvisi.push(`${nome}: "${id}" deve avere voto e prova, conta come non disponibile`);

  const requisiti = (scheda.requisiti || []).map((r) => {
    let tipo = String(r.tipo || "").trim().toLowerCase(), ambito = String(r.ambito || "").trim().toLowerCase();
    if (!TIPI.includes(tipo)) { avvisi.push(`${nome}: "${r.testo}" ha tipo "${r.tipo ?? ""}", lo tratto come obbligatorio`); tipo = "obbligatorio"; }
    if (ambito && !AMBITI.includes(ambito)) { avvisi.push(`${nome}: "${r.testo}" ha ambito "${r.ambito}" non previsto, lo conto tra i requisiti`); ambito = ""; }
    // Copertura null = non lo sappiamo: vale metà e allarga l'intervallo, ma non fa scattare nessun tetto
    const ignota = r.copertura === null || r.copertura === undefined || !Number.isFinite(+r.copertura);
    return { ...r, tipo, ambito, ignota, copertura: ignota ? 0.5 : Math.min(1, Math.max(0, +r.copertura)) };
  });
  for (const r of requisiti) if (!r.ignota && r.copertura > 0 && !String(r.prova || "").trim()) { avvisi.push(`${nome}: "${r.testo}" dichiarato coperto senza prova, conta 0`); r.copertura = 0; r.senzaProva = true; }
  const contati = requisiti.filter((r) => !r.ambito);
  if (contati.some((r) => r.tipo === "obbligatorio") && !contati.some((r) => r.principale)) avvisi.push(`${nome}: nessun requisito segnato come "principale"`);

  const voto = (c) => {
    if (c.calcolo?.startsWith("requisiti:")) {
      const lista = contati.filter((r) => r.tipo === c.calcolo.split(":")[1]);
      if (!lista.length) return requisiti.length ? { na: true, prova: "l'annuncio non ne indica, o contano già in lingue e titoli" } : { nd: true };
      const somma = lista.reduce((s, r) => s + r.copertura, 0), ignoti = lista.filter((r) => r.ignota).length, su10 = (x) => (x / lista.length) * 10;
      return { v: su10(somma), giu: su10(somma - ignoti / 2), su: su10(somma + ignoti / 2), sicuro: 1 - ignoti / lista.length, certezza: "verificato", prova: `${String(+somma.toFixed(1)).replace(".", ",")} su ${lista.length}${ignoti ? `, ${ignoti} da chiarire` : ""}` };
    }
    const dato = scheda.voti?.[c.id];
    if (c.calcolo === "punteggio_azienda" && !dato) {
      const az = contesto.aziende?.get(normale(scheda.azienda));
      return az ? { v: az.punteggio / 10, certezza: az.affidabilita >= 60 ? "verificato" : "stima", prova: `punteggio dell'azienda: ${az.punteggio}` } : { nd: true };
    }
    if (!dato || dato.voto === null || (dato.voto === undefined && dato.stelle === undefined)) return { nd: true, prova: dato?.prova };
    if (dato.voto === "na") return { na: true, prova: dato.prova };
    if (!String(dato.prova || "").trim()) { avvisi.push(`${nome}: "${c.nome}" ha un voto senza prova, conta come non disponibile`); return { nd: true }; }
    if (dato.stelle !== undefined) {
      if (!(dato.stelle >= 1 && dato.stelle <= 5)) { avvisi.push(`${nome}: "${c.nome}" stelle non valide`); return { nd: true }; }
      return { v: daStelle(+dato.stelle, dato.recensioni), certezza: dato.recensioni >= 10 ? "verificato" : "stima", prova: `${String(dato.stelle).replace(".", ",")} stelle su ${dato.recensioni || "?"} recensioni. ${dato.prova}`, fonte: dato.fonte };
    }
    const v = Number(dato.voto);
    if (!(v >= 0 && v <= 10)) { avvisi.push(`${nome}: "${c.nome}" ha voto ${dato.voto}, deve stare tra 0 e 10`); return { nd: true }; }
    if (dato.certezza && !CERTEZZE.includes(dato.certezza)) avvisi.push(`${nome}: "${c.nome}" certezza "${dato.certezza}" non prevista, uso "stima"`);
    return { v, certezza: dato.certezza === "verificato" ? "verificato" : "stima", prova: dato.prova, fonte: dato.fonte };
  };

  // Un dato mancante vale 5/10, cioè non aiuta e non penalizza; la fascia mostra quanto potrebbe spostare il totale.
  // Una stima può sbagliare di 2 punti su 10. Un criterio non applicabile esce dal conto e gli altri si riproporzionano.
  let peso = 0, somma = 0, basso = 0, alto = 0, noto = 0;
  const gruppi = sezione.gruppi.map((g) => {
    let gp = 0, gs = 0;
    const righe = g.criteri.map((c) => {
      const r = voto(c);
      if (r.na) return { ...c, ...r, punti: null };
      const v = r.nd ? 5 : r.v, giu = r.giu ?? (r.nd ? 0 : r.certezza === "stima" ? Math.max(0, v - 2) : v), su = r.su ?? (r.nd ? 10 : r.certezza === "stima" ? Math.min(10, v + 2) : v);
      peso += c.peso; somma += (c.peso * v) / 10; basso += (c.peso * giu) / 10; alto += (c.peso * su) / 10;
      noto += c.peso * (r.sicuro ?? (r.nd ? 0 : r.certezza === "stima" ? 0.5 : 1));
      gp += c.peso; gs += (c.peso * v) / 10;
      return { ...c, ...r, voto: v, punti: (c.peso * v) / 10 };
    });
    return { nome: g.nome, peso: gp, punti: gs, punteggio: gp ? Math.round((gs / gp) * 100) : null, criteri: righe };
  });
  const su100 = (x) => (peso ? (x / peso) * 100 : 0);

  const tetti = [];
  const segnati = [].concat(scheda.tetti || []);
  for (const id of segnati) { if (sezione.tetti[id]) tetti.push(sezione.tetti[id]); else avvisi.push(`${nome}: tetto sconosciuto "${id}"`); }
  if (sezione.tetti_automatici) {
    const obb = requisiti.filter((r) => r.tipo === "obbligatorio");
    const pesati = obb.filter((r) => !r.ambito);
    const quota = pesati.length ? pesati.reduce((s, r) => s + r.copertura, 0) / pesati.length : 1;
    if (quota < 0.5) tetti.push(sezione.tetti_automatici.meta_scoperta);
    else if (sezione.tetti_automatici.principale_scoperto && obb.some((r) => r.principale && r.copertura === 0)) tetti.push(sezione.tetti_automatici.principale_scoperto);
    else if (obb.some((r) => r.ambito !== "generico" && r.copertura === 0)) tetti.push(sezione.tetti_automatici.obbligatorio_scoperto);
  }
  // Un tetto che potrebbe ancora scattare va detto, altrimenti l'intervallo rassicura per niente
  const daSapere = [];
  const stip = gruppi.flatMap((g) => g.criteri).find((c) => c.id === "stipendio");
  if (stip?.nd && requisiti.length && sezione.tetti.sotto_minimo && !segnati.includes("sotto_minimo")) daSapere.push(`Lo stipendio non è noto: se è sotto il minimo, il punteggio non supera ${sezione.tetti.sotto_minimo.massimo}`);
  const chiarire = requisiti.filter((r) => r.ignota && r.ambito !== "generico").map((r) => r.testo);
  if (chiarire.length) daSapere.push(`Da chiarire con la persona: ${chiarire.join("; ")}`);
  const affidabilita = Math.round((noto / (peso || 1)) * 100);
  if (affidabilita < 40) daSapere.push("Dati certi sotto il 40%: il punteggio è provvisorio, servono altre prove prima di decidere");
  const massimo = Math.min(100, ...tetti.map((t) => t.massimo));
  const chiudi = (x) => Math.max(1, Math.min(massimo, Math.round(su100(x))));
  const punteggio = chiudi(somma), prima = Math.max(1, Math.round(su100(somma)));
  const fascia = sezione.fasce.find((f) => punteggio >= f.da);
  const livello = (sezione.livelli || []).find((l) => punteggio >= l.da);
  return { ...scheda, requisiti, punteggio, prima_dei_tetti: prima, da: chiudi(basso), a: chiudi(alto), affidabilita, fascia: fascia.nome, livello: livello?.nome || "", cosa_fare: fascia.cosa_fare, gruppi, tetti_applicati: tetti.filter((t) => t.massimo < prima), altri_limiti: tetti.filter((t) => t.massimo >= prima), da_sapere: daSapere, avvisi };
}

module.exports = { controllaCriteri, daStelle, valuta };
