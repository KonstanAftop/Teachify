// Stylus / pen: freehand ink on book pages, the board and the problem PDF (pdf-ink.js). Strokes are part of the notes
// (saved, undoable, printed to PDF). Book and board keep separate ink, like their boxes.
// P (outside typing) or the sidebar button toggles it; E switches to the eraser; Esc turns it off.
// A stylus's eraser end always erases. While the pen is on, clicks don't edit boxes and
// a finger on a touch screen scrolls instead of drawing (palm rejection).
//
// Stroke: { id, page, tool: 'pen'|'hl', ink, size, pr (pressure-sensitive), pts: [[x, y, pressure], …] }
// Coordinates are sheet pixels (same as box layouts), so ink stays put at any zoom.

const PEN_SIZES = [
  ['thin', 'Thin', 2],
  ['mid', 'Medium', 4],
  ['thick', 'Thick', 8],
];
const HL_SIZE = 22,
  PDF_HL_SIZE = 16; // printed text is smaller
const pen = {
  tool: null,
  ink: '',
  hl: 'yellow',
  size: 'mid',
  last: 'pen',
  smooth: true,
  snap: true,
  stroke: null,
  erasing: null,
  touch: null,
};
try {
  Object.assign(pen, JSON.parse(localStorage.getItem('teachify-pen')) || {}, { tool: null });
} catch {}
const savePenPrefs = () => {
  try {
    localStorage.setItem(
      'teachify-pen',
      JSON.stringify({ ink: pen.ink, hl: pen.hl, size: pen.size, last: pen.last, smooth: pen.smooth, snap: pen.snap }),
    );
  } catch {}
};

function inkList() {
  const d = state.docs[state.mode];
  return d.ink || (d.ink = []);
}

// ---------- Tool state & sidebar panel ----------
function setPen(tool) {
  if (tool && laser.on) setLaser(false);
  pen.tool = tool;
  if (tool && tool !== 'eraser') pen.last = tool;
  pen.stroke = pen.erasing = pen.touch = null;
  for (const id of ['viewport', 'pdfView']) {
    $(id).classList.toggle('pen-mode', !!tool);
    $(id).classList.toggle('eraser-mode', tool === 'eraser');
  }
  $('pen').setAttribute('aria-pressed', String(!!tool));
  $('penPanel').hidden = !tool;
  if (tool) {
    document.activeElement?.blur?.();
    document.getSelection().removeAllRanges();
    clearSelection();
    renderPenPanel();
  }
  savePenPrefs();
}

