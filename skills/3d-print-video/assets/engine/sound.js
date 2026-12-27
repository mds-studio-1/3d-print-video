// Sound effects, synthesised from scratch and timed by the project itself, so there is nothing to license.
import { SHOTS } from './film.js';
export const RATE = 48000;

// What happens in the video, and when.
export function soundEvents(p) {
  const D = p.duration, out = [], add = (t, kind, o = {}) => { if (t >= 0 && t < D - .03) out.push({ t, kind, ...o }); };
  if (p.film) { // the camera leads; the words stay quiet, so that the big moments are heard
    const S = p.film.shots;
    for (const s of S.slice(1)) add(s.from, 'whoosh', { len: (s.to - s.from) * .95, gain: SHOTS[s.type].spin ? 1.15 : s.type === 'hero' ? 1 : .55, pan: 0 });
    if (!p.film.calm && S.some(s => s.spin !== false && SHOTS[s.type].spin)) add(S.find(s => SHOTS[s.type].spin).to - .3, 'thump');
    add(p.film.landing - (p.film.calm ? .4 : .22), 'thump'); add(p.film.landing + .1, 'glint');
    const c = S.find(s => s.type === 'colors'), k = (p.look.variants || []).length + 1; if (c && k > 1) for (let i = 1; i < k; i++) add(c.start + (c.end - c.start) * i / k, 'pop', { up: i });
    const m = S.find(s => s.type === 'build'); if (m) { add(m.start, 'printer', { len: m.end - m.start - .3 }); add(m.end - .3, 'done'); }
  }
  for (const b of p.blocks) {
    if (b.anim === 'none' || b.sound === false) continue;
    const pan = b.pos?.h && !p.formats.v ? (b.pos.h.x - .5) * .8 : 0;
    if (p.film && !['type', 'pop'].includes(b.anim) && !b.box) continue;
    const start = b.show.at(-1)[0];
    if (b.anim === 'type') { const n = Math.min(40, b.text.replace(/\s/g, '').length), len = Math.min(1.4, (b.end - b.start) * .6); for (let i = 0; i < n; i++) add(start + len * i / n, 'key', { pan, i }); }
    else if (b.anim === 'pop') add(start + .04, 'pop', { pan });
    else if (b.box) add(start + .12, 'button', { pan });
    else add(start, 'whoosh', { len: b.role === 'title' ? .55 : .4, gain: b.role === 'title' ? 1 : .6, pan });
  }
  for (const m of p.moves) {
    if (m.sound === false) continue;
    const go = (a, b, closing) => { add(a, m.type === 'slide' ? 'slide' : 'hinge', { len: b - a }); add(b - .12 * (b - a), closing ? 'clack' : 'tick', {}); };
    go(m.start, m.end, false); if (m.back) go(m.rs ?? D - m.end, m.re ?? D - m.start, true);
  }
  if (p.film) return out.sort((a, b) => a.t - b.t);
  const M = p.motion;
  if (M.type === 'print') { add(0, 'printer', { len: D * M.build }); add(D * M.build, 'done'); }
  if (M.type === 'swing' && !p.moves.length) for (const k of [0, .5]) add(D * k + D * .02, 'air', { len: D * .3, pan: k ? .3 : -.3 });
  if (M.type === 'turn' && !p.moves.length) for (let k = 0; k < Math.max(1, M.turns); k++) add(D * (k + .1) / Math.max(1, M.turns), 'air', { len: Math.min(3, D * .5 / Math.max(1, M.turns)) });
  const n = (p.look.variants || []).length + 1; if (n > 1) for (let i = 1; i <= n; i++) add(D * i / n - .3, 'pop', { up: i });
  return out.sort((a, b) => a.t - b.t);
}

