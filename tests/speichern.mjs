// Save round trip for dist/dokufix.html: does a file saved as "Mit Editor" hold
// its document, and does a file saved from that file hold its own?
//
//   node tests/speichern.mjs
//
// Options
//   --file <file>      the file under test (default: ../dist/dokufix.html)
//   --browser <name>   chromium | firefox | all (default: all)
//   --out <dir>        where the saved files go (default: out/speichern, emptied first)
//
// Why this exists. "Mit Editor" writes the page into a new file, and the new
// file has to carry the document. The PoC did that by rewriting the text of its
// own script between comment marks. A build that minifies the script removes
// the marks, and the saved file then opened without an error and showed the
// demo text instead of the document. Now the document lives in a data block of
// the page (#dokufix-source), the demo text of the built file in another
// (#dokufix-demo, which a save leaves out, story 7.5), and nothing reads or
// rewrites script text. This run is what notices if that breaks again:
// no screenshot would.
//
// What it does, per browser, every opening in a browser context of its own, so
// with fresh storage — the saved file must work from what is in it, not from
// what IndexedDB remembers. One browser process per browser; the libraries
// the page loads from jsDelivr are served to every context from tests/.cdn/
// (tests/cdn.mjs):
//
//   1. open the file under test          the editor holds the demo text; "Mehr"
//                                        lists "Neues Dokument", the numbering,
//                                        "Beispiel laden" (story 7.5)
//      "Neues Dokument"                  empty, the hint in the preview, Ctrl+Z
//                                        gives the demo text back
//      "Neues Dokument", "Beispiel laden" the demo text, its images shown;
//                                        Ctrl+Z gives the empty text back
//      type document A, save             → generation 1
//   2. open generation 1                 the editor holds A, version v1, clean
//      type document B, save             → generation 2
//   3. open generation 2                 the editor holds B, version v2; the
//                                        footer of nur-lesen names v2, after
//                                        typing with unsaved changes; "Mehr"
//                                        has no "Beispiel laden"; "Neues
//                                        Dokument" empties it, the hint without
//                                        "Beispiel laden", Ctrl+Z gives B back;
//                                        neither generation carries an image,
//                                        as A and B name none
//      the file under test opened anew:  each variant shows a panel per part,
//      the demo text, a document of two  the image and the footnote; the four
//      parts, in the three read-only     are named <title>-nur-lesen|-schlank|
//      exports and "Mit Editor"          -kompakt|-editor.dokufix.html
//  3b. generation 1 with a demo block {"gz": …}, shaped as a file saved before
//      story 7.5 but running this script (a real pre-7.5 file runs its own old
//      save and keeps its block): it opens with A, no "Beispiel laden"; saved,
//      no demo block, the built file apart from the listed differences, opens with A
//  3c. "Neues Dokument" in the file under test, saved: compared with the built
//      file; it opens empty, in read mode with only the read-mode hint, in edit
//      mode the hint without "Beispiel laden"; its nur-lesen carries no hint
//   4. build a copy of src/ whose demo text contains </script>, <!-- and the
//      like, open it                     the editor holds that text unchanged
//  4b. one storage, one browser context: a draft of generation 1, then
//      generation 2 opened: it asks before it drops the draft, cancelled it
//      keeps it, confirmed it shows its own document; two tabs
//      of generation 2, the first writes v3, the second types after it and
//      is told; a third tab opens with v3
//  4c. the first save of the file under test cancelled at the version
//      description; reloaded, the editor holds the draft
//  4d. every write into "docs" aborted after its request succeeded, as a full
//      quota does at commit; the version mark warns
//  4e. generation 1 with another document at v1, as a pull brings it, after
//      v2 was made in the browser: with text typed after v2 the opening asks,
//      without it shows the file's document; v2 stays either way; the file
//      not changed opens with the draft, and so does it after a save of v2
//      elsewhere; a record without fileSource as before
//  4f. the page's dialog for the description (story 7.3): Ctrl+S in edit mode
//      opens it, a second Ctrl+S and a held one do nothing more, Enter on the
//      empty field saves without a description, Ctrl+S without changes saves
//      at once; "Neue Version festschreiben" opens it with its own texts,
//      Escape commits nothing, the built texts come back; in read mode with
//      the search open it lies over it and Escape closes it alone; the file
//      saved from there is the built one
//  4g. the state line and the line over a draft (story 7.4): a draft of
//      generation 1 opened again shows in read mode with the line, its button
//      shows the file's document and keeps the draft, a reload, "Editor ↩"
//      and Escape return to it, Ctrl+S saves it and the line goes
//  4h. the preview's head (story 7.6): "Mitscrollen" switched off, a heading
//      of the preview clicked, so it is marked, a key typed and Ctrl+S at
//      once, the page's clock paused so the scheduled render cannot end
//      first, while the head says "nicht aktuell", before and after: the
//      saved file is the built file apart from the listed differences
//
// It also reads the saved files as text: #dokufix-history parses and holds the
// version description as typed, #dokufix-source holds {"gz": …} that unpacks to
// the document, there is no #dokufix-demo, and the script is the one of the
// file under test, byte for byte, in both generations.
//
// And it compares each saved file with the file under test as a whole. A save
// clones the running page, so whatever the page gained while it ran can end up
// in the file: an element a library appended, a text a state left behind. A
// saved file is the browser's serialisation of that clone, so its text is not
// the built file's even when nothing leaked (hidden becomes hidden="", the line
// breaks around <html> and </body> move). So both files are opened with scripts
// switched off and read back from the DOM, which gives two texts in the same
// form. They must be equal apart from the differences in ALLOWED, each of which
// is listed there with its reason. Anything else fails the run and is shown.
// As a control the run adds one element to a copy of the first generation and
// expects the comparison to report it.
//
// Before the second save the run switches heading numbering on. It travels
// with a saved file, which is one of the allowed differences, and the second
// generation has to open numbered.
//
// Six more saves visit states of the page that leave marks on its own
// elements, and each saved file is compared with the built file the same way:
//
//   5. a narrow window, saved with the hamburger panel open (the download menu
//      sits inside that panel)
//   6. IndexedDB unavailable, so the storage banner is shown with its reason
//      and the version mark carries its warning. The run takes IndexedDB away
//      with an init script, before the page's script runs; the product has no
//      switch for it
//      After the save: the banner lies over the "Editor" button, its close
//      button hides it, and the "Editor" button can then be clicked
//   7. the view of the link "Lizenzhinweise" open, in read mode and in
//      the toolbar. Both elements are made by the script and marked transient,
//      so the saved file has neither; opened, it makes them again, closed
//   8. the search panel open in read mode, with a term and its results, the
//      term a label of a Mermaid diagram holds as well (story 17). The
//      panel is made by the script and marked transient, so the saved file
//      has none; opened, it makes it again, closed and empty. Its hits are
//      highlighted in the preview (epic 5, story 5): the saved file is
//      compared as every other. `nur-lesen`, `schlank` and `kompakt` written
//      from the page with the panel open are byte for byte the files written
//      after it is closed, the clock of the page standing still so that their
//      export time is one. That shows the open panel changes nothing of what
//      an export writes; it does not show that the highlight stays out of the
//      document, because a read-only download renders the preview anew before
//      it clones it, and the clone of the preview is emptied, so the ranges
//      are over replaced nodes when the file is written. That the highlight
//      leaves the document's DOM as it is, tests/vergleich.mjs checks, with
//      the panel open ("DOM unchanged"). The document's code block has its
//      copy button (story 5.19), transient: neither the saved file nor an
//      export holds it
//   9. the large view of a BPMN diagram open in read mode, at "150 %", its
//      live viewer running (story 2.11), the lightbox of the bpmn.io logo open
//      in <body> and a drag going on, so the cursor class of bpmn-js is on
//      <body>: the saved file is the built file apart from the listed
//      differences, as every saved file is. The controls are document
//      content, and only their checked properties are set, never the
//      attributes; opened, the saved file shows the diagram closed, at
//      "Einpassen", no viewer, and the page scrolls. Each diagram has the
//      line of its downloads (story 2.10) with the picture button, which is
//      transient; opened, the saved file shows one again below each
//  10. the metadata panel opened by a click on its result in the search
//      (epic 5, story 8), which sets its `open`: the saved file is compared
//      as every other and opens with the panel closed, since "Mit Editor"
//      saves from the source; `nur-lesen`, `schlank` and `kompakt` written
//      after such a click are byte for byte the files written with the panel
//      and the search closed, since an export renders the document anew
//
//  11. a file the script for language models writes (skill/dokufix/dokufix.py,
//      epic 3, story 1): Markdown with CRLF, a lone CR, </script>, <!-- and
//      umlauts, injected into the built file; opened, the editor holds it with
//      LF and the preview shows it, "Mehr" offers no "Beispiel laden"; saved
//      "Mit Editor" without a change, with no demo block, `extract` of both
//      files gives the LF text. Then injected into a copy
//      of generation 2 (story 3.8), given an image the blank does not hold, a
//      document that shows it: it opens with that document, v2, both versions and the image,
//      its history and assets byte for byte as they were. Then a Markdown
//      that names a PNG beside it three ways, inline, by reference and in an
//      <img> (story 3.9): opened, the image shows, and
//      in its nur-lesen export too, its bytes unchanged. Story 3.11: the
//      Markdown of the demo text's nur-lesen, changed, injected into its file
//      with editor: opened, panels, image and history are kept; the Markdown
//      of the PNG's nur-lesen and kompakt, injected into a new file with
//      --images-from the export: opened, it shows the image
//
// A and B contain what could break a block or a replacement: </script>, <!--,
// backticks, ${…}, $&, backslashes, quotes, non-ASCII. B ends without a newline.
// The version description contains "<!-- <script>" and "</script>".
//
// Exit code 1 when anything fails, and when the page asked for a library the
// file under test does not pin. The page is used the way an author uses it,
// through its buttons; the run waits on the DOM as tests/vergleich.mjs does.

import { chromium, firefox } from 'playwright-core';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { prepareLibraries, librariesLine } from './cdn.mjs';

// The body kompakt packs into its data block #p, gzip in base64, unpacked;
// null for a file without one.
const kompaktBody = text => {
  const m = /<script type="text\/plain" id="p">([^<]*)<\/script>/.exec(text);
  return m ? zlib.gunzipSync(Buffer.from(m[1].trim(), 'base64')).toString('utf8') : null;
};

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');

// ---------- arguments ----------
function parseArgs(argv){
  const a = { browser: 'all', file: path.join(root, 'dist/dokufix.html'), out: path.join(here, 'out/speichern') };
  for (let i = 0; i < argv.length; i++){
    const k = argv[i];
    if (['--file', '--browser', '--out'].includes(k)){
      if (argv[i + 1] === undefined) throw new Error(k + ' needs a value');
      a[k.slice(2)] = argv[++i];
    }
    else throw new Error('unknown argument: ' + k);
  }
  if (!['chromium', 'firefox', 'all'].includes(a.browser)) throw new Error('--browser must be chromium, firefox or all');
  a.file = path.resolve(a.file);
  a.out = path.resolve(a.out);
  if (!fs.existsSync(a.file)) throw new Error('file under test not found: ' + a.file);
  return a;
}

// ---------- browsers ----------
function findFirefox(){
  if (process.env.FIREFOX) return process.env.FIREFOX;
  const cache = path.join(os.homedir(), '.cache', 'ms-playwright');
  const dirs = fs.existsSync(cache)
    ? fs.readdirSync(cache).filter(d => /^firefox-\d+$/.test(d)).sort((x, y) => Number(y.split('-')[1]) - Number(x.split('-')[1]))
    : [];
  for (const d of dirs){
    const exe = path.join(cache, d, 'firefox', 'firefox');
    if (fs.existsSync(exe)) return exe;
  }
  throw new Error('No Firefox found. Set FIREFOX=/path/to/firefox or install the Playwright build.');
}
const BROWSERS = {
  chromium: () => chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' }),
  firefox:  () => firefox.launch({ executablePath: findFirefox() }),
};

