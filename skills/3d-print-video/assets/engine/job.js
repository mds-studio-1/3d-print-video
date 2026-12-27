import { loadModel, findHinges } from './model.js';
import { Scene, SIZES } from './render.js';
import { encode, still } from './export.js';
import { makeSound, encodeSound, soundEvents, wav } from './sound.js';
import { audit, SHOTS } from './film.js';
import { PALETTES, FONTS, LAYOUTS, TONE, toneName, normalize, arrange, languages, localize } from './presets.js';

const job = JSON.parse(document.getElementById('job').textContent), url = s => '/project/' + s.split('/').map(encodeURIComponent).join('/');
const put = async (path, body) => { const r = await fetch(path, { method: 'PUT', body, headers: { 'X-Token': job.token } }); if (!r.ok) throw new Error(`could not save ${path}: ${r.status}`); };
const save = (name, blob) => put('/out/' + name.split('/').map(encodeURIComponent).join('/'), blob);
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const measure = mk(8, 8).getContext('2d'), scene = new Scene(), sheets = {}, notes = [];
let beat = 0; const progress = x => { if (Date.now() - beat > 3000) { beat = Date.now(); document.getElementById('msg').textContent = `3D Print Video: ${Math.round(x * 100)}%`; put('/progress', '').catch(() => {}); } };

const sheet = f => sheets[f.name] ||= new Promise(r => {
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.onload = l.onerror = r;
  l.href = `https://fonts.googleapis.com/css2?family=${f.name.replace(/ /g, '+')}${f.weights.length > 1 ? ':wght@' + f.weights.join(';') : ''}&display=block`; document.head.append(l);
});
const within = (x, s) => Promise.race([x, new Promise(r => setTimeout(r, s * 1000))]); // a silent network must not stop the film
const faces = {};
async function fonts(p) {
  for (const f of p.customFonts) faces[f.name] ||= new FontFace(f.name, `url("${url(f.src)}")`).load().then(x => document.fonts.add(x));
  await Promise.all(p.customFonts.map(f => faces[f.name].catch(() => {})));
  const missing = new Set();
  await Promise.all(p.blocks.filter(b => b.type === 'text' && b.text).map(async b => {
    const name = b.font || p.font, f = FONTS.find(x => x.name === name); if (f) await within(sheet(f), 10);
    const face = `${b.weight} 40px "${name}"`, has = t => within(document.fonts.load(face, t).then(r => r.length > 0, () => false), 10);
    if (!await has(b.text)) { missing.add(name); return; }
    // Fonts load in alphabets: check the letters one by one, or a foreign one silently comes from another font.
    const odd = [...new Set(b.text)].filter(c => c > '\x7f' && /\p{L}/u.test(c)), ok = await Promise.all(odd.map(has)), no = odd.filter((_, i) => !ok[i]);
    if (no.length) p.warnings.push(`font "${name}" has no letters ${no.join(' ')}; choose another font`);
  }));
  for (const m of missing) p.warnings.push(`font "${m}" did not load; a system font was used instead`);
}
async function prepare(d) { scene.drops?.clear(); const p = normalize(d); await fonts(p); await scene.loadImages(p, url); return arrange(p, scene, measure, SIZES); }
// Halving step by step keeps fine layer lines from turning into moire in small pictures.
function paint(x, p, f, t, X, Y, w, h) {
  let c = mk(...SIZES[f]); scene.draw(c.getContext('2d'), p, f, t);
  while (c.width > w * 2) { const n = mk(c.width / 2, c.height / 2); n.getContext('2d').drawImage(c, 0, 0, n.width, n.height); c = n; }
  x.drawImage(c, X, Y, w, h);
}
const jpg = c => new Promise(r => c.toBlob(r, 'image/jpeg', .92));

