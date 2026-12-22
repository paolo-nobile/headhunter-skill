// Musica di sottofondo originale, creata nel browser: 120 battiti al minuto, 78 battiti = 39 s, come le scene.
// Nessun campione esterno, quindi nessun diritto d'autore di altri. "b" è sempre un battito (0,5 s).
const B = .5, SR = 48000;
async function musica() {
  const dur = 78 * B, x = new OfflineAudioContext(2, SR * dur, SR), hz = (m) => 440 * 2 ** ((m - 69) / 12);
  let seme = 7; const caso = () => (seme = (seme * 16807) % 2147483647) / 2147483647;
  const G = (v, a) => { const g = x.createGain(); g.gain.value = v; if (a) g.connect(a); return g; };
  const F = (t, f, q, a) => { const n = x.createBiquadFilter(); n.type = t; n.frequency.value = f; n.Q.value = q; n.connect(a); return n; };
  const buf = (n, fn) => { const b = x.createBuffer(2, n, SR); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = fn(i / SR, c); } return b; };
  const rumore = buf(SR, () => caso() * 2 - 1);
  // uscita: compressione leggera; riverbero corto; il basso e gli accordi si abbassano un filo a ogni colpo di cassa
  const fine = x.createDynamicsCompressor(); fine.threshold.value = -16; fine.ratio.value = 2.5; fine.attack.value = .01; fine.release.value = .18; fine.connect(x.destination);
  const mix = F("highpass", 32, .7, fine), riv = x.createConvolver(); riv.buffer = buf(SR * 1.5, (t) => (caso() * 2 - 1) * Math.exp(-t * 4.2) * Math.min(1, t * 90)); riv.connect(F("highpass", 320, .7, F("lowpass", 6500, .7, G(.55, mix))));
  const pompa = G(1, mix), eco = x.createDelay(1), ritorno = G(.28, eco); eco.delayTime.value = .75 * B; eco.connect(ritorno); eco.connect(G(.32, mix)); eco.connect(G(.2, riv));
  const suona = (tipo, f, t, d, picco, a, att = .004) => { const o = x.createOscillator(), g = G(0, a); o.type = tipo; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(picco, t + att); g.gain.exponentialRampToValueAtTime(picco * .001, t + d); o.connect(g); o.start(t); o.stop(t + d + .02); return o; };
  const soffio = (t, d, v, filtro) => { const s = x.createBufferSource(), g = G(0, filtro); s.buffer = rumore; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(v * .001, t + d); s.connect(g); s.start(t, caso() * .6); s.stop(t + d + .01); };
  const lato = (v, a) => { const p = x.createStereoPanner(); p.pan.value = v; p.connect(a); return p; }, SX = lato(-.4, mix), DX = lato(.4, mix); let giro = 0;
  const altoP = F("highpass", 6200, .7, lato(.25, mix)), clapF = F("bandpass", 1700, .9, mix), clapR = F("bandpass", 1700, .9, G(.35, riv)), legno = F("bandpass", 2300, 5, mix);

  const cassa = (b, v = 1) => { const t = b * B, o = suona("sine", 50, t, .26, .44 * v, mix, .002); o.frequency.setValueAtTime(135, t); o.frequency.exponentialRampToValueAtTime(49, t + .07); soffio(t, .014, .3 * v, legno); pompa.gain.setValueAtTime(1, t); pompa.gain.linearRampToValueAtTime(1 - .3 * v, t + .02); pompa.gain.linearRampToValueAtTime(1, t + .2); };
  const mani = (b, v = 1) => { for (const [d, l, k] of [[0, .02, .7], [.012, .02, .7], [.024, .13, 1]]) { soffio(b * B + d, l, .5 * v * k, clapF); soffio(b * B + d, l, .4 * v * k, clapR); } };
  const piatto = (b, v = 1, d = .045) => soffio(b * B, d, .2 * v * (.85 + .3 * caso()), altoP);
  const basso = (b, m, n = .45, v = 1) => { const t = b * B; suona("sine", hz(m), t, n * B + .16, .2 * v, pompa, .008); suona("triangle", hz(m + 12), t, n * B * .7 + .05, .1 * v, pompa, .006); };
  // piano elettrico in modulazione di frequenza: corpo morbido più un attacco metallico appena accennato
  const sx2 = lato(-.3, pompa), dx2 = lato(.3, pompa);
  const tasto = (b, m, n, v) => { const t = b * B, f = hz(m), d = n * B + .35, p = F("lowpass", 5200, .4, G(1, m % 2 ? sx2 : dx2)); p.connect(G(.3, riv));
    for (const [rap, ind, dec, amp] of [[1, 1.5, .5, 1], [14, .4, .06, .3]]) { const c = suona("sine", f, t, d, .15 * v * amp, p, .005), mo = x.createOscillator(), mg = G(0, c.frequency); mo.frequency.value = f * rap; mg.gain.setValueAtTime(f * ind * v, t); mg.gain.exponentialRampToValueAtTime(f * .02, t + dec); mo.connect(mg); mo.start(t); mo.stop(t + d); } };
  const accordo = (b, note, n, v = 1) => note.forEach((m, i) => tasto(b + i * .012, m, n, v * (.92 + .16 * caso())));
  const legnetto = (b, m, v = 1) => { const t = b * B, f = hz(m), g = G(1, giro++ % 2 ? SX : DX); g.connect(eco); g.connect(G(.25, riv)); suona("sine", f, t, .42, .24 * v, g, .002); suona("sine", f * 4, t, .09, .11 * v, g, .001); };

  const AC = { F: [41, [57, 60, 64, 67]], G: [43, [59, 62, 64, 67]], A: [45, [55, 60, 64, 71]], C: [36, [55, 60, 64, 67]] };
  // 0-8: il problema. Poche note in minore, senza ritmo, un ticchettio come un orologio
  for (let b = 0; b < 8; b++) soffio(b * B, .03, b % 2 ? .35 : .55, legno);
  accordo(0, AC.A[1], 3.6, .95); basso(0, 45, 3, .6); accordo(4, [53, 57, 60, 64], 3.6, 1); basso(4, 41, 3, .65);
  [[0, 76], [1, 72], [2, 71], [3, 69], [4, 76], [5, 72], [6, 69], [7, 71]].forEach(([b, m]) => legnetto(b, m, .95));
  // 8-12: la soluzione. Due colpi, poi la rincorsa
  accordo(8, AC.F[1], 1.6); basso(8, 41, 1.4); cassa(8); accordo(10, AC.G[1], 1.6); basso(10, 43, 1.4); cassa(10); mani(9, .7); mani(11, .7); mani(11.5, .5); mani(11.75, .7);
  { const s = x.createBufferSource(), g = G(0), f = F("bandpass", 600, 1.2, G(1, mix)); s.buffer = rumore; s.loop = true; s.connect(g); g.connect(f); f.frequency.setValueAtTime(500, 8 * B); f.frequency.exponentialRampToValueAtTime(6000, 12 * B); g.gain.setValueAtTime(.0005, 8 * B); g.gain.exponentialRampToValueAtTime(.11, 11.9 * B); g.gain.linearRampToValueAtTime(0, 12 * B); s.start(8 * B); s.stop(12 * B); }
  // 12-64: i passi e i risultati. Giro Fa, Sol, La minore, Do
  const MEL = [[[0, 79], [.5, 76], [1.5, 72], [2.5, 74], [3, 76]], [[.5, 74], [1.5, 71], [2, 74], [3, 79]], [[0, 76], [1, 72], [1.5, 76], [2.5, 79], [3.5, 81]], [[0, 79], [1.5, 76], [2, 74], [3, 72]]];
  for (let k = 0; k < 13; k++) {
    const b = 12 + k * 4, nome = "FGAC"[k % 4], [r, note] = AC[nome], calmo = b >= 36 && b < 44, pieno = b >= 44;
    cassa(b); if (!calmo) { cassa(b + 1.5, .7); cassa(b + 2); if (pieno && k % 2) cassa(b + 3.5, .6); mani(b + 1); mani(b + 3); } else cassa(b + 2, .7);
    for (let i = 0; i < 8; i++) { piatto(b + i / 2, i % 2 ? 1 : .55, i === 7 ? .11 : .045); if (pieno) piatto(b + i / 2 + .28, .35, .03); }
    for (const [d, n, v] of [[0, .9, 1], [1.5, .4, .8], [2.5, .8, .9]]) accordo(b + d, note, n, v * (calmo ? .8 : 1));
    for (const [d, i, v] of [[0, 0, 1], [1.5, 0, .8], [2, 0, .7], [2.5, 12, .55], [3.5, 7, .75]]) if (!calmo || d === 0 || d === 2.5) basso(b + d, r + i, .5, v);
    MEL[k % 4].forEach(([d, m], i) => { if (!(calmo && i % 2)) legnetto(b + d, m, k < 2 ? .6 : calmo ? .75 : 1); });
    if (pieno && k % 2) [0, 1].forEach((i) => legnetto(b + 3.5 + i * .25, note[2 + i] + 12, .5));
  }
  // 64-70: "Tu controlli. Tu invii." Un colpo a frase, poi si sale
  accordo(64, AC.F[1], .8, 1.1); basso(64, 41, .8); cassa(64); accordo(65, AC.G[1], .8, 1.1); basso(65, 43, .8); cassa(65); accordo(66, AC.A[1], 3, .9); basso(66, 45, 3, .8); cassa(66);
  [67, 69, 72, 74, 76, 79].forEach((m, i) => legnetto(67 + i * .5, m, .6 + i * .07)); mani(69, .6); mani(69.5, .8);
  // 70-78: "Provala." Chiusura su Do, che sfuma da sola
  for (const [b, nome] of [[70, "F"], [72, "G"]]) { const [r, n] = AC[nome]; cassa(b); mani(b + 1); accordo(b, n, .9, 1.05); accordo(b + 1.5, n, .4, .85); basso(b, r); basso(b + 1.5, r, .4, .8); for (let i = 0; i < 4; i++) piatto(b + i / 2, i % 2 ? 1 : .6); }
  [[70, 81], [71, 79], [71.5, 76], [72, 79], [73, 83], [73.5, 86]].forEach(([b, m]) => legnetto(b, m));
  cassa(74); mani(74, .8); basso(74, 36, 3.4); accordo(74, [48, 55, 60, 64, 67, 74], 3.4, 1.05); [84, 79, 76, 72].forEach((m, i) => legnetto(74 + i * .5, m, .9 - i * .15));

  const a = await x.startRendering(), L = a.getChannelData(0), R = a.getChannelData(1), n = a.length;
  // volume: -16 LUFS (norma BS.1770), con i picchi sotto -1,5 dB
  const sf = SR * .6; for (let i = 0; i < sf; i++) { const g = i / sf; L[n - 1 - i] *= g; R[n - 1 - i] *= g; }
  const lufs = misura(a).lufs, k = 10 ** ((-16 - lufs) / 20), T = 10 ** (-1.5 / 20), curva = (v) => { const s = Math.abs(v), o = T * .7; return s <= o ? v : Math.sign(v) * (o + (T - o) * Math.tanh((s - o) / (T - o))); };
  for (let i = 0; i < n; i++) { L[i] = curva(L[i] * k); R[i] = curva(R[i] * k); }
  return a;
}
function misura(a) {
  const n = a.length, bl = SR * .4, passo = SR * .1, e = new Float64Array(n); let picco = 0;
  for (let c = 0; c < a.numberOfChannels; c++) { const d = a.getChannelData(c); let p = d;
    for (const [b0, b1, b2, a1, a2] of [[1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, .73248077421585], [1, -2, 1, -1.99004745483398, .99007225036621]]) { const o = new Float64Array(n); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < n; i++) { const v = p[i], y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; o[i] = y; } p = o; }
    for (let i = 0; i < n; i++) { e[i] += p[i] * p[i]; picco = Math.max(picco, Math.abs(d[i])); } }
  const P = []; for (let s = 0; s + bl <= n; s += passo) { let q = 0; for (let i = s; i < s + bl; i++) q += e[i]; P.push(q / bl); }
  const db = (v) => -.691 + 10 * Math.log10(v + 1e-20), med = (l) => l.reduce((s, v) => s + v, 0) / l.length, g1 = P.filter((v) => db(v) > -70), g2 = g1.filter((v) => db(v) > db(med(g1)) - 10);
  return { lufs: db(med(g2)), picco: 20 * Math.log10(picco), breve: P.map((v) => +db(v).toFixed(1)) };
}
