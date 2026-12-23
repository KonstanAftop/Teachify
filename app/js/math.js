// Display-only math. Never evaluates input or executes user expressions.
// Friendly syntax (2x + 3 = 11, (a)/(b), lim(x->0), int(0,1) x^2 dx, ...) is translated to
// LaTeX and drawn by KaTeX (vendor/katex). If KaTeX is missing or fails, the old
// HTML formatter (formatMath) is used for that segment.

const escapeHtml = v =>
  String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ---------- Fallback formatter (old renderer) ----------
function formatMath(source) {
  const escape = escapeHtml;
  const tokens = String(source).match(/sqrt\b|pi\b|\d+(?:\.\d+)?|[a-zA-Z]+|<=|>=|!=|\+\-|\s+|[^\s]/g) || [];
  let pos = 0;
  const symbols = { '*': '×', '<=': '≤', '>=': '≥', '!=': '≠', '+-': '±', pi: 'π' };
  function atom() {
    const t = tokens[pos];
    if (t === undefined || [')', '/', '*', '^', '=', '<=', '>=', '!='].includes(t)) return null;
    if (t === '(') {
      const start = pos++;
      let inner = sequence(true);
      if (tokens[pos] !== ')') {
        pos = start + 1;
        return { html: '(', bare: '(' };
      }
      pos++;
      return { html: '(' + inner + ')', bare: inner };
    }
    if (t === 'sqrt' && tokens[pos + 1] === '(') {
      pos++;
      const group = atom();
      return { html: '<span class="radical">√<span>' + group.bare + '</span></span>' };
    }
    pos++;
    return { html: escape(symbols[t] || t) };
  }
  function powered() {
    let left = atom();
    if (!left) return null;
    if (tokens[pos] === '^') {
      const start = pos++;
      let sign = '';
      if (tokens[pos] === '-') {
        sign = '−';
        pos++;
      }
      const right = atom();
      if (right) {
        left = { html: left.html + '<sup>' + sign + (right.bare ?? right.html) + '</sup>' };
      } else pos = start;
    }
    return left;
  }
  function fraction() {
    let left = powered();
    if (!left) return null;
    while (pos < tokens.length) {
      const start = pos;
      while (/^\s+$/.test(tokens[pos] || '')) pos++;
      if (tokens[pos] !== '/') {
        pos = start;
        break;
      }
      pos++;
      while (/^\s+$/.test(tokens[pos] || '')) pos++;
      let sign = '';
      if (tokens[pos] === '-') {
        sign = '−';
        pos++;
      }
      const right = powered();
      if (!right) {
        pos = start;
        break;
      }
      left = {
        html:
          '<span class="fraction"><span>' +
          (left.bare ?? left.html) +
          '</span><span>' +
          sign +
          (right.bare ?? right.html) +
          '</span></span>',
      };
    }
    return left;
  }
  function sequence(group = false) {
    let html = '';
    while (pos < tokens.length && !(group && tokens[pos] === ')')) {
      const t = tokens[pos];
      if (/^\s+$/.test(t) || ['+', '-', '=', '*', '/', '^', ')', '<=', '>=', '!=', '<', '>', '+-'].includes(t)) {
        pos++;
        html += escape(symbols[t] || t);
        continue;
      }
      const node = fraction();
      if (node) html += node.html;
      else {
        pos++;
        html += escape(t);
      }
    }
    return html;
  }
  return sequence();
}

