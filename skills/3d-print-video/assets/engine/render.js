// The one renderer. The preview and the export both call Scene.draw(), at the same
// resolution, so what the user approves is what gets encoded.
import { poseModel, groupMatrix } from './model.js';
import { camera, flood, buildLevel, colorAt, moving } from './film.js';

export const SIZES = { v: [1080, 1920], h: [1920, 1080] };
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = x => 1 - Math.pow(1 - clamp(x), 3);
const expo = x => x >= 1 ? 1 : x <= 0 ? 0 : 1 - Math.pow(2, -10 * x) * (1 - x * .001);
const inOut = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const lin = h => rgb(h).map(c => c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4));

const COMMON = `#version 300 es
precision highp float; precision highp sampler2DShadow;`;
const VS = `${COMMON}
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in float aGroup;
uniform mat4 uPart[16]; uniform vec4 uTint[16]; out vec4 vTint;
uniform float uYaw, uPitch, uF, uGround; uniform vec2 uAsp, uOff; uniform mat4 uLight; uniform bool uShadowPass, uFloor;
uniform vec3 uAx, uT; uniform vec2 uLens; out vec3 vPos, vNrm, vView, vAx; out float vLay; out vec4 vSh;
void main(){
  float c=cos(uYaw), s=sin(uYaw);
  mat3 R=mat3(c,0.,-s, 0.,1.,0., s,0.,c);
  int g=int(aGroup+.5); mat4 M=uPart[g]; mat3 Q=R*mat3(M); vTint=uTint[g];
  vec3 p=uFloor?aPos:R*(M*vec4(aPos,1.)).xyz; vNrm=uFloor?aNrm:Q*aNrm; vPos=p; vAx=Q*uAx; vLay=dot(aPos,uAx); vSh=uLight*vec4(p,1.);
  if(uShadowPass){ gl_Position=vSh; return; }
  float cp=cos(uPitch), sp=sin(uPitch);
  const float D=5.2;
  vec3 q=p-uT, e=vec3(q.x, cp*q.y-sp*q.z, sp*q.y+cp*q.z-D);
  e.xy+=uLens*(-e.z-D)/D; // samples across the lens, sharp only at the distance of uT
  vView=vec3(0., sp*D, cp*D)-q;
  float n=1., f=14.;
  gl_Position=vec4(e.xy*uF*D*uAsp+uOff*(-e.z), (f+n)/(n-f)*e.z+2.*f*n/(n-f), -e.z);
}`;
const FS = `${COMMON}
in vec3 vPos, vNrm, vView, vAx; in float vLay; in vec4 vSh, vTint; out vec4 o;
uniform sampler2DShadow uMap; uniform vec3 uCol, uGlow, uL; uniform float uClip, uRough, uMetal, uLayers, uLayerN, uShadow, uGround, uLayerMix, uSweep, uKey; uniform bool uShadowPass, uFloor, uClipping;
float shade(float radius, float bias, int n){
  vec3 p=vSh.xyz*.5+.5; float s=0.;
  for(int i=0;i<n;i++){ float r=sqrt((float(i)+.5)/float(n))*radius, a=float(i)*2.39996323;
    s+=texture(uMap, vec3(p.xy+r*vec2(cos(a),sin(a)), p.z-bias)); }
  return s/float(n);
}
float box(vec3 r, vec3 d, float w, float e){ return smoothstep(w-e, w+e, dot(r,d)); }
vec3 env(vec3 r, float k){
  float e=mix(.03,.45,k), w=.93-.12*k;
  float v=mix(.10,.42,smoothstep(-.6,.9,r.y));
  v+=2.6*box(r,normalize(vec3(-.75,.6,.55)),w,e);
  v+=1.5*box(r,normalize(vec3(.95,.25,.2)),w+.02,e);
  v+=1.1*box(r,normalize(vec3(0.,1.,-.15)),w,e);
  return vec3(v);
}
void main(){
  if(!uFloor && vPos.y>uClip) discard;
  if(uShadowPass){ o=vec4(1.); return; }
  if(uFloor){
    float d=length(vPos.xz);
    float a=(1.-shade(.075,.0015,64))*.30+(1.-shade(.022,.0015,32))*.20;
    o=vec4(0.,0.,0.,a*uShadow*smoothstep(2.6,1.0,d)); return;
  }
  vec3 V=normalize(vView), N=normalize(vNrm);
  bool cap=uClipping && !gl_FrontFacing;
  if(cap) N=vec3(0.,1.,0.); else if(dot(N,V)<0. && !gl_FrontFacing) N=-N;
  // Layers follow the way the part lay on the printer, even if it stands upright in the video.
  float ph=(vLay+2.)*uLayerN, fw=fwidth(ph)*(1.-.5*uLayerMix), na=dot(N,vAx);
  float k=cap?0.:uLayers*(1.-smoothstep(.24,.48,fw))*(1.-na*na);
  float wave=mix(sin(6.2831853*ph),sin(3.14159265*ph),uLayerMix);
  N=normalize(N+vAx*(wave*.55*k));
  float nl=dot(N,uL), nv=max(dot(N,V),0.);
  float sh=nl>0.?shade(.006,.004+.006*(1.-nl),16):0.;
  vec3 base=mix(uCol,vTint.rgb,vTint.a)*(1.-.16*k*(.5-.5*wave));
  float wrap=max((nl+.25)/1.25,0.);
  vec3 amb=mix(vec3(.30,.29,.30),vec3(.62,.64,.68),N.y*.5+.5);
  amb*=mix(.72,1.,smoothstep(0.,.45,vPos.y-uGround));
  vec3 diff=base*(amb+vec3(1.02,1.,.96)*(max(nl,0.)*sh*.56*uKey+wrap*.08)); float film=clamp((uKey-1.)*4.,0.,1.); diff-=base*amb*.13*film;
  float fr=pow(1.-nv,5.);
  vec3 F0=mix(vec3(.04),base,uMetal);
  vec3 F=F0+(max(vec3(1.-uRough),F0)-F0)*fr;
  vec3 spec=env(reflect(-V,N),uRough)*F*mix(1.25,.45,uRough);
  vec3 c=diff*(1.-uMetal*.55)+spec*mix(.55,1.,sh);
  float band=(dot(vPos,vec3(.78,.55,.3))-uSweep)/.16; // one pass of light when the last shot lands
  if(uSweep<5.) c+=exp(-band*band)*(.10+.30*fr+.16*(1.-uRough))*(base*.5+.5);
  if(cap) c=base*.86;
  if(uClipping) c=mix(c,uGlow*1.25,smoothstep(.028,.0,uClip-vPos.y)*(cap?.35:.95));
  // Film keeps drawing in the highlights instead of burning them out.
  c=mix(min(c,vec3(1.)), mix(c,.8+.2*(1.-exp(-(c-.8)/.2)),step(.8,c)), film);
  o=vec4(mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)),1.);
}`;

