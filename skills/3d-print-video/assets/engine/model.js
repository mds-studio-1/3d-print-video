// Model loading: STL (binary and ASCII), OBJ, 3MF. Returns a triangle soup in millimetres, Z up.

// One file, or several exported in the same coordinates. Each separate body becomes a part.
export async function loadModel(urls) {
  const chunks = [];
  for (const url of [].concat(urls)) {
    const res = await fetch(url);
    if (!res.ok) throw new Error('model ' + res.status);
    const buf = await res.arrayBuffer(), ext = url.split('.').pop().toLowerCase();
    chunks.push(...(ext === 'stl' ? [stl(buf)] : ext === 'obj' ? [obj(new TextDecoder().decode(buf))] : await threeMF(buf)));
  }
  const pos = new Float32Array(chunks.reduce((n, c) => n + c.length, 0)), body = new Int32Array(pos.length / 9);
  let o = 0; chunks.forEach((c, i) => { pos.set(c, o); body.fill(i, o / 9, (o + c.length) / 9); o += c.length; });
  if (!pos.length) throw new Error('empty model');
  const w = weld(pos, body);
  return { pos, nrm: normals(pos, w), ...split(pos, w), weld: w };
}

function stl(buf) {
  const dv = new DataView(buf);
  const n = buf.byteLength >= 84 ? dv.getUint32(80, true) : 0;
  if (buf.byteLength >= 84 + n * 50 && n > 0) {
    const out = new Float32Array(n * 9);
    for (let i = 0, o = 84 + 12, k = 0; i < n; i++, o += 50)
      for (let j = 0; j < 9; j++) out[k++] = dv.getFloat32(o + j * 4, true);
    return out;
  }
  const out = [];
  const re = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g, s = new TextDecoder().decode(buf);
  for (let m; (m = re.exec(s));) out.push(+m[1], +m[2], +m[3]);
  return new Float32Array(out);
}

function obj(s) {
  const v = [], out = [];
  for (const line of s.split('\n')) {
    const p = line.trim().split(/\s+/);
    if (p[0] === 'v') v.push([+p[1], +p[2], +p[3]]);
    else if (p[0] === 'f') {
      const ix = p.slice(1).map(q => { const i = parseInt(q); return v[i < 0 ? v.length + i : i - 1]; });
      for (let i = 2; i < ix.length; i++) out.push(...ix[0], ...ix[i - 1], ...ix[i]);
    }
  }
  return new Float32Array(out);
}

async function unzip(buf) {
  const dv = new DataView(buf), files = {};
  let e = buf.byteLength - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('bad 3MF');
  let o = dv.getUint32(e + 16, true);
  for (let i = dv.getUint16(e + 10, true); i > 0; i--) {
    const method = dv.getUint16(o + 10, true), size = dv.getUint32(o + 20, true);
    const nl = dv.getUint16(o + 28, true), xl = dv.getUint16(o + 30, true), cl = dv.getUint16(o + 32, true);
    const lo = dv.getUint32(o + 42, true), name = new TextDecoder().decode(new Uint8Array(buf, o + 46, nl));
    files['/' + name.replace(/^\//, '')] = async () => {
      const at = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true);
      const blob = new Blob([new Uint8Array(buf, at, size)]);
      return method === 0 ? blob.text()
        : new Response(blob.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    };
    o += 46 + nl + xl + cl;
  }
  return files;
}

async function threeMF(buf) {
  const files = await unzip(buf), docs = {}, chunks = [];
  const main = Object.keys(files).find(f => /^\/3D\/3dmodel\.model$/i.test(f)) || Object.keys(files).find(f => /\.model$/i.test(f));
  if (!main) throw new Error('no model in 3MF');
  const doc = async path => {
    if (!docs[path]) {
      if (!files[path]) throw new Error('missing part in 3MF');
      const xml = new DOMParser().parseFromString(await files[path](), 'application/xml'), objects = {};
      for (const el of xml.getElementsByTagNameNS('*', 'object')) objects[el.getAttribute('id')] = el;
      docs[path] = { xml, objects };
    }
    return docs[path];
  };
  const mat = s => s ? s.trim().split(/\s+/).map(Number) : [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
  const mul = (a, b) => { // apply a first, then b (row vectors)
    const r = [];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++)
      r.push(a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j] + (i === 3 ? b[9 + j] : 0));
    return r;
  };
  const pathOf = (el, cur) => { for (const a of el.attributes) if (a.localName === 'path') return a.value; return cur; };
  const add = async (path, id, m, depth) => {
    const el = (await doc(path)).objects[id];
    if (!el || depth > 12 || el.getAttribute('type') === 'support') return;
    const vs = [], out = [];
    for (const v of el.getElementsByTagNameNS('*', 'vertex')) {
      const x = +v.getAttribute('x'), y = +v.getAttribute('y'), z = +v.getAttribute('z');
      vs.push([x * m[0] + y * m[3] + z * m[6] + m[9], x * m[1] + y * m[4] + z * m[7] + m[10], x * m[2] + y * m[5] + z * m[8] + m[11]]);
    }
    for (const t of el.getElementsByTagNameNS('*', 'triangle'))
      for (const k of ['v1', 'v2', 'v3']) { const p = vs[+t.getAttribute(k)]; out.push(p[0], p[1], p[2]); }
    if (out.length) chunks.push(new Float32Array(out));
    for (const c of el.getElementsByTagNameNS('*', 'component'))
      await add(pathOf(c, path), c.getAttribute('objectid'), mul(mat(c.getAttribute('transform')), m), depth + 1);
  };
  for (const it of (await doc(main)).xml.getElementsByTagNameNS('*', 'item'))
    if (it.getAttribute('printable') !== '0') await add(pathOf(it, main), it.getAttribute('objectid'), mat(it.getAttribute('transform')), 0);
  return chunks;
}

