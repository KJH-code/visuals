const html = document.documentElement;
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const ROOT = new URL(html.dataset.root, location.href);          // 주소가 바뀌어도(작품 열기) 기준은 그대로
const at = p => new URL(p, ROOT).href;
const WORKS = JSON.parse($('#works').textContent);
const byId = new Map(WORKS.map(w => [w.id, w]));
const STILL = html.classList.contains('still');
const TOUCH = matchMedia('(hover: none)').matches;
const SITE = 'AI can do art too.';
const MAX_REEL = 5;

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = x => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10); };
const mix = (a, b, k) => a + (b - a) * k;
const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const lang = () => html.dataset.lang;
const make = (tag, cls, props) => Object.assign(document.createElement(tag), cls ? { className: cls } : {}, props);

/* ---------- 언어 ---------- */
const LABELS = { close: ['닫기', 'Close'], prev: ['이전 작품', 'Previous work'], next: ['다음 작품', 'Next work'] };
function applyLang(l) {
  html.lang = html.dataset.lang = l; const i = l === 'ko' ? 0 : 1;
  for (const k in LABELS) $('.v' + k).setAttribute('aria-label', LABELS[k][i]);
}
applyLang(lang());
$('.lang').addEventListener('click', () => {
  const l = lang() === 'ko' ? 'en' : 'ko'; applyLang(l);
  try { localStorage.setItem('lang', l); } catch { /* 저장이 막혀 있어도 이번 화면은 바뀐다 */ }
  measure();
});

/* ---------- 영상 ---------- */
function clip(w, from = w.loop) {
  const v = make('video', '', { muted: true, playsInline: true, preload: 'auto', src: at(w.clip), poster: at(w.poster) });
  v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.tabIndex = -1; v.setAttribute('aria-hidden', 'true');
  // 끝나면 시작이 아니라 볼거리가 있는 곳으로 돌아간다 (작품은 대부분 어둠에서 시작한다)
  v.addEventListener('loadedmetadata', () => { if (from) v.currentTime = from; }, { once: true });
  v.addEventListener('timeupdate', () => { if (!v.paused && v.duration - v.currentTime < .5) v.classList.add('dip'); });
  v.addEventListener('ended', () => { v.currentTime = w.loop; v.play().catch(() => {}); });
  v.addEventListener('seeked', () => v.classList.remove('dip'));
  return v;
}
const play = v => { if (v && v.paused) v.play().catch(() => {}); };
const pause = v => { if (v && !v.paused) v.pause(); };

/* ---------- 실제 작품 (iframe). 한 번에 하나만 돌고, 안 보이면 멈춘다 ---------- */
class Live {
  constructor(w, onReady) {
    this.w = w; this.paused = false; this.queue = []; this.clock = 0; this.since = 0;
    this.el = make('iframe', '', { title: w.title, src: at(w.src), allow: 'autoplay; fullscreen; accelerometer; gyroscope' });
    this.el.addEventListener('load', () => {
      this.win = this.el.contentWindow; const raf = this.win.requestAnimationFrame.bind(this.win);
      this.win.requestAnimationFrame = cb => {      // 멈춘 동안 다음 프레임을 잡아 둔다
        if (!this.paused) return raf(cb);
        this.queue.push(cb); return 0;
      };
      this.release = () => { const q = this.queue; this.queue = []; for (const cb of q) raf(cb); };
      this.since = performance.now(); onReady?.(this);
    }, { once: true });
  }
  get elapsed() { return (this.clock + (this.since ? performance.now() - this.since : 0)) / 1000; }
  setPaused(on) {
    if (on === this.paused) return; this.paused = on;
    if (on) { if (this.since) this.clock += performance.now() - this.since; this.since = 0; }
    else if (this.win) { this.since = performance.now(); this.release(); }
  }
  // 위에 덮인 층이 받은 마우스 움직임을 작품에 전해 준다 (그래야 휴대폰에서 스크롤이 막히지 않는다)
  pointer(type, x, y, e) {
    const d = this.win?.document; if (!d) return;
    const target = d.elementFromPoint(x, y) || d.documentElement;
    target.dispatchEvent(new this.win.PointerEvent(type, { bubbles: true, clientX: x, clientY: y, pointerId: e.pointerId, pointerType: e.pointerType, isPrimary: true }));
  }
  remove() { this.setPaused(true); this.el.remove(); }
}

