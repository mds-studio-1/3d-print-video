// The director. It turns "calm" or "dynamic" into shots, camera, text timing and accents.
// Everything is derived from the project each time, so an edit re-plans the film instead of breaking it.
import { moveProgress } from './model.js';

const D = 5.2, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smoother = x => { x = clamp(x); return x * x * x * (x * (6 * x - 15) + 10); };
// Quick to leave, slow to arrive.
const travel = x => smoother(Math.pow(clamp(x), .72));

// seconds: natural length; least: shorter than this is hectic; text: words may be on screen; keep: dropped last
export const SHOTS = {
  macro:  { seconds: 1.5, least: 1.0, keep: 2, close: 1, yaw: -34, turn: 13, pitch: 4 },
  build:  { seconds: 3.4, least: 2.2, keep: 5, text: false, yaw: -40, turn: 16, pitch: 6 },
  reveal: { seconds: 2.3, least: 1.7, keep: 4, text: true, yaw: -20, turn: 7, pitch: 0, spin: true },
  work:   { seconds: 3.6, least: 2.6, keep: 6, text: true, yaw: -5, turn: 3, pitch: 0 },
  detail: { seconds: 1.5, least: 1.1, keep: 0, close: .85, yaw: 30, turn: -11, pitch: 10 },
  low:    { seconds: 2.3, least: 1.7, keep: 3, text: true, yaw: 30, turn: -8, pitch: -9 },
  top:    { seconds: 2.0, least: 1.6, keep: 1, text: true, yaw: -26, turn: 9, pitch: 26 },
  colors: { seconds: 2.4, least: 1.6, keep: 5, text: true, yaw: 22, turn: -14, pitch: 2 },
  hero:   { seconds: 3.1, least: 2.4, keep: 9, text: true, yaw: 0, turn: 0, pitch: 0 }
};
// Where the light comes from and how strong it is. Close-ups get it from the side, so that it draws the relief.
const LIGHT = { macro: [-.95, .55, .3, 1.55], detail: [.95, .6, .32, 1.5], reveal: [-.85, .85, .6, 1.3], low: [.8, .8, .6, 1.25], build: [-.9, .7, .5, 1.35], hero: [-.8, .8, .8, 1.4] };
const reading = b => .7 + .055 * (b.longest || String(b.text || '').length);

