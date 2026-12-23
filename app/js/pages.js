// Shared renderer for the paged book and the free board.
// Both are sheets of absolutely positioned boxes ("groups"); a box holds writing steps
// (math/text) or a visual (image/graph/shape). Book and board keep separate content:
// state.docs.book and state.docs.board. state.blocks / state.layouts / state.pages are
// accessors that always point at the document of the current mode.
let activePage = 0,
  bookPosition = null;
// Landscape is 16:9 (fills a shared screen); portrait has A4 proportions. One choice for the whole book.
const BOOK = {
  get w() {
    return state.docs.book.portrait ? 768 : 1280;
  },
  get h() {
    return state.docs.book.portrait ? 1080 : 720;
  },
  top: 24,
};
const LAYOUT_VERSION = 2;
const BOARD_MIN = { w: 2400, h: 1600 };
const GRID = 24;
const INKS = [
  ['', 'Default', 0],
  ['red', 'Red', 1],
  ['blue', 'Blue', 2],
  ['green', 'Green', 3],
  ['orange', 'Orange', 4],
  ['purple', 'Purple', 5],
];

function uid() {
  return Date.now() + Math.random();
}

function emptyDoc() {
  return { blocks: [], layouts: {}, pages: 1 };
}

function hydrate(s) {
  if (!s.docs) {
    s.docs = { book: { blocks: s.blocks || [], layouts: s.layouts, pages: s.pages || 1 }, board: emptyDoc() };
    delete s.blocks;
    delete s.layouts;
    delete s.pages;
  }
  if (!s.docs.book) s.docs.book = emptyDoc();
  if (!s.docs.board) s.docs.board = emptyDoc();
  if (s.mode !== 'board') s.mode = 'book';
  for (const k of ['blocks', 'layouts', 'pages'])
    Object.defineProperty(s, k, {
      get() {
        return s.docs[s.mode][k];
      },
      set(v) {
        s.docs[s.mode][k] = v;
      },
      enumerable: false,
      configurable: true,
    });
  return s;
}

function isBoard() {
  return state.mode === 'board';
}

function sheetSize() {
  if (!isBoard()) return { w: BOOK.w, h: BOOK.h, top: BOOK.top };
  const d = state.docs.board;
  return { w: Math.max(BOARD_MIN.w, d.w || 0), h: Math.max(BOARD_MIN.h, d.h || 0), top: GRID };
}

// rows: how many rows must stay above the bottom edge (text needs less than a graph)
function clampLayout(l, rows = 6) {
  const { w, h, top } = sheetSize();
  const right = Math.floor(w / GRID - 1) * GRID;
  l.width = Math.max(2 * GRID, Math.min(right - GRID, l.width));
  l.x = Math.max(GRID, Math.min(right - l.width, l.x));
  l.y = Math.max(top, Math.min(h - rows * GRID, l.y));
}

function snapLayout(l) {
  l.x = Math.round(l.x / GRID) * GRID;
  l.y = Math.round(l.y / GRID) * GRID;
  l.width = Math.round(l.width / GRID) * GRID;
  clampLayout(l);
}

// The board grows when a box is dropped near its right or bottom edge.
function growBoard(l, el) {
  if (!isBoard()) return false;
  const d = state.docs.board,
    size = sheetSize();
  let grew = false;
  if (l.x + l.width > size.w - 300) {
    d.w = size.w + 800;
    grew = true;
  }
  if (l.y + (el?.offsetHeight || 0) > size.h - 300) {
    d.h = size.h + 800;
    grew = true;
  }
  return grew;
}

// Old notes (before pages existed) get a layout without losing content.
function prepareBook() {
  let changed = false;
  if (!state.pages) {
    state.pages = 1;
    changed = true;
  }
  if (!state.layouts) {
    state.layouts = {};
    let page = 0,
      y = 70,
      group = null;
    for (const b of state.blocks) {
      const writing = ['math', 'text'].includes(b.type);
      if (!writing || !group || y > BOOK.h - 120) {
        if (y > BOOK.h - 120) {
          page++;
          y = 70;
        }
        group = uid();
        state.layouts[group] = { page, x: 40, y, width: writing ? 650 : 340 };
      }
      b.group = group;
      y += writing ? Math.max(38, (b.content || '').split('\n').length * 32) : 340;
      if (!writing) group = null;
    }
    state.pages = Math.max(state.pages, page + 1);
    changed = true;
  }
  for (const b of state.blocks)
    if (!b.group || !state.layouts[b.group]) {
      b.group = newGroup(0, 40, 90);
      changed = true;
    }
  if (!isBoard() && state.docs.book.layout !== LAYOUT_VERSION) {
    migrateToLandscape();
    changed = true;
  }
  for (const doc of [state.docs.book, state.docs.board])
    if (doc.font !== FONT) {
      migrateFont(doc);
      changed = true;
    }
  for (const doc of [state.docs.book, state.docs.board])
    if (!doc.slash) {
      for (const b of doc.blocks) if (['math', 'text'].includes(b.type)) b.content = addSlashes(b.content || '');
      doc.slash = 1;
      changed = true;
    }
  if (changed) save();
}

