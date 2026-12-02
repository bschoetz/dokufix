// --- The dialog for a version's description (story 7.3) -------------------
// "Als Datei sichern", "Mit Editor", Ctrl+S and "Neue Version festschreiben"
// ask for the description here, in place of window.prompt. The dialog as
// built says "Als Datei sichern"; a commit sets its own texts on opening and
// the built ones come back on closing, so the page, and a clone of it that
// "Mit Editor" saves, always holds the built dialog.
const dialog = document.getElementById('save-dialog');
const field = document.getElementById('save-description');
const heading = document.getElementById('save-dialog-title');
const submit = dialog.querySelector('button[value="save"]');
const BUILT = { heading: heading.textContent, submit: submit.textContent };
const COMMIT = { heading: 'Neue Version festschreiben', submit: 'Festschreiben' };

// The caller's resolve while the dialog is open. Settled at the moment the
// dialog is answered, not at its `close` event, which comes a task later: a
// dialog opened again before that event would take it for its own answer.
let pending = null;
function settle(description){
  if (!pending) return;
  const resolve = pending;
  pending = null;
  heading.textContent = BUILT.heading;
  submit.textContent = BUILT.submit;
  resolve(description);
}

// The description, trimmed, or null when cancelled ("Abbrechen", Escape) or
// when the dialog is open already. showModal() runs before the first await of
// the caller, inside its click.
export function askDescription(kind){
  if (dialog.open || pending) return Promise.resolve(null);
  const texts = kind === 'commit' ? COMMIT : BUILT;
  heading.textContent = texts.heading;
  submit.textContent = texts.submit;
  field.value = '';
  dialog.showModal();
  return new Promise(resolve => { pending = resolve; });
}

function cancel(){
  settle(null);
  if (dialog.open) dialog.close();
}

// The first step of Escape (src/app/escape.js): the open dialog closes, and
// only it, over read mode, the search or a large view.
export const saveDialogStep = {
  applies: () => dialog.open,
  close: cancel,
};

// "Sichern" (Enter in the field too), "Abbrechen", the browser's own cancel,
// and Ctrl+S (Cmd+S) in the page: what "Als Datei sichern" does, in edit and
// read mode, with the focus anywhere. Taken from the browser always; a held
// key and a key while the dialog is open save nothing more.
export function registerSaveDialog(){
  dialog.querySelector('form').addEventListener('submit', () => settle(field.value.trim()));
  dialog.querySelector('.version-save-cancel').addEventListener('click', cancel);
  dialog.addEventListener('cancel', () => settle(null));
  // Closed some other way: nothing was said, so nothing is saved. A late
  // `close` of an earlier answer finds the dialog open again and is passed over.
  dialog.addEventListener('close', () => { if (!dialog.open) settle(null); });
  document.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 's') return;
    e.preventDefault();
    if (e.repeat || dialog.open) return;
    document.getElementById('save-btn').click();
  });
}
