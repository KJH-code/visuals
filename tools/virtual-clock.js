// 작품 안에 먼저 주입되는 가짜 시계.
// 진짜 시간이 아니라 우리가 넘겨준 만큼만 시간이 흐르므로, 그래픽카드가 없는 느린 컴퓨터에서도
// 끊김 없는 영상이 찍힌다. (requestAnimationFrame, performance.now, Date, setTimeout, CSS 애니메이션)
(() => {
  const realRAF = window.requestAnimationFrame.bind(window);
  const RealDate = Date;
  const epoch = RealDate.now();
  let now = 0, id = 1;
  let frames = new Map();
  const timers = new Map();

  performance.now = () => now;
  window.Date = class extends RealDate {
    constructor(...a) { if (a.length) super(...a); else super(epoch + now); }
    static now() { return epoch + now; }
  };
  window.requestAnimationFrame = cb => { frames.set(++id, cb); return id; };
  window.cancelAnimationFrame = i => { frames.delete(i); };
  const add = (cb, ms, every, args) => {
    if (typeof cb !== 'function') return ++id;
    timers.set(++id, { cb, at: now + Math.max(0, +ms || 0), every: every ? Math.max(4, +ms || 0) : 0, args });
    return id;
  };
  window.setTimeout = (cb, ms, ...a) => add(cb, ms, false, a);
  window.setInterval = (cb, ms, ...a) => add(cb, ms, true, a);
  window.clearTimeout = window.clearInterval = i => { timers.delete(i); };

  const guard = f => { try { f(); } catch (e) { console.error(e); } };
  const seen = new WeakSet();
  function tick(ms) {
    now += ms;
    for (const [i, t] of [...timers]) {
      if (t.at > now || !timers.has(i)) continue;
      if (t.every) t.at += t.every; else timers.delete(i);
      guard(() => t.cb(...t.args));
    }
    const batch = frames; frames = new Map();
    for (const cb of batch.values()) guard(() => cb(now));
    for (const a of document.getAnimations()) {
      if (!seen.has(a)) { seen.add(a); a.pause(); a.currentTime = a.currentTime || 0; }
      else a.currentTime = Number(a.currentTime) + ms;
    }
  }
  // steps 번 나눠 시간을 넘기고, 그 결과가 화면에 올라간 다음에 끝난다
  window.__advance = (steps, ms) => new Promise(done => realRAF(() => {
    for (let i = 0; i < steps; i++) tick(ms);
    realRAF(() => done(now));
  }));
})();
