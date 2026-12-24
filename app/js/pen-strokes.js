// Drawing pen strokes as SVG.

// ---------- Geometry ----------
const r1 = n => Math.round(n * 10) / 10;

// Filled outline of a pressure-sensitive stroke: offset both sides along the normal,
// smooth them with quadratic curves through midpoints, and close with round caps.
function strokeOutline(s) {
  const base = s.size,
    pts = s.pts,
    n = pts.length;
  const rad = p => (s.pr ? base * (0.3 + 0.95 * p) : base) / 2;
  if (n === 1 || (n === 2 && Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) < 0.5)) {
    const [x, y, p] = pts[0],
      r = Math.max(0.8, rad(p));
    return `M${r1(x - r)},${r1(y)}a${r1(r)},${r1(r)} 0 1,0 ${r1(2 * r)},0a${r1(r)},${r1(r)} 0 1,0 ${r1(-2 * r)},0Z`;
  }
  const L = [],
    R = [],
    T = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)],
      b = pts[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0],
      dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    const r = rad(pts[i][2]);
    T.push([dx, dy, r]);
    L.push([pts[i][0] - dy * r, pts[i][1] + dx * r]);
    R.push([pts[i][0] + dy * r, pts[i][1] - dx * r]);
  }
  const smooth = side => {
    let d = '';
    for (let i = 1; i < side.length - 1; i++) {
      const [x, y] = side[i],
        [nx, ny] = side[i + 1];
      d += `Q${r1(x)},${r1(y)} ${r1((x + nx) / 2)},${r1((y + ny) / 2)}`;
    }
    const e = side.at(-1);
    return d + `L${r1(e[0])},${r1(e[1])}`;
  };
  const cap = (from, to, t, dir) => {
    // ≈ semicircle bulging along the stroke direction
    const k = 1.33 * t[2] * dir;
    return `C${r1(from[0] + t[0] * k)},${r1(from[1] + t[1] * k)} ${r1(to[0] + t[0] * k)},${r1(to[1] + t[1] * k)} ${r1(to[0])},${r1(to[1])}`;
  };
  const Rr = [...R].reverse();
  return (
    `M${r1(L[0][0])},${r1(L[0][1])}` +
    smooth(L) +
    cap(L.at(-1), R.at(-1), T.at(-1), 1) +
    smooth(Rr) +
    cap(R[0], L[0], T[0], -1) +
    'Z'
  );
}

// Centre line for the highlighter (constant width, drawn as a stroke).
function strokeLine(s) {
  const p = s.pts;
  if (p.length === 1) return `M${p[0][0]},${p[0][1]}l0.1,0`;
  let d = `M${p[0][0]},${p[0][1]}`;
  for (let i = 1; i < p.length - 1; i++)
    d += `Q${p[i][0]},${p[i][1]} ${r1((p[i][0] + p[i + 1][0]) / 2)},${r1((p[i][1] + p[i + 1][1]) / 2)}`;
  return d + `L${p.at(-1)[0]},${p.at(-1)[1]}`;
}

// ---------- Rendering ----------
const SVG_NS = 'http://www.w3.org/2000/svg';
// Snapped shapes are straight polylines; pen ink is a filled outline; highlighter a centre line.
const shapeLine = s => s.pts.map((p, i) => (i ? 'L' : 'M') + p[0] + ',' + p[1]).join('');
const strokeD = s => (s.shape ? shapeLine(s) : s.tool === 'hl' ? strokeLine(s) : strokeOutline(s));

function strokeEl(s) {
  const path = document.createElementNS(SVG_NS, 'path');
  path.dataset.id = s.id;
  const color = s.tool === 'hl' ? `var(--hl-${s.ink || 'yellow'})` : s.ink ? `var(--ink-${s.ink})` : 'var(--fg)';
  if (s.tool === 'hl' || s.shape) {
    path.setAttribute('class', s.tool === 'hl' ? 'ink-hl' : 'ink-pen ink-shape');
    path.style.stroke = color;
    path.style.strokeWidth = s.size;
  } else {
    path.setAttribute('class', 'ink-pen');
    path.style.fill = color;
  }
  path.setAttribute('d', strokeD(s));
  return path;
}

function inkLayer(sheet, kind) {
  let svg = sheet.querySelector(':scope > .ink-layer.' + kind);
  if (svg) return svg;
  svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'ink-layer ' + kind);
  svg.setAttribute('aria-hidden', 'true');
  if (sheet.dataset.i) {
    // a page of the PDF: strokes are in PDF points and scale with the page
    const { w, h } = problem.sizes[sheet.dataset.i];
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  }
  // highlighter goes under the boxes (text stays crisp), pen ink on top
  if (kind === 'hl') sheet.prepend(svg);
  else sheet.append(svg);
  return svg;
}

// Called by renderBook for every sheet.
function renderInk(sheet, page) {
  for (const s of inkList())
    if ((isBoard() ? 0 : s.page) === page) inkLayer(sheet, s.tool === 'hl' ? 'hl' : 'pen').append(strokeEl(s));
}
