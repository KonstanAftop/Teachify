// The app shell: menus on the rail, page navigation, teaching mode, the small toolbar for
// selected text, and toasts. Everything here is chrome around the notes, never note content.

const railEl = $('rail');
// Clicking the rail must not take focus: Space keeps panning and a text selection survives.
for (const el of [railEl, $('penPanel'), $('laserColors'), $('pager'), $('selTools')])
  el.addEventListener('mousedown', e => {
    if (e.target.closest('button')) e.preventDefault();
  });

// ---------- Menus ----------
const menus = [
  ['insert', 'insertMenu'],
  ['more', 'moreMenu'],
];
function openMenu(id) {
  for (const [button, menu] of menus) {
    const open = button === id && $(menu).hidden;
    $(menu).hidden = !open;
    $(button).setAttribute('aria-expanded', String(open));
    if (!open) continue;
    const r = $(button).getBoundingClientRect(),
      h = $(menu).offsetHeight;
    $(menu).style.top = Math.max(8, Math.min(r.top, innerHeight - h - 8)) + 'px';
  }
}
const closeMenus = () => openMenu(null);
for (const [button, menu] of menus) {
  $(button).onclick = () => openMenu(button);
  $(menu).addEventListener('click', e => {
    if (e.target.closest('.pop > button')) closeMenus();
  });
}
document.addEventListener(
  'pointerdown',
  e => {
    if (!e.target.closest?.('.pop, #insert, #more')) closeMenus();
  },
  true,
);
document.addEventListener(
  'keydown',
  e => {
    if (e.key !== 'Escape' || menus.every(([, m]) => $(m).hidden)) return;
    e.stopPropagation();
    e.preventDefault();
    closeMenus();
  },
  true,
);

// ---------- Pages ----------
const PLUS = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>';
const NEXT = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 10l6 6 6-6"/></svg>';
let pagerLast = null;

function syncPager() {
  $('pager').hidden = isBoard();
  if (isBoard()) return;
  const page = visiblePage(),
    last = page >= state.pages - 1;
  $('pageLabel').textContent = page + 1 + '/' + state.pages;
  $('prevPage').disabled = page === 0;
  if (last === pagerLast) return;
  pagerLast = last;
  $('nextPage').innerHTML = last ? PLUS : NEXT; // on the last page the arrow becomes "add a page"
  $('nextPage').title = last ? 'Add page' : 'Next page';
  $('nextPage').setAttribute('aria-label', $('nextPage').title);
}

function goToPage(page, at = 'top') {
  if (isBoard() || page < 0 || page >= state.pages) return;
  const changed = page !== visiblePage(),
    vp = $('viewport');
  if (changed) {
    document.activeElement?.closest?.('.book-page') && document.activeElement.blur();
    clearSelection();
    hideSelTools();
  }
  activePage = page;
  markCurrentPage();
  if (changed) vp.scrollTop = at === 'bottom' ? vp.scrollHeight : 0;
  checkBookOverflow();
  syncPager();
}
$('prevPage').onclick = () => goToPage(visiblePage() - 1);
$('nextPage').onclick = () => {
  const page = visiblePage();
  if (page >= state.pages - 1) {
    state.pages++;
    save();
    render();
  }
  goToPage(page + 1);
};
// Scrolling on past the edge of the page turns it, once per gesture.
const turn = { sum: 0, last: 0, done: 0, scrolled: false };
$('viewport').addEventListener(
  'wheel',
  e => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || spaceHeld || isBoard() || !e.deltaY) return;
    const vp = $('viewport'),
      down = e.deltaY > 0,
      now = performance.now();
    if (now - turn.last > 180) {
      turn.sum = 0;
      turn.scrolled = false;
    }
    turn.last = now;
    const body = e.target.closest?.('.object-body');
    const canScroll = el =>
      el &&
      el.scrollHeight > el.clientHeight + 1 &&
      (down ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0);
    if (canScroll(vp) || canScroll(body)) {
      turn.scrolled = true;
      return;
    }
    if (turn.scrolled || now - turn.done < 450) return; // still the gesture that reached the edge / turned the page
    turn.sum += e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    if (Math.abs(turn.sum) < 60) return;
    turn.sum = 0;
    turn.done = now;
    goToPage(visiblePage() + (down ? 1 : -1), down ? 'top' : 'bottom');
  },
  { passive: true },
);

