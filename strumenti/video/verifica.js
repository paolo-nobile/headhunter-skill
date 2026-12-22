// Riapre il video finito e lo confronta con le scene: node verifica.js video.mp4 foglio.png
const http = require("http"), fs = require("fs"), path = require("path"), { avvia } = require("./cdp");
(async () => {
  const mp = fs.readFileSync(process.argv[2]);
  const srv = http.createServer((q, r) => {
    if (q.url === "/") return r.end(fs.readFileSync(path.join(__dirname, "scene.html")));
    if (q.url === "/v") { r.setHeader("content-type", "text/html"); return r.end("<body style='margin:0;background:#888'><video id=v src=/m.mp4 muted preload=auto></video>"); }
    if (q.url === "/s") { r.setHeader("content-type", "text/html; charset=utf-8"); return r.end("<script>" + fs.readFileSync(path.join(__dirname, "musica.js"), "utf8") + "</script>"); }
    const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ""), a = m ? +m[1] : 0, z = m && m[2] ? +m[2] : mp.length - 1;
    r.writeHead(m ? 206 : 200, { "content-type": "video/mp4", "accept-ranges": "bytes", "content-length": z - a + 1, ...(m && { "content-range": `bytes ${a}-${z}/${mp.length}` }) }); r.end(mp.subarray(a, z + 1));
  }).listen(0, "127.0.0.1"); await new Promise((ok) => srv.on("listening", ok));
  const base = `http://127.0.0.1:${srv.address().port}`, b = await avvia(), [s, v, u] = await Promise.all([b.scheda(base + "/", 1080, 1920), b.scheda(base + "/v", 1900, 1412), b.scheda(base + "/s")]);
  await s.js("pronto"); const dur = await s.js("DUR");
  console.log("video", await v.js("new Promise((ok,no)=>{const go=()=>ok([v.videoWidth,v.videoHeight,v.duration].join(' '));v.onerror=()=>no(Error(v.error.message));v.readyState>1?go():v.onloadeddata=go})"));
  await v.js("window.T=[];window.C=new OffscreenCanvas(1080,1920);window.X=C.getContext('2d',{willReadFrequently:true})");
  // audio: volume, picchi, ritardo rispetto alla musica originale, e un attacco esattamente a ogni cambio di scena
  const tagli = await s.js("S.map(s=>s.a)");
  const suono = u.js(`(async()=>{const o=await musica(),x=new OfflineAudioContext(2,48000,48000),a=await x.decodeAudioData(await(await fetch("/m.mp4")).arrayBuffer()).catch(()=>null);if(!a)return "nessun audio";const m=misura(a),L=a.getChannelData(0),O=o.getChannelData(0);
    let q=-1,rit=0;for(let r=-3000;r<3000;r+=4){let c=0;for(let i=288000;i<340000;i+=5)c+=O[i]*(L[i+r]||0);if(c>q){q=c;rit=r}}
    const en=(t)=>{let e=0;const i0=Math.round(t*48000);for(let i=i0;i<i0+1920;i++)e+=(L[i]||0)**2;return e};const att=${JSON.stringify(tagli)}.slice(1).map(t=>(10*Math.log10((en(t+.01)+1e-9)/(en(t-.045)+1e-9))).toFixed(0)+" dB");
    return "audio "+a.duration.toFixed(2)+" s, "+a.numberOfChannels+" canali, "+m.lufs.toFixed(1)+" LUFS, picco "+m.picco.toFixed(1)+" dB, ritardo "+(rit/48).toFixed(1)+" ms\\nsalto di volume a ogni cambio scena: "+att.join(" ")})()`);
  let peggio = 0; const tt = Array.from({ length: 10 }, (_, i) => Math.round(((i + .62) * dur / 10) * 30) / 30).concat([389, 390, 779, 780].map((f) => f / 30)); // più i punti in cui si uniscono le tre parti
  for (const t of tt) {
    await s.js(`seek(${t})`); const f = (await s.foto({ format: "png" })).toString("base64");
    const d = await v.js(`(async()=>{await new Promise(o=>{v.onseeked=o;v.currentTime=${t}+1/60});X.drawImage(v,0,0);const a=X.getImageData(0,0,1080,1920).data;T.push(await createImageBitmap(v));
      const im=await createImageBitmap(await(await fetch("data:image/png;base64,${f}")).blob());X.drawImage(im,0,0);const b=X.getImageData(0,0,1080,1920).data;let s=0;for(let i=0;i<a.length;i+=4)s+=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]);return s/(a.length*.75)})()`);
    peggio = Math.max(peggio, d);
  }
  console.log(await suono);
  console.log("differenza media massima per canale (su 255):", peggio.toFixed(2));
  await v.js("document.body.innerHTML='';document.body.style.cssText='margin:0;background:#888;display:grid;grid-template-columns:repeat(5,380px)';T.forEach(b=>{const c=document.createElement('canvas');c.width=1080;c.height=1920;c.style.cssText='width:372px;margin:4px';c.getContext('2d').drawImage(b,0,0);document.body.append(c)})");
  fs.writeFileSync(process.argv[3], await v.foto({ format: "png" })); await b.chiudi(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