export function plan(p, d, warn) {
  const calm = p.style === 'calm', slow = calm ? 1.45 : 1, own = Array.isArray(d.shots) && d.shots.length > 0, colors = (p.look.variants || []).length;
  let list = (own ? d.shots : [p.motion.type === 'print' ? 'build' : 'macro', 'reveal', ...(p.moves.length ? ['work'] : calm ? [] : ['detail']), ...(colors ? ['colors'] : p.moves.length ? [] : ['low']), 'hero']).map(s => typeof s === 'string' ? { type: s } : { ...s });
  list = list.filter(s => SHOTS[s.type] || (warn.push(`unknown shot "${s.type}"; known: ${Object.keys(SHOTS).join(', ')}`), false));
  if (list.at(-1)?.type !== 'hero') { list = list.filter(s => s.type !== 'hero'); list.push({ type: 'hero' }); if (own) warn.push('a film ends on "hero": added'); }
  // Who speaks when: the title first, then one line at a time, everything together at the end.
  const free = b => b.fixed !== true, texts = p.blocks.filter(free), title = texts.find(b => b.role === 'title'), lines = texts.filter(b => b !== title && b.type === 'text' && !['cta', 'price'].includes(b.role));
  const assign = () => { list.forEach(s => s.say = []); const q = [title, ...lines].filter(Boolean); for (const s of list) if (SHOTS[s.type].text && s.type !== 'hero' && q.length) s.say.push(q.shift()); list.at(-1).say = texts; };
  const size = () => { for (const s of list) { const k = SHOTS[s.type]; s.min = Math.max(k.least, s.type === 'hero' ? 0 : Math.max(0, ...s.say.map(reading)) + .35); s.len = Math.max(s.min, s.seconds || (s.type === 'colors' ? .85 * (colors + 1) : k.seconds) * slow); } return list.reduce((n, s) => n + s.len, 0); };
  assign(); let total = size(); const wish = d.duration;
  if (wish) {
    // Too short for every shot: leave one out rather than rush them all.
    while (!own && list.length > 2 && list.reduce((n, s) => n + s.min, 0) > wish) { list.splice(list.indexOf(list.slice(0, -1).reduce((a, b) => SHOTS[b.type].keep < SHOTS[a.type].keep ? b : a)), 1); assign(); total = size(); }
    const min = list.reduce((n, s) => n + s.min, 0);
    if (min > wish + .05) { warn.push(`${wish} s is too short to read the texts; ${Math.ceil(min)} s or more, fewer shots or shorter texts`); for (const s of list) s.len = s.min * wish / min; }
    else { const k = (wish - min) / Math.max(.01, total - min); for (const s of list) s.len = s.min + (s.len - s.min) * k; }
    total = wish;
  }
  p.duration = Math.round(total * p.fps) / p.fps;
  let t = 0; for (const s of list) { s.start = t; t += s.len; s.end = t; } list.at(-1).end = p.duration;
  const T = i => Math.min(calm ? 1.7 : .95, list[i - 1].len * .8, list[i].len * .8);
  list.forEach((s, i) => { if (i) { const w = T(i); s.from = s.start - w * .45; s.to = s.from + w; } });
  const film = p.film = { shots: list, calm, bumps: [], flood: !calm && list[0].type === 'macro' ? list[1] : null };
  // Texts come in as the camera arrives and leave before it moves on.
  for (const b of texts) {
    b.show = list.filter(s => s.say.includes(b)).map(s => [s.from == null ? s.start + .5 : s.from + (s.to - s.from) * .66, s === list.at(-1) ? p.duration : list[list.indexOf(s) + 1].from + .12, list.indexOf(s)]);
    const h = b.show.at(-1), order = { title: 0, subtitle: .18, price: .45, cta: .7 }[b.role] ?? .3;
    h[0] += order * (calm ? 1.4 : 1); if (b.show.length > 1 && b.show.at(-2)[1] > h[0] - .35) { b.show.at(-2)[1] = p.duration; b.show.at(-2)[2] = list.length - 1; b.show.pop(); } // no blinking between neighbours
  }
  // Parts open while the camera watches them and close as the last shot lands.
  const work = list.find(s => s.type === 'work'), hero = list.at(-1);
  p.moves.forEach((m, i) => {
    if (m.fixed) return; const s = work || hero, a = (s.from == null ? s.start : s.to - .25) + Math.min(i, 3) * .12;
    m.start = a; m.end = a + Math.min(calm ? 2.4 : 1.5, (s.end - a) * .62);
    if (m.back) { if (work) { m.rs = hero.start - .3; m.re = Math.min(hero.start + (calm ? 1.6 : 1), p.duration - .8); } else { m.back = false; } }
  });
  // Words wait until a closing lid is out of their way.
  const shut = Math.max(0, ...p.moves.filter(m => m.back).map(m => m.re - .3)); for (const b of texts) { const h = b.show.at(-1), late = shut - film.shots.at(-1).from - .5; if (work && h[2] === list.length - 1 && late > 0 && b.show.length < 2 | h[0] < shut) h[0] = Math.min(p.duration - 1.6, Math.max(h[0], shut + ({ title: 0, subtitle: .18, price: .4, cta: .6 }[b.role] ?? .3))); }
  film.landing = hero.from == null ? .3 : hero.to;
  for (const m of p.moves) if (m.back) film.bumps.push(m.re - .08 * (m.re - m.rs));
  p.fits = { len: list.map(s => `${s.type} ${s.start.toFixed(1)}-${s.end.toFixed(1)}`).join(', ') };
}

