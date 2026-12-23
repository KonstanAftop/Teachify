// Inline marks model (pure helpers, no app state). A line's source keeps its marks inline:
// **b** //i// __u__ {red:…} {highlight-yellow:…}. Edits work on a per-character model
// (plain text + style per char) and are written back as marks. Used by app.js and context-menu.js.

const INK_TO_NAME = Object.fromEntries(Object.entries(INK_NAMES).map(([k, v]) => [v, k]));
const MARK_TO_NAME = Object.fromEntries(Object.entries(MARK_NAMES).map(([k, v]) => [v, k]));
const MARK_SOURCE =
  /\*\*|\/\/|__|\{(?:merah|biru|hijau|oranye|ungu|stabilo-(?:kuning|hijau|pink|biru)|red|blue|green|orange|purple|highlight-(?:yellow|green|pink|blue)):/;
const HIGHLIGHTS = [
  ['yellow', 'Yellow'],
  ['green', 'Green'],
  ['pink', 'Pink'],
  ['blue', 'Blue'],
];

function hasMarks(source) {
  return MARK_SOURCE.test(source);
}

// → { plain, attrs: [{ styles, ink, mark }] per char, src: [source index per char] }
function styledModel(source) {
  const plain = [],
    attrs = [],
    src = [];
  for (const r of styleRuns(source))
    for (let k = 0; k < r.text.length; k++) {
      plain.push(r.text[k]);
      attrs.push({ styles: r.styles, ink: r.ink, mark: r.mark });
      src.push(r.src + k);
    }
  return { plain: plain.join(''), attrs, src };
}

const sameAttrs = (a, b) => a.styles === b.styles && a.ink === b.ink && a.mark === b.mark;

// Model → source. Order of marks: b/i/u outside, then highlighter, then colour (innermost).
function serializeModel(plain, attrs) {
  let out = '';
  for (let i = 0; i < plain.length;) {
    let j = i;
    while (j < plain.length && sameAttrs(attrs[j], attrs[i])) j++;
    const a = attrs[i];
    let t = plain.slice(i, j);
    if (a.ink) t = `{${INK_TO_NAME[a.ink]}:${t}}`;
    if (a.mark) t = `{highlight-${MARK_TO_NAME[a.mark]}:${t}}`;
    for (const [flag, mk] of [
      ['u', '__'],
      ['i', '//'],
      ['b', '**'],
    ])
      if (a.styles.includes(flag)) t = mk + t + mk;
    out += t;
    i = j;
  }
  return out;
}

// plain index → source index (the end maps to the end of the source)
function sourceOffset(source, plainIndex) {
  const m = styledModel(source);
  return plainIndex >= m.plain.length ? source.length : m.src[plainIndex];
}

// source index → plain index
function plainOffset(source, sourceIndex) {
  const m = styledModel(source);
  let n = 0;
  while (n < m.src.length && m.src[n] < sourceIndex) n++;
  return n;
}

// Apply change(attr) to plain range [from, to) of a line source → new source.
function restyle(source, from, to, change) {
  const m = styledModel(source);
  const attrs = m.attrs.map((a, i) => (i >= from && i < to ? change({ ...a }) : a));
  return serializeModel(m.plain, attrs);
}

function removePlainRange(source, from, to) {
  const m = styledModel(source);
  return serializeModel(m.plain.slice(0, from) + m.plain.slice(to), [...m.attrs.slice(0, from), ...m.attrs.slice(to)]);
}

// ---------- The "/" that starts a formula ----------
// Writes the slash into text from before it existed (and into AI answers), so it looks the same.
// Bare numbers and punctuation in a sentence need none.
const FORMULA = /[^\d\s.,;:!?()"'%\/–—-]|\d\s*\/\s*\d/;
function addSlashes(source) {
  const { plain } = styledModel(source),
    at = [];
  const found = lineSegments(plain, true);
  for (const { 0: row, index } of plain.matchAll(ROWS)) {
    if (row === '\n' || /\\[A-Za-z]/.test(row)) continue;
    const seg = found.find(
      s =>
        s.kind === 'math' &&
        s.start >= index &&
        s.end <= index + row.length &&
        plain[s.start - 1] !== '$' &&
        FORMULA.test(s.text),
    );
    if (!seg) continue;
    let k = seg.start + seg.text.search(/\S/);
    while (k > index && /\S/.test(plain[k - 1])) k--; // the slash needs a space before it
    if (plain[k] !== '/') at.push(k);
  }
  for (const k of at.reverse()) {
    const i = sourceOffset(source, k);
    source = source.slice(0, i) + '/' + source.slice(i);
  }
  return source;
}
function removeSlashes(source) {
  const { plain } = styledModel(source),
    at = [];
  for (const { 0: row, index } of plain.matchAll(ROWS))
    if (row !== '\n') at.push(...formulaMarks(row).marks.map(k => index + k));
  for (const k of at.reverse()) source = removePlainRange(source, k, k + 1);
  return source;
}

// ---------- Mirror (dimmed marks while editing) ----------
function mirrorHtml(source) {
  const m = styledModel(source);
  const isText = new Array(source.length).fill(false);
  m.src.forEach(i => {
    isText[i] = true;
  });
  let html = '';
  for (let i = 0; i < source.length;) {
    if (!isText[i]) {
      let j = i;
      while (j < source.length && !isText[j]) j++;
      html += `<span class="mk">${escapeHtml(source.slice(i, j))}</span>`;
      i = j;
      continue;
    }
    // text run with one style
    const k0 = m.src.indexOf(i);
    let k = k0;
    while (k < m.src.length && m.src[k] === i + (k - k0) && sameAttrs(m.attrs[k], m.attrs[k0])) k++;
    const a = m.attrs[k0];
    const cls = [...a.styles]
      .map(f => 'st-' + f)
      .concat(a.ink ? ['c-' + a.ink] : [], a.mark ? ['hl-' + a.mark] : [])
      .join(' ');
    html += `<span class="${cls}">${escapeHtml(m.plain.slice(k0, k))}</span>`;
    i += k - k0;
  }
  return html;
}

// ---------- Mapping rendered DOM → plain offsets ----------
// Offset of a DOM point inside a rendered line (null if not inside a segment).
function renderedOffset(output, node, offset, atEnd = false) {
  if (!node || !output.contains(node)) return null;
  const el = node.nodeType === 3 ? node.parentElement : node;
  const seg = el.closest('[data-start]');
  if (!seg || !output.contains(seg)) {
    // the point is between segments: use the child index of the render box
    if (node === output) {
      const child = output.childNodes[offset] || null;
      if (!child) return Number(output.lastElementChild?.dataset.end ?? 0);
      return Number(child.dataset?.start ?? 0);
    }
    return null;
  }
  const start = Number(seg.dataset.start),
    end = Number(seg.dataset.end);
  if (seg.classList.contains('seg-math')) return atEnd ? end : start; // a formula is selected whole
  if (node.nodeType === 3) return Math.min(end, start + offset);
  return offset > 0 ? end : start;
}
