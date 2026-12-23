// ---------- PDF export ----------
// Uses the browser's print engine ("Save as PDF"): text stays sharp and selectable.
// The PDF is always light. Book: one book page per PDF page. Board: one page cropped to the content.
function boardPageStyle() {
  const objs = [...document.querySelectorAll('.board-sheet .book-object')],
    ink = state.docs.board.ink || [];
  if (!objs.length && !ink.length) return '';
  let x0 = Infinity,
    y0 = Infinity,
    x1 = 0,
    y1 = 0;
  for (const el of objs) {
    const l = state.layouts[el.dataset.group];
    x0 = Math.min(x0, l.x);
    y0 = Math.min(y0, l.y);
    x1 = Math.max(x1, l.x + el.offsetWidth);
    y1 = Math.max(y1, l.y + el.offsetHeight);
  }
  for (const s of ink)
    for (const [x, y] of s.pts) {
      // pen strokes count too
      const r = s.size / 2;
      x0 = Math.min(x0, x - r);
      y0 = Math.min(y0, y - r);
      x1 = Math.max(x1, x + r);
      y1 = Math.max(y1, y + r);
    }
  const m = 40,
    w = Math.ceil(x1 - x0 + 2 * m),
    h = Math.ceil(y1 - y0 + 2 * m);
  return `@page{size:${w}px ${h}px;margin:0}@media print{#surface{width:${w}px!important;height:${h}px!important;overflow:hidden!important;position:relative}.board-sheet{position:absolute!important;left:${m - x0}px;top:${m - y0}px}}`;
}

function exportPdf() {
  document.activeElement?.blur?.();
  clearSelection();
  render();
  let pageStyle = document.getElementById('printPage');
  if (!pageStyle) {
    pageStyle = document.createElement('style');
    pageStyle.id = 'printPage';
    document.head.append(pageStyle);
  }
  pageStyle.textContent = isBoard() ? boardPageStyle() : '';
  const originalTitle = document.title;
  document.title = (state.title || 'Teachify').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'Teachify';
  const restore = () => {
    window.removeEventListener('afterprint', restore);
    document.title = originalTitle;
  };
  window.addEventListener('afterprint', restore);
  $('status').textContent = 'Choose "Save as PDF" as the destination.';
  const pictures = [...document.querySelectorAll('.book-object img')].map(img => img.decode().catch(() => {}));
  Promise.all(pictures).then(() => setTimeout(() => window.print(), 60));
}
$('export').onclick = exportPdf;
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'p') {
    e.preventDefault();
    exportPdf();
  }
});

// Printing: a box longer than its page goes on on extra pages, instead of being cut off.
function splitForPrint() {
  undoSplit();
  if (isBoard()) return;
  document.querySelectorAll('.book-page').forEach(sheet => {
    const extra = []; // continuation sheets of this page: { el, boxes: [{x, w, bottom}] }
    for (const box of sheet.querySelectorAll('.book-object')) {
      const l = state.layouts[box.dataset.group],
        body = box.querySelector('.object-body');
      if (!l || !body) continue;
      const total = body.scrollHeight,
        room = BOOK.h - GRID - l.y;
      if (total <= room + 8) continue;
      const lines = [...body.querySelectorAll('.line-wrap')];
      if (!lines.length) {
        // a picture or graph: shrink it into the page
        body.classList.add('print-fit');
        body.style.setProperty('--fit', room + 'px');
        continue;
      }
      const top0 = body.getBoundingClientRect().top - body.scrollTop * zoom;
      const starts = lines.map(o => (o.getBoundingClientRect().top - top0) / zoom);
      // the last line start that fits; inside a line only when that line alone is too long
      const cutAfter = (from, height) => {
        if (total <= from + height + 8) return total;
        const at = starts.filter(s => s > from + 8 && s <= from + height + 1).at(-1);
        if (at !== undefined) return at;
        const line = starts.filter(s => s <= from + 8).at(-1) ?? 0; // cut between its rows
        return line + Math.floor((from + height - line) / GRID) * GRID;
      };
      let from = cutAfter(0, room);
      body.classList.add('print-cut');
      body.style.setProperty('--cut', from + 'px');
      for (let n = 0; from < total - 1; n++) {
        if (!extra[n]) {
          const el = document.createElement('section');
          el.className = 'book-page print-extra';
          (extra[n - 1]?.el || sheet).after(el);
          extra[n] = { el, boxes: [] };
        }
        const above = extra[n].boxes.filter(o => l.x < o.x + o.w && o.x < l.x + l.width);
        const y = Math.max(2 * GRID, ...above.map(o => o.bottom + GRID)),
          height = BOOK.h - GRID - y;
        if (height < 6 * GRID) continue; // no room left here: next sheet
        const to = cutAfter(from, height),
          part = box.cloneNode(false),
          view = document.createElement('div'),
          copy = body.cloneNode(true);
        part.removeAttribute('id');
        copy.querySelectorAll('[id]').forEach(o => o.removeAttribute('id'));
        copy.classList.remove('print-cut');
        copy.style.margin = -from + 'px 0 0';
        part.style.top = y + 'px';
        view.className = 'print-view';
        view.style.margin = '0 -4px';
        view.style.height = to - from + 'px';
        view.append(copy);
        part.append(view);
        extra[n].el.append(part);
        extra[n].boxes.push({ x: l.x, w: l.width, bottom: y + to - from });
        from = to;
      }
    }
  });
}
function undoSplit() {
  document.querySelectorAll('.print-extra').forEach(o => o.remove());
  document.querySelectorAll('.print-cut,.print-fit').forEach(o => o.classList.remove('print-cut', 'print-fit'));
}
addEventListener('beforeprint', splitForPrint);
addEventListener('afterprint', undoSplit);