// ---------- Friendly syntax → LaTeX ----------
const FUNCS = [
  'sin',
  'cos',
  'tan',
  'cot',
  'sec',
  'csc',
  'arcsin',
  'arccos',
  'arctan',
  'sinh',
  'cosh',
  'tanh',
  'log',
  'ln',
  'exp',
  'max',
  'min',
  'det',
  'gcd',
  'deg',
];
const GREEK = [
  'alpha',
  'beta',
  'gamma',
  'delta',
  'epsilon',
  'theta',
  'lambda',
  'mu',
  'sigma',
  'phi',
  'omega',
  'rho',
  'tau',
  'Gamma',
  'Delta',
  'Theta',
  'Lambda',
  'Sigma',
  'Phi',
  'Omega',
];
const SYMBOLS = {
  '<=': '\\le ',
  '>=': '\\ge ',
  '!=': '\\ne ',
  '+-': '\\pm ',
  '-+': '\\mp ',
  '*': '\\times ',
  '->': '\\to ',
  '=>': '\\Rightarrow ',
  '<=>': '\\Leftrightarrow ',
  ':': '\\colon ',
  '%': '\\%',
  '#': '\\#',
  '&': '\\&',
  '~': '\\sim ',
  '{': '\\{',
  '}': '\\}',
  '\\': '\\backslash ',
  $: '\\$',
  '□': '\\square ',
  '■': '\\htmlClass{ph-on}{\\square} ',
  '...': '\\dots ',
  '°': '^{\\circ}',
};
const BIG = { lim: '\\lim', int: '\\int', iint: '\\iint', oint: '\\oint', sum: '\\sum', prod: '\\prod' };
// Every word the math parser understands (they are never treated as prose).
const MATH_NAMES = [
  ...FUNCS,
  ...GREEK,
  ...Object.keys(BIG),
  'sqrt',
  'root',
  'partial',
  'vec',
  'inf',
  'pi',
  'mod',
  'mat',
];

const MATH_TOKEN = /\d+(?:\.\d+)?|[A-Za-z]+|<=>|<=|>=|!=|\+-|-\+|->|=>|\.\.\.|\s+|[^\s]/g;