/* ---------- 상영실: 대표작 → 작아지며 되감기 → 옆으로 ---------- */
const reel = $('.reel'), stage = $('.stage'), track = $('.track'), hero = $('.hero'), name = $('.name'), bar = $('.bar'), hall = $('.hall'), wall = $('.wall'), door = $('.door');
const first = WORKS[0];
const screen_ = $('.screen', hero), heroCard = $('.placard', hero);
let heroClip = null, live = null, panels = [], G = null, viewerOpen = false;

if (hero) {
  const others = WORKS.slice(1);
  for (let i = others.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [others[i], others[j]] = [others[j], others[i]]; }
  panels = [first, ...others.filter(w => w.clip).slice(0, MAX_REEL)].map((w, i) => {
    const el = make('a', 'panel' + (i ? '' : ' panel--hero'), { href: at(w.id + '/') }); el.dataset.id = w.id;
    const s = make('span', 'screen'); el.append(s);
    let v = null;
    if (i) { v = clip(w); v.preload = i < 3 ? 'auto' : 'metadata'; s.append(v); }
    const p = make('span', 'placard'); p.append(make('b', '', { textContent: w.title })); if (w.line) p.append(make('i', '', { textContent: w.line }));
    el.append(p); track.append(el);
    return { el, v, s, p };
  });
  if (first.clip && !STILL) { heroClip = clip(first, 0); heroClip.className = 'clip'; screen_.append(heroClip); }
  if (STILL) hero.classList.add('fallback');
  else startHero();
}

function startHero() {
  const go = () => {
    if (viewerOpen || live) return;
    live = new Live(first, () => hero.classList.add('live'));
    screen_.prepend(live.el);
  };
  // 글꼴과 첫 화면이 먼저 뜨고 나서 무거운 작품을 켠다
  if (document.readyState === 'complete') setTimeout(go, 60); else addEventListener('load', () => setTimeout(go, 60), { once: true });
}

function measure() {
  if (!hero || STILL) return;
  const W = stage.clientWidth, H = stage.clientHeight;
  const a = panels[0].s, r = { x: panels[0].el.offsetLeft, y: track.offsetTop, w: a.offsetWidth, h: a.offsetHeight };
  const dist = Math.max(0, track.scrollWidth - W);
  // 대표작: 화면을 채운 채 영상이 감기는 구간(watch) → 작아지는 구간(shrink) → 옆으로 지나가는 구간(dist)
  // → 마지막 작품 뒤에서 문이 들어오며 열리는 구간(enter) → 그 문으로 걸어 들어가는 구간(walk)
  const hold = H * .06, watch = heroClip ? H * 2.2 : 0, shrink = H * 1.15, walk = H * 1.7;
  const dh = H * .62, dw = Math.min(dh * .47, W * .4), top = H * .2, gap = parseFloat(getComputedStyle(track).columnGap) || 0;
  const seat = W * .64, enter = W - track.offsetLeft - parseFloat(getComputedStyle(track).paddingRight) + gap + dw / 2 - seat;   // 문 가운데가 seat 에 올 때까지 옆으로 간다
  const D = { far: Math.max(.36, dw / W * 1.02), w: dw, h: dh, top, seat, enter, walk, from: hold + watch + shrink + dist, end: hold + watch + shrink + dist + enter + walk };
  reel.style.height = `${H + D.end}px`; hall.style.marginTop = `${-H}px`; held = null;
  door.style.cssText = `width:${dw}px;height:${dh}px`;
  // 큰 제목: 화면 폭을 꽉 채우는 배율
  name.style.transform = 'none';
  const nw = name.offsetWidth, gut = name.offsetLeft, big = (W - gut * 2) / nw;
  G = { W, H, r, dist, hold, watch, shrink, D, big, gut, ny: name.offsetTop, s1: Math.max(r.w / W, r.h / H), top: reel.offsetTop };
  render(true);
}