const FINISH = { matte: [.85, 0], silk: [.38, .35], gloss: [.1, 0] };

export class Scene {
  constructor() {
    this.canvas = document.createElement('canvas');
    const gl = this.gl = this.canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL2 is not available');
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const p = this.prog = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    gl.useProgram(p);
    this.u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; this.u[n] = gl.getUniformLocation(p, n); }
    this.S = 1024;
    this.map = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.map);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, this.S, this.S);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    // Never sampled while it is being written.
    this.blank = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.blank);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, 1, 1);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    this.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.map, 0);
    gl.drawBuffers([gl.NONE]);
    this.vao = this.mesh(new Float32Array(0), new Float32Array(0));
    this.floor = null; this.geo = null; this.images = new Map();
    this.aim([-.6, .85, .95]);
  }
  mesh(pos, nrm, group = new Float32Array(pos.length / 3)) {
    const gl = this.gl, vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const bufs = [pos, nrm, group].map((d, i) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, i < 2 ? 3 : 1, gl.FLOAT, false, 0, 0); return b; });
    return { vao, bufs, n: pos.length / 3 };
  }
  aim(L) { const l = Math.hypot(...L); this.L = L.map(x => x / l); this.light = this.lightMatrix(1.75); }
  lightMatrix(e) {
    const z = this.L, xl = Math.hypot(z[2], z[0]), x = [z[2] / xl, 0, -z[0] / xl];
    const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    const f = 4;
    return new Float32Array([x[0] / e, y[0] / e, -z[0] / f, 0, x[1] / e, y[1] / e, -z[1] / f, 0, x[2] / e, y[2] / e, -z[2] / f, 0, 0, 0, 0, 1]);
  }
  setModel(raw, p) {
    const gl = this.gl;
    for (const m of [this.vao, this.floor]) if (m) { m.bufs.forEach(b => gl.deleteBuffer(b)); gl.deleteVertexArray(m.vao); }
    const g = poseModel(raw, p); this.geo = g;
    this.vao = this.mesh(g.pos, g.nrm, g.group);
    const y = -g.half - .004, s = 3, up = [0, 1, 0];
    this.floor = this.mesh(new Float32Array([-s, y, -s, -s, y, s, s, y, s, -s, y, -s, s, y, s, s, y, -s]), new Float32Array([...up, ...up, ...up, ...up, ...up, ...up]));
    g.pos = g.nrm = g.group = null; // now on the GPU
  }
  // The shape with the timing of this project: the same model serves several versions of a film.
  shape(p) { const g = this.geo; g.at = t => g.groups.map(q => groupMatrix(q.moves.map(m => ({ ...m, ...(({ start, end, rs, re, back }) => ({ start, end, rs, re, back }))(p.moves[m.i]) })), t, p.duration)); return g; }
  modelColor(p, t) {
    const all = [p.palette.model, ...(p.look.variants || [])].map(lin), n = all.length;
    if (n < 2) return all[0];
    if (p.film) { const u = colorAt(p, t), i = Math.floor(u), k = inOut((u - i) / .22), a = all[(i + n - 1) % n], b = all[i % n]; return u === 0 ? all[0] : i === 0 ? b : b.map((c, j) => a[j] + (c - a[j]) * k); }
    const slot = p.duration / n, i = Math.min(n - 1, Math.floor(t / slot)), k = inOut((t - i * slot - slot + .5) / .5);
    return all[i].map((c, j) => c + (all[(i + 1) % n][j] - c) * k);
  }
  // Buffers for blur in motion and in depth: many slightly different pictures averaged into one.
  buffers(W, H) {
    const gl = this.gl; if (this.film?.W === W && this.film.H === H) return this.film;
    if (this.film) { const o = this.film; for (const r of [o.color, o.depth]) gl.deleteRenderbuffer(r); for (const x of [o.one, o.sum]) gl.deleteTexture(x); for (const x of [o.ms, o.fOne, o.fSum]) gl.deleteFramebuffer(x); }
    const exact = !!(gl.getExtension('EXT_color_buffer_float') && gl.getExtension('EXT_float_blend')); // 16 bits drift by a shade or two, which shows on white
    const wide = exact || !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')), rb = fmt => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, fmt, W, H); return r; };
    const tex = fmt => { const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, W, H); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); return x; };
    const fb = fn => { const x = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, x); fn(); return x; }, color = rb(gl.RGBA8), depth = rb(gl.DEPTH_COMPONENT24), one = tex(gl.RGBA8), sum = wide ? tex(exact ? gl.RGBA32F : gl.RGBA16F) : null;
    const ms = fb(() => { gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth); });
    const on = x => fb(() => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, x, 0));
    if (!this.quad) {
      const sh = (t, src) => { const x = gl.createShader(t); gl.shaderSource(x, src); gl.compileShader(x); return x; }, q = this.quad = gl.createProgram();
      gl.attachShader(q, sh(gl.VERTEX_SHADER, `#version 300 es\nvoid main(){ vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.; gl_Position=vec4(p,0.,1.); }`));
      gl.attachShader(q, sh(gl.FRAGMENT_SHADER, `#version 300 es\nprecision highp float; uniform sampler2D uTex; uniform float uK; out vec4 o; void main(){ o=texelFetch(uTex,ivec2(gl_FragCoord.xy),0)*uK; }`)); gl.linkProgram(q);
      this.uTex = gl.getUniformLocation(q, 'uTex'); this.uK = gl.getUniformLocation(q, 'uK'); this.empty = gl.createVertexArray();
    }
    return this.film = { W, H, color, depth, ms, one, sum, fOne: on(one), fSum: wide ? on(sum) : null };
  }
  copy(tex, k, to, add) {
    const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, to); gl.useProgram(this.quad); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(this.uTex, 0); gl.uniform1f(this.uK, k); gl.disable(gl.DEPTH_TEST);
    if (add) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); } else gl.disable(gl.BLEND);
    gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  renderModel(p, f, t, { blur = true, cam = null, plain = false, most: cap = 28 } = {}) {
    const [W, H] = SIZES[f], size = SIZES[f], min = Math.min(W, H);
    if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; }
    if (!p.film) return this.pass(p, f, t, null, null);
    if (cam || !blur) return this.pass(p, f, t, cam || { ...camera(p, this, f, size, t), lens: 0 }, null, plain);
    // Half a frame of open shutter. The faster it moves, the more pictures; heavy models get fewer.
    const open = .5 / p.fps, a = camera(p, this, f, size, t - open / 2), b = camera(p, this, f, size, t + open / 2), c = camera(p, this, f, size, t);
    const path = (Math.abs(b.yaw - a.yaw) * .36 * c.s + Math.abs(b.s - a.s) * .36) * min + Math.hypot((b.x - a.x) * W, (b.y - a.y) * H) + Math.hypot(...b.T.map((v, i) => v - a.T[i])) * .36 * c.s * min;
    const G = this.buffers(W, H), gl = this.gl, soft = c.lens * c.s > .004, most = Math.max(4, Math.min(cap, Math.floor(6e6 / (this.vao.n / 3 + 1))));
    const n = G.sum ? Math.min(most, Math.max(path > 1.5 ? Math.ceil(path / 3) + 2 : 1, moving(p, t, open) ? 8 : 1, soft ? 20 : 1)) : 1;
    if (n > 1) { gl.bindFramebuffer(gl.FRAMEBUFFER, G.fSum); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    for (let i = 0; i < n; i++) {
      const u = n > 1 ? t + open * ((i * .61803398875 + .5) % 1 - .5) : t, q = n > 1 ? camera(p, this, f, size, u) : c, r = Math.sqrt((i + .5) / n) * q.lens * (n > 1), th = i * 2.39996323;
      this.pass(p, f, u, { ...q, dx: r * Math.cos(th), dy: r * Math.sin(th) }, G.ms);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, G.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, G.fOne); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      this.copy(G.one, 1 / n, n > 1 ? G.fSum : null, n > 1);
    }
    if (n > 1) this.copy(G.sum, 1, null, false);
    return this.canvas;
  }
  // One sharp picture of the model.
  pass(p, f, t, cam, target, plain = false) {
    const gl = this.gl, u = this.u, [W, H] = SIZES[f], g = this.shape(p);
    const m = p.motion, x = t / p.duration, turn = 2 * Math.PI, start = (p.pose.yaw || 0) * Math.PI / 180;
    const dir = m.reverse ? -1 : 1;
    let yaw = start, clip = 9, sweep = 9;
    if (cam) {
      yaw = cam.yaw; const b = buildLevel(p, t); if (b < 1 && !plain) clip = -g.half + 2 * g.half * b;
      const k = (t - p.film.landing) / .9; if (k > 0 && k < 1) sweep = -1.6 + 3.2 * k;
    } else {
      if (m.type === 'swing') yaw += Math.sin(x * turn) * (m.angle ?? 35) * Math.PI / 180 * dir;
      else if (m.type !== 'still') yaw += x * turn * (m.turns ?? 1) * dir;
      if (m.type === 'print') { const r = clamp(x / (m.build ?? .45)); if (r < 1) clip = -g.half + 2 * g.half * r; }
    }
    const zoom = cam ? 1 : 1 + (m.zoom || 0) * (.5 - .5 * Math.cos(x * turn));
    const pl = cam || p.place[f], min = Math.min(W, H), [rough, metal] = FINISH[p.look.finish] || FINISH.matte;
    this.aim(cam?.light ? cam.light.slice(0, 3) : [-.6, .85, .95]);
    gl.useProgram(this.prog); gl.uniform1f(u.uKey, cam?.light?.[3] || 1);
    gl.uniform1f(u.uYaw, yaw); gl.uniform1f(u.uPitch, cam ? cam.pitch : (p.pose.pitch ?? 14) * Math.PI / 180);
    gl.uniform3fv(u.uT, cam?.T || [0, 0, 0]); gl.uniform2f(u.uLens, cam?.dx || 0, cam?.dy || 0); gl.uniform1f(u.uSweep, sweep);
    gl.uniform1f(u.uF, .72 * pl.s * zoom); gl.uniform2f(u.uAsp, min / W, min / H); gl.uniform2f(u.uOff, pl.x * 2 - 1, 1 - pl.y * 2);
    gl.uniformMatrix4fv(u.uLight, false, this.light); gl.uniform3fv(u.uL, this.L);
    const mats = new Float32Array(256), tint = new Float32Array(64), at = g.at(t);
    g.groups.forEach((q, i) => { mats.set(at[i], i * 16); if (q.color) tint.set([...lin(q.color), 1], i * 4); });
    gl.uniformMatrix4fv(u['uPart[0]'], false, mats); gl.uniform4fv(u['uTint[0]'], tint);
    gl.uniform3fv(u.uCol, this.modelColor(p, t)); gl.uniform3fv(u.uGlow, lin(p.palette.accent));
    gl.uniform1f(u.uClip, clip); gl.uniform1i(u.uClipping, clip < 9 ? 1 : 0);
    gl.uniform1f(u.uRough, rough); gl.uniform1f(u.uMetal, metal);
    gl.uniform1f(u.uLayers, plain ? 0 : p.look.layers);
    // Lines thinner than about 5 px turn into moire once a phone scales the video, so group whole layers.
    const lh = Math.max(.05, p.look.layerHeight), px = lh / g.unit * .36 * min * pl.s;
    if (cam) { const l = Math.max(0, Math.log2(5 / px)), k = Math.floor(l); gl.uniform1f(u.uLayerN, g.unit / (lh * 2 ** k)); gl.uniform1f(u.uLayerMix, l - k); } // glides between groupings while the camera zooms
    else { gl.uniform1f(u.uLayerN, g.unit / (lh * Math.max(1, Math.ceil(5 / px)))); gl.uniform1f(u.uLayerMix, 0); }
    gl.uniform3fv(u.uAx, g.axis); gl.uniform1f(u.uGround, -g.half); gl.uniform1f(u.uShadow, p.look.shadow ? 1 : 0); gl.uniform1i(u.uMap, 0);
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.viewport(0, 0, this.S, this.S); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.bindTexture(gl.TEXTURE_2D, this.blank); gl.uniform1i(u.uShadowPass, 1); gl.uniform1i(u.uFloor, 0);
    gl.bindVertexArray(this.vao.vao); gl.drawArrays(gl.TRIANGLES, 0, this.vao.n);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.bindTexture(gl.TEXTURE_2D, this.map); gl.uniform1i(u.uShadowPass, 0);
    if (clip > -g.half + 1e-4) gl.drawArrays(gl.TRIANGLES, 0, this.vao.n);
    if (p.look.shadow && !plain) {
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      gl.uniform1i(u.uFloor, 1); gl.bindVertexArray(this.floor.vao); gl.drawArrays(gl.TRIANGLES, 0, 6); gl.depthMask(true);
    }
    return this.canvas;
  }
  // Fine noise keeps wide, soft gradients free of visible steps after compression.
  backdrop(p, f, W, H, deep) {
    const { bg, bg2 } = p.palette, key = [f, deep, bg, bg2, p.background].join(); this.drops ||= new Map(); if (this.drops.has(key)) return this.drops.get(key);
    if (this.drops.size > 5) this.drops.clear();
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), dark = '#' + rgb(bg2).map(v => Math.round(v * .86 * 255).toString(16).padStart(2, '0')).join('');
    this.background(x, deep ? { ...p, background: p.background === 'solid' ? 'solid' : 'gradient', palette: { ...p.palette, bg: bg2, bg2: dark } } : { ...p, place: p.keys ? { [f]: { x: (p.room[f].l + p.room[f].r) / 2, y: (p.room[f].t + p.room[f].b) / 2 } } : p.place }, W, H, f);
    const d = x.getImageData(0, 0, W, H); let r = 11; for (let i = 0; i < d.data.length; i += 4) { r = (Math.imul(r, 1664525) + 1013904223) >>> 0; const n = ((r >>> 16) % 4) - 1.5; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; } x.putImageData(d, 0, 0);
    this.drops.set(key, c); return c;
  }
  background(ctx, p, W, H, f) {
    const { bg, bg2 } = p.palette;
    let fill = bg;
    if (p.background === 'gradient') { fill = ctx.createLinearGradient(0, 0, 0, H); fill.addColorStop(0, bg); fill.addColorStop(1, bg2); }
    if (p.background === 'spot') { const c = p.place[f]; fill = ctx.createRadialGradient(c.x * W, c.y * H, 0, c.x * W, c.y * H, Math.max(W, H) * .62); fill.addColorStop(0, bg2); fill.addColorStop(1, bg); }
    ctx.fillStyle = fill; ctx.fillRect(0, 0, W, H);
  }
  color(p, c) { return c && c[0] === '#' ? c : p.palette[c] || p.palette.text; }
  // Lines and box of a text block, in output pixels. Also used for the selection frame.
  layout(ctx, p, b, f, shot) {
    const [W, H] = SIZES[f], min = Math.min(W, H), o = { ...b.pos[f] }; const alone = b.shift?.[f]?.[shot]; if (alone != null) { o.y += alone; if (b.role !== 'title') o.size *= 1.3; } // a line that speaks alone takes the first place
    if (b.type === 'image') {
      const im = this.images.get(b.src), w = o.w * W, h = im ? w * im.naturalHeight / im.naturalWidth : w * .6;
      return { x: o.x * W - w / 2, y: o.y * H - h / 2, w, h, im, ink: [o.x * W - w / 2, o.x * W + w / 2] };
    }
    const px = o.size * min, pad = b.box ? px * .42 : 0, max = Math.max(px, o.w * W - pad * 2);
    ctx.font = `${b.weight || 400} ${px}px "${b.font || p.font}", sans-serif`;
    const wrap = max => {
      const lines = [];
      for (const para of String(b.text).split('\n')) {
        let line = '';
        for (const word of para.split(' ')) {
          const next = line ? line + ' ' + word : word;
          if (line && ctx.measureText(next).width > max) { lines.push(line); line = word; } else line = next;
        }
        lines.push(line);
      }
      return lines;
    };
    // Even out the lines, so that no single short word is left hanging.
    let lines = wrap(max);
    if (lines.length > 1) for (let k = .95; k > .5; k -= .05) {
      const l = wrap(max * k); if (l.length > lines.length || l.some(x => ctx.measureText(x).width > max)) break; lines = l;
    }
    const lh = px * (b.lineHeight || 1.12), tw = Math.max(...lines.map(l => ctx.measureText(l).width), 1);
    const fw = o.w * W, w = b.box ? tw + pad * 2 : fw, h = lines.length * lh + (b.box ? pad * 1.3 : 0);
    const left = o.x * W - fw / 2, x = b.box ? (b.align === 'left' ? left : b.align === 'right' ? left + fw - w : o.x * W - w / 2) : left;
    return { x, y: o.y * H - h / 2, w, h, px, pad, lh, lines, over: tw > max + 1,
      // What is actually painted, for overlap checks: the block itself may be much wider.
      ink: b.box ? [x, x + w] : b.align === 'left' ? [x, x + tw] : b.align === 'right' ? [x + w - tw, x + w] : [x + (w - tw) / 2, x + (w + tw) / 2] };
  }
  block(ctx, p, b, f, t) {
    const at = (b.stay?.[f] || b.show).find(([a, e]) => t >= a && t < e); if (!at) return;
    const [begin, end] = at, film = !!p.film, q = this.layout(ctx, p, b, f, at[2]), age = t - begin, inn = b.anim === 'none' ? 1 : film ? expo(age / .8) : ease(age / .6);
    const out = end < p.duration - .01 && b.anim !== 'none' ? clamp((end - t) / (film ? .22 : .3)) : 1;
    ctx.save();
    ctx.globalAlpha = (['none', 'wipe', 'type', 'words', 'grow'].includes(b.anim) ? 1 : inn) * out * (b.opacity ?? 1);
    if (film && out < 1) ctx.translate(0, -(1 - out) * (1 - out) * Math.min(...SIZES[f]) * .018);
    if (b.anim === 'grow') { const k = clamp(age / .7), s = k <= 0 ? .001 : 1 + Math.pow(2, -9 * k) * Math.sin((k * 9 - .75) * 2.0944) * (k < 1 ? 1 : 0), cx = q.x + q.w / 2, cy = q.y + q.h / 2; ctx.globalAlpha *= clamp(age / .1); ctx.translate(cx, cy); ctx.scale(.6 + .4 * s, .6 + .4 * s); ctx.translate(-cx, -cy); }
    if (b.anim === 'rise') ctx.translate(0, (1 - inn) * Math.min(...SIZES[f]) * .05);
    if (b.anim === 'pop') { const s = .82 + .18 * inn, cx = q.x + q.w / 2, cy = q.y + q.h / 2; ctx.translate(cx, cy); ctx.scale(s, s); ctx.translate(-cx, -cy); }
    if (b.anim === 'wipe') { ctx.beginPath(); ctx.rect(q.x - 40, q.y - q.h * .15, (q.w + 80) * inn, q.h * 1.3); ctx.clip(); }
    if (b.type === 'image') {
      if (q.im) { ctx.beginPath(); ctx.roundRect(q.x, q.y, q.w, q.h, (b.radius || 0) * Math.min(q.w, q.h) / 2); ctx.clip(); ctx.drawImage(q.im, q.x, q.y, q.w, q.h); }
      ctx.restore(); return;
    }
    if (b.box) { ctx.fillStyle = this.color(p, b.boxColor || 'accent'); ctx.beginPath(); ctx.roundRect(q.x, q.y, q.w, q.h, b.box === 'pill' ? q.h / 2 : q.px * .16); ctx.fill(); }
    ctx.fillStyle = this.color(p, b.color); ctx.textBaseline = 'middle'; ctx.textAlign = b.align || 'center';
    const tx = b.align === 'left' ? q.x + q.pad : b.align === 'right' ? q.x + q.w - q.pad : q.x + q.w / 2;
    let budget = Infinity;
    if (b.anim === 'type') budget = Math.ceil(q.lines.join('').length * clamp(age / Math.min(1.4, (end - begin) * .6)));
    const top = q.y + (q.h - q.lines.length * q.lh) / 2;
    if (b.anim === 'words') { // each word climbs out from behind its own line
      ctx.textAlign = 'left'; let n = 0; const total = q.lines.join(' ').split(' ').length, step = Math.min(.09, .4 / total);
      q.lines.forEach((l, i) => {
        const w = ctx.measureText(l).width, x0 = b.align === 'left' ? tx : b.align === 'right' ? tx - w : tx - w / 2, y = top + i * q.lh; let before = '';
        ctx.save(); ctx.beginPath(); ctx.rect(x0 - q.px, y - q.lh * .16, w + q.px * 2, q.lh * 1.3); ctx.clip();
        for (const word of l.split(' ')) { const k = expo((age - n++ * step) / .85); if (k > 0) ctx.fillText(word, x0 + ctx.measureText(before).width, y + .53 * q.lh + (1 - k) * q.lh * 1.35); before += word + ' '; }
        ctx.restore();
      });
    } else q.lines.forEach((l, i) => { if (budget > 0) ctx.fillText(l.slice(0, budget), tx, top + (i + .53) * q.lh); budget -= l.length; });
    ctx.restore();
  }
  draw(ctx, p, f, t, { text = true, blur = true, most } = {}) {
    const [W, H] = SIZES[f];
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
    if (p.film) {
      const k = flood(p, t); if (k < 1) ctx.drawImage(this.backdrop(p, f, W, H, true), 0, 0);
      if (k > 0) { ctx.save(); if (k < 1) { const c = camera(p, this, f, SIZES[f], t); ctx.beginPath(); ctx.arc(c.x * W, c.y * H, k * Math.hypot(W, H), 0, 7); ctx.clip(); } ctx.drawImage(this.backdrop(p, f, W, H, false), 0, 0); ctx.restore(); }
    } else this.background(ctx, p, W, H, f);
    if (text) for (const b of p.blocks) if (b.behind) this.block(ctx, p, b, f, t);
    if (this.geo) ctx.drawImage(this.renderModel(p, f, t, { blur, most }), 0, 0);
    if (text) for (const b of p.blocks) if (!b.behind) this.block(ctx, p, b, f, t);
  }
  async loadImages(p, url) {
    for (const b of p.blocks) if (b.type === 'image' && b.src && !this.images.has(b.src)) {
      const im = new Image(); im.src = url(b.src);
      try { await im.decode(); this.images.set(b.src, im); } catch { /* drawn as an empty frame */ }
    }
  }
}
