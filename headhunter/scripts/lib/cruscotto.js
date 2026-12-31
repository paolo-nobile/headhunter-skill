// La pagina HTML con classifiche, criteri aperti uno per uno e quadro del territorio. Un file solo, senza rete.
// I testi arrivano dal web (nomi, descrizioni, annunci): tutto passa da e() e i link solo se http(s).
const fascia = require("./fascia");
const { conMinuti } = require("./luoghi");
const e = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const sicuro = (u) => (/^https?:\/\//i.test(u || "") ? e(u) : "");
const a = (testo, url) => (sicuro(url) ? `<a href="${sicuro(url)}" target="_blank" rel="noopener noreferrer">${e(testo)}</a>` : e(testo));
const n1 = (x) => (Math.round(x * 10) / 10).toString().replace(".", ",");
const data = (g) => String(g || "").replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3.$2.$1");
const migliaia = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "'");
const barra = (perc, etichetta) => `<span class="barra" role="img" aria-label="${e(etichetta)}"><i style="width:${Math.max(0, Math.min(100, perc))}%"></i></span>`;

const NOTA_AMBITO = { lingue: ", conta in Lingue", formazione: ", conta in Titoli", generico: ", qualità generica: non conta" };

function rigaCriterio(c) {
  const mancante = c.na || c.nd;
  const voto = c.na ? "non si applica" : c.nd ? "n.d." : n1(c.voto) + (c.certezza === "stima" ? "<small>stima</small>" : "");
  const fonte = sicuro(c.fonte) ? " " + a("Fonte", c.fonte) : "";
  return `<tr><td>${e(c.nome)}<small>${e(c.usato_da || "")}</small></td><td>${mancante ? "" : barra(c.voto * 10, `${n1(c.voto)} su 10`)}</td><td class="num">${voto}</td><td class="num">${c.punti === null ? "–" : `${n1(c.punti)} / ${c.peso}`}</td><td class="prova">${c.nd ? "Dato mancante: conta 5 su 10. " : ""}${e(c.prova || "")}${fonte}</td></tr>`;
}