async function options(d, kind) {
  const pool = { palette: [{ ...TONE, ru: toneName(d.look?.color || '#f6f5f2'), en: toneName(d.look?.color || '#f6f5f2', true), id: TONE.en }, ...PALETTES], font: FONTS, layout: LAYOUTS }[kind], label = q => q.name || (d.lang === 'en' ? q.en : q.ru);
  const first = { palette: ['Tone on tone', 'Clay', 'Night blue', 'Graphite'], font: ['Unbounded', 'Oswald', 'Playfair Display', 'Golos Text'], layout: ['top', 'left', 'bottom'] }[kind];
  const names = job.only[kind] || first, base = normalize(d), warnings = [];
  const list = names.map(n => pool.find(q => [q.id, q.name, q.ru, q.en].some(x => x && x.toLowerCase() === n.toLowerCase())) || (warnings.push(`unknown ${kind} "${n}"`), null)).filter(Boolean);
  if (!list.length) throw new Error(`no such ${kind}; known: ${pool.map(q => q.name || q.id || q.en).join(', ')}`);
  const both = kind === 'layout' && base.formats.v && base.formats.h, f = base.formats.v ? 'v' : 'h', w = f === 'v' ? 400 : 640, h = f === 'v' ? 711 : 360, cols = f === 'v' ? list.length : Math.min(2, list.length), hh = both ? 225 + 16 : 0, pad = 24, lab = 52;
  const c = mk(cols * (w + pad) + pad, Math.ceil(list.length / cols) * (h + hh + lab + pad) + pad), x = c.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high';
  for (const [i, q] of list.entries()) {
    const dd = { ...d, [kind]: kind === 'font' ? q.name : q.id || q.en }; if (kind === 'font') dd.blocks = (d.blocks || []).map(({ font, ...b }) => b);
    if (kind === 'layout') dd.blocks = (d.blocks || []).map(({ at, align, nudge, ...b }) => b);
    const p = await prepare(dd), X = pad + (i % cols) * (w + pad), Y = pad + Math.floor(i / cols) * (h + hh + lab + pad);
    p.warnings.forEach(s => warnings.push(`${label(q)}: ${s}`));
    x.fillStyle = '#111111'; x.font = '600 26px system-ui, sans-serif'; x.textBaseline = 'middle'; x.fillText(`${i + 1}. ${label(q)}`, X, Y + lab / 2 - 4, w);
    const put1 = (ff, yy, ww, hhh) => { paint(x, p, ff, p.cover, X, yy, ww, hhh); };
    put1(f, Y + lab, w, h); if (both) put1('h', Y + lab + h + 16, w, 225); progress(i / list.length);
  }
  await save(`options-${kind}.jpg`, await jpg(c)); notes.push(`${kind}: ` + list.map((q, i) => `${i + 1}=${label(q)}`).join(', ')); return warnings;
}

// Numbered, coloured parts from two sides, with sizes and likely hinges, to work out what moves.
async function parts(d, raw) {
  const hue = ['#e4572e', '#2e86ab', '#f2b134', '#3a7d44', '#8e5fbf', '#e27396', '#4bb3a7', '#7a5230', '#5b6ee1', '#b8c334', '#c23b5a', '#6d7a86', '#f08a4b', '#1f6f5c', '#a4508b'];
  const n = raw.parts.length, shown = raw.parts.slice(0, 15), f1 = x => x.map(v => Math.round(v * 10) / 10).join(', '), p = normalize({ ...d, style: 'simple', moves: [], blocks: [], formats: { v: false }, palette: 'White', background: 'solid', motion: { type: 'still', zoom: 0 }, look: { layers: 0, shadow: false, parts: Object.fromEntries(shown.map((_, i) => [i + 1, hue[i]])) } });
  const c = mk(2 * 960, 540 + 60), x = c.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high';
  for (const [k, yaw] of [30, 210].entries()) { p.pose = { ...p.pose, yaw, pitch: 28 }; scene.setModel(raw, p); arrange(p, scene, measure, SIZES); paint(x, p, 'h', 0, k * 960, 0, 960, 540); }
  x.font = '600 24px system-ui, sans-serif'; x.textBaseline = 'middle';
  shown.forEach((_, i) => { const X = 24 + i * 78; x.fillStyle = hue[i]; x.fillRect(X, 556, 28, 28); x.fillStyle = '#111111'; x.fillText(String(i + 1), X + 36, 571); });
  await save('parts.jpg', await jpg(c));
  notes.push(`parts: ${n}. Coordinates are millimetres in the model file, Z up.`);
  raw.parts.slice(0, 40).forEach((q, i) => notes.push(`  part ${i + 1}: x ${f1([q.lo[0], q.hi[0]])} | y ${f1([q.lo[1], q.hi[1]])} | z ${f1([q.lo[2], q.hi[2]])} | ${q.tris} triangles`));
  if (n > 40) notes.push(`  and ${n - 40} smaller ones`);
  const hs = n > 1 ? findHinges(raw) : [];
  for (const h of hs) notes.push(`likely hinge: parts ${h.parts.join(' and ')}, "axis": "${h.axis}", "at": [${f1(h.at)}], pin radius ${Math.round(h.r * 10) / 10}, gap ${h.gap.toFixed(2)}`);
  if (n > 1 && !hs.length) notes.push('no hinge found by itself; work out the axis from the sizes and the picture');
  if (n === 1) notes.push('one solid body: nothing in this file can move separately');
}

