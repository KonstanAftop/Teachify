// The open note (state), and saving it in this browser. notes.js copies it to the notes folder.
const $ = id => document.getElementById(id);
const STORAGE_KEY = 'teachify-prototype-v1';
let state = hydrate({ title: 'Untitled', mode: 'book', blocks: [] }),
  zoom = 1,
  userZoom = false;
try {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
  if (saved && (saved.docs || Array.isArray(saved.blocks))) state = hydrate(saved);
} catch {}
let savedText = localStorage.getItem(STORAGE_KEY); // what this tab last read or wrote (tabs.js)
const hadNotes = savedText !== null;
let localFull = false; // see notes.js
function save(kind = 'operation') {
  trackChange(kind);
  if (typeof paintUndo === 'function') paintUndo();
  try {
    const text = JSON.stringify(state);
    const changed = text !== savedText;
    try {
      localStorage.setItem(STORAGE_KEY, text);
      savedText = text;
      localFull = false;
      $('status').textContent = 'Saved';
    } catch {
      localFull = true;
      if (typeof notes === 'undefined' || !notes.on) $('status').textContent = 'Not saved, browser storage is full.';
    }
    if (changed && typeof noteChanged === 'function') noteChanged();
  } catch {}
}
