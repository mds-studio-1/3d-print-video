// H.264 encoding with the browser's own encoder, plus a small MP4 writer. No ffmpeg.
import { SIZES } from './render.js';

const u32 = n => (n = Math.round(n), [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255]), u16 = n => [n >>> 8 & 255, n & 255];
const str = s => [...s].map(c => c.charCodeAt(0));
const cat = parts => {
  const a = parts.map(p => p instanceof Uint8Array ? p : new Uint8Array(p));
  const out = new Uint8Array(a.reduce((n, p) => n + p.length, 0));
  let o = 0; for (const p of a) { out.set(p, o); o += p.length; }
  return out;
};
const box = (type, ...parts) => { const b = cat(parts); return cat([u32(b.length + 8), str(type), b]); };
const full = (type, flags, ...parts) => box(type, u32(flags), ...parts);
const table = a => { const b = new Uint8Array(a.length * 4), d = new DataView(b.buffer); a.forEach((x, i) => d.setUint32(i * 4, x)); return b; };

// Video and audio lie in one-second pieces side by side, so a player never has to jump around the file.
export function mp4({ W, H, fps, samples, avcC, color, audio }) {
  const tick = 1000, scale = fps * tick, dur = samples.length * tick, ms = Math.round(samples.length / fps * 1000);
  const matrix = [...u32(65536), ...u32(0), ...u32(0), ...u32(0), ...u32(65536), ...u32(0), ...u32(0), ...u32(0), ...u32(0x40000000)];
  const P = { bt709: 1, smpte170m: 6, bt470bg: 5, 'iec61966-2-1': 13 }, M = { bt709: 1, smpte170m: 6, bt470bg: 5, rgb: 0 };
  const colr = color ? box('colr', str('nclx'), u16(P[color.primaries] ?? 1), u16(P[color.transfer] ?? 1), u16(M[color.matrix] ?? 1), [color.fullRange ? 128 : 0]) : [];
  const avc1 = box('avc1', [0, 0, 0, 0, 0, 0], u16(1), new Uint8Array(16), u16(W), u16(H), u32(0x480000), u32(0x480000), u32(0), u16(1), new Uint8Array(32), u16(24), [255, 255], box('avcC', avcC), colr);
  const keys = samples.map((s, i) => s.key ? i + 1 : 0).filter(Boolean), ftyp = box('ftyp', str('isom'), u32(512), str('isomiso2avc1mp41'));
  const group = (list, per) => { const out = []; list.forEach((x, i) => (out[Math.floor(i / per)] ||= []).push(x)); return out; };
  const vc = group(samples.map(s => s.data), fps), ac = audio ? group(audio.chunks.map(c => c.data), 47) : [], order = [];
  for (let i = 0; i < Math.max(vc.length, ac.length); i++) { if (vc[i]) order.push(['v', vc[i]]); if (ac[i]) order.push(['a', ac[i]]); }
  const bytes = c => c.reduce((n, x) => n + x.length, 0), where = start => { const r = { v: [], a: [] }; for (const [k, c] of order) { r[k].push(start); start += bytes(c); } return r; };
  const tables = (pieces, offsets, sizes, delta) => [full('stts', 0, u32(1), u32(sizes.length), u32(delta)), full('stsc', 0, u32(pieces.length), ...pieces.map((c, i) => [...u32(i + 1), ...u32(c.length), ...u32(1)])), full('stsz', 0, u32(0), u32(sizes.length), table(sizes)), full('stco', 0, u32(offsets.length), table(offsets))];
  const trak = (id, sound, w, h, edit, ts, length, name, head, entry, rest) => box('trak',
    full('tkhd', 3, u32(0), u32(0), u32(id), u32(0), u32(ms), new Uint8Array(8), u16(0), u16(sound ? 1 : 0), u16(sound ? 256 : 0), u16(0), matrix, u32(w * 65536), u32(h * 65536)),
    edit == null ? [] : box('edts', full('elst', 0, u32(1), u32(ms), u32(edit), u32(65536))),
    box('mdia', full('mdhd', 0, u32(0), u32(0), u32(ts), u32(length), u16(0x55c4), u16(0)), full('hdlr', 0, u32(0), str(sound ? 'soun' : 'vide'), new Uint8Array(12), str(name), [0]),
      box('minf', head, box('dinf', full('dref', 0, u32(1), full('url ', 1))), box('stbl', full('stsd', 0, u32(1), entry), ...rest))));
  const desc = (tag, ...parts) => { const b = cat(parts); return cat([[tag, 128, 128, 128, b.length], b]); };
  const sound = at => {
    if (!audio) return [];
    const rate = bytes(audio.chunks.map(c => c.data)) * 8 / (samples.length / fps) | 0;
    const esds = full('esds', 0, desc(3, u16(2), [0], desc(4, [0x40, 0x15, 0, 0x18, 0], u32(rate * 2), u32(rate), desc(5, audio.asc)), desc(6, [2])));
    const mp4a = box('mp4a', [0, 0, 0, 0, 0, 0], u16(1), new Uint8Array(8), u16(2), u16(16), u32(0), u32(48000 * 65536), esds);
    return trak(2, true, 0, 0, audio.delay, 48000, audio.chunks.length * 1024, 'Sound', full('smhd', 0, u32(0)), mp4a, tables(ac, at.a, audio.chunks.map(c => c.data.length), 1024));
  };
  const moov = at => box('moov', full('mvhd', 0, u32(0), u32(0), u32(1000), u32(ms), u32(65536), u16(256), new Uint8Array(10), matrix, new Uint8Array(24), u32(3)),
    trak(1, false, W, H, null, scale, dur, 'Video', full('vmhd', 1, new Uint8Array(8)), avc1, [...tables(vc, at.v, samples.map(s => s.data.length), tick), full('stss', 0, u32(keys.length), table(keys))]), sound(at));
  const size = order.reduce((n, [, c]) => n + bytes(c), 0), head = ftyp.length + moov(where(0)).length + 8;
  return new Blob([ftyp, moov(where(head)), new Uint8Array([...u32(size + 8), ...str('mdat')]), ...order.flatMap(([, c]) => c)], { type: 'video/mp4' });
}