const PEN_MAIN = ['', 'red', 'blue']; // the rest of the colours show under "More"
const penIcon = d => `<svg aria-hidden="true" viewBox="0 0 24 24">${d}</svg>`;
let penMore = false;
function renderPenPanel() {
  const panel = $('penPanel');
  panel.replaceChildren();
  panelHead(panel, 'Turn off pen (Esc)', () => setPen(null));
  const btn = (label, title, pressed, action, cls = '') => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.title = title;
    b.setAttribute('aria-label', title);
    if (pressed !== null) b.setAttribute('aria-pressed', String(pressed));
    b.innerHTML = label;
    b.onclick = () => {
      action();
      savePenPrefs();
      renderPenPanel();
    };
    panel.append(b);
    return b;
  };
  const sep = () => panel.append(document.createElement('hr'));
  const hl = pen.tool === 'hl' || (pen.tool === 'eraser' && pen.last === 'hl');
  if (hl) {
    for (const [c, name] of HIGHLIGHTS)
      btn(
        '',
        'Highlighter ' + name.toLowerCase(),
        pen.hl === c,
        () => {
          pen.hl = c;
          setPen('hl');
        },
        'dot',
      ).style.setProperty('--sw', `var(--hl-${c})`);
  } else {
    for (const [ink, name] of INKS)
      if (penMore || PEN_MAIN.includes(ink) || pen.ink === ink)
        btn(
          '',
          'Ink ' + name.toLowerCase(),
          pen.ink === ink,
          () => {
            pen.ink = ink;
            setPen('pen');
          },
          'dot',
        ).style.setProperty('--sw', ink ? `var(--ink-${ink})` : 'var(--fg)');
    sep();
    for (const [k, name, w] of PEN_SIZES)
      if (penMore || k !== 'thick' || pen.size === k)
        btn(`<i style="width:${w + 3}px;height:${w + 3}px"></i>`, 'Size ' + name.toLowerCase(), pen.size === k, () => {
          pen.size = k;
          setPen('pen');
        });
  }
  sep();
  btn(
    penIcon('<path d="M8 13l7-9 5 4-7 9z"/><path d="M8 13l5 4-3 2H6z"/><path d="M4 21h16"/>'),
    'Highlighter',
    pen.tool === 'hl',
    () => setPen(pen.tool === 'hl' ? 'pen' : 'hl'),
  );
  btn(
    penIcon('<path d="M9 19l-5-5 9-9 7 7-7 7z"/><path d="M9 9l7 7M9 19h11"/>'),
    'Eraser (E)',
    pen.tool === 'eraser',
    () => setPen(pen.tool === 'eraser' ? pen.last : 'eraser'),
  );
  sep();
  btn(penIcon('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'), 'Undo (Ctrl+Z)', null, () =>
    historyStep(),
  ).id = 'penUndo';
  btn(penIcon('<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>'), 'Redo (Ctrl+Shift+Z)', null, () =>
    historyStep(true),
  ).id = 'penRedo';
  paintUndo();
  if (penMore) {
    btn(penIcon('<path d="M3 14c3-8 6-8 9-2s6 6 9-2"/>'), 'Smooth strokes', pen.smooth, () => {
      pen.smooth = !pen.smooth;
    });
    btn(
      penIcon('<rect x="4" y="10" width="10" height="10"/><circle cx="15" cy="9" r="5"/>'),
      'Tidy shapes when the pen is held',
      pen.snap,
      () => {
        pen.snap = !pen.snap;
      },
    );
    btn(
      penIcon('<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>'),
      isBoard() ? 'Clear pen strokes on this board' : 'Clear pen strokes on this page',
      null,
      clearInkOnPage,
    );
    if (typeof problem !== 'undefined' && problem.open)
      btn(
        penIcon('<path d="M13 3H6v18h12V8zM13 3v5h5M9.5 12.5l5 5M14.5 12.5l-5 5"/>'),
        'Clear pen strokes on this PDF page',
        null,
        clearPdfInk,
      );
  }
  btn(
    penIcon(penMore ? '<path d="M6 15l6-6 6 6"/>' : '<path d="M6 9l6 6 6-6"/>'),
    penMore ? 'Less' : 'More',
    null,
    () => {
      penMore = !penMore;
    },
  );
  placePanel(panel);
}

// Undo and Redo are greyed out when there is nothing to take back. Called after every change.
function paintUndo() {
  if ($('penUndo')) $('penUndo').disabled = !history.length;
  if ($('penRedo')) $('penRedo').disabled = !future.length;
}

function clearInkOnPage() {
  const page = visiblePage(),
    before = inkList().length;
  state.docs[state.mode].ink = inkList().filter(s => (isBoard() ? 0 : s.page) !== page);
  const gone = before - inkList().length;
  if (!gone) {
    $('status').textContent = 'There are no pen strokes here.';
    return;
  }
  save();
  render();
  notifyUndo(count(gone, 'pen stroke') + ' deleted.');
}

$('pen').onclick = () => setPen(pen.tool ? null : pen.last);

// ---------- Drawing ----------
// The sheet under the pen: a page of the notes, or a page of the problem PDF.
function penSheet(target) {
  const el = target.closest?.('.book-page, .pdf-page');
  if (!el) return null;
  if (el.dataset.i) return { el, pdf: true, page: Number(el.dataset.i) };
  return { el, pdf: false, page: isBoard() ? 0 : Number(el.id.replace('page-', '')) || 0 };
}
const sheetScale = sheet => (sheet.pdf ? sheet.el.offsetWidth / problem.sizes[sheet.page].w : zoom);

function sheetPoint(sheet, e) {
  const r = sheet.el.getBoundingClientRect(),
    k = sheetScale(sheet);
  return [r1((e.clientX - r.left) / k), r1((e.clientY - r.top) / k)];
}

// Pointer pressure: real for a stylus; mouse and finger get a steady width.
const pressureOf = e => (e.pointerType === 'pen' ? e.pressure || 0.5 : 0.5);
const isStylusEraser = e => e.pointerType === 'pen' && (e.button === 5 || e.buttons & 32);