export async function makeSound(p, style = p.sound) {
  const N = Math.round(p.duration * RATE), ac = new OfflineAudioContext(2, N, RATE), lively = style === 'lively', out = ac.createGain(); out.connect(ac.destination);
  // Seeded noise: the same project always sounds the same.
  let seed = 7; const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const noise = ac.createBuffer(1, RATE * 4, RATE), nd = noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = rnd() * 2 - 1;
  // A short room, so the clicks do not sound pasted on.
  const room = ac.createBuffer(2, RATE * .5, RATE); for (let c = 0; c < 2; c++) { const r = room.getChannelData(c); for (let i = 0; i < r.length; i++) r[i] = (rnd() * 2 - 1) * Math.exp(-i / RATE * 14) * .5; }
  const verb = ac.createConvolver(), wet = ac.createGain(); verb.buffer = room; wet.gain.value = lively ? .1 : .16; verb.connect(wet).connect(out);
  const bus = pan => { const q = ac.createStereoPanner(); q.pan.value = pan || 0; q.connect(out); q.connect(verb); return q; };
  const env = (t, points) => { const g = ac.createGain(); g.gain.value = 0; g.gain.setValueAtTime(0, Math.max(0, t)); for (const [dt, v] of points) g.gain.linearRampToValueAtTime(v, t + dt); return g; };
  const hiss = (t, len, type, freqs, Q, points, to) => {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = env(t, points); s.buffer = noise; s.loop = true; f.type = type; f.Q.value = Q;
    f.frequency.setValueAtTime(freqs[0], t); freqs.slice(1).forEach((x, i) => f.frequency.exponentialRampToValueAtTime(x, t + len * (i + 1) / (freqs.length - 1)));
    s.connect(f).connect(g).connect(to); s.start(t, rnd() * 3); s.stop(t + len + .05);
  };
  const tone = (t, type, f0, f1, len, gain, to, attack = .003) => {
    const s = ac.createOscillator(), g = ac.createGain(); s.type = type; s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(f1, t + Math.min(len, .09));
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + len); s.connect(g).connect(to); s.start(t); s.stop(t + len + .02);
  };
  const click = (t, gain, f, to) => { hiss(t, .03, 'bandpass', [f], 1.2, [[.001, gain], [.012, gain * .2], [.03, 0]], to); tone(t, 'sine', f * .8, f * .5, .03, gain * .3, to, .001); };
  const make = {
    whoosh: (e, o) => { const g = (lively ? .30 : .17) * e.gain; hiss(e.t, e.len, 'bandpass', lively ? [350, 2600, 700] : [260, 1200, 380], .8, [[e.len * .4, g], [e.len, 0]], o); },
    thump: (e, o) => { tone(e.t, 'sine', lively ? 120 : 95, 44, .34, lively ? .5 : .26, o, .004); hiss(e.t, .08, 'lowpass', [260], .4, [[.004, lively ? .25 : .1], [.08, 0]], o); },
    glint: (e, o) => [2093, 3136].forEach((f, i) => tone(e.t + i * .06, 'sine', f, f, .7, (lively ? .05 : .03) / (i + 1), o, .02)),
    air: (e, o) => hiss(e.t, e.len, 'lowpass', [200, 700, 200], .4, [[e.len * .5, lively ? .055 : .035], [e.len, 0]], o),
    pop: (e, o) => { const k = e.up ? Math.pow(2, (e.up - 1) * 2 / 12) : 1; tone(e.t, 'sine', (lively ? 340 : 260) * k, (lively ? 900 : 560) * k, .13, lively ? .42 : .26, o); },
    button: (e, o) => { click(e.t, lively ? .4 : .2, 2400, o); tone(e.t + .055, 'sine', 640, 760, .16, lively ? .2 : .11, o); },
    key: (e, o) => click(e.t, (lively ? .22 : .12) * (.8 + .4 * rnd()), 1900 + 500 * rnd(), o),
    tick: (e, o) => { click(e.t, lively ? .3 : .17, 1500, o); tone(e.t, 'sine', 230, 150, .07, lively ? .22 : .13, o); },
    clack: (e, o) => { // two plastic parts meeting: a hard edge, two body resonances, a small bounce
      for (const [dt, k] of [[0, 1], [.045, .3]]) { const g = (lively ? .75 : .45) * k; click(e.t + dt, g, 2100, o); hiss(e.t + dt, .07, 'bandpass', [820], 7, [[.002, g * 1.6], [.07, 0]], o); tone(e.t + dt, 'sine', 190, 105, .1, g * .7, o, .002); }
    },
    hinge: (e, o) => { hiss(e.t, e.len, 'bandpass', [420, 900, 420], .9, [[e.len * .5, lively ? .12 : .07], [e.len, 0]], o); if (lively) for (let i = 1; i < 9; i++) click(e.t + e.len * (.18 + .64 * i / 9), .06, 1300 + 60 * i, o); },
    slide: (e, o) => hiss(e.t, e.len, 'bandpass', [700, 1500, 800], 1.1, [[e.len * .3, lively ? .2 : .11], [e.len * .75, lively ? .16 : .09], [e.len, 0]], o),
    printer: (e, o) => {
      hiss(e.t, e.len, 'lowpass', [900], .3, [[.15, lively ? .05 : .03], [e.len - .1, lively ? .05 : .03], [e.len, 0]], o);
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = lively ? 1500 : 900; lp.connect(o); // stepper motors sing at the speed they move
      const notes = [220, 277, 330, 277, 247, 330, 370, 294]; let t = e.t + .05, i = 0;
      while (t < e.t + e.len - .15) { const l = .1 + .12 * rnd(), s = ac.createOscillator(), g = env(t, [[.012, lively ? .07 : .04], [l - .02, lively ? .06 : .035], [l, 0]]); s.type = 'square'; s.frequency.value = notes[i++ % 8] * (rnd() < .3 ? 1.5 : 1); s.connect(g).connect(lp); s.start(t); s.stop(t + l + .01); t += l + .012; }
    },
    done: (e, o) => [[0, 1046], [.11, 1568]].forEach(([dt, f]) => { tone(e.t + dt, 'sine', f, f, .6, lively ? .2 : .12, o); tone(e.t + dt, 'sine', f * 2, f * 2, .25, lively ? .06 : .03, o); })
  };
  for (const e of soundEvents(p)) make[e.kind](e, bus(e.pan));
  const buf = await ac.startRendering(), L = buf.getChannelData(0), R = buf.getChannelData(1); let peak = 0;
  for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const k = peak ? Math.min(4, (lively ? .8 : .5) / peak) * Math.min(1, p.volume) : 0, tail = RATE * .03; // the last 30 ms fade out, so a loop does not click
  for (let i = 0; i < N; i++) { const g = k * Math.min(1, (N - 1 - i) / tail); L[i] *= g; R[i] *= g; }
  return { L, R, peak: peak * k };
}

