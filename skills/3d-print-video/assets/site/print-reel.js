/* <print-reel>: a product video for any website. No dependencies.
   mode="loop"     plays by itself while visible
   mode="scroll"   the model moves as the visitor scrolls
   mode="pointer"  the model follows the mouse or a finger
   pin             with scroll: the video sticks to the screen until it has played through */
class PrintReel extends HTMLElement {
  connectedCallback() {
    if (this.video) return;
    const a = n => this.getAttribute(n), root = this.attachShadow({ mode: 'open' });
    const pin = this.hasAttribute('pin') && a('mode') === 'scroll';
    const style = document.createElement('style');
    style.textContent = `:host{display:block;position:relative${pin ? ';height:' + (parseFloat(a('pin')) || 300) + 'vh' : ''}}
      video{display:block;width:100%;height:auto${pin ? ';position:sticky;top:0;height:100vh;object-fit:cover' : ''}}
      @media (prefers-reduced-motion:reduce){:host{height:auto}}`;
    this.video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, loop: true, preload: 'none' });
    this.video.setAttribute('muted', ''); this.video.setAttribute('playsinline', '');
    this.video.setAttribute('aria-label', a('label') || '');
    root.append(style, this.video);
    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.media = matchMedia('(orientation: portrait)');
    this.pick = () => this.choose();
    this.media.addEventListener('change', this.pick);
    this.want = 0; this.seen = false;
    this.move = e => this.track(e);
    this.watch = new IntersectionObserver(([e]) => this.visible(e.isIntersecting), { rootMargin: '30% 0px' });
    this.choose(); this.watch.observe(this);
  }
  disconnectedCallback() {
    this.watch?.disconnect(); this.media?.removeEventListener('change', this.pick); this.listen(false); cancelAnimationFrame(this.raf);
    if (this.blob) URL.revokeObjectURL(this.blob);
    this.shadowRoot?.replaceChildren(); this.video = null;
  }
  attachShadow(o) { return this.shadowRoot || super.attachShadow(o); }
  choose() {
    const a = n => this.getAttribute(n), tall = a('format') ? a('format') === 'vertical' : this.media.matches;
    const k = tall && a('vertical') ? 'vertical' : a('horizontal') ? 'horizontal' : 'vertical';
    if (this.src === a(k)) return;
    this.src = a(k); this.loaded = false; this.video.poster = a('poster-' + k) || '';
    if (this.seen) this.load();
  }
  async load() {
    if (this.loaded || this.still) return;
    this.loaded = true; const src = this.src, mode = this.getAttribute('mode') || 'loop';
    if (mode === 'loop') { this.video.src = src; this.video.play().catch(() => {}); return; }
    // Seeking needs the whole file; many hosts do not support partial requests.
    let url = src;
    try { const r = await fetch(src); if (r.ok) url = URL.createObjectURL(await r.blob()); } catch { /* file:// or CORS: use the URL itself */ }
    if (src !== this.src) return;
    if (this.blob) URL.revokeObjectURL(this.blob);
    this.blob = url === src ? null : url;
    this.video.preload = 'auto'; this.video.src = url; this.video.load();
    this.track(); this.now = this.want;
  }
  visible(on) {
    this.seen = on;
    if (on) this.load();
    const mode = this.getAttribute('mode') || 'loop';
    if (this.still) return;
    if (mode === 'loop') { if (this.loaded) on ? this.video.play().catch(() => {}) : this.video.pause(); return; }
    this.listen(on); cancelAnimationFrame(this.raf); if (on) this.tick();
  }
  listen(on) {
    const f = on ? 'addEventListener' : 'removeEventListener';
    window[f]('scroll', this.move, { passive: true }); window[f]('pointermove', this.move, { passive: true });
  }
  track(e) {
    const r = this.getBoundingClientRect(), h = innerHeight;
    if (this.getAttribute('mode') === 'pointer') { if (e?.clientX != null) this.want = (e.clientX - r.left) / r.width; }
    else this.want = this.hasAttribute('pin') ? -r.top / (r.height - h) : (h - r.top) / (h + r.height);
    this.want = Math.min(1, Math.max(0, this.want));
  }
  tick() {
    this.raf = requestAnimationFrame(() => this.tick());
    const v = this.video; if (!v || !v.duration) return;
    this.now = (this.now ?? this.want) + (this.want - (this.now ?? this.want)) * .18;
    const t = this.now * (v.duration - .05);
    if (!v.seeking && Math.abs(v.currentTime - t) > .012) v.currentTime = t;
  }
}
customElements.define('print-reel', PrintReel);