const [scrubMin, scrubMax] = [].concat(first?.scrub ?? []);
let cur = -1, was = 0, scrubFrom = null, seekTo = null, inside = false, rawWas = 0, held = null;
function render(force) {
  if (!G) return;
  const raw = Math.max(0, scrollY - G.top), end = G.D.end;
  const now = performance.now(), dt = Math.min(now - was, 1000); was = now;      // 주사율이 높은 화면에서도 따라가는 빠르기가 같다
  if (raw < end) inside = false;
  if (cur >= 0 && Math.abs(raw - cur) > G.H * 2.5) { cur = raw - Math.sign(raw - cur) * G.H * 2.5; rawWas = raw; }      // 멀리 건너뛰면(End 키, 스크롤 막대) 중간을 다 보여 주지 않는다
  if (cur < 0 || force || inside) { cur = raw; inside = raw >= end; }            // 전시장 안에서는 브라우저 스크롤 그대로
  else if (cur >= end && raw >= end) {                                         // 문을 막 지났으면, 뒤처진 만큼을 서서히 따라잡고 넘겨준다
    const lag = (rawWas - cur) * Math.exp(-dt / 220); cur = Math.max(end, raw - lag); inside = Math.abs(raw - cur) < .5;
  } else { cur = mix(cur, raw, 1 - Math.exp(-dt / 130)); if (Math.abs(cur - raw) < .3) { cur = raw; inside = raw >= end; } }
  rawWas = raw;

  const run = cur - G.hold, w = G.watch ? clamp(run / G.watch) : 1;
  const p = clamp((run - G.watch) / G.shrink), k = ease(p), x = -clamp(run - G.watch - G.shrink, 0, G.dist + G.D.enter);
  const inReel = cur < G.D.end;

  // 대표작: 전체 화면 → 첫 번째 칸
  const s = mix(1, G.s1, k), cx = mix(G.W / 2, G.r.x + G.r.w / 2, k) + x, cy = mix(G.H / 2, G.r.y + G.r.h / 2, k);
  const ix = k * (G.W - G.r.w / G.s1) / 2, iy = k * (G.H - G.r.h / G.s1) / 2;
  screen_.style.transform = `translate3d(${cx - G.W / 2}px,${cy - G.H / 2}px,0) scale(${s})`;
  screen_.style.clipPath = `inset(${iy}px ${ix}px)`;
  G.now = { s, cx, cy };
  heroCard.style.opacity = 1 - clamp(run / (G.H * .24));
  const walk = through(raw);
  track.style.transform = walk.s > 1 ? `translate(${walk.cx}px,${walk.cy - G.r.y}px) scale(${walk.s}) translate(${x - walk.x0}px,${G.r.y - walk.cy}px)` : `translate3d(${x}px,0,0)`;
  track.style.opacity = clamp((p - .55) / .4) * walk.dim; hero.style.opacity = walk.dim; hero.style.visibility = track.style.visibility = walk.dim ? '' : 'hidden';
  track.style.pointerEvents = p > .9 ? '' : 'none';

  // 제목: 화면 폭 가득 → 위 띠의 이름 자리. 영상이 감기는 동안 먼저 물러나서 작품을 가리지 않는다
  const nk = ease(G.watch ? (w - .14) / .4 : p / .72), ns = mix(G.big, 1, nk);
  name.style.transform = nk < 1 ? `translate(0,${mix(G.H * .015 + 60 - G.ny, 0, nk)}px) scale(${ns})` : 'none';
  name.style.pointerEvents = nk < 1 ? 'none' : '';      // 큰 제목이 작품을 가리키는 손을 막지 않게

  // 살아 있는 작품 → 같은 순간의 영상으로 갈아타고, 스크롤이 시간을 감는다
  if (heroClip) {
    const scrubbing = run > 4;
    if (scrubbing && scrubFrom === null && heroClip.duration) scrubFrom = clamp(live?.elapsed || 1, 1, scrubMin ?? heroClip.duration * .4);
    if (!scrubbing) { scrubFrom = null; heroClip.style.opacity = 0; pause(heroClip); }
    else if (scrubFrom !== null) {
      heroClip.style.opacity = clamp(run / 100);
      const seen = inReel && cx + G.r.w / 2 > 0;
      const end = heroClip.duration * .985, to = Math.min(scrubMax ?? heroClip.duration * .8, end);
      if (p < 1) { pause(heroClip); seekTo = p > 0 ? mix(to, Math.min(to + 3, end), p) : mix(scrubFrom, to, w); }
      else { seekTo = null; if (seen && !viewerOpen) play(heroClip); else pause(heroClip); }
    }
    if (seekTo !== null && !heroClip.seeking && Math.abs(heroClip.currentTime - seekTo) > .03) heroClip.currentTime = seekTo;
  }
  live?.setPaused(viewerOpen || document.hidden || !inReel || (heroClip ? run > 160 : p >= 1 && x < -G.r.w - G.r.x));

  // 옆으로 지나가는 작품들: 화면에 들어오면 재생, 그림은 칸보다 조금 느리게
  for (let i = 1; i < panels.length; i++) {
    const { el, v } = panels[i], c = (el.offsetLeft + x + G.r.w / 2 - G.W / 2) / G.W;
    el.style.setProperty('--drift', clamp(-c, -1.2, 1.2).toFixed(3));
    if (inReel && p > .5 && Math.abs(c) < .78 && !viewerOpen) play(v); else pause(v);
  }

  bar.classList.toggle('over', p > .72 && (walk.o === 0 || walk.k === 1)); bar.classList.toggle('cross', walk.o > 0 && walk.k < 1);
}

