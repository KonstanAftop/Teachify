// ---------- Camera bubble ----------
// A round, mirrored webcam view floating over the app (so it shows up in a screen share).
// Drag to move, ↘ to resize, × to turn off. Position and size are remembered; never printed or saved.
const cam = { stream: null, box: { x: null, y: null, size: 200 } };
try {
  Object.assign(cam.box, JSON.parse(localStorage.getItem('teachify-cam')) || {});
} catch {}
const bubble = $('camBubble');

function placeBubble() {
  const s = Math.max(110, Math.min(480, cam.box.size, innerWidth - 20, innerHeight - 20));
  cam.box.size = s;
  if (cam.box.x == null) {
    cam.box.x = innerWidth - s - 28;
    cam.box.y = innerHeight - s - 44;
  }
  cam.box.x = Math.max(4, Math.min(innerWidth - s - 4, cam.box.x));
  cam.box.y = Math.max(4, Math.min(innerHeight - s - 4, cam.box.y));
  Object.assign(bubble.style, { width: s + 'px', height: s + 'px', left: cam.box.x + 'px', top: cam.box.y + 'px' });
}
const saveBubble = () => {
  try {
    localStorage.setItem('teachify-cam', JSON.stringify(cam.box));
  } catch {}
};
addEventListener('resize', () => {
  if (!bubble.hidden) placeBubble();
});

async function startCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    $('status').textContent = 'This browser does not support the camera.';
    return;
  }
  $('status').textContent = 'Allow camera access in the browser.';
  try {
    cam.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 640 } },
      audio: false,
    });
  } catch (err) {
    $('status').textContent =
      err?.name === 'NotAllowedError'
        ? 'Camera access is blocked in the browser settings.'
        : err?.name === 'NotFoundError'
          ? 'No camera found.'
          : "The camera can't be opened.";
    return;
  }
  $('camVideo').srcObject = cam.stream;
  bubble.hidden = false;
  placeBubble();
  $('camera').setAttribute('aria-pressed', 'true');
  $('status').textContent = '';
  // if the camera is unplugged or the permission revoked
  cam.stream.getVideoTracks()[0]?.addEventListener('ended', stopCamera);
}

function stopCamera() {
  cam.stream?.getTracks().forEach(t => t.stop());
  cam.stream = null;
  $('camVideo').srcObject = null;
  bubble.hidden = true;
  $('camera').setAttribute('aria-pressed', 'false');
}
$('camera').onclick = () => (cam.stream ? stopCamera() : startCamera());
bubble.querySelector('.cam-close').onclick = e => {
  e.stopPropagation();
  stopCamera();
};

function dragBubble(handle, resizing) {
  handle.addEventListener('pointerdown', e => {
    if (e.button !== 0 || (!resizing && e.target.closest('button'))) return;
    e.preventDefault();
    e.stopPropagation();
    const x0 = e.clientX,
      y0 = e.clientY,
      start = { ...cam.box };
    handle.setPointerCapture(e.pointerId);
    bubble.classList.add('dragging');
    const move = v => {
      if (resizing) cam.box.size = start.size + Math.max(v.clientX - x0, v.clientY - y0);
      else {
        cam.box.x = start.x + v.clientX - x0;
        cam.box.y = start.y + v.clientY - y0;
      }
      placeBubble();
    };
    const up = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
      handle.removeEventListener('pointercancel', up);
      bubble.classList.remove('dragging');
      saveBubble();
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', up);
  });
}
dragBubble(bubble, false);
dragBubble(bubble.querySelector('.cam-resize'), true);
