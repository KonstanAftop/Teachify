// ---------- Tool panels (pen, laser): a handle to move them, a button to switch the tool off ----------
// One place for both, remembered; without one they sit beside the rail (CSS).
let panelSpot = null;
try {
  panelSpot = JSON.parse(localStorage.getItem('teachify-panel'));
} catch {}
const toolPanels = [$('penPanel'), $('laserColors')];
function placePanel(panel) {
  if (panel.hidden) return;
  panel.classList.remove('wide');
  if (panel.scrollHeight > panel.clientHeight + 1) panel.classList.add('wide'); // too tall for the window: two columns
  const s = panel.style;
  if (!panelSpot) {
    s.left = s.top = s.right = '';
    return;
  }
  s.right = 'auto';
  s.left = Math.max(8, Math.min(innerWidth - panel.offsetWidth - 8, panelSpot.x)) + 'px';
  s.top = Math.max(8, Math.min(innerHeight - panel.offsetHeight - 8, panelSpot.y)) + 'px';
}
function movePanel(panel, spot) {
  panelSpot = spot;
  placePanel(panel);
  if (spot) {
    const r = panel.getBoundingClientRect();
    panelSpot = { x: r.left, y: r.top };
  }
  try {
    spot
      ? localStorage.setItem('teachify-panel', JSON.stringify(panelSpot))
      : localStorage.removeItem('teachify-panel');
  } catch {}
}
{
  const watch = new ResizeObserver(list => list.forEach(e => placePanel(e.target))); // also fires when a panel opens
  toolPanels.forEach(p => watch.observe(p));
  addEventListener('resize', () => toolPanels.forEach(placePanel));
}
function panelHead(panel, offTitle, off) {
  const grip = document.createElement('button'),
    close = document.createElement('button');
  grip.type = close.type = 'button';
  grip.className = 'panel-grip';
  grip.title = 'Drag, or double-click to put it back';
  grip.setAttribute('aria-label', 'Move panel');
  grip.onpointerdown = e => {
    if (e.button) return;
    const r = panel.getBoundingClientRect(),
      dx = e.clientX - r.left,
      dy = e.clientY - r.top;
    let moved = false;
    grip.setPointerCapture(e.pointerId);
    grip.onpointermove = m => {
      if (!moved && Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 4) return;
      moved = true;
      movePanel(panel, { x: m.clientX - dx, y: m.clientY - dy });
    };
    grip.onpointerup = grip.onpointercancel = () => {
      grip.onpointermove = null;
    };
  };
  grip.ondblclick = () => movePanel(panel, null);
  grip.onkeydown = e => {
    const d = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key];
    if (!d) return;
    e.preventDefault();
    e.stopPropagation();
    const r = panel.getBoundingClientRect();
    movePanel(panel, { x: r.left + d[0], y: r.top + d[1] });
  };
  close.className = 'panel-off';
  close.title = offTitle;
  close.setAttribute('aria-label', offTitle);
  close.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  close.onclick = off;
  panel.append(grip, close, document.createElement('hr'));
}