// ---------- camera ----------
function project(g, p, yaw, pitch, t, T = [0, 0, 0]) {
  const c = Math.cos(yaw), s = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), M = g.at(t), out = [];
  for (let i = 0; i < g.pts.length; i += 4) {
    const m = M[g.pts[i + 3]], a = g.pts[i], b = g.pts[i + 1], d = g.pts[i + 2], x = m[0] * a + m[4] * b + m[8] * d + m[12], y = m[1] * a + m[5] * b + m[9] * d + m[13], z = m[2] * a + m[6] * b + m[10] * d + m[14];
    const X = c * x + s * z, Z = c * z - s * x, w = [X, y, Z], u = [X - T[0], y - T[1], Z - T[2]], ez = sp * u[1] + cp * u[2] - D, k = .72 * D / -ez;
    out.push([u[0] * k, (cp * u[1] - sp * u[2]) * k, ez, w]);
  }
  return out;
}
const span = q => { let a = 9e9, b = -9e9, c = 9e9, d = -9e9; for (const [x, y] of q) { if (x < a) a = x; if (x > b) b = x; if (y < c) c = y; if (y > d) d = y; } return [a, b, c, d]; };

// Rest position of every shot, measured on the real shape, in this format.
export function stage(p, scene, f, [W, H]) {
  const min = Math.min(W, H), g = scene.shape(p), hero = (p.pose.yaw || 0), base = p.pose.pitch ?? 14, dir = p.motion.reverse ? -1 : 1, rad = Math.PI / 180, keys = []; let extra = 0;
  // A flat product seen edge-on is only a line, so the camera stays in front of it.
  const near = project(g, p, hero * rad, 0, p.duration), across = project(g, p, (hero + 90) * rad, 0, p.duration), w0 = span(near), w1 = span(across), flat = (w1[1] - w1[0]) / (w0[1] - w0[0]) < .4;
  for (const [i, s] of p.film.shots.entries()) {
    const k = SHOTS[s.type], a = flat ? .85 : 1, pitch = clamp(base + (flat ? k.pitch * .5 : k.pitch) + (s.pitch || 0), 1, 60), turn = k.turn * dir * (p.film.calm ? .6 : 1), mid = (s.start + s.end) / 2;
    if (k.spin && i && !p.film.calm && s.spin !== false) extra += 360 * dir;
    const yaw = hero + (k.yaw * dir + (s.yaw || 0)) * a, key = { s: 1, x: .5, y: .5, T: [0, 0, 0], lens: 0, light: LIGHT[s.type] || LIGHT.hero, yaw, turn, pitch, mid, extra, push: s.type === 'hero' ? .02 : .03 };
    if (k.close) key.close = { k: k.close * (s.zoom || 1), at: s.at };
    else {
      // Exact outline over the whole shot, so the model is as large as the free space allows and never cut.
      const b = [9e9, -9e9, 9e9, -9e9];
      const from = s.type === 'hero' ? Math.max(s.to ?? s.start, ...p.moves.filter(m => m.back).map(m => m.re ?? 0)) : s.to ?? s.start, until = p.film.shots[i + 1]?.from ?? p.duration;
      for (let n = 0; n <= 6; n++) { const t = from + Math.max(0, until - from) * n / 6, q = span(project(g, p, (yaw + turn * (t - mid)) * rad, pitch * rad, Math.min(t, p.duration - .01))); b[0] = Math.min(b[0], q[0]); b[1] = Math.max(b[1], q[1]); b[2] = Math.min(b[2], q[2]); b[3] = Math.max(b[3], q[3]); }
      const r = s.room[f], pl = p.own?.[f];
      key.s = Math.min((r.r - r.l) * W / ((b[1] - b[0]) * min / 2), (r.b - r.t) * H / ((b[3] - b[2]) * min / 2)) * .93; // a larger model may grow sideways, but never into the words
      const grown = key.s * p.modelSize * (s.zoom || 1), most = Math.max(key.s, Math.min((r.b - r.t) * H / ((b[3] - b[2]) * min / 2) * .98, (f === 'v' ? .96 : r.r - r.l) * W / ((b[1] - b[0]) * min / 2)));
      if (grown > most * 1.01 && s.type === 'hero') p.warnings.push(`${f}: the model already fills the free space; shorter or fewer texts make room for a larger one`);
      key.s = Math.min(grown, most);
      key.x = (r.l + r.r) / 2 - key.s * (b[0] + b[1]) / 2 * min / 2 / W; key.y = (r.t + r.b) / 2 + key.s * (b[2] + b[3]) / 2 * min / 2 / H;
      if (pl) Object.assign(key, pl);
    }
    keys.push(key);
  }
  (p.keys ||= {})[f] = keys;
}
// Look around the product for the most interesting spot: full of shape, not a blank wall and not thin air.
function closeUp(p, scene, f, [W, H], i) {
  const key = p.keys[f][i], min = Math.min(W, H), rad = Math.PI / 180, q = project(scene.shape(p), p, key.yaw * rad, key.pitch * rad, key.mid), b = span(q), taken = p.keys[f].filter(k => k.spot).map(k => k.spot), found = [];
  key.s = key.close.k * (f === 'v' ? 1.5 : 1.25) * W / (Math.min(b[1] - b[0], b[3] - b[2]) * min / 2);
  key.s = Math.min(key.s, 3.2 * Math.max(W, H) / (Math.max(b[1] - b[0], b[3] - b[2]) * min / 2));
  const rows = { top: [.6, .82], middle: [0], bottom: [-.6, -.82] }[key.close.at] || [-.55, -.25, .05, .35, .6], c = document.createElement('canvas'); c.width = f === 'v' ? 54 : 96; c.height = f === 'v' ? 96 : 54; const x = c.getContext('2d', { willReadFrequently: true });
  for (const v of rows) for (const u of [-.5, 0, .5]) {
    const sx = (b[0] + b[1]) / 2 + u * (b[1] - b[0]) / 2, sy = (b[2] + b[3]) / 2 + v * (b[3] - b[2]) / 2, R = .16 * Math.max(b[1] - b[0], b[3] - b[2]); let best = null;
    for (const o of q) { const m = Math.hypot(o[0] - sx, o[1] - sy); if (m < R && (!best || o[2] - m * .5 > best.v)) best = { v: o[2] - m * .5, o }; }
    if (!best) continue;
    const cam = { ...key, T: best.o[3], yaw: key.yaw * rad, pitch: key.pitch * rad }; x.clearRect(0, 0, c.width, c.height); x.drawImage(scene.renderModel(p, f, key.mid, { cam, plain: true }), 0, 0, c.width, c.height);
    const px = x.getImageData(0, 0, c.width, c.height).data; let on = 0, edge = 0;
    for (let j = 0; j < px.length - c.width * 4 - 4; j += 4) if (px[j + 3] > 240) { on++; edge += Math.min(60, Math.abs(px[j + 1] - px[j + 5]) + Math.abs(px[j + 1] - px[j + c.width * 4 + 1])); }
    const cover = on / (px.length / 4), far = taken.length ? Math.min(...taken.map(s => Math.hypot(s[0] - u, s[1] - v))) : 1;
    found.push({ T: best.o[3], spot: [u, v], score: (edge / (px.length / 4) + 1.5) * (cover < .5 ? cover * .8 : cover > .97 ? .75 : 1) * (far < .5 ? .35 : 1) });
  }
  const win = found.sort((a, b) => b.score - a.score)[0]; if (win) { key.T = win.T; key.spot = win.spot; }
  key.lens = (p.film.calm ? .13 : .1) / key.s; key.push = .07; key.ready = true;
}
export function camera(p, scene, f, size, t) {
  const S = p.film.shots, K = p.keys[f], rad = Math.PI / 180;
  const rest = i => {
    const k = K[i]; if (k.close && !k.ready) closeUp(p, scene, f, size, i);
    const s = S[i], u = clamp((t - s.start) / (s.end - s.start), -.3, 1.3);
    return { yaw: k.yaw + k.extra + k.turn * (t - k.mid), pitch: k.pitch, s: k.s * (1 + k.push * (i === S.length - 1 ? smoother(u) : u)), x: k.x, y: k.y, T: k.T, lens: k.lens, light: k.light };
  };
  let c = null, w = 1; for (let i = 0; i < S.length; i++) {
    if (i && t < S[i].from) break; const n = rest(i); if (!c) { c = n; continue; } w = travel((t - S[i].from) / (S[i].to - S[i].from)); const m = (a, b) => a + (b - a) * w;
    c = { yaw: m(c.yaw, n.yaw), pitch: m(c.pitch, n.pitch), s: Math.exp(m(Math.log(c.s), Math.log(n.s))), x: m(c.x, n.x), y: m(c.y, n.y), T: c.T.map((v, j) => m(v, n.T[j])), lens: m(c.lens, n.lens), light: c.light.map((v, j) => m(v, n.light[j])) };
  }
  // Without a close-up to start from, the first picture still arrives with a move.
  if (!K[0].close && S[0].type !== 'build') { const e = 1 - travel((t + .12) / (p.film.calm ? 1.8 : 1.15)), dir = p.motion.reverse ? -1 : 1; c.s *= 1 + (p.film.calm ? .14 : .4) * e; c.yaw -= (p.film.calm ? 22 : 75) * e * dir; }
  // A closing lid gives the whole product a tiny knock.
  for (const b of p.film.bumps) if (t > b) c.s *= 1 - .014 * Math.exp(-9 * (t - b)) * Math.cos(26 * (t - b));
  return { ...c, yaw: c.yaw * rad, pitch: c.pitch * rad };
}
export const flood = (p, t) => { const s = p.film.flood; return s ? travel((t - s.from) / (s.to - s.from)) : 1; };
export const buildLevel = (p, t) => { const s = p.film.shots.find(s => s.type === 'build'); return s ? clamp((t - s.start) / (s.end - s.start - .3)) : 1; };
export const colorAt = (p, t) => { const s = p.film.shots.find(s => s.type === 'colors'), n = (p.look.variants || []).length + 1; if (!s || n < 2) return 0; const u = (t - s.start) / (s.end - s.start) * n; return u <= 0 || u >= n ? 0 : u; };
export const moving = (p, t, dt) => p.moves.some(m => Math.abs(moveProgress(m, t + dt, p.duration) - moveProgress(m, t, p.duration)) > .001);

