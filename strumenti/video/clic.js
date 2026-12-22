// Ogni clic del cursore deve cadere su ciò che la scena fa premere
const { avvia } = require("./cdp"), path = require("path"), { pathToFileURL } = require("url");
(async () => {
  const b = await avvia(), s = await b.scheda(pathToFileURL(path.join(__dirname, "scene.html")).href, 1080, 1920); await s.js("pronto");
  const r = await s.js(`JSON.stringify(S.flatMap((s,i)=>{const c=s.el.querySelector("[data-cur]");return c?c.dataset.cur.split(";").map(x=>x.split(",")).filter(v=>v[3]).map(([t,x,y])=>{seek(s.a+ +t);const e=document.elementsFromPoint(+x,+y).map(e=>e.closest("[data-press],.row.k,.ad")).find(Boolean);return [i+1,+t,e?e.textContent.trim().slice(0,24):"FUORI"]}):[]}))`);
  await b.chiudi(); const l = JSON.parse(r); for (const x of l) console.log(x[2] === "FUORI" ? "NO " : "ok ", `scena ${x[0]} a ${x[1]}s:`, x[2] || "(pulsante invia)"); process.exit(l.some((x) => x[2] === "FUORI") ? 1 : 0);
})();