/* ---------- 상영실 → 전시장: 문이 열리고, 문 너머의 진짜 전시장으로 걸어 들어간다 ---------- */
let passed = '';
// 문을 지나는 동안 전시장을 화면에 고정한다. 스크롤을 거슬러 옮기면 빠르게 굴릴 때 떨린다
function hold(on) {
  if (held === on) return; held = on;
  hall.style.height = ''; wall.style.position = wall.style.width = '';
  if (on) { const h = wall.offsetHeight; hall.style.height = h + 'px'; wall.style.position = 'fixed'; wall.style.width = G.W + 'px'; }
}
function through(raw) {
  const { W, H, D } = G, a = clamp((cur - D.from) / D.enter), t = clamp((cur - D.from - D.enter) / D.walk), k = t * t * (3 - 2 * t);
  const o = a <= 0 ? 0 : mix(.05, 1, smooth((a - .3) / .7));                          // 문이 열린 정도
  const cy = H * .5, x0 = D.seat + (1 - a) * D.enter, cx = mix(x0, W / 2, k);           // 걸어가면서 문이 정면으로 온다
  const full = 1.04 * Math.max(W / D.w, cy / (cy - D.top), (Math.max(H, innerHeight) - cy) / (D.top + D.h - cy)), s = full ** k;
  const state = a <= 0 ? 'dark' : k >= 1 ? 'lit' : 'door';
  html.classList.toggle('lit', state === 'lit');
  if (state !== 'door') {
    if (passed !== state) { door.style.visibility = 'hidden'; wall.style.clipPath = ''; }
    wall.style.visibility = state === 'dark' && D.end - raw < Math.max(H, innerHeight) ? 'hidden' : '';      // 휙 내렸을 때 문보다 먼저 보이지 않게
    const chase = state === 'lit' && !inside; hold(chase); wall.style.transform = chase ? `translateY(${D.end - cur}px)` : '';
    passed = state; return { o, k, s, cx, cy, x0, dim: state === 'lit' ? 0 : 1 };
  }
  passed = state; hold(true); door.style.visibility = 'visible'; wall.style.visibility = '';
  const l = cx - D.w * s / 2, y = cy - (cy - D.top) * s, w = D.w * s * o, h = D.h * s;
  door.style.transform = `translate(${l}px,${y}px) scale(${s})`; door.style.setProperty('--o', o.toFixed(3)); door.style.setProperty('--k', k.toFixed(3));
  // 문 너머: 멀리 작게(far) 보이던 전시장이 다가와 제 크기가 되고, 거기서 그대로 스크롤이 이어진다
  const z = D.far ** (1 - k), lx = mix(D.w / 2 / D.far, W / 2, k), ly = mix(H * .62, H / 2, k), tx = cx - lx * z, ty = cy - ly * z;
  wall.style.transform = `translate(${tx}px,${ty}px) scale(${z})`;
  const X = v => ((v - tx) / z).toFixed(1) + 'px', Y = v => ((v - ty) / z).toFixed(1) + 'px';
  wall.style.clipPath = `polygon(${X(l)} ${Y(y)},${X(l + w)} ${Y(y)},${X(l + w)} ${Y(y + h)},${X(l)} ${Y(y + h)})`;
  return { o, k, s, cx, cy, x0, dim: 1 - smooth((k - .08) / .55) };
}

