// Smoothing a stroke, and turning a held one into a neat line, circle, box or triangle.

// ---------- Auto refine: stabilizer + shape snap ----------
const SMOOTH_FOLLOW = 0.42; // 1 = no lag; lower = smoother but laggier
const HOLD_MS = 550,
  HOLD_SLOP = 5; // hold this long (screen px tolerance) to snap a shape

// After pen-up: catch up to where the pen actually lifted, then round off leftover jitter.
function refineStroke(s) {
  const pts = s.data.pts,
    last = pts.at(-1),
    [rx, ry] = s.raw,
    gap = Math.hypot(rx - last[0], ry - last[1]);
  for (let k = 1, n = Math.ceil(gap / 2); k <= n && gap > 0.8; k++)
    pts.push([r1(last[0] + ((rx - last[0]) * k) / n), r1(last[1] + ((ry - last[1]) * k) / n), last[2]]);
  for (let pass = 0; pass < 2 && pts.length > 2; pass++) {
    const src = pts.map(p => [...p]);
    for (let i = 1; i < src.length - 1; i++)
      for (let j = 0; j < 3; j++) pts[i][j] = (src[i - 1][j] + 2 * src[i][j] + src[i + 1][j]) / 4;
    for (const p of pts) {
      p[0] = r1(p[0]);
      p[1] = r1(p[1]);
      p[2] = Math.round(p[2] * 100) / 100;
    }
  }
}

function armHold(s) {
  clearTimeout(s.timer);
  if (pen.snap) s.timer = setTimeout(() => snapStroke(s), HOLD_MS);
}

function snapStroke(s) {
  if (pen.stroke !== s || s.snapped) return;
  const shape = recognizeShape(s.data.pts.map(p => [p[0], p[1]]));
  if (!shape) return;
  s.snapped = true;
  s.data.pts = shape.pts.map(([x, y]) => [r1(x), r1(y), 0.5]);
  s.data.shape = shape.kind;
  delete s.data.pr;
  const el = strokeEl(s.data);
  s.el.replaceWith(el);
  s.el = el;
  el.classList.add('ink-snapped');
  $('status').textContent = 'Tidied into ' + shape.name + '.';
}

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function pointSegDist(p, a, b) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
function rdp(pts, eps) {
  if (pts.length < 3) return pts;
  let best = 0,
    idx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = pointSegDist(pts[i], pts[0], pts.at(-1));
    if (d > best) {
      best = d;
      idx = i;
    }
  }
  if (best <= eps) return [pts[0], pts.at(-1)];
  return rdp(pts.slice(0, idx + 1), eps)
    .slice(0, -1)
    .concat(rdp(pts.slice(idx), eps));
}
// Snap an angle to the nearest 45° when it's close (horizontal, vertical, diagonal lines).
function snapAngle(a, b, tol = 7) {
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0]),
    step = Math.PI / 4,
    near = Math.round(ang / step) * step;
  if (Math.abs(ang - near) > (tol * Math.PI) / 180) return b;
  const len = dist(a, b);
  return [a[0] + Math.cos(near) * len, a[1] + Math.sin(near) * len];
}

