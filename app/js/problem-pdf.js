// PDF with the questions, side by side with the notes. Drag the divider to share the width,
// Ctrl+wheel / pinch / the buttons to zoom, drag the page to move it. The file is kept in this
// browser (IndexedDB), with the last position, so it is still there after a refresh.
// Drawn by PDF.js (vendor/pdfjs), loaded only when a PDF is opened.

const pdfPane = $('pdfPane'),
  pdfView = $('pdfView'),
  pdfPages = $('pdfPages'),
  splitter = $('splitter');
const PDF_FILE = 'soal'; // its name in the browser's storage, from an earlier version
const problem = { doc: null, sizes: [], open: false, split: 0.42, scale: 1, page: 0, at: 0, token: 0 };
try {
  const p = JSON.parse(localStorage.getItem('teachify-pdf')) || {};
  for (const k of ['open', 'split', 'scale', 'page', 'at']) if (k in p) problem[k] = p[k];
} catch {}
let problemSaveTimer = 0;
function saveSoalPrefs() {
  clearTimeout(problemSaveTimer);
  problemSaveTimer = setTimeout(() => {
    const { open, split, scale, page, at } = problem;
    try {
      localStorage.setItem('teachify-pdf', JSON.stringify({ open, split, scale, page, at }));
    } catch {}
  }, 200);
}

// ---------- Loading ----------
let pdfjsReady = null;
function loadPdfjs() {
  return (pdfjsReady ||= import('../vendor/pdfjs/pdf.min.mjs')
    .then(lib => {
      lib.GlobalWorkerOptions.workerSrc = new URL('vendor/pdfjs/pdf.worker.min.mjs', document.baseURI).href;
      return lib;
    })
    .catch(err => {
      pdfjsReady = null;
      throw err;
    }));
}

async function showPdf(blob) {
  const token = ++problem.token;
  const lib = await loadPdfjs();
  const asset = dir => new URL('vendor/pdfjs/' + dir + '/', document.baseURI).href;
  const doc = await lib.getDocument({
    data: await blob.arrayBuffer(),
    cMapUrl: asset('cmaps'),
    cMapPacked: true,
    standardFontDataUrl: asset('standard_fonts'),
    isEvalSupported: false,
  }).promise;
  const sizes = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const v = (await doc.getPage(n)).getViewport({ scale: 1 });
    sizes.push({ w: v.width, h: v.height });
  }
  if (token !== problem.token) {
    doc.destroy();
    return false;
  } // another file was opened meanwhile
  problem.doc?.destroy();
  problem.doc = doc;
  problem.sizes = sizes;
  buildPdfPages();
  return true;
}

async function openPdfFile(file) {
  if (!file) return;
  $('status').textContent = 'Opening the PDF.';
  try {
    if (!(await showPdf(file))) return;
  } catch (err) {
    $('status').textContent =
      err?.name === 'PasswordException' ? 'This PDF is locked with a password.' : "This PDF can't be opened.";
    return;
  }
  Object.assign(problem, { page: 0, at: 0, scale: 1 });
  showProblem(true);
  pdfView.scrollTo(0, 0);
  try {
    await fileStore('readwrite', s => s.put(file, PDF_FILE));
    pdfChanged();
    $('status').textContent = '';
    hideToast();
  } catch {
    $('status').textContent = 'This PDF has to be opened again after a refresh.';
  }
}

// ---------- Pages ----------
// Only pages near the visible area are drawn; the rest are blank sheets of the right size.
const near = new Set();
const pdfSeen = new IntersectionObserver(
  entries => {
    for (const e of entries) {
      const i = Number(e.target.dataset.i);
      if (e.isIntersecting) {
        near.add(i);
        drawPdfPage(i);
      } else if (near.delete(i)) {
        e.target.task?.cancel();
        e.target.task = null;
        e.target.drawn = 0;
        e.target.querySelector('canvas')?.remove(); // pen strokes stay
      }
    }
  },
  { root: pdfView, rootMargin: '600px 0px' },
);

function buildPdfPages() {
  pdfSeen.disconnect();
  near.clear();
  pdfPages.replaceChildren(
    ...problem.sizes.map((_, i) => {
      const d = document.createElement('div');
      d.className = 'pdf-page';
      d.dataset.i = i;
      return d;
    }),
  );
  sizePdfPages();
  for (const d of pdfPages.children) pdfSeen.observe(d);
  paintedPdfInk = undefined;
  renderPdfInk();
}

// scale 1 = as wide as the panel, so moving the divider keeps the page fitted
function sizePdfPages() {
  const base = Math.max(80, pdfView.clientWidth - 16);
  [...pdfPages.children].forEach((d, i) => {
    const w = base * problem.scale;
    d.style.width = w + 'px';
    d.style.height = (w * problem.sizes[i].h) / problem.sizes[i].w + 'px';
  });
  $('pdfFit').textContent = Math.round(problem.scale * 100) + '%';
}

