// ---------- Clear ----------
function openClear() {
  const board = isBoard(),
    page = visiblePage();
  $('clearTitle').textContent = board ? 'Clear the board?' : 'Clear';
  $('clearInfo').textContent = 'Choose what to clear.';
  $('clearInfo').hidden = board;
  $('clearPage').hidden = board;
  $('clearPage').textContent = 'This page';
  $('clearPage').onclick = () => doClear(() => clearPage(page), 'Page ' + (page + 1) + ' cleared.');
  $('clearAll').textContent = board ? 'Clear' : 'All pages';
  $('clearAll').onclick = () => doClear(clearAll, board ? 'Board cleared.' : 'All pages cleared.');
  $('clearDialog').showModal();
  ($('clearPage').hidden ? $('clearAll') : $('clearPage')).focus();
}

function doClear(action, message) {
  $('clearDialog').close();
  clearSelection();
  action();
  activePage = Math.min(activePage, state.pages - 1);
  save();
  render();
  notifyUndo(message);
}

$('clear').onclick = openClear;
document.querySelectorAll('.clear-close').forEach(b => {
  b.onclick = () => $('clearDialog').close();
});