export function wav({ L, R }) {
  const n = L.length, b = new DataView(new ArrayBuffer(44 + n * 4)), s = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  s(0, 'RIFF'); b.setUint32(4, 36 + n * 4, true); s(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 2, true); b.setUint32(24, RATE, true); b.setUint32(28, RATE * 4, true); b.setUint16(32, 4, true); b.setUint16(34, 16, true); s(36, 'data'); b.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) { b.setInt16(44 + i * 4, L[i] * 32767, true); b.setInt16(46 + i * 4, R[i] * 32767, true); }
  return new Blob([b], { type: 'audio/wav' });
}

// AAC through the browser. Returns null where it has no AAC encoder (Chromium on Linux).
export async function encodeSound({ L, R }) {
  const base = { codec: 'mp4a.40.2', sampleRate: RATE, numberOfChannels: 2, bitrate: 160000 };
  if (!('AudioEncoder' in window) || !(await AudioEncoder.isConfigSupported(base).catch(() => ({}))).supported) return null;
  const chunks = []; let config = null, bad = null;
  const enc = new AudioEncoder({ output: (c, m) => { if (m?.decoderConfig?.description) config ||= m.decoderConfig; const data = new Uint8Array(c.byteLength); c.copyTo(data); chunks.push({ data, ts: c.timestamp, dur: c.duration }); }, error: e => { bad = e; } });
  enc.configure(base);
  // A little silence after the end pushes the last sounds out of the encoder.
  const n = L.length, pad = 4096, step = 4800;
  for (let i = 0; i < n + pad; i += step) {
    const m = Math.min(step, n + pad - i), a = new Float32Array(m * 2); a.set(L.subarray(i, i + m), 0); a.set(R.subarray(i, i + m), m);
    const f = new AudioData({ format: 'f32-planar', sampleRate: RATE, numberOfFrames: m, numberOfChannels: 2, timestamp: Math.round(i / RATE * 1e6), data: a }); enc.encode(f); f.close();
  }
  await enc.flush(); enc.close(); if (bad || !config) return null;
  // Every AAC encoder adds a different delay. Measure it, so sounds land on their frames.
  const heard = new Float32Array(n + 20000); let at = 0;
  const dec = new AudioDecoder({ output: d => { const a = new Float32Array(d.numberOfFrames); d.copyTo(a, { planeIndex: 0, format: 'f32-planar' }); if (at + a.length <= heard.length) heard.set(a, at); at += a.length; d.close(); }, error: e => { bad = e; } });
  dec.configure(config); for (const c of chunks) dec.decode(new EncodedAudioChunk({ type: 'key', timestamp: c.ts, duration: c.dur || 0, data: c.data })); await dec.flush(); dec.close();
  let loud = 0, m = 0; for (let i = 0; i < n; i++) if (Math.abs(L[i]) > m) { m = Math.abs(L[i]); loud = i; }
  const from = Math.max(0, loud - 1200), len = Math.min(3600, n - from); let delay = 0, best = -Infinity;
  if (!bad) for (let lag = 0; lag < 6000; lag++) { let s = 0; for (let i = 0; i < len; i += 1) s += L[from + i] * (heard[from + i + lag] || 0); if (s > best) { best = s; delay = lag; } }
  return { chunks, asc: new Uint8Array(config.description.buffer || config.description), delay, frames: n };
}