/* ---------- 전시장: 가리키면 재생 (손가락 화면에서는 가운데 온 것만) ---------- */
const cards = $$('.work');
function wake(card, on) {
  const w = byId.get(card.dataset.id); if (!w.clip || STILL) return;
  let v = $('video', card);
  if (on) {
    if (!v) { v = clip(w); v.addEventListener('playing', () => { if (card.dataset.on) card.classList.add('playing'); }); $('.screen', card).append(v); }
    card.dataset.on = '1'; if (!v.paused) card.classList.add('playing'); play(v);
  } else { delete card.dataset.on; card.classList.remove('playing'); setTimeout(() => { if (!card.dataset.on) pause(v); }, 350); }
}
for (const c of cards) {
  if (!TOUCH) { c.addEventListener('pointerenter', () => wake(c, true)); c.addEventListener('pointerleave', () => wake(c, false)); }
  c.addEventListener('focus', () => { if (c.matches(':focus-visible')) wake(c, true); }); c.addEventListener('blur', () => wake(c, false));
}
if (TOUCH) { const io = new IntersectionObserver(es => es.forEach(e => wake(e.target, e.isIntersecting)), { rootMargin: '-38% 0px -38% 0px' }); cards.forEach(c => io.observe(c)); }

/* ---------- 전체 화면 ---------- */
const viewer = $('.viewer'), slides = $('.slides'), vlabel = $('.vlabel');
let lastY = scrollY;
let current = null, busy = false, idle = 0, origin = null;
const CURVE = 'cubic-bezier(.72,0,.14,1)', box = r => ({ left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
const FULL = () => ({ left: '0px', top: '0px', width: innerWidth + 'px', height: innerHeight + 'px' });

function slideFor(w, time) {
  const el = make('div', 'slide'), cover = make('div', 'cover screen'); el.append(cover);
  if (w.clip) { cover.append(make('img', '', { src: at(w.poster), alt: '' })); if (time !== undefined && !STILL) { const v = clip(w, time); cover.append(v); v.play().catch(() => {}); } }
  else cover.append(make('span', 'blank', { textContent: w.title }));
  slides.append(el);
  return { w, el, live: null };
}
function light(s) {     // 덮개가 걷히면서 작품이 어둠에서 시작된다
  s.live = new Live(s.w, l => {
    if (current !== s) return;
    s.el.classList.add('on'); setTimeout(() => $('.cover', s.el)?.querySelector('video')?.remove(), 1100);
    l.win.addEventListener('keydown', onKey); l.win.addEventListener('pointermove', stir, { passive: true }); l.win.addEventListener('wheel', onWheel, { passive: true });
    l.win.focus();
  });
  s.el.prepend(s.live.el);
}
function announce(w, i = WORKS.indexOf(w)) {
  vlabel.textContent = `${w.title}  ${i + 1} / ${WORKS.length}`; viewer.setAttribute('aria-label', w.title);
  document.title = `${w.title} | ${SITE}`; stir();
}
function stir() { viewer.classList.add('show'); clearTimeout(idle); idle = setTimeout(() => { if (!viewer.contains(document.activeElement) || !document.activeElement.matches(':focus-visible')) viewer.classList.remove('show'); }, 2600); }

function screenOf(id) {   // 그 작품이 지금 화면 어디에 보이는지
  const el = [origin, ...$$('.panel, .work')].filter(e => e?.dataset.id === id);
  for (const e of el) {
    const s = e === hero || e.classList.contains('panel--hero') ? screen_ : $('.screen', e), r = s.getBoundingClientRect();
    if (s === screen_ && G) {     // clip-path 로 잘린 만큼 뺀 실제 사각형
      const k = ease(clamp((cur - G.hold - G.watch) / G.shrink)), w = mix(G.W, G.r.w, k), h = mix(G.H, G.r.h, k), b = stage.getBoundingClientRect().top;
      const q = { left: G.now.cx - w / 2, top: b + G.now.cy - h / 2, width: w, height: h };
      if (q.left < innerWidth && q.left + w > 0 && q.top < innerHeight && q.top + h > 0) return q;
    } else if (r.width && r.left < innerWidth && r.right > 0 && r.top < innerHeight && r.bottom > 0) return r;
  }
  return null;
}

async function open(id, { from = null, push = true } = {}) {
  const w = byId.get(id); if (!w || busy) return; busy = true; origin = from; viewerOpen = true;
  const rect = from && screenOf(id), video = from && $('video', from === hero || from.classList.contains('panel--hero') ? hero : from);
  if (push) history.pushState({ id, inside: true }, '', at(w.id + '/'));
  html.style.setProperty('--sb', innerWidth - html.clientWidth + 'px'); html.classList.add('locked', 'viewing'); viewer.hidden = false; $$('main,.bar,.foot').forEach(e => { e.inert = true; });
  const fromLive = from === hero && live && cur < 4;
  const s = current = slideFor(w, video && !fromLive ? video.currentTime : undefined);
  if (fromLive) { s.el.style.background = 'transparent'; $('.cover', s.el).style.opacity = 0; }    // 이미 화면 가득이면 그 자리에서 이어진다
  announce(w);
  if (rect && !STILL && !fromLive) await s.el.animate([box(rect), FULL()], { duration: 820, easing: CURVE }).finished.catch(() => {});
  else if (!fromLive) await s.el.animate({ opacity: [0, 1] }, { duration: 260 }).finished.catch(() => {});
  if (fromLive) adopt(s); else light(s);
  busy = false;
}
// 대표작을 누르면 돌고 있던 작품을 새로 시작하지 않고 그대로 손에 쥐여 준다
function adopt(s) {
  viewer.classList.add('through'); s.shared = true; s.live = live; live.setPaused(false);
  const pass = type => e => live?.pointer(type, e.clientX, e.clientY, e);
  for (const t of ['pointermove', 'pointerdown', 'pointerup']) s.el.addEventListener(t, pass(t));
  s.el.addEventListener('pointermove', stir, { passive: true });
}

async function go(dir) {
  if (!current || busy || WORKS.length < 2) return; busy = true;
  const i = WORKS.indexOf(current.w), w = WORKS[(i + dir + WORKS.length) % WORKS.length], old = current;
  const s = current = slideFor(w, w.loop);
  if (old.shared) { const c = $('.cover', old.el); old.el.style.background = '#000'; c.style.cssText = 'opacity:1;transition:none'; live?.setPaused(true); }
  history.replaceState({ ...history.state, id: w.id }, '', at(w.id + '/')); announce(w);
  if (STILL) await s.el.animate({ opacity: [0, 1] }, { duration: 260 }).finished.catch(() => {});
  else {
    const o = { duration: 780, easing: CURVE };
    old.live?.setPaused(true);
    old.el.animate({ transform: ['none', `translateX(${-dir * 28}%)`], filter: ['brightness(1)', 'brightness(.35)'] }, { ...o, fill: 'forwards' });
    await s.el.animate({ transform: [`translateX(${dir * 100}%)`, 'none'] }, o).finished.catch(() => {});
  }
  if (!old.shared) old.live?.remove(); old.el.remove(); origin = null;
  light(s); busy = false;
}

async function close() {
  if (!current || busy) return; busy = true;
  const s = current, w = s.w;
  viewer.classList.remove('show'); html.classList.remove('locked', 'viewing'); document.title = SITE;
  if (!s.shared) {
    let rect = screenOf(w.id);
    if (!rect && !STILL) {   // 옆으로 넘겨서 다른 작품에 와 있으면, 그 작품이 걸린 자리로 돌아간다
      const card = cards.find(c => c.dataset.id === w.id); card?.scrollIntoView({ block: 'center', behavior: 'instant' }); render(true); rect = card && $('.screen', card).getBoundingClientRect();
    }
    s.live?.setPaused(true); s.el.classList.remove('on'); $('.cover', s.el).style.transition = 'opacity .28s';
    await new Promise(r => setTimeout(r, 200)); s.live?.remove();
    if (rect && !STILL) await s.el.animate([FULL(), box(rect)], { duration: 720, easing: CURVE, fill: 'forwards' }).finished.catch(() => {});
    else await s.el.animate({ opacity: [1, 0] }, { duration: 260, fill: 'forwards' }).finished.catch(() => {});
  }
  s.el.remove(); viewer.hidden = true; viewer.classList.remove('through'); current = null; viewerOpen = false; busy = false;
  $$('main,.bar,.foot').forEach(e => { e.inert = false; });
  (origin?.isConnected ? origin : cards.find(c => c.dataset.id === w.id))?.focus({ preventScroll: true });
  if (hero && !STILL && !live) startHero();
  bar.classList.remove('away'); lastY = scrollY; render(true);      // 자리를 옮기며 숨은 위 띠를 되돌린다
}
// 닫기 = 뒤로 가기. 주소로 바로 들어온 경우엔 돌아갈 곳이 없으니 첫 화면 주소로 바꾼다
function leave() { if (busy) return; if (history.state?.inside) history.back(); else { history.replaceState(null, '', ROOT.href); close(); } }

const onKey = e => {
  if (!current) return;
  if (e.key === 'Escape') leave(); else if (e.key === 'ArrowRight') go(1); else if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'Tab') stir();
};
let swipe = 0, swipeAt = 0;
const onWheel = e => {    // 트랙패드로 옆으로 밀면 다음 작품
  if (Math.abs(e.deltaX) < Math.abs(e.deltaY) * 1.4) return; const t = performance.now();
  if (t - swipeAt > 220) swipe = 0; swipeAt = t; swipe += e.deltaX;
  if (Math.abs(swipe) > 130 && !busy) { const d = Math.sign(swipe); swipe = -1e6 * d; setTimeout(() => { swipe = 0; }, 900); go(d); }
};
addEventListener('keydown', onKey);
addEventListener('scroll', () => {
  const d = scrollY - lastY; if (Math.abs(d) < 6) return; lastY = scrollY;
  bar.classList.toggle('away', d > 0 && html.classList.contains('lit'));
}, { passive: true });
viewer.addEventListener('pointermove', stir, { passive: true }); viewer.addEventListener('wheel', onWheel, { passive: true });
$('.vclose').addEventListener('click', leave); $('.vprev').addEventListener('click', () => go(-1)); $('.vnext').addEventListener('click', () => go(1));
let tx = null;            // 위 띠를 손가락으로 밀어도 넘어간다
$('.vbar').addEventListener('touchstart', e => { tx = e.touches[0].clientX; }, { passive: true });
$('.vbar').addEventListener('touchend', e => { const d = e.changedTouches[0].clientX - tx; if (tx !== null && Math.abs(d) > 50) go(-Math.sign(d)); tx = null; });
addEventListener('popstate', e => { const id = e.state?.id; if (current && !id) close(); else if (!current && id) open(id, { push: false }); });
document.addEventListener('click', e => {
  const a = e.target.closest('a[data-id]'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
  e.preventDefault(); open(a.dataset.id, { from: a });
});
if (hero) {
  hero.addEventListener('pointermove', e => { if (!live || !G || viewerOpen) return; const { s, cx, cy } = G.now; live.pointer('pointermove', (e.clientX - cx) / s + G.W / 2, (e.clientY - cy) / s + G.H / 2, e); }, { passive: true });
}

$('a', name).addEventListener('click', e => { e.preventDefault(); scrollTo({ top: 0, behavior: STILL ? 'auto' : 'smooth' }); });

/* ---------- 시작 ---------- */
if ('scrollRestoration' in history) history.scrollRestoration = 'auto';
measure(); document.fonts?.ready.then(measure);
let rw = 0; addEventListener('resize', () => { if (TOUCH && innerWidth === rw) return; rw = innerWidth; measure(); });   // 휴대폰 주소창이 접힐 때마다 다시 재지 않는다
rw = innerWidth;
(function loop() { render(); requestAnimationFrame(loop); })();
if (STILL || !hero) { const f = () => { bar.classList.toggle('over', scrollY > innerHeight * .8); html.classList.toggle('lit', wall.getBoundingClientRect().top < 40); }; addEventListener('scroll', f, { passive: true }); f(); }
if (html.dataset.open) { viewerOpen = true; history.replaceState({ id: html.dataset.open }, ''); open(html.dataset.open, { push: false }); }
if (/[?&]debug/.test(location.search)) window.__site = { get state() { return { cur, G, live: live && { paused: live.paused, elapsed: live.elapsed }, busy, id: current?.w.id }; } };
