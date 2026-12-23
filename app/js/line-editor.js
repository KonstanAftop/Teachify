// Writing: one line of text and formulas, the "/" menu and the live preview.

// alt: the Indonesian name, still understood
const templates = [
  { name: '/fraction', alt: 'pecahan', show: '(a)/(b)', value: '([a])/([b])', label: 'Fraction' },
  { name: '/root', alt: 'akar', show: 'sqrt(x)', value: 'sqrt([x])', label: 'Root' },
  { name: '/power', alt: 'pangkat', show: 'x^n', value: '[x]^[n]', label: 'Power' },
  {
    name: '/nth-root',
    alt: 'akar-n',
    show: 'root(n, x)',
    value: 'root([n], [x])',
    label: 'nth root',
    short: 'nth root',
  },
  { name: '/limit', show: 'lim(x->a) f(x)', value: 'lim([x]->[a]) [f(x)]', label: 'Limit' },
  { name: '/integral', show: 'int f(x) dx', value: 'int [f(x)] dx', label: 'Indefinite integral', short: 'Integral' },
  {
    name: '/definite-integral',
    alt: 'integral-tentu',
    show: 'int(a,b) f(x) dx',
    value: 'int([a],[b]) [f(x)] dx',
    label: 'Definite integral',
  },
  { name: '/derivative', alt: 'turunan', show: 'd/dx f(x)', value: 'd/dx ([f(x)])', label: 'Derivative' },
  { name: '/sigma', show: 'sum(i=1,n) a_i', value: 'sum([i]=[1],[n]) [a_i]', label: 'Sum', short: 'Sigma' },
  { name: '/log', show: 'log_b(x)', value: 'log_[b]([x])', label: 'Logarithm with base', short: 'Log' },
  { name: '/absolute', alt: 'mutlak', show: '|x|', value: '|[x]|', label: 'Absolute value', short: 'Absolute' },
  { name: '/linear', show: 'ax + b = c', value: '[a]x + [b] = [c]', label: 'Linear equation', short: 'Linear' },
  {
    name: '/second-derivative',
    alt: 'turunan-kedua',
    show: 'd^2y/dx^2',
    value: 'd^2[y]/dx^2',
    label: 'Second derivative',
    short: '2nd derivative',
  },
  {
    name: '/partial',
    alt: 'parsial',
    show: 'partial f/partial x',
    value: 'partial [f]/partial [x]',
    label: 'Partial derivative',
    short: 'Partial',
  },
  {
    name: '/matrix',
    alt: 'matriks',
    show: '[[a, b], [c, d]]',
    value: '[[[a], [b]], [[c], [d]]]',
    label: 'Matrix 2×2',
    short: 'Matrix',
  },
  { name: '/vector', alt: 'vektor', show: 'vec(AB)', value: 'vec([AB])', label: 'Vector' },
  {
    name: '/quadratic',
    alt: 'kuadrat',
    show: 'ax^2 + bx + c = 0',
    value: '[a]x^2 + [b]x + [c] = 0',
    label: 'Quadratic equation',
    short: 'Quadratic',
    wide: true,
  },
];
// [placeholder]: no nested brackets or commas, so [0, 1] and matrix rows are not placeholders
const PLACEHOLDER = /\[[^\[\],]+\]/;
function focusLine(id) {
  const input = document.getElementById('line-' + id);
  if (input) {
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
    input.scrollIntoView({ block: 'nearest' });
  }
}
// Shared popups for the line being written (fixed on screen, so they don't move the notes or
// shrink with the zoom): the formula menu and the live preview.
const slashMenu = $('slashMenu'),
  mathPreview = $('mathPreview');
