import { sourceEl, previewEl } from './dom.js';
import { documentHeadings, headingLabelText } from './toc.js';
import { sourceHeadings } from './frontmatter.js';
import { READING_LINE_RATIO } from './rail.js';

// --- The place: source and preview by their headings (story 7.6) ----------
// The two halves of the editor and the reading view know of each other by
// headings, not lines: the n-th heading of the preview, as documentHeadings()
// counts them, pairs with the n-th heading line of the source the preview was
// rendered from, as sourceHeadings() finds them. Where the counts differ
// (setext or raw HTML headings, `- # x`, …), or a pair's texts do not agree,
// nothing is coupled: no mark, the click does nothing, a switch lands at the
// top. See src/README.md, "The preview and the place".
//
// sectionAt() is pure logic; the rest runs from listeners and the mode switch,
// so it uses the page. Design F of the reading experience calls the same.

// The editor's, not the document's: no export carries it (removeMark()).
export const MARK_CLASS = 'place-mark';
const FOLLOW_KEY = 'dokufix-poc-follow';
const followBtn = document.getElementById('follow-btn');
const stateEl = document.getElementById('preview-state');

// The headings of the source of the last render that ended, [{ offset, text }],
// and whether the preview shows the source as it is now. One flag; the state
// word in the preview's head only shows it.
let rendered = [], current = true;
export function setCurrent(on){
  current = on;
  stateEl.textContent = on ? 'aktuell' : 'nicht aktuell';
}
// A render begins: until it ends the preview's headings are not those of
// `rendered`. The state word stays as it is.
export function renderStarts(){ current = false; }
// A render ended un-aborted with `source`; `upToDate` where it is the editor's text now.
export function noteRender(source, upToDate){
  rendered = sourceHeadings(source);
  if (upToDate) setCurrent(true);
}

// The index of the section an offset of the source stands in: the last
// heading at or before it; -1 above the first.
export function sectionAt(headings, offset){
  let i = -1;
  while (i + 1 < headings.length && headings[i + 1].offset <= offset) i++;
  return i;
}