// styleAt(i) → space-separated CSS classes for the source character at index i (colour, highlight, b/i/u).
function toLatex(source, styleAt = () => '') {
  const tokens = [];
  for (let m; (m = MATH_TOKEN.exec(source));) tokens.push({ t: m[0], i: m.index });
  MATH_TOKEN.lastIndex = 0;
  let pos = 0;
  const peek = (k = 0) => tokens[pos + k]?.t;
  const isSpace = t => t !== undefined && /^\s+$/.test(t);
  const skipSpace = () => {
    while (isSpace(peek())) pos++;
  };
  const leaf = (tex, at) => ({ tex, cls: styleAt(at) });
  const wrapItems = items => {
    // join items, wrapping runs that share a style in one \htmlClass (keeps spacing intact)
    let out = '';
    for (let k = 0; k < items.length;) {
      const cls = items[k].cls;
      let j = k,
        run = '';
      while (j < items.length && items[j].cls === cls) run += items[j++].tex;
      out += cls ? `\\htmlClass{${cls}}{${run}}` : run;
      k = j;
    }
    return out;
  };
  const wrapCls = (cls, tex) => (cls ? `\\htmlClass{${cls}}{${tex}}` : tex);
  const texOf = n => wrapCls(n.cls, n.tex);
  // items that all share one style stay one styled unit, so a parent can merge it further
  const node = items =>
    items.every(x => x.cls === items[0].cls)
      ? { tex: items.map(x => x.tex).join(''), cls: items[0].cls }
      : { tex: wrapItems(items), cls: '' };
  const OPS = [
    '+',
    '-',
    '=',
    '<',
    '>',
    '<=',
    '>=',
    '!=',
    '+-',
    '-+',
    '->',
    '=>',
    '<=>',
    '*',
    ',',
    ';',
    ':',
    '~',
    '...',
    '&',
  ];

  // A bracketed group "( ... )" → { tex with brackets, bare without }.
  function group(open, close) {
    const start = pos,
      at = tokens[pos].i;
    pos++;
    const inner = sequence([close]);
    if (peek() !== close) {
      pos = start;
      return null;
    }
    const endAt = tokens[pos].i;
    pos++;
    // tall content gets growing brackets (\left…\right can't be split by a colour), else plain ones
    const tall = /\\frac|bmatrix|\\sum|\\int|\\prod|\\lim/.test(inner);
    const l = open === '|' ? '|' : open,
      r = close === '|' ? '|' : close;
    const tex = tall ? `\\left${l}${inner}\\right${r}` : wrapItems([leaf(l, at)]) + inner + wrapItems([leaf(r, endAt)]);
    return { tex, bare: inner, cls: '' };
  }

  // Comma-separated arguments inside ( ... ), e.g. int(0,1), sum(i=1,n), root(3, 8).
  function args() {
    if (peek() !== '(') return null;
    const start = pos;
    pos++;
    const list = [];
    for (;;) {
      list.push(sequence([',', ')']));
      if (peek() === ',') {
        pos++;
        continue;
      }
      if (peek() === ')') {
        pos++;
        return list;
      }
      pos = start;
      return null;
    }
  }

  // [[1, 2], [3, 4]]  or  mat(1, 2; 3, 4)
  function matrix() {
    if (peek() === '[' && tokens[pos + 1]?.t === '[') {
      const start = pos;
      pos++;
      const rows = [];
      for (;;) {
        skipSpace();
        if (peek() !== '[') {
          pos = start;
          return null;
        }
        pos++;
        const row = [];
        for (;;) {
          row.push(sequence([',', ']']));
          if (peek() === ',') {
            pos++;
            continue;
          }
          if (peek() === ']') {
            pos++;
            break;
          }
          pos = start;
          return null;
        }
        rows.push(row);
        skipSpace();
        if (peek() === ',') {
          pos++;
          continue;
        }
        if (peek() === ']') {
          pos++;
          break;
        }
        pos = start;
        return null;
      }
      return { tex: '\\begin{bmatrix}' + rows.map(r => r.join(' & ')).join(' \\\\ ') + '\\end{bmatrix}', cls: '' };
    }
    if (peek() === 'mat' && tokens[pos + 1]?.t === '(') {
      const start = pos;
      pos += 2;
      const rows = [[]];
      for (;;) {
        rows.at(-1).push(sequence([',', ';', ')']));
        if (peek() === ',') {
          pos++;
          continue;
        }
        if (peek() === ';') {
          pos++;
          rows.push([]);
          continue;
        }
        if (peek() === ')') {
          pos++;
          break;
        }
        pos = start;
        return null;
      }
      return { tex: '\\begin{bmatrix}' + rows.map(r => r.join(' & ')).join(' \\\\ ') + '\\end{bmatrix}', cls: '' };
    }
    return null;
  }

  function atom() {
    const tok = tokens[pos];
    if (!tok) return null;
    const t = tok.t,
      at = tok.i;
    if ([')', ']', '/', '^', '_', ...OPS].includes(t) || isSpace(t)) return null;
    const mat = matrix();
    if (mat) return mat;
    if (t === '(' || t === '[') {
      const g = group(t, t === '(' ? ')' : ']');
      if (g) return g;
      pos++;
      return leaf(t === '(' ? '(' : '[', at);
    }
    if (t === '|') {
      // |x| when a closing bar follows; otherwise a plain bar
      const g = group('|', '|');
      if (g) return g;
      pos++;
      return leaf('\\vert ', at);
    }
    if (/^[A-Za-z]+$/.test(t)) {
      pos++;
      const cls = styleAt(at);
      if (t === 'sqrt' && peek() === '(') {
        const g = group('(', ')');
        if (g) return { tex: wrapCls(cls, `\\sqrt{${g.bare}}`), cls: '' };
      }
      if (t === 'root' && peek() === '(') {
        const save = pos,
          a = args();
        if (a && a.length === 2) return { tex: wrapCls(cls, `\\sqrt[${a[0]}]{${a[1]}}`), cls: '' };
        pos = save;
      }
      if (t === 'vec' && peek() === '(') {
        const start = pos,
          g = group('(', ')');
        const letters = source.slice(tokens[start].i + 1, tokens[pos - 1]?.i).replace(/\s/g, '');
        if (g) return { tex: wrapCls(cls, `${letters.length > 1 ? '\\overrightarrow' : '\\vec'}{${g.bare}}`), cls: '' };
      }
      if (BIG[t]) {
        // lim(x->0), int(0,1), sum(i=1,n); also bare int / sum / lim
        const save = pos,
          a = args();
        let tex = BIG[t];
        const lim = ['lim', 'sum', 'prod'].includes(t) ? '\\limits' : '';
        if (a && t === 'lim' && a.length === 1) tex += `${lim}_{${a[0]}}`;
        else if (a && t !== 'lim' && a.length === 2) tex += `${lim}_{${a[0]}}^{${a[1]}}`;
        else if (a && t !== 'lim' && a.length === 1) tex += `${lim}_{${a[0]}}`;
        else pos = save;
        return leaf(tex + ' ', at);
      }
      if (t === 'partial') {
        // "partial f" → ∂f (absorbs the following symbol so partial f/partial x is a fraction)
        const save = pos;
        skipSpace();
        const next = powered();
        if (next) return node([leaf('\\partial ', at), next]);
        pos = save;
        return leaf('\\partial ', at);
      }
      if (t === 'inf') return leaf('\\infty ', at);
      if (t === 'pi') return leaf('\\pi ', at);
      if (t === 'mod') return leaf('\\bmod ', at);
      if (FUNCS.includes(t)) return leaf(`\\${t === 'deg' ? 'deg' : t} `, at);
      if (GREEK.includes(t)) return leaf(`\\${t} `, at);
      // dx, dy in integrals and derivatives: thin space before an upright d
      if (/^d[a-z]$/.test(t) && tokens[pos - 2] && isSpace(tokens[pos - 2].t))
        return node([leaf('\\,d', at), leaf(t[1], at + 1)]);
      return node([...t].map((c, k) => leaf(c, at + k)));
    }
    pos++;
    if (t === "'") return leaf("'", at);
    if (/^\d/.test(t)) return leaf(t, at);
    if (SYMBOLS[t] !== undefined) return leaf(SYMBOLS[t], at);
    return leaf(t, at);
  }

  // superscript / subscript operand: a group (without its brackets), or one signed atom
  function scriptArg() {
    const at = tokens[pos]?.i;
    let sign = null;
    if (peek() === '-' || peek() === '+') {
      sign = leaf(peek(), at);
      pos++;
    }
    if (peek() === '(') {
      const g = group('(', ')');
      if (g) return '{' + (sign ? wrapItems([sign]) : '') + g.bare + '}';
    }
    const a = atom();
    if (!a) return null;
    return '{' + (sign ? wrapItems([sign]) : '') + texOf(a) + '}';
  }

  function powered() {
    let base = atom();
    if (!base) return null;
    for (;;) {
      const op = peek();
      if (op !== '^' && op !== '_') break;
      const start = pos;
      pos++;
      const arg = scriptArg();
      if (!arg) {
        pos = start;
        break;
      }
      base = { tex: `{${texOf(base)}}${op}${arg}`, cls: '' };
    }
    while (peek() === "'") {
      base = node([base, leaf("'", tokens[pos].i)]);
      pos++;
    }
    return base;
  }

  // Juxtaposed atoms without spaces bind tightly: 2x/3, dy/dx, d^2y/dx^2, sin(x)/x.
  function chain() {
    const parts = [];
    for (;;) {
      if (OPS.includes(peek())) break;
      const p = powered();
      if (!p) break;
      parts.push(p);
      if (BIG[tokens[pos - 1]?.t] || isSpace(peek())) break;
    }
    if (!parts.length) return null;
    return parts.length === 1 ? parts[0] : node(parts);
  }

  function fraction() {
    let left = chain();
    if (!left) return null;
    for (;;) {
      const start = pos;
      skipSpace();
      if (peek() !== '/') {
        pos = start;
        break;
      }
      const at = tokens[pos].i;
      pos++;
      skipSpace();
      let sign = null;
      if (peek() === '-') {
        sign = leaf('-', tokens[pos].i);
        pos++;
      }
      const right = chain();
      if (!right) {
        pos = start;
        break;
      }
      const bar = styleAt(at);
      const frac = `\\frac{${left.bare ?? texOf(left)}}{${sign ? wrapItems([sign]) : ''}${right.bare ?? texOf(right)}}`;
      left = { tex: bar ? `\\htmlClass{${bar}}{${frac}}` : frac, cls: '' };
    }
    return left;
  }

  function sequence(stops = []) {
    const items = [];
    while (pos < tokens.length && !stops.includes(peek())) {
      const tok = tokens[pos];
      if (isSpace(tok.t)) {
        pos++;
        continue;
      }
      const n = fraction();
      if (n) {
        items.push(n);
        continue;
      }
      pos++;
      // 2,5 (decimal comma) stays tight
      if (tok.t === ',' && /^\d/.test(tokens[pos - 2]?.t || '') && /^\d/.test(peek() || '')) {
        items.push(leaf('{,}', tok.i));
        continue;
      }
      items.push(leaf(SYMBOLS[tok.t] ?? ({ '^': '\\wedge ', _: '\\_', '|': '\\vert ' }[tok.t] || tok.t), tok.i));
    }
    return wrapItems(items);
  }

  let tex = sequence();
  // anything left over (stray closing brackets) is appended literally
  while (pos < tokens.length) {
    const t = tokens[pos++];
    tex += t.t === '}' ? '\\}' : isSpace(t.t) ? ' ' : t.t;
  }
  return tex;
}