async function preview(p, tag) {
  const fs = ['v', 'h'].filter(f => p.formats[f]), pad = 24, H = 1000, W = f => f === 'v' ? 562 : 1000, HH = f => f === 'v' ? 1000 : 562;
  // The main frames, then four moments of the video, so motion and timing are visible too.
  const main = fs.reduce((s, f) => s + W(f) + pad, pad), f0 = fs[0], sw = f0 === 'v' ? 225 : 400, sh = f0 === 'v' ? 400 : 225, moving = p.moves.length > 0, times = p.film ? p.film.shots.map((s, i, l) => { const a = s.to ?? s.start, b = l[i + 1]?.from ?? p.duration; return a + Math.max(0, b - a) * .72; }) : (moving ? [.02, .2, .3, .5] : [.06, .3, .55, .9]).map(k => k * p.duration);
  const mh = Math.max(...fs.map(HH)), width = Math.max(main, times.length * (sw + pad) + pad), c = mk(width, mh + sh + pad * 3 + 34), x = c.getContext('2d');
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; let X = pad;
  const one = (f, t, a, b, w, h) => { paint(x, p, f, t, a, b, w, h); };
  for (const f of fs) { one(f, p.cover, X, pad, W(f), HH(f)); X += W(f) + pad; }
  x.fillStyle = '#111111'; x.font = '600 20px system-ui, sans-serif';
  times.forEach((t, i) => { const a = pad + i * (sw + pad), b = mh + pad * 2 + 34; x.fillText(`${t.toFixed(1)} ${p.lang === 'en' ? 's' : 'с'}`, a, b - 10); one(f0, t, a, b, sw, sh); });
  await save(`preview${tag}.jpg`, await jpg(c));
  if (p.film) {
    p.warnings.push(...fs.flatMap(f => audit(p, scene, f, SIZES[f], measure))); notes.push(`shots${tag}: ${p.fits.len} (${p.duration.toFixed(1)} s)`);
    await draft(p, `preview${tag}.mp4`);
  }
}

// A small, quick version of the film: motion cannot be judged from still pictures.
async function draft(p, name) {
  const audio = p.sound === 'off' ? null : await encodeSound(await makeSound(p));
  await save(name, await encode(scene, p, p.formats.v ? 'v' : 'h', { scale: .5, most: 9, gop: p.fps, bitrate: 4e6, audio, onProgress: progress }));
}
// Frames at equal steps: how it moves, not only how it looks when it stands still.
async function strip(p, tag) {
  const f = p.formats.v ? 'v' : 'h', [a, b] = job.range || [0, p.duration], n = f === 'v' ? 24 : 20, cols = f === 'v' ? 8 : 5, w = f === 'v' ? 196 : 320, h = f === 'v' ? 348 : 180, c = mk(cols * (w + 8) + 8, Math.ceil(n / cols) * (h + 30) + 8), x = c.getContext('2d');
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.font = '600 15px system-ui, sans-serif';
  for (let i = 0; i < n; i++) { const t = Math.min(p.duration - .02, a + (b - a) * i / (n - 1)), X = 8 + (i % cols) * (w + 8), Y = 8 + Math.floor(i / cols) * (h + 30); paint(x, p, f, t, X, Y + 20, w, h); x.fillStyle = '#111111'; x.fillText(t.toFixed(2), X, Y + 14); progress(i / n); }
  await save(`strip${tag}.jpg`, await jpg(c));
}
async function styles(d) {
  for (const s of ['dynamic', 'calm']) { const p = await prepare({ ...d, style: s }); await draft(p, `style-${s}.mp4`); notes.push(`${s}: ${p.fits.len} (${p.duration.toFixed(1)} s)`); }
}
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
async function video(p, tag, source) {
  const fs = ['v', 'h'].filter(f => p.formats[f]), K = { v: 'vertical', h: 'horizontal' }, s = p.site, total = fs.length * (s.on ? 2 : 1), site = 'site' + tag; let n = 0, audio = null;
  if (p.sound !== 'off') {
    const snd = await makeSound(p); audio = await encodeSound(snd);
    if (!audio) { await save(`sound${tag}.wav`, wav(snd)); p.warnings.push('this browser cannot write AAC sound: the video is silent and the sound is saved next to it as WAV'); }
  }
  const name = p.name.normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 60) + tag || 'video', onProgress = x => progress((n + x) / total);
  for (const f of fs) {
    await save(`${name}-${K[f]}.mp4`, await encode(scene, p, f, { gop: p.fps, bitrate: p.fps === 60 ? 20e6 : 14e6, audio, onProgress })); n++;
    await save(`${name}-${K[f]}-cover.jpg`, await still(scene, p, f, p.cover));
    if (s.on && !(p.film && s.mode !== 'scroll')) {
      const live = s.mode !== 'loop', o = { text: s.text, scale: 2 / 3, blur: !live };
      await save(`${site}/reel-${K[f]}.mp4`, await encode(scene, p, f, { ...o, gop: live ? 4 : 60, bitrate: live ? 6e6 : 3.5e6, onProgress })); n++;
      await save(`${site}/poster-${K[f]}.jpg`, await still(scene, p, f, live ? 0 : p.cover, o));
    }
  }
  // A film with a beginning and an end cannot follow a mouse or loop, so those blocks get the plain round movement.
  if (s.on && p.film && s.mode !== 'scroll') {
    const q = await prepare({ ...source, style: 'simple', duration: undefined, sound: 'off' }), live = s.mode !== 'loop', o = { text: s.text, scale: 2 / 3 };
    for (const f of fs) { await save(`${site}/reel-${K[f]}.mp4`, await encode(scene, q, f, { ...o, gop: live ? 4 : 60, bitrate: live ? 6e6 : 3.5e6, onProgress })); n++; await save(`${site}/poster-${K[f]}.jpg`, await still(scene, q, f, live ? 0 : q.cover, o)); }
  }
  if (s.on) {
    const label = (p.blocks.find(b => b.role === 'title')?.text || p.name).replace(/\s+/g, ' ');
    const code = `<script src="print-reel.js" defer></script>\n<print-reel mode="${s.mode}"${s.mode === 'scroll' && s.pin ? ' pin="300"' : ''}\n  ${fs.map(f => `${K[f]}="reel-${K[f]}.mp4" poster-${K[f]}="poster-${K[f]}.jpg"`).join('\n  ')}\n  label="${esc(label)}"></print-reel>`;
    await save(`${site}/print-reel.js`, await (await fetch('/site/print-reel.js')).blob()); await save(`${site}/embed.txt`, code + '\n');
    await save(`${site}/index.html`, `<!doctype html>\n<html lang="${esc(p.code)}">\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>${esc(label)}</title>\n<style>body{margin:0;background:${p.palette.bg};color:${p.palette.text};font:18px/1.5 system-ui,sans-serif}.space{height:70vh;display:grid;place-items:center;padding:24px;text-align:center}</style>\n<div class="space"><p>${p.lang === 'en' ? 'Block preview. Scroll down.' : 'Проверка блока. Листайте вниз.'}</p></div>\n${code}\n<div class="space"></div>\n</html>\n`);
  }
}