// Letters and digits only: the label of a preview heading lacks the
// Markdown of its source (link targets, footnote references, a chip's words),
// so its letters must stand, in order, among the source heading's.
const letters = t => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
function agrees(label, text){
  const a = letters(label), b = letters(text.replace(/\s+#+$/, ''));
  let j = 0;
  for (const ch of b) if (ch === a[j]) j++;
  return j === a.length;
}

// The preview's headings, where the preview is current and they pair with the
// source's, by count and by text; else null.
function shownHeadings(){
  if (!current) return null;
  const shown = documentHeadings(previewEl);
  return shown.length && shown.length === rendered.length && shown.every((h, i) => agrees(headingLabelText(h), rendered[i].text)) ? shown : null;
}

// The heading the reader of the reading view is under: the last at or above
// the reading line of the rail; -1 before the first.
export function headingAt(root, y){
  let i = -1;
  documentHeadings(root).forEach((h, n) => { if (h.getBoundingClientRect().top <= y) i = n; });
  return i;
}

const editing = () => !document.body.classList.contains('mode-view');
const following = () => followBtn.getAttribute('aria-checked') === 'true';

// The mark on the preview's heading of the cursor's section. While the
// preview is not current the offsets may be wrong: the mark stays where it is
// until the next render (render.js calls this at its end).
export function markSection(){
  if (!editing() || !current) return;
  const shown = shownHeadings();
  const i = shown ? sectionAt(rendered, sourceEl.selectionStart) : -1;
  previewEl.querySelectorAll('.' + MARK_CLASS).forEach(h => { if (h !== shown?.[i]) h.classList.remove(MARK_CLASS); });
  if (i < 0) return;
  shown[i].classList.add(MARK_CLASS);
  if (!following()) return;
  // "Mitscrollen": the section brought into view where none of it shows.
  const pane = previewEl.getBoundingClientRect(), top = shown[i].getBoundingClientRect().top;
  const bottom = i + 1 < shown.length ? shown[i + 1].getBoundingClientRect().top : previewEl.scrollHeight - previewEl.scrollTop + pane.top;
  if (bottom <= pane.top || top >= pane.bottom) previewScrollTo(shown[i]);
}

function previewScrollTo(h){
  previewEl.scrollTop += h ? h.getBoundingClientRect().top - previewEl.getBoundingClientRect().top - 16 : -previewEl.scrollTop;
}

// The top of the line at `offset` in the textarea's scroll content: a mirror
// with the textarea's width, font and padding holds the text before it. The
// textarea wraps softly, so line × line height would be wrong.
function sourceTop(offset){
  const c = getComputedStyle(sourceEl), m = document.createElement('div');
  for (const p of ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'fontVariant', 'fontStretch', 'fontFeatureSettings', 'lineHeight', 'letterSpacing',
    'wordSpacing', 'wordBreak', 'textTransform', 'textIndent', 'tabSize', 'paddingTop', 'paddingLeft', 'paddingRight'])
    m.style[p] = c[p];
  Object.assign(m.style, { position: 'absolute', visibility: 'hidden', left: '-99999px', top: '0', boxSizing: 'border-box',
    width: sourceEl.clientWidth + 'px', whiteSpace: 'pre-wrap', overflowWrap: 'break-word', paddingBottom: '0', border: '0' });
  m.textContent = sourceEl.value.slice(0, offset);
  document.body.append(m);
  const top = m.offsetHeight - parseFloat(c.paddingTop);
  m.remove();
  return top;
}

// The cursor on the heading's line of the source, scrolled near the top;
// without a heading (-1) the top of the source.
function landSource(i){
  const offset = i < 0 ? 0 : rendered[i].offset;
  if (document.activeElement !== sourceEl) sourceEl.focus({ preventScroll: true });
  sourceEl.setSelectionRange(offset, offset);
  sourceEl.scrollTop = i < 0 ? 0 : sourceTop(offset);
}

// A render puts its images in anew, and they load after it: a landing waits
// for them, or a picture above the heading moves it down when it arrives; at
// most 1 s, for an image that never comes.
function imagesLoaded(){
  const all = Promise.all(Array.from(previewEl.querySelectorAll('img'), img => img.complete ? null : img.decode().catch(() => {})));
  return Promise.race([all, new Promise(resolve => setTimeout(resolve, 1000))]);
}

// Each switch of mode takes a number; a landing that waited goes on only
// while its switch is the last one and the mode is still the one it lands in.
let switches = 0;
export const newSwitch = () => ++switches;
export const isLastSwitch = n => n === switches;

// Read → edit: source and preview at the heading `i` of the preview; the
// heading's id where the preview showed another text before (story 7.4).
export async function landInEditor(i, id, n){
  await imagesLoaded();
  if (!isLastSwitch(n) || !editing()) return;
  const shown = shownHeadings();
  if (shown && id) i = shown.findIndex(h => h.id === id);
  if (!shown) i = -1;
  landSource(i);
  previewScrollTo(shown && i >= 0 ? shown[i] : null);
  markSection();
}

// Edit → read: the reading view at the heading of the cursor's section.
export async function landInReader(n){
  await imagesLoaded();
  if (!isLastSwitch(n) || editing()) return;
  const shown = shownHeadings();
  const i = shown ? sectionAt(rendered, sourceEl.selectionStart) : -1;
  window.scrollTo(0, i < 0 ? 0 : shown[i].getBoundingClientRect().top + window.scrollY - 24);
  previewEl.scrollTop = 0;
}

// Where the reader of the reading view is: the index of the heading, and its id.
export function readerPlace(){
  const i = headingAt(previewEl, window.innerHeight * READING_LINE_RATIO);
  return { i, id: i < 0 ? '' : documentHeadings(previewEl)[i].id };
}

// An export carries no mark.
export function removeMark(root){
  root.querySelectorAll('.' + MARK_CLASS).forEach(h => h.classList.remove(MARK_CLASS));
}

function applyFollow(on){
  followBtn.setAttribute('aria-checked', String(on));
  try { localStorage.setItem(FOLLOW_KEY, on ? '1' : '0'); } catch(e){}
}

export function registerPlace(){
  // The cursor moved: the mark follows.
  sourceEl.addEventListener('keyup', markSection);
  sourceEl.addEventListener('click', markSection);
  // A click on a preview heading in edit mode: the cursor to its line. Not
  // while text is selected (the reader copies), not on a link in the heading.
  previewEl.addEventListener('click', e => {
    const h = e.target.closest('h1, h2, h3, h4, h5, h6');
    if (!editing() || !h || e.target.closest('a') || String(getSelection())) return;
    const shown = shownHeadings(), i = shown ? shown.indexOf(h) : -1;
    if (i < 0) return;
    landSource(i);
    markSection();
  });
  followBtn.addEventListener('click', () => applyFollow(!following()));
  try { if (localStorage.getItem(FOLLOW_KEY) === '0') followBtn.setAttribute('aria-checked', 'false'); } catch(e){}
}
