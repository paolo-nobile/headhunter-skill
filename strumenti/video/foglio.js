// Provini: node foglio.js uscita.png t1 t2 ... (secondi) -> una griglia di fotogrammi da guardare
const { avvia } = require("./cdp"), path = require("path"), { pathToFileURL } = require("url"), fs = require("fs");
(async () => {
  const [, , uscita, ...tt] = process.argv, b = await avvia(), s = await b.scheda(pathToFileURL(path.join(__dirname, "scene.html")).href, 1080, 1920);
  await s.js("pronto"); console.log("durata", await s.js("DUR"), "scene", await s.js("S.map(s=>s.a.toFixed(1)).join(' ')"));
  const img = [];
  for (const t of tt) { await s.js(`seek(${t})`); img.push([t, (await s.foto({ format: "jpeg", quality: 85 })).toString("base64")]); }
  const col = Math.min(5, img.length), w = 380, righe = Math.ceil(img.length / col), H = righe * 706;
  const f = path.join(__dirname, "foglio.html");
  fs.writeFileSync(f, `<body style="margin:0;background:#888;display:grid;grid-template-columns:repeat(${col},${w}px);font:20px sans-serif">${img.map(([t, d]) => `<div style="padding:4px">${t}s<img style="display:block;width:${w - 8}px" src="data:image/jpeg;base64,${d}"></div>`).join("")}`);
  const g = await b.scheda(pathToFileURL(f).href, col * w, H); fs.writeFileSync(uscita, await g.foto({ format: "png" })); await b.chiudi();
})().catch((e) => { console.error(e); process.exit(1); });
