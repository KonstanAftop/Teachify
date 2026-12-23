// ---------- Navigation: hand tool (hold Space / middle mouse) and zoom ----------
// Zoom toward a point on screen, keeping the content under that point in place.
function zoomAt(next, clientX, clientY) {
  const vp = $('viewport'),
    surface = $('surface');
  const before = surface.getBoundingClientRect(),
    old = zoom;
  const px = (clientX - before.left) / old,
    py = (clientY - before.top) / old;
  setZoom(next);
  if (zoom === old) return;
  const after = surface.getBoundingClientRect();
  vp.scrollLeft += after.left + px * zoom - clientX;
  vp.scrollTop += after.top + py * zoom - clientY;
}

function zoomAtCenter(next) {
  const r = $('viewport').getBoundingClientRect();
  zoomAt(next, r.left + r.width / 2, r.top + r.height / 2);
}
$('zoomIn').onclick = () => zoomAtCenter(zoom * 1.2);
$('zoomOut').onclick = () => zoomAtCenter(zoom / 1.2);

// One mouse-wheel notch ≈ 10% zoom. Raise for faster zoom, lower for slower.
const ZOOM_SPEED = 0.0024;
// Touchpad pinch arrives as wheel + ctrlKey; Ctrl/Cmd + mouse wheel and Space + mouse wheel zoom too.
// Plain wheel scrolls as usual.
$('viewport').addEventListener(
  'wheel',
  e => {
    if (!e.ctrlKey && !e.metaKey && !spaceHeld) return;
    e.preventDefault(); // stop the browser's own page zoom
    const delta = Math.max(-40, Math.min(40, e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY));
    zoomAt(zoom * Math.exp(-delta * ZOOM_SPEED), e.clientX, e.clientY);
  },
  { passive: false },
);

let spaceHeld = false,
  pan = null,
  justPanned = false;
const vpEl = $('viewport');
function setHand(on) {
  vpEl.classList.toggle('panning', on || !!pan);
}

document.addEventListener('keydown', e => {
  if (
    e.code !== 'Space' ||
    typingTarget(e.target) ||
    e.target.closest?.('button') ||
    document.querySelector('dialog[open]')
  )
    return;
  e.preventDefault(); // no page scroll / button press while Space is held
  if (!spaceHeld) {
    spaceHeld = true;
    setHand(true);
  }
});
document.addEventListener('keyup', e => {
  if (e.code !== 'Space') return;
  spaceHeld = false;
  setHand(false);
});
window.addEventListener('blur', () => {
  spaceHeld = false;
  pan = null;
  vpEl.classList.remove('grabbing');
  setHand(false);
});

vpEl.addEventListener(
  'pointerdown',
  e => {
    if (!(spaceHeld && e.button === 0) && e.button !== 1) return;
    e.preventDefault();
    e.stopPropagation(); // don't select, drag or edit boxes while panning
    pan = { x: e.clientX, y: e.clientY, left: vpEl.scrollLeft, top: vpEl.scrollTop, moved: false };
    vpEl.setPointerCapture(e.pointerId);
    vpEl.classList.add('panning', 'grabbing');
  },
  true,
);
vpEl.addEventListener('pointermove', e => {
  if (!pan) return;
  const dx = e.clientX - pan.x,
    dy = e.clientY - pan.y;
  if (Math.abs(dx) + Math.abs(dy) > 3) pan.moved = true;
  vpEl.scrollLeft = pan.left - dx;
  vpEl.scrollTop = pan.top - dy;
});
const endPan = () => {
  if (!pan) return;
  justPanned = true;
  setTimeout(() => {
    justPanned = false;
  }, 0);
  pan = null;
  vpEl.classList.remove('grabbing');
  setHand(spaceHeld);
};
vpEl.addEventListener('pointerup', endPan);
vpEl.addEventListener('pointercancel', endPan);
// Middle button: no Linux paste / autoscroll. Space+click: no clicks or double-clicks reach the page.
vpEl.addEventListener(
  'mousedown',
  e => {
    if (e.button === 1 || spaceHeld) e.preventDefault();
  },
  true,
);
for (const type of ['click', 'dblclick', 'auxclick'])
  vpEl.addEventListener(
    type,
    e => {
      if (spaceHeld || justPanned || e.button === 1) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    true,
  );