// Give equal corners of one body the same number.
function weld(p, body) {
  const nv = p.length / 3, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i++) { const k = i % 3; if (p[i] < lo[k]) lo[k] = p[i]; if (p[i] > hi[k]) hi[k] = p[i]; }
  const q = 2e5 / (Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1);
  let size = 1, count = 0; while (size < nv * 2) size *= 2;
  const table = new Int32Array(size).fill(-1), key = new Int32Array(nv * 3), id = new Int32Array(nv);
  for (let v = 0; v < nv; v++) {
    const g = body[v / 3 | 0], a = key[v * 3] = Math.round((p[v * 3] - lo[0]) * q), b = key[v * 3 + 1] = Math.round((p[v * 3 + 1] - lo[1]) * q), c = key[v * 3 + 2] = Math.round((p[v * 3 + 2] - lo[2]) * q);
    let h = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791) ^ Math.imul(g, 50331653)) & (size - 1);
    for (; ;) {
      const u = table[h];
      if (u < 0) { table[h] = v; id[v] = count++; break; }
      if (key[u * 3] === a && key[u * 3 + 1] === b && key[u * 3 + 2] === c && body[u / 3 | 0] === g) { id[v] = id[u]; break; }
      h = (h + 1) & (size - 1);
    }
  }
  return { id, count };
}

function faceNormals(p) {
  const nf = p.length / 9, face = new Float32Array(nf * 3), area = new Float32Array(nf);
  for (let f = 0; f < nf; f++) {
    const i = f * 9, ax = p[i + 3] - p[i], ay = p[i + 4] - p[i + 1], az = p[i + 5] - p[i + 2];
    const bx = p[i + 6] - p[i], by = p[i + 7] - p[i + 1], bz = p[i + 8] - p[i + 2];
    const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.hypot(x, y, z) || 1;
    face[f * 3] = x / l; face[f * 3 + 1] = y / l; face[f * 3 + 2] = z / l; area[f] = l;
  }
  return { face, area };
}

// Normals come from the geometry, not the file: exporters often write zeros.
// Corners sharper than 35 degrees stay crisp; the rest are smoothed.
function normals(p, { id, count }) {
  const nv = p.length / 3, { face, area } = faceNormals(p), out = new Float32Array(p.length);
  const flat = v => { const f = (v / 3 | 0) * 3; out[v * 3] = face[f]; out[v * 3 + 1] = face[f + 1]; out[v * 3 + 2] = face[f + 2]; };
  if (nv > 2100000) { for (let v = 0; v < nv; v++) flat(v); return out; }
  const head = new Int32Array(count).fill(-1), next = new Int32Array(nv), cos = Math.cos(35 * Math.PI / 180);
  for (let v = 0; v < nv; v++) { next[v] = head[id[v]]; head[id[v]] = v; }
  for (let v = 0; v < nv; v++) {
    const f = v / 3 | 0, x = face[f * 3], y = face[f * 3 + 1], z = face[f * 3 + 2];
    let sx = 0, sy = 0, sz = 0, guard = 0;
    for (let u = head[id[v]]; u >= 0 && guard < 400; u = next[u], guard++) {
      const g = u / 3 | 0, gx = face[g * 3], gy = face[g * 3 + 1], gz = face[g * 3 + 2];
      if (x * gx + y * gy + z * gz > cos) { sx += gx * area[g]; sy += gy * area[g]; sz += gz * area[g]; }
    }
    const l = Math.hypot(sx, sy, sz);
    if (l > 1e-12) { out[v * 3] = sx / l; out[v * 3 + 1] = sy / l; out[v * 3 + 2] = sz / l; } else flat(v);
  }
  return out;
}

