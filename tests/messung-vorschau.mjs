// How long one render of the preview blocks the page: the measurement behind
// the pause and the size of story 7.6 (the preview follows typing), as a
// script, so that a later build can be measured alike.
//
//   node tests/messung-vorschau.mjs                    # dist/dokufix.html
//   node tests/messung-vorschau.mjs --file <file>      # any other built file
//   node tests/messung-vorschau.mjs --rounds 5         # renders per document (default 3)
//
// Chromium from /usr/bin/chromium (CHROMIUM overrides it), the libraries
// served from tests/.cdn/ as in the browser runs (tests/cdn.mjs), a window of
// 1 440 × 900. Measured, each `rounds` times after one render to warm up:
// the demo text of the file; the three large documents of the repo,
// src/README.md, tests/referenz.md (with its BPMN) and
// docs/analyse-mermaid-im-bpmn-code.md; and generated sizes, the first n
// characters of src/README.md. tests/referenz.md is rendered once more in a
// page without Worker, where the BPMN layout runs on the page. A render is
// timed from the click on "Aktualisieren" to the rebuilt rail (its total),
// and the longest task on the main thread in that time (PerformanceObserver
// "longtask": tasks of 50 ms and more, 0 for none) is what blocks the page.
//
// Chosen from that, and printed: the size, a whole number of characters,
// where the longest task of a generated size passes LIMIT ms (interpolated
// between the two sizes measured around it, rounded down to 10 000); the
// pause, the smallest value of at least 300 ms with which the pause and the
// demo text's render stay under 1 s after the last key: 300 ms where that fits.
// src/README.md, "Measurements", records them; render.js holds them.
// Exit 0 unless the page does not come up.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { prepareLibraries } from './cdn.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const args = process.argv.slice(2);
const arg = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
const file = path.resolve(arg('--file', path.join(root, 'dist/dokufix.html')));
const rounds = Number(arg('--rounds', 3));
const LIMIT = 100, BUDGET = 1000, MIN_PAUSE = 300;
const SIZES = [25000, 50000, 75000, 100000, 150000, 200000, 300000, 400000];
const readme = fs.readFileSync(path.join(root, 'src/README.md'), 'utf8');
const DOCS = [
  ['src/README.md', readme],
  ['tests/referenz.md', fs.readFileSync(path.join(root, 'tests/referenz.md'), 'utf8')],
  ['docs/analyse-mermaid-im-bpmn-code.md', fs.readFileSync(path.join(root, 'docs/analyse-mermaid-im-bpmn-code.md'), 'utf8')],
];

const median = xs => { const s = xs.slice().sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
const ms = x => Math.round(x) + ' ms';

// One render of text, set without `input` (no timer), timed in the page.
const renderOnce = (page, text) => page.evaluate(t => new Promise(resolve => {
  const source = document.getElementById('source'), rail = document.getElementById('dokufix-rail');
  if (t !== null) source.value = t;
  let longest = 0;
  const tasks = new PerformanceObserver(list => { for (const e of list.getEntries()) longest = Math.max(longest, e.duration); });
  tasks.observe({ type: 'longtask' });
  const marker = document.createElement('i');
  marker.id = 'messung-render-pending';
  rail.appendChild(marker);
  const start = performance.now();
  // The new text stands in the preview at the first frame after its content was replaced.
  let shown = null;
  const replaced = new MutationObserver(() => {
    replaced.disconnect();
    requestAnimationFrame(() => { shown = performance.now() - start; });
  });
  replaced.observe(document.getElementById('preview'), { childList: true });
  const seen = new MutationObserver(() => {
    if (document.getElementById('messung-render-pending')) return;
    const total = performance.now() - start;
    seen.disconnect();
    // The longtask entry comes after its task.
    setTimeout(() => { tasks.disconnect(); resolve({ total, shown: shown ?? total, task: longest }); }, 100);
  });
  seen.observe(rail, { childList: true, subtree: true });
  document.getElementById('render-btn').click();
}), text);

async function measure(page, text){
  await renderOnce(page, text);
  const runs = [];
  for (let r = 0; r < rounds; r++) runs.push(await renderOnce(page, null));
  return { total: median(runs.map(x => x.total)), shown: median(runs.map(x => x.shown)), task: median(runs.map(x => x.task)) };
}

async function openPage(browser, libraries, withoutWorker){
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'de-DE' });
  await libraries.serve(context);
  if (withoutWorker) await context.addInitScript(() => { delete window.Worker; });
  const page = await context.newPage();
  await page.goto(pathToFileURL(file).href);
  await page.waitForFunction(() => !!document.querySelector('#dokufix-rail.has-items'), null, { timeout: 90000 });
  await page.evaluate(() => document.getElementById('edit-btn').click());
  return { context, page };
}

const libraries = await prepareLibraries(file);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' });
try {
  const { context, page } = await openPage(browser, libraries, false);
  const demoText = await page.evaluate(() => document.getElementById('source').value);
  console.log('file: ' + path.relative(process.cwd(), file) + ', Chromium, ' + rounds + ' renders per document, median');
  const line = (name, length, m) => console.log(name + ' (' + length + ' characters): text shown after ' + ms(m.shown) + ', ' + ms(m.total) + ' in all, longest task ' + ms(m.task));
  const demo = await measure(page, demoText);
  line('demo text', demoText.length, demo);
  for (const [name, text] of DOCS) line(name, text.length, await measure(page, text));
  const sized = [];
  for (const size of SIZES){
    const m = await measure(page, readme.slice(0, size));
    sized.push({ size, ...m });
    line('src/README.md, the first ' + size, size, m);
  }
  await context.close();
  const without = await openPage(browser, libraries, true);
  line('tests/referenz.md, without Worker', DOCS[1][1].length, await measure(without.page, DOCS[1][1]));
  await without.context.close();

  const over = sized.findIndex(s => s.task > LIMIT);
  let size;
  if (over < 0) size = SIZES[SIZES.length - 1];
  else if (over === 0) size = SIZES[0];
  else {
    const a = sized[over - 1], b = sized[over];
    size = a.size + (b.size - a.size) * (LIMIT - a.task) / (b.task - a.task);
  }
  size = Math.max(10000, Math.floor(size / 10000) * 10000);
  // The smallest pause allowed is the one chosen, where it fits at all. The
  // render counts until the typed text stands in the preview; diagrams may
  // follow later (the total).
  const fits = MIN_PAUSE + demo.shown < BUDGET;
  console.log('\nsize: ' + size + ' characters (longest task over ' + LIMIT + ' ms ' + (over < 0 ? 'at no size measured' : 'from ' + SIZES[over]) + ')');
  console.log('pause: ' + (fits ? MIN_PAUSE + ' ms (the demo text\'s typed text stands ' + ms(MIN_PAUSE + demo.shown) + ' after the last key, its render ends after ' + ms(MIN_PAUSE + demo.total) + ')'
    : 'none of at least ' + MIN_PAUSE + ' ms fits: the demo text\'s text alone takes ' + ms(demo.shown)));
} finally {
  await browser.close();
}