// Real LaTeX (\frac{1}{2}, x^{2}) goes to KaTeX untouched; friendly syntax is translated first.
const isLatex = s => /\\[A-Za-z]+|[\^_]\{/.test(s);
function latexSource(source, styleAt = () => '') {
  if (!isLatex(source)) return toLatex(source, styleAt);
  const cls = styleAt(0);
  return cls && [...source].every((_, i) => styleAt(i) === cls) ? `\\htmlClass{${cls}}{${source}}` : source;
}
// Ranges covered by LaTeX commands with their {…} / […] / scripts, so words inside aren't read as prose.
function latexRanges(s) {
  const out = [];
  for (const m of s.matchAll(/\\[A-Za-z]+/g)) {
    if (out.length && m.index < out.at(-1)[1]) continue;
    let end = m.index + m[0].length;
    for (;;) {
      const open = /^\s*[\^_]?([{[])/.exec(s.slice(end));
      if (!open) break;
      let k = end + open[0].length,
        depth = 1;
      const [a, b] = open[1] === '{' ? '{}' : '[]';
      while (k < s.length && depth) {
        if (s[k] === a) depth++;
        else if (s[k] === b) depth--;
        k++;
      }
      if (depth) {
        end = s.length;
        break;
      } // still being typed
      end = k;
    }
    out.push([m.index, end]);
  }
  return out;
}

const KATEX_OPTIONS = {
  throwOnError: true,
  strict: 'ignore',
  trust: ctx => ctx.command === '\\htmlClass',
  output: 'html',
};

// Math segment → HTML. KaTeX when available, otherwise the old formatter.
function renderMath(source, styleAt) {
  if (typeof katex !== 'undefined') {
    try {
      return katex.renderToString('\\displaystyle ' + latexSource(source, styleAt), KATEX_OPTIONS);
    } catch {}
  }
  const cls = styleAt ? styleAt(0) : '';
  return `<span class="${cls}">${formatMath(source)}</span>`;
}

// ---------- Mixed lines: prose and math on one line ----------
// After a "/": "Jadi x = 4" -> "Jadi" as text, "x = 4" as math. $...$ always forces math.
// Prose words: 3+ letters that aren't math names (sqrt, sin, lim, int, ...). Everything else is math.
const MATH_WORDS = new Set(MATH_NAMES.map(w => w.toLowerCase()));
const LETTERS = 'A-Za-zÀ-ÖØ-öø-ÿ';
const TOKEN = new RegExp(`[${LETTERS}]+|\\s+|[.,;:!?]+(?=\\s|$)|[^${LETTERS}\\s.,;:!?]+|[.,;:!?]`, 'g');

const SHORT_WORDS = new Set([
  'di',
  'ke',
  'ya',
  'yg',
  'dg',
  'dr',
  'jd',
  'tp',
  'sj',
  'se',
  'si',
  'oh',
  'ok',
  'kl',
  'lg',
  'sm',
  'aja',
]);

function isProseWord(w) {
  return w.length >= 3 && !MATH_WORDS.has(w.toLowerCase());
}

// "/" switches formulas on for the rest of its row: "Jadi /x = 4" → "Jadi" is text, "x = 4" a formula.
// The slash itself is not drawn. Without one, a row is plain text ($...$ and real LaTeX still count).
// Inside a formula " /2" is a division; after a word or punctuation it starts another formula.
// → { from: where formulas start, marks: [index of each hidden slash] }
function formulaMarks(row) {
  const scan = row.replace(/\$[^$]*\$/g, m => '0'.repeat(m.length));
  const marks = [];
  let from = /\\[A-Za-z]/.test(row) ? 0 : Infinity;
  for (const m of scan.matchAll(/(?:^\s*\/(?=\s*[^\s\/])|(?<=\s)\/(?=[^\s\/]))/g)) {
    const at = m.index + m[0].length - 1,
      before = scan.slice(0, at).trimEnd();
    const word = new RegExp(`(?<![${LETTERS}])[${LETTERS}]+$`).exec(before)?.[0];
    if (
      from < Infinity &&
      before &&
      !/[.,;:!?]$/.test(before) &&
      !(word && (isProseWord(word) || SHORT_WORDS.has(word.toLowerCase())))
    )
      continue;
    marks.push(at);
    from = Math.min(from, at);
  }
  return { from, marks };
}
const ROWS = /(?:\$[^$]*\$|[^\n])+|\n/g; // a $...$ may run over several rows

// → [{ kind: 'text'|'math', start, end }] as offsets into source ($ signs and formula slashes are left out).
// everywhere = true looks for formulas without any slash (how notes were read before the slash existed).
function lineSegments(source, everywhere = false) {
  source = String(source);
  const out = [];
  const push = (kind, start, end) => {
    if (start >= end) return;
    const last = out[out.length - 1];
    if (last && last.kind === kind && last.end === start && !last.forced) last.end = end;
    else out.push({ kind, start, end });
  };
  for (const { 0: row, index } of source.matchAll(ROWS)) {
    if (row === '\n') {
      push('text', index, index + 1);
      continue;
    }
    const { from, marks } = everywhere ? { from: 0, marks: [] } : formulaMarks(row);
    const chars = row.split('');
    marks.forEach(k => {
      chars[k] = ' ';
    });
    rowSegments(
      chars.join(''),
      from,
      (kind, start, end) => {
        for (const k of marks)
          if (k >= start && k < end) {
            push(kind, index + start, index + k);
            start = k + 1;
          }
        push(kind, index + start, index + end);
      },
      (start, end) => out.push({ kind: 'math', start: index + start, end: index + end, forced: true }),
    );
  }
  return out.map(s => ({ kind: s.kind, start: s.start, end: s.end, text: source.slice(s.start, s.end) }));
}

function rowSegments(source, from, push, force) {
  let offset = 0;
  for (const part of source.split(/(\$[^$]*\$)/)) {
    const base = offset;
    offset += part.length;
    if (part.length >= 2 && part.startsWith('$') && part.endsWith('$')) {
      force(base + 1, base + part.length - 1);
      continue;
    }
    const tokens = [],
      tex = latexRanges(part);
    for (let m; (m = TOKEN.exec(part));)
      tokens.push({
        t: m[0],
        i: base + m.index,
        kind: tex.some(([a, b]) => m.index < b && m.index + m[0].length > a)
          ? 'math'
          : new RegExp(`^[${LETTERS}]+$`).test(m[0])
            ? isProseWord(m[0])
              ? 'text'
              : 'math'
            : /^(\s+|[.,;:!?]+)$/.test(m[0])
              ? 'sep'
              : 'math',
      });
    TOKEN.lastIndex = 0;
    // short Indonesian words (di, ke, yg, ...) next to prose are prose too, not variables
    tokens.forEach((tok, i) => {
      if (tok.kind !== 'math' || !SHORT_WORDS.has(tok.t.toLowerCase())) return;
      const near = [
        tokens
          .slice(0, i)
          .reverse()
          .find(x => x.kind !== 'sep'),
        tokens.slice(i + 1).find(x => x.kind !== 'sep'),
      ];
      if (near.some(x => x?.kind === 'text')) tok.kind = 'text';
    });
    // spaces / sentence punctuation join the text when they touch text, else stay with the math
    const anyText = tokens.some(x => x.kind === 'text');
    tokens.forEach((tok, i) => {
      if (tok.kind !== 'sep') return;
      const prev = tokens
        .slice(0, i)
        .reverse()
        .find(x => x.kind !== 'sep');
      const next = tokens.slice(i + 1).find(x => x.kind !== 'sep');
      // a sentence's closing punctuation belongs to the sentence
      tok.kind =
        prev?.kind === 'text' || next?.kind === 'text' || (!next && anyText) || (!prev && !next) ? 'text' : 'math';
    });
    tokens.forEach(tok => push(tok.i < from ? 'text' : tok.kind, tok.i, tok.i + tok.t.length));
  }
}

// ---------- Inline marks ----------
// **bold**  //italic//  __underline__  {red:colour}  {highlight-yellow:highlight}   (can be nested)
const INK_NAMES = {
  merah: 'red',
  biru: 'blue',
  hijau: 'green',
  oranye: 'orange',
  ungu: 'purple',
  red: 'red',
  blue: 'blue',
  green: 'green',
  orange: 'orange',
  purple: 'purple',
}; // written with these; the Indonesian ones are read too
const MARK_NAMES = {
  kuning: 'yellow',
  hijau: 'green',
  pink: 'pink',
  biru: 'blue',
  yellow: 'yellow',
  green: 'green',
  blue: 'blue',
};
const MARK_OPEN =
  /\*\*|(?<!:)\/\/|__|\{(merah|biru|hijau|oranye|ungu|stabilo-(?:kuning|hijau|pink|biru)|red|blue|green|orange|purple|highlight-(?:yellow|green|pink|blue)):/g;

// Runs of plain text with their style: { text, styles: 'biu' subset, ink, mark, src }.
// src = index of the run's first character in the source. Colour marks match braces, so they nest.
function styleRuns(source, ctx = { styles: '', ink: '', mark: '' }, base = 0) {
  source = String(source);
  const runs = [],
    re = new RegExp(MARK_OPEN.source, 'g');
  let pos = 0,
    textStart = 0;
  const flush = end => {
    if (end > textStart) runs.push({ text: source.slice(textStart, end), ...ctx, src: base + textStart });
  };
  while (pos < source.length) {
    re.lastIndex = pos;
    const m = re.exec(source);
    if (!m) break;
    const innerStart = m.index + m[0].length;
    let innerEnd = -1,
      closeLen = m[0].length;
    if (m[1]) {
      closeLen = 1;
      for (let k = innerStart, depth = 1; k < source.length; k++) {
        if (source[k] === '{') depth++;
        else if (source[k] === '}' && --depth === 0) {
          innerEnd = k;
          break;
        }
      }
    } else innerEnd = source.indexOf(m[0], innerStart + 1);
    if (innerEnd < 0) {
      pos = m.index + 1;
      continue;
    } // unmatched marker stays text
    flush(m.index);
    const next = { ...ctx };
    if (/^(stabilo|highlight)-/.test(m[1] || '')) next.mark = MARK_NAMES[m[1].split('-')[1]];
    else if (m[1]) next.ink = INK_NAMES[m[1]];
    else {
      const flag = { '**': 'b', '//': 'i', __: 'u' }[m[0]];
      if (!next.styles.includes(flag)) next.styles += flag;
    }
    runs.push(...styleRuns(source.slice(innerStart, innerEnd), next, base + innerStart));
    pos = textStart = innerEnd + closeLen;
  }
  flush(source.length);
  return runs;
}

// Source without style markers (for type detection and the AI).
function plainText(source) {
  return styleRuns(source)
    .map(r => r.text)
    .join('');
}

function runClasses(r) {
  return [...r.styles]
    .map(f => 'st-' + f)
    .concat(r.ink ? ['c-' + r.ink] : [], r.mark ? ['hl-' + r.mark] : [])
    .join(' ');
}

function renderLine(source) {
  const runs = styleRuns(source);
  const plain = runs.map(r => r.text).join('');
  // each string index of the plain text → its classes
  const byIndex = [];
  {
    let i = 0;
    for (const r of runs) {
      const c = runClasses(r);
      for (let k = 0; k < r.text.length; k++) byIndex[i++] = c;
    }
  }
  return lineSegments(plain)
    .map(s => {
      if (s.kind === 'math') {
        return `<span class="seg-math" data-start="${s.start}" data-end="${s.end}">${renderMath(s.text, i => byIndex[s.start + i] || '')}</span>`;
      }
      let html = '';
      for (let i = s.start; i < s.end;) {
        const c = byIndex[i] || '';
        let j = i;
        while (j < s.end && (byIndex[j] || '') === c) j++;
        html += `<span class="seg-text${c ? ' ' + c : ''}" data-start="${i}" data-end="${j}">${escapeHtml(plain.slice(i, j))}</span>`;
        i = j;
      }
      return html;
    })
    .join('');
}

// 'text' when the line has prose words, else 'math' (stored on blocks for the AI and old data).
function lineKind(source) {
  return lineSegments(plainText(source)).some(s => s.kind === 'text' && /\S/.test(s.text)) ? 'text' : 'math';
}
