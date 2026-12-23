// Several tabs share the same notes: a change saved in one tab shows up in the others,
// so none of them can write an old copy back over it.
let adoptedAt = 0;
function adoptSaved() {
  const text = localStorage.getItem(STORAGE_KEY);
  if (!text || text === savedText) return;
  let next;
  try {
    next = JSON.parse(text);
  } catch {
    return;
  }
  if (!next?.docs) return;
  const mode = state.mode; // each tab stays on its own Book / Board
  if (activeLine) activeLine.input.blur();
  const other = state.id && next.id !== state.id; // another note was opened there
  savedText = text;
  state = hydrate(next);
  if (other) {
    history = [];
    lastSnapshot = null;
    activePage = 0;
    userZoom = false;
    setTimeout(rereadPdf, 1200);
  } else state.mode = mode;
  // one undo step per burst of changes
  if (lastSnapshot !== null && Date.now() - adoptedAt > 700) {
    history.push(lastSnapshot);
    if (history.length > 80) history.shift();
  }
  adoptedAt = Date.now();
  future = [];
  lastSnapshot = JSON.stringify(state);
  hideToast();
  clearSelection();
  render();
  loadImages();
}
addEventListener('storage', e => {
  if (e.key === STORAGE_KEY) adoptSaved();
});
// a tab the browser had put to sleep may have missed the event
addEventListener('focus', adoptSaved);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) adoptSaved();
});
addEventListener('pageshow', e => {
  if (e.persisted) adoptSaved();
});