try {
  const all = await (await fetch('/project/project.json')).json(), codes = languages(all), d = localize(all, codes[0]), start = normalize(d); let warnings = [];
  const raw = await loadModel([].concat(d.model).map(url)), known = start.moves.flatMap(m => m.parts).filter(i => !raw.parts[i - 1]);
  if (known.length) throw new Error(`no such part: ${known.join(', ')}; the model has ${raw.parts.length}`);
  scene.setModel(raw, start);
  notes.push(`model: ${[0, 1, 2].map(k => Math.round((Math.max(...raw.parts.map(q => q.hi[k])) - Math.min(...raw.parts.map(q => q.lo[k]))) * 10) / 10).join(' x ')} mm in the file (x, y, z), ${raw.pos.length / 9} triangles`);
  if (raw.parts.length > 1 && job.action !== 'parts') notes.push(`separate parts: ${raw.parts.length}`);
  if (job.action === 'parts') await parts(d, raw);
  else if (job.action === 'options') for (const k of job.kinds) warnings.push(...await options(d, k));
  else if (job.action === 'styles') await styles(d);
  else if (job.action === 'sound') {
    const p = await prepare(d); for (const k of ['soft', 'lively']) await save(`sound-${k}.wav`, wav(await makeSound(p, k)));
    notes.push('sounds: ' + soundEvents(p).map(e => `${e.t.toFixed(1)}s ${e.kind}`).join(', '));
  } else for (const code of codes) {
    if (!/^[a-z]{2,3}(-[a-z]{2,4})?$/i.test(code)) throw new Error(`"${code}" is not a language code like ru, de or en`);
    const tag = codes.length > 1 ? '-' + code : '', p = await prepare(localize(all, code)); await (job.action === 'video' ? video(p, tag, localize(all, code)) : job.action === 'strip' ? strip(p, tag) : preview(p, tag));
    warnings.push(...p.warnings.map(w => codes.length > 1 ? `${code}: ${w}` : w));
  }
  await put('/done', JSON.stringify({ warnings: [...new Set(warnings)], notes }));
  document.getElementById('msg').textContent = '3D Print Video ✓';
} catch (e) {
  await put('/done', JSON.stringify({ error: e.message === 'NO_ENCODER' ? 'this browser cannot write MP4; use a current Chrome or Edge' : String(e.message || e) }));
  document.getElementById('msg').textContent = String(e.message || e);
}