function eraseAt(sheet, a, b) {
  const reach = 8 / Math.min(1, sheetScale(sheet)) ** 0.5; // a little more forgiving when zoomed out
  const near = s => {
    const extra = (s.tool === 'hl' ? s.size : s.size * 1.2) / 2 + reach;
    for (let i = 0; i < s.pts.length; i++) {
      const p = s.pts[i],
        q = s.pts[Math.min(i + 1, s.pts.length - 1)];
      if (segDist(a, b, p, q) <= extra) return true;
    }
    return false;
  };
  const here = s => (sheet.pdf ? onPdfPage(s, sheet.page) : (isBoard() ? 0 : s.page) === sheet.page);
  const keep = [];
  let removed = 0;
  for (const s of sheet.pdf ? pdfInkList() : inkList()) {
    if (here(s) && near(s)) {
      sheet.el.querySelector(`.ink-layer path[data-id="${s.id}"]`)?.remove();
      removed++;
    } else keep.push(s);
  }
  if (removed) state.docs[sheet.pdf ? 'pdf' : state.mode].ink = keep;
  return removed;
}

// Distance between segments ab and pq (sampled; good enough at pen scale).
function segDist(a, b, p, q) {
  let best = Infinity;
  for (let t = 0; t <= 1; t += 0.25) {
    const x = a[0] + (b[0] - a[0]) * t,
      y = a[1] + (b[1] - a[1]) * t;
    const dx = q[0] - p[0],
      dy = q[1] - p[1],
      len = dx * dx + dy * dy;
    const u = len ? Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / len)) : 0;
    best = Math.min(best, Math.hypot(x - p[0] - u * dx, y - p[1] - u * dy));
  }
  return best;
}

let penFrame = 0;
function paintLive() {
  penFrame = 0;
  const s = pen.stroke;
  if (!s) return;
  s.el.setAttribute('d', strokeD(s.data));
}