let redrawTimer = 0;
function redrawSoon() {
  clearTimeout(redrawTimer);
  redrawTimer = setTimeout(() => near.forEach(drawPdfPage), 140);
}

async function drawPdfPage(i) {
  const d = pdfPages.children[i],
    doc = problem.doc;
  if (!d || !doc) return;
  const size = problem.sizes[i],
    css = d.clientWidth;
  let k = (css * (devicePixelRatio || 1)) / size.w;
  k = Math.min(k, Math.sqrt(16e6 / (size.w * size.h))); // canvas size limit
  if (!css || Math.abs((d.drawn || 0) - k) < 0.005) return;
  d.task?.cancel();
  d.drawn = k;
  try {
    const page = await doc.getPage(i + 1);
    if (d.drawn !== k) return;
    const viewport = page.getViewport({ scale: k }),
      canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const task = (d.task = page.render({ canvasContext: canvas.getContext('2d'), viewport }));
    await task.promise;
    if (d.drawn !== k) return;
    d.querySelector('canvas')?.remove(); // the old drawing stayed, stretched, until this one was ready
    d.prepend(canvas);
  } catch (err) {
    if (err?.name !== 'RenderingCancelledException' && d.drawn === k) d.drawn = 0;
  }
}

// ---------- Position ----------
// Remembered as page + fraction of the page, so it survives zooming and resizing.
function readPdfPosition() {
  const top = pdfView.scrollTop + 8;
  const i = [...pdfPages.children].findIndex(d => d.offsetTop + d.offsetHeight > top);
  if (i < 0) return;
  const d = pdfPages.children[i];
  problem.page = i;
  problem.at = Math.max(0, (top - d.offsetTop) / d.offsetHeight);
  showPdfPageNumber();
}
function pdfPageInView() {
  const mid = pdfView.scrollTop + pdfView.clientHeight / 2;
  const i = [...pdfPages.children].findIndex(d => d.offsetTop + d.offsetHeight > mid);
  return i < 0 ? problem.sizes.length - 1 : i;
}
function showPdfPageNumber() {
  $('pdfPage').textContent = pdfPageInView() + 1 + '/' + problem.sizes.length;
}
function restorePdfPosition() {
  const d = pdfPages.children[problem.page];
  if (d) pdfView.scrollTop = d.offsetTop + problem.at * d.offsetHeight - 8;
  showPdfPageNumber();
}
let pdfScrollFrame = 0;
pdfView.addEventListener('scroll', () => {
  if (!pdfScrollFrame)
    pdfScrollFrame = requestAnimationFrame(() => {
      pdfScrollFrame = 0;
      if (problem.open) {
        readPdfPosition();
        saveSoalPrefs();
      }
    });
});

function zoomPdf(next, clientX, clientY) {
  next = Math.max(0.4, Math.min(5, next));
  if (!problem.doc || next === problem.scale) return;
  const r = pdfView.getBoundingClientRect(),
    x = (clientX ?? r.left + r.width / 2) - r.left,
    y = (clientY ?? r.top + r.height / 2) - r.top;
  // keep the point under the cursor in place
  const d =
    [...pdfPages.children].find(p => p.offsetTop + p.offsetHeight > pdfView.scrollTop + y) || pdfPages.lastElementChild;
  const fx = (pdfView.scrollLeft + x - d.offsetLeft) / d.offsetWidth,
    fy = (pdfView.scrollTop + y - d.offsetTop) / d.offsetHeight;
  problem.scale = next;
  sizePdfPages();
  pdfView.scrollLeft = d.offsetLeft + fx * d.offsetWidth - x;
  pdfView.scrollTop = d.offsetTop + fy * d.offsetHeight - y;
  readPdfPosition();
  redrawSoon();
  saveSoalPrefs();
}
$('pdfIn').onclick = () => zoomPdf(problem.scale * 1.2);
$('pdfOut').onclick = () => zoomPdf(problem.scale / 1.2);
$('pdfFit').onclick = () => zoomPdf(1);
pdfPane.addEventListener(
  'wheel',
  e => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const delta = Math.max(-40, Math.min(40, e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY));
    zoomPdf(problem.scale * Math.exp(-delta * ZOOM_SPEED), e.clientX, e.clientY);
  },
  { passive: false },
);

// Drag to move (the laser and the pen take over the pointer while they are on).
pdfView.addEventListener('pointerdown', e => {
  if (
    e.pointerType === 'touch' ||
    (e.button !== 0 && e.button !== 1) ||
    (e.offsetX > pdfView.clientWidth && e.target === pdfView)
  )
    return;
  e.preventDefault();
  document.activeElement?.blur?.();
  clearSelection();
  pdfView.focus({ preventScroll: true });
  const start = { x: e.clientX, y: e.clientY, left: pdfView.scrollLeft, top: pdfView.scrollTop };
  pdfView.setPointerCapture(e.pointerId);
  const move = v => {
    pdfView.scrollLeft = start.left - (v.clientX - start.x);
    pdfView.scrollTop = start.top - (v.clientY - start.y);
  };
  const up = () => {
    for (const t of ['pointerup', 'pointercancel']) pdfView.removeEventListener(t, up);
    pdfView.removeEventListener('pointermove', move);
  };
  pdfView.addEventListener('pointermove', move);
  for (const t of ['pointerup', 'pointercancel']) pdfView.addEventListener(t, up);
});

