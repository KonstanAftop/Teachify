// The write button, title, Book / Board, zoom and pictures; then the first drawing of the note.
function render() {
  renderBook();
}
$('addText').onclick = () => insertBookLine('text', null);
$('title').oninput = () => {
  state.title = $('title').value;
  save();
};
for (let mode of ['book', 'board'])
  $(mode).onclick = () => {
    if (state.mode === mode) return;
    state.mode = mode;
    activePage = 0;
    clearSelection();
    userZoom = false;
    render();
    $('viewport').scrollTo(0, 0);
    save();
  }; // Book: zooming out stops at the whole page. Board: free.
function setZoom(n) {
  const least = isBoard() ? 0.25 : fitZoom();
  userZoom = isBoard() || n > least * 1.001;
  zoom = Math.min(3, Math.max(least, n));
  $('surface').style.zoom = zoom;
  $('zoomLabel').textContent = Math.round(zoom * 100) + '%';
}
async function loadImage(file) {
  if (!file?.type.startsWith('image/')) return;
  if (file.size > 25 * 1024 * 1024) {
    $('status').textContent = 'Pictures can be up to 25 MB.';
    return;
  }
  let content;
  try {
    content = await storeImage(file);
  } catch (err) {
    $('status').textContent =
      err?.message === 'unreadable' ? "This picture can't be opened." : "This browser can't store the picture.";
    return;
  }
  addBookObject({ type: 'image', content });
  resumeWriting();
}
$('addImage').onclick = () => $('imageFile').click();
$('imageFile').onchange = e => {
  loadImage(e.target.files[0]);
  e.target.value = '';
};
document.addEventListener('paste', e => {
  let item = [...e.clipboardData.items].find(i => i.type.startsWith('image/'));
  if (item) {
    e.preventDefault();
    loadImage(item.getAsFile());
  }
});

render();
lastSnapshot = JSON.stringify(state);
