import { state } from '../state.js';
import { downloadInFlight, setDownloadInFlight } from './download.js';
import { downloadWithEditor } from './with-editor.js';
import { downloadReadonlyOpen } from './readonly-open.js';
import { downloadReadonlySlim } from './readonly-slim.js';
import { downloadReadonlyCompact } from './readonly-compact.js';

// --- The menus of the toolbar ------------------------------------
// "Herunterladen" and "Mehr" (story 7.2): each a .menu-wrap with its button
// first. One is open at most: opening one closes the other, a click outside
// closes it, and so does Escape.
const menuWraps = [...document.querySelectorAll('header .menu-wrap')];

function setMenu(wrap, open){
  // A focus on an item that is hidden now would fall to <body>: it goes to the menu's button.
  if (!open && wrap.classList.contains('open') && wrap.contains(document.activeElement)) wrap.firstElementChild.focus();
  wrap.classList.toggle('open', open);
  wrap.firstElementChild.setAttribute('aria-expanded', String(open));
}
function closeMenus(except){
  menuWraps.forEach(w => { if (w !== except) setMenu(w, false); });
}
// The step of Escape (src/app/escape.js): the open menu closes.
export const menuStep = {
  applies: () => menuWraps.some(w => w.classList.contains('open')),
  close: () => closeMenus(),
};
export function registerDownloadMenu(){
  menuWraps.forEach(wrap => {
    wrap.firstElementChild.addEventListener('click', e => {
      e.stopPropagation();
      closeMenus(wrap);
      setMenu(wrap, !wrap.classList.contains('open'));
    });
  });
  document.addEventListener('click', e => {
    closeMenus(menuWraps.find(w => w.contains(e.target)));
  });
  // An item of "Mehr" closes the menu; its own listener does the rest (editor.js).
  document.querySelectorAll('#more-wrap .menu button').forEach(btn => {
    btn.addEventListener('click', () => closeMenus());
  });

  // The menu's items and "Als Datei sichern", which is "Mit Editor".
  document.querySelectorAll('header button[data-download]').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (!state.initDone || downloadInFlight) return;
      closeMenus();
      // For read-only downloads we set the in-flight gate here.
      // downloadWithEditor() manages its own gate (it can take more steps).
      const variant = btn.dataset.download;
      // Whatever a download throws ends here: an export step that failed, for
      // one. No file was handed over, so the user is told, with the reason.
      try {
        if (variant === 'full'){
          await downloadWithEditor();
          return;
        }
        setDownloadInFlight(true);
        try {
          if (variant === 'readonly-open')     await downloadReadonlyOpen();
          if (variant === 'readonly-slim')     await downloadReadonlySlim();
          if (variant === 'readonly-compact')  await downloadReadonlyCompact();
        } finally {
          setDownloadInFlight(false);
        }
      } catch (e) {
        console.error('Download failed:', e);
        alert('Der Download ist fehlgeschlagen — es wurde keine Datei erzeugt. (' + (e && e.message || e) + ')');
      }
    });
  });
}