// Separate bodies, numbered from the largest. part[f] is the zero-based number of triangle f.
function split(p, { id }) {
  const up = Int32Array.from({ length: id.length / 3 }, (_, i) => i), find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  // Joined only through a shared edge: bodies that merely touch in a point stay separate.
  const nf = id.length / 3; let size = 1; while (size < nf * 6) size *= 2;
  const slot = new Int32Array(size).fill(-1), A = v => Math.min(id[v], id[v % 3 === 2 ? v - 2 : v + 1]), B = v => Math.max(id[v], id[v % 3 === 2 ? v - 2 : v + 1]);
  for (let v = 0; v < id.length; v++) {
    const a = A(v), b = B(v); let h = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663)) & (size - 1);
    while (slot[h] >= 0 && (A(slot[h]) !== a || B(slot[h]) !== b)) h = (h + 1) & (size - 1);
    if (slot[h] < 0) slot[h] = v; else up[find(v / 3 | 0)] = find(slot[h] / 3 | 0);
  }
  const found = new Map(), part = new Int32Array(nf);
  for (let f = 0; f < nf; f++) {
    const r = find(f); let q = found.get(r);
    if (!q) found.set(r, q = { lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity], tris: 0 });
    q.tris++; for (let i = f * 9; i < f * 9 + 9; i++) { const k = (i - f * 9) % 3; if (p[i] < q.lo[k]) q.lo[k] = p[i]; if (p[i] > q.hi[k]) q.hi[k] = p[i]; }
  }
  const big = q => Math.hypot(q.hi[0] - q.lo[0], q.hi[1] - q.lo[1], q.hi[2] - q.lo[2]);
  const parts = [...found.values()].sort((a, b) => big(b) - big(a)); parts.forEach((q, i) => q.i = i);
  for (let f = 0; f < nf; f++) part[f] = found.get(find(f)).i;
  return { part, parts };
}