export async function encode(scene, p, f, { text = true, blur = true, most, scale = 1, gop = 30, bitrate = 14e6, audio = null, onProgress = () => {}, signal } = {}) {
  if (!('VideoEncoder' in window)) throw new Error('NO_ENCODER');
  const [FW, FH] = SIZES[f], W = Math.round(FW * scale / 2) * 2, H = Math.round(FH * scale / 2) * 2, fps = p.fps;
  const mk = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const master = mk(FW, FH), mc = master.getContext('2d'), out = scale === 1 ? master : mk(W, H), oc = out.getContext('2d');
  oc.imageSmoothingQuality = 'high';
  const base = { width: W, height: H, bitrate, framerate: fps, avc: { format: 'avc' } };
  let config = null;
  outer: for (const latencyMode of ['quality', 'realtime']) for (const codec of ['avc1.64002a', 'avc1.4d002a', 'avc1.42002a']) {
    const c = { ...base, codec, latencyMode };
    try { if ((await VideoEncoder.isConfigSupported(c)).supported) { config = c; break outer; } } catch { /* try next */ }
  }
  if (!config) throw new Error('NO_ENCODER');
  const total = Math.round(p.duration * fps);
  const run = async cfg => {
    const samples = []; let meta = null, failure = null;
    const enc = new VideoEncoder({
      output: (c, m) => { if (m?.decoderConfig?.description) meta ||= m.decoderConfig; const data = new Uint8Array(c.byteLength); c.copyTo(data); samples.push({ data, key: c.type === 'key', ts: c.timestamp }); },
      error: e => { failure = e; }
    });
    enc.configure(cfg);
    try {
      for (let i = 0; i < total; i++) {
        if (signal?.aborted) throw new DOMException('cancelled', 'AbortError');
        if (failure) throw failure;
        scene.draw(mc, p, f, i / fps, { text, blur, most });
        if (out !== master) oc.drawImage(master, 0, 0, W, H);
        const frame = new VideoFrame(out, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) });
        enc.encode(frame, { keyFrame: i % gop === 0 }); frame.close();
        while (enc.encodeQueueSize > 3 && !failure) await new Promise(r => setTimeout(r, 2));
        if (i % 5 === 0) { onProgress(i / total); await new Promise(r => setTimeout(r)); }
      }
      await enc.flush();
      if (failure) throw failure;
    } finally { if (enc.state !== 'closed') enc.close(); }
    return { samples, meta };
  };
  let r = await run(config);
  // The writer stores frames in display order, so reordered (B) frames need a second pass.
  if (r.samples.some((s, i) => i && s.ts < r.samples[i - 1].ts)) r = await run({ ...config, latencyMode: 'realtime' });
  if (!r.meta || r.samples.length !== total) throw new Error(`encoder returned ${r.samples.length} of ${total} frames`);
  onProgress(1);
  return mp4({ W, H, fps, samples: r.samples, avcC: new Uint8Array(r.meta.description.buffer || r.meta.description), color: r.meta.colorSpace, audio });
}

export async function still(scene, p, f, t, { text = true, scale = 1 } = {}) {
  const [W, H] = SIZES[f], c = document.createElement('canvas'); c.width = W; c.height = H;
  scene.draw(c.getContext('2d'), p, f, t, { text });
  let o = c;
  if (scale !== 1) { o = document.createElement('canvas'); o.width = W * scale; o.height = H * scale; const x = o.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, o.width, o.height); }
  return new Promise(r => o.toBlob(r, 'image/jpeg', .97));
}
