// Selection, undo/redo, and the box clipboard (select all / copy / cut / paste / delete).
// A "box" is a group of blocks with one layout. Several boxes can be selected at once.
let selectedObject = null; // the primary (last) selected box
let selection = new Set(); // every selected box (group ids as strings)
let lastWriting = null,
  history = [],
  future = [],
  lastSnapshot = null,
  lastTyping = 0;
let lastPointer = null; // mouse position over the viewport, used as paste target
function count(n, what) {
  return n + ' ' + what + (n === 1 ? '' : 's');
}
const clone = value => JSON.parse(JSON.stringify(value));
const ALLOWED_TYPES = ['math', 'text', 'image', 'graph', 'shape'];

// ---------- Undo / redo ----------
// Markers the app keeps for itself, and empty lists: not something to undo.
const withoutMarkers = text =>
  text.replace(/,"pdf":\{(?:"ink":\[\])?\}|,"ink":\[\]|,"(?:hug|slash|font|layout)":\d+/g, '');
function trackChange(kind) {
  const current = JSON.stringify(state);
  if (lastSnapshot === null) {
    lastSnapshot = current;
    return;
  }
  if (current === lastSnapshot) return;
  if (withoutMarkers(current) === withoutMarkers(lastSnapshot)) {
    lastSnapshot = current;
    return;
  }
  const now = Date.now();
  if (kind !== 'typing' || now - lastTyping > 700) {
    history.push(lastSnapshot);
    if (history.length > 80) history.shift();
  }
  future = [];
  lastSnapshot = current;
  lastTyping = kind === 'typing' ? now : 0;
}

// The book page on which two states differ (null when nothing on a page did).
function changedPage(a, b) {
  if (a.mode !== 'book' || b.mode !== 'book') return null;
  const pages = s => {
    const out = new Map(),
      add = (page, item) => out.set(page, (out.get(page) || '') + JSON.stringify(item));
    for (const [g, l] of Object.entries(s.layouts || {})) add(l.page, [g, l]);
    for (const x of s.blocks) if (s.layouts[x.group]) add(s.layouts[x.group].page, x);
    for (const x of s.docs.book.ink || []) add(x.page, x);
    return out;
  };
  const x = pages(a),
    y = pages(b);
  if (x.get(activePage) !== y.get(activePage)) return activePage;
  for (const page of new Set([...x.keys(), ...y.keys()])) if (x.get(page) !== y.get(page)) return page;
  return null;
}

function historyStep(redo = false) {
  const from = redo ? future : history,
    to = redo ? history : future;
  if (!from.length) return;
  const before = state;
  to.push(JSON.stringify(state));
  state = hydrate(JSON.parse(from.pop()));
  activePage = changedPage(before, state) ?? activePage;
  lastSnapshot = JSON.stringify(state);
  lastTyping = 0;
  clearSelection();
  save();
  render();
  showPdfChange(before, state);
}

// ---------- Selection ----------
function typingTarget(target) {
  return target?.closest('textarea,input,select,[contenteditable="true"]');
}

function paintSelection() {
  document
    .querySelectorAll('.book-object')
    .forEach(el => el.classList.toggle('object-selected', selection.has(el.dataset.object)));
  document.getElementById('surface').classList.toggle('multi-select', selection.size > 1);
}

// add = true (Shift+click) toggles the box in the current selection.
function selectObject(id, focus = false, add = false) {
  id = String(id);
  if (!add) selection.clear();
  if (add && selection.has(id) && selection.size > 1) {
    selection.delete(id);
    selectedObject = [...selection].at(-1);
  } else {
    selection.add(id);
    selectedObject = id;
  }
  paintSelection();
  if (focus) document.querySelector('[data-object="' + selectedObject + '"]')?.focus();
}

function clearSelection() {
  selection.clear();
  selectedObject = null;
  paintSelection();
}

function selectedGroups() {
  return [...selection].filter(g => state.layouts[g] && state.blocks.some(b => String(b.group) === g));
}