// Likely hinges: round surfaces of two different parts that share one centre line (a pin in its hole).
// Looks along the file's own X, Y and Z, which covers nearly all printed hinges.
export function findHinges(raw) {
  const { pos: p, part, weld: { id, count } } = raw, { face } = faceNormals(p), nf = part.length, edges = new Map(), rounds = new Map();
  for (let f = 0; f < nf; f++) for (let e = 0; e < 3; e++) {
    const v = f * 3 + e, w = f * 3 + (e + 1) % 3, a = Math.min(id[v], id[w]), b = Math.max(id[v], id[w]), key = a * count + b, g = edges.get(key);
    if (g == null) { edges.set(key, f); continue; }
    const c = face[f * 3] * face[g * 3] + face[f * 3 + 1] * face[g * 3 + 1] + face[f * 3 + 2] * face[g * 3 + 2];
    if (c > .9995 || c < .68) continue;
    const d = [0, 1, 2].map(k => p[w * 3 + k] - p[v * 3 + k]), l = Math.hypot(...d), ax = d.findIndex(x => Math.abs(x) > .999 * l); if (ax < 0) continue;
    const [i, j] = [(ax + 1) % 3, (ax + 2) % 3];
    const mid = t => { // the middle of a flat facet seen end-on
      const q = [0, 1, 2].map(k => [p[t * 9 + k * 3 + i], p[t * 9 + k * 3 + j]]); let best = [0, 0], m = -1;
      for (const [s, r] of [[0, 1], [1, 2], [0, 2]]) { const n = Math.hypot(q[s][0] - q[r][0], q[s][1] - q[r][1]); if (n > m) { m = n; best = [(q[s][0] + q[r][0]) / 2, (q[s][1] + q[r][1]) / 2]; } }
      return best;
    };
    const m = mid(f), n = mid(g), nx = face[f * 3 + i], ny = face[f * 3 + j], ox = face[g * 3 + i], oy = face[g * 3 + j], det = nx * oy - ny * ox; if (Math.abs(det) < .02) continue;
    const s = ((n[0] - m[0]) * oy - (n[1] - m[1]) * ox) / det, cx = m[0] + nx * s, cy = m[1] + ny * s, r = Math.abs(s); if (r < .4 || r > 60) continue;
    const slot = `${part[f]} ${ax} ${Math.round(cx * 2)} ${Math.round(cy * 2)} ${Math.round(r * 2)}`;
    let q = rounds.get(slot); if (!q) rounds.set(slot, q = { part: part[f], ax, i, j, x: 0, y: 0, r: 0, n: 0, dirs: new Set(), lo: Infinity, hi: -Infinity });
    q.x += cx; q.y += cy; q.r += r; q.n++; q.dirs.add(Math.floor((Math.atan2(ny, nx) / Math.PI + 1) * 6));
    q.lo = Math.min(q.lo, p[v * 3 + ax], p[w * 3 + ax]); q.hi = Math.max(q.hi, p[v * 3 + ax], p[w * 3 + ax]);
  }
  const list = [...rounds.values()].filter(q => q.dirs.size >= 4).map(q => ({ ...q, x: q.x / q.n, y: q.y / q.n, r: q.r / q.n })), out = [];
  for (const [k, a] of list.entries()) for (const b of list.slice(k + 1)) {
    if (a.part === b.part || a.ax !== b.ax || Math.hypot(a.x - b.x, a.y - b.y) > .4 || Math.abs(a.r - b.r) > 6 || Math.min(a.hi, b.hi) < Math.max(a.lo, b.lo) - 2) continue;
    const parts = [a.part + 1, b.part + 1].sort((x, y) => x - y), at = [0, 0, 0]; at[a.ax] = (Math.min(a.lo, b.lo) + Math.max(a.hi, b.hi)) / 2; at[a.i] = (a.x + b.x) / 2; at[a.j] = (a.y + b.y) / 2;
    const old = out.find(h => h.axis === 'xyz'[a.ax] && h.parts.join() === parts.join() && Math.hypot(h.at[a.i] - at[a.i], h.at[a.j] - at[a.j]) < 1), score = a.dirs.size + b.dirs.size, gap = Math.abs(a.r - b.r);
    if (old) { if (gap < old.gap) Object.assign(old, { gap, r: Math.min(a.r, b.r) }); old.score = Math.max(old.score, score); continue; }
    out.push({ parts, axis: 'xyz'[a.ax], at, r: Math.min(a.r, b.r), gap, score });
  }
  return out.sort((a, b) => b.score - a.score || a.gap - b.gap).slice(0, 12);
}

// ---------- moving parts ----------
const smooth = x => { x = Math.min(1, Math.max(0, x)); return x * x * x * (x * (6 * x - 15) + 10); };
// 0 at rest, 1 fully moved. With "back" the second half mirrors the first, so the video loops cleanly.
export const moveProgress = (m, t, D) => smooth((t - m.start) / Math.max(.05, m.end - m.start)) - (m.back ? smooth((t - (m.rs ?? D - m.end)) / Math.max(.05, (m.re ?? D - m.start) - (m.rs ?? D - m.end))) : 0);
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const times = (a, b) => { const r = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let w = 0; w < 4; w++) for (let k = 0; k < 4; k++) r[c * 4 + w] += a[k * 4 + w] * b[c * 4 + k]; return r; };
function moveMatrix(m, k) {
  if (m.type === 'slide') return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, m.by[0] * k, m.by[1] * k, m.by[2] * k, 1];
  const th = (m.from + (m.to - m.from) * k) * Math.PI / 180, c = Math.cos(th), s = Math.sin(th), [x, y, z] = m.axis, u = 1 - c, q = m.at;
  const r = [x * x * u + c, y * x * u + z * s, z * x * u - y * s, x * y * u - z * s, y * y * u + c, z * y * u + x * s, x * z * u + y * s, y * z * u - x * s, z * z * u + c];
  const o = [0, 1, 2].map(i => q[i] - (r[i] * q[0] + r[3 + i] * q[1] + r[6 + i] * q[2]));
  return [r[0], r[1], r[2], 0, r[3], r[4], r[5], 0, r[6], r[7], r[8], 0, ...o, 1];
}
// Moves are listed from the base outwards, so a part carried by another one follows it.
export const groupMatrix = (moves, t, D) => moves.reduce((a, m) => times(a, moveMatrix(m, moveProgress(m, t, D))), IDENTITY);

