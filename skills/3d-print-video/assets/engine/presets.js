import { plan, stage } from './film.js';

export const PALETTES = [
  { ru: 'Глина', en: 'Clay', bg: '#efe3d6', bg2: '#d9bfa6', model: '#c4613a', text: '#33201a', accent: '#8e3b1f' },
  { ru: 'Мята', en: 'Mint', bg: '#dff0e8', bg2: '#a9d6c3', model: '#f6f4ec', text: '#10372c', accent: '#0f7a5a' },
  { ru: 'Ночной синий', en: 'Night blue', bg: '#0e1b3d', bg2: '#27428a', model: '#f1efe6', text: '#ffffff', accent: '#ffb83d' },
  { ru: 'Лимон', en: 'Lemon', bg: '#ffe14a', bg2: '#ffc61a', model: '#2b2d33', text: '#1c1d21', accent: '#e8401c' },
  { ru: 'Графит', en: 'Graphite', bg: '#24272b', bg2: '#484d55', model: '#ff6a2b', text: '#f5f5f3', accent: '#ff6a2b' },
  { ru: 'Сирень', en: 'Lilac', bg: '#e4dcf5', bg2: '#bda9e6', model: '#4b2f8f', text: '#26164f', accent: '#d63a7a' },
  { ru: 'Белый', en: 'White', bg: '#f7f7f7', bg2: '#d9dcdf', model: '#2f62d9', text: '#15181d', accent: '#2f62d9' },
  { ru: 'Томат', en: 'Tomato', bg: '#d93a2b', bg2: '#a82318', model: '#fff2df', text: '#fff6ea', accent: '#ffd23f' },
  { ru: 'Лес', en: 'Forest', bg: '#1d3b2f', bg2: '#3f6b51', model: '#e6c98f', text: '#f3eddc', accent: '#f08a4b' },
  { ru: 'Пудра', en: 'Powder', bg: '#fbdfe0', bg2: '#f3b5bb', model: '#fffaf5', text: '#5a1f33', accent: '#c22f5b' },
  { ru: 'Небо', en: 'Sky', bg: '#bfe3f7', bg2: '#76bce6', model: '#ff7f50', text: '#0d3552', accent: '#0b5c8f' },
  { ru: 'Чёрный', en: 'Black', bg: '#0b0b0c', bg2: '#33343a', model: '#d8dade', text: '#ffffff', accent: '#c8f031' }
];
// The background takes the colour of the plastic, so only light and shadow draw the shape.
export const TONE = { ru: 'Тон в тон', en: 'Tone on tone' };
export function tone(color) {
  const c = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)), mix = (to, k) => '#' + c.map((x, i) => Math.round(x + (to[i] - x) * k).toString(16).padStart(2, '0')).join('');
  const light = .3 * c[0] + .59 * c[1] + .11 * c[2], white = [255, 255, 255], black = [0, 0, 0], text = light > 120 ? mix(black, .86) : mix(white, .92);
  return light > 215 ? { bg: mix(white, .7), bg2: mix(black, .065), model: color, text, accent: text } : light < 45 ? { bg: mix(white, .13), bg2: mix(white, .04), model: color, text, accent: text } : { bg: mix(white, .16), bg2: mix(black, .12), model: color, text, accent: text };
}
export const toneName = (color, en) => { const v = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)); return Math.min(...v) > 225 ? (en ? 'White on white' : 'Белое на белом') : Math.max(...v) < 50 ? (en ? 'Black on black' : 'Чёрное на чёрном') : en ? TONE.en : TONE.ru; };

const w = [400, 700, 900], two = [400, 700], one = [400];
export const FONTS = [['Unbounded', w], ['Montserrat', w], ['Rubik', w], ['Golos Text', w], ['Nunito', w], ['Oswald', two], ['Alumni Sans', w], ['Comfortaa', two], ['Roboto Slab', w], ['Playfair Display', w], ['Lora', two], ['Cormorant', two], ['JetBrains Mono', two], ['Dela Gothic One', one], ['Russo One', one], ['Yeseva One', one], ['Rubik Mono One', one], ['Press Start 2P', one], ['Lobster', one], ['Pacifico', one], ['Caveat', two], ['Marck Script', one]].map(([name, weights]) => ({ name, weights }));

