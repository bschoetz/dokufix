import { sourceEl, btnEl } from './dom.js';
import { licencesHtml } from './licences.js';
import { state } from './state.js';
import { scheduleSave, updateDirtyState } from './persistence.js';
import { render, scheduleRender } from './render.js';
import { TRANSIENT_ATTR } from './transient.js';
import { landInEditor, landInReader, readerPlace, newSwitch, isLastSwitch } from './place.js';

// --- "Aktualisieren" in the preview's head, and typing -----------
// Typing schedules a render after a pause (story 7.6); the button and
// Ctrl+Enter render at once, and cancel it.
export function registerEditorInput(){
  btnEl.addEventListener('click', () => render());

  sourceEl.addEventListener('input', () => { scheduleSave(); updateDirtyState(); scheduleRender(); });
  sourceEl.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      render();
    }
  });
}

// "Neues Dokument" and "Beispiel laden" in "Mehr" (story 7.5): the whole text
// of the source is replaced through the textarea's own undo, so `input` fires
// (draft, state line) and Ctrl+Z brings the text before back. No question.
function replaceSource(text){
  sourceEl.focus();
  if (sourceEl.value !== text){
    sourceEl.select();
    if (!document.execCommand(text ? 'insertText' : 'delete', false, text) || sourceEl.value !== text){
      // No execCommand: no undo, but the draft is saved all the same.
      sourceEl.value = text;
      sourceEl.dispatchEvent(new Event('input'));
    }
  }
  render();
}
export function registerNewAndSample(){
  document.getElementById('new-btn').addEventListener('click', () => replaceSource(''));
  document.getElementById('sample-btn').addEventListener('click', () => replaceSource(state.demoText));
}

// --- Gliederungsnummerierung (Heading numbering) ----------------
// "Überschriften nummerieren" in "Mehr", a checkbox item: aria-checked, and
// app.css shows its check mark.
const NUMBERING_KEY = 'dokufix-poc-numbering';
const numberingBtn  = document.getElementById('numbering-btn');
function applyNumbering(on){
  document.body.classList.toggle('numbered', on);
  numberingBtn.setAttribute('aria-checked', String(on));
  try { localStorage.setItem(NUMBERING_KEY, on ? '1' : '0'); } catch(e){}
}
export function registerNumbering(){
  numberingBtn.addEventListener('click', () => {
    applyNumbering(!document.body.classList.contains('numbered'));
  });
  // Restore saved preference on load
  try {
    if (localStorage.getItem(NUMBERING_KEY) === '1') applyNumbering(true);
  } catch(e){}
}

// Hamburger menu (mobile)
export function registerHamburger(){
  const hamburgerBtn  = document.getElementById('hamburger');
  const headerActions = document.getElementById('header-actions');
  hamburgerBtn.addEventListener('click', e => {
    e.stopPropagation();
    const willOpen = !headerActions.classList.contains('open');
    headerActions.classList.toggle('open', willOpen);
    hamburgerBtn.setAttribute('aria-expanded', String(willOpen));
  });
  document.addEventListener('click', e => {
    if (!headerActions.contains(e.target) && e.target !== hamburgerBtn){
      headerActions.classList.remove('open');
      hamburgerBtn.setAttribute('aria-expanded', 'false');
    }
  });
}

// View / Editor toggle
export function registerViewToggle(){
  const viewBtn = document.getElementById('view-btn');
  const editBtn = document.getElementById('edit-btn');
  viewBtn.addEventListener('click', async () => {
    const n = newSwitch();
    await render();              // make sure preview reflects latest source
    if (!isLastSwitch(n)) return;
    document.body.classList.add('mode-view');
    // At the heading of the cursor's section (story 7.6), else the top.
    await landInReader(n);
  });
  editBtn.addEventListener('click', leaveReadModeLogged);
}

// Read mode is left, the focus goes to the source, and the preview shows the
// draft again where it showed the file's document (story 7.4). Source and
// preview land at the heading the reader was under (story 7.6); where the
// file's document was shown, at the heading of the same id in the draft.
async function leaveReadMode(){
  const n = newSwitch(), { i, id } = readerPlace(), shownFile = state.showFile;
  document.body.classList.remove('mode-view');
  sourceEl.focus({ preventScroll: true });
  if (shownFile){
    state.showFile = false;
    updateDirtyState();
    await render();
  }
  await landInEditor(i, shownFile && id, n);
}
// A listener and Escape ignore the promise: what fails is logged, not unhandled.
const leaveReadModeLogged = () => leaveReadMode().catch(err => console.error('Leaving read mode failed:', err));

// The step of Escape (src/app/escape.js), the last of the list: read mode is
// left, as by "Editor ↩".
export const readModeStep = {
  applies: () => document.body.classList.contains('mode-view'),
  close: leaveReadModeLogged,
};

// The line over a draft in read mode (story 7.4): its button shows the file's
// document or the draft again. View only: the source and IndexedDB keep the draft.
export function registerDraftLine(){
  document.querySelector('#draft-line button').addEventListener('click', () => {
    state.showFile = !state.showFile;
    updateDirtyState();
    render();
  });
}

// "Lizenzhinweise": the link and its view (licences.js). It is frame, not
// document, so it stands twice: in the toolbar, as the first of the actions,
// and in the page itself for read mode, where the toolbar is hidden. Both are
// made here, at load, and marked transient: a saved file takes neither along,
// so it stays the built file, and an open view does not travel. The list
// exists once in the file, in the script. Opening and closing is the
// <details> element's own; there is no listener.
export function registerLicences(){
  const make = () => {
    const holder = document.createElement('template');
    holder.innerHTML = licencesHtml();
    const el = holder.content.firstElementChild;
    el.setAttribute(TRANSIENT_ATTR, '');
    return el;
  };
  document.getElementById('header-actions').prepend(make());
  const editBtn = document.getElementById('edit-btn');
  editBtn.parentNode.insertBefore(make(), editBtn);
}