// ---------- the documents ----------
const TRICKY = [
  'Umlaute und Zeichen: ä ö ü ß — „Anführung“ 🚧',
  'Ein `</script>`, ein `<!--`, ein `<script>` und ein `-->` im Text.',
  'Muster, die ein Ersetzen umschreiben würde: $& $1 $` $\' und ${quelle}.',
  'Rückstriche: \\n \\u003c \\\\ und Anführungen: \'einfach\' "doppelt".',
].join('\n\n');
const body = name => [
  '## Eins', 'Erster Abschnitt von ' + name + '.[^a]',
  '## Zwei', '```js\nconst s = `</script><!-- <script> ${x}`;\n```',
  '## Drei', '| a | b |\n|---|---|\n| 1 | 2 |',
  '## Vier', TRICKY,
  '[^a]: Fußnote von ' + name + '.',
].join('\n\n');
const DOC_A = '# Dokument A\n\n' + body('A') + '\n';
const DOC_B = '---\ntitle: Dokument B\nversion: 2\n---\n\n# Dokument B\n\nEin Absatz, den A nicht hat.\n\n' + body('B'); // no final newline
// The version description typed into every save. It goes into #dokufix-history
// as it is. "<!--" followed by "<script" is what makes a script element run on
// past its "</script>": written unescaped, the history block would swallow the
// demo block behind it, and the file would open as v0 with no demo text.
const DESCRIPTION = 'Stand aus speichern.mjs <!-- <script> und </script>';
// A BPMN diagram with coordinates, for step 9: its large view starts the live viewer (story 2.11).
const BPMN_XML = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" id="Definitionen" targetNamespace="http://example.org/dokufix">',
  '  <bpmn:process id="Prozess" isExecutable="false">',
  '    <bpmn:startEvent id="Start" name="Los"/>',
  '    <bpmn:task id="Tun" name="Etwas tun"/>',
  '    <bpmn:endEvent id="Ende" name="Fertig"/>',
  '    <bpmn:sequenceFlow id="F1" sourceRef="Start" targetRef="Tun"/>',
  '    <bpmn:sequenceFlow id="F2" sourceRef="Tun" targetRef="Ende"/>',
  '  </bpmn:process>',
  '  <bpmndi:BPMNDiagram id="Diagramm">',
  '    <bpmndi:BPMNPlane id="Ebene" bpmnElement="Prozess">',
  '      <bpmndi:BPMNShape id="Start_di" bpmnElement="Start"><dc:Bounds x="32" y="32" width="36" height="36"/></bpmndi:BPMNShape>',
  '      <bpmndi:BPMNShape id="Tun_di" bpmnElement="Tun"><dc:Bounds x="120" y="10" width="100" height="80"/></bpmndi:BPMNShape>',
  '      <bpmndi:BPMNShape id="Ende_di" bpmnElement="Ende"><dc:Bounds x="272" y="32" width="36" height="36"/></bpmndi:BPMNShape>',
  '      <bpmndi:BPMNEdge id="F1_di" bpmnElement="F1"><di:waypoint x="68" y="50"/><di:waypoint x="120" y="50"/></bpmndi:BPMNEdge>',
  '      <bpmndi:BPMNEdge id="F2_di" bpmnElement="F2"><di:waypoint x="220" y="50"/><di:waypoint x="272" y="50"/></bpmndi:BPMNEdge>',
  '    </bpmndi:BPMNPlane>',
  '  </bpmndi:BPMNDiagram>',
  '</bpmn:definitions>',
].join('\n');
// For step 11: Markdown the script injects, with CRLF, a lone CR, markup and
// umlauts, and no final newline; the editor holds it with LF.
const SKRIPT = path.join(root, 'skill/dokufix/dokufix.py');
// Four headings below the title, RAIL_MIN_HEADINGS: open() waits for the rail.
const SKRIPT_DOC = '# Vom Skript\r\n\r\n## Erstens\r\n\r\nEin `</script>`, ein `<!--` und ein `<script>`.\r\r## Zweitens\r\n\r\n## Drittens\r\n\r\n## Viertens\r\n\r\nÄrger über Umlaute, ohne Zeilenende';
const SKRIPT_DOC_LF = SKRIPT_DOC.replace(/\r\n?/g, '\n');
const DEMO_EXTRA ='\n## Demo-Text mit Markup\n\nEin </script> ohne Rückstriche, ein <!-- und ein <script>, dazu $& und {{slot:app.js}}.\n';

// ---------- results ----------
const results = [];
const check = (scope, name, ok, detail) => results.push({ scope, name, ok: !!ok, detail: ok || detail === undefined ? '' : String(detail) });
// Where two texts first differ, short enough for one line.
function firstDifference(got, want){
  if (typeof got !== 'string') return 'got ' + JSON.stringify(got);
  let i = 0;
  while (i < got.length && i < want.length && got[i] === want[i]) i++;
  return 'lengths ' + got.length + ' and ' + want.length + ', first difference at ' + i + ': got ' +
    JSON.stringify(got.slice(i, i + 40)) + ', expected ' + JSON.stringify(want.slice(i, i + 40));
}
const same = (scope, name, got, want) => check(scope, name, got === want, got === want ? '' : firstDifference(got, want));
// The same for two long texts: with what stands in front of the difference,
// enough to see which element it is in.
function differenceInContext(got, want){
  let i = 0;
  while (i < got.length && i < want.length && got[i] === want[i]) i++;
  const from = Math.max(0, i - 120);
  return 'lengths ' + got.length + ' and ' + want.length + ', first difference at ' + i + ', after ' + JSON.stringify(got.slice(from, i)) +
    ': saved file has ' + JSON.stringify(got.slice(i, i + 160)) + ', built file has ' + JSON.stringify(want.slice(i, i + 160));
}

// ---------- the page, through its DOM ----------
// Opens a file in a context of its own and waits until init and the first
// render are done: the rail is the last thing a render builds.
// options: { viewport, initScript }, for the states of steps 5 and 6.
// With options.context, a further page in that context, so with its storage;
// with options.cancel, a confirmation or a prompt is cancelled instead of accepted;
// with options.empty, a file with an empty document: it waits for the hint, as it has no rail.
async function open(browser, file, options = {}){
  let context = options.context;
  if (!context){
    context = await browser.newContext({ locale: 'de-DE', timezoneId: 'Europe/Berlin', viewport: options.viewport || { width: 1400, height: 1000 }, acceptDownloads: true });
    await libraries.serve(context);
    if (options.initScript) await context.addInitScript(options.initScript);
  }
  const page = await context.newPage();
  const errors = [], dialogs = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  // The browser's dialogs: the draft asks for a confirmation. The version description is the page's own dialog (story 7.3),
  // answered by describeIfAsked().
  page.on('dialog', d => { dialogs.push(d.message()); return options.cancel && d.type() !== 'alert' ? d.dismiss() : d.accept(); });
  await page.goto(pathToFileURL(file).href);
  await page.waitForFunction(empty => !!document.querySelector(empty ? '#preview .empty-hint' : '#dokufix-rail.has-items'), !!options.empty, { timeout: 90000 });
  return { context, page, errors, dialogs };
}
// The images of selector once loaded: shown when they have a width and no missing-asset mark.
const shownImages = (page, selector) => page.evaluate(sel => Promise.all([...document.querySelectorAll(sel)].map(async img => {
  if (!img.complete) await new Promise(r => { img.onload = img.onerror = r; });
  return { missing: img.hasAttribute('data-missing-asset'), width: img.naturalWidth, title: img.title };
})), selector);
const allShown = images => images.length > 0 && images.every(i => !i.missing && i.width > 0);
const state = page => page.evaluate(() => ({
  source: document.getElementById('source').value,
  h1: (document.querySelector('#preview h1') || { textContent: '' }).textContent,
  version: document.getElementById('version-btn').textContent,
  dirty: document.getElementById('dirty-badge').textContent !== 'wie in der Datei',
  numbered: document.body.classList.contains('numbered'),
}));
// Presses a button that ends in a render, and waits for the render: a marker
// put into the rail is gone when the rail has been rebuilt.
async function pressAndWaitForRender(page, selector){
  await page.evaluate(() => {
    const marker = document.createElement('i');
    marker.id = 'speichern-render-pending';
    document.getElementById('dokufix-rail').appendChild(marker);
  });
  await page.click(selector);
  await page.waitForFunction(() => !document.getElementById('speichern-render-pending'), null, { timeout: 90000 });
}
// Types a document into the editor, renders it and saves it as "Mit Editor";
// with numbering, heading numbering is switched on before the save.
async function editAndSave(page, text, file, numbering = false){
  if (await page.evaluate(() => document.body.classList.contains('mode-view'))) await page.click('#edit-btn');
  await page.fill('#source', text);
  await pressAndWaitForRender(page, '#render-btn');
  if (numbering){ await page.click('#more-btn'); await page.click('#numbering-btn'); }
  await saveWithEditor(page, file);
}
// "Mehr" in edit mode (story 7.5): which of its items are visible; the menu is closed again.
async function moreItems(page){
  if (await page.evaluate(() => document.body.classList.contains('mode-view'))) await page.click('#edit-btn');
  await page.click('#more-btn');
  const ids = await page.evaluate(() => [...document.querySelectorAll('#more-wrap .menu button')].filter(b => b.offsetParent !== null).map(b => b.id));
  await page.keyboard.press('Escape');
  return ids;
}
// Clicks an item of "Mehr", "Neues Dokument" (#new-btn) or "Beispiel laden" (#sample-btn), and waits for the render.
async function moreItem(page, selector){
  if (await page.evaluate(() => document.body.classList.contains('mode-view'))) await page.click('#edit-btn');
  await page.click('#more-btn');
  await pressAndWaitForRender(page, selector);
}
// Ctrl+Z in the source, the browser's undo.
async function undo(page){
  await page.focus('#source');
  await page.keyboard.press('Control+z');
}
// The hint of an empty editor in the preview (story 7.5): its visible paragraphs, and whether the preview holds anything else.
const hintOf = page => page.evaluate(() => ({
  hint: [...document.querySelectorAll('#preview > p.empty-hint[data-dokufix-transient]')].filter(p => p.getClientRects().length).map(p => p.textContent),
  alone: [...document.getElementById('preview').children].every(el => el.classList.contains('empty-hint')),
}));
// kind: 'sample' and 'plain' in edit mode, with and without the line on "Beispiel laden"; 'read' in read mode.
const HINT_COUNT = { sample: 2, plain: 1, read: 1 };
const hintIs = (h, kind) => h.alone && h.hint.length === HINT_COUNT[kind] &&
  (kind === 'read' ? h.hint[0].startsWith('Dieses Dokument ist leer.') : h.hint[0].startsWith('Hier erscheint die Vorschau.') && (kind === 'plain' || h.hint[1].includes('„Beispiel laden“')));

// Answers the page's dialog for a version description, if it is open: types
// text and presses key, Enter to save or Escape to cancel. Whether it was open.
async function describeIfAsked(page, text = DESCRIPTION, key = 'Enter'){
  if (!await page.evaluate(() => document.getElementById('save-dialog').open)) return false;
  await page.fill('#save-description', text);
  await page.press('#save-description', key);
  return true;
}
// Saves the page as "Mit Editor" into file; gives the name the browser suggests.
async function saveWithEditor(page, file){
  if (await page.evaluate(() => document.body.classList.contains('mode-view'))) await page.click('#edit-btn');
  await page.click('#download-btn');
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 60000 }),
    page.click('.menu button[data-download="full"]').then(() => describeIfAsked(page)),
  ]);
  await download.saveAs(file);
  await page.waitForFunction(() => !document.querySelector('button[data-download]:disabled'));
  return download.suggestedFilename();
}
// Downloads a read-only export, kind readonly-open (nur-lesen), readonly-slim or readonly-compact, into file; gives the name the browser suggests.
async function exportReadonly(page, kind, file){
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 60000 }),
    page.evaluate(k => document.querySelector('.menu button[data-download="' + k + '"]').click(), kind),
  ]);
  await download.saveAs(file);
  await page.waitForFunction(() => !document.querySelector('button[data-download]:disabled'));
  return download.suggestedFilename();
}
// Downloads nur-lesen into file and gives the text of its footer.
async function exportFooter(page, file){
  await exportReadonly(page, 'readonly-open', file);
  const m = fs.readFileSync(file, 'utf8').match(/<footer class="dokufix-meta"><p>([\s\S]*?)<\/p><\/footer>/);
  return m ? m[1] : '';
}

// ---------- a saved file, as text ----------
function dataBlock(html, id){
  const m = html.match(new RegExp('<script type="application/json" id="' + id + '">([\\s\\S]*?)</script>'));
  return m ? m[1] : null;
}
// The text a block holds, and whether it holds it gzipped.
function blockText(html, id){
  const raw = dataBlock(html, id);
  if (raw === null) return { found: false };
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed.gz === 'string') return { found: true, gz: true, text: zlib.gunzipSync(Buffer.from(parsed.gz, 'base64')).toString('utf8') };
    return { found: true, gz: false, text: parsed.text };
  } catch (e){ return { found: true, error: String(e) }; }
}
// The page's own script: from the first <script> without attributes (the data
// blocks and the libraries before it all carry some) to the last </script> of
// the file. Not "the last <script>": the script itself contains that text, in
// the templates of the read-only exports.
function appScript(html){
  const start = html.indexOf('<script>'), end = html.lastIndexOf('</script>');
  return start < 0 || end < start ? null : html.slice(start + '<script>'.length, end);
}
// ---------- a saved file, as the browser reads it ----------
// What a saved file may differ in from the built file, and why. Each entry
// names elements and what is set to the same value in both files before they
// are compared. Nothing is on this list without a reason: a difference that
// is not here is a leftover, and the place to remove it is the clean-up of the
// clone in src/app/downloads/with-editor.js.
const ALLOWED = [
  { why: 'the data blocks are what a save writes: history, document, images',
    selector: 'script[type="application/json"]', text: '' },
  { why: 'the demo text stays in the built file; a saved file carries none (story 7.5)',
    selector: '#dokufix-demo', remove: true },
  { why: 'and so does the comment that describes the demo block',
    comment: ' The demo text', remove: true },
  { why: 'the version mark shows the version the file was saved as',
    selector: '#version-btn', text: '' },
  { why: 'heading numbering travels with a saved file (decision of 2026-10-02): the class on <body>',
    selector: 'body', removeClass: 'numbered' },
  { why: 'heading numbering, as above: the state of its button',
    selector: '#numbering-btn', attribute: ['aria-checked', 'false'] },
  { why: 'where "hidden" stands among the attributes of the storage banner: a banner that was shown lost the attribute, and the save puts it back behind the others. That it is there is compared',
    selector: '#storage-error', lastAttribute: 'hidden' },
];
// A file as the browser serialises it with scripts off, the allowed differences
// taken out; and what the version mark said before that.
async function serialised(browser, file){
  const context = await browser.newContext({ javaScriptEnabled: false });
  await libraries.serve(context);
  try {
    const page = await context.newPage();
    await page.goto(pathToFileURL(file).href);
    return await page.evaluate(allowed => {
      const mark = document.getElementById('version-btn');
      const versionMark = mark ? mark.textContent : null;
      for (const a of allowed){
        if (a.comment){
          const walker = document.createTreeWalker(document, NodeFilter.SHOW_COMMENT), found = [];
          while (walker.nextNode()) if (walker.currentNode.data.startsWith(a.comment)) found.push(walker.currentNode);
          found.forEach(c => c.remove());
          continue;
        }
        for (const el of document.querySelectorAll(a.selector)){
          if (a.remove){ el.remove(); continue; }
          if ('text' in a) el.textContent = a.text;
          if (a.removeClass) el.classList.remove(a.removeClass);
          if (a.attribute) el.setAttribute(a.attribute[0], a.attribute[1]);
          if (a.lastAttribute && el.hasAttribute(a.lastAttribute)){
            const value = el.getAttribute(a.lastAttribute);
            el.removeAttribute(a.lastAttribute);
            el.setAttribute(a.lastAttribute, value);
          }
        }
      }
      return { html: '<!DOCTYPE html>\n' + document.documentElement.outerHTML, versionMark };
    }, ALLOWED);
  } finally {
    await context.close();
  }
}
async function checkAgainstBuiltFile(scope, browser, file, built, version){
  const saved = await serialised(browser, file);
  check(scope, 'file: the version mark reads v' + version, saved.versionMark === 'v' + version, JSON.stringify(saved.versionMark));
  check(scope, 'file: apart from the ' + ALLOWED.length + ' listed differences it is the built file, as the browser serialises both',
    saved.html === built.html, saved.html === built.html ? '' : differenceInContext(saved.html, built.html));
}