function selectAllOnPage() {
  const page = visiblePage();
  const groups = Object.entries(state.layouts)
    .filter(([g, l]) => (isBoard() || l.page === page) && state.blocks.some(b => String(b.group) === g))
    .map(([g]) => g);
  selection = new Set(groups);
  selectedObject = groups.at(-1) || null;
  paintSelection();
  if (selectedObject) document.querySelector('[data-object="' + selectedObject + '"]')?.focus({ preventScroll: true });
  $('status').textContent = groups.length
    ? count(groups.length, 'item') + ' selected.'
    : (isBoard() ? 'This board' : 'This page') + ' is still empty.';
}

// ---------- Writing focus helpers ----------
function resumeWriting() {
  if (!lastWriting) return;
  const input = document.getElementById('line-' + lastWriting.id);
  if (!input) return;
  input.focus();
  input.setSelectionRange(
    Math.min(lastWriting.start, input.value.length),
    Math.min(lastWriting.end, input.value.length),
  );
  input.scrollIntoView({ block: 'nearest' });
}
function rememberWriting(input, block) {
  lastWriting = { id: block.id, start: input.selectionStart, end: input.selectionEnd };
}

function cleanEmptyGroup(group) {
  if (!group) return;
  const items = state.blocks.filter(b => String(b.group) === String(group));
  if (!items.length || !items.every(b => ['math', 'text'].includes(b.type) && !b.content.trim())) return;
  state.blocks = state.blocks.filter(b => String(b.group) !== String(group));
  delete state.layouts[group];
  save();
  document.getElementById('object-' + group)?.remove();
  selection.delete(String(group));
  if (selectedObject === String(group)) selectedObject = [...selection].at(-1) || null;
}

// ---------- Clipboard ----------
function selectionPayload() {
  const items = selectedGroups().map(g => ({
    layout: clone(state.layouts[g]),
    blocks: clone(state.blocks.filter(b => String(b.group) === g)),
  }));
  return items.length ? { teachify: 2, items } : null;
}

// Accepts the current format and the older single-box format.
function payloadItems(payload) {
  let items = null;
  if (payload?.teachify === 2 && Array.isArray(payload.items)) items = payload.items;
  else if (payload?.teachify === 1 && Array.isArray(payload.blocks))
    items = [{ layout: payload.layout, blocks: payload.blocks }];
  if (!items) return null;
  items = items.filter(
    i => Array.isArray(i?.blocks) && i.blocks.length && i.blocks.every(b => ALLOWED_TYPES.includes(b?.type)),
  );
  return items.length ? items : null;
}

// The sheet point under the mouse, if the mouse is over a page / the board.
function pointerTarget() {
  if (!lastPointer) return null;
  const sheet = document.elementFromPoint(lastPointer.x, lastPointer.y)?.closest?.('.book-page');
  if (!sheet) return null;
  const r = sheet.getBoundingClientRect();
  return {
    page: Number(sheet.id.replace('page-', '')) || 0,
    x: (lastPointer.x - r.left) / zoom,
    y: (lastPointer.y - r.top) / zoom,
  };
}

// Pastes the boxes keeping their arrangement: at the mouse cursor when it is over a page,
// otherwise on the visible page (shifted a little when pasting onto the same page).
function pasteItems(items) {
  prepareBook();
  const layouts = items.map(i => ({
    x: Number(i.layout?.x) || 48,
    y: Number(i.layout?.y) || 72,
    width: Number(i.layout?.width) || 440,
    page: Number(i.layout?.page) || 0,
  }));
  const minX = Math.min(...layouts.map(l => l.x)),
    minY = Math.min(...layouts.map(l => l.y));
  const target = pointerTarget();
  let page, dx, dy;
  if (target) {
    page = isBoard() ? 0 : target.page;
    dx = target.x - minX;
    dy = target.y - minY;
  } else {
    page = isBoard() ? 0 : visiblePage();
    const samePage = isBoard() || layouts.every(l => l.page === page);
    dx = dy = samePage ? GRID : 0;
  }
  const pasted = [];
  items.forEach((item, i) => {
    const group = String(uid()),
      l = { page, x: layouts[i].x + dx, y: layouts[i].y + dy, width: layouts[i].width };
    snapLayout(l);
    state.layouts[group] = l;
    for (const b of item.blocks) state.blocks.push({ ...b, id: uid(), group });
    pasted.push(group);
  });
  activePage = page;
  save();
  render();
  selection = new Set(pasted);
  selectedObject = pasted.at(-1);
  paintSelection();
  document.querySelector('[data-object="' + selectedObject + '"]')?.focus({ preventScroll: true });
  $('status').textContent = count(pasted.length, 'item') + ' pasted.';
  return true;
}

