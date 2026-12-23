// works/ 폴더를 읽어 작품 목록을 만든다. 촬영(capture)과 빌드(build)가 같이 쓴다.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const WORKS = path.join(ROOT, 'works');
export const PREVIEWS = path.join(ROOT, 'previews');

export const slugify = s => s.normalize('NFC').toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'work';

const decode = s => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

export function readTitle(html, fallback) {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return (m && decode(m[1])) || fallback;
}

// 코드를 보고 알 수 있는 것만: 무엇으로 그렸는지, 손에 반응하는지
export function readMedium(html) {
  if (/getContext\(\s*['"](webgl2?|experimental-webgl)['"]/.test(html)) return 'WebGL';
  if (/getContext\(\s*['"]webgpu['"]|navigator\.gpu/.test(html)) return 'WebGPU';
  if (/getContext\(\s*['"]2d['"]/.test(html)) return 'Canvas';
  if (/<svg[\s>]/i.test(html)) return 'SVG';
  return 'HTML';
}
export const readReactive = html => /pointermove|mousemove|touchmove/.test(html);

export function readNotes(file = path.join(WORKS, 'notes.json')) {
  if (!fs.existsSync(file)) return {};
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) { throw new Error(`works/notes.json 형식이 잘못됐어요 (쉼표나 따옴표를 확인해 주세요): ${e.message}`); }
}

// 설명은 있는데 작품 파일이 없는 이름 (지웠거나, 이름을 잘못 적었거나)
export const strayNotes = (notes, works) => Object.keys(notes).filter(k => !works.some(w => w.base === k));

// 저장소에 처음 올라온 시각. 아직 커밋 전이면 지금 막 올라온 것으로 본다.
function addedAt(file) {
  try {
    const out = execFileSync('git', ['log', '--diff-filter=A', '--follow', '--format=%ct', '--', file],
      { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('\n').filter(Boolean);
    if (out.length) return +out[out.length - 1];
  } catch { /* git 이 없거나 저장소가 아님 */ }
  return Number.MAX_SAFE_INTEGER;
}

export function captureKey(html, capture) {
  return crypto.createHash('sha256').update(html).update(JSON.stringify(capture || {})).digest('hex').slice(0, 16);
}

// 최근 작품이 앞. 같은 때 올라온 것끼리는 notes.json 에 적힌 순서, 그다음 이름 순.
export function sortWorks(list) {
  return [...list].sort((a, b) => b.added - a.added || a.order - b.order || a.file.localeCompare(b.file));
}

export function listWorks({ dir = WORKS, notes = readNotes(path.join(dir, 'notes.json')), added = addedAt } = {}) {
  const keys = Object.keys(notes);
  const used = new Map();
  const files = fs.readdirSync(dir).filter(f => /\.html?$/i.test(f)).sort();
  return sortWorks(files.map(file => {
    const html = fs.readFileSync(path.join(dir, file), 'utf8');
    const base = file.replace(/\.html?$/i, '');
    let id = slugify(base);
    const n = used.get(id) || 0; used.set(id, n + 1);
    if (n) id += `-${n + 1}`;
    const note = notes[base] || {};
    const at = keys.indexOf(base);
    return {
      id, file, base, note, html,
      title: note.title || readTitle(html, base),
      medium: readMedium(html), reactive: readReactive(html),
      added: added(path.join(dir, file)), order: at < 0 ? Infinity : at,
      key: captureKey(html, note.capture),
    };
  }));
}

export function readPreview(id, dir = PREVIEWS) {
  const f = path.join(dir, `${id}.json`);
  if (!fs.existsSync(f)) return null;
  const meta = JSON.parse(fs.readFileSync(f, 'utf8'));
  return fs.existsSync(path.join(dir, `${id}.mp4`)) && fs.existsSync(path.join(dir, `${id}.jpg`)) ? meta : null;
}
