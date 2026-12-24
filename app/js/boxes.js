// The boxes on a sheet: where new ones go, moving, resizing, deleting, and drawing the whole sheet.

function newGroup(page = activePage, x = 40, y = 90, width = 440, rows = 6) {
  const group = uid(),
    l = { page, x: Math.floor(x / GRID) * GRID, y: Math.floor(y / GRID) * GRID, width };
  clampLayout(l, rows);
  state.layouts[group] = l;
  return group;
}

function hasObjects(page) {
  return Object.values(state.layouts).some(l => l.page === page);
}

// The book shows one page at a time (shell.js switches pages).
function visiblePage() {
  return isBoard() ? 0 : Math.max(0, Math.min(activePage, state.pages - 1));
}

function markCurrentPage() {
  const page = visiblePage();
  document.querySelectorAll('.book-page').forEach((sheet, i) => sheet.classList.toggle('current', i === page));
}

// Push y down until a box of this size no longer overlaps anything on the page.
function findSpot(page, x, y, width, height) {
  const boxes = Object.entries(state.layouts)
    .filter(([, l]) => l.page === page)
    .map(([g, l]) => {
      const el = document.getElementById('object-' + g);
      return { x: l.x, y: l.y, w: l.width, h: el ? el.offsetHeight : 60 };
    });
  let moved = true;
  while (moved) {
    moved = false;
    for (const b of boxes)
      if (x < b.x + b.w && b.x < x + width && y < b.y + b.h + GRID && b.y < y + height) {
        y = Math.ceil((b.y + b.h + GRID) / GRID) * GRID;
        moved = true;
      }
  }
  return y;
}

// Where a new box goes: where the user double-clicked, otherwise the first free spot
// (book: on the visible page, spilling to the next page; board: in the visible area).
function placeNew(width, height) {
  if (bookPosition) {
    const p = { page: activePage, ...bookPosition };
    bookPosition = null;
    return p;
  }
  if (isBoard()) {
    const vp = $('viewport');
    const x = Math.round((vp.scrollLeft / zoom + 40) / GRID) * GRID;
    const top = Math.round((vp.scrollTop / zoom + 40) / GRID) * GRID;
    return { page: 0, x, y: findSpot(0, x, top, width, height) };
  }
  for (let page = visiblePage(); ; page++) {
    if (page >= state.pages) state.pages = page + 1;
    const y = findSpot(page, 48, 48, width, height);
    if (y + height <= BOOK.h - 48 || !hasObjects(page)) return { page, x: 48, y };
  }
}

function insertBookLine(type, after) {
  prepareBook();
  const previous = state.blocks.find(b => b.id === after);
  let group = previous?.group;
  if (!group) {
    // places clicked earlier where nothing was written
    for (const g of Object.keys(state.layouts))
      if (
        state.blocks
          .filter(b => String(b.group) === g)
          .every(b => ['math', 'text'].includes(b.type) && !b.content.trim())
      ) {
        state.blocks = state.blocks.filter(b => String(b.group) !== g);
        delete state.layouts[g];
      }
    const width = isBoard() ? 720 : Math.min(720, BOOK.w - 4 * GRID),
      p = placeNew(width, 60);
    activePage = p.page;
    group = newGroup(p.page, p.x, p.y, 6 * GRID, 2);
  }
  const block = { id: uid(), type, content: '', group };
  if (previous?.color) block.color = previous.color;
  const i = previous ? state.blocks.indexOf(previous) + 1 : state.blocks.length;
  state.blocks.splice(i, 0, block);
  if (previous) save(); // an empty new place is saved once something is written in it
  render();
  focusLine(block.id);
  requestAnimationFrame(checkBookOverflow);
}