// Line, circle / ellipse, triangle, rectangle (or a clean 4-sided shape). Null when unsure.
function recognizeShape(P) {
  if (P.length < 4) return null;
  let len = 0;
  for (let i = 1; i < P.length; i++) len += dist(P[i - 1], P[i]);
  const xs = P.map(p => p[0]),
    ys = P.map(p => p[1]);
  const x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    y0 = Math.min(...ys),
    y1 = Math.max(...ys);
  const diag = Math.hypot(x1 - x0, y1 - y0);
  if (diag < 14) return null;
  const a = P[0],
    b = P.at(-1);
  if (dist(a, b) / len > 0.92) return { kind: 'line', name: 'a straight line', pts: [a, snapAngle(a, b)] };
  if (dist(a, b) > 0.3 * diag) return null; // open, wiggly stroke: leave it as handwriting

  // closed: polygon candidate (corners via RDP, near-straight joints and tiny edges merged)
  let V = rdp([...P, a], 0.06 * diag).slice(0, -1);
  for (let changed = true; changed && V.length > 2;) {
    changed = false;
    for (let i = 0; i < V.length; i++) {
      const p = V[(i - 1 + V.length) % V.length],
        c = V[i],
        n = V[(i + 1) % V.length];
      const t1 = Math.atan2(c[1] - p[1], c[0] - p[0]),
        t2 = Math.atan2(n[1] - c[1], n[0] - c[0]);
      let turn = Math.abs(t2 - t1);
      if (turn > Math.PI) turn = 2 * Math.PI - turn;
      if (turn < 0.5 || dist(p, c) < 0.1 * diag) {
        V.splice(i, 1);
        changed = true;
        break;
      }
    }
  }
  const polyErr =
    V.length >= 3
      ? P.reduce((sum, p) => sum + Math.min(...V.map((v, i) => pointSegDist(p, v, V[(i + 1) % V.length]))), 0) /
        P.length /
        diag
      : Infinity;
  // ellipse candidate (axis-aligned, from the bounding box)
  const cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2,
    rx = (x1 - x0) / 2,
    ry = (y1 - y0) / 2;
  const ellErr =
    rx > 4 && ry > 4
      ? P.reduce((sum, p) => sum + Math.abs(Math.hypot((p[0] - cx) / rx, (p[1] - cy) / ry) - 1), 0) / P.length
      : Infinity;

  const polyOk = (V.length === 3 || V.length === 4) && polyErr < 0.045;
  const ellOk = ellErr < 0.14;
  if (ellOk && (!polyOk || ellErr < polyErr * 2.8)) {
    // polyErr is per diagonal (≈ 2.8 r), ellErr per radius
    const round = Math.max(rx, ry) / Math.min(rx, ry) < 1.2,
      r = (rx + ry) / 2,
      out = [];
    for (let i = 0; i <= 72; i++) {
      const t = (i / 72) * 2 * Math.PI;
      out.push([cx + Math.cos(t) * (round ? r : rx), cy + Math.sin(t) * (round ? r : ry)]);
    }
    return { kind: 'ellipse', name: round ? 'a circle' : 'an ellipse', pts: out };
  }
  if (!polyOk) return null;
  if (V.length === 3) return { kind: 'triangle', name: 'a triangle', pts: [...V, V[0]] };
  // 4 corners: right angles + roughly level edges → an exact rectangle (square if nearly square)
  const angles = V.map((c, i) => {
    const p = V[(i + 3) % 4],
      n = V[(i + 1) % 4];
    const u = [p[0] - c[0], p[1] - c[1]],
      w = [n[0] - c[0], n[1] - c[1]];
    return (
      (Math.acos(Math.max(-1, Math.min(1, (u[0] * w[0] + u[1] * w[1]) / (Math.hypot(...u) * Math.hypot(...w))))) *
        180) /
      Math.PI
    );
  });
  const edgeTilt = (Math.atan2(V[1][1] - V[0][1], V[1][0] - V[0][0]) * 180) / Math.PI;
  const level = Math.abs((((edgeTilt % 90) + 90) % 90) - 45) > 33;
  if (angles.every(g => Math.abs(g - 90) < 16) && level) {
    const vx = V.map(v => v[0]),
      vy = V.map(v => v[1]);
    let l = Math.min(...vx),
      r = Math.max(...vx),
      t = Math.min(...vy),
      btm = Math.max(...vy);
    const w = r - l,
      h = btm - t,
      square = Math.max(w, h) / Math.min(w, h) < 1.12;
    if (square) {
      const sz = (w + h) / 2;
      r = l + sz;
      btm = t + sz;
    }
    return {
      kind: 'rect',
      name: square ? 'a square' : 'a rectangle',
      pts: [
        [l, t],
        [r, t],
        [r, btm],
        [l, btm],
        [l, t],
      ],
    };
  }
  return { kind: 'quad', name: 'a quadrilateral', pts: [...V, V[0]] };
}
