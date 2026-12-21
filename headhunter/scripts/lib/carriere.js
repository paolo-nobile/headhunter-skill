// Riconoscere una pagina "lavora con noi" e leggerne gli annunci.
const { collegamenti, decodifica, normale, scarica, testoDaHtml } = require("./comune");

// Testo del link o indirizzo che porta alle offerte di lavoro (it, de, fr, en)
const TESTO = /lavora(?:re)? (?:con|per|da) noi|lavorare (?:in|a|alla|presso)\b|carrier[ae]\b|posizioni aperte|posti vacanti|posti di lavoro|offert[ae] di (?:lavoro|impiego)|opportunit[aà] (?:di lavoro|professionali|di carriera)|unisciti a noi|concorsi|karriere|offene stellen|stellen(?:angebote|markt|ausschreibungen)?\b|freie stellen|arbeiten (?:bei|f[uü]r)|carri[eè]res?\b|offres d.emploi|emplois?\b|recrutement|(?:nous )?rejoi(?:ndre|gnez)|postes (?:ouverts|vacants)|\bcareers?\b|\bjobs?\b|job opportunities|join (?:us|our team|the team)|work (?:with|for|at) us|vacanc(?:y|ies)|open positions|we.re hiring/i;
const INDIRIZZO = /(?:^|[\/._-])(?:lavora-?con-?noi|carrier[ae]|posizioni-aperte|offerte-(?:di-)?lavoro|concorsi|karriere|stellen(?:angebote|markt)?|offene-stellen|carrieres?|emplois?|recrutement|nous-rejoindre|careers?|jobs?|join-us|work-with-us|vacanc(?:y|ies)|open-positions)(?:[\/._?#-]|$)|\/lavoro\/?$/i;
// Link che sembrano offerte ma non lo sono
const FALSO = /concorsi? (?:a premi|fotografic)|steve jobs|job ?dating|\bblog\b|\/news\/|\/notizie\/|privacy|datenschutz|instagram\.|facebook\.|youtube\.|twitter\.|tiktok\.|\.xml(?:$|\?)|guidance|coaching|counsell?ing|orientamento|webinar|\/meet-|cavallo|lavorare-in-svizzera|\.pdf(?:$|\?)|\/(?:contatti|kontakt|contact)\/?$|#$/i;

// Sistemi di candidatura: se il link porta qui, la pagina carriere è sicura
const SISTEMI = [
  ["greenhouse", /(?:boards|job-boards)(?:\.eu)?\.greenhouse\.io\/(?:embed\/job_board\?for=)?([\w-]+)/i],
  ["lever", /jobs(?:\.eu)?\.lever\.co\/([\w-]+)/i],
  ["smartrecruiters", /(?:careers|jobs)\.smartrecruiters\.com\/([\w-]+)/i],
  ["recruitee", /([\w-]+)\.recruitee\.com/i],
  ["workable", /apply\.workable\.com\/([\w-]+)/i],
  ["personio", /([\w-]+)\.jobs\.personio\.(?:de|com)/i],
  ["ashby", /jobs\.ashbyhq\.com\/([\w.%-]+)/i],
  ["teamtailor", /([\w-]+)\.teamtailor\.com/i],
  ["workday", /([\w-]+)\.(wd\d+)\.myworkdayjobs\.com\/(?:[a-z]{2}-[A-Z]{2}\/)?([\w-]+)/i],
  ["altro", /umantis\.com|ostendis\.com|refline\.ch|prospective\.ch|dualoo\.com|softgarden\.io|join\.com\/companies|abaservices\.ch|abacuscity|successfactors\.|icims\.com|taleo\.net|bamboohr\.com|breezy\.hr|jobvite\.com|onlyfy\.jobs|solique\.ch|rexx-systems|concludis|talentsoft|cornerstoneondemand|inrecruiting|altamiraweb|zucchetti.*(?:job|recruit)|allibo\.com|ncorehr/i],
];
function sistema(url) {
  for (const [nome, re] of SISTEMI) { const m = re.exec(url); if (m) return { nome, chiavi: m.slice(1).map((k) => decodeURIComponent(k)) }; }
  return null;
}

// Il link migliore verso le offerte tra quelli di una pagina, oppure null
function linkCarriere(html, base) {
  let migliore = null, punti = 0;
  for (const l of collegamenti(html, base)) {
    if (FALSO.test(l.url) || FALSO.test(l.testo)) continue;
    let u; try { u = new URL(l.url); } catch { continue; }
    let p = 0;
    if (sistema(l.url)) p += 5;
    if (l.testo.length < 60 && TESTO.test(l.testo)) p += 4;
    if (INDIRIZZO.test(u.pathname)) p += 3;
    if (/^(?:jobs?|careers?|karriere|carriere|lavoro)\./i.test(u.hostname)) p += 3;
    if (p >= 3) p -= Math.min(1.5, u.pathname.split("/").filter(Boolean).length * 0.3);
    if (p > punti) { punti = p; migliore = l.url; }
  }
  return punti >= 2 ? migliore : null;
}

// ---------- lettura degli annunci ----------
const json = async (url, opzioni) => { const r = await scarica(url, { timeout: 20000, massimo: 2e7, ...opzioni }); if (!r.ok) throw new Error("risposta " + r.stato); return JSON.parse(r.testo); };
async function daFeed(url) {
  const r = await scarica(url, { timeout: 15000 });
  if (!r.ok) throw new Error("risposta " + r.stato);
  const campo = (x, n) => decodifica((new RegExp(`<${n}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${n}>`).exec(x) || [])[1] || "").trim();
  return [...r.testo.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, x]) => ({ titolo: campo(x, "title"), luogo: [...new Set([campo(x, "tt:city"), campo(x, "tt:country")])].filter(Boolean).join(", "), link: campo(x, "link"), data: (() => { const d = new Date(campo(x, "pubDate")); return isNaN(d) ? "" : d.toISOString(); })() }));
}
const LETTORI = {
  teamtailor: async (_, url) => daFeed(new URL("/jobs.rss", url).href),
  greenhouse: async ([k]) => (await json(`https://boards-api.greenhouse.io/v1/boards/${k}/jobs`)).jobs.map((j) => ({ titolo: j.title, luogo: j.location?.name, link: j.absolute_url, data: j.first_published || j.updated_at })),
  lever: async ([k], url) => (await json(`https://api${/\.eu\./.test(url) ? ".eu" : ""}.lever.co/v0/postings/${k}?mode=json`)).map((j) => ({ titolo: j.text, luogo: j.categories?.location, link: j.hostedUrl, data: new Date(j.createdAt).toISOString() })),
  smartrecruiters: async ([k]) => {
    const out = [];
    for (let da = 0; da < 1000; da += 100) {
      const r = await json(`https://api.smartrecruiters.com/v1/companies/${k}/postings?limit=100&offset=${da}`);
      out.push(...r.content.map((j) => ({ titolo: j.name, luogo: [j.location?.city, j.location?.country].filter(Boolean).join(", "), link: `https://jobs.smartrecruiters.com/${k}/${j.id}`, data: j.releasedDate })));
      if (da + 100 >= r.totalFound) break;
    }
    return out;
  },
  recruitee: async ([k]) => (await json(`https://${k}.recruitee.com/api/offers/`)).offers.map((j) => ({ titolo: j.title, luogo: j.location || [j.city, j.country].filter(Boolean).join(", "), link: j.careers_url, data: j.published_at })),
  workable: async ([k]) => (await json(`https://apply.workable.com/api/v1/widget/accounts/${k}`)).jobs.map((j) => ({ titolo: j.title, luogo: [j.city, j.country].filter(Boolean).join(", "), link: j.url, data: j.published_on })),
  personio: async (_, url) => {
    const r = await scarica(new URL("/xml", url).href, { timeout: 20000 });
    if (!r.ok) throw new Error("risposta " + r.stato);
    const campo = (x, n) => decodifica((new RegExp(`<${n}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${n}>`).exec(x) || [])[1] || "").trim();
    return [...r.testo.matchAll(/<position>([\s\S]*?)<\/position>/g)].map(([, x]) => ({ titolo: campo(x, "name"), luogo: campo(x, "office"), link: new URL("/job/" + campo(x, "id"), url).href, data: campo(x, "createdAt") }));
  },
  ashby: async ([k]) => (await json(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(k)}`)).jobs.map((j) => ({ titolo: j.title, luogo: j.location, link: j.jobUrl, data: j.publishedAt })),
  workday: async ([azienda, server, sito], url) => {
    const base = `https://${azienda}.${server}.myworkdayjobs.com`, out = [];
    for (let da = 0; da < 200; da += 20) {
      const r = await json(`${base}/wday/cxs/${azienda}/${sito}/jobs`, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ appliedFacets: {}, limit: 20, offset: da, searchText: new URL(url).searchParams.get("q") || "" }) });
      out.push(...(r.jobPostings || []).map((j) => ({ titolo: j.title, luogo: j.locationsText, link: `${base}/${sito}${j.externalPath}`, data: "" })));
      if (da + 20 >= (r.total || 0)) break;
    }
    return out;
  },
};