function checkSavedFile(scope, file, original, doc, version){
  const html = fs.readFileSync(file, 'utf8');
  let history = null, historyError = '';
  try { history = JSON.parse(dataBlock(html, 'dokufix-history')); }
  catch (e){ historyError = String(e); }
  check(scope, 'file: #dokufix-history parses', history !== null, historyError);
  if (history !== null){
    const descriptions = Array.isArray(history.history) ? history.history.map(e => e.m) : [];
    check(scope, 'file: #dokufix-history holds version ' + version + ', every entry with the description as typed',
      history.version === version && descriptions.length === version && descriptions.every(m => m === DESCRIPTION),
      JSON.stringify({ version: history.version, descriptions }));
  }
  const source = blockText(html, 'dokufix-source');
  check(scope, 'file: #dokufix-source holds {"gz": …}', source.found && source.gz, JSON.stringify(source).slice(0, 200));
  if (source.gz) same(scope, 'file: #dokufix-source unpacks to the document', source.text, doc);
  check(scope, 'file: no #dokufix-demo, a saved file carries no demo text (story 7.5)', !html.includes('id="dokufix-demo"'));
  const script = appScript(html);
  check(scope, 'file: the script is the one of the file under test, byte for byte',
    script !== null && script.length > 10000 && script === appScript(original), script === null ? 'no script found' : script.length + ' characters');
}