function addBookObject(b) {
  prepareBook();
  const visual = ['image', 'graph', 'shape'].includes(b.type),
    width = visual ? 312 : 528;
  const p = placeNew(width, visual ? 320 : 60);
  activePage = p.page;
  b.id = uid();
  b.group = newGroup(p.page, p.x, p.y, width);
  state.blocks.push(b);
  save();
  render();
  document.getElementById('object-' + b.group)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function continueBook(group) {
  const layout = state.layouts[group];
  activePage = layout.page + 1;
  state.pages = Math.max(state.pages, activePage + 1);
  const last = state.blocks.filter(b => String(b.group) === String(group)).at(-1);
  const next = newGroup(activePage, 48, 48, layout.width);
  let b;
  if (last && ['math', 'text'].includes(last.type) && !last.content) {
    last.group = next;
    b = last;
  } else {
    b = { id: uid(), type: last?.type === 'text' ? 'text' : 'math', content: '', group: next };
    state.blocks.push(b);
  }
  save();
  render();
  focusLine(b.id);
}

function checkBookOverflow() {
  if (isBoard()) return;
  document.querySelectorAll('.book-object').forEach(el => {
    const l = state.layouts[el.dataset.group],
      warning = el.querySelector('.page-warning'),
      body = el.querySelector('.object-body');
    if (l && warning) {
      // formulas may paint a few px outside their line, so "scrolls" only counts at the height limit
      const full =
        body.offsetHeight >= parseFloat(body.style.maxHeight) - 1 && body.scrollHeight > body.clientHeight + 1;
      warning.hidden = l.y + body.offsetTop + body.offsetHeight < BOOK.h - 16 && !full;
    }
  });
}

function clearPage(page) {
  const groups = new Set(
    Object.entries(state.layouts)
      .filter(([, l]) => l.page === page)
      .map(([g]) => g),
  );
  state.blocks = state.blocks.filter(b => !groups.has(String(b.group)));
  groups.forEach(g => delete state.layouts[g]);
  state.docs[state.mode].ink = inkList().filter(s => s.page !== page);
}

function clearAll() {
  state.docs[state.mode].ink = [];
  state.blocks = [];
  state.layouts = {};
  state.pages = 1;
  if (isBoard()) {
    delete state.docs.board.w;
    delete state.docs.board.h;
  }
}

function deleteGroups(groups) {
  const gone = new Set(groups.map(String));
  if (!gone.size) return;
  state.blocks = state.blocks.filter(b => !gone.has(String(b.group)));
  gone.forEach(g => delete state.layouts[g]);
  clearSelection();
  save();
  render();
  notifyUndo(gone.size > 1 ? gone.size + ' items deleted.' : 'Deleted.');
}
function deleteGroup(group) {
  deleteGroups([group]);
}

// Move every selected box by the same amount, keeping the whole group inside the sheet.
// Returns the delta actually applied.
function moveSelectionBy(dx, dy, snap = false) {
  const items = selectedGroups().map(g => ({ g, l: state.layouts[g], el: document.getElementById('object-' + g) }));
  if (!items.length) return { dx: 0, dy: 0 };
  const { w, h, top } = sheetSize();
  const minX = Math.min(...items.map(i => i.l.x)),
    minY = Math.min(...items.map(i => i.l.y));
  const maxRight = Math.max(...items.map(i => i.l.x + i.l.width)),
    maxY = Math.max(...items.map(i => i.l.y));
  if (snap) {
    dx = Math.round(dx / GRID) * GRID;
    dy = Math.round(dy / GRID) * GRID;
  }
  dx = Math.max(GRID - minX, Math.min(Math.floor(w / GRID - 1) * GRID - maxRight, dx));
  dy = Math.max(top - minY, Math.min(h - (items.every(i => isTextGroup(i.g)) ? 2 : 6) * GRID - maxY, dy));
  for (const i of items) {
    i.l.x += dx;
    i.l.y += dy;
    if (i.el) {
      i.el.style.left = i.l.x + 'px';
      i.el.style.top = i.l.y + 'px';
    }
  }
  return { dx, dy };
}

// The click that follows a drag must not change the selection.
function swallowClick() {
  const stop = e => {
    e.stopPropagation();
    e.preventDefault();
  };
  document.addEventListener('click', stop, { capture: true, once: true });
  setTimeout(() => document.removeEventListener('click', stop, { capture: true }), 0);
}

// Drag selected text (Esc selects it), or any box of a multi-selection, to move the whole selection.
function startGroupDrag(e, el, group) {
  e.preventDefault();
  e.stopPropagation();
  const starts = selectedGroups().map(g => ({ g, x: state.layouts[g].x, y: state.layouts[g].y }));
  const x0 = e.clientX,
    y0 = e.clientY;
  let moved = false;
  const reset = () =>
    starts.forEach(s => {
      state.layouts[s.g].x = s.x;
      state.layouts[s.g].y = s.y;
    });
  el.setPointerCapture(e.pointerId);
  const move = v => {
    const dx = (v.clientX - x0) / zoom,
      dy = (v.clientY - y0) / zoom;
    if (!moved && Math.abs(dx) + Math.abs(dy) < 3) return;
    moved = true;
    reset();
    moveSelectionBy(dx, dy);
  };
  const up = v => {
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', up);
    if (!moved) {
      selectObject(group, true);
      return;
    } // plain click: select just this box
    swallowClick();
    reset();
    moveSelectionBy((v.clientX - x0) / zoom, (v.clientY - y0) / zoom, true);
    let grew = false;
    for (const g of selectedGroups()) delete state.layouts[g].max;
    for (const g of selectedGroups())
      grew = growBoard(state.layouts[g], document.getElementById('object-' + g)) || grew;
    save();
    render();
  };
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
}

function renderObject(group, l, sheet) {
  const items = state.blocks.filter(b => String(b.group) === group);
  if (!items.length) return;
  const text = isTextGroup(group);
  const board = isBoard(),
    bodyMax = () => (board ? 'none' : Math.max(text ? 32 : 72, BOOK.h - 40 - l.y) + 'px');

  const el = document.createElement('article');
  el.className = 'book-object' + (text ? ' text-object' : '');
  el.id = 'object-' + group;
  el.dataset.group = group;
  el.dataset.object = group;
  el.tabIndex = 0;
  el.classList.toggle('object-selected', selection.has(group));
  el.onclick = e => {
    if (text && !e.shiftKey) {
      // beside the letters: write in the nearest line (clicks on text itself are handled in app.js)
      if (e.target.closest('.line-wrap,button') || !document.getSelection().isCollapsed) return;
      const lines = [...el.querySelectorAll('.line-wrap')],
        far = o => {
          const r = o.getBoundingClientRect();
          return Math.max(r.top - e.clientY, e.clientY - r.bottom, 0);
        };
      lines
        .sort((a, b) => far(a) - far(b))[0]
        ?.querySelector('.line-input')
        .focus();
      return;
    }
    selectObject(group, false, e.shiftKey);
    // clicks on rendered text focus the line (app.js); a text selection must stay where it is
    if (!e.target.closest('textarea,input,button,select,.line-render') && document.getSelection().isCollapsed)
      el.focus();
  };
  el.addEventListener(
    'pointerdown',
    e => {
      if (
        e.button === 0 &&
        !e.shiftKey &&
        selection.has(group) &&
        (selection.size > 1 || (text && !el.querySelector('.editing')))
      )
        startGroupDrag(e, el, group);
    },
    true,
  );
  el.addEventListener('focusout', () =>
    setTimeout(() => {
      if (!el.isConnected || el.contains(document.activeElement)) return;
      cleanEmptyGroup(group);
      if (text && selection.size === 1 && selection.has(group)) clearSelection(); // only Esc leaves text selected
    }, 0),
  );
  el.style.left = l.x + 'px';
  el.style.top = l.y + 'px';
  el.style.width = l.width + 'px';

  // One handle per graph or picture: drag to move, click for the box menu (context-menu.js). Colours and styles
  // show up only when text is selected (shell.js) or on right-click.
  const grip = document.createElement('button');
  grip.type = 'button';
  grip.className = 'object-grip';
  grip.textContent = '⠿';
  grip.title = 'Drag, or click for the menu';
  grip.setAttribute('aria-label', 'Drag, or click for the menu');
  let dragged = false;
  grip.onclick = e => {
    e.stopPropagation();
    if (dragged) {
      dragged = false;
      return;
    }
    const r = grip.getBoundingClientRect();
    openCtx(r.right + 4, r.top, null, null, group);
  };
  if (!text) el.append(grip);

  const body = document.createElement('div');
  body.className = 'object-body';
  body.style.maxHeight = bodyMax();
  for (const b of items) {
    const content = document.createElement('div');
    if (['math', 'text'].includes(b.type)) {
      content.className = 'book-line ' + b.type;
      content.append(makeLine(b));
    } else if (b.type === 'image') {
      const img = imageElement(b.content);
      img.onload = checkBookOverflow;
      content.append(img);
    } else content.innerHTML = b.type === 'graph' ? graph(b) : shape(b);
    body.append(content);
  }
  el.append(body);

  if (!board) {
    const warning = document.createElement('button');
    warning.className = 'page-warning';
    warning.textContent = 'Continue on the next page';
    warning.hidden = true;
    warning.onclick = () => continueBook(group);
    el.append(warning);
  }

  const resize = document.createElement('button');
  resize.className = 'object-resize';
  resize.textContent = '↘';
  resize.setAttribute('aria-label', 'Resize');
  if (!text) el.append(resize);

  const place = () => {
    el.style.left = l.x + 'px';
    el.style.top = l.y + 'px';
    el.style.width = l.width + 'px';
    body.style.maxHeight = bodyMax();
  };
  function drag(handle, resizing) {
    handle.onpointerdown = e => {
      e.preventDefault();
      e.stopPropagation();
      selectObject(group, true);
      const x = e.clientX,
        y = e.clientY,
        start = { ...l },
        size = sheetSize();
      handle.setPointerCapture(e.pointerId);
      dragged = false;
      handle.onpointermove = v => {
        if (!dragged && Math.abs(v.clientX - x) + Math.abs(v.clientY - y) < 3) return;
        dragged = true;
        if (resizing) l.width = Math.max(150, Math.min(size.w - 15 - l.x, start.width + (v.clientX - x) / zoom));
        else {
          l.x = start.x + (v.clientX - x) / zoom;
          l.y = start.y + (v.clientY - y) / zoom;
          clampLayout(l);
        }
        place();
        checkBookOverflow();
      };
      handle.onpointerup = handle.onpointercancel = () => {
        handle.onpointermove = null;
        snapLayout(l);
        place();
        const grew = growBoard(l, el);
        save();
        if (grew) {
          render();
          selectObject(group);
          return;
        }
        el.querySelectorAll('textarea').forEach(fitInput);
        snapLines(el);
        checkBookOverflow();
      };
    };
  }
  drag(grip, false);
  drag(resize, true);
  grip.onkeydown = e => {
    const shifts = { ArrowLeft: [-GRID, 0], ArrowRight: [GRID, 0], ArrowUp: [0, -GRID], ArrowDown: [0, GRID] };
    if (!shifts[e.key]) return;
    e.preventDefault();
    l.x += shifts[e.key][0];
    l.y += shifts[e.key][1];
    clampLayout(l);
    place();
    save();
    checkBookOverflow();
  };
  sheet.append(el);
}

// Zoom that shows one whole book page in the viewport.
function fitZoom() {
  const vp = $('viewport'),
    cs = getComputedStyle(vp);
  // measured without scrollbars: at this zoom there are none
  const w = vp.offsetWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const h = vp.offsetHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  return Math.min(3, Math.max(0.25, Math.min(w / BOOK.w, h / BOOK.h) * 0.999));
}

function renderBook() {
  prepareBook();
  const board = isBoard(),
    size = sheetSize();
  $('title').value = state.title;
  $('book').classList.toggle('selected', !board);
  $('board').classList.toggle('selected', board);
  document.body.classList.toggle('board-mode', board);

  const surface = $('surface'),
    vp = $('viewport');
  const keepScroll = { left: vp.scrollLeft, top: vp.scrollTop }; // emptying the surface would reset the scroll
  surface.className = 'paged' + (board ? ' board' : '') + (selection.size > 1 ? ' multi-select' : '');
  surface.style.width = board ? size.w + 'px' : '';
  surface.style.height = '';
  surface.style.setProperty('--page-w', BOOK.w + 'px');
  surface.style.setProperty('--page-h', BOOK.h + 'px');
  let paper = document.getElementById('paperSize'); // the printed page (the board's own rule comes later and wins)
  if (!paper) {
    paper = document.createElement('style');
    paper.id = 'paperSize';
    document.head.append(paper);
  }
  paper.textContent = `@page{size:${BOOK.w}px ${BOOK.h}px;margin:0}`;
  $('paperTall').classList.toggle('selected', BOOK.h > BOOK.w);
  $('paperWide').classList.toggle('selected', BOOK.h < BOOK.w);
  if (typeof paintPaper === 'function') paintPaper();
  surface.replaceChildren();
  if (!userZoom) zoom = board ? 1 : fitZoom();
  else if (!board) zoom = Math.max(zoom, fitZoom());
  surface.style.zoom = zoom;
  $('zoomLabel').textContent = Math.round(zoom * 100) + '%';

  const pages = board ? 1 : state.pages;
  for (let page = 0; page < pages; page++) {
    const sheet = document.createElement('section');
    sheet.className = 'book-page' + (board ? ' board-sheet' : '');
    sheet.id = 'page-' + page;
    if (board) {
      sheet.style.width = size.w + 'px';
      sheet.style.height = size.h + 'px';
      sheet.setAttribute('aria-label', 'Board');
    } else {
      sheet.setAttribute('aria-label', 'Page ' + (page + 1));
    }
    sheet.onpointerdown = () => {
      activePage = page;
    };
    sheet.onclick = e => {
      if (e.target !== sheet) return;
      if (plainPress(e) && document.getSelection().isCollapsed) writeAt(e, sheet, page);
      else clearSelection();
    };
    for (const [group, l] of Object.entries(state.layouts))
      if ((board ? 0 : l.page) === page) renderObject(group, l, sheet);
    if (typeof renderInk === 'function') renderInk(sheet, page);
    if (board && !state.blocks.length && !(state.docs.board.ink || []).length) {
      const hint = document.createElement('div');
      hint.className = 'board-hint';
      hint.textContent = 'Click to write';
      sheet.append(hint);
    }
    surface.append(sheet);
  }

  markCurrentPage();
  vp.scrollLeft = keepScroll.left;
  vp.scrollTop = keepScroll.top;
  snapLines(surface);
  startAutoWidth();
  sizeTexts();
  settleBoxes();
  requestAnimationFrame(checkBookOverflow);
  if (typeof renderPdfInk === 'function') renderPdfInk();
  if (typeof paintUndo === 'function') paintUndo();
  if (typeof syncPager === 'function') syncPager();
  if (typeof paintAiBusy === 'function') paintAiBusy();
}

// Keep a whole page in view when the window changes size (unless the user zoomed by hand).
let refitTimer = 0;
addEventListener('resize', () => {
  clearTimeout(refitTimer);
  refitTimer = setTimeout(() => {
    if (!userZoom && !isBoard()) render();
  }, 120);
});
// Click the zoom percentage to fit one page again.
{
  const label = document.getElementById('zoomLabel');
  label.title = 'Fit one page';
  label.onclick = () => {
    userZoom = false;
    render();
  };
}
