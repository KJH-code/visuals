// works/ + previews/ + site/ → dist/ (GitHub Pages 에 그대로 올라가는 폴더)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { ROOT, WORKS, PREVIEWS, listWorks, readPreview, readNotes, strayNotes } from './works.mjs';

const SITE = 'AI can do art too.';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const both = (ko, en) => `<span lang="ko">${esc(ko)}</span><span lang="en">${esc(en)}</span>`;

// n개를 한 줄에 2~3개씩. 마지막 줄에 하나만 남지 않게 한다
export function rows(n) {
  if (n <= 3) return n ? [n] : [];
  const out = []; let left = n, wide = true;
  while (left > 0) {
    let k = wide ? 2 : 3;
    if (left - k === 1 || left < k) k = left <= 3 ? left : (k === 2 ? 3 : 2);
    out.push(k); left -= k; wide = !wide;
  }
  return out;
}

export function medium(w) {
  if (w.note?.medium) return { ko: w.note.medium, en: w.note.medium };      // 코드만 보고는 모르는 것 (미리 찍은 영상 등)
  return { ko: w.reactive ? `${w.medium}, 손에 반응` : w.medium, en: w.reactive ? `${w.medium}, responds to touch` : w.medium };
}

export function toData(w, p) {
  const v = `?v=${w.key}`;
  return {
    id: w.id, title: w.title, line: w.note.line ?? p?.line ?? '',
    ko: w.note.ko || '', en: w.note.en || '', medium: medium(w),
    src: `_/works/${encodeURIComponent(w.file)}${w.note.query ? '?' + w.note.query : ''}`,
    clip: p && `_/previews/${w.id}.mp4${v}`, poster: p && `_/previews/${w.id}.jpg${v}`,
    seconds: p?.seconds || 0, loop: p?.loop || 0, scrub: w.note.scrub ?? null, watch: w.note.watch ?? null,
  };
}

function placard(d, { full = false } = {}) {
  const about = full && (d.ko || d.en) ? `<i>${both(d.ko || d.en, d.en || d.ko)}</i>` : d.line ? `<i>${esc(d.line)}</i>` : '';
  return `<span class="placard"><b>${esc(d.title)}</b>${about}<small>${both(d.medium.ko, d.medium.en)}</small></span>`;
}
const still = (d, root, lazy = true) => d.poster
  ? `<img src="${root}${d.poster}" alt="" width="1280" height="720"${lazy ? ' loading="lazy"' : ''} decoding="async">`
  : `<span class="blank">${esc(d.title)}</span>`;

export function render(template, works, { root, open = null, site = '', repo = '', v = '' }) {
  const w = open, first = works[0];
  let i = 0, turn = false;
  const hang = rows(works.length).map(n => {
    const items = works.slice(i, i += n), flip = n === 2 && turn; if (n === 2) turn = !turn;
    return `      <div class="row${flip ? ' flip' : ''}" data-n="${n}">\n` + items.map(d =>
      `        <a class="work" href="${root}${encodeURIComponent(d.id)}/" data-id="${esc(d.id)}"><span class="screen">${still(d, root)}</span>${placard(d, { full: true })}</a>`).join('\n') + '\n      </div>';
  }).join('\n');
  const hero = first ? `<a class="hero" href="${root}${encodeURIComponent(first.id)}/" data-id="${esc(first.id)}"><span class="screen">${still(first, root, false)}</span>${placard(first)}</a>` : '';
  const share = w || first;
  const og = [
    site && `<meta property="og:url" content="${esc(site + (w ? encodeURIComponent(w.id) + '/' : ''))}">`,
    site && `<link rel="canonical" href="${esc(site + (w ? encodeURIComponent(w.id) + '/' : ''))}">`,
    site && share?.poster && `<meta property="og:image" content="${esc(site + encodeURI(share.poster))}">\n<meta property="og:image:width" content="1280">\n<meta property="og:image:height" content="720">\n<meta name="twitter:card" content="summary_large_image">`,
  ].filter(Boolean).join('\n');
  const fill = {
    root, v, og, hero, hang, open: w ? ` data-open="${esc(w.id)}"` : '',
    pageTitle: esc(w ? `${w.title} | ${SITE}` : SITE),
    description: esc(w ? (w.en || w.line || w.title) : 'Pictures drawn live by your browser. KJH.'),
    repo: repo ? `<a href="https://github.com/${esc(repo)}">GitHub</a>` : '',
    data: JSON.stringify(works).replace(/</g, '\\u003c'),
  };
  return template.replace(/\{\{(\w+)\}\}/g, (_, k) => fill[k] ?? '');
}

