// Riconoscere una pagina "lavora con noi" e leggerne gli annunci.
const { attendi, collegamenti, decodifica, normale, permesso, scarica, testoDaHtml } = require("./comune");

// Testo del link o indirizzo che porta alle offerte di lavoro (it, de, fr, en)
const TESTO = /lavora(?:re)? (?:con|per|da) noi|lavorare (?:in|a|alla|presso)\b|carrier[ae]\b|posizioni aperte|posti vacanti|posti di lavoro|offert[ae] di (?:lavoro|impiego)|opportunit[aà] (?:di lavoro|professionali|di carriera)|unisciti a noi|concorsi|karriere|offene stellen|stellen(?:angebote|markt|ausschreibungen)?\b|freie stellen|arbeiten (?:bei|f[uü]r)|carri[eè]res?\b|offres d.emploi|emplois?\b|recrutement|(?:nous )?rejoi(?:ndre|gnez)|postes (?:ouverts|vacants)|\bcareers?\b|\bjobs?\b|job opportunities|join (?:us|our team|the team)|work (?:with|for|at) us|vacanc(?:y|ies)|open positions|we.re hiring/i;
const INDIRIZZO = /(?:^|[\/._-])(?:lavora-?con-?noi|carrier[ae]|posizioni-aperte|offerte-(?:di-)?lavoro|concorsi|karriere|stellen(?:angebote|markt)?|offene-stellen|carrieres?|emplois?|recrutement|nous-rejoindre|careers?|jobs?|join-us|work-with-us|vacanc(?:y|ies)|open-positions)(?:[\/._?#-]|$)|\/lavoro\/?$/i;
// Link che sembrano offerte ma non lo sono
const FALSO = /concorsi? (?:a premi|fotografic)|steve jobs|job ?dating|\bblog\b|\/news\/|\/notizie\/|randstad\.[a-z.]+\/(?:[a-z]{2}\/)?jobs\/(?:s2?|r|re|jt|q)-|privacy|datenschutz|instagram\.|facebook\.|youtube\.|twitter\.|tiktok\.|\.xml(?:$|\?)|guidance|coaching|counsell?ing|orientamento|webinar|\/meet-|cavallo|lavorare-in-svizzera|\.pdf(?:$|\?)|\/(?:contatti|kontakt|contact)\/?$|#$/i;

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
  ["altro", /umantis\.com|ostendis\.com|refline\.ch|prospective\.ch|dualoo\.com|softgarden\.io|join\.com\/companies|abaservices\.ch|abacuscity|successfactors\.|icims\.com|taleo\.net|bamboohr\.com|breezy\.hr|jobvite\.com|onlyfy\.jobs|solique\.ch|rexx-systems|concludis|talentsoft|cornerstoneondemand|inrecruiting|altamiraweb|zucchetti.*(?:job|recruit)|allibo\.com|ncorehr|intervieweb\.it/i],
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
  const r = await scarica(url, { timeout: 30000, massimo: 3e7 });
  if (!r.ok) throw new Error("risposta " + r.stato);
  const campo = (x, n) => decodifica((new RegExp(`<${n}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${n}>`).exec(x) || [])[1] || "").trim();
  return [...r.testo.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, x]) => ({ titolo: campo(x, "title"), luogo: [...new Set([campo(x, "tt:city"), campo(x, "tt:country")])].filter(Boolean).join(", "), link: campo(x, "link"), data: (() => { const d = new Date(campo(x, "pubDate")); return isNaN(d) ? "" : d.toISOString(); })() }));
}
// SuccessFactors sta quasi sempre su un indirizzo dell'azienda, si riconosce solo dal codice, e la pagina elenca pochi posti alla volta.
// L'elenco completo è nel suo feed, con il luogo tra parentesi in fondo al titolo e ogni posto ripetuto per lingua
const SUCCESSFACTORS = /rmkcdn\.successfactors|\.jobs\.hr\.cloud\.sap/i;
async function daSuccessFactors(url) {
  const visti = new Map();
  for (const x of await daFeed(new URL("/sitemal.xml", url).href)) {
    const m = /^([\s\S]*\S)\s*\(([^()]*,[^()]*)\)$/.exec(x.titolo), y = m ? { ...x, titolo: m[1], luogo: m[2] } : x, k = `${normale(y.titolo)}|${normale(y.luogo)}`;
    if (!visti.has(k)) visti.set(k, y);
  }
  return [...visti.values()];
}
// Il gestionale di molte agenzie (jobs.php): prima risponde con due righe di codice che riaprono la pagina, e l'elenco esce solo a chi conserva la sessione.
// Dichiara quanti annunci ha in tutto, quindi si sa sempre se la lettura è completa
const SALA_ATTESA = /location\.href\s*=\s*\w+\s*\+\s*["'][?&]source=/;
async function daSalaAttesa(r) {
  const u = new URL("/jobs.php", r.url), out = new Map();
  if ((await permesso(u.href)) === false) return null;
  let sessione = "", totale = null;
  const apri = async (q) => { const x = await scarica(u.href + q, { timeout: 20000, headers: sessione ? { Cookie: sessione } : {} }); if (!x.ok) throw new Error("risposta " + x.stato); sessione = sessione || x.sessione; return x; };
  await apri("?source=direct");
  for (let n = 1; n <= 200; n++) {
    let x = null; for (let prova = 1; prova <= 3 && !x; prova++) { if (prova > 1) await attendi(2000 * prova); x = await apri(`?source=direct&page=${n}`).catch(() => null); }
    if (!x) break;
    const q = /(\d+)\s+(?:annunci totali|total (?:jobs|ads)|annonces? au total|anzeigen insgesamt)/i.exec(testoDaHtml(x.testo).replace(/\s+/g, " ")), prima = out.size;
    if (q) totale = +q[1];
    for (const p of x.testo.split(/(?=<a[^>]+href=["'][^"']*view-job\.php)/i).slice(1)) {
      const m = /^<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i.exec(p), titolo = m && testoDaHtml(m[2]).trim(); if (!titolo) continue;
      const link = new URL(decodifica(m[1]), x.url), l = /<\/label>\s*<\/th>\s*<td[^>]*>([\s\S]*?)<\/td>/i.exec(p), k = link.searchParams.get("id") || link.href;
      if (!out.has(k)) out.set(k, { titolo, luogo: l ? testoDaHtml(l[1]).replace(/\s+/g, " ").replace(/ ,/g, ",").split(" - ")[0].trim() : "", link: link.href, data: "" });
    }
    if (out.size === prima || (totale !== null && out.size >= totale)) break;
    await attendi(400);
  }
  if (totale === null) return null;
  return { come: "jobs.php", annunci: parziale([...out.values()], totale), testo: "", daBrowser: false };
}
// Un elenco troppo lungo o interrotto non si tace: chi legge deve sapere quanti annunci mancano
const parziale = (out, totale) => Object.assign(out, totale > out.length ? { parziale: `letti ${out.length} annunci su ${totale}` } : {});
const LETTORI = {
  teamtailor: async (_, url) => daFeed(new URL("/jobs.rss", url).href),
  greenhouse: async ([k]) => (await json(`https://boards-api.greenhouse.io/v1/boards/${k}/jobs`)).jobs.map((j) => ({ titolo: j.title, luogo: j.location?.name, link: j.absolute_url, data: j.first_published || j.updated_at })),
  lever: async ([k], url) => (await json(`https://api${/\.eu\./.test(url) ? ".eu" : ""}.lever.co/v0/postings/${k}?mode=json`)).map((j) => ({ titolo: j.text, luogo: j.categories?.location, link: j.hostedUrl, data: new Date(j.createdAt).toISOString() })),
  smartrecruiters: async ([k]) => {
    const out = [];
    let totale = 0;
    for (let da = 0; da < 5000; da += 100) {
      const r = await json(`https://api.smartrecruiters.com/v1/companies/${k}/postings?limit=100&offset=${da}`);
      out.push(...r.content.map((j) => ({ titolo: j.name, luogo: [j.location?.city, j.location?.country].filter(Boolean).join(", "), link: `https://jobs.smartrecruiters.com/${k}/${j.id}`, data: j.releasedDate })));
      totale = r.totalFound || 0;
      if (da + 100 >= totale) break;
    }
    return parziale(out, totale);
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
    let totale = 0, attese = 0;
    for (let da = 0; da < 2000; da += 20) {
      let r; try { r = await json(`${base}/wday/cxs/${azienda}/${sito}/jobs`, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ appliedFacets: {}, limit: 20, offset: da, searchText: new URL(url).searchParams.get("q") || "" }) }); } catch (e) {
        // Troppe richieste: si aspetta quanto serve al sito, due volte al massimo
        if (/429/.test(e.message) && attese++ < 2) { await attendi(20000); da -= 20; continue; }
        if (!out.length) throw e; break;
      }
      out.push(...(r.jobPostings || []).map((j) => ({ titolo: j.title, luogo: j.locationsText, link: `${base}/${sito}${j.externalPath}`, data: "" })));
      totale ||= r.total || 0; // il totale vero sta solo nella prima risposta, poi il sito scrive 0
      if (da + 20 >= totale || !r.jobPostings?.length) break;
      await attendi(500);
    }
    return parziale(out, totale);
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
      const testo = String(x.description || "");
      let link = base; try { if (typeof x.url === "string") link = new URL(x.url, base).href; } catch { /* resta la pagina */ }
      out.push({ titolo: decodifica(String(x.title)), luogo: typeof l === "string" ? l : l?.addressLocality || "", link, data: x.datePosted || "", ...(testo && { testo }) });
    }
    Object.values(x).forEach(visita);
  };
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) { try { visita(JSON.parse(m[1])); } catch { /* blocco non valido */ } }
  return out;
}

