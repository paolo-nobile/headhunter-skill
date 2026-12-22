// Crea il video da scene.html e musica.js: node crea.js [uscita.mp4] [--muto]. Serve solo Chrome o Edge.
// Tre browser lavorano insieme, ognuno su un terzo del video: fotografano le scene e le codificano; un quarto fa la musica.
const http = require("http"), fs = require("fs"), path = require("path"), { avvia } = require("./cdp"), mp4 = require("./mp4");
const W = 1080, H = 1920, FPS = 30, PARTI = 3, SCHEDE = 4, uscita = path.resolve(process.argv.slice(2).find((a) => !a.startsWith("--")) || "come-si-usa.mp4");
const leggi = (f) => fs.readFileSync(path.join(__dirname, f), "utf8");
// I pezzi codificati tornano a Node in un solo blocco: quanti, le lunghezze (con il bit "fotogramma chiave"), i dati
const INVIA = `const invia=async(url,desc,out)=>{const t=new Uint32Array(out.length+2);t[0]=desc.length;t[1]=out.length;out.forEach(([k,d],i)=>t[i+2]=d.length*2+(k?1:0));await fetch(url,{method:"POST",body:new Blob([t,desc,...out.map(x=>x[1])])})};`;
const ENC = `<script>${INVIA}
const tela=new OffscreenCanvas(${W},${H}),c2=tela.getContext("2d",{willReadFrequently:true}),yuv=new Uint8Array(${W}*${H}*1.5);
// RGB -> I420 BT.709 a gamma ridotta: è il formato che ogni lettore e ogni social si aspetta
function i420(b){const w=${W},h=${H};c2.drawImage(b,0,0);const p=c2.getImageData(0,0,w,h).data;let U=w*h,V=U*1.25;for(let y=0,k=0,q=0;y<h;y++)for(let x=0;x<w;x++,q+=4){const r=p[q],g=p[q+1],l=p[q+2];yuv[k++]=16.5+.18259*r+.61423*g+.06201*l;
if(!(y&1)&&!(x&1)){const a=q+4,d=q+w*4,e=d+4,R=(r+p[a]+p[d]+p[e])/4,G=(g+p[a+1]+p[d+1]+p[e+1])/4,B=(l+p[a+2]+p[d+2]+p[e+2])/4;yuv[U++]=128.5-.10064*R-.33857*G+.43922*B;yuv[V++]=128.5+.43922*R-.39894*G-.04027*B}}return yuv}
async function codifica(da,a,parte){const out=[];let desc,err;const e=new VideoEncoder({error:(x)=>err=x,output:(c,m)=>{if(m.decoderConfig?.description)desc=new Uint8Array(m.decoderConfig.description);const d=new Uint8Array(c.byteLength);c.copyTo(d);out.push([c.type==="key",d])}});
const cfg={codec:"avc1.640028",width:${W},height:${H},bitrate:4.5e6,framerate:${FPS},latencyMode:"quality",avc:{format:"avc"}};if(!(await VideoEncoder.isConfigSupported(cfg)).supported)throw Error("H.264 non disponibile");e.configure(cfg);
for(let i=da;i<a;i++){const b=await createImageBitmap(await(await fetch("/f/"+i)).blob());const f=new VideoFrame(i420(b),{format:"I420",codedWidth:${W},codedHeight:${H},colorSpace:{matrix:"bt709",primaries:"bt709",transfer:"bt709",fullRange:false},timestamp:Math.round((i-da)*1e6/${FPS}),duration:Math.round(1e6/${FPS})});e.encode(f,{keyFrame:(i-da)%60===0});f.close();b.close();while(e.encodeQueueSize>8)await new Promise(r=>setTimeout(r,2));if(err)throw err}
await e.flush();if(err)throw err;await invia("/v/"+parte,desc,out)}
</script>`;
const AUD = `<script>${INVIA}${leggi("musica.js")}
async function suono(){const a=await musica(),out=[];let desc,err;const e=new AudioEncoder({error:(x)=>err=x,output:(c,m)=>{if(m?.decoderConfig?.description)desc=new Uint8Array(m.decoderConfig.description);const d=new Uint8Array(c.byteLength);c.copyTo(d);out.push([1,d])}});
e.configure({codec:"mp4a.40.2",sampleRate:SR,numberOfChannels:2,bitrate:192000});const n=a.length;for(let i=0;i<n;i+=SR){const q=Math.min(SR,n-i),d=new Float32Array(q*2);d.set(a.getChannelData(0).subarray(i,i+q));d.set(a.getChannelData(1).subarray(i,i+q),q);const f=new AudioData({format:"f32-planar",sampleRate:SR,numberOfFrames:q,numberOfChannels:2,timestamp:i/SR*1e6,data:d});e.encode(f);f.close()}
await e.flush();if(err)throw err;await invia("/a",desc,out);
// quanto silenzio aggiunge il codificatore: si decodifica l'inizio e si cerca lo spostamento che combacia meglio con l'originale
const o=[];const k=new AudioDecoder({error:(x)=>err=x,output:(f)=>{const d=new Float32Array(f.numberOfFrames);f.copyTo(d,{planeIndex:0,format:"f32-planar"});o.push(...d);f.close()}});k.configure({codec:"mp4a.40.2",sampleRate:SR,numberOfChannels:2,description:desc});
out.slice(0,60).forEach(([,d],i)=>k.decode(new EncodedAudioChunk({type:"key",timestamp:i*1024/SR*1e6,data:d})));await k.flush();const L=a.getChannelData(0);let m=-1,best=0;for(let r=0;r<4000;r++){let s=0;for(let i=2000;i<42000;i+=3)s+=L[i]*(o[i+r]||0);if(s>m){m=s;best=r}}return best}
</script>`;
const apri = (t) => { const d = t.readUInt32LE(0), n = t.readUInt32LE(4), l = []; let o = 8 + n * 4; const desc = t.subarray(o, (o += d)); for (let i = 0; i < n; i++) { const v = t.readUInt32LE(8 + i * 4); l.push({ key: Boolean(v & 1), d: t.subarray(o, (o += v >>> 1)) }); } return { desc, l }; };
(async () => {
  const z = Date.now(), muto = process.argv.includes("--muto"), pronti = new Map(), attese = new Map(), arrivi = {}, serviti = Array(PARTI).fill(0);
  let N = 0; const confine = (p) => Math.round((p * N) / PARTI);
  const srv = http.createServer(async (q, r) => {
    const html = { "/": () => leggi("scene.html"), "/enc": () => ENC, "/aud": () => AUD }[q.url]; if (html) { r.setHeader("content-type", "text/html; charset=utf-8"); return r.end(html()); }
    if (q.url.startsWith("/f/")) { const i = +q.url.slice(3), b = pronti.get(i) || (await new Promise((ok) => attese.set(i, ok))); pronti.delete(i); attese.delete(i); for (let p = 0; p < PARTI; p++) if (i >= confine(p) && i < confine(p + 1)) serviti[p] = i + 1; return r.end(b); }
    if (q.method === "POST") { const p = []; for await (const c of q) p.push(c); arrivi[q.url] = Buffer.concat(p); } r.end();
  }).listen(0, "127.0.0.1"); await new Promise((ok) => srv.on("listening", ok));
  const base = `http://127.0.0.1:${srv.address().port}`, br = await Promise.all(Array.from({ length: PARTI + 1 }, () => avvia()));
  const prima = await br[0].scheda(base + "/", W, H); N = Math.round((await prima.js("DUR")) * FPS);
  const parte = async (p) => { const da = confine(p), a = confine(p + 1), [enc, ...sch] = await Promise.all([br[p].scheda(base + "/enc"), ...Array.from({ length: SCHEDE }, () => br[p].scheda(base + "/", W, H))]); let i0 = da; serviti[p] = da;
    await Promise.all([enc.js(`codifica(${da},${a},${p})`), ...sch.map(async (s) => { await s.js("pronto"); while (i0 < a) { while (i0 > serviti[p] + 40) await new Promise((r) => setTimeout(r, 5)); const i = i0++; if (i >= a) break; await s.js(`seek(${i / FPS})`); const f = await s.foto({ format: "png" }); attese.has(i) ? attese.get(i)(f) : pronti.set(i, f); } })]); };
  const [ritardo] = await Promise.all([muto ? 0 : br[PARTI].scheda(base + "/aud").then((s) => s.js("suono()")), ...Array.from({ length: PARTI }, (_, p) => parte(p))]);
  await Promise.all(br.map((b) => b.chiudi())); srv.close();
  const V = Array.from({ length: PARTI }, (_, p) => apri(arrivi["/v/" + p])); if (V.some((x) => !x.desc.equals(V[0].desc))) throw new Error("Le parti hanno impostazioni video diverse: metti PARTI = 1.");
  const A = muto ? null : apri(arrivi["/a"]);
  fs.writeFileSync(uscita, mp4({ video: { w: W, h: H, fps: FPS, avcC: V[0].desc, campioni: V.flatMap((x) => x.l) }, audio: A && { hz: 48000, asc: A.desc, ritardo, campioni: A.l.map((x) => x.d) } }));
  console.log(`${uscita}\n${N} fotogrammi, ${(N / FPS).toFixed(1)} s, ${(fs.statSync(uscita).size / 1e6).toFixed(1)} MB${muto ? ", senza audio" : `, musica (ritardo del codificatore tolto: ${ritardo} campioni)`}, creato in ${((Date.now() - z) / 1000).toFixed(0)} s`);
})().catch((e) => { console.error(e); process.exit(1); });
