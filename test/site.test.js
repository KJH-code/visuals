import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { slugify, readTitle, readMedium, readReactive, listWorks, readNotes, captureKey, strayNotes } from '../tools/works.mjs';
import { rows, render, toData } from '../tools/build.mjs';

const folder = files => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'works-'));
  for (const [f, s] of Object.entries(files)) fs.writeFileSync(path.join(dir, f), s);
  return dir;
};
const page = (title, body = '') => `<!doctype html><title>${title}</title><body>${body}</body>`;

test('파일 이름이 주소가 된다: 공백·괄호·한글', () => {
  assert.equal(slugify('surprise (1)'), 'surprise-1');
  assert.equal(slugify('Chrome & Paint'), 'chrome-paint');
  assert.equal(slugify('밤 하늘'), '밤-하늘');
  assert.equal(slugify('___'), 'work');
});

test('제목·재료·반응은 코드에서 읽는다', () => {
  assert.equal(readTitle('<title>Chrome &amp; Paint</title>', 'x'), 'Chrome & Paint');
  assert.equal(readTitle('<p>없음</p>', 'x'), 'x');
  assert.equal(readMedium(`c.getContext('webgl2', {})`), 'WebGL');
  assert.equal(readMedium(`c.getContext("2d")`), 'Canvas');
  assert.equal(readMedium('<svg viewBox="0 0 1 1">'), 'SVG');
  assert.equal(readReactive(`addEventListener('pointermove', f)`), true);
  assert.equal(readReactive('<p>'), false);
});

test('최근에 올린 작품이 앞, 같은 때면 notes.json 순서, 그다음 이름', () => {
  const dir = folder({ 'a.html': page('A'), 'b.html': page('B'), 'c.html': page('C'), 'd.html': page('D'), 'notes.json': '{"c":{},"b":{}}', 'readme.txt': '무시' });
  const added = f => (path.basename(f) === 'd.html' ? 200 : 100);
  assert.deepEqual(listWorks({ dir, added }).map(w => w.id), ['d', 'c', 'b', 'a']);
});

test('주소가 겹치면 번호가 붙는다', () => {
  const dir = folder({ 'a b.html': page('1'), 'a-b.html': page('2') });
  assert.equal(new Set(listWorks({ dir, added: () => 1 }).map(w => w.id)).size, 2);
});

test('notes.json 이 없어도 되고, 깨졌으면 어디를 볼지 알려준다', () => {
  assert.deepEqual(readNotes('/없는/파일'), {});
  const dir = folder({ 'notes.json': '{"a": }' });
  assert.throws(() => readNotes(path.join(dir, 'notes.json')), /notes\.json/);
});

test('설명만 고치면 다시 찍지 않고, 코드나 촬영 설정이 바뀌면 다시 찍는다', () => {
  assert.equal(captureKey('x', undefined), captureKey('x', undefined));
  assert.notEqual(captureKey('x'), captureKey('y'));
  assert.notEqual(captureKey('x'), captureKey('x', { seconds: 8 }));
});

test('격자: 몇 개든 빠짐없이 걸리고, 넷 이상이면 마지막 줄에 하나만 남지 않는다', () => {
  for (let n = 1; n <= 60; n++) {
    const r = rows(n);
    assert.equal(r.reduce((a, b) => a + b, 0), n, `${n}개`);
    if (n > 1) assert.ok(r.every(k => k === 2 || k === 3), `${n}개: ${r}`);
  }
});

test('미리보기가 없는 작품도 페이지에 나오고, 제목의 특수 문자는 안전하게 들어간다', () => {
  const dir = folder({ 'x.html': page('&lt;script&gt;alert(1)&lt;/script&gt;') });
  const works = listWorks({ dir, added: () => 1 }).map(w => toData(w, null));
  const template = fs.readFileSync(new URL('../site/template.html', import.meta.url), 'utf8');
  const out = render(template, works, { root: './', site: 'https://e.x/v/' });
  assert.ok(!out.includes('<script>alert'));
  assert.ok(out.includes('class="blank"'));
  assert.ok(!/\{\{\w+\}\}/.test(out));
});

test('작품마다 공유용 제목과 그림이 다르다', () => {
  const dir = folder({ 'p.html': page('Pearl'), 'q.html': page('Quick') });
  const works = listWorks({ dir, added: () => 1 }).map(w => toData(w, { seconds: 16, loop: 8, line: '' }));
  const template = fs.readFileSync(new URL('../site/template.html', import.meta.url), 'utf8');
  const out = render(template, works, { root: '../', open: works[1], site: 'https://e.x/v/' });
  assert.ok(out.includes('<title>Quick | AI can do art too.</title>'));
  assert.ok(out.includes('content="https://e.x/v/_/previews/q.jpg'));
  assert.ok(out.includes('data-open="q"'));
});

test('작품을 지우고 설명이 남아 있어도 멈추지 않고 이름만 알려 준다', () => {
  const dir = folder({ 'p.html': page('Pearl'), 'notes.json': JSON.stringify({ gone: { ko: '없어진 작품' }, p: { ko: '진주' } }) });
  const works = listWorks({ dir, added: () => 1 });
  assert.deepEqual(works.map(w => w.id), ['p']);
  assert.deepEqual(strayNotes(readNotes(path.join(dir, 'notes.json')), works), ['gone']);
});

test('재료 표시는 notes.json 에 적으면 그대로 나온다 (커서를 쓰는 코드가 있어도 "손에 반응"이 붙지 않는다)', () => {
  const dir = folder({ 'film.html': page('Film', `<script>c.getContext('webgl2');addEventListener('pointermove',f)</script>`), 'notes.json': '{"film":{"medium":"Blender, WebGL"}}' });
  const [w] = listWorks({ dir, added: () => 1 }).map(w => toData(w, null));
  assert.deepEqual(w.medium, { ko: 'Blender, WebGL', en: 'Blender, WebGL' });
});
