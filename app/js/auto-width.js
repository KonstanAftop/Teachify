// How wide text is on the paper, and where a click starts new text.
// ---------- Text has no box: it is as wide as what is written ----------
// It wraps at the edge of the page or before whatever stands to its right. layout.width follows
// the text (rounded up to squares), so everything that places boxes keeps working. layout.max is
// set only on older text that was already wrapping, so those pages look the same until it is moved.
function isTextGroup(group) {
  const items = state.blocks.filter(b => String(b.group) === String(group));
  return items.length > 0 && items.every(b => ['math', 'text'].includes(b.type));
}
const ruler = document.createElement('canvas').getContext('2d');
function lineWidth(wrap) {
  const input = wrap.querySelector('.line-input'),
    output = wrap.querySelector('.line-render');
  if (wrap.classList.contains('editing')) {
    const cs = getComputedStyle(input);
    ruler.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    return (input.value ? Math.max(...input.value.split('\n').map(t => ruler.measureText(t).width)) : 10 * GRID) + 8;
  }
  if (!input.value) return 0;
  output.style.width = 'fit-content';
  const w = output.offsetWidth + 1;
  output.style.width = '';
  return w + (wrap.classList.contains('marked') ? 10 : 0);
}
function measureText(group) {
  const el = document.getElementById('object-' + group),
    l = state.layouts[group];
  if (!el || !l) return 0;
  const others = Object.entries(state.layouts)
    .filter(([g, n]) => g !== String(group) && n.page === l.page && n.x >= l.x + 7 * GRID)
    .map(([g, n]) => ({ n, h: document.getElementById('object-' + g)?.offsetHeight || 0 }))
    .filter(o => o.h);
  let room = Math.max(2 * GRID, Math.floor(sheetSize().w / GRID - 1) * GRID - l.x);
  if (l.max) room = Math.min(room, l.max);
  for (let i = 0; i < 5; i++) {
    // narrower text is taller, and may then reach another neighbour
    el.style.width = room + 'px';
    const input = el.querySelector('.editing .line-input');
    if (input) fitInput(input);
    snapLines(el);
    const h = el.offsetHeight;
    const near = Math.min(
      room,
      ...others.filter(o => o.n.y < l.y + h && o.n.y + o.h > l.y).map(o => o.n.x - GRID - l.x),
    );
    if (near >= room) break;
    room = near;
  }
  const widest = Math.max(...[...el.querySelectorAll('.line-wrap')].map(lineWidth));
  const width = Math.min(room, Math.max(2 * GRID, Math.ceil(widest / GRID) * GRID));
  el.style.width = width + 'px';
  return width;
}
// Following the text is not a change of its own: it must not become an undo step.
function quietly(change) {
  const clean = lastSnapshot !== null && JSON.stringify(state) === lastSnapshot;
  change();
  if (!clean) return;
  const now = JSON.stringify(state);
  if (undoAt === lastSnapshot) undoAt = now;
  lastSnapshot = now;
}
function sizeTexts(groups = Object.keys(state.layouts).filter(isTextGroup)) {
  if (!fontsReady || !state.docs[state.mode].hug) return;
  const changed = [];
  for (const g of groups.map(String).sort((a, b) => (state.layouts[b]?.x || 0) - (state.layouts[a]?.x || 0))) {
    const width = measureText(g),
      l = state.layouts[g];
    if (width && width !== l.width) changed.push([l, width]);
  }
  if (changed.length)
    quietly(() =>
      changed.forEach(([l, width]) => {
        l.width = width;
      }),
    );
}
let fontsReady = false; // measuring with a stand-in font would be wrong
function startAutoWidth() {
  const doc = state.docs[state.mode];
  if (doc.hug || !fontsReady) return;
  const keep = [];
  for (const g of Object.keys(state.layouts).filter(isTextGroup)) {
    const el = document.getElementById('object-' + g),
      l = state.layouts[g];
    if (!el) continue;
    el.style.width = l.width + 'px';
    snapLines(el);
    const before = el.offsetHeight;
    measureText(g);
    if (el.offsetHeight !== before) keep.push(l);
  }
  quietly(() => {
    keep.forEach(l => {
      l.max = l.width;
    });
    doc.hug = 1;
  });
}

// One click on empty paper: write there. Lines up with text whose left edge is close by.
function writeAt(e, sheet, page) {
  const r = sheet.getBoundingClientRect(),
    x = (e.clientX - r.left) / zoom,
    y = (e.clientY - r.top) / zoom;
  const edges = Object.entries(state.layouts)
    .filter(([g, l]) => (isBoard() || l.page === page) && Math.abs(l.x - x) <= 1.5 * GRID && isTextGroup(g))
    .sort((a, b) => Math.abs(a[1].y - y) - Math.abs(b[1].y - y));
  bookPosition = { x: edges.length ? edges[0][1].x : x, y };
  activePage = page;
  insertBookLine('math', null);
}

// Rendered lines take whole squares: a formula is centred in as many rows as it needs.
function snapLines(root = document) {
  const lines = [...root.querySelectorAll('.line-render')].filter(o => o.offsetParent);
  for (const o of lines) o.style.height = o.style.paddingTop = o.style.top = '';
  const heights = lines.map(o => o.offsetHeight);
  lines.forEach((o, i) => {
    // a hair taller than the square (brackets, integrals) spills evenly instead of taking another row
    const height = Math.max(1, Math.ceil((heights[i] - 5) / GRID)) * GRID,
      spare = height - heights[i];
    o.style.height = height + 'px';
    if (spare > 0) o.style.paddingTop = spare / 2 + 'px';
    else o.style.top = spare / 2 + 'px';
  });
}
