import { gzipB64 } from './gzip.js';
import { idbGetDoc, idbPutDoc, idbDeleteDoc, DocConflict } from './idb.js';
import { fallbackUuidFromLocation } from './document.js';
import { sourceEl } from './dom.js';
import { state } from './state.js';
import { escapeHtml } from './html.js';
import { deriveDocTitle } from './frontmatter.js';
import { askDescription } from './save-dialog.js';
import { render } from './render.js';

// --- Browser-side persistence (IndexedDB) ---------------------
// One record per dokufix file lives in IDB under its UUID, in store 'docs':
//   { uuid, source, version, history, commitBaseline, fileSource, fileVersion, updatedAt, page }
// Migration from the PoC's earlier localStorage layout happens transparently
// on first load (see migrateLegacyLocalStorage). Storage of the heading-
// numbering preference stays in localStorage — it's doc-independent UX state,
// not document content.

const versionBtn   = document.getElementById('version-btn');
const versionModal = document.getElementById('version-modal');

// One-shot migration: if no IDB doc record exists for this UUID but the old
// PoC's localStorage keys do, move the data into IDB and drop the LS keys.
// Conservative: we only delete the legacy keys after the IDB write resolved
// successfully. A migration with a malformed source still proceeds (we'd
// lose nothing by keeping the LS copy around through another reload, but
// the user has already moved on to the IDB-backed flow at that point).
async function migrateLegacyLocalStorage(uuid){
  const srcKey = 'dokufix-doc-' + uuid + '-source';
  const verKey = 'dokufix-doc-' + uuid + '-versions';
  let lsSource = null, lsVersions = null;
  try { lsSource   = localStorage.getItem(srcKey); } catch(e){}
  try { lsVersions = localStorage.getItem(verKey); } catch(e){}
  if (lsSource === null && lsVersions === null) return null;
  let parsedVersions = { version: 0, history: [] };
  if (lsVersions){
    try {
      const p = JSON.parse(lsVersions);
      if (p && typeof p === 'object') parsedVersions = p;
    } catch (e) { console.warn('Legacy versions parse failed during migration:', e); }
  }
  // commitBaseline is only carried over if it's a non-empty string; empty or
  // missing falls through to loadDocState which will use the file's document
  // as baseline instead. An empty-string baseline would otherwise make every
  // subsequent edit (and the loaded source itself) read as dirty.
  const lsBaseline = typeof parsedVersions.commitBaseline === 'string' && parsedVersions.commitBaseline !== ''
    ? parsedVersions.commitBaseline : null;
  const rec = {
    uuid,
    source: lsSource || '',
    version: sanitizeVersion(parsedVersions.version),
    history: Array.isArray(parsedVersions.history) ? parsedVersions.history.filter(isValidEntry) : [],
  };
  if (lsBaseline !== null) rec.commitBaseline = lsBaseline;
  try { await idbPutDoc(rec); }
  catch (e) { console.warn('IDB migration write failed:', e); return null; }
  try { localStorage.removeItem(srcKey); localStorage.removeItem(verKey); } catch(e){}
  return rec;
}

