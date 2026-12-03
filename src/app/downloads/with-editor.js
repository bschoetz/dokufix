import { gzipB64 } from '../gzip.js';
import { bakeAssetsForDocument } from '../assets.js';
import { generateDocUuid } from '../document.js';
import { sourceEl } from '../dom.js';
import { state } from '../state.js';
import { persistDocAs, updateVersionBadge, baseTitle, updateDirtyState, CLEAN_BADGE_TEXT, CLEAN_BADGE_TITLE, DRAFT_LINE_TEXT, DRAFT_LINE_BUTTON, VERSION_BADGE_TITLE } from '../persistence.js';
import { removeTransient } from '../transient.js';
import { askDescription } from '../save-dialog.js';
import { removeRendererLeftovers } from '../diagrams.js';
import { render } from '../render.js';
import { safeFilenameBase, triggerDownload, setDownloadInFlight } from './download.js';

// --- Download #1 — full dokufix file (with editor baked in) ---

// Encode JSON safely for embedding inside <script type="application/json">.
// Every "<" is written as \u003c. A literal close-script tag inside the JSON
// would close the script tag prematurely, and an open-comment followed by an
// open-script tag (a version description may hold both) would keep the real
// close tag from closing it, so the block would swallow the blocks after it.
// The escape is valid in JSON and survives JSON.parse on load.
function encodeJsonForScript(obj){
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}