// Look at the finished frames: words on top of the product, a product that is cut or missing.
export function audit(p, scene, f, [W, H], ctx) {
  const c = document.createElement('canvas'); c.width = W / 20; c.height = H / 20; const x = c.getContext('2d', { willReadFrequently: true }), out = new Set();
  for (const [i, s] of p.film.shots.entries()) for (const k of [.35, .6, .9]) {
    if (SHOTS[s.type].close || s.type === 'build') continue; const next = p.film.shots[i + 1], a = s.to ?? s.start, b = next ? next.from : p.duration - .04, t = a + (b - a) * k; if (b <= a) continue;
    x.clearRect(0, 0, c.width, c.height); x.drawImage(scene.renderModel(p, f, t, { blur: false }), 0, 0, c.width, c.height); const px = x.getImageData(0, 0, c.width, c.height).data, on = (X, Y) => px[(Y * c.width + X) * 4 + 3] > 235; let n = 0, edge = 0;
    for (let Y = 0; Y < c.height; Y++) for (let X = 0; X < c.width; X++) if (on(X, Y)) { n++; if (!X || !Y || X === c.width - 1 || Y === c.height - 1) edge++; }
    if (n < c.width * c.height * .02) out.add(`${f}: the product is very small in "${s.type}"`); if (edge > 1) out.add(`${f}: the product is cut off in "${s.type}"`);
    for (const q of p.blocks) if (!q.behind && (q.stay?.[f] || q.show).some(([m, e]) => t >= m && t < e)) { const r = scene.layout(ctx, p, q, f, (q.stay?.[f] || q.show).find(([m, e]) => t >= m && t < e)[2]); let hit = 0; for (let Y = Math.max(0, Math.ceil(r.y / 20)); Y < Math.min(c.height, r.y / 20 + r.h / 20 - 1); Y++) for (let X = Math.max(0, Math.ceil(r.ink[0] / 20)); X < Math.min(c.width, r.ink[1] / 20 - 1); X++) if (on(X, Y)) hit++; if (hit > 3) out.add(`${f}: "${(q.text || q.src).slice(0, 24)}" covers the product in "${s.type}"`); }
  }
  return [...out];
}