export async function loadDocState(initialSource){
  // The file's baked-in #dokufix-history is one source of truth. The IDB
  // record (or migrated-from-localStorage) is the other. We use the file's
  // JSON purely to derive docUuid; live state comes from IDB if its version
  // is newer (commit-only events after the last download bump the IDB
  // version past the file's baked one).
  let fileData = { version: 0, history: [] };
  const el = document.getElementById('dokufix-history');
  if (el) {
    try {
      const raw = (el.textContent || '').trim() || '{"version":0,"history":[]}';
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') fileData = parsed;
    } catch (e) { console.warn('File history parse failed:', e); }
  }
  state.docUuid = (fileData && typeof fileData.uuid === 'string' && fileData.uuid)
    ? fileData.uuid : fallbackUuidFromLocation();

  // Look in IDB first; if absent, attempt one-shot migration from legacy LS.
  let dbRec = null;
  try { dbRec = await idbGetDoc(state.docUuid); }
  catch (e) { console.warn('IDB read failed:', e); }
  if (!dbRec) dbRec = await migrateLegacyLocalStorage(state.docUuid);

  const dbVer   = dbRec ? sanitizeVersion(dbRec.version) : -1;
  const fileVer = sanitizeVersion(fileData.version);
  state.fileVersion = fileVer;
  const useDb = dbRec && dbVer > fileVer;
  const data = useDb ? dbRec : fileData;

  state.currentVersion = sanitizeVersion(data.version);
  state.versionHistory = Array.isArray(data.history) ? data.history.filter(isValidEntry) : [];
  // commitBaseline = the source at the time of the last version event.
  // If the IDB record is ahead, it stored the source as it was when the
  // commit-only happened. Otherwise the file's baked document represents it.
  // Empty string is treated as "no usable baseline" (e.g. legacy record
  // with no commitBaseline field) — fall back to initialSource so dirty
  // state isn't computed against an empty baseline.
  state.commitBaseline = useDb && typeof data.commitBaseline === 'string' && data.commitBaseline !== ''
    ? data.commitBaseline
    : initialSource;
  // Source: the IDB draft wins when it is a draft of this file — drafts
  // survive reloads. It is when its version is ahead, unless the file was
  // changed outside at the version the draft came from (its fileVersion, with
  // another document than its fileSource: a pull, a colleague's copy; Ben,
  // 2026-10-27), or equal and it started from this file's document (its
  // commitBaseline); a record without the fields is taken as before. So a
  // file saved elsewhere, later or from another tab at the same version, or
  // changed outside, shows its own document; an older copy of the file shows
  // the draft. The presence of the record itself, not the truthiness of
  // source, distinguishes "no draft" from "deliberately empty draft" —
  // clearing the textarea on purpose must not be silently undone by
  // substituting the file's document on reload.
  const changedOutside = dbRec && dbRec.fileVersion === fileVer && typeof dbRec.fileSource === 'string' && dbRec.fileSource !== initialSource;
  const ownDraft = (dbVer > fileVer && !changedOutside)
    || (dbVer === fileVer && (!dbRec.commitBaseline || dbRec.commitBaseline === initialSource));
  // A draft of another state that holds text saved nowhere is not dropped
  // without asking (Ben, 2026-10-25); cancel keeps it in the editor, against
  // this file's version and history, or its own when they are ahead. A
  // version made in the browser stays in either case.
  const unsaved = dbRec && !ownDraft && typeof dbRec.source === 'string' && dbRec.source !== ''
    && dbRec.source !== dbRec.commitBaseline && dbRec.source !== initialSource;
  const keep = ownDraft || (unsaved && !confirm(DRAFT_QUESTION));
  state.storedSource = (dbRec && keep && typeof dbRec.source === 'string') ? dbRec.source : null;
  readAt = dbRec ? dbRec.updatedAt : undefined;
  // Dropped as asked: the file's state goes over it, or every opening would ask again.
  if (unsaved && !keep){
    try {
      await idbPutDoc({ uuid: state.docUuid, source: initialSource, version: state.currentVersion,
        history: state.versionHistory, commitBaseline: state.commitBaseline, fileSource: initialSource, fileVersion: fileVer }, readAt);
    } catch (e) { console.warn('IDB write of the dropped draft failed:', e); }
  }
}
// updatedAt of the record as this page read it; see idbPutDoc.
let readAt;
export const DRAFT_QUESTION = 'Im Browser liegt ein ungespeicherter Entwurf zu einer anderen Fassung dieses Dokuments. Verwerfen und die Datei zeigen?\n\nAbbrechen behält den Entwurf im Editor.';

export function sanitizeVersion(n){
  const v = Math.floor(Number(n));
  return Number.isFinite(v) && v >= 0 ? v : 0;
}
export function isValidEntry(e){
  return e && typeof e === 'object'
    && Number.isFinite(e.v) && typeof e.t === 'string'
    && (typeof e.m === 'string' || e.m === undefined)
    && (typeof e.s === 'string' || e.s === undefined);
}

