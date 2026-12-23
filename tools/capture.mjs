// 새로 올라왔거나 바뀐 작품의 미리보기(영상 + 대표 그림)를 찍어 previews/ 에 둔다.
//   node tools/capture.mjs            필요한 것만
//   node tools/capture.mjs pearl      이름을 적으면 그것만 다시
//   node tools/capture.mjs --check    찍을 게 몇 개인지만 출력
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, WORKS, PREVIEWS, listWorks, readPreview } from './works.mjs';
import { encode } from './encode.mjs';

const FPS = 30, STEPS = 2, STEP_MS = 1000 / (FPS * STEPS);   // 작품은 60fps 로 돌고, 영상은 두 장에 한 장
const SIZE = { width: 1280, height: 720 }, SMALL = { width: 960, height: 540 };
const BUDGET_MS = (+process.env.CAPTURE_MINUTES || 15) * 60000;   // 작품 하나에 쓰는 시간 한도
const DEFAULTS = {
  seconds: 16,             // 영상 길이
  clicks: [3, 3.9, 4.6],   // 눌러야 시작되는 작품을 위해 가볍게 세 번 누른다
  sweep: [11.4, 14.2],     // 마우스로 화면을 한 번 휘젓는 구간
  query: '',               // 작품 주소 뒤에 붙일 값
  poster: null,            // 대표 그림으로 쓸 순간(초). 없으면 가장 볼거리가 많은 순간
  loop: null,              // 카드에서 재생을 시작할 순간(초)
};

const ease = x => { x = Math.min(1, Math.max(0, x)); return x * x * x * (x * (x * 6 - 15) + 10); };
const args = process.argv.slice(2);
const names = args.filter(a => !a.startsWith('--'));
const works = listWorks();
const todo = works.filter(w => names.length ? names.includes(w.id) : readPreview(w.id)?.key !== w.key);

if (args.includes('--check')) { console.log(todo.length); process.exit(0); }
fs.mkdirSync(PREVIEWS, { recursive: true });
if (!names.length) prune();
if (!todo.length) { console.log('찍을 작품이 없어요.'); process.exit(0); }

const { chromium } = await import('playwright');
let failed = 0;
for (const w of todo) {
  try { await capture(w); }
  catch (e) {
    failed++;   // 하나가 안 찍혀도 사이트는 올라가야 한다. 그림 없는 카드로 나온다
    console.log(`::warning title=미리보기 실패::${w.file}: ${String(e.message).split('\n')[0]}`);
  }
}
console.log(`끝: ${todo.length - failed}개 촬영, ${failed}개 실패`);

function prune() {   // 지운 작품의 미리보기도 지운다
  const ids = new Set(works.map(w => w.id));
  for (const f of fs.readdirSync(PREVIEWS)) if (!ids.has(f.replace(/\.(mp4|jpg|json)$/, ''))) fs.rmSync(path.join(PREVIEWS, f));
}

async function capture(w) {
  const o = { ...DEFAULTS, ...w.note.capture };
  const total = Math.round(o.seconds * FPS);
  const frames = path.join(ROOT, '.frames', w.id);
  fs.rmSync(frames, { recursive: true, force: true }); fs.mkdirSync(frames, { recursive: true });
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-watchdog', '--mute-audio', '--allow-file-access-from-files'],
  });
  try {
    let size = o.size || SIZE, n = 0, sizes = [], start;
    for (;;) {
      const page = await browser.newPage({ viewport: size });
      page.setDefaultTimeout(120000);
      await page.addInitScript({ path: path.join(ROOT, 'tools/virtual-clock.js') });
      await page.goto('file://' + encodeURI(path.join(WORKS, w.file)) + (o.query ? '?' + o.query : ''));
      const cdp = await page.context().newCDPSession(page);
      start = Date.now(); sizes = []; n = 0;
      let restart = false, down = -1;
      while (n < total) {
        const t = n / FPS;
        if (down >= 0 && n - down >= 3) { await page.mouse.up(); down = -1; }
        const click = o.clicks.find(c => Math.round(c * FPS) === n);
        if (click !== undefined) {
          const i = o.clicks.indexOf(click), p = [[.44, .52], [.58, .44], [.50, .60]][i % 3];
          await page.mouse.move(p[0] * size.width, p[1] * size.height); await page.mouse.down(); down = n;
        } else if (o.sweep && t >= o.sweep[0] && t <= o.sweep[1]) {
          const k = ease((t - o.sweep[0]) / (o.sweep[1] - o.sweep[0]));
          await page.mouse.move((.16 + .68 * k) * size.width, (.62 - .24 * Math.sin(k * 4.2)) * size.height);
        }
        await page.evaluate(([s, ms]) => window.__advance(s, ms), [STEPS, STEP_MS]);
        const shot = Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 93, optimizeForSpeed: true })).data, 'base64');
        sizes.push(shot.length);
        fs.writeFileSync(path.join(frames, String(n).padStart(5, '0') + '.jpg'), shot);
        n++;
        const spent = Date.now() - start;
        if (n === 12 && size === SIZE && spent / n * total > BUDGET_MS) { restart = true; break; }   // 너무 무거우면 작게 다시
        if (spent > BUDGET_MS && n > total * .3) { console.log(`  ${w.id}: 시간 한도라 ${t.toFixed(1)}초까지만 담았어요`); break; }
        if (n % 60 === 0) console.log(`  ${w.id} ${n}/${total} (${(spent / 1000).toFixed(0)}초)`);
      }
      if (restart) { size = SMALL; await page.close(); console.log(`  ${w.id}: 무거워서 ${size.width}×${size.height} 로 찍어요`); continue; }
      w.line = await page.evaluate(readLine);
      break;
    }
    const from = Math.floor(n * .6);
    let best = from; for (let i = from; i < n; i++) if (sizes[i] > sizes[best]) best = i;
    if (o.poster !== null) best = Math.min(n - 1, Math.round(o.poster * FPS));
    const out = path.join(PREVIEWS, w.id);
    encode(frames, out, { fps: FPS, poster: best });
    const seconds = n / FPS;
    fs.writeFileSync(out + '.json', JSON.stringify({ key: w.key, line: w.line, seconds, poster: +(best / FPS).toFixed(2),
      loop: o.loop ?? +(seconds * .55).toFixed(2), width: size.width, height: size.height }, null, 1) + '\n');
    console.log(`${w.id}: ${n}장, ${((Date.now() - start) / 60000).toFixed(1)}분, ${(fs.statSync(out + '.mp4').size / 1e6).toFixed(2)}MB, "${w.line}"`);
  } finally {
    await browser.close().catch(() => {});
    if (!process.env.KEEP_FRAMES) fs.rmSync(frames, { recursive: true, force: true });
  }
}

// 화면에 실제로 보이는 글 가운데 가장 큰 것 (버튼 제외) = 작품 속 문구
function readLine() {
  let best = '', size = 0;
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const el = walk.currentNode.parentElement, text = walk.currentNode.textContent.replace(/\s+/g, ' ').trim();
    if (text.length < 3 || text.length > 120 || el.closest('button,script,style,noscript,a,input,label')) continue;
    let shown = true;
    for (let e = el; e && shown; e = e.parentElement) {
      const s = getComputedStyle(e), o = e.getAttribute('opacity');
      if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < .08 || (o !== null && +o < .08)) shown = false;
    }
    const px = parseFloat(getComputedStyle(el).fontSize);
    if (shown && px > size) { size = px; best = text; }
  }
  return best;
}