// Annunci dichiarati nel codice della pagina (schema.org JobPosting)
function daSchema(html, base) {
  const out = [];
  const visita = (x) => {
    if (Array.isArray(x)) return x.forEach(visita);
    if (!x || typeof x !== "object") return;
    if ([].concat(x["@type"] || []).includes("JobPosting") && x.title) {
      const l = [].concat(x.jobLocation || [])[0]?.address;
      let link = base; try { if (typeof x.url === "string") link = new URL(x.url, base).href; } catch { /* resta la pagina */ }
      out.push({ titolo: decodifica(String(x.title)), luogo: typeof l === "string" ? l : l?.addressLocality || "", link, data: x.datePosted || "" });
    }
    Object.values(x).forEach(visita);
  };
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) { try { visita(JSON.parse(m[1])); } catch { /* blocco non valido */ } }
  return out;
}

// Un titolo di annuncio si riconosce da percentuale, (m/f/d) o da un nome di mestiere
const GENERE = /\((?:[mfwdhx][\/|, ]){1,3}[mfwdhx]\)|\b\d{2,3}\s?(?:-|–|a|bis|à)?\s?\d{0,3}\s?%|\bm\/[wf]\b/i;
const MESTIERE = /\b(?:manager|specialist[ae]?|assistent[ei]?|assistant|coordinator|coordinat(?:ore|rice)|responsabil[ei]|direttor[ei]|direttrice|director|head of|lead|officer|engineer|ingegner[ei]|ingenieur|developer|sviluppat(?:ore|rice)|entwickler|analyst|analista|consultant|consulente|berater|impiegat[oaie]|collaborat(?:ore|rice|ori)|mitarbeiter|sachbearbeiter|addett[oaie]|tecnic[oaie]|techniker|technician|operat(?:ore|rice|or|ori)|apprendist[aei]|lernende|apprenti|stage|stagista|praktikant|intern(?:ship)?|infermier[ei]|pflege|medic[oi]|arzt|autist[aei]|chauffeur|cuoc[oa]|chef|koch|camerier[ei]|receptionist|magazzinier[ei]|vendit(?:ore|rice)|verk[aä]ufer|designer|architett[oa]|architekt|contabil[ei]|buchhalter|comptable|controller|accountant|segretari[oa]|educat(?:ore|rice)|docente|ricercat(?:ore|rice)|researcher|postdoc|meccanico|elettricista|montat(?:ore|ori)|monteur|supervisor|planner|buyer|copywriter|editor|giornalista)\b/i;
// Da soli questi temi indicano un reparto o un filtro, non un posto: valgono solo se il link porta a un annuncio
const TEMA = /\b(?:marketing|communications?|comunicazione|kommunikation|social media|sales|vendite|product|project|logisti[ck]a?|finanz[ae]|finance)\b/i;
const ANNUNCIO = /\/(?:jobs?|job-offer|stellen?|offene-stellen|annunc[io]|posizion[ei]|vacanc(?:y|ies)|offres?|emplois?|careers?|position)\/[^/?#]{6,}/i;
const NAVIGAZIONE = /^(?:social media$|social$|home|menu|contatti|contact|kontakt|news|chi siamo|about|privacy|cookie|login|scopri|leggi|read more|mehr|apply|candidati|invia|tutti|all|alle|prodotti|products|servizi|services|lavora con noi|carriera|careers?|jobs?|karriere)\b.{0,25}$/i;

// Parole che i siti mettono attorno al titolo ("Read full details about role: …", "… Vedi annuncio")
const CONTORNO = /^(?:read (?:full |more )?(?:details )?about(?: (?:the )?role)?|mehr (?:über|zu|erfahren)|scopri di più su|maggiori informazioni su|en savoir plus sur)\s*:?\s+|\s+(?:vedi annuncio|vai all'annuncio|scopri di più|saperne di più|read more|learn more|click to visit page|zum inserat|mehr erfahren|en savoir plus|voir l'offre)\.?$/gi;

function daLink(html, base) {
  const visti = new Set(), out = [], sito = new URL(base).host.replace(/^www\./, "");
  for (const l of collegamenti(html, base)) {
    const u = new URL(l.url), dominio = u.host.replace(/^www\./, "");
    if (dominio !== sito && !dominio.endsWith("." + sito) && !sito.endsWith("." + dominio) && !sistema(l.url)) continue; // link verso altri siti
    const t = l.testo.replace(CONTORNO, "").trim();
    if (t.length < 6 || t.length > 140 || NAVIGAZIONE.test(t) || FALSO.test(l.url)) continue;
    if (!GENERE.test(t) && !((MESTIERE.test(t) || (TEMA.test(t) && ANNUNCIO.test(u.pathname))) && t.includes(" "))) continue;
    const k = normale(t); if (visti.has(k)) continue; visti.add(k);
    out.push({ titolo: t, luogo: "", link: l.url, data: "" });
  }
  // Titoli scritti nella pagina senza link proprio: solo se non ci sono annunci con il link,
  // altrimenti si raccolgono filtri e reparti
  if (out.length >= 3) return out;
  for (const m of html.matchAll(/<(h[2-5]|strong|summary|button)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    const t = testoDaHtml(m[2]).replace(CONTORNO, "").trim();
    if (t.length < 6 || t.length > 110 || NAVIGAZIONE.test(t)) continue;
    if (!GENERE.test(t) && !(MESTIERE.test(t) && t.includes(" ") && t.split(" ").length <= 9)) continue;
    const k = normale(t); if (visti.has(k)) continue; visti.add(k);
    out.push({ titolo: t, luogo: "", link: base, data: "" });
  }
  return out;
}

// Restituisce { come, annunci, testo, daBrowser }. come: "sistema X", "schema", "pagina", "nessuno"
async function leggiCarriere(url) {
  let s = sistema(url);
  if (s && LETTORI[s.nome]) return { come: s.nome, annunci: await LETTORI[s.nome](s.chiavi, url), testo: "", daBrowser: false };
  const r = await scarica(url, { timeout: 15000 });
  if (!r.ok) throw new Error("risposta " + r.stato);
  s = sistema(r.url);
  if (!(s && LETTORI[s.nome])) for (const [nome, re] of SISTEMI) { // sistema incorporato nella pagina
    if (!LETTORI[nome]) continue;
    const m = re.exec(r.testo); if (m) { s = { nome, chiavi: m.slice(1), url: "https://" + m[0].replace(/^https?:\/\//, "") }; break; }
  }
  if (s && LETTORI[s.nome]) { try { return { come: s.nome, annunci: await LETTORI[s.nome](s.chiavi, s.url || r.url), testo: "", daBrowser: false }; } catch { /* si prova con la pagina */ } }
  // Teamtailor su un dominio dell'azienda: l'elenco completo sta nel suo feed
  if (/teamtailor/i.test(r.testo)) { try { const f = await daFeed(new URL("/jobs.rss", r.url).href); if (f.length) return { come: "teamtailor", annunci: f, testo: "", daBrowser: false }; } catch { /* si prova con la pagina */ } }
  const testo = testoDaHtml(r.testo);
  const schema = daSchema(r.testo, r.url);
  if (schema.length) return { come: "schema", annunci: schema, testo, daBrowser: false };
  const link = daLink(r.testo, r.url);
  // Poco testo e niente annunci: la pagina si compone nel browser, uno script non la vede
  return { come: link.length ? "pagina" : "nessuno", annunci: link, testo, daBrowser: !link.length && (testo.length < 600 || (!!s && s.nome === "altro")) };
}

module.exports = { leggiCarriere, linkCarriere, sistema, FALSO, INDIRIZZO, TESTO };