export async function persistDoc(){
  try {
    await idbPutDoc({
      uuid: state.docUuid,
      source: sourceEl.value,
      version: state.currentVersion,
      history: state.versionHistory,
      commitBaseline: state.commitBaseline,
      // The document and version of the file opened or saved last: loadDocState tells by them a file changed outside.
      fileSource: state.cleanBaseline,
      fileVersion: state.fileVersion,
    }, readAt);
    setPersistFailed(false);
    return true;
  } catch (e) {
    console.warn('IDB persist failed:', e);
    if (e instanceof DocConflict && !conflictTold){
      conflictTold = true;
      alert('Dieses Dokument wurde in einem anderen Tab geändert. Was hier geschrieben wird, speichert der Browser nicht mehr: zum Behalten „Mit Editor“ herunterladen, sonst neu laden.');
    }
    setPersistFailed(true, conflictTold ? 'Achtung: In einem anderen Tab geändert, dieser Tab speichert nicht mehr im Browser. Neu laden.' : undefined);
    return false;
  }
}

// The record moves to uuid: written there, then the old one deleted, unless
// the write failed or another tab wrote the old one since. "Mit Editor" calls
// it after the download of a file's first save, which gives the file a UUID
// in place of the one from its location.
export async function persistDocAs(uuid){
  const old = state.docUuid;
  state.docUuid = uuid;
  if (!await persistDoc() || old === uuid) return;
  try { await idbDeleteDoc(old, readAt); }
  catch (e) { console.warn('IDB delete of the record under ' + old + ' failed:', e); }
}

let saveTimer;
export function scheduleSave(){
  clearTimeout(saveTimer);
  saveTimer = setTimeout(persistDoc, 250);
}

let persistFailedFlag = false, conflictTold = false;
// The badge's title while storage works: the one it has in src/index.html.
// "Mit Editor" writes it into the saved file.
export const VERSION_BADGE_TITLE = 'Versionsverlauf anzeigen';
export function setPersistFailed(failed, title = 'Achtung: Versionsdaten konnten nicht im Browser gespeichert werden (Quota?). Klick für Details.'){
  persistFailedFlag = failed;
  if (versionBtn){
    versionBtn.classList.toggle('persist-failed', failed);
    versionBtn.title = failed ? title : VERSION_BADGE_TITLE;
  }
  // The state line names where the draft lives; before the init's first call there is no baseline yet.
  if (state.initDone) updateDirtyState();
}

async function commitNewVersion(message){
  // Capture a gzipped snapshot of the source at this version. Lets readers
  // of the file inspect what the document looked like at any prior version
  // — the basis of the audit story.
  let snapshot = '';
  try { snapshot = await gzipB64(sourceEl.value); }
  catch (e) { console.warn('Version snapshot gzip failed:', e); }

  state.currentVersion += 1;
  state.versionHistory = state.versionHistory.concat([{
    v: state.currentVersion,
    t: new Date().toISOString(),
    m: message,
    s: snapshot,
  }]);
  state.commitBaseline = sourceEl.value;
  await persistDoc();
  updateVersionBadge();
}

export function updateVersionBadge(){
  if (versionBtn) versionBtn.textContent = 'v' + state.currentVersion;
  // A save by Ctrl+S with the version dialog open: its list follows.
  if (versionModal && versionModal.open) renderVersionModalBody();
}

export function formatVersionDate(iso){
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  const pad = n => String(n).padStart(2, '0');
  return pad(d.getDate()) + '.' + pad(d.getMonth()+1) + '.' + d.getFullYear() +
         ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}

function renderVersionModalBody(){
  const body = versionModal && versionModal.querySelector('.version-modal-body');
  if (!body) return;
  if (!state.versionHistory.length){
    body.innerHTML = '<p class="version-empty">Noch keine Versionen gespeichert. Beim ersten Download „Mit Editor" wird Version 1 angelegt.</p>';
    return;
  }
  const items = [...state.versionHistory].reverse().map(e => {
    const num = '<span class="v-num">v' + e.v + '</span>';
    const date = '<span class="v-date">' + escapeHtml(formatVersionDate(e.t)) + '</span>';
    const msg = e.m
      ? '<span class="v-msg">' + escapeHtml(e.m) + '</span>'
      : '<span class="v-msg"><em>(ohne Beschreibung)</em></span>';
    return '<li>' + num + date + msg + '</li>';
  }).join('');
  body.innerHTML = '<ol class="version-list">' + items + '</ol>';
}