let boxClipboard = null; // fallback when the system clipboard comes back empty

function onCopyOrCut(e, cut) {
  if (typingTarget(e.target) || document.querySelector('dialog[open]')) return;
  const payload = selectionPayload();
  if (!payload) return;
  e.preventDefault();
  const data = JSON.stringify(payload);
  boxClipboard = data;
  e.clipboardData.setData('application/x-teachify', data);
  e.clipboardData.setData('text/plain', data);
  const n = payload.items.length;
  if (cut) {
    deleteGroups(selectedGroups());
    notifyUndo(count(n, 'item') + ' cut.');
  } else $('status').textContent = count(n, 'item') + ' copied.';
}
document.addEventListener('copy', e => onCopyOrCut(e, false));
document.addEventListener('cut', e => onCopyOrCut(e, true));

document.addEventListener('paste', e => {
  if (typingTarget(e.target) || document.querySelector('dialog[open]')) return;
  const cd = e.clipboardData;
  if ([...cd.items].some(i => i.type.startsWith('image/'))) return; // images are handled in app.js
  const data =
    cd.getData('application/x-teachify') || cd.getData('text/plain') || (cd.types.length ? '' : boxClipboard);
  try {
    const items = payloadItems(JSON.parse(data));
    if (items) {
      e.preventDefault();
      pasteItems(items);
    }
  } catch {}
});

document.getElementById('viewport').addEventListener('pointermove', e => {
  lastPointer = { x: e.clientX, y: e.clientY };
});
document.getElementById('viewport').addEventListener('pointerleave', () => {
  lastPointer = null;
});

// ---------- Keyboard ----------
document.addEventListener('keydown', e => {
  if (typingTarget(e.target) || document.querySelector('dialog[open]')) return;
  const mod = e.ctrlKey || e.metaKey,
    k = e.key.toLowerCase();
  if (mod && (k === 'z' || k === 'y')) {
    e.preventDefault();
    historyStep(e.shiftKey || k === 'y');
    return;
  }
  if (mod && k === 'a') {
    e.preventDefault();
    selectAllOnPage();
    return;
  }
  if (e.key === 'Escape') {
    clearSelection();
    return;
  }
  if (e.key === 'Enter' && selectedObject && !e.target.closest('button')) {
    e.preventDefault();
    document
      .querySelector('[data-object="' + selectedObject + '"]')
      ?.querySelector('textarea')
      ?.focus();
    return;
  }
  if ((e.key === 'Delete' || e.key === 'Backspace') && selection.size) {
    e.preventDefault();
    deleteGroups(selectedGroups());
    return;
  }
  const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (arrows[e.key] && selection.size && !e.target.closest('.object-grip')) {
    e.preventDefault();
    const step = e.shiftKey ? GRID * 4 : GRID;
    moveSelectionBy(arrows[e.key][0] * step, arrows[e.key][1] * step);
    save();
    requestAnimationFrame(checkBookOverflow);
  }
});

// Esc while writing selects the box being written in.
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !typingTarget(e.target) || !e.target.classList.contains('line-input')) return;
  const el = e.target.closest('[data-object]');
  if (el) {
    e.preventDefault();
    selectObject(el.dataset.object, true);
  }
});

// Ctrl+A while writing: every line of this text, then everything on the page. In a text of one line
// it takes that line first, as anywhere else. Delete then clears what is selected.
document.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'a') return;
  const input = e.target;
  if (!input.classList?.contains('line-input')) return;
  const box = input.closest('[data-object]');
  const wholeLine = input.selectionStart === 0 && input.selectionEnd === input.value.length;
  if (box.querySelectorAll('.line-input').length > 1) {
    e.preventDefault();
    selectObject(box.dataset.object, true);
  } else if (wholeLine) {
    e.preventDefault();
    input.blur();
    cleanEmptyGroup(box.dataset.object); // an empty line just clicked open is not part of the page
    selectAllOnPage();
  }
});