function penUp(e) {
  if (pen.touch && e.pointerId === pen.touch.id) {
    pen.touch = null;
    e.stopPropagation();
    return;
  }
  const er = pen.erasing;
  if (er && e.pointerId === er.id) {
    e.stopPropagation();
    pen.erasing = null;
    if (er.removed) {
      save();
      notifyUndo(count(er.removed, 'pen stroke') + ' deleted.');
    }
    return;
  }
  const s = pen.stroke;
  if (!s || e.pointerId !== s.id) return;
  e.stopPropagation();
  pen.stroke = null;
  clearTimeout(s.timer);
  cancelAnimationFrame(penFrame);
  penFrame = 0;
  if (e.type === 'pointercancel' && s.data.pts.length < 2) {
    s.el.remove();
    return;
  }
  if (!s.snapped && pen.smooth) refineStroke(s);
  s.el.setAttribute('d', strokeD(s.data));
  (s.sheet.pdf ? pdfInkList() : inkList()).push(s.data);
  save();
}
for (const vpPen of [$('viewport'), $('pdfView')]) {
  vpPen.addEventListener(
    'pointerdown',
    e => {
      if (!pen.tool && !isStylusEraser(e)) return;
      if (spaceHeld || e.button === 1) return; // panning (features.js) wins
      e.preventDefault();
      e.stopPropagation();
      if (e.pointerType === 'touch') {
        // finger scrolls; ignored while the stylus is drawing
        if (!pen.stroke && !pen.erasing)
          pen.touch = { id: e.pointerId, x: e.clientX, y: e.clientY, left: vpPen.scrollLeft, top: vpPen.scrollTop };
        return;
      }
      if (e.button !== 0 && e.button !== 5) return;
      const sheet = penSheet(e.target);
      if (!sheet) return;
      const page = sheet.page;
      if (!sheet.pdf) activePage = page;
      vpPen.setPointerCapture(e.pointerId);
      const pt = sheetPoint(sheet, e);
      if (pen.tool === 'eraser' || isStylusEraser(e)) {
        pen.erasing = { id: e.pointerId, sheet, last: pt, removed: eraseAt(sheet, pt, pt) };
        return;
      }
      const hl = pen.tool === 'hl';
      const data = {
        id: uid(),
        page,
        tool: hl ? 'hl' : 'pen',
        ink: hl ? pen.hl : pen.ink,
        size: hl ? (sheet.pdf ? PDF_HL_SIZE : HL_SIZE) : PEN_SIZES.find(([k]) => k === pen.size)[2],
        pr: !hl && e.pointerType === 'pen' ? 1 : 0,
        pts: [[...pt, Math.round(pressureOf(e) * 100) / 100]],
      };
      if (!data.ink) delete data.ink;
      if (!data.pr) delete data.pr;
      if (sheet.pdf) data.pdf = pdfKey();
      const el = strokeEl(data);
      inkLayer(sheet.el, hl ? 'hl' : 'pen').append(el);
      pen.stroke = { id: e.pointerId, sheet, data, el, raw: data.pts[0], still: { x: e.clientX, y: e.clientY } };
      armHold(pen.stroke);
    },
    true,
  );

  vpPen.addEventListener(
    'pointermove',
    e => {
      if (pen.touch && e.pointerId === pen.touch.id) {
        e.stopPropagation();
        vpPen.scrollLeft = pen.touch.left - (e.clientX - pen.touch.x);
        vpPen.scrollTop = pen.touch.top - (e.clientY - pen.touch.y);
        return;
      }
      const er = pen.erasing;
      if (er && e.pointerId === er.id) {
        e.stopPropagation();
        for (const c of e.getCoalescedEvents?.() || [e]) {
          const pt = sheetPoint(er.sheet, c);
          er.removed += eraseAt(er.sheet, er.last, pt);
          er.last = pt;
        }
        return;
      }
      const s = pen.stroke;
      if (!s || e.pointerId !== s.id) return;
      e.stopPropagation();
      if (s.snapped) return; // already turned into a clean shape; wait for pen-up
      const pts = s.data.pts;
      for (const c of e.getCoalescedEvents?.() || [e]) {
        const [rx, ry] = sheetPoint(s.sheet, c),
          last = pts.at(-1);
        s.raw = [rx, ry];
        // stabilizer: the ink follows the pen with a little lag, which irons out hand tremor
        const x = pen.smooth ? r1(last[0] + (rx - last[0]) * SMOOTH_FOLLOW) : rx;
        const y = pen.smooth ? r1(last[1] + (ry - last[1]) * SMOOTH_FOLLOW) : ry;
        if (Math.hypot(x - last[0], y - last[1]) < 0.8) continue;
        // light pressure smoothing so the line doesn't wobble
        const p = s.data.pr ? Math.round((last[2] * 0.4 + pressureOf(c) * 0.6) * 100) / 100 : 0.5;
        pts.push([x, y, p]);
      }
      // holding still at the end of a stroke turns it into a clean shape
      if (Math.hypot(e.clientX - s.still.x, e.clientY - s.still.y) > HOLD_SLOP) {
        s.still = { x: e.clientX, y: e.clientY };
        armHold(s);
      }
      if (!penFrame) penFrame = requestAnimationFrame(paintLive);
    },
    true,
  );

  vpPen.addEventListener('pointerup', penUp, true);
  vpPen.addEventListener('pointercancel', penUp, true);
  for (const type of ['click', 'dblclick', 'mousedown', 'contextmenu', 'selectstart'])
    vpPen.addEventListener(
      type,
      e => {
        if (pen.tool) {
          e.preventDefault();
          e.stopPropagation();
        }
      },
      true,
    );
}

document.addEventListener(
  'keydown',
  e => {
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape' && pen.tool) {
      e.stopPropagation();
      setPen(null);
      return;
    }
    if (e.repeat || typingTarget(e.target)) return;
    const k = e.key.toLowerCase();
    if (k === 'p') {
      e.preventDefault();
      setPen(pen.tool ? null : pen.last);
    } else if (k === 'e' && pen.tool) {
      e.preventDefault();
      setPen(pen.tool === 'eraser' ? pen.last : 'eraser');
    }
  },
  true,
);

// Picking a writing/insert tool in the sidebar means "back to typing": pen (and laser) turn off
// first, so the new line gets focus and clicks edit boxes again. Capture runs before onclick.
for (const id of ['addText', 'addImage', 'addGraph', 'addShape'])
  $(id).addEventListener(
    'click',
    () => {
      if (pen.tool) setPen(null);
      if (laser.on) setLaser(false);
    },
    true,
  );

// Mode switch (Book / Board) rebuilds the panel's "clear" label.
for (const id of ['book', 'board'])
  $(id).addEventListener('click', () => {
    if (pen.tool) renderPenPanel();
  });

render();