// Writing grew from 16px to fill one square (21px type on 24px rows). Boxes widen with it, as far as the page and the box
// to their right allow, so lines break where they did; everything lands on the squares.
// The first render afterwards moves down boxes that would now overlap (settleBoxes).
const FONT = 21; // stored on each document so it migrates once
const settle = new Set();
function migrateFont(doc) {
  const all = Object.entries(doc.layouts || {}),
    old = all.map(([g, l]) => ({ g, ...l }));
  if (all.length)
    try {
      localStorage.setItem('teachify-backup-16px', localStorage.getItem(STORAGE_KEY));
    } catch {}
  const pageW = doc === state.docs.board ? Math.max(BOARD_MIN.w, doc.w || 0) : BOOK.w,
    right = Math.floor(pageW / GRID - 1) * GRID;
  const snap = n => Math.round(n / GRID) * GRID;
  for (const [g, l] of all) {
    const o = old.find(x => x.g === g);
    l.x = Math.max(GRID, snap(l.x));
    l.y = Math.max(GRID, snap(l.y));
    if (doc.blocks.some(b => String(b.group) === g && ['math', 'text'].includes(b.type))) {
      const next = old
        .filter(n => n.g !== g && n.page === o.page && n.x >= o.x + o.width - 5 && Math.abs(n.y - o.y) < 400)
        .map(n => snap(n.x) - GRID);
      l.width = Math.max(snap(o.width), Math.min(snap(o.width * 1.3), Math.min(right, ...next) - l.x));
    } else l.width = snap(l.width);
    l.width = Math.max(6 * GRID, Math.min(l.width, right - l.x));
  }
  doc.font = FONT;
  settle.add(doc);
}

function settleBoxes() {
  const doc = state.docs[state.mode];
  if (!settle.delete(doc)) return;
  const boxes = Object.entries(state.layouts)
    .map(([g, l]) => ({ l, el: document.getElementById('object-' + g) }))
    .filter(b => b.el?.querySelector('.line-wrap'))
    .sort((a, b) => a.l.page - b.l.page || a.l.y - b.l.y);
  const placed = [];
  for (const b of boxes) {
    const h = b.el.offsetHeight;
    for (const p of placed)
      if (p.page === b.l.page && b.l.x < p.x + p.w && p.x < b.l.x + b.l.width && b.l.y < p.y + p.h && p.y < b.l.y + h)
        b.l.y = Math.ceil((p.y + p.h) / GRID) * GRID;
    if (!isBoard()) b.l.y = Math.min(b.l.y, BOOK.h - 6 * GRID);
    b.el.style.top = b.l.y + 'px';
    placed.push({ page: b.l.page, x: b.l.x, y: b.l.y, w: b.l.width, h });
  }
  save();
}

// Portrait pages (780 × 1050) → landscape (1280 × 720). Nothing is deleted or resized:
// boxes keep x and width; boxes below the new page height move to the following page(s).
function migrateToLandscape() {
  const doc = state.docs.book,
    OLD_H = 1050,
    usable = BOOK.h - BOOK.top - 96;
  const entries = Object.values(doc.layouts || {});
  if (entries.length && Math.max(...entries.map(l => l.y)) < BOOK.h - 96 && doc.pages === 1) {
    doc.layout = LAYOUT_VERSION;
    return;
  }
  const oldPages = Math.max(doc.pages || 1, ...entries.map(l => l.page + 1));
  let base = 0;
  for (let p = 0; p < oldPages; p++) {
    const boxes = entries.filter(l => l.page === p);
    let needed = 1;
    for (const l of boxes) {
      const k = Math.max(0, Math.floor((Math.min(l.y, OLD_H) - BOOK.top) / usable));
      l.page = base + k;
      l.y = l.y - k * usable;
      l.width = Math.min(l.width, BOOK.w - 30);
      needed = Math.max(needed, k + 1);
    }
    base += needed;
  }
  doc.pages = Math.max(1, base);
  doc.layout = LAYOUT_VERSION;
}