// ---------- one browser ----------
async function runBrowser(name, opts, demoFile, demoWithMarkup){
  const dir = path.join(opts.out, name);
  fs.mkdirSync(dir, { recursive: true });
  const gen1 = path.join(dir, 'generation-1.html'), gen2 = path.join(dir, 'generation-2.html');
  const original = fs.readFileSync(opts.file, 'utf8');
  const browser = await BROWSERS[name]();
  try {
    const built = await serialised(browser, opts.file);
    check(name + ' file under test', 'read back with scripts off, it is a page with its script', built.html.length > 10000 && built.html.includes('id="dokufix-source"'), built.html.length + ' characters');

    // 1. the file under test
    let scope = name + ' file under test';
    let o = await open(browser, opts.file);
    const demo = (await state(o.page)).source;
    check(scope, 'the editor holds a demo text', demo.length > 0);
    const demoSource = path.join(root, 'src/demo.md');
    if (fs.existsSync(demoSource)) same(scope, 'the demo text is src/demo.md, unchanged', demo, fs.readFileSync(demoSource, 'utf8'));
    // Story 7.5: "Neues Dokument" and "Beispiel laden", both undone by Ctrl+Z.
    const builtItems = await moreItems(o.page);
    same(scope, '"Mehr" lists "Neues Dokument", "Überschriften nummerieren", "Beispiel laden"', builtItems.join(), 'new-btn,numbering-btn,sample-btn');
    await moreItem(o.page, '#new-btn');
    let hint = await hintOf(o.page);
    check(scope, '"Neues Dokument" empties the editor; the preview shows the hint with "Beispiel laden"; the state line says draft',
      (await state(o.page)).source === '' && hintIs(hint, 'sample') && (await state(o.page)).dirty, JSON.stringify(hint));
    check(scope, 'no question asked', o.dialogs.length === 0, JSON.stringify(o.dialogs));
    await undo(o.page);
    same(scope, 'Ctrl+Z gives the demo text back, character for character', (await state(o.page)).source, demo);
    await moreItem(o.page, '#new-btn');
    await moreItem(o.page, '#sample-btn');
    same(scope, '"Neues Dokument", then "Beispiel laden": the editor holds the demo text', (await state(o.page)).source, demo);
    check(scope, 'no question asked over the draft either', o.dialogs.length === 0, JSON.stringify(o.dialogs));
    const sampleImages = await shownImages(o.page, '#preview img');
    const demoImageCount = new Set(Array.from(demo.matchAll(/#asset-([0-9a-f]{64})/g), m => m[1])).size;
    check(scope, 'every image of the demo text is shown (' + demoImageCount + ')', demoImageCount > 0 && allShown(sampleImages), JSON.stringify(sampleImages));
    check(scope, 'the focus is in the source', await o.page.evaluate(() => document.activeElement?.id === 'source'));
    await undo(o.page);
    same(scope, 'Ctrl+Z gives the empty text back', (await state(o.page)).source, '');
    await editAndSave(o.page, DOC_A, gen1);
    check(scope, 'no page error', o.errors.length === 0, o.errors.join(' | '));
    await o.context.close();
    checkSavedFile(name + ' generation 1', gen1, original, DOC_A, 1);
    await checkAgainstBuiltFile(name + ' generation 1', browser, gen1, built, 1);
    // Control: the comparison has to notice an element that does not belong there.
    const leftover = path.join(dir, 'generation-1-mit-rest.html');
    const gen1Text = fs.readFileSync(gen1, 'utf8');
    fs.writeFileSync(leftover, gen1Text.slice(0, gen1Text.lastIndexOf('</body>')) + '<div class="rest"></div>' + gen1Text.slice(gen1Text.lastIndexOf('</body>')));
    const withLeftover = await serialised(browser, leftover);
    check(name + ' generation 1', 'control: a copy with one element more is reported as different', withLeftover.html !== built.html && withLeftover.html.includes('<div class="rest">'));

    // 2. first generation
    scope = name + ' generation 1';
    o = await open(browser, gen1);
    let s = await state(o.page);
    same(scope, 'opened with fresh storage, the editor holds document A', s.source, DOC_A);
    check(scope, 'the preview shows document A', s.h1 === 'Dokument A', JSON.stringify(s.h1));
    check(scope, 'version v1, not marked as changed', s.version === 'v1' && !s.dirty, JSON.stringify({ version: s.version, dirty: s.dirty }));
    check(scope, 'headings not numbered', !s.numbered);
    await editAndSave(o.page, DOC_B, gen2, true);
    check(scope, 'no page error', o.errors.length === 0, o.errors.join(' | '));
    await o.context.close();
    checkSavedFile(name + ' generation 2', gen2, original, DOC_B, 2);
    await checkAgainstBuiltFile(name + ' generation 2', browser, gen2, built, 2);

    // 3. second generation
    scope = name + ' generation 2';
    o = await open(browser, gen2);
    s = await state(o.page);
    same(scope, 'opened with fresh storage, the editor holds document B', s.source, DOC_B);
    check(scope, 'the preview shows document B', s.h1 === 'Dokument B', JSON.stringify(s.h1));
    check(scope, 'version v2, not marked as changed', s.version === 'v2' && !s.dirty, JSON.stringify({ version: s.version, dirty: s.dirty }));
    check(scope, 'heading numbering, switched on before the save, came along', s.numbered);
    // The footer of nur-lesen names v2, and says so when the text was changed since (audit 2026-10-25, finding 12).
    const clean = await exportFooter(o.page, path.join(dir, 'generation-2-nur-lesen.html'));
    check(scope, 'nur-lesen of the unchanged text: its footer names version 2 and no unsaved changes',
      clean.startsWith('Version 2 · ') && !clean.includes('ungespeichert'), JSON.stringify(clean));
    check(scope, '"Mehr" offers no "Beispiel laden": the file has a document of its own', (await moreItems(o.page)).join() === 'new-btn,numbering-btn');
    await moreItem(o.page, '#new-btn');
    hint = await hintOf(o.page);
    check(scope, '"Neues Dokument" empties the editor; the preview shows the hint without "Beispiel laden"', (await state(o.page)).source === '' && hintIs(hint, 'plain'), JSON.stringify(hint));
    await undo(o.page);
    same(scope, 'Ctrl+Z gives document B back, character for character', (await state(o.page)).source, DOC_B);
    await o.page.focus('#source');
    await o.page.keyboard.type('x');
    s = await state(o.page);
    const edited = await exportFooter(o.page, path.join(dir, 'generation-2-nur-lesen-geaendert.html'));
    check(scope, 'nur-lesen after typing: its footer names version 2 with unsaved changes',
      s.dirty && edited.startsWith('Version 2 · ') && edited.endsWith(' · mit ungespeicherten Änderungen'), JSON.stringify({ dirty: s.dirty, footer: edited }));
    // A save carries the images of the document and its versions, none of the demo text: A and B name none.
    for (const [label, file] of [['generation 1', gen1], ['generation 2', gen2]]){
      const block = dataBlock(fs.readFileSync(file, 'utf8'), 'dokufix-assets');
      check(name + ' ' + label, 'the file carries no image, as neither its document nor its history names one', block !== null && Object.keys(JSON.parse(block)).length === 0, (block || '').slice(0, 200));
    }
    check(scope, 'no page error', o.errors.length === 0, o.errors.join(' | '));
    await o.context.close();
    // The demo text, from a fresh opening of the file under test: it shows the demo text and carries its images.
    o = await open(browser, opts.file);
    // A document of two parts (epic 3, story 3.3): the demo text, its second
    // part "Sonderfälle" with a header of its own, its image in part 1 and the
    // footnote [^tasten] cited in both parts and defined at the end. Every
    // variant shows a panel per part, the image and the footnote.
    const panelsOf = html => (html.match(/<details class="dokufix-frontmatter"/g) || []).length;
    const suggested = [];
    for (const kind of ['readonly-open', 'readonly-slim', 'readonly-compact']){
      const file = path.join(dir, 'teile-' + kind + '.html');
      suggested.push(await exportReadonly(o.page, kind, file));
      const text = fs.readFileSync(file, 'utf8'), html = kind === 'readonly-compact' ? kompaktBody(text) || '' : text;
      check(scope, kind + ' of the demo text: a panel for each of its two parts, the image as data, the footnote across parts' + (kind === 'readonly-open' ? ', no <script>' : ''),
        panelsOf(html) === 2 && /<img[^>]+src="data:image\//.test(html) && html.includes('id="footnote-tasten"') && (kind !== 'readonly-open' || !/<script/i.test(text)),
        JSON.stringify({ panels: panelsOf(html), script: /<script/i.test(text) }));
    }
    const partsFile = path.join(dir, 'teile-mit-editor.html');
    suggested.push(await saveWithEditor(o.page, partsFile));
    // Story 3.11: each export carries the Markdown, and extract gives it back as from the file with editor.
    const fromEditor = spawnSync('python3', [SKRIPT, 'extract', partsFile], { encoding: 'utf8' }).stdout;
    same(scope, 'extract of Mit Editor gives the demo text', fromEditor, demo);
    for (const kind of ['readonly-open', 'readonly-slim', 'readonly-compact']){
      const r = spawnSync('python3', [SKRIPT, 'extract', path.join(dir, 'teile-' + kind + '.html')], { encoding: 'utf8' });
      check(scope, 'extract of ' + kind + ' exits 0', r.status === 0, r.stderr);
      same(scope, 'extract of ' + kind + ' gives what extract of Mit Editor gives, byte for byte', r.stdout, fromEditor);
    }
    // Story 3.10: each variant is named <title>-<variant>.dokufix.html.
    const base = 'Willkommen-bei-dokufix'; // the demo text's first heading, as safeFilenameBase() writes it
    check(scope, 'the four downloads are named Willkommen-bei-dokufix-nur-lesen|-schlank|-kompakt|-editor.dokufix.html',
      suggested.join() === ['-nur-lesen', '-schlank', '-kompakt', '-editor'].map(v => base + v + '.dokufix.html').join(), JSON.stringify(suggested));
    check(scope, 'no page error', o.errors.length === 0, o.errors.join(' | '));
    await o.context.close();
    o = await open(browser, partsFile);
    const partsPreview = await o.page.evaluate(() => ({
      panels: document.querySelectorAll('#preview details.dokufix-frontmatter').length,
      second: (document.querySelectorAll('#preview details.dokufix-frontmatter')[1] || { nextElementSibling: null }).nextElementSibling?.textContent || '',
      footnote: !!document.querySelector('#preview #footnote-tasten'),
    }));
    const partsImages = await shownImages(o.page, '#preview img');
    check(name + ' Mit Editor with two parts', 'opened, the preview shows a panel for each part, the second right before its heading, the image and the footnote across parts',
      partsPreview.panels === 2 && partsPreview.second.startsWith('Sonderfälle') && partsPreview.footnote && allShown(partsImages), JSON.stringify({ ...partsPreview, images: partsImages }));
    check(name + ' Mit Editor with two parts', 'no page error', o.errors.length === 0, o.errors.join(' | '));
    await o.context.close();

    // 3b. shaped as a file saved before story 7.5: generation 1 with a demo block
    // {"gz": …} before its document, running this script (a real pre-7.5 file
    // runs its own old save and keeps its block). It opens with its document and offers no "Beispiel
    // laden"; saved again, the demo block is gone, and it opens with its document.
    scope = name + ' saved before 7.5';
    const old75 = path.join(dir, 'vor-7-5.html'), old75Saved = path.join(dir, 'vor-7-5-gespeichert.html');
    const demoBlockGz = '<script type="application/json" id="dokufix-demo">' + JSON.stringify({ gz: zlib.gzipSync(Buffer.from(demo, 'utf8')).toString('base64') }) + '</script>'; // no line break: the comparison keeps the text around the removed block
    fs.writeFileSync(old75, gen1Text.replace('<script type="application/json" id="dokufix-source">', m => demoBlockGz + m));
    check(scope, 'the copy carries a demo block', blockText(fs.readFileSync(old75, 'utf8'), 'dokufix-demo').text === demo);
    o = await open(browser, old75);
    same(scope, 'opened, the editor holds document A', (await state(o.page)).source, DOC_A);
    same(scope, '"Mehr" offers no "Beispiel laden"', (await moreItems(o.page)).join(), 'new-btn,numbering-btn');
    await saveWithEditor(o.page, old75Saved);
    check(scope, 'no page error', o.errors.length === 0, o.errors.join(' | '));
    await o.context.close();
    check(scope, 'saved again, the file has no demo block', !fs.readFileSync(old75Saved, 'utf8').includes('id="dokufix-demo"'));
    await checkAgainstBuiltFile(scope, browser, old75Saved, built, 1);
    o = await open(browser, old75Saved);
    same(scope, 'and opens with document A', (await state(o.page)).source, DOC_A);
    await o.context.close();

    // 3c. an empty document saved: the file opens empty, with the hint, and offers no "Beispiel laden".
    scope = name + ' empty document saved';
    const emptySaved = path.join(dir, 'leer.html');
    o = await open(browser, opts.file);
    await moreItem(o.page, '#new-btn');
    await saveWithEditor(o.page, emptySaved);
    check(scope, 'no page error', o.errors.length === 0, o.errors.join(' | '));
    await o.context.close();
    await checkAgainstBuiltFile(scope, browser, emptySaved, built, 1);
    o = await open(browser, emptySaved, { empty: true });
    hint = await hintOf(o.page);
    const readMode = await o.page.evaluate(() => document.body.classList.contains('mode-view'));
    check(scope, 'opened, in read mode only the read-mode paragraph of the hint is visible', readMode && hintIs(hint, 'read'), JSON.stringify({ readMode, hint }));
    same(scope, '"Mehr" offers no "Beispiel laden"', (await moreItems(o.page)).join(), 'new-btn,numbering-btn');
    hint = await hintOf(o.page);
    check(scope, 'in edit mode the editor is empty and the hint shows without "Beispiel laden"', (await state(o.page)).source === '' && hintIs(hint, 'plain'), JSON.stringify(hint));
    // The hint is transient: an export of the empty document does not carry it.
    const emptyExport = path.join(dir, 'leer-nur-lesen.html');
    await exportReadonly(o.page, 'readonly-open', emptyExport);
    check(scope, 'nur-lesen of the empty document carries no hint', !fs.readFileSync(emptyExport, 'utf8').includes('Hier erscheint die Vorschau'));
    check(scope, 'no page error', o.errors.length === 0, o.errors.join(' | '));
    await o.context.close();

    // 4b. one storage for several openings. A draft of generation 1 must not
    // hide generation 2, a later version of the same document. Then two tabs
    // of generation 2: the first writes v3, the second types after it and
    // must neither overwrite v3 nor stay silent about it.
    scope = name + ' shared storage';
    o = await open(browser, gen1);
    await o.page.click('#edit-btn');
    const draft = DOC_A + '\n\nEntwurf zu v1';
    await o.page.fill('#source', draft);
    await o.page.waitForTimeout(1000);  // the save after typing waits 250 ms
    const shared = o.context;
    await o.page.close();
    const asked = t => t.dialogs.filter(m => m.includes('ungespeicherter Entwurf')).length;
    const tab0 = await open(browser, gen2, { context: shared, cancel: true });
    s = await state(tab0.page);
    check(scope, 'a draft of v1 in storage, generation 2 asks before it drops it; cancelled, the editor keeps the draft against v2', asked(tab0) === 1 && s.source === draft && s.version === 'v2' && s.dirty, JSON.stringify({ dialogs: tab0.dialogs, version: s.version, dirty: s.dirty, source: s.source.slice(-20) }));
    await tab0.page.close();
    const tab1 = await open(browser, gen2, { context: shared });
    const tab2 = await open(browser, gen2, { context: shared });
    s = await state(tab1.page);
    same(scope, 'the draft dropped, generation 2 opens with its own document', s.source, DOC_B);
    check(scope, 'it asked once before; the draft dropped, the next opening does not ask again', asked(tab1) === 1 && asked(tab2) === 0, JSON.stringify([tab1.dialogs, tab2.dialogs]));
    await tab1.page.click('#edit-btn');
    await tab1.page.fill('#source', DOC_A);
    await tab1.page.click('#version-btn');
    await tab1.page.click('#commit-btn');
    await describeIfAsked(tab1.page);
    await tab1.page.waitForFunction(() => document.getElementById('version-btn').textContent === 'v3');
    await tab2.page.click('#edit-btn');
    await tab2.page.fill('#source', DOC_B + '\n\nTippen im zweiten Tab');
    const told = await tab2.page.waitForFunction(() => document.getElementById('version-btn').classList.contains('persist-failed'), null, { timeout: 5000 }).then(() => true, () => false);
    check(scope, 'the second tab, typing after the first wrote v3, is told it no longer saves', told && tab2.dialogs.filter(m => m.includes('anderen Tab')).length === 1, JSON.stringify(tab2.dialogs));
    // The second tab does what the alert says and saves its text, at v3 as the
    // first tab's record: opened in this browser, the file shows its own text.
    const lost = path.join(dir, 'zweiter-tab.html'), lostText = DOC_B + '\n\nZweiter Tab gespeichert';
    await editAndSave(tab2.page, lostText, lost);
    check(scope, 'the second tab still alerted only once', tab2.dialogs.filter(m => m.includes('anderen Tab')).length === 1, JSON.stringify(tab2.dialogs));
    const tab4 = await open(browser, lost, { context: shared });
    same(scope, 'its file, v3 as the record of the first tab, opens with its own text', (await state(tab4.page)).source, lostText);
    check(scope, 'without asking: the first tab\'s record holds nothing unsaved', asked(tab4) === 0, JSON.stringify(tab4.dialogs));
    const tab3 = await open(browser, gen2, { context: shared });
    s = await state(tab3.page);
    check(scope, 'opened again, v3 of the first tab is kept', s.version === 'v3' && s.source === DOC_A, JSON.stringify({ version: s.version, source: s.source.slice(0, 40) }));
    check(scope, 'no page error', [tab0, tab1, tab2, tab3, tab4].every(t => t.errors.length === 0), [tab0, tab1, tab2, tab3, tab4].flatMap(t => t.errors).join(' | '));
    await shared.close();

    // 4c. the first save of a file without a UUID, cancelled at the version
    // description: the draft stays where the next opening looks for it.
    scope = name + ' first save cancelled';
    o = await open(browser, opts.file);
    await o.page.click('#edit-btn');
    await o.page.fill('#source', DOC_A);
    await o.page.waitForTimeout(1000);  // the save after typing waits 250 ms
    let downloads = 0;
    o.page.on('download', () => downloads++);
    await o.page.click('#download-btn');
    await o.page.click('.menu button[data-download="full"]');
    const askedFirst = await describeIfAsked(o.page, DESCRIPTION, 'Escape');
    await o.page.waitForFunction(() => !document.querySelector('button[data-download]:disabled'));
    await o.page.waitForTimeout(500);   // a download that started after all would show up by now
    const cancelled = await o.page.evaluate(() => ({ open: document.getElementById('save-dialog').open, version: document.getElementById('version-btn').textContent }));
    check(scope, 'it asked for the description; Escape closed the dialog, no download, the version unchanged',
      askedFirst && !cancelled.open && cancelled.version === 'v0' && downloads === 0 && o.dialogs.length === 0, JSON.stringify({ askedFirst, cancelled, downloads, dialogs: o.dialogs }));
    await o.page.reload();
    await o.page.waitForFunction(() => !!document.querySelector('#dokufix-rail.has-items'), null, { timeout: 90000 });
    same(scope, 'reloaded, the editor holds the draft', (await state(o.page)).source, DOC_A);
    check(scope, 'no page error', o.errors.length === 0, o.errors.join(' | '));
    await o.context.close();

    // 4d. a write the browser takes and then drops when its transaction
    // commits, as a full quota does: the version mark warns. The run aborts
    // the transaction of every put into "docs" once the request succeeded.
    scope = name + ' write dropped at commit';
    o = await open(browser, opts.file, { initScript: () => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function(...a){
        const req = put.apply(this, a);
        if (this.name === 'docs' && window.dropWrites) req.addEventListener('success', () => this.transaction.abort());
        return req;
      };
    } });
    await o.page.click('#edit-btn');
    await o.page.evaluate(() => { window.dropWrites = true; });
    await o.page.fill('#source', DOC_A);
    const warned = await o.page.waitForFunction(() => document.getElementById('version-btn').classList.contains('persist-failed'), null, { timeout: 5000 }).then(() => true, () => false);
    check(scope, 'the version mark carries the persist warning', warned);
    const failedBadge = await o.page.evaluate(() => ({ text: document.getElementById('dirty-badge').textContent, title: document.getElementById('dirty-badge').title }));
    check(scope, 'the state line does not claim the draft is saved in the browser, nor does its title (story 7.4)',
      failedBadge.text === 'Entwurf · nicht im Browser gesichert · weicht von der Datei ab' && failedBadge.title.includes('Der Browser speichert den Entwurf nicht'), JSON.stringify(failedBadge));
    await o.context.close();

    // 4e. generation 1 changed outside at its old version, as a pull or a
    // colleague's copy brings it: another document at v1 (story 3.15). A
    // version made in the browser, v2, not saved; with text typed after it the
    // opening asks, without it does not. Each case in a storage of its own.
    scope = name + ' file changed outside';
    const replaced = path.join(dir, 'generation-1-ersetzt.html');
    const DOC_R = '# Dokument R\n\n' + body('R') + '\n';
    fs.writeFileSync(replaced, gen1Text.replace(dataBlock(gen1Text, 'dokufix-source'), () => JSON.stringify({ text: DOC_R }).replace(/</g, '\\u003c')));
    const inBrowser = DOC_A + '\n\nVersion im Browser', typedAfter = inBrowser + '\n\nDanach getippt';
    // Opens generation 1 in a storage of its own and makes v2 there; with typed, types after it.
    const versionInBrowser = async typed => {
      const t = await open(browser, gen1);
      await t.page.click('#edit-btn');
      await t.page.fill('#source', inBrowser);
      await t.page.click('#version-btn');
      await t.page.click('#commit-btn');
      await describeIfAsked(t.page);
      await t.page.waitForFunction(() => document.getElementById('version-btn').textContent === 'v2');
      await t.page.click('#version-modal .version-modal-close');
      if (typed){
        await t.page.fill('#source', typedAfter);
        await t.page.waitForTimeout(1000);  // the save after typing waits 250 ms
      }
      return t;
    };
    const entries = t => t.page.evaluate(() => { document.getElementById('version-btn').click(); return document.querySelectorAll('#version-modal .version-list li').length; });
    const changed = await versionInBrowser(true);
    const tabs = [changed];
    const same1 = await open(browser, gen1, { context: changed.context });
    s = await state(same1.page);
    check(scope, 'not changed outside, generation 1 opens with the draft, v2, without asking', asked(same1) === 0 && s.source === typedAfter && s.version === 'v2', JSON.stringify({ dialogs: same1.dialogs, version: s.version, source: s.source.slice(-20) }));
    const kept = await open(browser, replaced, { context: changed.context, cancel: true });
    s = await state(kept.page);
    check(scope, 'changed outside, it asks; cancelled, the editor keeps the draft with v2 and both versions', asked(kept) === 1 && s.source === typedAfter && s.version === 'v2' && await entries(kept) === 2, JSON.stringify({ dialogs: kept.dialogs, version: s.version, source: s.source.slice(-20) }));
    const dropped = await open(browser, replaced, { context: changed.context });
    s = await state(dropped.page);
    check(scope, 'confirmed, it shows the file\'s document, and v2 made in the browser stays in the history', asked(dropped) === 1 && s.source === DOC_R && s.version === 'v2' && await entries(dropped) === 2, JSON.stringify({ dialogs: dropped.dialogs, version: s.version, source: s.source.slice(0, 20) }));
    const again = await open(browser, replaced, { context: changed.context });
    check(scope, 'the next opening does not ask again', asked(again) === 0 && (await state(again.page)).source === DOC_R, JSON.stringify(again.dialogs));
    tabs.push(same1, kept, dropped, again);
    // Nothing typed after v2: no question, the file's document, v2 kept.
    const clean1 = await versionInBrowser(false);
    const quiet = await open(browser, replaced, { context: clean1.context });
    s = await state(quiet.page);
    check(scope, 'no text after the version made in the browser: no question, the file\'s document, v2 in the history', asked(quiet) === 0 && s.source === DOC_R && s.version === 'v2' && await entries(quiet) === 2, JSON.stringify({ dialogs: quiet.dialogs, version: s.version, source: s.source.slice(0, 20) }));
    tabs.push(clean1, quiet);
    // Saved "Mit Editor" elsewhere, then generation 1, an older copy, opened again: the saved state, as before.
    const saver = await open(browser, gen1);
    await editAndSave(saver.page, inBrowser, path.join(dir, 'generation-1-weiter.html'));
    const older = await open(browser, gen1, { context: saver.context });
    s = await state(older.page);
    check(scope, 'saved as v2 elsewhere, generation 1 opened again shows v2 with its text, without asking', asked(older) === 0 && s.source === inBrowser && s.version === 'v2', JSON.stringify({ dialogs: older.dialogs, version: s.version, source: s.source.slice(-20) }));
    tabs.push(saver, older);
    // A record written before this story, without fileSource: the draft wins as before.
    const legacy = await versionInBrowser(true);
    await legacy.page.evaluate(() => new Promise((resolve, reject) => {
      const req = indexedDB.open('dokufix-v1');
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const store = req.result.transaction('docs', 'readwrite').objectStore('docs');
        const all = store.getAll();
        all.onsuccess = () => { for (const r of all.result){ delete r.fileSource; delete r.fileVersion; store.put(r); } };
        store.transaction.oncomplete = resolve;
      };
    }));
    const old = await open(browser, replaced, { context: legacy.context });
    s = await state(old.page);
    check(scope, 'a record without fileSource: the draft, v2, without asking, as before', asked(old) === 0 && s.source === typedAfter && s.version === 'v2', JSON.stringify({ dialogs: old.dialogs, version: s.version, source: s.source.slice(-20) }));
    tabs.push(legacy, old);
    check(scope, 'no page error', tabs.every(t => t.errors.length === 0), tabs.flatMap(t => t.errors).join(' | '));
    for (const c of [changed, clean1, saver, legacy]) await c.context.close();

    // 4f. the dialog for a version's description and Ctrl+S (story 7.3)
    scope = name + ' save dialog';
    o = await open(browser, opts.file);
    const dialogState = () => o.page.evaluate(() => ({
      open: document.getElementById('save-dialog').open,
      heading: document.getElementById('save-dialog-title').textContent,
      submit: document.querySelector('#save-dialog button[value="save"]').textContent,
      field: document.getElementById('save-description').value,
      version: document.getElementById('version-btn').textContent,
      focus: document.activeElement && document.activeElement.id,
    }));
    const historyOf = file => JSON.parse(dataBlock(fs.readFileSync(file, 'utf8'), 'dokufix-history'));
    let saveDownloads = 0;
    o.page.on('download', () => saveDownloads++);
    await o.page.click('#edit-btn');
    await o.page.fill('#source', DOC_A);
    await o.page.focus('#source');
    await o.page.keyboard.press('ControlOrMeta+s');
    let d = await dialogState();
    check(scope, 'Ctrl+S in edit mode with changes opens the dialog "Als Datei sichern", the field empty, the focus in it',
      d.open && d.heading === 'Als Datei sichern' && d.submit === 'Sichern' && d.field === '' && d.focus === 'save-description', JSON.stringify(d));
    await o.page.keyboard.press('ControlOrMeta+s');
    await o.page.waitForTimeout(300);
    d = await dialogState();
    check(scope, 'a second Ctrl+S while it is open opens nothing more and saves nothing', d.open && saveDownloads === 0, JSON.stringify({ d, saveDownloads }));
    const emptyFile = path.join(dir, 'dialog-leer.html');
    let [dl] = await Promise.all([o.page.waitForEvent('download', { timeout: 60000 }), o.page.press('#save-description', 'Enter')]);
    await dl.saveAs(emptyFile);
    await o.page.waitForFunction(() => !document.querySelector('button[data-download]:disabled'));
    let h = historyOf(emptyFile);
    check(scope, 'Enter on the empty field saves "<title>-editor.dokufix.html" as v1, its entry without a description',
      dl.suggestedFilename() === 'Dokument-A-editor.dokufix.html' && h.version === 1 && h.history.length === 1 && h.history[0].m === '' && (await dialogState()).version === 'v1',
      JSON.stringify({ name: dl.suggestedFilename(), version: h.version, entries: h.history.map(e => e.m) }));
    [dl] = await Promise.all([o.page.waitForEvent('download', { timeout: 60000 }), o.page.keyboard.press('ControlOrMeta+s')]);
    await o.page.waitForFunction(() => !document.querySelector('button[data-download]:disabled'));
    d = await dialogState();
    check(scope, 'Ctrl+S without changes saves at once, no dialog, v1 again', !d.open && dl.suggestedFilename() === 'Dokument-A-editor.dokufix.html' && d.version === 'v1', JSON.stringify({ d, name: dl.suggestedFilename() }));
    const held = await o.page.evaluate(() => {
      document.getElementById('source').value += '\n\nGehalten';
      document.getElementById('source').dispatchEvent(new Event('input', { bubbles: true }));
      const e = new KeyboardEvent('keydown', { key: 's', ctrlKey: true, repeat: true, bubbles: true, cancelable: true });
      document.dispatchEvent(e);
      return { prevented: e.defaultPrevented, open: document.getElementById('save-dialog').open };
    });
    check(scope, 'a held Ctrl+S (repeat) is taken from the browser and opens nothing', held.prevented && !held.open, JSON.stringify(held));
    const others = await o.page.evaluate(() => [{ key: 'S', ctrlKey: true, shiftKey: true }, { key: 's', ctrlKey: true, altKey: true }].map(init => {
      const e = new KeyboardEvent('keydown', { ...init, bubbles: true, cancelable: true });
      document.dispatchEvent(e);
      return { prevented: e.defaultPrevented, open: document.getElementById('save-dialog').open };
    }));
    check(scope, 'Ctrl+Shift+S and Ctrl+Alt+S stay the browser\'s: not prevented, no dialog', others.every(x => !x.prevented && !x.open), JSON.stringify(others));
    // "Neue Version festschreiben": the same dialog with its own texts; Escape commits nothing.
    await o.page.click('#version-btn');
    await o.page.click('#commit-btn');
    d = await dialogState();
    check(scope, '"Neue Version festschreiben" with changes opens the same dialog with "Festschreiben"',
      d.open && d.heading === 'Neue Version festschreiben' && d.submit === 'Festschreiben' && d.field === '', JSON.stringify(d));
    await o.page.keyboard.press('Escape');
    d = await dialogState();
    const modalOpen = () => o.page.evaluate(() => document.getElementById('version-modal').open);
    check(scope, 'Escape closes only the dialog: nothing committed, the version dialog still open, the built texts back',
      !d.open && d.version === 'v1' && await modalOpen() && d.heading === 'Als Datei sichern' && d.submit === 'Sichern', JSON.stringify(d));
    await o.page.click('#commit-btn');
    const commitAgain = await dialogState();
    await o.page.click('#save-dialog .version-save-cancel');
    d = await dialogState();
    check(scope, '"Abbrechen" closes the dialog: nothing committed, no download, the built texts back',
      commitAgain.open && commitAgain.submit === 'Festschreiben' && !d.open && d.version === 'v1' && saveDownloads === 2 && d.heading === 'Als Datei sichern' && d.submit === 'Sichern', JSON.stringify({ commitAgain, d, saveDownloads }));
    await o.page.click('#commit-btn');
    await describeIfAsked(o.page);
    await o.page.waitForFunction(() => document.getElementById('version-btn').textContent === 'v2');
    d = await dialogState();
    check(scope, 'committed with Enter: v2, and the dialog holds its built texts again', !d.open && d.heading === 'Als Datei sichern' && d.submit === 'Sichern', JSON.stringify(d));
    await o.page.click('#commit-btn');
    const unchanged = await o.page.evaluate(() => ({ open: document.getElementById('save-dialog').open, shake: document.getElementById('commit-btn').classList.contains('shake'), version: document.getElementById('version-btn').textContent }));
    check(scope, '"Neue Version festschreiben" without changes: no dialog, the button shakes, still v2', !unchanged.open && unchanged.shake && unchanged.version === 'v2', JSON.stringify(unchanged));
    // Right after the shake, the version dialog open: Ctrl+S saves at once, and the file is the built one.
    const shakeFile = path.join(dir, 'dialog-versionen-offen.html');
    [dl] = await Promise.all([o.page.waitForEvent('download', { timeout: 60000 }), o.page.keyboard.press('ControlOrMeta+s')]);
    await dl.saveAs(shakeFile);
    await o.page.waitForFunction(() => !document.querySelector('button[data-download]:disabled'));
    d = await dialogState();
    check(scope, 'then Ctrl+S with the version dialog open saves v2 at once, no dialog', !d.open && await modalOpen() && historyOf(shakeFile).version === 2, JSON.stringify(d));
    await checkAgainstBuiltFile(scope + ', version dialog open', browser, shakeFile, built, 2);
    await o.page.click('#version-modal .version-modal-close');
    // Read mode with the search open: the dialog over it, Escape closes the dialog only.
    await o.page.fill('#source', DOC_A + '\n\nIm Lesemodus');
    await o.page.click('#view-btn');
    await o.page.keyboard.press('/');
    await o.page.keyboard.press('ControlOrMeta+s');
    const readState = () => o.page.evaluate(() => ({ dialog: document.getElementById('save-dialog').open, search: !!document.querySelector('body > .search-panel:not([hidden])'), read: document.body.classList.contains('mode-view') }));
    const overSearch = await readState();
    await o.page.keyboard.press('Escape');
    const afterEscape = await readState();
    check(scope, 'Ctrl+S in read mode with the search open opens the dialog over it; Escape closes the dialog only',
      overSearch.dialog && overSearch.search && overSearch.read && !afterEscape.dialog && afterEscape.search && afterEscape.read && saveDownloads === 3, JSON.stringify({ overSearch, afterEscape, saveDownloads }));
    const readFile = path.join(dir, 'dialog-lesemodus.html');
    [dl] = await Promise.all([o.page.waitForEvent('download', { timeout: 60000 }), o.page.keyboard.press('ControlOrMeta+s').then(() => describeIfAsked(o.page, '  ' + DESCRIPTION + '  '))]);
    await dl.saveAs(readFile);
    await o.page.waitForFunction(() => !document.querySelector('button[data-download]:disabled'));
    h = historyOf(readFile);
    check(scope, 'then Ctrl+S and Enter save v3 from read mode, the description trimmed',
      h.version === 3 && h.history.map(e => e.m).join('|') === ['', DESCRIPTION, DESCRIPTION].join('|'), JSON.stringify(h.history.map(e => e.m)));
    check(scope, 'no page error', o.errors.length === 0, o.errors.join(' | '));
    await o.context.close();
    await checkAgainstBuiltFile(scope, browser, readFile, built, 3);

    // 4g. where the text lives (story 7.4): the state line in words, and in
    // read mode the line over a draft with its button to the file's document.
    scope = name + ' draft line';
    o = await open(browser, gen1);
    const lineState = page => page.evaluate(() => {
      const l = document.getElementById('draft-line');
      return { read: document.body.classList.contains('mode-view'), shown: l.getClientRects().length > 0, text: l.textContent,
               h1: (document.querySelector('#preview h1') || { textContent: '' }).textContent,
               source: document.getElementById('source').value, badge: document.getElementById('dirty-badge').textContent,
               badgeTitle: document.getElementById('dirty-badge').title,
               // The line clear of the fixed controls top right: no line box of its text (the padding above
               // it excluded) meets theirs.
               clear: [document.getElementById('edit-btn'), document.querySelector('.search-magnifier'), document.querySelector('body > .dokufix-licences')]
                 .filter(c => c && c.getClientRects().length).every(c => { const b = c.getBoundingClientRect();
                   return [...l.querySelector('span').getClientRects(), ...l.querySelector('button').getClientRects()]
                     .every(a => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top); }) };
    });
    let ls = await lineState(o.page);
    check(scope, 'opened clean: read mode, no line, the state line "wie in der Datei"', ls.read && !ls.shown && ls.badge === 'wie in der Datei', JSON.stringify(ls));
    await o.page.click('#edit-btn');
    const lineDraft = DOC_A.replace('# Dokument A', '# Entwurf A');
    await o.page.fill('#source', lineDraft);
    await o.page.waitForTimeout(1000);  // the save after typing waits 250 ms
    ls = await lineState(o.page);
    check(scope, 'typed: the state line says the draft is in the browser, its title where it lives; no line in edit mode',
      ls.badge === 'Entwurf im Browser gesichert · weicht von der Datei ab' && ls.badgeTitle.includes('liegt im Speicher dieses Browsers') && !ls.shown, JSON.stringify(ls));
    await pressAndWaitForRender(o.page, '#view-btn');
    ls = await lineState(o.page);
    check(scope, '"Lesen →" after typing: the line over the draft', ls.read && ls.shown && ls.h1 === 'Entwurf A', JSON.stringify(ls));
    const lineContext = o.context, lineErrors = o.errors;
    await o.page.close();
    o = await open(browser, gen1, { context: lineContext });
    ls = await lineState(o.page);
    check(scope, 'opened again: read mode shows the draft and the line names it, its button "Stand der Datei zeigen"',
      ls.read && ls.shown && ls.clear && ls.h1 === 'Entwurf A' && ls.text === 'Entwurf aus diesem Browser · weicht von der Datei ab · Stand der Datei zeigen', JSON.stringify(ls));
    for (const width of [1600, 800, 390]){
      await o.page.setViewportSize({ width, height: 1000 });
      ls = await lineState(o.page);
      check(scope, 'at ' + width + ' px the line is clear of "Editor ↩", the magnifier and "Lizenzhinweise"', ls.shown && ls.clear, JSON.stringify(ls));
    }
    await o.page.setViewportSize({ width: 1400, height: 1000 });
    await pressAndWaitForRender(o.page, '#draft-line button');
    ls = await lineState(o.page);
    check(scope, 'the button shows the file\'s document; the source keeps the draft; the line offers "Entwurf zeigen"',
      ls.read && ls.shown && ls.h1 === 'Dokument A' && ls.source === lineDraft && ls.text === 'Stand der Datei · im Browser liegt ein Entwurf · Entwurf zeigen', JSON.stringify(ls));
    await o.page.reload();
    await o.page.waitForFunction(() => !!document.querySelector('#dokufix-rail.has-items'), null, { timeout: 90000 });
    ls = await lineState(o.page);
    check(scope, 'reloaded in that state: the draft again, with its line', ls.read && ls.shown && ls.h1 === 'Entwurf A' && ls.source === lineDraft, JSON.stringify(ls));
    await pressAndWaitForRender(o.page, '#draft-line button');
    await pressAndWaitForRender(o.page, '#edit-btn');
    ls = await lineState(o.page);
    check(scope, '"Editor ↩" from the file\'s document: the preview shows the draft, no line in edit mode', !ls.read && !ls.shown && ls.h1 === 'Entwurf A', JSON.stringify(ls));
    await pressAndWaitForRender(o.page, '#view-btn');
    await pressAndWaitForRender(o.page, '#draft-line button');
    await o.page.evaluate(() => { const m = document.createElement('i'); m.id = 'speichern-render-pending'; document.getElementById('dokufix-rail').appendChild(m); });
    await o.page.keyboard.press('Escape');
    await o.page.waitForFunction(() => !document.getElementById('speichern-render-pending'), null, { timeout: 90000 });
    ls = await lineState(o.page);
    check(scope, 'Escape from the file\'s document: the preview shows the draft, no line in edit mode', !ls.read && !ls.shown && ls.h1 === 'Entwurf A', JSON.stringify(ls));
    await pressAndWaitForRender(o.page, '#view-btn');
    await pressAndWaitForRender(o.page, '#draft-line button');
    await o.page.evaluate(() => { const m = document.createElement('i'); m.id = 'speichern-render-pending'; document.getElementById('dokufix-rail').appendChild(m); });
    const lineFile = path.join(dir, 'entwurf-gesichert.html');
    [dl] = await Promise.all([o.page.waitForEvent('download', { timeout: 60000 }), o.page.keyboard.press('ControlOrMeta+s').then(() => describeIfAsked(o.page))]);
    await dl.saveAs(lineFile);
    await o.page.waitForFunction(() => !document.getElementById('speichern-render-pending') && !document.querySelector('button[data-download]:disabled'), null, { timeout: 90000 });
    ls = await lineState(o.page);
    check(scope, 'Ctrl+S from the file\'s document saves the draft: the line gone, the preview the draft, the state line "wie in der Datei"',
      ls.read && !ls.shown && ls.h1 === 'Entwurf A' && ls.badge === 'wie in der Datei' && ls.badgeTitle === 'Der Text im Editor ist der, der in dieser Datei steht.', JSON.stringify(ls));
    check(scope, 'no page error', lineErrors.length === 0 && o.errors.length === 0, lineErrors.concat(o.errors).join(' | '));
    await o.context.close();
    await checkAgainstBuiltFile(scope, browser, lineFile, built, 2);

    // 4h. the preview follows typing (story 7.6): "Mitscrollen" off, the mark
    // on a heading, a key typed and Ctrl+S at once, while the preview's head
    // says "nicht aktuell": the saved file is the built one. Controls: the
    // page's clock is paused before the key, so the render the key schedules
    // cannot end the pause and write "aktuell" before the clone is taken; the
    // live head still says "nicht aktuell" after the download, so the reset
    // of the clone in with-editor.js is what the comparison sees.
    scope = name + ' preview head';
    o = await open(browser, opts.file);
    await o.page.click('#edit-btn');
    // "Editor ↩" lands after its render: the focus in the source and a heading marked.
    await o.page.waitForFunction(() => document.activeElement === document.getElementById('source') && !!document.querySelector('#preview .place-mark'), null, { timeout: 60000 });
    await o.page.click('#follow-btn');
    await o.page.click('#preview h2 >> nth=1');
    await o.page.clock.install();
    await o.page.clock.pauseAt(new Date(Date.now() + 3600000));
    await o.page.keyboard.press('End');
    await o.page.keyboard.type('x');
    const headState = () => o.page.evaluate(() => ({ state: document.getElementById('preview-state').textContent,
      follow: document.getElementById('follow-btn').getAttribute('aria-checked'), marks: document.querySelectorAll('#preview .place-mark').length }));
    const head = await headState();
    const headFile = path.join(dir, 'vorschau-nicht-aktuell.html');
    [dl] = await Promise.all([o.page.waitForEvent('download', { timeout: 60000 }), o.page.keyboard.press('ControlOrMeta+s').then(() => describeIfAsked(o.page))]);
    await dl.saveAs(headFile);
    const after = await headState();
    check(scope, 'saved at once after a key: the head said "nicht aktuell", "Mitscrollen" off, one heading marked', head.state === 'nicht aktuell' && head.follow === 'false' && head.marks === 1, JSON.stringify(head));
    check(scope, 'and still says "nicht aktuell" after the download: the clone was taken from that head', after.state === 'nicht aktuell' && after.follow === 'false', JSON.stringify(after));
    check(scope, 'no page error', o.errors.length === 0, o.errors.join(' | '));
    await o.context.close();
    await checkAgainstBuiltFile(scope, browser, headFile, built, 1);

    // 5. a narrow window, saved with the hamburger panel open
    scope = name + ' narrow window';
    const narrow = path.join(dir, 'schmal.html');
    o = await open(browser, opts.file, { viewport: { width: 600, height: 900 } });
    await o.page.click('#edit-btn');
    await o.page.fill('#source', DOC_A);
    await o.page.click('#hamburger');
    await o.page.click('#download-btn');
    const panelOpen = await o.page.evaluate(() => document.getElementById('header-actions').classList.contains('open')
      && document.getElementById('hamburger').getAttribute('aria-expanded') === 'true');
    const [narrowDownload] = await Promise.all([
      o.page.waitForEvent('download', { timeout: 60000 }),
      o.page.click('.menu button[data-download="full"]').then(() => describeIfAsked(o.page)),
    ]);
    await narrowDownload.saveAs(narrow);
    check(scope, 'the hamburger panel was open when the file was saved', panelOpen);
    check(scope, 'no page error', o.errors.length === 0, o.errors.join(' | '));
    await o.context.close();
    await checkAgainstBuiltFile(scope, browser, narrow, built, 1);

    // 6. IndexedDB unavailable
    scope = name + ' storage unavailable';
    const degraded = path.join(dir, 'ohne-speicher.html');
    o = await open(browser, opts.file, { initScript: () => { Object.defineProperty(window, 'indexedDB', { value: undefined, configurable: true }); } });
    const marks = await o.page.evaluate(() => ({
      banner: !document.getElementById('storage-error').hidden,
      reason: document.querySelector('#storage-error .storage-error-msg').textContent,
      title: document.getElementById('version-btn').title,
    }));
    check(scope, 'the page shows the storage banner with its reason, and the version mark its warning',
      marks.banner && marks.reason.trim().length > 2 && marks.title.startsWith('Achtung'), JSON.stringify(marks));
    // Through the DOM: the banner lies over the toolbar.
    const [degradedDownload] = await Promise.all([
      o.page.waitForEvent('download', { timeout: 60000 }),
      o.page.evaluate(text => {
        const source = document.getElementById('source');
        source.value = text;
        source.dispatchEvent(new Event('input', { bubbles: true }));
        document.querySelector('.menu button[data-download="full"]').click();
      }, DOC_A).then(() => describeIfAsked(o.page)),
    ]);
    await degradedDownload.saveAs(degraded);
    // The banner lies over the "Editor" button, so it can be closed: with real
    // clicks, which only land on what is on top.
    const covered = await o.page.evaluate(() => {
      const r = document.getElementById('edit-btn').getBoundingClientRect();
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !!top && !!top.closest('#storage-error');
    });
    check(scope, 'the banner lies over the "Editor" button', covered);
    await o.page.click('#storage-error .storage-error-close');
    check(scope, 'its close button hides the banner', await o.page.evaluate(() => document.getElementById('storage-error').hidden));
    await o.page.click('#edit-btn', { timeout: 5000 });
    check(scope, 'the "Editor" button can then be clicked', await o.page.evaluate(() => !document.body.classList.contains('mode-view')));
    // The console says that storage is missing; that is this state. A page error would be something else.
    const pageErrors = o.errors.filter(e => !e.startsWith('console: '));
    check(scope, 'no page error', pageErrors.length === 0, pageErrors.join(' | '));
    await o.context.close();
    await checkAgainstBuiltFile(scope, browser, degraded, built, 1);

    // 7. saved with the licence view open, the one of read mode and the one in the toolbar
    scope = name + ' licence view open';
    const withView = path.join(dir, 'lizenz-offen.html');
    const licences = page => page.evaluate(() => Array.from(document.querySelectorAll('details.dokufix-licences')).map(d => d.open));
    o = await open(browser, opts.file);
    await o.page.click('body > details.dokufix-licences > summary');
    await o.page.click('#edit-btn');
    await o.page.fill('#source', DOC_A);
    await o.page.click('#header-actions > details.dokufix-licences > summary');
    const viewsOpen = await licences(o.page);
    await o.page.click('#download-btn');
    const [viewDownload] = await Promise.all([
      o.page.waitForEvent('download', { timeout: 60000 }),
      o.page.click('.menu button[data-download="full"]').then(() => describeIfAsked(o.page)),
    ]);
    await viewDownload.saveAs(withView);
    check(scope, 'both views were open when the file was saved', viewsOpen.length === 2 && viewsOpen.every(Boolean), JSON.stringify(viewsOpen));
    check(scope, 'and are still open in the running page', JSON.stringify(await licences(o.page)) === '[true,true]');
    check(scope, 'no page error', o.errors.length === 0, o.errors.join(' | '));
    await o.context.close();
    await checkAgainstBuiltFile(scope, browser, withView, built, 1);
    o = await open(browser, withView);
    s = await state(o.page);
    same(scope, 'the saved file holds document A', s.source, DOC_A);
    check(scope, 'opened, it has the link twice again, both closed', JSON.stringify(await licences(o.page)) === '[false,false]', JSON.stringify(await licences(o.page)));
    check(scope, 'no page error', o.errors.length === 0, o.errors.join(' | '));
    await o.context.close();

    // 8. saved with the search panel open and a term typed into it, which a
    // label of a Mermaid diagram holds as well (story 17: highlighted in its SVG)
    scope = name + ' search open';
    const withSearch = path.join(dir, 'suche-offen.html');
    const DOC_S = DOC_A + '\n## Fünf\n\n```mermaid\nflowchart LR\n  a[Abschnitt im Bild] --> b[Ende]\n```\n';
    const searchState = page => page.evaluate(() => {
      const p = document.querySelector('body > .search-panel');
      const h = window.CSS && CSS.highlights && CSS.highlights.get('search-hit');
      const live = h ? Array.from(h).filter(r => r.startContainer.isConnected) : [];
      return p ? { open: !p.hidden, term: p.querySelector('input').value, results: p.querySelectorAll('.search-results .search-result').length,
        highlighted: live.length, inSvg: live.filter(r => !!r.startContainer.parentElement.closest('svg')).length } : null;
    });
    o = await open(browser, opts.file);
    await o.page.evaluate(text => {
      const source = document.getElementById('source');
      source.value = text;
      source.dispatchEvent(new Event('input', { bubbles: true }));
      document.getElementById('render-btn').click();
    }, DOC_S);
    await o.page.waitForFunction(() => /Dokument A/.test(document.querySelector('#preview h1')?.textContent || '') &&
      !!document.querySelector('#preview figure.dokufix-diagram .dokufix-diagram-svg svg'), null, { timeout: 30000 });
    await o.page.evaluate(() => { if (document.activeElement) document.activeElement.blur(); });
    await o.page.keyboard.press('/');
    await o.page.keyboard.type('Abschnitt');
    await o.page.waitForFunction(() => document.querySelectorAll('body > .search-panel .search-results .search-result').length > 0, null, { timeout: 5000 }).catch(() => {});
    const searchOpen = await searchState(o.page);
    // Through the DOM: in read mode the toolbar is hidden, and leaving read mode closes the panel.
    const [searchDownload] = await Promise.all([
      o.page.waitForEvent('download', { timeout: 60000 }),
      o.page.evaluate(() => document.querySelector('.menu button[data-download="full"]').click()).then(() => describeIfAsked(o.page)),
    ]);
    await searchDownload.saveAs(withSearch);
    check(scope, 'the panel was open with a term, its results and its hits highlighted in the preview, one in the diagram\'s SVG, when the file was saved', !!searchOpen && searchOpen.open && searchOpen.term === 'Abschnitt' && searchOpen.results > 0 && searchOpen.highlighted >= searchOpen.results && searchOpen.inSvg >= 1, JSON.stringify(searchOpen));
    check(scope, 'and is still open in the running page', JSON.stringify(await searchState(o.page)) === JSON.stringify(searchOpen), JSON.stringify(await searchState(o.page)));
    // Without its scripts and styles: the page's script and the reader bundle in
    // its data block name the panel's classes, and so does the stylesheet. The
    // body kompakt packs into its data block is read unpacked.
    const withoutCode = file => {
      const text = fs.readFileSync(file, 'utf8');
      return (text + (kompaktBody(text) || '')).replace(/<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>/g, '');
    };
    // The code block of the document has its copy button in the running page (story 5.19), transient.
    const copyButtons = await o.page.evaluate(() => Array.from(document.querySelectorAll('#preview pre.dokufix-code > button.dokufix-code-copy')).map(b => b.hasAttribute('data-dokufix-transient')));
    check(scope, 'the running page has the copy button in the code block, transient', JSON.stringify(copyButtons) === '[true]', JSON.stringify(copyButtons));
    check(scope, 'the saved file holds no panel, no magnifier, no highlight and no copy button', !/search-panel|search-input|search-magnifier|search-hit|dokufix-code-copy/.test(withoutCode(withSearch)));
    // The read-only exports, with the panel open, then with it closed. The
    // term is typed again before each, so its hits are highlighted when the
    // download starts; the download renders the preview anew before it clones
    // it, so the ranges are over replaced nodes by the time the file is
    // written. What this shows: the open panel changes nothing of the files.
    // That the highlight never reaches the document is vergleich.mjs's check
    // of the DOM with the panel open.
    await o.page.clock.setFixedTime(new Date('2026-10-03T12:00:00+02:00'));
    const READONLY = ['readonly-open', 'readonly-slim', 'readonly-compact'];
    const exportAll = async (suffix, open) => {
      const out = {};
      for (const kind of READONLY){
        if (open){
          if (!(await searchState(o.page)).open){
            await o.page.evaluate(() => { if (document.activeElement) document.activeElement.blur(); });
            await o.page.keyboard.press('/');
          }
          await o.page.fill('body > .search-panel input', '');
          await o.page.fill('body > .search-panel input', 'Abschnitt');
          await o.page.waitForFunction(() => {
            const h = window.CSS && CSS.highlights && CSS.highlights.get('search-hit');
            return !!h && Array.from(h).some(r => r.startContainer.isConnected);
          }, null, { timeout: 5000 }).catch(() => {});
        }
        const at = await searchState(o.page);
        const [download] = await Promise.all([
          o.page.waitForEvent('download', { timeout: 60000 }),
          o.page.evaluate(k => document.querySelector('.menu button[data-download="' + k + '"]').click(), kind).then(() => describeIfAsked(o.page)),
        ]);
        const file = path.join(dir, kind + '-' + suffix + '.html');
        await download.saveAs(file);
        await o.page.waitForFunction(() => !document.querySelector('button[data-download]:disabled'));
        out[kind] = { file, state: at };
      }
      return out;
    };
    const whileOpen = await exportAll('suche-offen', true);
    await o.page.click('body > .search-panel .search-close');
    const afterClose = await exportAll('suche-zu', false);
    check(scope, 'nur-lesen, schlank and kompakt were started with the panel open and its hits highlighted, and the second time with it closed and nothing highlighted',
      READONLY.every(k => whileOpen[k].state.open && whileOpen[k].state.highlighted > 0 && !afterClose[k].state.open && afterClose[k].state.highlighted === 0),
      JSON.stringify(READONLY.map(k => [k, whileOpen[k].state, afterClose[k].state])));
    for (const kind of READONLY){
      const a = fs.readFileSync(whileOpen[kind].file), b = fs.readFileSync(afterClose[kind].file);
      check(scope, kind + ' written from the page with the panel open is the file written after it is closed, byte for byte, and holds no panel, no magnifier and no copy button',
        a.equals(b) && (kind !== 'readonly-compact' || kompaktBody(a.toString('utf8')) !== null) &&
        !/search-panel|search-input|search-magnifier|search-hit|dokufix-code-copy/.test(withoutCode(whileOpen[kind].file)), a.length + ' B and ' + b.length + ' B');
    }
    check(scope, 'no page error', o.errors.length === 0, o.errors.join(' | '));
    await o.context.close();
    await checkAgainstBuiltFile(scope, browser, withSearch, built, 1);
    o = await open(browser, withSearch);
    s = await state(o.page);
    same(scope, 'the saved file holds document A with its diagram', s.source, DOC_S);
    const reopened = await searchState(o.page);
    check(scope, 'opened, its panel is closed and empty', !!reopened && !reopened.open && reopened.term === '' && reopened.results === 0, JSON.stringify(reopened));
    check(scope, 'no page error', o.errors.length === 0, o.errors.join(' | '));
    await o.context.close();

    // 9. saved with the large view of a BPMN diagram open, at "150 %", its live viewer running
    scope = name + ' large view open';
    const withView9 = path.join(dir, 'grossansicht-offen.html');
    const DOC_D = DOC_A + '\n## Fünf\n\n```mermaid\nflowchart LR\n  a[Anfang] --> b[Ende]\n```\n\n## Sechs\n\n```bpmn\n' + BPMN_XML + '\n```\n';
    const FIG9 = '#preview figure.dokufix-diagram-bpmn';
    const viewState = (page, sel) => page.evaluate(sel => {
      const f = document.querySelector(sel);
      if (!f) return null;
      const zoom = f.querySelector('.dokufix-diagram-zoom:checked');
      return { open: f.querySelector('.dokufix-diagram-toggle').checked, zoom: zoom ? zoom.value : null,
               fixed: getComputedStyle(f.querySelector('.dokufix-diagram-view')).position === 'fixed',
               page: getComputedStyle(document.documentElement).overflow };
    }, sel);
    // The live viewer of the large view (story 2.11) and what bpmn-js leaves in <body>.
    const viewerState = page => page.evaluate(() => {
      const g = document.querySelector('.dokufix-diagram-live .djs-container > svg > g.viewport');
      const m = g ? (g.getAttribute('transform') || '').match(/-?\d+(?:\.\d+)?(?:e-?\d+)?/gi) || [] : [];
      return { viewer: !!g, scale: m.length >= 6 ? Number(m[0]) : null, lightbox: document.querySelectorAll('body > .bjs-powered-by-lightbox').length,
               cursor: Array.from(document.body.classList).filter(c => /^djs-cursor-/.test(c)).length > 0 };
    });
    o = await open(browser, opts.file);
    await o.page.evaluate(text => {
      const source = document.getElementById('source');
      source.value = text;
      source.dispatchEvent(new Event('input', { bubbles: true }));
      document.getElementById('render-btn').click();
    }, DOC_D);
    await o.page.waitForFunction(() => document.querySelectorAll('#preview figure.dokufix-diagram .dokufix-diagram-svg svg').length === 2, null, { timeout: 30000 });
    await o.page.click(FIG9 + ' .dokufix-diagram-stage');
    await o.page.waitForFunction(sel => !!document.querySelector(sel + ' .dokufix-diagram-hint'), FIG9, { timeout: 20000 }).catch(() => {});
    await o.page.click(FIG9 + ' .dokufix-diagram-step:nth-child(3)');
    // A drag that goes on while the file is saved, and the lightbox of the
    // logo open, by events, so the mouse stays free.
    await o.page.evaluate(sel => {
      const live = document.querySelector(sel + ' .dokufix-diagram-live');
      if (!live) return;
      const r = live.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      const at = dx => ({ bubbles: true, cancelable: true, button: 0, buttons: 1, clientX: x + dx, clientY: y, view: window });
      document.elementFromPoint(x, y).dispatchEvent(new MouseEvent('mousedown', at(0)));
      for (let dx = -5; dx >= -60; dx -= 5) document.dispatchEvent(new MouseEvent('mousemove', at(dx)));
      live.querySelector('.bjs-powered-by').click();
    }, FIG9);
    const viewOpen = await viewState(o.page, FIG9);
    const viewerOpen = await viewerState(o.page);
    // Story 7.3: Ctrl+S over the open view opens the dialog; Escape closes the dialog alone, the view stays.
    await o.page.keyboard.press('ControlOrMeta+s');
    const overView = await o.page.evaluate(() => document.getElementById('save-dialog').open);
    await o.page.keyboard.press('Escape');
    const afterEscape9 = await o.page.evaluate(() => document.getElementById('save-dialog').open);
    check(scope, 'Ctrl+S over the open view opens the dialog; Escape closes the dialog only, the view stays at "150 %"',
      overView && !afterEscape9 && JSON.stringify(await viewState(o.page, FIG9)) === JSON.stringify(viewOpen), JSON.stringify({ overView, afterEscape9 }));
    // Through the DOM: the view lies over the page, and in read mode the toolbar is hidden.
    const [viewDownload9] = await Promise.all([
      o.page.waitForEvent('download', { timeout: 60000 }),
      o.page.evaluate(() => document.querySelector('.menu button[data-download="full"]').click()).then(() => describeIfAsked(o.page)),
    ]);
    await viewDownload9.saveAs(withView9);
    check(scope, 'the view was open at "150 %" when the file was saved, over the window, the page not scrolling', JSON.stringify(viewOpen) === JSON.stringify({ open: true, zoom: '150', fixed: true, page: 'hidden' }), JSON.stringify(viewOpen));
    check(scope, 'its live viewer ran at scale 1.5, the lightbox of the logo open in <body> and a drag going on, the cursor class of bpmn-js on <body>',
      JSON.stringify(viewerOpen) === JSON.stringify({ viewer: true, scale: 1.5, lightbox: 1, cursor: true }), JSON.stringify(viewerOpen));
    check(scope, 'and all of it is still there in the running page', JSON.stringify(await viewState(o.page, FIG9)) === JSON.stringify(viewOpen) && JSON.stringify(await viewerState(o.page)) === JSON.stringify(viewerOpen),
      JSON.stringify([await viewState(o.page, FIG9), await viewerState(o.page)]));
    await o.page.evaluate(() => document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0 })));
    const pictureButtons = page => page.evaluate(() => Array.from(document.querySelectorAll('figure.dokufix-diagram > .dokufix-diagram-downloads > button'))
      .map(b => b.textContent + ' ' + b.hasAttribute('data-dokufix-transient')));
    check(scope, 'the running page has the picture button below each diagram, transient', JSON.stringify(await pictureButtons(o.page)) === '[".svg true",".svg true"]', JSON.stringify(await pictureButtons(o.page)));
    check(scope, 'no page error', o.errors.length === 0, o.errors.join(' | '));
    await o.context.close();
    // The file saved with the viewer open is the built file, apart from the listed differences, as every saved file is.
    await checkAgainstBuiltFile(scope, browser, withView9, built, 1);
    o = await open(browser, withView9);
    s = await state(o.page);
    same(scope, 'the saved file holds the document with its diagrams', s.source, DOC_D);
    await o.page.waitForFunction(() => document.querySelectorAll('#preview figure.dokufix-diagram .dokufix-diagram-svg svg').length === 2, null, { timeout: 30000 }).catch(() => {});
    const closed9 = await viewState(o.page, FIG9);
    check(scope, 'opened, its BPMN diagram is closed, at "Einpassen", and the page scrolls', JSON.stringify(closed9) === JSON.stringify({ open: false, zoom: 'fit', fixed: false, page: 'visible' }), JSON.stringify(closed9));
    const viewerClosed = await viewerState(o.page);
    check(scope, 'opened, no viewer runs, and nothing of bpmn-js is in <body>', JSON.stringify(viewerClosed) === JSON.stringify({ viewer: false, scale: null, lightbox: 0, cursor: false }), JSON.stringify(viewerClosed));
    check(scope, 'opened, it shows the picture button below each diagram again', JSON.stringify(await pictureButtons(o.page)) === '[".svg true",".svg true"]', JSON.stringify(await pictureButtons(o.page)));
    check(scope, 'no page error', o.errors.length === 0, o.errors.join(' | '));
    await o.context.close();

    // 10. saved and exported after a click on a result of the search opened the metadata panel
    scope = name + ' metadata panel opened by the search';
    const withMeta = path.join(dir, 'metadaten-offen.html');
    const metaState = page => page.evaluate(() => {
      const d = document.querySelector('#preview details.dokufix-frontmatter');
      const p = document.querySelector('body > .search-panel');
      return { panel: !!d, open: !!d && d.open, search: !!p && !p.hidden };
    });
    const META_RESULT = 'body > .search-panel .search-results .search-result';
    // The search opened, "version" typed, which only the panel holds in B, and its result clicked.
    const openByClick = async () => {
      await o.page.evaluate(() => { if (document.activeElement) document.activeElement.blur(); });
      if (!(await searchState(o.page)).open) await o.page.keyboard.press('/');
      await o.page.fill('body > .search-panel input', '');
      await o.page.fill('body > .search-panel input', 'version');
      await o.page.waitForFunction(sel => Array.from(document.querySelectorAll(sel + ' .search-kind')).some(k => k.textContent === 'Metadaten: '), META_RESULT, { timeout: 5000 }).catch(() => {});
      await o.page.locator(META_RESULT, { hasText: 'Metadaten: ' }).first().click({ timeout: 5000 }).catch(() => {});
      return metaState(o.page);
    };
    o = await open(browser, opts.file);
    await o.page.evaluate(text => {
      const source = document.getElementById('source');
      source.value = text;
      source.dispatchEvent(new Event('input', { bubbles: true }));
      document.getElementById('render-btn').click();
    }, DOC_B);
    await o.page.waitForFunction(() => /Dokument B/.test(document.querySelector('#preview h1')?.textContent || '') && !!document.querySelector('#preview details.dokufix-frontmatter'), null, { timeout: 30000 });
    await o.page.clock.setFixedTime(new Date('2026-10-03T12:00:00+02:00'));
    const OPENED = JSON.stringify({ panel: true, open: true, search: true });
    const metaOpen = await openByClick();
    // Through the DOM: in read mode the toolbar is hidden, and leaving read mode closes the search.
    const [metaDownload] = await Promise.all([
      o.page.waitForEvent('download', { timeout: 60000 }),
      o.page.evaluate(() => document.querySelector('.menu button[data-download="full"]').click()).then(() => describeIfAsked(o.page)),
    ]);
    await metaDownload.saveAs(withMeta);
    check(scope, 'the metadata panel, closed at first, was opened by a click on its result in the search when the file was saved', JSON.stringify(metaOpen) === OPENED, JSON.stringify(metaOpen));
    // The read-only exports after such a click, then with the panel and the search closed, byte for byte the same.
    const metaExports = {};
    for (const kind of READONLY){
      const out = {};
      for (const [suffix, byClick] of [['metadaten-offen', true], ['metadaten-zu', false]]){
        let at;
        if (byClick) at = await openByClick();
        else {
          await o.page.evaluate(() => { const d = document.querySelector('#preview details.dokufix-frontmatter'); if (d) d.open = false; });
          if ((await searchState(o.page)).open) await o.page.click('body > .search-panel .search-close');
          at = await metaState(o.page);
        }
        const [download] = await Promise.all([
          o.page.waitForEvent('download', { timeout: 60000 }),
          o.page.evaluate(k => document.querySelector('.menu button[data-download="' + k + '"]').click(), kind).then(() => describeIfAsked(o.page)),
        ]);
        const file = path.join(dir, kind + '-' + suffix + '.html');
        await download.saveAs(file);
        await o.page.waitForFunction(() => !document.querySelector('button[data-download]:disabled'));
        out[suffix] = { file, state: at };
      }
      metaExports[kind] = out;
    }
    check(scope, 'nur-lesen, schlank and kompakt were started once with the panel opened by a click on its result, and once with the panel and the search closed',
      READONLY.every(k => JSON.stringify(metaExports[k]['metadaten-offen'].state) === OPENED && JSON.stringify(metaExports[k]['metadaten-zu'].state) === JSON.stringify({ panel: true, open: false, search: false })),
      JSON.stringify(READONLY.map(k => [k, metaExports[k]['metadaten-offen'].state, metaExports[k]['metadaten-zu'].state])));
    for (const kind of READONLY){
      const a = fs.readFileSync(metaExports[kind]['metadaten-offen'].file), b = fs.readFileSync(metaExports[kind]['metadaten-zu'].file);
      const text = a.toString('utf8');
      // kompakt carries its document packed; the others show the panel closed.
      const closedPanel = kind === 'readonly-compact' || (/<details class="dokufix-frontmatter">/.test(text) && !/<details class="dokufix-frontmatter"[^>]*\bopen\b/.test(text));
      check(scope, kind + ' written after the click is the file written with the panel closed, byte for byte, its panel closed',
        a.equals(b) && closedPanel, a.length + ' B and ' + b.length + ' B, panel closed ' + closedPanel);
    }
    check(scope, 'no page error', o.errors.length === 0, o.errors.join(' | '));
    await o.context.close();
    await checkAgainstBuiltFile(scope, browser, withMeta, built, 1);
    o = await open(browser, withMeta);
    s = await state(o.page);
    same(scope, 'the saved file holds document B', s.source, DOC_B);
    await o.page.waitForFunction(() => !!document.querySelector('#preview details.dokufix-frontmatter'), null, { timeout: 30000 }).catch(() => {});
    const reopenedMeta = await metaState(o.page);
    check(scope, 'opened, its metadata panel is closed', JSON.stringify(reopenedMeta) === JSON.stringify({ panel: true, open: false, search: false }), JSON.stringify(reopenedMeta));
    check(scope, 'no page error', o.errors.length === 0, o.errors.join(' | '));
    await o.context.close();

    // 4. a demo text that contains markup
    scope = name + ' demo text with markup';
    o = await open(browser, demoFile);
    s = await state(o.page);
    same(scope, 'the editor holds the demo text unchanged', s.source, demoWithMarkup);
    check(scope, 'no page error', o.errors.length === 0, o.errors.join(' | '));
    await o.context.close();

    // 11. a file written by the script for language models (epic 3, story 1)
    scope = name + ' file of the script';
    const injected = path.join(dir, 'skript-injiziert.dokufix.html'), injectedSaved = path.join(dir, 'skript-gespeichert.html');
    const markdown = path.join(dir, 'skript.md');
    fs.writeFileSync(markdown, SKRIPT_DOC);
    const injecting = spawnSync('python3', [SKRIPT, 'inject', markdown, injected], { encoding: 'utf8' });
    check(scope, 'inject writes the file', injecting.status === 0 && fs.existsSync(injected), injecting.stderr || String(injecting.error));
    if (fs.existsSync(injected)){
      o = await open(browser, injected);
      s = await state(o.page);
      same(scope, 'opened, the editor holds the Markdown with LF line endings', s.source, SKRIPT_DOC_LF);
      check(scope, 'the preview shows its heading', s.h1 === 'Vom Skript', JSON.stringify(s.h1));
      check(scope, 'version v0, not marked as changed', s.version === 'v0' && !s.dirty, JSON.stringify({ version: s.version, dirty: s.dirty }));
      same(scope, '"Mehr" offers no "Beispiel laden", though the file carries the demo block of the built file', (await moreItems(o.page)).join(), 'new-btn,numbering-btn');
      await saveWithEditor(o.page, injectedSaved);
      check(scope, 'no page error', o.errors.length === 0, o.errors.join(' | '));
      await o.context.close();
      for (const [label, file] of [['the injected file', injected], ['the file saved in the editor', injectedSaved]]){
        const r = spawnSync('python3', [SKRIPT, 'extract', file], { encoding: 'utf8' });
        check(scope, 'extract of ' + label + ' exits 0', r.status === 0, r.stderr);
        same(scope, 'extract of ' + label + ' returns the Markdown with LF line endings', r.stdout, SKRIPT_DOC_LF);
      }
      check(scope, 'the file saved in the editor holds {"gz": …}', blockText(fs.readFileSync(injectedSaved, 'utf8'), 'dokufix-source').gz === true);
      check(scope, 'the file saved in the editor has no demo block', !fs.readFileSync(injectedSaved, 'utf8').includes('id="dokufix-demo"'));
    }
    // Into an existing file (story 3.8): a copy of generation 2, v2, given an
    // image of its own that the blank does not hold, gets a document that shows it.
    const into = path.join(dir, 'skript-in-generation-2.html');
    const gen2Text = fs.readFileSync(gen2, 'utf8'), assets = dataBlock(gen2Text, 'dokufix-assets');
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    const own = crypto.createHash('sha256').update(png).digest('hex');
    const withOwn = gen2Text.replace(assets, () => JSON.stringify({ ...JSON.parse(assets), [own]: { m: 'image/png', d: png.toString('base64') } }));
    fs.writeFileSync(into, withOwn);
    const intoDoc = SKRIPT_DOC_LF.replace('## Zweitens', '## Zweitens\n\n![Ein Bild der Datei](#asset-' + own + ')');
    fs.writeFileSync(markdown, intoDoc);
    const injectingInto = spawnSync('python3', [SKRIPT, 'inject', markdown, into], { encoding: 'utf8' });
    check(scope, 'inject into generation 2 exits 0', injectingInto.status === 0, injectingInto.stderr || String(injectingInto.error));
    same(scope, 'its #dokufix-history and #dokufix-assets, its own image among them, are as they were, byte for byte',
      ['dokufix-history', 'dokufix-assets'].map(id => dataBlock(fs.readFileSync(into, 'utf8'), id)).join('\n'),
      ['dokufix-history', 'dokufix-assets'].map(id => dataBlock(withOwn, id)).join('\n'));
    o = await open(browser, into);
    s = await state(o.page);
    same(scope, 'opened, the editor holds the new document', s.source, intoDoc);
    check(scope, 'version v2 with both versions, not marked as changed', s.version === 'v2' && !s.dirty && await entries(o) === 2, JSON.stringify({ version: s.version, dirty: s.dirty }));
    const shown = await shownImages(o.page, '#preview img');
    check(scope, 'its own image, which the blank does not hold, is shown', shown.length === 1 && allShown(shown), JSON.stringify(shown));
    check(scope, 'no page error', o.errors.length === 0, o.errors.join(' | '));
    await o.context.close();
    const back = spawnSync('python3', [SKRIPT, 'extract', into], { encoding: 'utf8' });
    same(scope, 'extract returns the new document', back.stdout, intoDoc);
    // Story 3.11: the Markdown of the demo text's nur-lesen, changed, injected into a copy of its file with editor.
    const partsInto = path.join(dir, 'teile-injiziert.html'), partsEditor = path.join(dir, 'teile-mit-editor.html');
    fs.copyFileSync(partsEditor, partsInto);
    const fromOpen = spawnSync('python3', [SKRIPT, 'extract', path.join(dir, 'teile-readonly-open.html')], { encoding: 'utf8' });
    check(scope, 'extract of the demo text\'s nur-lesen exits 0', fromOpen.status === 0, fromOpen.stderr || String(fromOpen.error));
    same(scope, 'extract of the demo text\'s nur-lesen gives the demo text', fromOpen.stdout, demo);
    const changedDoc = fromOpen.stdout + '\nVom Skript geändert.\n';
    fs.writeFileSync(markdown, changedDoc);
    const injectingParts = spawnSync('python3', [SKRIPT, 'inject', markdown, partsInto], { encoding: 'utf8' });
    check(scope, 'inject of the changed Markdown of nur-lesen into its file with editor exits 0', injectingParts.status === 0, injectingParts.stderr || String(injectingParts.error));
    same(scope, 'its #dokufix-history and #dokufix-assets are as they were, byte for byte',
      ['dokufix-history', 'dokufix-assets'].map(id => dataBlock(fs.readFileSync(partsInto, 'utf8'), id)).join('\n'),
      ['dokufix-history', 'dokufix-assets'].map(id => dataBlock(fs.readFileSync(partsEditor, 'utf8'), id)).join('\n'));
    o = await open(browser, partsInto);
    s = await state(o.page);
    same(scope, 'opened, the editor holds the changed document', s.source, changedDoc);
    const injectedParts = await o.page.evaluate(() => document.querySelectorAll('#preview details.dokufix-frontmatter').length);
    const injectedImages = await shownImages(o.page, '#preview img');
    check(scope, 'not marked as changed, a panel for each part, the image shown', !s.dirty && injectedParts === 2 && allShown(injectedImages), JSON.stringify({ dirty: s.dirty, panels: injectedParts, images: injectedImages }));
    check(scope, 'no page error', o.errors.length === 0, o.errors.join(' | '));
    await o.context.close();
    // Images through inject (story 3.9): a PNG beside the Markdown, named three ways: inline with
    // a title, by a reference-style definition, in an <img> with a width.
    const withImage = path.join(dir, 'skript-mit-bild.dokufix.html'), imageExport = path.join(dir, 'skript-mit-bild-nur-lesen.html');
    const imageCompact = path.join(dir, 'skript-mit-bild-kompakt.html');
    fs.writeFileSync(path.join(dir, 'skript-bild.png'), png);
    const imageDoc = SKRIPT_DOC_LF.replace('## Zweitens', '## Zweitens\n\n![Ein Bild daneben](skript-bild.png "Mit Titel")\n\n' +
      '![Noch einmal][bild]\n\n<img src="skript-bild.png" width="40" alt="Klein">\n\n[bild]: skript-bild.png');
    const imageWant = imageDoc.replaceAll('skript-bild.png', '#asset-' + own);
    fs.writeFileSync(markdown, imageDoc);
    const injectingImage = spawnSync('python3', [SKRIPT, 'inject', markdown, withImage], { encoding: 'utf8' });
    check(scope, 'inject of a Markdown that names a PNG beside it exits 0', injectingImage.status === 0, injectingImage.stderr || String(injectingImage.error));
    if (injectingImage.status === 0){
      o = await open(browser, withImage);
      s = await state(o.page);
      same(scope, 'opened, the editor holds the document with the reference pointed at the asset', s.source, imageWant);
      const embedded = await shownImages(o.page, '#preview img');
      check(scope, 'the embedded image is shown three times, inline with its title, by reference and as <img>', embedded.length === 3 && allShown(embedded) && embedded[0].title === 'Mit Titel', JSON.stringify(embedded));
      await exportReadonly(o.page, 'readonly-open', imageExport);
      await exportReadonly(o.page, 'readonly-compact', imageCompact);
      check(scope, 'no page error', o.errors.length === 0, o.errors.join(' | '));
      await o.context.close();
      check(scope, 'nur-lesen of it holds the PNG byte for byte', fs.readFileSync(imageExport, 'utf8').includes('data:image/png;base64,' + png.toString('base64')));
      const exportContext = await browser.newContext();
      const exportPage = await exportContext.newPage(), exportErrors = [];
      exportPage.on('pageerror', e => exportErrors.push(String(e)));
      await exportPage.goto(pathToFileURL(imageExport).href);
      const exported = await shownImages(exportPage, 'main img');
      check(scope, 'opened, nur-lesen shows the image three times', exported.length === 3 && allShown(exported), JSON.stringify(exported));
      check(scope, 'no page error in nur-lesen', exportErrors.length === 0, exportErrors.join(' | '));
      await exportContext.close();
      same(scope, 'extract returns the reference to the asset', spawnSync('python3', [SKRIPT, 'extract', withImage], { encoding: 'utf8' }).stdout, imageWant);
      // Story 3.11: its Markdown from nur-lesen and from kompakt, into a new file with the images of the export;
      // the blank does not hold the PNG.
      for (const [label, file] of [['nur-lesen', imageExport], ['kompakt', imageCompact]]){
        const md = path.join(dir, 'aus-' + label + '.md'), fresh = path.join(dir, 'skript-bilder-aus-' + label + '.dokufix.html');
        const fromExport = spawnSync('python3', [SKRIPT, 'extract', file], { encoding: 'utf8' }).stdout;
        same(scope, 'extract of ' + label + ' returns the reference to the asset', fromExport, imageWant);
        fs.writeFileSync(md, fromExport);
        const r = spawnSync('python3', [SKRIPT, 'inject', md, fresh, '--images-from', file], { encoding: 'utf8' });
        check(scope, 'inject --images-from ' + label + ' into a new file exits 0', r.status === 0, r.stderr || String(r.error));
        if (r.status !== 0) continue;
        const asset = JSON.parse(dataBlock(fs.readFileSync(fresh, 'utf8'), 'dokufix-assets'))[own];
        check(scope, 'the new file holds the PNG from ' + label + ' under its hash, byte for byte', asset && asset.m === 'image/png' && asset.d === png.toString('base64'), JSON.stringify(asset));
        o = await open(browser, fresh);
        const fromImages = await shownImages(o.page, '#preview img');
        check(scope, 'opened, the new file from ' + label + ' shows the image three times', fromImages.length === 3 && allShown(fromImages), JSON.stringify(fromImages));
        check(scope, 'no page error', o.errors.length === 0, o.errors.join(' | '));
        await o.context.close();
      }
    }
  } finally {
    await browser.close();
  }
}