// Where each block goes. Vertical position first, then side: "top", "bottom-left", "right", "center".
export const LAYOUTS = [
  { id: 'top', ru: 'Заголовок сверху', en: 'Title on top', align: 'center', v: { title: 'top', subtitle: 'top', price: 'bottom', cta: 'bottom', other: 'bottom' }, h: { other: 'left' } },
  { id: 'left', ru: 'По левому краю', en: 'Left aligned', align: 'left', v: { title: 'top-left', subtitle: 'top-left', price: 'bottom-left', cta: 'bottom-left', other: 'bottom-left' }, h: { other: 'left' } },
  { id: 'bottom', ru: 'Весь текст внизу', en: 'All text below', align: 'center', v: { other: 'bottom' }, h: { other: 'right' } }
];
const SIZE = { title: .085, subtitle: .042, price: .08, cta: .042, other: .05 };
const KIND = { title: { weight: 900, start: 0 }, subtitle: { weight: 400, start: .6 }, price: { weight: 900, start: 1.4, color: 'accent', anim: 'pop' }, cta: { weight: 700, start: 2, box: 'pill', boxColor: 'accent', color: 'bg' } };

// The project in one language. A text is a string, the same everywhere, or {"ru": "...", "de": "..."}.
export const languages = d => [].concat(d.languages || d.lang || 'ru').map(String);
export function localize(d, code) {
  const missing = [];
  const blocks = (d.blocks || []).map(b => {
    if (!b.text || typeof b.text !== 'object') return b;
    if (b.text[code] == null) missing.push(Object.values(b.text)[0]);
    return { ...b, longest: Math.max(...Object.values(b.text).map(x => String(x).length)), text: b.text[code] ?? Object.values(b.text)[0] };
  });
  return { ...d, blocks, code, missing };
}