// ---------- Split ----------
function layoutSoal() {
  const rail = getComputedStyle(railEl).position === 'fixed' ? 0 : railEl.offsetLeft + railEl.offsetWidth;
  const room = innerWidth - rail - 14 - parseFloat(getComputedStyle(pdfPane).marginLeft);
  problem.split = Math.max(0.15, Math.min(0.8, problem.split));
  pdfPane.style.width = Math.round(room * problem.split) + 'px';
  splitter.setAttribute('aria-valuenow', Math.round(problem.split * 100));
  if (!problem.open || !problem.doc) return;
  sizePdfPages();
  restorePdfPosition();
  redrawSoon();
}
// Refit the notes without rebuilding them (cheap enough to run while dragging).
function fitNotes() {
  if (isBoard()) return;
  if (userZoom && zoom > fitZoom()) return;
  userZoom = false;
  zoom = fitZoom();
  $('surface').style.zoom = zoom;
  $('zoomLabel').textContent = Math.round(zoom * 100) + '%';
  activeLine?.place();
}

function closePdf() {
  problem.token++;
  problem.doc?.destroy();
  problem.doc = null;
  problem.sizes = [];
  buildPdfPages();
  if (problem.open) showProblem(false);
}
// Another tab opened another note: show that note's PDF.
async function rereadPdf() {
  const file = await fileStore('readonly', s => s.get(PDF_FILE)).catch(() => null),
    open = problem.open;
  if (!file) {
    closePdf();
    return;
  }
  Object.assign(problem, { page: 0, at: 0, scale: 1, open: false });
  if (await showPdf(file).catch(() => false)) showProblem(open);
}
function showProblem(on) {
  const page = visiblePage();
  problem.open = on;
  pdfPane.hidden = splitter.hidden = !on;
  $('problem').setAttribute('aria-pressed', String(on));
  layoutSoal();
  userZoom = false;
  fitNotes();
  goToPage(page);
  saveSoalPrefs();
  if (pen.tool) renderPenPanel(); // its button to clear the PDF
}
$('problem').onclick = () => {
  if (problem.open) showProblem(false);
  else if (problem.doc) showProblem(true);
  else $('pdfFile').click();
};
$('pdfClose').onclick = () => showProblem(false);
$('pdfOpen').onclick = () => $('pdfFile').click();
$('pdfFile').onchange = e => {
  openPdfFile(e.target.files[0]);
  e.target.value = '';
};

function setSplit(value) {
  problem.split = value;
  layoutSoal();
  fitNotes();
  saveSoalPrefs();
}
splitter.addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  splitter.setPointerCapture(e.pointerId);
  splitter.classList.add('dragging');
  document.body.classList.add('splitting');
  const x0 = e.clientX,
    w0 = pdfPane.offsetWidth,
    room = w0 / problem.split;
  let frame = 0,
    x = x0;
  const move = v => {
    x = v.clientX;
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0;
        setSplit((w0 + x - x0) / room);
      });
  };
  const up = () => {
    splitter.removeEventListener('pointermove', move);
    for (const t of ['pointerup', 'pointercancel']) splitter.removeEventListener(t, up);
    splitter.classList.remove('dragging');
    document.body.classList.remove('splitting');
  };
  splitter.addEventListener('pointermove', move);
  for (const t of ['pointerup', 'pointercancel']) splitter.addEventListener(t, up);
});
splitter.addEventListener('dblclick', () => setSplit(0.5));
splitter.addEventListener('keydown', e => {
  const step = { ArrowLeft: -0.03, ArrowRight: 0.03 }[e.key];
  if (step) {
    e.preventDefault();
    e.stopPropagation();
    setSplit(problem.split + step);
  }
});
addEventListener('resize', layoutSoal);
new MutationObserver(() => {
  if (problem.open) {
    layoutSoal();
    fitNotes();
  }
}).observe(document.body, { attributes: true, attributeFilter: ['class'] }); // teaching mode hides the rail

// Drop a PDF anywhere
const hasPdf = e => [...(e.dataTransfer?.items || [])].some(i => i.type === 'application/pdf');
addEventListener('dragover', e => {
  if (hasPdf(e)) e.preventDefault();
});
addEventListener('drop', e => {
  const file = [...(e.dataTransfer?.files || [])].find(f => f.type === 'application/pdf');
  if (file) {
    e.preventDefault();
    openPdfFile(file);
  }
});

// Reopen the last PDF
(async () => {
  try {
    const file = await fileStore('readonly', s => s.get(PDF_FILE));
    if (!file || problem.token) return;
    const wasOpen = problem.open;
    problem.open = false;
    if ((await showPdf(file)) && wasOpen) showProblem(true);
  } catch {
    problem.open = false;
  }
})();