// Stand the model up, centre it, scale it to a unit turntable. Turns are quarter turns.
export function poseModel(raw, p) {
  const pose = p.pose, rot = [pose.rx || 0, pose.ry || 0, pose.rz || 0].map(q => ((q % 4) + 4) % 4);
  const map = a => {
    const out = new Float32Array(a.length);
    for (let i = 0; i < a.length; i += 3) {
      let x = a[i], y = a[i + 2], z = -a[i + 1], t; // Z up to Y up
      for (let k = 0; k < rot[0]; k++) { t = y; y = -z; z = t; }
      for (let k = 0; k < rot[1]; k++) { t = x; x = z; z = -t; }
      for (let k = 0; k < rot[2]; k++) { t = x; x = -y; y = t; }
      out[i] = x; out[i + 1] = y; out[i + 2] = z;
    }
    return out;
  };
  const pos = map(raw.pos), nrm = map(raw.nrm), axis = map(new Float32Array([0, 0, 1])); // axis: up on the printer
  const dir = a => typeof a === 'string' ? { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[a] : a;
  const moves = p.moves.map((m, i) => { const a = m.type === 'slide' ? null : map(dir(m.axis)), l = a && Math.hypot(...a); return { ...m, i, axis: a && [...a].map(x => x / l), at: m.at && [...map(m.at)], by: m.by && [...map(m.by)] }; });
  // Parts that move alike and share a colour are drawn as one group.
  const seen = new Map(), groups = [], of = raw.parts.map((_, i) => {
    const mine = moves.filter(m => m.parts.includes(i + 1)), color = p.look.parts[i + 1] || null, key = mine.map(m => moves.indexOf(m)).join() + color;
    if (!seen.has(key)) { seen.set(key, groups.length); groups.push({ moves: mine, color }); } return seen.get(key);
  });
  if (groups.length > 16) throw new Error('too many different moves and colours: 16 groups at most');
  const group = new Float32Array(pos.length / 3); for (let v = 0; v < group.length; v++) group[v] = of[raw.part[v / 3 | 0]];
  // Frame the whole movement, not only the resting shape.
  const steps = moves.length ? [...Array.from({ length: 33 }, (_, i) => i / 32 * p.duration * .9999), ...moves.map(m => m.end)] : [0], frames = steps.map(t => groups.map(g => groupMatrix(g.moves, t, p.duration)));
  const each = fn => { for (const ms of frames) for (let i = 0, v = 0; i < pos.length; i += 3, v++) { const m = ms[group[v]], x = pos[i], y = pos[i + 1], z = pos[i + 2]; fn(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]); } };
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  each((x, y, z) => { if (x < lo[0]) lo[0] = x; if (y < lo[1]) lo[1] = y; if (z < lo[2]) lo[2] = z; if (x > hi[0]) hi[0] = x; if (y > hi[1]) hi[1] = y; if (z > hi[2]) hi[2] = z; });
  const c = [0, 1, 2].map(k => (lo[k] + hi[k]) / 2);
  let r = 0; each((x, y, z) => { r = Math.max(r, Math.hypot(x - c[0], z - c[2])); });
  const half = (hi[1] - lo[1]) / 2, unit = Math.max(half, r) || 1;
  for (let i = 0; i < pos.length; i++) pos[i] = (pos[i] - c[i % 3]) / unit;
  for (const m of moves) { if (m.at) m.at = m.at.map((x, k) => (x - c[k]) / unit); if (m.by) m.by = m.by.map(x => x / unit); }
  // A few thousand points, and the outermost ones, are enough to frame the shape exactly.
  const pick = new Set(), n = pos.length / 3, gap = Math.max(1, Math.floor(n / 4000));
  for (let i = 0; i < n; i += gap) pick.add(i);
  for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let d = -1; d < 2; d++) for (let q = 0; q < groups.length; q++) { let m = -Infinity, at = -1; for (let i = 0; i < n; i++) if (group[i] === q) { const v = a * pos[i * 3] + b * pos[i * 3 + 1] + d * pos[i * 3 + 2]; if (v > m) { m = v; at = i; } } if (at >= 0) pick.add(at); }
  const pts = new Float32Array(pick.size * 4); [...pick].forEach((i, k) => pts.set([pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], group[i]], k * 4));
  return { pos, nrm, group, groups, pts, axis, half: half / unit, radius: r / unit, unit, size: [0, 1, 2].map(k => hi[k] - lo[k]) };
}