// Turn a short project.json into a complete one. Everything has a default.
export function normalize(d) {
  const en = d.lang === 'en', isTone = x => /^(tone on tone|тон в тон|white on white|белое на белом|black on black|чёрное на чёрном)$/i.test(x), find = (list, x) => list.find(q => [q.id, q.ru, q.en].some(n => n && String(x).toLowerCase() === n.toLowerCase()));
  const p = { lang: 'ru', name: 'video', duration: 10, fps: 30, background: 'gradient', font: 'Unbounded', customFonts: [], modelSize: 1, sound: 'off', volume: 1, style: 'simple', ...d }; p.duration ||= 10;
  const pal = typeof d.palette === 'string' ? isTone(d.palette) ? tone(d.look?.color || '#f6f5f2') : find(PALETTES, d.palette) : d.palette, warn = (d.missing || []).map(t => `no ${d.code} text for "${String(t).slice(0, 30)}"`);
  if (!['off', 'soft', 'lively'].includes(p.sound)) { warn.push(`unknown sound "${p.sound}"; use off, soft or lively`); p.sound = 'off'; }
  if (!['simple', 'calm', 'dynamic'].includes(p.style)) { warn.push(`unknown style "${p.style}"; use dynamic, calm or simple`); p.style = 'dynamic'; }
  const film = p.style !== 'simple'; p.duration = Math.min(60, Math.max(3, p.duration));
  if (typeof d.palette === 'string' && !pal) warn.push(`unknown palette "${d.palette}"`);
  p.palette = { ...PALETTES[0], ...pal };
  p.formats = { v: true, h: true, ...d.formats };
  p.look = { finish: 'matte', layers: .6, layerHeight: .3, shadow: true, variants: [], parts: {}, ...d.look };
  if (/^#[0-9a-f]{6}$/i.test(p.look.color || '')) p.palette.model = p.look.color;
  p.motion = { type: 'turn', turns: 1, angle: 35, build: .45, zoom: .1, reverse: false, ...d.motion };
  // Times default to a slow unfold in the first half and the same way back in the second.
  p.moves = (d.moves || []).map(m => {
    const back = m.back ?? true, q = { type: m.by ? 'slide' : 'turn', from: 0, back, start: p.duration * .1, end: p.duration * (back ? .42 : .6), ...m };
    q.parts = [].concat(m.parts || []); q.fixed = m.start != null || m.end != null;
    if (!q.parts.length) throw new Error('every move needs "parts"');
    if (q.type === 'turn' && (!Array.isArray(q.at) || !q.axis || q.to == null)) throw new Error('a turning move needs "at", "axis" and "to"');
    if (q.type === 'slide' && !Array.isArray(q.by)) throw new Error('a sliding move needs "by"');
    if (back && q.end > p.duration / 2) { warn.push('a move that comes back has to end before the middle of the video; shortened'); q.end = p.duration / 2; q.start = Math.min(q.start, q.end - .5); }
    return q;
  });
  p.pose = { rx: 0, ry: 0, rz: 0, yaw: 20, pitch: 14, ...d.pose };
  p.site = { on: false, mode: 'scroll', pin: false, text: true, ...d.site };
  const lay = find(LAYOUTS, d.layout || 'top'); if (!lay) warn.push(`unknown layout "${d.layout}"`);
  const L = lay || LAYOUTS[0];
  p.source = Object.fromEntries((d.blocks || []).map((k, i) => ['b' + i, k]));
  p.blocks = (d.blocks || []).map((k, i) => {
    const n = { fixed: k.start != null || k.end != null, id: 'b' + i, type: k.src ? 'image' : 'text', weight: 700, color: 'text', align: L.align, anim: 'rise', start: 0, end: p.duration, size: 1, ...KIND[k.role], ...(film ? { anim: { title: 'words', cta: 'grow', price: 'pop' }[k.role] || 'rise' } : {}), ...k };
    n.text = String(n.text ?? '');
    const ws = FONTS.find(x => x.name === (n.font || p.font))?.weights;
    if (ws && !ws.includes(n.weight)) n.weight = ws.reduce((a, c) => Math.abs(c - n.weight) < Math.abs(a - n.weight) ? c : a);
    if (!(film && !n.fixed)) n.start = Math.max(0, Math.min(n.start, p.duration - .2)); n.end = Math.min(p.duration, Math.max(n.end, n.start + .2)); n.show = [[n.start, n.end]];
    n.at = Object.fromEntries(['v', 'h'].map(f => [f, (typeof k.at === 'string' ? k.at : k.at?.[f]) || L[f][k.role] || L[f].other]));
    n.base = (SIZE[k.role] || SIZE.other) * (film && k.role === 'title' ? 1.14 : 1); return n;
  });
  if (film) plan(p, { ...d, blocks: undefined }, warn);
  p.cover = Math.min(d.cover ?? (film ? p.duration - .5 : p.duration * .7), p.duration - .04);
  p.warnings = warn; return p;
}

// Stack the text blocks in their corners, then give the model the space that is left.
export function arrange(p, scene, ctx, SIZES) {
  for (const f of ['v', 'h']) {
    if (!p.formats[f]) continue;
    const [W, H] = SIZES[f], min = Math.min(W, H), gap = .03 * min, groups = {}, rects = [];
    // Vertical video keeps clear of the app's own buttons and captions.
    const safe = f === 'v' ? { l: .065, r: .87, t: .085, b: .8 } : { l: .05, r: .95, t: .08, b: .92 };
    for (const b of p.blocks) {
      const at = b.at[f], row = /top/.test(at) ? 'top' : /bottom/.test(at) ? 'bottom' : 'middle', col = /left/.test(at) ? 'left' : /right/.test(at) ? 'right' : 'center';
      if (!/^(top|bottom|middle|center|left|right)(-(left|right|center))?$/.test(at)) p.warnings.push(`unknown place "${at}"`);
      const full = row !== 'middle' && col === 'center', w = b.type === 'image' ? .25 * b.size : f === 'v' ? (col === 'center' ? .74 : .8) : full ? .8 : .42;
      const x = f === 'v' ? (col === 'left' ? safe.l + w / 2 : col === 'right' ? safe.r - w / 2 : .5) : col === 'left' ? safe.l + (b.type === 'image' ? w : .42) / 2 : col === 'right' ? safe.r - (b.type === 'image' ? w : .42) / 2 : .5;
      b.pos = { ...b.pos, [f]: { x, y: .5, w, size: b.base * b.size } };
      // A bigger title is only better while it does not cost an extra line.
      if (p.film && b.role === 'title') { const big = scene.layout(ctx, p, b, f), z = b.pos[f].size; b.pos[f].size = z / 1.14; const q0 = scene.layout(ctx, p, b, f); if (!q0.over && q0.lines.length >= big.lines.length) b.pos[f].size = z; }
      // A long word must never be cut: shrink the block until it fits.
      let q = scene.layout(ctx, p, b, f), n = 0;
      while (q.over && n++ < 60) { b.pos[f].size *= .96; q = scene.layout(ctx, p, b, f); }
      if (n) p.warnings.push(`${f}: "${b.text.slice(0, 30)}" was reduced to ${Math.round(Math.pow(.96, n) * 100)}% to fit`);
      (groups[row + ' ' + col] ||= { row, col, list: [] }).list.push([b, q.h]);
    }
    for (const g of Object.values(groups)) {
      const total = g.list.reduce((s, [, h]) => s + h, 0) + gap * (g.list.length - 1);
      let y = g.row === 'top' ? safe.t * H : g.row === 'bottom' ? safe.b * H - total : (H - total) / 2;
      for (const [b, h] of g.list) {
        const o = b.pos[f], move = b.nudge?.[f] || b.nudge || {};
        o.y = (y + h / 2) / H + (move.y || 0); o.x += move.x || 0; y += h + gap;
        if (!b.behind) rects.push({ b, ...g, q: scene.layout(ctx, p, b, f) });
      }
    }
    for (const { b, q } of rects) if (q.x < -1 && b.box || q.y < 0 || q.y + q.h > H) p.warnings.push(`${f}: "${b.text.slice(0, 30)}" leaves the frame`);
    rects.forEach((a, i) => rects.slice(i + 1).forEach(c => { if (a.b.start < c.b.end && c.b.start < a.b.end && a.q.ink[0] < c.q.ink[1] && c.q.ink[0] < a.q.ink[1] && a.q.y < c.q.y + c.q.h - 2 && c.q.y < a.q.y + a.q.h - 2) p.warnings.push(`${f}: "${a.b.text.slice(0, 20) || a.b.src}" overlaps "${c.b.text.slice(0, 20) || c.b.src}"`); }));
    if (!scene.geo) continue; p.own = { ...p.own, [f]: p.place?.[f] };
    let l = .04, r = .96, t = .05, b = f === 'v' ? .86 : .95;
    // Beside the main text column the model gets the other half; corner blocks there only limit its height.
    const count = c => rects.filter(q => q.col === c).reduce((n, q) => n + (q.row === 'middle' ? 10 : 1), 0), side = f === 'v' ? '' : count('left') >= count('right') ? 'left' : 'right';
    for (const { row, col, q } of rects) {
      if (f === 'h' && col === side) { if (side === 'left') l = Math.max(l, .49); else r = Math.min(r, .51); }
      else if (row === 'top') t = Math.max(t, (q.y + q.h) / H + .02); else if (row === 'bottom') b = Math.min(b, q.y / H - .02);
    }
    if (p.film) for (const [i, s] of p.film.shots.entries()) {
      // Every shot is composed for the words it really shows.
      const say = rects.filter(q => s.say.includes(q.b)), m = { l: .07, r: .93, t: .09, b: f === 'v' ? .84 : .91 };
      if (s.type === 'hero') { s.room = { ...s.room, [f]: { l: Math.max(l, .06), r: Math.min(r, .94), t: Math.max(t, .07), b } }; continue; }
      for (const g of say) {
        const mates = rects.filter(q => q.row === g.row && q.col === g.col), mine = say.filter(q => mates.includes(q)), top = q => Math.min(...q.map(x => x.q.y)), end = q => Math.max(...q.map(x => x.q.y + x.q.h));
        ((g.b.shift ||= {})[f] ||= {})[i] = 0; const q = mine.length < 2 ? scene.layout(ctx, p, g.b, f, i) : g.q; if (mine.length > 1) delete g.b.shift[f][i];
        const dy = mine.length > 1 ? 0 : g.b.nudge || g.b.fixed ? 0 : g.row === 'top' ? top(mates) - q.y : g.row === 'bottom' ? end(mates) - q.y - q.h : (top(mates) + end(mates)) / 2 - q.y - q.h / 2;
        if (mine.length < 2) g.b.shift[f][i] = dy / H; const y0 = (q.y + dy) / H, y1 = y0 + q.h / H;
        if (f === 'h' && g.col === side) { if (side === 'left') m.l = .49; else m.r = .51; } else if (g.row === 'top') m.t = Math.max(m.t, y1 + .025); else if (g.row === 'bottom') m.b = Math.min(m.b, y0 - .025);
      }
      s.room = { ...s.room, [f]: m };
    }
    if (r - l < .2 || b - t < .15) p.warnings.push(`${f}: too much text, little room for the model`);
    const g = scene.geo, a = p.pose.pitch * Math.PI / 180, near = 1.12 * (1 + p.motion.zoom);
    const hw = .36 * min * g.radius * near, hh = .36 * min * (g.half * Math.cos(a) + g.radius * Math.abs(Math.sin(a))) * near;
    const s = Math.min(Math.max(.1, r - l) * W / 2 / hw, Math.max(.1, b - t) * H / 2 / hh, 2.6) * p.modelSize, m = p.place?.[f];
    p.room = { ...p.room, [f]: { l, r, t, b } };
    p.place = { ...p.place, [f]: { x: (l + r) / 2, y: (t + b) / 2, s, ...m } };
  }
  const lum = c => { const v = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255).map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
  const ratio = (a, c) => { const [x, y] = [lum(a), lum(c)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
  // Colours the person did not choose themselves are swapped for the readable one.
  const chosen = (b, k) => p.source?.[b.id]?.[k];
  for (const b of p.blocks) if (b.type === 'text') {
    const on = b.box ? [scene.color(p, b.boxColor || 'accent')] : p.background === 'solid' ? [p.palette.bg] : [p.palette.bg, p.palette.bg2], read = x => Math.min(...on.map(q => ratio(scene.color(p, x), q)));
    if (read(b.color) < 3 && !chosen(b, 'color')) b.color = ['text', 'bg', '#ffffff', '#161616'].reduce((a, x) => read(x) > read(a) && read(a) < 4.5 ? x : a, b.color);
    const k = read(b.color);
    if (k < 2.6) p.warnings.push(`"${b.text.slice(0, 30)}" is hard to read: contrast ${k.toFixed(1)}`);
  }
  // A line that keeps its place from one shot into the last simply stays: no blinking.
  if (p.film) { const last = p.film.shots.length - 1; for (const b of p.blocks) for (const f of ['v', 'h']) if (p.formats[f] && b.role === 'title' && b.show.length > 1 && b.show.at(-2)[2] === last - 1 && !p.film.bumps.length && Math.abs(b.shift?.[f]?.[last - 1] ?? 1) < .002) (b.stay ||= {})[f] = [...b.show.slice(0, -2), [b.show.at(-2)[0], p.duration, last]]; }
  if (p.film && scene.geo) for (const f of ['v', 'h']) if (p.formats[f]) stage(p, scene, f, SIZES[f]);
  return p;
}