// ---------- Teaching mode ----------
// Only the page, full screen. The rail slides in when the mouse touches the left edge.
let teachPage = 0;
function setTeach(on) {
  if (on === document.body.classList.contains('teach')) return;
  teachPage = visiblePage();
  closeMenus();
  if (typeof showPanel === 'function') showPanel(false);
  document.activeElement?.blur?.();
  clearSelection();
  document.body.classList.toggle('teach', on);
  $('teach').setAttribute('aria-pressed', String(on));
  if (on)
    document.documentElement.requestFullscreen?.().catch(() => {}); // still useful in a window
  else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  refit();
}
function refit() {
  userZoom = false;
  render();
  goToPage(teachPage);
}
$('teach').onclick = () => setTeach(!document.body.classList.contains('teach'));
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement) setTeach(false);
});
// Entering full screen resizes the window later: keep showing the same page.
let teachTimer = 0;
addEventListener('resize', () => {
  if (isBoard()) return;
  const page = teachTimer ? teachPage : (teachPage = visiblePage());
  clearTimeout(teachTimer);
  teachTimer = setTimeout(() => {
    teachTimer = 0;
    goToPage(page);
  }, 160);
});

document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || typingTarget(e.target) || document.querySelector('dialog[open]')) return;
  const teach = document.body.classList.contains('teach');
  if (e.key.toLowerCase() === 'f' && !e.repeat) {
    e.preventDefault();
    setTeach(!teach);
    return;
  }
  if (e.key === 'Escape' && teach && !laser.on && !pen.tool && !selection.size) {
    setTeach(false);
    return;
  }
  if (isBoard() || e.target.closest?.('#pdfPane, #splitter')) return;
  const arrows = teach && !selection.size;
  if (e.key === 'PageDown' || (arrows && e.key === 'ArrowRight')) {
    e.preventDefault();
    goToPage(visiblePage() + 1);
  }
  if (e.key === 'PageUp' || (arrows && e.key === 'ArrowLeft')) {
    e.preventDefault();
    goToPage(visiblePage() - 1);
  }
});

// ---------- Toolbar for selected text ----------
// Appears after selecting with the mouse or Shift+arrows; not for the placeholders of a template.
const selTools = $('selTools');
const hideSelTools = () => {
  selTools.hidden = true;
};
{
  const add = (cls, html, title, action) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.innerHTML = html;
    b.title = title;
    b.setAttribute('aria-label', title);
    b.onclick = () => {
      const t = rangeTarget();
      if (t) action(t);
      if (!rangeTarget()) hideSelTools();
    };
    selTools.append(b);
    return b;
  };
  for (const [ink, name] of [
    ['', 'Default colour'],
    ['red', 'Red'],
    ['blue', 'Blue'],
  ])
    add('dot', '', name, t => rangeInk(ink, t)).style.setProperty('--sw', ink ? `var(--ink-${ink})` : 'var(--fg)');
  add('sel-mark', '<i></i>', 'Highlighter', t => rangeMark('yellow', t));
  add('sel-bold', 'B', 'Bold (Ctrl+B)', t => rangeStyle('b', t));
}
function showSelTools(x) {
  const target = rangeTarget();
  if (!target || laser.on || pen.tool || !ctxMenu.hidden) {
    hideSelTools();
    return;
  }
  const r =
    target.kind === 'input'
      ? target.input.closest('.line-wrap').getBoundingClientRect()
      : document.getSelection().getRangeAt(0).getBoundingClientRect();
  selTools.hidden = false;
  const w = selTools.offsetWidth,
    h = selTools.offsetHeight;
  const cx = x ?? (target.kind === 'input' ? r.left + w / 2 : r.left + r.width / 2);
  selTools.style.left = Math.max(8, Math.min(innerWidth - w - 8, cx - w / 2)) + 'px';
  selTools.style.top = (r.top - h - 8 < 8 ? Math.min(innerHeight - h - 8, r.bottom + 8) : r.top - h - 8) + 'px';
}
document.addEventListener('pointerup', e => {
  if (e.button !== 0 || selTools.contains(e.target)) return;
  setTimeout(() => showSelTools(e.clientX), 0);
});
document.addEventListener('keyup', e => {
  if (e.shiftKey && /^(Arrow|Home|End)/.test(e.key)) showSelTools();
});
document.addEventListener('input', hideSelToolsOnType, true);
function hideSelToolsOnType(e) {
  if (e.isTrusted) hideSelTools();
}
document.addEventListener('selectionchange', () => {
  if (!selTools.hidden && !rangeTarget()) hideSelTools();
});
document.addEventListener('contextmenu', hideSelTools, true);
document.addEventListener(
  'keydown',
  e => {
    if (e.key === 'Escape') hideSelTools();
  },
  true,
);
$('viewport').addEventListener('scroll', hideSelTools);