// ---------- main ----------
const opts = parseArgs(process.argv.slice(2));
// The libraries, served to every context from tests/.cdn/ (tests/cdn.mjs); a
// missing one is fetched once, before anything is built.
let libraries;
try { libraries = await prepareLibraries(opts.file); }
catch (e){ console.error(e.message); process.exit(1); }
fs.rmSync(opts.out, { recursive: true, force: true });
fs.mkdirSync(opts.out, { recursive: true });

// The build for step 4: a copy of src/ with more in its demo text.
const srcCopy = path.join(opts.out, 'src');
fs.cpSync(path.join(root, 'src'), srcCopy, { recursive: true });
const demoWithMarkup = fs.readFileSync(path.join(srcCopy, 'demo.md'), 'utf8') + DEMO_EXTRA;
fs.writeFileSync(path.join(srcCopy, 'demo.md'), demoWithMarkup);
const demoFile = path.join(opts.out, 'demo-mit-markup.html');
const built = spawnSync(process.execPath, [path.join(root, 'build.mjs'), '--src', srcCopy, '--out', demoFile], { encoding: 'utf8' });
if (built.status !== 0){
  console.error('could not build the file for the demo text with markup:\n' + built.stderr);
  process.exit(1);
}
fs.rmSync(srcCopy, { recursive: true });

const names = opts.browser === 'all' ? ['chromium', 'firefox'] : [opts.browser];
// The browsers run side by side, each in its own folder. Their checks land in
// one list in the order they happen; the report lists them per browser.
await Promise.all(names.map(name => runBrowser(name, opts, demoFile, demoWithMarkup)));

const byBrowser = r => names.findIndex(n => r.scope.startsWith(n));
results.sort((a, b) => byBrowser(a) - byBrowser(b));
const failed = results.filter(r => !r.ok);
for (const r of results) console.log((r.ok ? 'ok    ' : 'FAIL  ') + r.scope + ': ' + r.name + (r.detail ? ' — ' + r.detail : ''));
console.log('\n' + (results.length - failed.length) + ' of ' + results.length + ' green; saved files: ' + opts.out);
console.log(librariesLine(libraries));
// A library the page asked for that is not pinned in the file under test was not fetched.
if (libraries.refused.length) console.log('refused, not pinned in the file under test: ' + libraries.refused.join(', '));
process.exit(failed.length || libraries.refused.length ? 1 : 0);