export function registerVersionDialog(){
  if (versionBtn && versionModal){
    versionBtn.addEventListener('click', () => {
      if (versionModal.open) return;  // guard against double-click
      renderVersionModalBody();
      versionModal.showModal();
    });
    const closeBtn = versionModal.querySelector('.version-modal-close');
    if (closeBtn) closeBtn.addEventListener('click', () => versionModal.close());
    // Click outside dialog (on backdrop) closes
    versionModal.addEventListener('click', e => {
      if (e.target === versionModal) versionModal.close();
    });
    const commitBtn = document.getElementById('commit-btn');
    if (commitBtn){
      commitBtn.addEventListener('click', async () => {
        // Skip silently when nothing changed since the last commit/save —
        // mirrors the "Mit Editor" save behaviour. No empty-commit spam.
        if (sourceEl.value === state.commitBaseline){
          commitBtn.classList.add('shake');
          setTimeout(() => commitBtn.classList.remove('shake'), 400);
          return;
        }
        const description = await askDescription('commit');
        if (description === null) return;
        await commitNewVersion(description);
        renderVersionModalBody();
      });
    }
  }
}

// --- Dirty-state indicator ------------------------------------
// "clean" means: the current editor text is identical to what is baked
// into this HTML file (#dokufix-source, or the demo text for a fresh dokufix file).
// "dirty" means: the user has unsaved changes relative to the file on disk.
// A "Mit Editor"-Download resets the baseline to the new saved content.
// The tab: "● " when dirty, the document's title, then the bare name of the
// file's <title> ("dokufix", or a theme's name), which "Mit Editor" saves.
export const baseTitle = document.title;
const dirtyBadgeEl = document.getElementById('dirty-badge');
const docTitleEl = document.getElementById('doc-title');
const draftLineEl = document.getElementById('draft-line');
// What the badge and its title say when nothing changed: as in src/index.html.
// "Mit Editor" writes them into the saved file, which opens clean; the draft
// line's built text likewise.
export const CLEAN_BADGE_TEXT = 'wie in der Datei';
export const CLEAN_BADGE_TITLE = 'Der Text im Editor ist der, der in dieser Datei steht.';
export const DRAFT_LINE_TEXT = 'Entwurf aus diesem Browser · weicht von der Datei ab · ';
export const DRAFT_LINE_BUTTON = 'Stand der Datei zeigen';
export function updateDirtyState(){
  const dirty = sourceEl.value !== state.cleanBaseline;
  // Clean again (a save): the file's document is the draft, nothing to switch to.
  if (!dirty && state.showFile){ state.showFile = false; render(); }
  document.body.classList.toggle('is-dirty', dirty);
  // The title of what is shown: the file's document while read mode shows it.
  const title = deriveDocTitle(state.showFile ? state.cleanBaseline : sourceEl.value, '');
  document.title = (dirty ? '● ' : '') + (title ? title + ' – ' : '') + baseTitle;
  if (dirtyBadgeEl){
    // While storage fails the draft is only in this page: the words must not claim a save (story 7.4).
    dirtyBadgeEl.textContent = !dirty ? CLEAN_BADGE_TEXT
      : persistFailedFlag ? 'Entwurf · nicht im Browser gesichert · weicht von der Datei ab'
      : 'Entwurf im Browser gesichert · weicht von der Datei ab';
    dirtyBadgeEl.title = !dirty ? CLEAN_BADGE_TITLE
      : (persistFailedFlag
        ? dirtyBadgeEl.textContent + '. Der Browser speichert den Entwurf nicht; er geht verloren, wenn die Seite geschlossen wird. „Als Datei sichern“ legt ihn als Datei ab.'
        : dirtyBadgeEl.textContent + '. Der Entwurf liegt im Speicher dieses Browsers, nicht in der Datei. „Als Datei sichern“ legt ihn als Datei ab.');
  }
  if (draftLineEl){
    draftLineEl.hidden = !dirty;
    draftLineEl.querySelector('span').textContent = state.showFile ? 'Stand der Datei · im Browser liegt ein Entwurf · ' : DRAFT_LINE_TEXT;
    draftLineEl.querySelector('button').textContent = state.showFile ? 'Entwurf zeigen' : DRAFT_LINE_BUTTON;
  }
  // The header names the document; the tab keeps the bare name without a title (7.1).
  if (docTitleEl){ docTitleEl.textContent = title || 'Ohne Titel'; docTitleEl.title = title; }
}

// Loading the file's document is async (its block may need decompression). See the async init in src/app.js.