// Un titolo di annuncio si riconosce da percentuale, (m/f/d) o da un nome di mestiere
const GENERE = /\((?:[mfwdhx][\/|, ]){1,3}[mfwdhx]\)|\b\d{2,3}\s?(?:-|–|a|bis|à)?\s?\d{0,3}\s?%|\b(?:m\/[wf]|w\/m|h\/f|f\/[hm])(?:\/[dx])?\b/i;
const MESTIERE = /\b(?:manager|specialist[ae]?|assistent[ei]?|assistant|coordinator|coordinat(?:ore|rice)|responsabil[ei]|direttor[ei]|direttrice|director|head of|lead|officer|engineer|ingegner[ei]|ingenieur|developer|sviluppat(?:ore|rice)|entwickler|analyst|analista|consultant|consulente|berater|impiegat[oaie]|collaborat(?:ore|rice|ori)|mitarbeiter|sachbearbeiter|addett[oaie]|tecnic[oaie]|techniker|technician|operat(?:ore|rice|or|ori)|apprendist[aei]|lernende|apprenti|stage|stagista|praktikant|intern(?:ship)?|infermier[ei]|pflege|medic[oi]|arzt|autist[aei]|chauffeur|cuoc[oa]|chef|koch|camerier[ei]|receptionist|magazzinier[ei]|vendit(?:ore|rice)|verk[aä]ufer|designer|architett[oa]|architekt|contabil[ei]|buchhalter|comptable|controller|accountant|segretari[oa]|educat(?:ore|rice)|docente|ricercat(?:ore|rice)|researcher|postdoc|meccanico|elettricista|montat(?:ore|ori)|monteur|supervisor|planner|buyer|copywriter|editor|giornalista)\b/i;
// Da soli questi temi indicano un reparto o un filtro, non un posto: valgono solo se il link porta a un annuncio
const TEMA = /\b(?:marketing|communications?|comunicazione|kommunikation|social media|sales|vendite|product|project|logisti[ck]a?|finanz[ae]|finance)\b/i;
const ANNUNCIO = /\/(?:jobs?|job-offer|stellen?|offene-stellen|annuncio?|posizion[ei]|vacanc(?:y|ies)|offres?|emplois?|careers?|position)\/[^/?#]{6,}/i;
// Un indirizzo con la cartella degli annunci e un numero porta a un annuncio anche se il titolo è una parola sola ("Grafico")
const NUMERO = /[?&](?:id_?annuncio|job_?(?:req_?)?id|vacancy_?id|posting_?id|stellen_?id|offer_?id)=[1-9]\d*/i;
const PULSANTE = /^(?:learn|find out|read) more\b|^(?:job-?|zum |zur |zu den |mehr |more |view |see |vedi |vai |voir |plus de )?(?:details?|dettagli[oa]?|détails?|inserat|stelle|job|annuncio|offerta|offre|l'offre|posizione)\b(?: (?:anzeigen|ansehen|anschauen|lesen|completo|completa))?\W*$|\b(?:anzeigen|ansehen|bewerben|apply|postuler|candidati|candidarsi|weiterlesen)\b.{0,8}$|^(?:teilen|share|drucken|stampa|merken)\W*$/i;
const SPONTANEA = /(?:unsolicited|speculative|spontaneous) application|candidatur[ae] spontane|candidature spontan|(?:spontan|initiativ|blind)bewerbung/i;
const CARTELLA = String.raw`\/(?:jobs?|job-?(?:offers?|details?|posting)|stellen?(?:angebote?)?|offene-stellen|annuncio?(?:-di-lavoro)?|offert[ae](?:-(?:di-)?lavoro)?|posizion[ei](?:-aperte)?|vacanc(?:y|ies)|offres?(?:-d-?emplois?)?|emplois?|positions?)\/`;
const NUMERATO = new RegExp(CARTELLA + String.raw`(?:[^?#]*\/)?[^/?#]*\d{4,}[^/?#]*(?:\/[^/?#]*)?\/?$`, "i");
const NAVIGAZIONE = /^(?:social media$|social$|home|menu|contatti|contact|kontakt|news|chi siamo|about|privacy|cookie|login|scopri|leggi|read more|mehr|apply|candidati|invia|tutti|all|alle|prodotti|products|servizi|services|lavora con noi|carriera|careers?|jobs?|karriere)\b.{0,25}$/i;

// Parole che i siti mettono attorno al titolo ("Read full details about role: …", "… Vedi annuncio")
const CONTORNO = /^(?:read (?:full |more )?(?:details )?about(?: (?:the )?role)?|mehr (?:über|zu|erfahren)|scopri di più su|maggiori informazioni su|en savoir plus sur)\s*:?\s+|\s+(?:vedi annuncio|vai all'annuncio|scopri di più|saperne di più|read more|learn more|click to visit page|zum inserat|mehr erfahren|en savoir plus|voir l'offre)\.?$/gi;

function daLink(html, base) {
  const visti = new Set(), out = [], sito = new URL(base).host.replace(/^www\./, "");
  for (const l of collegamenti(html, base)) {
    const u = new URL(l.url), dominio = u.host.replace(/^www\./, "");
    if (dominio !== sito && !dominio.endsWith("." + sito) && !sito.endsWith("." + dominio) && !sistema(l.url)) continue; // link verso altri siti
    const t = l.testo.replace(CONTORNO, "").trim();
    const numerato = (NUMERATO.test(u.pathname) || NUMERO.test(u.search)) && /\p{L}{4}/u.test(t) && !PULSANTE.test(t);
    if ((t.length < 6 && !numerato) || t.length > 140 || NAVIGAZIONE.test(t) || SPONTANEA.test(t) || FALSO.test(l.url)) continue;
    if (!numerato && !GENERE.test(t) && !((MESTIERE.test(t) || (TEMA.test(t) && ANNUNCIO.test(u.pathname))) && t.includes(" "))) continue;
    // "Titolo Agenzia, Svizzera, Aarau, Ag": il luogo in coda serve a sapere se il posto è vicino
    const coda = /, (?:svizzera|schweiz|suisse|switzerland), ([^,]{2,40}(?:, [^,]{2,20})?)$/i.exec(t), titolo = coda ? t.slice(0, coda.index) : t;
    const k = normale(t); if (visti.has(k)) continue; visti.add(k);
    out.push({ titolo, luogo: coda ? coda[1].replace(/, \p{L}{2}$/u, (s) => s.toUpperCase()) : "", link: l.url, data: "" });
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

// ---------- le pagine dopo la prima ----------
const AVANTI = /^(?:next(?: page)?|weiter|nächste(?: seite)?|avanti|successiv[aeo]|seguente|prossima|(?:page )?suivante?|[›»>→])\W*$/i;
const ALTRI = /(?:load|show|view) more (?:jobs|positions|results|vacancies|offers)|(?:mehr|weitere) (?:stellen|jobs|ergebnisse|angebote) (?:laden|anzeigen)|(?:mostra|carica|vedi) altr[ie] (?:lavori|offerte|posizioni|annunci|risultati)|(?:voir|afficher) plus d['e]\s?(?:offres|postes|emplois)/i;
const QUANTI = /(?:visualizzati|risultati|annunci|offerte|posizioni|ergebnisse|treffer|showing|results|résultats|offres|jobs|stellen)\W{1,3}(?:\d+\s?[-–]\s?)?(\d+) (?:di|su|von|of|sur|de) (\d+)\b|\b(\d+) (?:von|di|su|of|sur) (\d+) (?:jobs|stellen|annunci|offerte|posizioni|results|risultati|offres)|\b1\s?[-–]\s?(\d+) (?:von|di|su|of|sur|de) (\d+)\b/i;
function prossima(html, base, prima, numero, viste) {
  const inizio = new URL(prima), stesso = (u) => u.host === inizio.host && (u.pathname === inizio.pathname || u.pathname.startsWith(inizio.pathname.replace(/\/$/, "") + "/"));
  const rel = /<(?:a|link)\b[^>]*\brel=["']?next\b[^>]*>/i.exec(html), href = rel && /\bhref=["']?([^"'\s>]+)/i.exec(rel[0]);
  const tabella = new RegExp(`href=["']([^"']*[?&;]tc\\d+=p${numero}\\b[^"']*)["']`, "i").exec(html); // Umantis: la pagina dopo è un'icona senza testo
  const link = [...[href, tabella].filter(Boolean).map((m) => ({ url: new URL(decodifica(m[1]), base).href, testo: ">" })), ...collegamenti(html, base)];
  const buoni = link.filter((l) => { const u = new URL(l.url); return stesso(u) && !viste.has(u.href.replace(/#.*$/, "")); });
  const l = buoni.find((x) => AVANTI.test(x.testo.trim())) || buoni.find((x) => x.testo.trim() === String(numero) && /\d/.test(new URL(x.url).search + new URL(x.url).pathname));
  return l ? l.url.replace(/#.*$/, "") : null;
}
// Segue le pagine finché portano annunci nuovi. Se sa che ce ne sono altri e non li raggiunge, lo scrive in "parziale"
async function altrePagine(r, estrai) {
  // Un titolo senza link proprio porta l'indirizzo della pagina: ripetuto in tutte le pagine non è ogni volta un annuncio nuovo
  const chiave = (x, pagina) => `${normale(x.titolo)}|${normale(x.luogo)}|${x.link === pagina ? "" : x.link}`, primi = estrai(r.testo, r.url), out = new Map(primi.map((x) => [chiave(x, r.url), x])), viste = new Set([r.url.replace(/#.*$/, "")]);
  let html = r.testo, base = r.url, manca = "", seguite = 0;
  for (let n = 2; primi.length; n++) {
    const url = prossima(html, base, r.url, n, viste);
    if (!url) break;
    if (n > 60) { manca = "letta solo una parte delle pagine"; break; }
    if ((await permesso(url)) === false) { manca = "letta solo la prima pagina: il sito non permette di leggere le altre"; break; }
    viste.add(url); await attendi(400);
    let s = null; // un sito lento non è un elenco finito: si riprova prima di arrendersi
    for (let prova = 1; prova <= 3 && !s?.ok; prova++) { if (prova > 1) await attendi(2000 * prova); s = await scarica(url, { timeout: 15000 }).catch(() => null); }
    if (!s?.ok) { manca = `letta solo una parte delle pagine: la ${n} non risponde`; break; }
    const prima = out.size; for (const x of estrai(s.testo, s.url)) { const k = chiave(x, s.url); if (!out.has(k)) out.set(k, x); }
    if (out.size === prima) break;
    html = s.testo; base = s.url; seguite++;
  }
  if (!manca && !seguite && primi.length) {
    const testo = testoDaHtml(r.testo).replace(/\s+/g, " "), q = QUANTI.exec(testo), visti = +(q?.[1] || q?.[3] || q?.[5] || 0), tutti = +(q?.[2] || q?.[4] || q?.[6] || 0);
    if (tutti > visti && tutti > primi.length) manca = `la pagina mostra ${visti} annunci su ${tutti}`;
    else if (ALTRI.test(testo)) manca = "la pagina ne mostra altri solo premendo un bottone";
  }
  return Object.assign([...out.values()], manca ? { parziale: manca } : {});
}

// Molte pagine "lavora con noi" parlano dell'azienda, e i posti stanno dietro un altro link ("Posizioni vacanti", "Offene Stellen")
const SECONDO = /\b(?:posizion[ei] (?:aperte|vacanti|disponibili)|post[io] vacant[ei]|offert[ae] di (?:lavoro|impiego)|annunci di lavoro|concorsi(?: di lavoro| aperti| pubblici)?|(?:tutte le )?opportunit[aà] di lavoro|(?:zu (?:den|unseren) )?(?:offenen?|freien?|aktuellen?) stellen(?:angebote)?|stellenangebote|stellenmarkt|jobportal|(?:open|current|available|all|view|see|search|explore|our) (?:open |current |all |job )?(?:positions|vacancies|jobs|roles|openings|opportunities)|vacancies|job (?:opportunities|openings|vacancies|search|offers)|(?:nos |les )?(?:offres d['’]emplois?|postes (?:vacants|ouverts)))\b/i;
// L'elenco può stare in un riquadro del sistema di candidatura, o in un indirizzo che la pagina apre solo dopo il consenso ai cookie
const CASA = /^(?:recruiting|jobs?|careers?|karriere|stellen|carriere|lavoro|bewerbung|candidature)(?:-\w+)?\./i; // il sistema sta su un indirizzo dell'azienda
function riquadri(html, base) {
  const out = new Set(), suoi = new Set(), piano = decodifica(html.replace(/\\u002[fF]/g, "/").replace(/\\\//g, "/"));
  for (const [r] of html.matchAll(/<iframe\b[^>]*>/gi)) for (const m of r.matchAll(/\b(?:data-[\w-]*)?src=["']([^"']+)["']/gi)) { try { const u = new URL(decodifica(m[1]), base); out.add(u.href); if (CASA.test(u.host)) suoi.add(u.href); } catch { /* indirizzo scritto male */ } }
  // Intervieweb: la pagina chiama uno script che costruisce il riquadro, con gli stessi parametri dell'elenco e il nome del sito che lo ospita: con un altro nome risponde vuoto
  for (const [, casa, dati] of piano.matchAll(/(https:\/\/[\w.-]+\.intervieweb\.it)\/integration\/announces_js\.php\?([^\s"'<>]+)/g)) out.add(`${casa}/app.php?module=iframeAnnunci&act1=23&${dati.replace(/^&/, "").replace(/(^|&)d=[^&]*/, `$1d=${new URL(base).host}`)}`);
  for (const [u] of piano.matchAll(/https?:\/\/[\w.-]+\/[^\s"'<>\\)]+/g)) out.add(u);
  const qui = base.replace(/#.*$/, "");
  return [...out].filter((u) => (sistema(u)?.nome === "altro" || suoi.has(u)) && u !== qui && !/register|spontan|_js\.php|\.(?:js|css|png|jpe?g|svg|gif|woff2?|ico)(?:$|\?)|\/(?:static|assets|fonts?|images?)\//i.test(u) && !NUMERATO.test(u) && !NUMERO.test(u)).slice(0, 3);
}
function secondoPasso(html, base) {
  const qui = base.replace(/[#?].*$/, "").replace(/\/$/, ""), visti = new Set(), out = [];
  for (const l of collegamenti(html, base)) {
    const url = l.url.replace(/#.*$/, ""), t = l.testo.trim();
    if (url.replace(/\?.*$/, "").replace(/\/$/, "") === qui || visti.has(url) || new URL(url).pathname === "/" && (!sistema(url) || /^www\./.test(new URL(url).host)) || FALSO.test(url) || /linkedin\.|xing\.|indeed\./i.test(url)) continue;
    const p = (sistema(url) ? 3 : 0) + (t.length < 60 && SECONDO.test(t) ? 2 : 0);
    if (p) { visti.add(url); out.push({ url, p }); }
  }
  return out.sort((x, y) => y.p - x.p).slice(0, 3).map((x) => x.url);
}

// Restituisce { come, annunci, testo, daBrowser }. annunci.parziale dice perché non sono tutti. come: "sistema X", "schema", "pagina", "nessuno"
// passi: quante pagine si possono ancora aprire per arrivare all'elenco. La pagina, il link "Posizioni aperte", il riquadro che sta lì dentro
async function leggiCarriere(url, passi = 2) {
  let s = sistema(url);
  if (s && LETTORI[s.nome]) return { come: s.nome, annunci: await LETTORI[s.nome](s.chiavi, url), testo: "", daBrowser: false };
  const r = await scarica(url, { timeout: 15000 });
  if (!r.ok) throw new Error("risposta " + r.stato);
  if (SALA_ATTESA.test(r.testo) && r.testo.length < 2000) { const x = await daSalaAttesa(r); if (x) return x; }
  s = sistema(r.url);
  // Sistema incorporato nella pagina: il primo indirizzo può essere un servizio tecnico, quello dell'azienda viene dopo
  const incorporati = s && LETTORI[s.nome] ? [{ ...s, url: r.url }] : SISTEMI.filter(([nome]) => LETTORI[nome]).flatMap(([nome, re]) => {
    const visti = new Map(); for (const m of r.testo.matchAll(new RegExp(re.source, "gi"))) if (!visti.has(m[0].toLowerCase())) visti.set(m[0].toLowerCase(), m);
    return [...visti.values()].slice(0, 6).map((m) => ({ nome, chiavi: m.slice(1), url: "https://" + m[0].replace(/^https?:\/\//, "") }));
  });
  let vuoto = null;
  for (const x of incorporati) {
    try { const annunci = await LETTORI[x.nome](x.chiavi, x.url), letto = { come: x.nome, annunci, testo: "", daBrowser: false }; if (annunci.length) return letto; vuoto = vuoto || letto; } catch { /* si prova con il prossimo, poi con la pagina */ }
  }
  if (vuoto) return vuoto;
  // Teamtailor su un dominio dell'azienda: l'elenco completo sta nel suo feed
  if (/teamtailor/i.test(r.testo)) { try { const f = await daFeed(new URL("/jobs.rss", r.url).href); if (f.length) return { come: "teamtailor", annunci: f, testo: "", daBrowser: false }; } catch { /* si prova con la pagina */ } }
  if (SUCCESSFACTORS.test(r.testo) || SUCCESSFACTORS.test(r.url)) { try { const f = await daSuccessFactors(r.url); if (f.length) return { come: "successfactors", annunci: f, testo: "", daBrowser: false }; } catch { /* si prova con la pagina */ } }
  const testo = testoDaHtml(r.testo);
  const schema = daSchema(r.testo, r.url).length ? await altrePagine(r, daSchema) : [];
  if (schema.length) return { come: "schema", annunci: schema, testo, daBrowser: false };
  if (passi > 0) for (const u of riquadri(r.testo, r.url)) {
    if ((await permesso(u)) === false) continue;
    const s2 = await leggiCarriere(u, 0).catch(() => null);
    if (s2?.annunci.length) return { ...s2, come: `${s2.come}, dal riquadro ${u}`, testo };
  }
  const link = await altrePagine(r, daLink);
  if (!link.length && passi > 1) for (const altra of secondoPasso(r.testo, r.url)) {
    if (!sistema(altra) && (await permesso(altra)) === false) continue;
    const s2 = await leggiCarriere(altra, 1).catch(() => null);
    // Un titolo solo, trovato per questa strada, può essere un corso o una notizia: la pagina resta da aprire
    if (s2?.annunci.length === 1 && s2.come === "pagina") s2.annunci.parziale ||= "riconosciuto un solo titolo, da controllare";
    if (s2?.annunci.length) return { ...s2, come: `${s2.come}, dal link ${altra}`, testo };
  }
  // Poco testo e niente annunci: la pagina si compone nel browser, uno script non la vede
  return { come: link.length ? "pagina" : "nessuno", annunci: link, testo, daBrowser: !link.length && (testo.length < 600 || (!!s && s.nome === "altro")) };
}

// I motivi di preseleziona.js che dicono "in linea con la persona", non solo "grande"
const AFFINE = /segnalata|settore in linea|attività:|agenzia:/;
// Le agenzie si leggono per prime: una sola pagina porta annunci di tanti datori di lavoro. Con il solo punteggio finivano dopo cinquemila aziende
const inOrdine = (preselezione) => { const l = preselezione.filter((r) => AFFINE.test(r.motivi)), prima = (r) => /agenzia:/.test(r.motivi); return [...l.filter(prima), ...l.filter((r) => !prima(r))]; };

// Il testo intero di un annuncio. Alcuni sistemi lo tengono fuori dalla pagina visibile: prima i loro dati pubblici, poi quello dichiarato nel codice, poi la pagina
async function testoAnnuncio(link, titolo = "") {
  const pulito = (h) => testoDaHtml(decodifica(String(h || ""))).trim(), o = /^(https?:\/\/[^/]+)\/(?:[a-z]{2}\/)?o\/([\w-]+)/i.exec(link);
  if (o) { try { const x = (await json(`${o[1]}/api/offers/${o[2]}`)).offer; if (x?.description) return `${x.title}\n${pulito(x.description)}\n\n${pulito(x.requirements)}`; } catch { /* non è quel sistema: si legge la pagina */ } }
  let r = await scarica(link, { timeout: 25000, massimo: 5e6 }), sessione = r.sessione;
  // Lo stesso gestionale di daSalaAttesa: due righe di codice al posto della pagina, che esce a chi conserva la sessione
  for (let n = 0; n < 3 && r.ok && r.testo.length < 2000 && /location\.(?:reload|href\s*=)/.test(r.testo); n++) {
    const u = new URL(link); u.searchParams.set("source", "direct");
    r = await scarica(u.href, { timeout: 25000, massimo: 5e6, headers: sessione ? { Cookie: sessione } : {} }); sessione = sessione || r.sessione;
  }
  if (!r.ok) throw new Error(`La pagina risponde ${r.stato}: aprila nel browser.`);
  const t = testoDaHtml(r.testo), da = Math.max(0, t.indexOf(titolo.slice(0, 40))), visibile = t.slice(da, da + 7000), codice = (visibile.match(/"\w+":/g) || []).length > 20;
  const n = normale(titolo), schemi = daSchema(r.testo, link), suo = schemi.find((x) => normale(x.titolo) === n) || (schemi.length === 1 ? schemi[0] : null), dichiarato = pulito(suo?.testo);
  return dichiarato.length > 300 && (codice || visibile.trim().length < 900) ? `${suo.titolo}\n${dichiarato}` : codice ? visibile.slice(0, 300) : visibile; // codice al posto del testo: chi legge riceve l'avviso
}

// Parole di un locale o di un sito per adulti: se il posto non coincide, è un altro con lo stesso nome
const ADULTI = /\b(?:alle girls|girls anwesend|\d+ girls|escorts?|bordell|erotik\w*|sexclub|freude am sex|swinger ?club)\b/i;

// Un sito che non risponde una volta non è un sito che non c'è: si riprova con calma, e solo dopo il secondo silenzio il conto lo dà per fatto
const RIPROVATO = "non risponde, provato due volte";
const daRiprovare = (r) => /^(?:non raggiunto|errore di lettura)$/.test(r.stato_sito || "") && r.stato_carriere !== RIPROVATO;

module.exports = { ADULTI, AFFINE, inOrdine, RIPROVATO, daRiprovare, leggiCarriere, testoAnnuncio, linkCarriere, sistema, FALSO, INDIRIZZO, TESTO };