let activeLine = null; // { input, place }
function placeUnder(el, anchor) {
  const r = anchor.getBoundingClientRect(),
    h = el.offsetHeight,
    w = el.offsetWidth;
  el.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
  el.style.top = (r.bottom + 6 + h > innerHeight - 8 && r.top - h - 6 > 8 ? r.top - h - 6 : r.bottom + 6) + 'px';
}
// Height in whole squares (the font paints a few px outside its rows, which scrollHeight counts).
function fitInput(input) {
  input.style.height = 'auto';
  input.style.height = Math.max(1, Math.round(input.scrollHeight / GRID)) * GRID + 'px';
}
// Worth previewing: anything that will look different from what is typed.
const needsPreview = source =>
  lineSegments(plainText(source)).some(
    s => s.kind === 'math' && /[\/^_\\*|\[]|->|[<>!]=|\+-|[A-Za-z]{3,}|\b(pi|ln)\b/.test(s.text),
  );

// One writing line: a textarea while editing, rendered text + math otherwise.
// "/" after a space (or at the start) starts a formula and opens the menu of ready-made ones.
function makeLine(block) {
  const wrap = document.createElement('div'),
    input = document.createElement('textarea'),
    output = document.createElement('div');
  wrap.className = 'line-wrap';
  if (block.color) wrap.dataset.color = block.color;
  if (block.highlight) wrap.classList.add('marked');
  input.className = 'line-input';
  input.id = 'line-' + block.id;
  input.rows = 1;
  input.value = block.content;
  const firstLine = state.blocks.find(b => String(b.group) === String(block.group)) === block;
  input.placeholder = firstLine ? 'Write, or / for a formula' : '';
  input.setAttribute('aria-label', 'Step');
  input.spellcheck = false;
  output.className = 'line-render';
  const mirror = document.createElement('div');
  mirror.className = 'line-mirror';
  mirror.setAttribute('aria-hidden', 'true');
  let choices = [],
    selected = 0,
    dismissed = false;
  let picked = false; // a tile is highlighted, so Enter takes it
  let filling = false; // a template was inserted and still has [blanks] to fill in

  const paint = () => {
    output.innerHTML = renderLine(input.value);
    output.hidden = !input.value;
    const marked = hasMarks(input.value);
    wrap.classList.toggle('mirrored', marked);
    mirror.hidden = !marked;
    if (marked) mirror.innerHTML = mirrorHtml(input.value) + '\u200b';
  };
  function resize() {
    fitInput(input);
    if (!mirror.hidden)
      Object.assign(mirror.style, {
        inset: 'auto',
        left: input.offsetLeft + 'px',
        top: input.offsetTop + 'px',
        width: input.clientWidth + 'px',
        height: input.offsetHeight + 'px',
      });
  }
  function update() {
    block.content = input.value;
    block.type = lineKind(input.value);
    paint();
    sizeTexts([block.group]);
    resize();
    preview();
    save('typing');
    requestAnimationFrame(checkBookOverflow);
  }
  // The result, live, under the line. Blanks of a template show as boxes; the current one is coloured.
  function preview() {
    const show = document.activeElement === input && slashMenu.hidden && needsPreview(input.value);
    mathPreview.hidden = !show;
    if (!show) return;
    let source = input.value;
    if (filling)
      source = source.replace(new RegExp(PLACEHOLDER.source, 'g'), (m, at) =>
        at < input.selectionEnd && at + m.length > input.selectionStart ? '■' : '□',
      );
    mathPreview.innerHTML = renderLine(source);
    placeUnder(mathPreview, wrap);
  }
  // "/que" right before the cursor, at the start of the line or after a space
  function slashQuery() {
    const before = input.value.slice(0, input.selectionStart);
    const m = /(^|\s)\/([a-z-]*)$/i.exec(before);
    return m ? { start: before.length - m[2].length - 1, query: m[2].toLowerCase() } : null;
  }
  function selectBlank(from) {
    const re = new RegExp(PLACEHOLDER.source, 'g');
    re.lastIndex = from;
    const m = re.exec(input.value);
    if (m) input.setSelectionRange(m.index, m.index + m[0].length);
    return !!m;
  }
  function choose(t) {
    const q = slashQuery();
    if (!q) return;
    const end = input.selectionEnd;
    input.focus();
    const inside = !formulaMarks(
      input.value.slice(input.value.lastIndexOf('\n', q.start - 1) + 1, q.start) + '/x',
    ).marks.includes(q.start - input.value.lastIndexOf('\n', q.start - 1) - 1);
    input.setRangeText((inside ? '' : '/') + t.value, q.start, end, 'end');
    closeMenu();
    filling = true;
    if (!selectBlank(q.start)) filling = false;
    update();
  }
  function closeMenu() {
    slashMenu.hidden = true;
    choices = [];
  }
  function showMenu(moved = false) {
    const q = dismissed ? null : slashQuery();
    choices = q
      ? templates.filter(
          t =>
            t.name.slice(1).startsWith(q.query) ||
            t.alt?.startsWith(q.query) ||
            t.label
              .toLowerCase()
              .split(' ')
              .some(w => w.startsWith(q.query)),
        )
      : [];
    // "/a" is more likely the letter a than a template: Enter then just ends the line
    if (q && !moved) picked = !q.query || q.query.length > 2;
    if (selected >= choices.length) selected = 0;
    slashMenu.hidden = !choices.length;
    slashMenu.replaceChildren();
    choices.forEach((t, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.tabIndex = -1;
      button.setAttribute('role', 'option');
      button.setAttribute('aria-selected', String(picked && i === selected));
      button.innerHTML = `<span class="tpl">${t.html || (t.html = renderMath(t.show))}</span><span>${t.short || t.label}</span>`;
      button.title = t.label;
      if (t.wide) button.className = 'wide';
      button.onpointerdown = button.onmousedown = e => e.preventDefault();
      button.onclick = () => choose(t);
      slashMenu.append(button);
    });
    if (choices.length) {
      placeUnder(slashMenu, wrap);
      slashMenu.children[selected].scrollIntoView({ block: 'nearest' });
    }
    preview();
  }
  const api = {
    input,
    place: () => {
      if (!slashMenu.hidden) placeUnder(slashMenu, wrap);
      if (!mathPreview.hidden) placeUnder(mathPreview, wrap);
    },
  };

  input.oninput = () => {
    dismissed = false;
    selected = 0;
    update();
    showMenu();
  };
  input.onfocus = () => {
    activeLine = api;
    wrap.classList.add('editing');
    selectObject(block.group);
    rememberWriting(input, block);
    sizeTexts([block.group]);
    resize();
    preview();
  };
  input.onblur = () => {
    rememberWriting(input, block);
    wrap.classList.remove('editing');
    if (activeLine === api) {
      activeLine = null;
      closeMenu();
      mathPreview.hidden = true;
    }
    filling = false;
    if (wrap.isConnected) sizeTexts([block.group]);
    snapLines(wrap);
  };
  input.onkeydown = e => {
    if (e.isComposing) return;
    if (!slashMenu.hidden && choices.length) {
      const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 4, ArrowUp: -4 }[e.key]; // tiles, four across
      if (step && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        if (!picked) {
          picked = true;
          showMenu(true);
          return;
        }
        const n = choices.length,
          to = selected + step;
        if (Math.abs(step) === 1) selected = (to + n) % n;
        else if (to >= 0 && to < n) selected = to;
        else if (step > 0 && Math.floor(selected / 4) < Math.floor((n - 1) / 4)) selected = n - 1;
        showMenu(true);
        return;
      }
      if ((e.key === 'Enter' && !e.shiftKey && picked) || e.key === 'Tab') {
        e.preventDefault();
        choose(choices[selected]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        dismissed = true;
        closeMenu();
        preview();
        return;
      }
    }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey) {
      const mark = { b: '**', i: '//', u: '__' }[e.key.toLowerCase()];
      if (mark) {
        e.preventDefault();
        applyStyle(mark);
        return;
      }
    }
    // Tab or Enter: on to the next blank of the template
    if (e.key === 'Tab' && !e.shiftKey && (selectBlank(input.selectionEnd) || selectBlank(0))) {
      e.preventDefault();
      preview();
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (filling && selectBlank(input.selectionEnd)) {
        preview();
        return;
      }
      filling = false;
      insertBookLine('math', block.id);
      return;
    }
    if (
      (e.key === 'ArrowUp' && input.selectionStart === 0) ||
      (e.key === 'ArrowDown' && input.selectionStart === input.value.length)
    ) {
      const all = [...input.closest('.book-object').querySelectorAll('.line-input')],
        i = all.indexOf(input),
        next = all[i + (e.key === 'ArrowUp' ? -1 : 1)];
      if (next) {
        e.preventDefault();
        next.focus();
        next.setSelectionRange(next.value.length, next.value.length);
      }
    }
    if (e.key === 'Backspace' && !input.value) {
      const index = state.blocks.indexOf(block),
        prev = state.blocks[index - 1];
      if (prev && prev.group === block.group && ['math', 'text'].includes(prev.type)) {
        e.preventDefault();
        state.blocks.splice(index, 1);
        save();
        render();
        focusLine(prev.id);
      }
    }
  };
  input.addEventListener('keyup', e => {
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) showMenu(picked);
  });
  // LaTeX copied from elsewhere: \( \), \[ \] and $$ $$ become the $ $ used here
  input.addEventListener('paste', e => {
    const text = e.clipboardData.getData('text/plain');
    const clean = text.replace(
      /\\\(\s*([\s\S]*?)\s*\\\)|\\\[\s*([\s\S]*?)\s*\\\]|\$\$\s*([\s\S]*?)\s*\$\$/g,
      (m, a, b, c) => '$' + (a ?? b ?? c).replace(/\s*\n\s*/g, ' ') + '$',
    );
    if (clean === text) return;
    e.preventDefault();
    input.setRangeText(clean, input.selectionStart, input.selectionEnd, 'end');
    input.dispatchEvent(new Event('input'));
  });
  // Click on rendered text: edit with the caret at the clicked spot. A drag-selection stays a selection.
  output.onclick = () => {
    const sel = document.getSelection();
    if (!sel.isCollapsed && output.contains(sel.anchorNode)) return;
    const plainAt = renderedOffset(output, sel.anchorNode, sel.anchorOffset);
    input.focus();
    const at = plainAt == null ? input.value.length : sourceOffset(input.value, plainAt);
    input.setSelectionRange(at, at);
  };
  input.addEventListener('scroll', () => {
    mirror.scrollTop = input.scrollTop;
  });
  wrap.append(mirror, input, output);
  paint();
  requestAnimationFrame(resize);
  return wrap;
}
$('viewport').addEventListener('scroll', () => activeLine?.place());