export async function downloadWithEditor(){
  // Read mode may show the file's document (story 7.4); what is saved is the
  // draft, so the draft is shown behind the dialog.
  if (state.showFile){ state.showFile = false; updateDirtyState(); render(); }
  if (!state.initDone) return;
  // First save with a location-based fallback UUID: the file gets a real
  // UUID, and the IDB record moves to it after the download (persistDocAs()),
  // so that a save cancelled or failed leaves the draft where the next
  // opening looks. Subsequent saves keep the same real UUID.
  // Copies of this file (via OS-level file copy) will share the UUID —
  // that's the intentional behaviour: each "lineage" of saves shares a
  // single identifier until the user breaks it manually.
  const uuid = state.docUuid.startsWith('loc-') ? generateDocUuid() : state.docUuid;
  // Only ask for a description if there are actual changes since the last
  // version event. If the source already matches the last commit/save, we
  // silently re-emit the current version — no dialog, no bump.
  const hasUncommittedChanges = sourceEl.value !== state.commitBaseline;
  let pendingVersion = state.currentVersion;
  let pendingHistory = state.versionHistory;
  let pendingCommitBaseline = state.commitBaseline;
  if (hasUncommittedChanges){
    const description = await askDescription('save');
    if (description === null) return;  // cancelled: no file, no version
    // Build the new entry IN MEMORY ONLY. We do not mutate currentVersion /
    // versionHistory yet — that happens after the download has actually
    // been initiated, so a serialization or popup-blocker failure can't
    // leave a phantom version dangling in localStorage.
    let snapshot = '';
    try { snapshot = await gzipB64(sourceEl.value); }
    catch (e) { console.warn('Snapshot gzip failed:', e); }
    pendingVersion = state.currentVersion + 1;
    pendingHistory = state.versionHistory.concat([{
      v: pendingVersion,
      t: new Date().toISOString(),
      m: description,
      s: snapshot,
    }]);
    pendingCommitBaseline = sourceEl.value;
  }

  setDownloadInFlight(true);
  try {
    const historyJson = encodeJsonForScript({
      uuid,
      version: pendingVersion,
      history: pendingHistory,
    });

    const docClone = document.documentElement.cloneNode(true);

    // What exists only while the page runs does not go into the file. An
    // element a component added carries data-dokufix-transient and is removed
    // here, wherever it stands; nothing below has to know it.
    removeTransient(docClone);
    // What a diagram library leaves in <body> is not ours to mark; the module
    // of the diagrams names it.
    removeRendererLeftovers(docClone);
    // The rest is state on elements of the page itself, reset one by one.
    // tests/speichern.mjs compares the saved file with the built one and fails
    // on whatever is missing here.
    docClone.querySelectorAll('.menu-wrap.open').forEach(el => el.classList.remove('open'));
    // "Neue Version festschreiben" shakes for 400 ms when nothing changed; a save in that time must not keep it.
    docClone.querySelectorAll('.shake').forEach(el => el.classList.remove('shake'));
    // Ctrl+S saves with the version dialog open; the file opens with every dialog closed.
    docClone.querySelectorAll('dialog[open]').forEach(el => el.removeAttribute('open'));
    // The hamburger panel of a narrow window: the download menu sits inside
    // it, so it is open while the file is saved.
    docClone.querySelectorAll('.header-actions.open').forEach(el => el.classList.remove('open'));
    docClone.querySelector('#hamburger')?.setAttribute('aria-expanded', 'false');
    // The "in-flight" disabled state must not survive into the saved file —
    // receivers must be able to use their download buttons immediately.
    docClone.querySelectorAll('button[disabled]').forEach(b => b.removeAttribute('disabled'));
    // Reset the title — strip the leading "● " from dirty-state.
    const titleClone = docClone.querySelector('title');
    if (titleClone) titleClone.textContent = baseTitle;
    // And the badge: the saved file opens clean, so it says so.
    const badgeClone = docClone.querySelector('#dirty-badge');
    if (badgeClone){ badgeClone.textContent = CLEAN_BADGE_TEXT; badgeClone.title = CLEAN_BADGE_TITLE; }
    // The line over a draft in read mode (story 7.4): hidden, with its built words.
    const draftLineClone = docClone.querySelector('#draft-line');
    if (draftLineClone){
      draftLineClone.hidden = true;
      draftLineClone.querySelector('span').textContent = DRAFT_LINE_TEXT;
      draftLineClone.querySelector('button').textContent = DRAFT_LINE_BUTTON;
    }
    // The preview's head as built (story 7.6): "aktuell", "Mitscrollen" on; the
    // switch's choice is the browser's (localStorage), not the file's.
    const stateClone = docClone.querySelector('#preview-state');
    if (stateClone) stateClone.textContent = 'aktuell';
    docClone.querySelector('#follow-btn')?.setAttribute('aria-checked', 'true');
    // The document's title in the header is written on load, empty as built.
    const docTitleClone = docClone.querySelector('#doc-title');
    if (docTitleClone){ docTitleClone.textContent = ''; docTitleClone.removeAttribute('title'); }
    // Make sure the downloaded file opens in view mode by default (the receiver should see the document)
    docClone.querySelector('body')?.classList.add('mode-view');
    // Empty the rendered preview — receiver's render() runs on load and re-renders fresh.
    // Without this, every diagram's SVG (5-40 KB each) would ship inside the file as redundant bytes.
    const previewClone = docClone.querySelector('#preview');
    if (previewClone) previewClone.innerHTML = '';
    // Same for the scrollspy rail — receiver's buildRail() repopulates it on render.
    const railClone = docClone.querySelector('#dokufix-rail');
    if (railClone){ railClone.innerHTML = ''; railClone.classList.remove('has-items'); }
    // The list of the version dialog is written at each opening; empty as built.
    const versionListClone = docClone.querySelector('#version-modal .version-modal-body');
    if (versionListClone) versionListClone.innerHTML = '';
    // Bake the version history into the clone before serializing.
    const historyClone = docClone.querySelector('#dokufix-history');
    if (historyClone) historyClone.textContent = historyJson;
    // Bake every asset referenced by the current source AND any history
    // snapshot. Without this, prior versions in the in-file history that
    // referenced now-baked assets would break on receiver-side preview.
    // If the bake itself fails (transaction abort, base64 conversion error
    // on a corrupt asset), we surface a clear error instead of silently
    // killing the whole download.
    let assetsPayload = {};
    try { assetsPayload = await bakeAssetsForDocument(); }
    catch (e) {
      console.error('Asset bake failed:', e);
      alert('Bilder konnten nicht in die Datei eingebettet werden — Download abgebrochen. (' + (e && e.message || e) + ')');
      return;
    }
    const assetsClone = docClone.querySelector('#dokufix-assets');
    if (assetsClone) assetsClone.textContent = encodeJsonForScript(assetsPayload);
    // Receiver opens cleanly — hide any storage-error banner the sender saw.
    const errClone = docClone.querySelector('#storage-error');
    if (errClone){
      errClone.hidden = true;
      // And without the sender's reason in it.
      const msgClone = errClone.querySelector('.storage-error-msg');
      if (msgClone) msgClone.textContent = '';
    }
    // Drop the transient .is-drop-target class on the source pane clone.
    docClone.querySelectorAll('.is-drop-target').forEach(el => el.classList.remove('is-drop-target'));
    const versionBadgeClone = docClone.querySelector('#version-btn');
    if (versionBadgeClone){
      versionBadgeClone.textContent = 'v' + pendingVersion;
      versionBadgeClone.classList.remove('persist-failed');
      versionBadgeClone.title = VERSION_BADGE_TITLE;
    }

    // A saved file carries no demo text, only its document (story 7.5): the
    // demo block goes, and so does "Beispiel laden". A file saved before 7.5
    // whose page runs this script loses its block too; a real pre-7.5 file runs
    // its own old save and keeps it. The source is written gzip-compressed; the receiver's
    // async init decompresses it on load.
    const demoClone = docClone.querySelector('#dokufix-demo');
    if (demoClone){
      // Its comment in src/index.html, a newline between; a block without it keeps the comment before.
      const before = demoClone.previousSibling?.previousSibling;
      if (before?.nodeType === Node.COMMENT_NODE && before.data.startsWith(' The demo text')) before.remove();
      demoClone.remove();
    }
    const sampleClone = docClone.querySelector('#sample-btn');
    if (sampleClone) sampleClone.hidden = true;
    const sourceGz    = await gzipB64(sourceEl.value);
    const sourceClone = docClone.querySelector('#dokufix-source');
    if (sourceClone) sourceClone.textContent = encodeJsonForScript({ gz: sourceGz });

    const html = '<!DOCTYPE html>\n' + docClone.outerHTML;
    triggerDownload(safeFilenameBase() + '-editor.dokufix.html', html);

    // Download initiated successfully. Now (and only now) mutate global state.
    state.currentVersion = pendingVersion;
    state.versionHistory = pendingHistory;
    state.commitBaseline = pendingCommitBaseline;
    state.cleanBaseline = sourceEl.value;
    state.fileVersion = pendingVersion;
    updateDirtyState();
    updateVersionBadge();
    await persistDocAs(uuid);
  } finally {
    setDownloadInFlight(false);
  }
}