// ---------- Toasts ----------
// Code reports to #status; only what the teacher needs to know is shown. A failed save stays up.
let toastTimer = 0,
  toastAction = null,
  undoAt = null; // undoAt: the state the undo button belongs to
const hideToast = () => {
  $('toast').classList.remove('show', 'sticky');
  undoAt = toastAction = null;
};
$('toastUndo').onclick = () => {
  if (toastAction) {
    const act = toastAction;
    hideToast();
    act();
    return;
  }
  const valid = undoAt === lastSnapshot;
  hideToast();
  if (valid) historyStep();
};
$('toast').addEventListener('mousedown', e => e.preventDefault()); // keep the caret where it is

// Call right after save(): shows the message with an "Undo" button for that change.
// For things Ctrl+Z does not cover: the button runs `action`.
function notifyAction(text, action) {
  undoAt = null;
  $('status').textContent = text;
  setTimeout(() => {
    toastAction = action;
    $('toastUndo').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 8000);
  });
}
function notifyUndo(text) {
  toastAction = null;
  undoAt = lastSnapshot;
  $('status').textContent = text;
}

new MutationObserver(() => {
  const text = $('status').textContent,
    toast = $('toast');
  const failed = text.startsWith('Not saved');
  if (!failed && toast.classList.contains('sticky')) hideToast();
  // a later change makes the button stale: Ctrl+Z would undo something else
  if (undoAt !== null && undoAt !== lastSnapshot) hideToast();
  if (!text || text.startsWith('Saved')) return;
  toastAction = null;
  $('toastText').textContent = text;
  $('toastUndo').hidden = undoAt === null;
  toast.classList.add('show');
  toast.classList.toggle('sticky', failed);
  clearTimeout(toastTimer);
  if (!failed) toastTimer = setTimeout(hideToast, undoAt === null ? 3500 : 8000);
}).observe($('status'), { childList: true, characterData: true, subtree: true });

// ---------- Paper ----------
$('paperWide').onclick = () => setPaper(false);
$('paperTall').onclick = () => setPaper(true);
// Pattern and colour, for the whole note: state.paper = { pattern, tint }
function setPaperLook(change) {
  state.paper = { ...state.paper, ...change };
  save();
  paintPaper();
}
function paintPaper() {
  const { pattern = 'grid', tint = 'white' } = state.paper || {};
  Object.assign(document.body.dataset, { pattern, tint });
  for (const [box, value] of [
    ['pattern', pattern],
    ['tint', tint],
  ])
    for (const b of $(box).children) {
      b.classList.toggle('selected', b.dataset.value === value);
      b.setAttribute('aria-pressed', String(b.dataset.value === value));
    }
}
$('pattern').onclick = e => {
  const b = e.target.closest('button');
  if (b) setPaperLook({ pattern: b.dataset.value });
};
$('tint').onclick = e => {
  const b = e.target.closest('button');
  if (b) setPaperLook({ tint: b.dataset.value });
};

// A press that means "write here": not closing a menu, not a drag, no other tool in hand.
let press = null;
window.addEventListener(
  'pointerdown',
  e => {
    press = {
      x: e.clientX,
      y: e.clientY,
      menu: !ctxMenu.hidden || menus.some(([, m]) => !$(m).hidden) || !$('notesPanel').hidden,
    };
  },
  true,
);
function plainPress(e) {
  return (
    !!press &&
    !press.menu &&
    !e.shiftKey &&
    !pen.tool &&
    !laser.on &&
    Math.hypot(e.clientX - press.x, e.clientY - press.y) < 6
  );
}

render();
// row heights and text widths depend on the web font
// the paper's own font too: it only loads once something uses it
Promise.all(['', 'bold ', 'italic ', 'italic bold '].map(f => document.fonts.load(f + '21px KaTeX_Main')))
  .catch(() => {})
  .then(() => document.fonts.ready)
  .then(() => {
    fontsReady = true;
    redrawWhenIdle();
  });
