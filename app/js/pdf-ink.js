// Pen strokes on the problem PDF. They are saved with the note (state.docs.pdf.ink), not in the PDF file.
// Each stroke remembers which PDF it was drawn on: after "Change PDF" the old strokes stay hidden, and
// they come back when that PDF is opened again. Coordinates are PDF points, so ink stays put at any zoom.

function pdfInkList() {
  const d = state.docs.pdf || (state.docs.pdf = {});
  return d.ink || (d.ink = []);
}
const pdfKey = () => problem.doc?.fingerprints?.[0] || '';
const onPdfPage = (s, page) => s.page === page && s.pdf === pdfKey();

// Called with every render (undo, another note) and when the PDF's pages are built.
let paintedPdfInk = null;
function renderPdfInk() {
  const ink = state.docs.pdf?.ink || null;
  if (typeof pdfPages === 'undefined') return; // problem-pdf.js is still loading
  if (ink === paintedPdfInk) return; // nothing was replaced since the last time
  paintedPdfInk = ink;
  pdfPages.querySelectorAll('.ink-layer').forEach(layer => layer.remove());
  const key = pdfKey();
  for (const s of ink || []) {
    const sheet = s.pdf === key && pdfPages.children[s.page];
    if (sheet) inkLayer(sheet, s.tool === 'hl' ? 'hl' : 'pen').append(strokeEl(s));
  }
}

function clearPdfInk() {
  const page = pdfPageInView(),
    before = pdfInkList().length;
  state.docs.pdf.ink = pdfInkList().filter(s => !onPdfPage(s, page));
  const gone = before - state.docs.pdf.ink.length;
  if (!gone) {
    $('status').textContent = 'There are no pen strokes on this PDF page.';
    return;
  }
  save();
  renderPdfInk();
  notifyUndo(count(gone, 'pen stroke') + ' deleted.');
}

// Undo and redo: when the stroke that came or went is out of view, scroll the PDF to it.
function showPdfChange(before, after) {
  if (!problem.open || !problem.doc) return;
  const a = before.docs.pdf?.ink || [],
    b = after.docs.pdf?.ink || [];
  const missing = (list, other) => list.filter(s => !other.some(o => o.id === s.id));
  const s = [...missing(a, b), ...missing(b, a)].find(s => s.pdf === pdfKey());
  const sheet = s && pdfPages.children[s.page];
  if (!sheet) return;
  const k = sheet.offsetHeight / problem.sizes[s.page].h,
    ys = s.pts.map(p => sheet.offsetTop + p[1] * k),
    top = Math.min(...ys),
    bottom = Math.max(...ys);
  if (bottom < pdfView.scrollTop || top > pdfView.scrollTop + pdfView.clientHeight)
    pdfView.scrollTop = (top + bottom - pdfView.clientHeight) / 2;
}
