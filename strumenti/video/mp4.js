// Scrive un MP4 standard (H.264 + AAC, indice all'inizio, tracce alternate) dai campioni già codificati. Nessuna dipendenza.
const u8 = (...a) => Buffer.from(a), u16 = (n) => { const b = Buffer.alloc(2); b.writeUInt16BE(n); return b; }, u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n >>> 0); return b; };
const box = (t, ...p) => { const d = Buffer.concat(p); return Buffer.concat([u32(d.length + 8), Buffer.from(t, "latin1"), d]); };
const full = (t, v, f, ...p) => box(t, u32((v << 24) | f), ...p), zero = (n) => Buffer.alloc(n), str = (s) => Buffer.from(s, "latin1");
const MAT = Buffer.concat([0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].map(u32)), somma = (l) => l.reduce((s, d) => s + d.length, 0);
// video: { w, h, fps, avcC, campioni: [{ key, d }] }   audio: { hz, asc, ritardo, campioni: [Buffer] } (1024 campioni l'uno; ritardo = silenzio iniziale del codificatore, da saltare)
module.exports = function mp4({ video: v, audio: a }) {
  const n = v.campioni.length, ms = Math.round((n / v.fps) * 1000), S = 1000, tracce = [];
  const traccia = (id, tipo, scala, dur, hd, voce, d, nPer, extra, taglio) => { const pezzi = []; for (let i = 0; i < d.length; i += nPer) pezzi.push(d.slice(i, i + nPer)); tracce.push({ id, tipo, scala, dur, hd, voce, d, nPer, extra, taglio, pezzi, pos: [] }); };
  traccia(1, "vide", v.fps * S, n * S, full("vmhd", 0, 1, zero(8)),
    box("avc1", zero(6), u16(1), zero(16), u16(v.w), u16(v.h), u32(0x480000), u32(0x480000), u32(0), u16(1), zero(32), u16(24), u16(0xffff), box("avcC", v.avcC), box("colr", str("nclx"), u16(1), u16(1), u16(1), u8(0)), box("pasp", u32(1), u32(1))),
    v.campioni.map((c) => c.d), v.fps / 2, [((k) => full("stss", 0, 0, u32(k.length), ...k.map(u32)))(v.campioni.flatMap((c, i) => (c.key ? [i + 1] : [])))]);
  if (a) { const bit = u32(Math.round((somma(a.campioni) * 8) / (n / v.fps)));
    traccia(2, "soun", a.hz, a.campioni.length * 1024, full("smhd", 0, 0, zero(4)),
      box("mp4a", zero(6), u16(1), zero(8), u16(2), u16(16), zero(4), u32(a.hz * 65536), full("esds", 0, 0, u8(3, 23 + a.asc.length + 2), u16(2), u8(0, 4, 15 + a.asc.length, 0x40, 0x15, 0, 0, 0), bit, bit, u8(5, a.asc.length), a.asc, u8(6, 1, 2))),
      a.campioni, Math.round(a.hz / 2 / 1024), [], a.ritardo); }
  const moov = () => box("moov", full("mvhd", 0, 0, u32(0), u32(0), u32(1000), u32(ms), u32(0x10000), u16(0x100), zero(10), MAT, zero(24), u32(tracce.length + 1)),
    ...tracce.map((t) => box("trak", full("tkhd", 0, 3, u32(0), u32(0), u32(t.id), u32(0), u32(ms), zero(8), u16(0), u16(0), u16(t.id === 2 ? 0x100 : 0), u16(0), MAT, u32(t.id === 1 ? v.w * 65536 : 0), u32(t.id === 1 ? v.h * 65536 : 0)),
      ...(t.taglio ? [box("edts", full("elst", 0, 0, u32(1), u32(ms), u32(t.taglio), u32(0x10000)))] : []),
      box("mdia", full("mdhd", 0, 0, u32(0), u32(0), u32(t.scala), u32(t.dur), u16(0x55c4), u16(0)), full("hdlr", 0, 0, u32(0), str(t.tipo), zero(12), str("Traccia\0")),
        box("minf", t.hd, box("dinf", full("dref", 0, 0, u32(1), full("url ", 0, 1))),
          box("stbl", full("stsd", 0, 0, u32(1), t.voce), full("stts", 0, 0, u32(1), u32(t.d.length), u32(t.id === 1 ? S : 1024)), ...t.extra,
            ((c) => full("stsc", 0, 0, u32(c.length), ...c.flatMap(([i, q]) => [u32(i), u32(q), u32(1)])))(t.pezzi.flatMap((p, i) => (i && p.length === t.pezzi[i - 1].length ? [] : [[i + 1, p.length]]))),
            full("stsz", 0, 0, u32(0), u32(t.d.length), ...t.d.map((x) => u32(x.length))), full("stco", 0, 0, u32(t.pezzi.length), ...t.pezzi.map((_, i) => u32(t.pos[i] || 0)))))))));
  const ftyp = box("ftyp", str("isom"), u32(512), str("isomiso2avc1mp41")), dati = []; let o = ftyp.length + moov().length + 8;
  for (let i = 0; i < Math.max(...tracce.map((t) => t.pezzi.length)); i++) for (const t of tracce) if (t.pezzi[i]) { t.pos[i] = o; dati.push(...t.pezzi[i]); o += somma(t.pezzi[i]); }
  return Buffer.concat([ftyp, moov(), box("mdat", ...dati)]);
};
