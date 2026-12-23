// ---------- Laser pointer ----------
// L (outside typing) or the sidebar button toggles it; Esc turns it off. A dot follows the mouse;
// dragging leaves a trail that fades after about a second. While on, clicks don't edit boxes.
const LASER_FADE = 1000; // ms
const laser = { on: false, ink: 'red', down: false, dot: null, trail: [], frame: 0 };
const laserCanvas = $('laserCanvas'),
  laserCtx = laserCanvas.getContext('2d');
try {
  const saved = localStorage.getItem('teachify-laser');
  if (saved !== null && INKS.some(([k]) => k === saved)) laser.ink = saved;
} catch {}

function laserColor() {
  const css = getComputedStyle(document.documentElement);
  return (laser.ink ? css.getPropertyValue('--ink-' + laser.ink) : css.getPropertyValue('--fg')).trim() || '#e53935';
}

function sizeLaserCanvas() {
  const dpr = devicePixelRatio || 1;
  laserCanvas.width = innerWidth * dpr;
  laserCanvas.height = innerHeight * dpr;
  laserCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
sizeLaserCanvas();
addEventListener('resize', sizeLaserCanvas);

function drawLaser() {
  laser.frame = 0;
  const now = performance.now(),
    color = laserColor();
  laserCtx.clearRect(0, 0, innerWidth, innerHeight);
  laser.trail = laser.trail.filter(p => now - p.t < LASER_FADE);
  // trail: segments fade with age; strokes are separate (a pen-up breaks the line)
  laserCtx.lineCap = 'round';
  laserCtx.lineJoin = 'round';
  laserCtx.strokeStyle = color;
  laserCtx.shadowColor = color;
  for (let i = 1; i < laser.trail.length; i++) {
    const a = laser.trail[i - 1],
      b = laser.trail[i];
    if (a.stroke !== b.stroke) continue;
    const life = 1 - (now - b.t) / LASER_FADE;
    laserCtx.globalAlpha = Math.max(0, life);
    laserCtx.lineWidth = 2 + 4 * life;
    laserCtx.shadowBlur = 10 * life;
    laserCtx.beginPath();
    laserCtx.moveTo(a.x, a.y);
    laserCtx.lineTo(b.x, b.y);
    laserCtx.stroke();
  }
  if (laser.on && laser.dot) {
    laserCtx.globalAlpha = 1;
    laserCtx.shadowBlur = 16;
    laserCtx.fillStyle = color;
    laserCtx.beginPath();
    laserCtx.arc(laser.dot.x, laser.dot.y, laser.down ? 7 : 6, 0, Math.PI * 2);
    laserCtx.fill();
    laserCtx.shadowBlur = 0;
    laserCtx.fillStyle = '#ffffffcc';
    laserCtx.beginPath();
    laserCtx.arc(laser.dot.x, laser.dot.y, 2.2, 0, Math.PI * 2);
    laserCtx.fill();
  }
  laserCtx.globalAlpha = 1;
  laserCtx.shadowBlur = 0;
  if (laser.trail.length) laser.frame = requestAnimationFrame(drawLaser);
}
const laserRedraw = () => {
  if (!laser.frame) laser.frame = requestAnimationFrame(drawLaser);
};

function renderLaserColors() {
  const box = $('laserColors');
  box.replaceChildren();
  panelHead(box, 'Turn off laser (Esc)', () => setLaser(false));
  for (const [ink, name] of INKS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.ink = ink;
    b.title = 'Laser ' + name.toLowerCase();
    b.setAttribute('aria-label', b.title);
    b.setAttribute('aria-pressed', String(ink === laser.ink));
    b.onclick = () => {
      laser.ink = ink;
      try {
        localStorage.setItem('teachify-laser', ink);
      } catch {}
      renderLaserColors();
    };
    box.append(b);
  }
}

function setLaser(on) {
  if (on && pen.tool) setPen(null); // one or the other
  laser.on = on;
  laser.down = false;
  for (const id of ['viewport', 'pdfView']) $(id).classList.toggle('laser', on);
  $('laser').setAttribute('aria-pressed', String(on));
  $('laserColors').hidden = !on;
  if (on) {
    renderLaserColors();
    document.activeElement?.blur?.();
    document.getSelection().removeAllRanges();
    $('status').textContent = '';
  } else {
    laser.dot = null;
    $('status').textContent = '';
  }
  laserRedraw();
}
$('laser').onclick = () => setLaser(!laser.on);

for (const vpLaser of [$('viewport'), $('pdfView')]) {
  // Capture phase: the laser swallows pointer events before boxes, selection or panning see them.
  vpLaser.addEventListener(
    'pointerdown',
    e => {
      if (!laser.on || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      laser.down = true;
      laser.stroke = (laser.stroke || 0) + 1;
      laser.dot = { x: e.clientX, y: e.clientY };
      laser.trail.push({ x: e.clientX, y: e.clientY, t: performance.now(), stroke: laser.stroke });
      vpLaser.setPointerCapture(e.pointerId);
      laserRedraw();
    },
    true,
  );
  vpLaser.addEventListener(
    'pointermove',
    e => {
      if (!laser.on) return;
      laser.dot = { x: e.clientX, y: e.clientY };
      if (laser.down) {
        e.stopPropagation();
        for (const p of e.getCoalescedEvents?.() || [e])
          laser.trail.push({ x: p.clientX, y: p.clientY, t: performance.now(), stroke: laser.stroke });
      }
      laserRedraw();
    },
    true,
  );
  const laserUp = e => {
    if (laser.on && laser.down) {
      e.stopPropagation();
      laser.down = false;
      laserRedraw();
    }
  };
  vpLaser.addEventListener('pointerup', laserUp, true);
  vpLaser.addEventListener('pointercancel', laserUp, true);
  vpLaser.addEventListener('pointerleave', () => {
    if (laser.on) {
      laser.dot = null;
      laserRedraw();
    }
  });
  for (const type of ['click', 'dblclick', 'mousedown', 'contextmenu'])
    vpLaser.addEventListener(
      type,
      e => {
        if (laser.on) {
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
    if (e.key === 'Escape' && laser.on) {
      e.stopPropagation();
      setLaser(false);
      return;
    }
    if (e.key.toLowerCase() !== 'l' || e.repeat || typingTarget(e.target)) return;
    e.preventDefault();
    setLaser(!laser.on);
  },
  true,
);