export function build({ out = path.join(ROOT, 'dist'), repo = process.env.GITHUB_REPOSITORY || '', site = process.env.SITE_URL || '' } = {}) {
  if (!site && repo) { const [o, r] = repo.split('/'); site = `https://${o.toLowerCase()}.github.io/${r}/`; }
  if (site && !site.endsWith('/')) site += '/';
  fs.rmSync(out, { recursive: true, force: true });
  const under = path.join(out, '_'); fs.mkdirSync(path.join(under, 'fonts'), { recursive: true });

  const list = listWorks();
  for (const k of strayNotes(readNotes(), list)) console.log(`::warning title=설명만 있는 작품::notes.json 의 "${k}" 와 이름이 같은 HTML이 works/ 에 없어요. 지운 작품이면 무시해도 돼요.`);
  if (!list.length) throw new Error('works/ 폴더에 HTML 이 없어요.');
  const works = list.map(w => toData(w, readPreview(w.id)));

  fs.mkdirSync(path.join(under, 'works')); for (const w of list) fs.copyFileSync(path.join(WORKS, w.file), path.join(under, 'works', w.file));
  // 작품과 이름이 같은 폴더가 있으면 같이 올린다 (큰 영상이나 음악은 HTML 안에 넣으면 다 받을 때까지 아무것도 안 보인다)
  for (const w of list) { const d = path.join(WORKS, w.base); if (fs.existsSync(d)) fs.cpSync(d, path.join(under, 'works', w.base), { recursive: true }); }
  fs.mkdirSync(path.join(under, 'previews'));
  for (const w of works) if (w.clip) for (const e of ['mp4', 'jpg']) fs.copyFileSync(path.join(PREVIEWS, `${w.id}.${e}`), path.join(under, 'previews', `${w.id}.${e}`));
  const css = fs.readFileSync(path.join(ROOT, 'site/site.css')), js = fs.readFileSync(path.join(ROOT, 'site/app.js'));
  fs.writeFileSync(path.join(under, 'site.css'), css); fs.writeFileSync(path.join(under, 'app.js'), js);
  fonts(path.join(under, 'fonts'));

  const v = crypto.createHash('sha256').update(css).update(js).digest('hex').slice(0, 10);
  const template = fs.readFileSync(path.join(ROOT, 'site/template.html'), 'utf8');
  fs.writeFileSync(path.join(out, 'index.html'), render(template, works, { root: './', site, repo, v }));
  for (const w of works) {
    fs.mkdirSync(path.join(out, w.id), { recursive: true });
    fs.writeFileSync(path.join(out, w.id, 'index.html'), render(template, works, { root: '../', open: w, site, repo, v }));
  }
  if (site) fs.writeFileSync(path.join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['', ...works.map(w => encodeURIComponent(w.id) + '/')].map(u => `<url><loc>${esc(site + u)}</loc></url>`).join('\n')}\n</urlset>\n`);
  return works;
}

function fonts(dir) {
  const mod = path.join(ROOT, 'node_modules');
  fs.copyFileSync(path.join(mod, '@fontsource-variable/libre-franklin/files/libre-franklin-latin-wght-normal.woff2'), path.join(dir, 'libre-franklin.woff2'));
  // Pretendard 는 글자 묶음별로 나뉜 파일이라, 방문자는 화면에 나온 한글만큼만 받는다
  const from = path.join(mod, 'pretendard/dist/web/variable');
  fs.cpSync(path.join(from, 'woff2-dynamic-subset'), path.join(dir, 'pretendard/woff2-dynamic-subset'), { recursive: true });
  fs.copyFileSync(path.join(from, 'pretendardvariable-dynamic-subset.css'), path.join(dir, 'pretendard/pretendard.css'));
  // 글꼴 라이선스(OFL)는 글꼴 파일과 함께 나눠 줘야 한다
  fs.copyFileSync(path.join(mod, '@fontsource-variable/libre-franklin/LICENSE'), path.join(dir, 'libre-franklin-LICENSE.txt'));
  fs.copyFileSync(path.join(mod, 'pretendard/dist/LICENSE.txt'), path.join(dir, 'pretendard/LICENSE.txt'));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const works = build();
  console.log(`dist/ 완성: 작품 ${works.length}개` + (works.some(w => !w.clip) ? ` (미리보기 없음: ${works.filter(w => !w.clip).map(w => w.id).join(', ')})` : ''));
}
