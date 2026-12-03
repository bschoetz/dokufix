// The values that a module other than the one they belong to assigns to: the
// async init in src/app.js sets all of them, "Mit Editor" some. An imported
// name cannot be assigned to, so they are the properties of one object: a
// module that reads or writes one imports `state` and says
// state.currentVersion. A value that only its own module assigns to stays a
// `let` there.
export const state = {
  demoText: '',   // the demo text, readable
  sampleOffered: false, // "Beispiel laden": a demo text and no document of the file's own (story 7.5)

  docUuid: '',

  // In-memory state mirrored to IDB.
  currentVersion: 0,
  versionHistory: [],
  commitBaseline: '',   // source at time of last version event
  storedSource: null,   // last source loaded from IDB (or null on fresh open)

  cleanBaseline: '',
  fileVersion: 0,       // version of the file opened or saved last, as cleanBaseline its document
  showFile: false,      // read mode shows cleanBaseline in place of the draft (story 7.4), view only

  // Init gate — set true at end of the async IIFE. Until then, download
  // buttons (and any state-mutating user actions) are disabled so a click
  // during slow CDN load can't fire against half-initialized state.
  initDone: false,
};
