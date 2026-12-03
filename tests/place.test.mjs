// The pairing of source and preview by headings (story 7.6), run in Node:
// sourceHeadings() of src/app/frontmatter.js, the source side, and
// sectionAt() and the mark of src/app/place.js. place.js looks up its
// elements when it loads, so a linkedom page stands in for the editor's. The
// preview's markup is what marked emits for the Markdown beside it, with the
// passes' classes where they matter (a callout, the footnotes).
//
//   npm test          (node --test tests/*.test.mjs)

import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { sourceHeadings } from '../src/app/frontmatter.js';

const { document } = parseHTML('<!DOCTYPE html><html><body>' +
  '<textarea id="source"></textarea><span id="preview-state">aktuell</span>' +
  '<button id="follow-btn" aria-checked="false"></button><article id="preview"></article></body></html>');
globalThis.document = document;
const { sectionAt, noteRender, setCurrent, markSection, removeMark, MARK_CLASS } = await import('../src/app/place.js');

const texts = source => sourceHeadings(source).map(h => h.text);
const at = (source, h) => source.slice(h.offset, source.indexOf('\n', h.offset));

test('the ATX headings of the source, in order, each at the start of its line', () => {
  const source = '# Eins\n\nText.\n\n## Zwei\n\n### Drei ###\n';
  assert.deepEqual(texts(source), ['Eins', 'Zwei', 'Drei ###']);
  for (const h of sourceHeadings(source)) assert.ok(at(source, h).startsWith('#'), at(source, h));
});

test('a line in a fence is no heading, nor is front matter or a part\'s header', () => {
  const source = '---\ntitle: Kopf\n---\n# Eins\n\n```\n# kein Titel\n```\n\n~~~md\n## auch nicht\n~~~\n\n---part\ntitle: Teil\n---\n\n## Zwei\n';
  assert.deepEqual(texts(source), ['Eins', 'Zwei']);
  assert.equal(at(source, sourceHeadings(source)[1]), '## Zwei');
});

test('a heading in a callout, an indented one and one without a space do not count, as the preview does not count them', () => {
  const source = '# Eins\n\n> [!NOTE]\n> ### Im Hinweis\n\n[^a]: Fußnote\n\n    # eingerückt\n\n#kein\n\n## Zwei\n';
  assert.deepEqual(texts(source), ['Eins', 'Zwei']);
});

test('offsets hold in a source with CRLF line ends', () => {
  const source = '# Eins\r\n\r\nText.\r\n## Zwei\r\n';
  const [a, b] = sourceHeadings(source);
  assert.equal(a.offset, 0);
  assert.equal(source.slice(b.offset, b.offset + 7), '## Zwei');
  assert.equal(b.text, 'Zwei');
});

test('sectionAt: the last heading at or before the offset, -1 above the first', () => {
  const hs = [{ offset: 10 }, { offset: 40 }, { offset: 90 }];
  assert.equal(sectionAt(hs, 0), -1);
  assert.equal(sectionAt(hs, 9), -1);
  assert.equal(sectionAt(hs, 10), 0);
  assert.equal(sectionAt(hs, 89), 1);
  assert.equal(sectionAt(hs, 500), 2);
  assert.equal(sectionAt([], 5), -1);
});

const source = document.getElementById('source'), preview = document.getElementById('preview');
const marked = () => Array.from(preview.querySelectorAll('.' + MARK_CLASS), h => h.id);
function show(markdown, html, cursor){
  source.value = markdown;
  source.selectionStart = cursor;
  preview.innerHTML = html;
  noteRender(markdown, true);
  markSection();
}

test('the mark: on the preview heading of the cursor\'s section, none above the first, none in an export', () => {
  const md = 'Vorweg.\n\n# Eins\n\n> [!NOTE]\n> ### Im Hinweis\n\n## Zwei\n\nText[^a].\n\n[^a]: Fußnote\n';
  const html = '<p>Vorweg.</p><h1 id="eins">Eins</h1><div class="dokufix-callout"><h3>Im Hinweis</h3></div><h2 id="zwei">Zwei</h2><p>Text</p>' +
    '<section class="footnotes"><h2 id="footnote-label">Fußnoten</h2></section>';
  show(md, html, md.indexOf('Text'));
  assert.deepEqual(marked(), ['zwei']);
  show(md, html, md.indexOf('# Eins') + 3);
  assert.deepEqual(marked(), ['eins']);
  show(md, html, 0);
  assert.deepEqual(marked(), []);
  show(md, html, md.length);
  assert.deepEqual(marked(), ['zwei']);
  removeMark(preview);
  assert.deepEqual(marked(), []);
});

test('a count mismatch couples nothing: a setext heading, raw HTML, a heading in a list item; nor do counts that match by chance', () => {
  for (const [md, html] of [
    ['# Eins\n\nZwei\n----\n\n<div>\n# Drei\n</div>\n', '<h1 id="eins">Eins</h1><h2 id="zwei">Zwei</h2><div># Drei</div>'],
    ['# Eins\n\nZwei\n----\n', '<h1 id="eins">Eins</h1><h2 id="zwei">Zwei</h2>'],
    ['# Eins\n\n<h2>Roh</h2>\n', '<h1 id="eins">Eins</h1><h2 id="roh">Roh</h2>'],
    ['# Eins\n\n- # Liste\n', '<h1 id="eins">Eins</h1><ul><li><h1 id="liste">Liste</h1></li></ul>'],
  ]){
    show(md, html, md.length);
    assert.deepEqual(marked(), [], md);
  }
});

test('while the preview is not current the mark stays where it is', () => {
  const md = '# Eins\n\n## Zwei\n';
  show(md, '<h1 id="eins">Eins</h1><h2 id="zwei">Zwei</h2>', md.length);
  assert.deepEqual(marked(), ['zwei']);
  setCurrent(false);
  source.selectionStart = 0;
  markSection();
  assert.deepEqual(marked(), ['zwei']);
  assert.equal(document.getElementById('preview-state').textContent, 'nicht aktuell');
  setCurrent(true);
});

test('a heading\'s Markdown does not part the pair: a link, a footnote reference, closing hashes', () => {
  const md = '# Mit [Link](https://example.org)[^a]\n\n## Code `x` ##\n\n[^a]: Fußnote\n';
  show(md, '<h1 id="mit-link">Mit <a href="https://example.org">Link</a><sup><a data-footnote-ref href="#fn-a">1</a></sup></h1><h2 id="code-x">Code <code>x</code></h2>', md.length);
  assert.deepEqual(marked(), ['code-x']);
});