// Turn the paper. Boxes keep their place where they fit; otherwise they move left, get narrower,
// or go down (to an extra page when the page is full). Pen strokes follow the box they were drawn on.
function setPaper(portrait) {
  const doc = state.docs.book;
  if (isBoard() || !!doc.portrait === portrait) return;
  document.activeElement?.closest?.('.book-page') && document.activeElement.blur();
  clearSelection();
  const ink = doc.ink || [],
    filled = doc.blocks.length > 0 || ink.length > 0;
  const boxes = Object.entries(doc.layouts).map(([g, l]) => ({
    g,
    l,
    from: { ...l, h: document.getElementById('object-' + g)?.offsetHeight || GRID },
  }));
  if (portrait) doc.portrait = true;
  else delete doc.portrait;
  for (const { l } of boxes) {
    const y = l.y;
    l.width = Math.min(l.width, BOOK.w - 3 * GRID);
    clampLayout(l);
    l.y = y;
  }
  userZoom = false;
  render(); // heights at the new widths
  for (const b of boxes) {
    const body = document.getElementById('object-' + b.g)?.querySelector('.object-body');
    b.h = body ? Math.ceil(body.scrollHeight / GRID - 0.5) * GRID : GRID;
  }

  const first = []; // old page → new page
  let base = 0;
  for (let p = 0; p < doc.pages; p++) {
    let page = base,
      offset = 0,
      placed = [];
    const fit = l => {
      // below everything it would cover
      let y = l.y - offset,
        hit;
      while ((hit = placed.find(o => l.x < o.x + o.w && o.x < l.x + l.width && y < o.y + o.h && o.y < y + l.h)))
        y = hit.y + hit.h + GRID;
      return y;
    };
    first[p] = base;
    for (const b of boxes.filter(b => b.from.page === p).sort((a, b) => a.from.y - b.from.y || a.from.x - b.from.x)) {
      const box = { ...b.l, h: b.h };
      let y = fit(box);
      if (y + b.h > BOOK.h - GRID && placed.length) {
        page++;
        placed = [];
        offset = b.from.y - 2 * GRID;
        y = 2 * GRID;
      } else if (y + b.h > BOOK.h - GRID) y = Math.max(GRID, Math.floor((BOOK.h - GRID - b.h) / GRID) * GRID);
      b.l.page = page;
      b.l.y = y;
      placed.push({ x: b.l.x, y, w: b.l.width, h: b.h });
    }
    // strokes: with the nearest box, or where they were
    for (const s of ink.filter(s => s.page === p)) {
      const xs = s.pts.map(q => q[0]),
        ys = s.pts.map(q => q[1]);
      const x0 = Math.min(...xs),
        x1 = Math.max(...xs),
        y0 = Math.min(...ys),
        y1 = Math.max(...ys),
        cx = (x0 + x1) / 2,
        cy = (y0 + y1) / 2;
      const far = ({ from: f }) =>
        Math.hypot(Math.max(f.x - cx, 0, cx - f.x - f.width), Math.max(f.y - cy, 0, cy - f.y - f.h));
      const near = boxes.filter(b => b.from.page === p && far(b) <= 3 * GRID).sort((a, b) => far(a) - far(b))[0];
      const k = Math.min(1, (BOOK.w - 2 * GRID) / (x1 - x0 || 1), (BOOK.h - 2 * GRID) / (y1 - y0 || 1));
      const inside = (at, size, max) => Math.max(GRID, Math.min(max - GRID - size, at));
      let to = near ? near.l.page : base,
        top = y0 + (near ? near.l.y - near.from.y : 0);
      if (!near && y1 > BOOK.h) {
        to = base + 1;
        top = y0 - BOOK.h + GRID;
        page = Math.max(page, to);
      }
      const nx =
        x1 + (near ? near.l.x - near.from.x : 0) <= BOOK.w
          ? x0 + (near ? near.l.x - near.from.x : 0)
          : inside(x0 + (near ? near.l.x - near.from.x : 0), (x1 - x0) * k, BOOK.w);
      const ny = top >= 0 && top + (y1 - y0) * k <= BOOK.h ? top : inside(top, (y1 - y0) * k, BOOK.h);
      s.pts = s.pts.map(([x, y, ...rest]) => [nx + (x - x0) * k, ny + (y - y0) * k, ...rest]);
      s.moved = to;
    }
    base = page + 1;
  }
  for (const s of ink)
    if ('moved' in s) {
      s.page = s.moved;
      delete s.moved;
    }
  activePage = first[visiblePage()] ?? 0;
  doc.pages = Math.max(1, base);
  save();
  render();
  $('viewport').scrollTo(0, 0);
  if (filled) notifyUndo('Paper changed.');
}