// Il bottone "Prepara CV e lettera". La pagina non scrive documenti: apre Claude con la richiesta già pronta, che parte solo
// quando la persona la conferma. Titolo e azienda vengono dal web: si puliscono e si accorciano prima di metterli nel testo.
const CONCLUSO = /^\s*(?:chius|scadut|scartat|rifiutat|respint|ritirat|inviat)/i;
const pulito = (s, max) => String(s ?? "").replace(/[\p{C}«»"“”`<>]/gu, " ").replace(/\s+/g, " ").trim().slice(0, max);
function prepara(x) {
  const d = x.documenti || {}, pronti = d.cv || d.lettera;
  const apri = [["Apri il CV", d.cv], ["Apri la lettera", d.lettera]].filter(([, f]) => f).map(([t, f]) => `<a class="bottone chiaro" href="${e(f)}" target="_blank">${t}</a>`).join("");
  if (CONCLUSO.test(x.stato || "") || (x.tetti || []).includes("scaduto")) return apri ? `<div class="prepara">${apri}</div>` : "";
  const richiesta = `Usa la skill headhunter. ${pronti ? "Rivedi" : "Prepara"} il CV e la lettera di presentazione per questo annuncio, già valutato in ricerche/dati/annunci.json: «${pulito(x.titolo, 120)}», ${pulito(x.azienda, 80)}. Rileggi prima l'annuncio intero, scrivi nella sua lingua e usa solo i miei fatti verificati. Poi aggiorna il registro, segna i file nel campo "documenti" dell'annuncio e ricalcola il cruscotto. Non inviare niente: controllo e invio io.`;
  return `<div class="prepara" data-richiesta="${e(richiesta)}">${apri}<a class="bottone" hidden>${pronti ? "Rivedi" : "Prepara"} CV e lettera</a><button type="button" class="bottone chiaro">Copia la richiesta</button><small>Il bottone apre Claude con la richiesta già scritta: la controlli e premi Invio. Se non si apre niente, o se usi ChatGPT, copiala e incollala in una sessione aperta su questa cartella.</small></div>`;
}

function scheda(x, tipo, sezione) {
  const annuncio = tipo === "annunci";
  const nome = annuncio ? x.titolo : x.nome;
  const vicino = Number.isFinite(x.minuti);
  const sotto = [annuncio ? x.azienda : x.settore, conMinuti(x.luogo, x.minuti), annuncio ? x.stipendio : "", annuncio ? x.stato : "", annuncio && x.documenti && (x.documenti.cv || x.documenti.lettera) ? "con " + [x.documenti.cv && "CV", x.documenti.lettera && "lettera"].filter(Boolean).join(" e ") : ""].filter(Boolean).map(e).join(" · ");
  const cerca = [nome, x.azienda, x.settore, x.luogo, x.cosa_fa, (x.ruoli || []).join(" ")].filter(Boolean).join(" ").toLowerCase();
  const righe = x.gruppi.map((g) =>
    `<tr class="gr"><th colspan="2" scope="rowgroup">${e(g.nome)}</th><td class="num">${g.punteggio === null ? "–" : g.punteggio + "/100"}</td><td class="num">${n1(g.punti)} / ${n1(g.peso)}</td><td></td></tr>` + g.criteri.map(rigaCriterio).join("")).join("");
  const requisiti = (x.requisiti || []).length
    ? `<h4>Requisiti dell'annuncio</h4><ul class="req">${x.requisiti.map((r) => `<li><b>${r.ignota ? "? Da chiarire" : r.copertura >= 1 ? "✓ Coperto" : r.copertura > 0 ? "◐ In parte" : "✕ Manca"}</b> <span>${e(r.testo)} <small>${e(r.tipo)}${r.principale ? ", principale" : ""}${r.ambito ? NOTA_AMBITO[r.ambito] : ""}</small>${r.prova ? `<em>${e(r.prova)}</em>` : ""}</span></li>`).join("")}</ul>` : "";
  const collegamenti = [annuncio ? a("Apri l'annuncio", x.link) : a("Sito", x.sito), annuncio ? "" : a("Lavora con noi", x.carriere)].filter((s) => s.startsWith("<a")).join(" ");
  const gruppi = x.gruppi.map((g) => `<span title="${e(g.nome)}: ${g.punteggio ?? "–"} su 100"><small>${e(g.nome)}</small><span class="riga">${barra(g.punteggio || 0, `${g.nome}: ${g.punteggio} su 100`)}<b>${g.punteggio ?? "–"}</b></span></span>`).join("");
  const tetto = x.tetti_applicati.length
    ? `<p class="tetto"><b>⚠ Punteggio limitato.</b> Sarebbe ${x.prima_dei_tetti}, ma ${x.tetti_applicati.map((t) => `${e(t.nome)} (massimo ${t.massimo})`).join("; ")}.</p>` : x.altri_limiti.length ? `<p class="tetto"><b>⚠ Pesa più del resto:</b> ${x.altri_limiti.map((t) => e(t.nome)).join("; ")}.</p>` : "";
  const sapere = x.da_sapere.map((t) => `<p class="tetto"><b>Da sapere.</b> ${e(t)}.</p>`).join("");
  return `<details class="scheda${classe(sezione, x.livello)}" data-fascia="${e(x.fascia)}" data-punti="${x.punteggio}"${vicino ? ` data-min="${x.minuti}"` : ""} data-nome="${e(nome.toLowerCase())}" data-cerca="${e(cerca)}">
<summary><span class="voto"><strong>${x.punteggio}</strong><small>${x.da}–${x.a}</small></span><span class="chi"><span class="titolo">${e(nome)}</span><small>${sotto}</small></span><span class="fascia">${annuncio ? "Match " : ""}${e(x.fascia)}${x.livello ? `<small>${e(x.livello)}</small>` : ""}</span><span class="gruppi g${x.gruppi.length}">${gruppi}</span></summary>
<div class="corpo">${x.cosa_fa ? `<p>${e(x.cosa_fa)}</p>` : ""}${(x.ruoli || []).length ? `<p><b>Ruoli da cercare:</b> ${x.ruoli.map(e).join(", ")}</p>` : ""}${x.note ? `<p>${e(x.note)}</p>` : ""}
<p class="azione"><b>Cosa fare:</b> ${e(x.cosa_fare)}. <span>${collegamenti}</span></p>${annuncio ? prepara(x) : ""}
${tetto}${sapere}${requisiti}<h4>Come si arriva a ${x.punteggio}</h4>
<div class="scorri"><table><thead><tr><th scope="col">Criterio</th><th scope="col"></th><th scope="col" class="num">Voto</th><th scope="col" class="num">Punti</th><th scope="col">Perché</th></tr></thead><tbody>${righe}</tbody></table></div>
<p class="nota">Dati certi: ${x.affidabilita}% del peso. L'intervallo ${x.da}–${x.a} mostra dove può arrivare il punteggio quando si verificano stime e dati mancanti.${x.aggiornato ? ` Valutato il ${e(data(x.aggiornato))}.` : ""}</p></div></details>`;
}

// La scala dei punteggi, dal basso verso l'alto, con quante schede ci sono in ogni gradino.
// La classe l1-l6 dà a legenda e righe lo stesso colore.
const classe = (sezione, nome) => { const i = (sezione.livelli || []).findIndex((l) => l.nome === nome); return i < 0 ? "" : ` l${Math.max(1, 6 - i)}`; };
function legenda(lista, sezione, tipo) {
  const L = sezione.livelli || [];
  if (!L.length) return "";
  const cosa = tipo === "annunci" ? ["annuncio", "annunci"] : ["azienda", "aziende"];
  const gradini = L.map((l, i) => {
    const n = lista.filter((x) => x.livello === l.nome).length, fascia = sezione.fasce.find((f) => l.da >= f.da);
    return `<li class="${classe(sezione, l.nome).trim()}"><i></i><b>${Math.max(1, l.da)}–${i ? L[i - 1].da - 1 : 100}</b><strong>${e(l.nome)}</strong><span>${e(l.significato)}</span><small>${tipo === "annunci" ? "Match " : ""}${e(fascia.nome)} · ${n ? `${n} ${cosa[n === 1 ? 0 : 1]}` : "nessun" + (tipo === "annunci" ? " annuncio" : "a azienda")}</small></li>`;
  }).reverse();
  return `<div class="legenda" role="group" aria-label="Legenda dei punteggi"><h2>Come leggere i punteggi</h2><ol>${gradini.join("")}</ol>${sezione.livelli_nota ? `<p>${e(sezione.livelli_nota)}</p>` : ""}</div>`;
}

function elenco(lista, tipo, sezione, vuoto, distanze) {
  const fasce = sezione.fasce;
  if (!lista.length) return `<p class="vuoto">${vuoto}</p>`;
  return `${legenda(lista, sezione, tipo)}<div class="filtri"><label>Cerca <input type="search" data-filtro="cerca" placeholder="nome, luogo, settore"></label><label>Fascia <select data-filtro="fascia"><option value="">tutte</option>${fasce.map((f) => `<option>${e(f.nome)}</option>`).join("")}</select></label><label>Ordina <select data-filtro="ordine"><option value="punti">per punteggio</option><option value="nome">per nome</option>${distanze ? `<option value="min">per distanza</option>` : ""}</select></label><output></output></div>
<div class="lista">${lista.map((x) => scheda(x, tipo, sezione)).join("\n")}</div>`;
}

// ---------- lo slider dei minuti di viaggio (solo se c'è distanze.json) ----------
const FINO = 120, SENZA = FINO + 5; // l'ultima posizione dello slider vuol dire "senza limite"
const ultimo = SENZA / 5;
const scalino = (m) => (m === null ? 0 : Math.min(ultimo, Math.max(1, Math.ceil(m / 5)))); // 0 = distanza sconosciuta: si conta sempre
function viaggio(d) {
  if (!d) return "";
  const v = Math.max(10, Math.min(FINO, Math.round(d.minuti / 5) * 5)), tacche = [15, 30, 45, 60, 90];
  const origine = d.fonte === "auto"
    ? `In auto, senza traffico: nelle ore di punta può volerci di più. Tempi: ${a("OSRM", "https://routing.openstreetmap.de/about.html")}, dati © ${a("OpenStreetMap", "https://www.openstreetmap.org/copyright")} (${a("segnala un errore", "https://www.openstreetmap.org/fixthemap")}). Località: swisstopo.`
    : "Tempi stimati dalla linea d'aria, poco affidabili in montagna e attorno ai laghi: per quelli veri rilancia <code>distanze.js</code>. Località: swisstopo.";
  return `<div class="viaggio"><label for="viaggio">Quanto sei disposto a viaggiare da ${e(d.da)}?</label><output for="viaggio"></output>
<input type="range" id="viaggio" min="10" max="${SENZA}" step="5" value="${v}" data-base="${e(d.da)}|${v}"${d.censimento_fino_a ? ` data-elenco="${+d.censimento_fino_a}"` : ""}>
<div class="tacche" aria-hidden="true">${tacche.map((t) => `<span style="--p:${(t - 10) / (SENZA - 10)}">${t}</span>`).join("")}<span class="fine">tutto</span></div><p role="status"></p><small>${origine}</small></div>`;
}

function territorio(c, completo, misura) {
  if (!c.length) return `<p class="vuoto">Nessun censimento. In Svizzera si crea con <code>node censimento.js --cantone TI</code>.</p>`;
  const LIMITE = 3000;
  const attive = c.filter((r) => r.tipo !== "in liquidazione" && r.tipo !== "uscita dal registro" && r.settore !== "Previdenza e fondi");
  const per = new Map(), fasce = new Map(), vuota = () => Array(ultimo + 1).fill(0), iscritte = vuota();
  const dove = (r) => scalino(misura(r.comune, r.cap));
  if (misura) for (const r of c) iscritte[dove(r)]++;
  for (const r of attive) {
    const s = per.get(r.settore) || { operative: 0, controllate: 0, sito: 0, carriere: 0 };
    if (misura) { // le stesse quattro somme, divise per scalini di 5 minuti: la pagina le rifà quando si muove lo slider
      const f = fasce.get(r.settore) || [vuota(), vuota(), vuota(), vuota()], i = dove(r);
      [r.tipo === "operativa", r.controllato_il, r.sito && r.stato_sito !== "dubbio", r.carriere].forEach((si, k) => { if (si) f[k][i]++; });
      fasce.set(r.settore, f);
    }
    if (r.tipo === "operativa") s.operative++;
    if (r.controllato_il) s.controllate++;
    if (r.sito && r.stato_sito !== "dubbio") s.sito++;
    if (r.carriere) s.carriere++;
    per.set(r.settore, s);
  }
  const righe = [...per].sort((x, y) => y[1].operative - x[1].operative);
  const massimo = Math.max(...righe.map(([, s]) => s.operative), 1);
  const tot = (k) => righe.reduce((t, [, s]) => t + s[k], 0);
  const con = attive.filter((r) => r.carriere).sort((x, y) => x.settore.localeCompare(y.settore) || x.nome.localeCompare(y.nome));
  const cifra = (n, t, k) => `<div><strong${misura ? ` data-cifra="${k}"` : ""}>${migliaia(n)}</strong><span>${t}</span></div>`;
  const minuti = (r) => { const m = misura ? misura(r.comune, r.cap) : null; return m === null ? "" : ` data-min="${m}"`; };
  return `<div class="cifre">${completo ? (c.some((r) => r.tipo !== "operativa") ? cifra(c.length, "iscritte nel registro", "iscritte") : "") + cifra(tot("operative"), "con un'attività operativa", 0) : cifra(c.length, "già controllate", "iscritte")}${cifra(tot("sito"), "con un sito trovato", 2)}${cifra(tot("carriere"), "con una pagina \"lavora con noi\"", 3)}</div>
${completo ? "" : `<p class="nota">Su questo computer manca l'elenco completo (<code>censimento.csv</code>): qui ci sono solo le aziende già controllate, da <code>siti.csv</code>.</p>`}
<h3>Settori</h3><div class="scorri"><table${misura ? ` id="settori" data-fasce="${e(JSON.stringify({ iscritte, settori: righe.map(([k]) => fasce.get(k)) }))}"` : ""}><thead><tr><th scope="col">Settore</th><th scope="col">Aziende operative</th><th scope="col" class="num"></th><th scope="col" class="num">Controllate</th><th scope="col" class="num">Con sito</th><th scope="col" class="num">Con carriere</th></tr></thead><tbody>${righe.map(([k, s]) => `<tr><td>${e(k)}</td><td>${barra((s.operative / massimo) * 100, `${s.operative} aziende operative`)}</td><td class="num">${migliaia(s.operative)}</td><td class="num">${migliaia(s.controllate)}</td><td class="num">${migliaia(s.sito)}</td><td class="num">${migliaia(s.carriere)}</td></tr>`).join("")}</tbody></table></div>
<h3>Pagine "lavora con noi" trovate</h3><p class="nota">Sono quelle lette dal giro automatico. "Probabile" vuol dire che il sito va guardato una volta. L'elenco completo delle aziende, con attività e note, sta in <code>ricerche/dati/censimento.csv</code>; quelle già controllate, con sito e pagina, in <code>ricerche/dati/siti.csv</code>. Si aprono con Excel.</p>
<div class="filtri"><label>Cerca <input type="search" data-tabella="carriere" placeholder="azienda, settore, comune"></label><output></output></div>
<div class="scorri alta"><table id="carriere"><thead><tr><th scope="col">Azienda</th><th scope="col">Comune</th><th scope="col">Settore</th><th scope="col">Cosa fa</th><th scope="col">Sito</th><th scope="col">Pagina</th></tr></thead><tbody>${con.slice(0, LIMITE).map((r) => `<tr${minuti(r)}><td>${a(r.nome, r.sito)}</td><td>${e(r.comune)}</td><td>${e(r.settore)}</td><td class="prova">${e((r.descrizione_sito || r.attivita || "").slice(0, 160))}</td><td>${e(r.stato_sito)}</td><td>${a("Apri", r.carriere)}</td></tr>`).join("")}</tbody></table></div>${con.length > LIMITE ? `<p class="nota">Qui le prime ${migliaia(LIMITE)} di ${migliaia(con.length)}.</p>` : ""}`;
}

function metodo(criteri) {
  const comeVoto = (c) => (c.ancore ? Object.entries(c.ancore).map(([k, v]) => `<b>${k}</b> ${e(v)}`).join(" · ") : c.calcolo === "punteggio_azienda" ? "dal punteggio dell'azienda" : "quota dei requisiti coperti con una prova; lingue, titoli e qualità generiche non entrano, perché le prime due hanno un criterio loro");
  const blocco = (s, titolo) => `<h3>${titolo}</h3><div class="scorri"><table><thead><tr><th scope="col">Criterio</th><th scope="col" class="num">Peso</th><th scope="col">Chi lo usa</th><th scope="col">Come si dà il voto</th></tr></thead><tbody>${s.gruppi.map((g) =>
    `<tr class="gr"><th scope="rowgroup">${e(g.nome)}</th><td class="num">${g.criteri.reduce((t, c) => t + c.peso, 0)}</td><td></td><td></td></tr>` + g.criteri.map((c) => `<tr><td>${e(c.nome)}</td><td class="num">${c.peso}</td><td>${e(c.usato_da)}</td><td class="prova">${comeVoto(c)}</td></tr>`).join("")).join("")}</tbody></table></div>
<p class="nota"><b>Limiti massimi:</b> ${[...Object.values(s.tetti), ...Object.values(s.tetti_automatici || {})].map((t) => `${e(t.nome)}: ${t.massimo}`).join(" · ")}. <b>Fasce:</b> ${s.fasce.map((f) => `${e(f.nome)} da ${f.da}`).join(" · ")}.</p>`;
  return `<p>Ogni criterio riceve un voto da 0 a 10, solo se c'è una prova. Il voto si moltiplica per il peso e la somma dà il punteggio da 1 a 100. Un dato mancante conta 5 su 10 e allarga l'intervallo. Un requisito eliminatorio mette un limite massimo, come fanno i recruiter.</p>
<p>I criteri vengono dal lavoro di recruiter e headhunter e dalle categorie di Glassdoor e kununu. <b>I pesi sono una scelta di questo metodo</b>, perché nessuno di loro pubblica i propri: si cambiano in <code>ricerche/dati/criteri.json</code>. Il punteggio aiuta a decidere dove mettere il tempo; non prevede se arriverà un'offerta.</p>
${blocco(criteri.annunci, "Annunci")}${blocco(criteri.aziende, "Aziende")}`;
}

const STILE = `
:root{color-scheme:light;--fondo:#f6f7f9;--carta:#fff;--testo:#191919;--quieto:#5d6166;--linea:#e1e4e8;--pieno:#257de0;--vuoto:#dbe9fb;--link:#1b64be;--avviso:#fff5dd;--avviso-linea:#e3b341;--l1:#84b9f3;--l2:#519ced;--l3:#257de0;--l4:#1b60b6;--l5:#0f4a96;--l6:#0a3166;--bottone:#1b60b6;--sul-bottone:#fff}
@media (prefers-color-scheme:dark){:root{color-scheme:dark;--fondo:#121314;--carta:#191919;--testo:#efefef;--quieto:#a6a9ad;--linea:#303336;--pieno:#338ced;--vuoto:#1c3352;--link:#84b9f3;--avviso:#2e2714;--avviso-linea:#8a6a1b;--l1:#1757ac;--l2:#2370cd;--l3:#3f94ef;--l4:#74b0f2;--l5:#a5ccf8;--l6:#d6e8fd;--bottone:#84b9f3;--sul-bottone:#0d2038}}
*{box-sizing:border-box}body{margin:0;background:var(--fondo);color:var(--testo);font:15px/1.5 system-ui,"Segoe UI",sans-serif}
main,header{max-width:1120px;margin:0 auto;padding:0 20px}header{padding-top:28px}h1{font-size:26px;line-height:1.2;margin:0 0 4px}h3{font-size:17px;margin:28px 0 8px}h4{font-size:14px;margin:18px 0 6px}
small{color:var(--quieto);font-size:12.5px}a{color:var(--link)}code{font-size:.92em}
nav{display:flex;gap:4px;flex-wrap:wrap;margin:20px 0 16px;border-bottom:1px solid var(--linea)}
nav button{font:inherit;color:var(--quieto);background:none;border:0;border-bottom:3px solid transparent;padding:8px 12px;cursor:pointer}nav button[aria-selected=true]{color:var(--testo);font-weight:600;border-color:var(--pieno)}
:focus-visible{outline:2px solid var(--pieno);outline-offset:2px}
.filtri{display:flex;gap:14px;flex-wrap:wrap;align-items:center;margin:0 0 12px}.filtri label{font-size:13px;color:var(--quieto)}
.filtri input,.filtri select{font:inherit;font-size:14px;color:var(--testo);background:var(--carta);border:1px solid var(--linea);border-radius:6px;padding:6px 8px;margin-left:4px}.filtri output{font-size:13px;color:var(--quieto)}
.l1{--liv:var(--l1)}.l2{--liv:var(--l2)}.l3{--liv:var(--l3)}.l4{--liv:var(--l4)}.l5{--liv:var(--l5)}.l6{--liv:var(--l6)}
.legenda{background:var(--carta);border:1px solid var(--linea);border-radius:10px;padding:14px 16px;margin:0 0 16px}.legenda h2{font-size:15px;margin:0 0 10px}.legenda p{margin:12px 0 0;font-size:13px;color:var(--quieto);max-width:100ch}
.legenda ol{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:2px}.legenda li{display:flex;flex-direction:column;padding-right:10px}.legenda i{height:10px;background:var(--liv);margin:0 -10px 8px 0}.legenda li:first-child i{border-radius:5px 0 0 5px}.legenda li:last-child{padding-right:0}.legenda li:last-child i{border-radius:0 5px 5px 0;margin-right:0}
.legenda b{font-size:18px;font-weight:650;line-height:1.2;font-variant-numeric:tabular-nums}.legenda strong{font-size:14px;font-weight:600}.legenda span{font-size:12.5px;line-height:1.4;color:var(--quieto);margin:2px 0 6px}.legenda small{margin-top:auto;font-size:12.5px;color:var(--testo)}
.viaggio{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 16px;align-items:baseline;background:var(--carta);border:1px solid var(--linea);border-radius:10px;padding:14px 16px;margin:0 0 16px}.viaggio[hidden]{display:none}.viaggio label{font-size:15px;font-weight:600}.viaggio output{font-size:18px;font-weight:650;font-variant-numeric:tabular-nums}.viaggio input,.viaggio div,.viaggio p,.viaggio small{grid-column:1/-1}
.viaggio input{width:100%;height:28px;margin:4px 0 0;accent-color:var(--pieno);cursor:pointer}.tacche{position:relative;height:18px;margin:0 8px;font-size:12px;color:var(--quieto)}.tacche span{position:absolute;left:calc(100%*var(--p));transform:translateX(-50%)}.tacche .fine{left:auto;right:-8px;transform:none}.viaggio p{margin:8px 0 2px;font-size:14px}
.scheda{background:var(--carta);border:1px solid var(--linea);border-left:6px solid var(--liv,var(--linea));border-radius:10px;margin-bottom:8px}.scheda[hidden]{display:none}
summary{display:grid;grid-template-columns:72px minmax(0,1.3fr) 104px minmax(0,1.6fr);gap:16px;align-items:center;padding:12px 16px;cursor:pointer;list-style:none}summary::-webkit-details-marker{display:none}
.voto{display:flex;flex-direction:column;align-items:center;line-height:1.1}.voto strong{font-size:30px;font-weight:650;font-variant-numeric:tabular-nums}
.chi{display:flex;flex-direction:column;min-width:0}.titolo{font-weight:600;overflow-wrap:anywhere}
.fascia{font-size:12.5px;font-weight:600;border:1px solid var(--linea);border-radius:10px;padding:3px 8px;text-align:center;white-space:nowrap;line-height:1.35}.fascia small{display:block;font-weight:400}
.gruppi{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 16px}.gruppi.g3{grid-template-columns:repeat(3,minmax(0,1fr))}.gruppi small{display:block;font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.riga{display:flex;align-items:center;gap:8px}.riga b{font-size:12.5px;font-weight:600;min-width:22px;text-align:right;font-variant-numeric:tabular-nums}
.barra{display:block;flex:1;min-width:60px;height:8px;border-radius:4px;background:var(--vuoto);overflow:hidden}.barra i{display:block;height:100%;background:var(--pieno);border-radius:0 4px 4px 0}
.corpo{border-top:1px solid var(--linea);padding:12px 16px 16px}.corpo p{margin:6px 0;max-width:80ch}.azione a{margin-left:10px}
.prepara{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:12px 0}.prepara small{flex-basis:100%;max-width:80ch}.bottone{font:inherit;font-size:14px;font-weight:600;line-height:1.3;color:var(--sul-bottone);background:var(--bottone);border:1px solid var(--bottone);border-radius:8px;padding:8px 14px;cursor:pointer;text-decoration:none}.bottone:hover{filter:brightness(1.1)}.bottone.chiaro{color:var(--link);background:none;border-color:var(--linea)}.bottone[hidden]{display:none}
.tetto{background:var(--avviso);border-left:3px solid var(--avviso-linea);padding:8px 12px;border-radius:4px}.nota{font-size:13px;color:var(--quieto);max-width:90ch}
.scorri{overflow-x:auto}.alta{max-height:70vh;overflow-y:auto;border:1px solid var(--linea);border-radius:8px;background:var(--carta)}.alta thead th{position:sticky;top:0;background:var(--carta)}
table{border-collapse:collapse;width:100%;font-size:14px}th,td{text-align:left;padding:7px 10px;border-bottom:1px solid var(--linea);vertical-align:top}thead th{font-size:12.5px;color:var(--quieto);font-weight:600}
td small{display:block}.num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.gr th,.gr td{background:var(--fondo);font-weight:600}.prova{min-width:220px;color:var(--quieto)}td .barra{width:110px;margin-top:7px}
.req{list-style:none;padding:0;margin:0}.req li{display:grid;grid-template-columns:92px 1fr;gap:10px;padding:6px 0;border-bottom:1px solid var(--linea);font-size:14px}.req b{font-weight:600;white-space:nowrap}.req em{display:block;font-style:normal;color:var(--quieto);font-size:13px}
.cifre{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}.cifre div{background:var(--carta);border:1px solid var(--linea);border-radius:10px;padding:14px 16px}.cifre strong{display:block;font-size:26px;font-weight:650;line-height:1.2}.cifre span{font-size:13px;color:var(--quieto)}
.vuoto{background:var(--carta);border:1px dashed var(--linea);border-radius:10px;padding:24px;color:var(--quieto)}footer{height:48px}
@media (max-width:760px){.legenda ol{grid-template-columns:1fr;gap:10px}.legenda li{display:grid;grid-template-columns:10px 62px minmax(0,1fr);column-gap:10px;padding:0}.legenda i,.legenda li:first-child i,.legenda li:last-child i{grid-row:1/4;height:auto;margin:0;border-radius:5px}.legenda b{grid-row:1/4;font-size:16px}.legenda strong,.legenda span,.legenda small{grid-column:3}.legenda span{margin:0}summary{grid-template-columns:60px minmax(0,1fr);gap:8px 12px}.fascia{grid-column:2;justify-self:start}.gruppi{grid-column:1/-1}.voto strong{font-size:26px}}
@media print{nav,.filtri,.prepara,.viaggio input,.tacche{display:none}section[hidden]{display:block!important}}`;

const CODICE = `
const schede=[...document.querySelectorAll('nav button')],via=document.getElementById('viaggio'),rifai=[];
// Senza data-min la distanza non si conosce: quella riga resta sempre visibile
let massimo=Infinity;const vicino=x=>!x.dataset.min||+x.dataset.min<=massimo;
function apri(id){if(via)via.parentElement.hidden=id==='metodo';for(const b of schede){const si=b.dataset.scheda===id;b.setAttribute('aria-selected',si);b.tabIndex=si?0:-1;document.getElementById(b.dataset.scheda).hidden=!si}}
schede.forEach((b,i)=>{
  b.onclick=()=>{apri(b.dataset.scheda);history.replaceState(null,'','#'+b.dataset.scheda)};
  b.onkeydown=(ev)=>{const d=ev.key==='ArrowRight'?1:ev.key==='ArrowLeft'?-1:0;if(d){const n=schede[(i+d+schede.length)%schede.length];n.focus();n.click()}};
});
if(location.hash&&document.getElementById(location.hash.slice(1)))apri(location.hash.slice(1));
for(const s of document.querySelectorAll('section')){
  const l=s.querySelector('.lista');if(!l)continue;
  const c=n=>s.querySelector('[data-filtro='+n+']'),o=s.querySelector('output');
  const aggiorna=()=>{const q=c('cerca').value.toLowerCase().trim(),f=c('fascia').value;let n=0;const v=[...l.children];
    const per=c('ordine').value,lontano=x=>x.dataset.min?+x.dataset.min:1e4;
    v.sort((x,y)=>per==='nome'?x.dataset.nome.localeCompare(y.dataset.nome):(per==='min'?lontano(x)-lontano(y):0)||y.dataset.punti-x.dataset.punti).forEach(x=>{const si=vicino(x)&&(!q||x.dataset.cerca.includes(q))&&(!f||x.dataset.fascia===f);x.hidden=!si;n+=si;l.append(x)});
    o.textContent=n+' di '+v.length};
  ['cerca','fascia','ordine'].forEach(n=>c(n).addEventListener('input',aggiorna));rifai.push(aggiorna);aggiorna();
}
for(const i of document.querySelectorAll('[data-tabella]')){
  const r=[...document.getElementById(i.dataset.tabella).tBodies[0].rows],t=r.map(x=>x.textContent.toLowerCase()),o=i.closest('.filtri').querySelector('output');
  const f=()=>{const q=i.value.toLowerCase().trim();let n=0;r.forEach((x,k)=>{const si=vicino(x)&&t[k].includes(q);x.hidden=!si;n+=si});o.textContent=n+' di '+r.length};
  i.oninput=f;rifai.push(f);f();
}
if(via){
  const mille=n=>String(n).replace(/\\B(?=(\\d{3})+(?!\\d))/g,"'"),riga=via.parentElement.querySelector('p'),detto=via.parentElement.querySelector('output'),chiave='viaggio '+location.pathname;
  const conta=(id,f)=>[...document.querySelectorAll('#'+id+' .scheda')].filter(f).length,quanti=(n,uno,molti)=>n+' '+(n===1?uno:molti);
  const muovi=()=>{const v=+via.value,tutto=v>=+via.max;massimo=tutto?Infinity:v;
    detto.textContent=tutto?'senza limite':'fino a '+v+' minuti';via.setAttribute('aria-valuetext',detto.textContent);
    rifai.forEach(f=>f());
    const via1=conta('annunci',x=>!vicino(x)),via2=conta('aziende',x=>!vicino(x)),ignoti=conta('annunci',x=>!x.dataset.min)+conta('aziende',x=>!x.dataset.min);
    const nascosti=[via1&&quanti(via1,'annuncio','annunci'),via2&&quanti(via2,'azienda','aziende')].filter(Boolean).join(' e ');
    riga.textContent=[nascosti?'Nascosti perché più lontani: '+nascosti+'.':document.querySelector('.scheda')?'Nessun posto nascosto.':'',ignoti?quanti(ignoti,'scheda','schede')+' senza una distanza sicura, per esempio da remoto: '+(ignoti===1?'resta':'restano')+' sempre in vista.':'',via.dataset.elenco&&v>+via.dataset.elenco?"L'elenco delle aziende del territorio arriva a "+via.dataset.elenco+' minuti: per allargarlo chiedi di rifare il censimento.':''].filter(Boolean).join(' ');
    const t=document.getElementById('settori');if(!t)return;
    const d=JSON.parse(t.dataset.fasce),k=tutto?1e3:v/5,somma=f=>f.reduce((s,n,i)=>i<=k?s+n:s,0),r=d.settori.map(s=>s.map(somma)),alto=Math.max(1,...r.map(x=>x[0]));
    [...t.tBodies[0].rows].forEach((x,i)=>{const s=r[i];x.hidden=!s.some(Boolean);x.querySelector('i').style.width=s[0]/alto*100+'%';x.querySelector('.barra').setAttribute('aria-label',s[0]+' aziende operative');s.forEach((n,j)=>{x.cells[j+2].textContent=mille(n)})});
    for(const c of document.querySelectorAll('[data-cifra]')){const q=c.dataset.cifra;c.textContent=mille(q==='iscritte'?somma(d.iscritte):r.reduce((s,x)=>s+x[q],0))}
  };
  // Ricorda la scelta anche quando il cruscotto si rifà, finché non cambiano il punto di partenza o i minuti detti all'inizio
  try{const [b,v]=JSON.parse(localStorage.getItem(chiave)||'[]');if(b===via.dataset.base)via.value=v}catch{}
  via.oninput=()=>{muovi();try{localStorage.setItem(chiave,JSON.stringify([via.dataset.base,via.value]))}catch{}};
  muovi();
}
// La cartella si ricava da dove sta questa pagina (<cartella>/ricerche/Cruscotto.html): niente percorsi scritti nel file
const cartella=(()=>{if(location.protocol!=='file:')return '';
  const p=decodeURIComponent(location.pathname).split('/').slice(0,-2).join('/');
  return location.host?('//'+location.host+p).replace(/\\//g,'\\\\'):/^\\/[a-z]:/i.test(p)?p.slice(1).replace(/\\//g,'\\\\'):p})();
for(const d of document.querySelectorAll('[data-richiesta]')){
  const r=d.dataset.richiesta,apre=d.querySelector('a.bottone[hidden]'),copia=d.querySelector('button');
  if(cartella){apre.href='claude://code/new?folder='+encodeURIComponent(cartella)+'&q='+encodeURIComponent(r);apre.hidden=false}
  copia.onclick=async()=>{let ok=true;
    try{await navigator.clipboard.writeText(r)}catch{const t=document.createElement('textarea');t.value=r;document.body.append(t);t.select();ok=document.execCommand('copy');t.remove()}
    copia.textContent=ok?'Copiata':'Copia non riuscita';setTimeout(()=>{copia.textContent='Copia la richiesta'},2500)};
}`;

// Ogni annuncio visto, con il suo esito: chi cerca può controllare anche ciò che è stato lasciato, e perché
function trovati(lista) {
  const righe = lista.map((x) => `<tr${Number.isFinite(x.minuti) ? ` data-min="${x.minuti}"` : ""}><td>${a(x.titolo, x.link)}</td><td>${e(x.azienda)}</td><td>${e(x.luogo || (x.zona ? "in zona" : "da verificare"))}${x.sede ? "<br><small>sede dell'azienda: il posto può essere altrove</small>" : ""}${x.oltre ? `<br><small>poco oltre il limite: ${x.oltre} min</small>` : ""}</td><td class="num">${e(data(x.data))}</td><td>${e(x.esito)}</td><td class="prova">${e(x.fonti.join(", "))}</td></tr>`);
  return `<p class="nota">Tutto quello che la ricerca ha trovato nella zona, anche ciò che è stato lasciato. Se vedi un annuncio che ti interessa e qui risulta lasciato, dillo a Claude: si rivaluta.</p><div class="filtri"><label>Cerca <input type="search" data-tabella="tabella-trovati" placeholder="titolo, azienda, luogo, esito"></label><output></output></div><div class="scorri alta"><table id="tabella-trovati"><thead><tr><th>Ruolo</th><th>Azienda</th><th>Luogo</th><th>Data</th><th>Esito</th><th>Dove</th></tr></thead><tbody>${righe.join("")}</tbody></table></div>`;
}

module.exports = ({ az, an, censimento, completo, criteri, data: giorno, distanze, misura, ricerca, visti, creato }) => {
  const schede = [
    ["annunci", `Annunci (${an.length})`, elenco(an, "annunci", criteri.annunci, "Nessun annuncio valutato: arriveranno con la prima scansione.", distanze)],
    ["aziende", `Aziende (${az.length})`, elenco(az, "aziende", criteri.aziende, "Nessuna azienda valutata: si parte dal censimento del territorio.", distanze)],
    ...(visti && visti.length ? [["trovati", `Trovati (${migliaia(visti.length)})`, trovati(visti)]] : []),
    ["territorio", "Territorio", territorio(censimento, completo, misura)],
    ["metodo", "Come si calcola", metodo(criteri)],
  ];
  const prima = an.length ? "annunci" : visti && visti.length ? "trovati" : az.length ? "aziende" : "territorio";
  return `<!DOCTYPE html>
<html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Cruscotto della ricerca</title><style>${STILE}
${fascia.STILE}</style></head>
<body><header><h1>Cruscotto della ricerca</h1><small>Aggiornato il ${e(data(giorno))}. Punteggi da 1 a 100; clicca una riga per vedere i voti che lo compongono.</small></header>
<main>${fascia.html(ricerca, creato)}<nav role="tablist">${schede.map(([id, t]) => `<button role="tab" data-scheda="${id}" aria-controls="${id}" aria-selected="${id === prima}">${e(t)}</button>`).join("")}</nav>
${viaggio(distanze)}${schede.map(([id, , html]) => `<section id="${id}" role="tabpanel"${id === prima ? "" : " hidden"}>${html}</section>`).join("\n")}</main><footer></footer><script>${CODICE}${fascia.CODICE}</script></body></html>
`;
};
