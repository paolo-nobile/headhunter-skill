// Legge le ricerche dei portali di lavoro, tutte le pagine. Ogni motore è un generatore: a ogni pagina restituisce
// { pagina, pagine, annunci: [{ titolo, azienda, luogo, cap, link, data, gemello, testo }] }. Solo lettura, una richiesta alla volta per portale.
const { attendi, collegamenti, decodifica, permesso, scarica, testoDaHtml } = require("./comune");

const RITMO = 900, MASSIMO_PAGINE = 500; // oltre, la ricerca si dichiara troncata: mai fermarsi in silenzio
const prossima = new Map(); // sito -> quando si può chiedere di nuovo
async function pagina(url, opzioni) {
  const h = new URL(url).host, adesso = Date.now(), quando = Math.max(adesso, prossima.get(h) || 0);
  prossima.set(h, quando + RITMO);
  await attendi(quando - adesso);
  for (let t = 1; ; t++) {
    try {
      const r = await scarica(url, { timeout: 25000, massimo: 8e6, ...opzioni });
      if (r.ok || r.stato === 404) return r;
      if ([401, 403, 429].includes(r.stato) || t >= 3) throw Object.assign(new Error(`il sito risponde ${r.stato}`), { blocco: [401, 403, 429].includes(r.stato) });
    } catch (e) { if (e.blocco || t >= 3) throw e; }
    await attendi(3000 * t);
  }
}
const q = encodeURIComponent, giorno = (d) => { const x = new Date(d || NaN); return isNaN(x) ? "" : x.toISOString().slice(0, 10); };
const dopo = (testo, segno) => { // l'oggetto JSON che segue una scritta nella pagina
  const i = testo.indexOf(segno); if (i < 0) throw new Error("pagina in un formato nuovo");
  const s = testo.slice(testo.indexOf("{", i)); let livello = 0, dentro = false, salta = false;
  for (let k = 0; k < s.length; k++) {
    const c = s[k];
    if (dentro) { if (salta) salta = false; else if (c === "\\") salta = true; else if (c === '"') dentro = false; }
    else if (c === '"') dentro = true; else if (c === "{") livello++;
    else if (c === "}" && !--livello) return JSON.parse(s.slice(0, k + 1));
  }
  throw new Error("pagina in un formato nuovo");
};

// I cantoni come li chiamano i portali: in tedesco negli indirizzi, con il nome comune nella ricerca di jobs.ch e jobup.ch
const CANTONI = { ZH: "zuerich", BE: "bern", LU: "luzern", UR: "uri", SZ: "schwyz", OW: "obwalden", NW: "nidwalden", GL: "glarus", ZG: "zug", FR: "freiburg", SO: "solothurn", BS: "basel-stadt", BL: "basel-landschaft", SH: "schaffhausen", AR: "appenzell-ausserrhoden", AI: "appenzell-innerrhoden", SG: "st-gallen", GR: "graubuenden", AG: "aargau", TG: "thurgau", TI: "tessin", VD: "waadt", VS: "wallis", NE: "neuenburg", GE: "genf", JU: "jura" };
// Negli indirizzi fatti a trattini ("suche-projekt-leiter") lo spazio è un trattino
const indirizzo = (p, { parola = "", cantone = "" }, n) => p.cerca.replace("{q}", p.seguente ? q(parola).replace(/%20/g, "-") : q(parola)).replace("{cantone}", CANTONI[cantone] || "").replace("{p}", n);

const MOTORI = {
  // Servizio pubblico degli uffici di collocamento: si cerca per parola e cantone, come fa la sua pagina
  async *jobroom(p, { parola }, zona) {
    const GRANDE = 100;
    for (let n = 0; n < MASSIMO_PAGINE; n++) {
      const r = await pagina(`${p.url}/jobadservice/api/jobAdvertisements/_search?page=${n}&size=${GRANDE}&sort=date_desc`, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ workloadPercentageMin: 10, workloadPercentageMax: 100, permanent: null, companyName: null, onlineSince: 60, displayRestricted: false, professionCodes: [], keywords: [parola], communalCodes: [], cantonCodes: zona.cantoni }) });
      const l = JSON.parse(r.testo);
      if (!Array.isArray(l)) throw new Error("risposta in un formato nuovo");
      yield { pagina: n + 1, pagine: l.length < GRANDE ? n + 1 : n + 2, annunci: l.map(({ jobAdvertisement: a }) => {
        const c = a.jobContent, d = (c.jobDescriptions || [])[0] || {}, luogo = c.location || {};
        return { titolo: testoDaHtml(d.title), azienda: c.company?.name, luogo: luogo.city, cap: luogo.postalCode, data: a.publication?.startDate, link: c.externalUrl || `${p.url}/job-search/${a.id}`, testo: testoDaHtml(d.description) };
      }) };
      if (l.length < GRANDE) return;
    }
  },
  // Si chiede un cantone alla volta: provato contro la lettura nazionale, non perde annunci e ne trova di più
  // Fino a un annuncio su tre è registrato senza cantone ("Basel null") e il filtro per cantone lo nasconde: si legge tutta la Svizzera e la zona si guarda dopo
  async *jobcloud(p, { parola }) {
    for (let n = 1, pagine = 1; n <= pagine && n <= MASSIMO_PAGINE; n++) {
      const m = dopo((await pagina(`${p.url}?term=${q(parola)}&page=${n}`)).testo, "__INIT__").vacancy.results.main;
      if (!m.meta.fetched) throw new Error("ricerca non eseguita dal sito");
      pagine = m.meta.numPages;
      yield { pagina: n, pagine: Math.max(1, pagine), annunci: m.results.map((x) => { const sedi = x.locations || [], l = sedi.length === 1 ? sedi[0] : {}, piu = [...new Set(sedi.map((s) => s.city).filter(Boolean))].join(" / "); return { titolo: decodifica(x.title || ""), azienda: x.company?.name, luogo: piu || decodifica(x.place || "").replace(/\s*\bnull\b/g, "").trim(), cap: l.postalCode, cantone: l.cantonCode, data: giorno(x.publicationDate), link: `${p.url}detail/${x.id}/`, gemello: x.id }; }) };
    }
  },
  // Qui il filtro per regione perde due annunci su tre: si legge tutta la Svizzera e la zona si guarda dopo
  async *next(p, { parola }) {
    for (let n = 1, pagine = 1; n <= pagine && n <= MASSIMO_PAGINE; n++) {
      let m;
      for (let t = 1; ; t++) { // ogni tanto il sito manda la pagina senza l'elenco: si richiede, non si butta la ricerca
        m = dopo((await pagina(`${p.url}/jobs?q=${q(parola)}&page=${n}`)).testo, "__NEXT_DATA__").props.pageProps.jobsSSR;
        if (m?.jobs) break;
        if (t >= 4) throw new Error(`il sito non ha dato l'elenco alla pagina ${n}`);
        await attendi(2000 * t);
      }
      pagine = Math.ceil(m.resultCount / m.pageSize);
      yield { pagina: n, pagine: Math.max(1, pagine), annunci: m.jobs.map((x) => { const c = /\b(\d{4})\s+(.+)$/.exec(x.location || ""); return { titolo: x.title, azienda: x.companyName, luogo: c ? c[2] : x.location, cap: c?.[1], data: giorno(x.datePosted), link: `${p.url}/job/${x.jobId}`, gemello: x.jcJobId }; }) };
    }
  },
  async *prospective(p) {
    const r = JSON.parse((await pagina(`${p.url}?lang=it&offset=0&limit=2000`)).testo);
    if (r.jobs.length < r.total) throw new Error(`il sito ne dà ${r.jobs.length} su ${r.total}`);
    yield { pagina: 1, pagine: 1, annunci: r.jobs.map((x) => ({ titolo: x.title, azienda: (x.attributes.verwaltungseinheit_1083842 || x.attributes.verwaltungseinheit || ["Confederazione"])[0], luogo: (x.attributes.arbeitsort || [""]).join(", "), data: giorno(x.start_date || x.date_start), link: x.links?.directlink || x.directlink || `https://jobs.admin.ch/?lang=it#/${x.id}` })) };
  },
  // Elenco dichiarato nel codice della pagina (schema.org ItemList)
  async *schema(p, { parola, cantone }) {
    const visti = new Set();
    for (let n = 1; n <= MASSIMO_PAGINE; n++) {
      const r = await pagina(indirizzo(p, { parola, cantone }, n)), voci = [];
      for (const [, x] of r.testo.matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)) { const giro = (o) => { if (!o || typeof o !== "object") return; if (o["@type"] === "ListItem" && o.item?.contentLocation) voci.push(o); Object.values(o).forEach(giro); }; try { giro(JSON.parse(x)); } catch { /* altro blocco */ } }
      const nuove = voci.filter((v) => !visti.has(v.url) && visti.add(v.url)), altra = r.testo.includes('data-testid="pagination-next-page"') && nuove.length > 0;
      const totale = +(/([\d'’&#x;]+) offene Stelle/.exec(r.testo)?.[1] || "").replace(/&#x27;|\D/g, "") || 0;
      if (n === 1 && !voci.length && totale) throw new Error("pagina in un formato nuovo");
      yield { pagina: n, pagine: altra ? Math.max(n + 1, Math.ceil(totale / 20)) : n, annunci: nuove.map((v) => { const i = v.name.lastIndexOf(" – "), a = v.item.contentLocation.address || {}; return { titolo: i > 0 ? v.name.slice(0, i) : v.name, azienda: i > 0 ? v.name.slice(i + 3) : "", luogo: String(a.addressLocality || "").replace(/^\d{4}\s+/, ""), cap: a.postalCode, data: giorno(v.item.datePublished), link: v.url }; }) };
      if (!altra) return;
    }
  },
  // Pagine normali: gli annunci sono i link con una certa forma, il resto si legge nel testo attorno
  async *elenco(p, r0) {
    // giorni: per i siti che non tolgono mai gli annunci vecchi. In ordine di data, si smette alla prima pagina tutta fuori tempo
    const re = new RegExp(p.annuncio, "i"), visti = new Set(), primo = p.primo ?? 1, soglia = p.giorni ? giorno(Date.now() - p.giorni * 864e5) : "";
    let url = indirizzo(p, r0, primo);
    for (let n = 1; n <= MASSIMO_PAGINE; n++) {
      const r = await pagina(url);
      if (r.stato === 404 && n > 1) return; // oltre l'ultima pagina
      if (r.stato === 404) throw new Error("indirizzo di ricerca cambiato");
      const nuovi = blocchi(r.testo, r.url, re).filter((a) => !visti.has(a.link) && visti.add(a.link)), annunci = nuovi.filter((a) => !a.data || a.data >= soglia);
      const avanti = /<(?:link|a)\b[^>]*rel="next"[^>]*>/i.exec(r.testo), verso = avanti && /href="([^"]+)"/.exec(avanti[0]);
      const totale = +(/<title[^>]*>\s*([\d'’]+)\s/.exec(r.testo)?.[1] || "").replace(/\D/g, "");
      // Finiti i risultati, alcuni siti continuano con annunci qualsiasi: ci si ferma al totale che dichiarano
      const altra = annunci.length > 0 && (p.seguente ? !!verso && !(totale && visti.size >= totale) : p.cerca.includes("{p}"));
      if (p.dopo) for (const a of annunci) a.attorno = `${a.titolo} ${a.dopo}`.trim(); // qui l'azienda sta dopo il titolo, e prima c'è quella dell'annuncio precedente
      yield { pagina: n, pagine: altra ? Math.max(n + 1, p.seguente && totale ? Math.ceil(totale / Math.max(annunci.length, 1)) : 0) : n, annunci };
      if (!altra) return;
      url = p.seguente ? new URL(decodifica(verso[1]), r.url).href : indirizzo(p, r0, primo + n);
    }
  },
};

const GENERICO = /^(?:jetzt bewerben|bewerben|merken|speichern|weiter(?:lesen)?|mehr(?: erfahren)?|details?|apri|leggi|candidati|vai|(?:inserat|stelle|job|anzeige|stellenangebot) (?:ansehen|anzeigen|merken)|zum (?:inserat|job)|zur stelle|voir l.(?:annonce|offre)|vedi annuncio|vacancy logo|logo|image)?$/i;
const DATA = /\b(\d{1,2})\.(\d{1,2})\.(20\d\d)\b/;
// Il titolo com'è scritto nella pagina, ritrovato a partire dall'indirizzo: contano solo lettere e cifre ("servicemonteurin-80100" = "Servicemonteur:in 80–100%").
// Davanti l'indirizzo può avere altre parole ("jobs-Schweiz-Zürich-..."), in fondo può essere tagliato
function dalNome(parole, attorno) {
  for (const lungo of [true, false]) { // ä scritta "ae" oppure "a"
    const stretto = (s, posti) => { let r = ""; [...s].forEach((c, i) => { let x = c.toLowerCase(); if (lungo) x = { ä: "ae", ö: "oe", ü: "ue" }[x] || x; x = x.replace("ß", "ss").normalize("NFD").replace(/[^a-z0-9]/g, ""); r += x; if (posti) for (const _ of x) posti.push(i); }); return r; };
    const posti = [], testo = stretto(attorno, posti), lettere = [...attorno];
    for (let k = 0; k < Math.min(5, parole.length); k++) {
      const nome = stretto(parole.slice(k).join(""));
      for (const n of [nome.length, Math.ceil(nome.length * 0.6)]) {
        const i = nome.length < 5 || (k && nome.length < 12) || (n < nome.length && n < 20) ? -1 : testo.indexOf(nome.slice(0, n));
        if (i < 0) continue;
        let fine = posti[i + n - 1] + 1;
        if (n < nome.length) while (fine < lettere.length && /[\p{L}\d]/u.test(lettere[fine])) fine++;
        while (/[)%]/.test(lettere[fine] || "") || (lettere[fine] === " " && lettere[fine + 1] === "%")) fine++;
        return lettere.slice(posti[i], fine).join("");
      }
    }
  }
  return "";
}
function blocchi(html, base, re) {
  const per = new Map(), segni = [];
  for (const m of html.matchAll(/<a\b(?:"[^"]*"|'[^']*'|[^>"'])*>[\s\S]*?<\/a>/gi)) {
    const [l] = collegamenti(m[0], base);
    if (!l || !re.test(l.url)) continue;
    const link = l.url.replace(/#.*$/, "").replace(/([?&])(?:s|pg|ref|utm_\w+|job_list_position)=[^&]*/g, "$1").replace(/[?&]+$/, ""), v = per.get(link) || { link, testi: [], attorno: "" };
    const titolo = /<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/i.exec(m[0]);
    v.testi.push(...[titolo && testoDaHtml(titolo[1]), l.testo].filter((t) => t && !GENERICO.test(t.trim()) && t.replace(DATA, "").trim().length > 3));
    segni.push({ link, da: m.index, a: m.index + m[0].length }); per.set(link, v);
  }
  // Il riquadro di un annuncio va dalla fine del link precedente all'inizio del successivo. Se il link compare più volte vale il riquadro più ricco
  segni.forEach((s, i) => {
    let x = i - 1, y = i + 1;
    while (x >= 0 && segni[x].link === s.link) x--;
    while (y < segni.length && segni[y].link === s.link) y++;
    const t = testoDaHtml(html.slice(Math.max(segni[x]?.a ?? 0, s.da - 1500), Math.min(segni[y]?.da ?? Infinity, s.a + 2500)).replace(/^[^<>]*>/, "")).replace(/\S*(?:https?:)?\/\/\S+(?:\s\d+w,?)?/g, " ").replace(/\s+/g, " "), v = per.get(s.link);
    if (t.length > v.attorno.length) v.attorno = t;
  });
  return [...per.values()].map(({ link, testi, attorno }) => {
    let strada = new URL(link).pathname; try { strada = decodeURIComponent(strada); } catch { /* resta com'è */ }
    const sigla = strada.split("/").filter((s) => /[a-z]{3}/i.test(s)).pop() || "", parole = sigla.replace(/^(?:id)?\d+-|\.id\d+$|\.html$/g, "").split(/[-_*]+/).filter(Boolean);
    const corto = testi.filter((t) => t.length >= 4 && t.length <= 140 && !DATA.test(t)).sort((x, y) => x.length - y.length)[0];
    const titolo = (corto || dalNome(parole, attorno) || parole.join(" ") || testi[0] || "").replace(/\s+(?:Pubblicato|Veröffentlicht|vor \d).*$/i, ""), i = attorno.indexOf(titolo), dopo = i < 0 ? "" : attorno.slice(i + titolo.length, i + titolo.length + 260);
    const ISO = /\b20\d\d-\d\d-\d\d\b/, sue = [dopo, attorno].find((t) => DATA.test(t) || ISO.test(t)) || "", g = DATA.exec(sue), iso = ISO.exec(sue); // prima del titolo c'è spesso la data dell'annuncio precedente
    const c = /(?<![\d.])(?:CH-)?((?!202\d)[1-9]\d{3})\s+(\p{Lu}[\p{L}.'’-]+(?:\s(?:\p{Lu}|[a-z]{1,3}\s\p{Lu})[\p{L}.'’-]+)?)/u.exec(dopo || attorno);
    return { titolo, azienda: "", luogo: c ? c[2] : "", cap: c?.[1], attorno: attorno.slice(0, 400), dopo, data: g ? `${g[3]}-${g[2].padStart(2, "0")}-${g[1].padStart(2, "0")}` : iso ? iso[0] : "", link };
  });
}

// Le ricerche da fare su un portale: ogni parola, ogni parola in ogni cantone, ogni cantone, oppure una sola che legge tutto
function ricerche(p, parole, zona) {
  const perCantone = /\{cantone\}/.test(p.cerca || ""), perParola = !(p.motore === "prospective" || (p.motore === "elenco" && !p.cerca.includes("{q}")));
  const cantoni = perCantone ? zona.cantoni.filter((c) => CANTONI[c]) : [""];
  return (perParola ? parole : [""]).flatMap((parola) => cantoni.map((cantone) => ({ chiave: [parola, cantone].filter(Boolean).join(" · ") || "tutto", parola, cantone })));
}
async function* leggi(p, ricerca, zona) {
  const prova = p.cerca ? indirizzo(p, ricerca, p.primo ?? 1) : p.url, si = await permesso(prova);
  if (si === null) throw new Error("il sito non risponde");
  if (!si) throw Object.assign(new Error("il sito chiede ai programmi di non leggere questa pagina"), { blocco: true });
  yield* MOTORI[p.motore](p, ricerca, zona);
}
module.exports = { MASSIMO_PAGINE, blocchi, dalNome, leggi, ricerche };
