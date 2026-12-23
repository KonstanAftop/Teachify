// Colour, highlighter, bold, italic and underline: on whole lines and boxes, or on selected text.

// ---------- Ink colour + highlighter ----------
// Applies to the step being written, or to every step in the given/selected box.
const inkColors = ['red', 'blue', 'green', 'orange', 'purple'];
const isWriting = b => ['math', 'text'].includes(b.type);

function focusedBlock() {
  const el = document.activeElement;
  if (!el?.classList?.contains('line-input')) return null;
  return state.blocks.find(b => 'line-' + b.id === el.id) || null;
}

function inkTargets(group) {
  const f = focusedBlock();
  if (group == null && f) return [f];
  if (group != null && f && String(f.group) === String(group)) return [f];
  const groups = group != null ? [String(group)] : selectedGroups();
  return state.blocks.filter(b => groups.includes(String(b.group)) && isWriting(b));
}

function paintLine(b) {
  const wrap = document.getElementById('line-' + b.id)?.closest('.line-wrap');
  if (!wrap) return;
  if (b.color) wrap.dataset.color = b.color;
  else delete wrap.dataset.color;
  wrap.classList.toggle('marked', !!b.highlight);
}

function applyInk(change, group) {
  const blocks = inkTargets(group);
  if (!blocks.length) {
    $('status').textContent = 'Select some text first.';
    return;
  }
  blocks.forEach(b => {
    change(b);
    paintLine(b);
  });
  save();
}

function wholeInk(color, group) {
  applyInk(b => {
    if (color) b.color = color;
    else delete b.color;
  }, group);
}

function wholeMark(group) {
  const on = !inkTargets(group).every(b => b.highlight);
  applyInk(b => {
    if (on) b.highlight = true;
    else delete b.highlight;
  }, group);
}

document.addEventListener(
  'keydown',
  e => {
    if (!e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]')) return;
    const digit = /^(?:Digit|Numpad)([0-5])$/.exec(e.code);
    if (digit) {
      e.preventDefault();
      setInk(digit[1] === '0' ? null : inkColors[digit[1] - 1]);
      return;
    }
    if (e.code === 'KeyH') {
      e.preventDefault();
      toggleMark();
    }
  },
  true,
);

// ---------- Text styles: **bold**, //italic//, __underline__ ----------
// While writing: wraps the selection (or toggles it off); with no selection, starts/ends a styled
// run at the cursor like a word processor. With a box selected: styles / unstyles whole lines.
function toggleWrap(text, start, end, mark) {
  const n = mark.length,
    sel = text.slice(start, end);
  if (text.slice(start - n, start) === mark && text.slice(end, end + n) === mark)
    return { text: text.slice(0, start - n) + sel + text.slice(end + n), start: start - n, end: end - n };
  if (sel.length >= 2 * n && sel.startsWith(mark) && sel.endsWith(mark)) {
    const inner = sel.slice(n, -n);
    return { text: text.slice(0, start) + inner + text.slice(end), start, end: start + inner.length };
  }
  return { text: text.slice(0, start) + mark + sel + mark + text.slice(end), start: start + n, end: end + n };
}

function wholeStyle(mark, group) {
  const input = document.activeElement;
  const inBox =
    input?.classList?.contains('line-input') &&
    (group == null || input.closest('.book-object')?.dataset.group === String(group));
  if (inBox) {
    const { value } = input,
      s = input.selectionStart,
      e = input.selectionEnd,
      n = mark.length;
    let r;
    if (s !== e) r = toggleWrap(value, s, e, mark);
    else if (value.slice(s - n, s) === mark && value.slice(s, s + n) === mark)
      // empty pair: remove it
      r = { text: value.slice(0, s - n) + value.slice(s + n), start: s - n, end: s - n };
    else if (value.slice(s, s + n) === mark)
      // right before a closing marker: step out of the run
      r = { text: value, start: s + n, end: s + n };
    else r = { text: value.slice(0, s) + mark + mark + value.slice(s), start: s + n, end: s + n };
    input.value = r.text;
    input.setSelectionRange(r.start, r.end);
    input.dispatchEvent(new Event('input'));
    return;
  }
  const groups = group != null ? [String(group)] : selectedGroups();
  const lines = state.blocks.filter(b => groups.includes(String(b.group)) && isWriting(b) && b.content.trim());
  if (!lines.length) {
    $('status').textContent = 'Select some text first.';
    return;
  }
  const cls = { '**': 'b', '//': 'i', __: 'u' }[mark];
  const pair = { '**': /\*\*(.+?)\*\*/g, '//': /(?<!:)\/\/(.+?)\/\//g, __: /__(.+?)__/g }[mark];
  const fully = b => styleRuns(b.content).every(r => r.styles.includes(cls) || !r.text.trim());
  const off = lines.every(fully); // all styled already → remove; otherwise style every line fully
  for (const b of lines) {
    const bare = b.content.replace(pair, '$1');
    b.content = off ? bare : mark + bare + mark;
  }
  const keep = [...selection];
  save();
  render();
  selection = new Set(keep);
  paintSelection();
}

document.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || typingTarget(e.target) || !selection.size) return;
  const mark = { b: '**', i: '//', u: '__' }[e.key.toLowerCase()];
  if (mark) {
    e.preventDefault();
    applyStyle(mark);
  }
});

// ---------- On the selected part of the text (the model is in inline-marks.js) ----------

// Lines touched by the current DOM selection, with plain ranges: [{ block, from, to }]
function domSelectionLines() {
  const sel = document.getSelection();
  if (!sel.rangeCount || sel.isCollapsed) return [];
  const range = sel.getRangeAt(0),
    out = [];
  document.querySelectorAll('#surface .line-wrap').forEach(wrap => {
    const output = wrap.querySelector('.line-render'),
      input = wrap.querySelector('.line-input');
    if (!output || output.hidden || !range.intersectsNode(output)) return;
    const block = state.blocks.find(b => 'line-' + b.id === input.id);
    if (!block) return;
    const len = styledModel(block.content).plain.length;
    let from = 0,
      to = len;
    if (output.contains(range.startContainer))
      from = renderedOffset(output, range.startContainer, range.startOffset) ?? 0;
    if (output.contains(range.endContainer))
      to = renderedOffset(output, range.endContainer, range.endOffset, true) ?? len;
    // a formula partly selected at a boundary counts whole: expand start/end over math segments
    if (from < to) out.push({ block, from, to });
  });
  return out;
}

// What a colour / format action applies to right now:
// a selection in the line being written, or a selection over rendered lines, or nothing.
function rangeTarget() {
  const input = document.activeElement;
  if (input?.classList?.contains('line-input') && input.selectionStart !== input.selectionEnd) {
    const v = input.value;
    return { kind: 'input', input, from: plainOffset(v, input.selectionStart), to: plainOffset(v, input.selectionEnd) };
  }
  const lines = domSelectionLines();
  return lines.length ? { kind: 'dom', lines } : null;
}

// Apply change(attr) to the target. Returns true when something was changed.
function applyToRange(target, change) {
  if (!target) return false;
  if (target.kind === 'input') {
    const { input, from, to } = target;
    const block = state.blocks.find(b => 'line-' + b.id === input.id);
    if (!block) return false;
    const next = restyle(input.value, from, to, change);
    lastTyping = 0;
    input.value = next;
    input.dispatchEvent(new Event('input'));
    lastTyping = 0;
    input.setSelectionRange(sourceOffset(next, from), plainEndSource(next, to));
    return true;
  }
  const keep = [...selection];
  for (const { block, from, to } of target.lines) {
    block.content = restyle(block.content, from, to, change);
    block.type = lineKind(block.content);
  }
  save();
  render();
  selection = new Set(keep);
  paintSelection();
  return true;
}

// source index just after plain char (to - 1)
function plainEndSource(source, to) {
  const m = styledModel(source);
  return to <= 0 ? 0 : (m.src[to - 1] ?? source.length - 1) + 1;
}

// Range-aware versions used by the toolbar, shortcuts and the menu.
function rangeInk(ink, target = rangeTarget()) {
  return applyToRange(target, a => {
    a.ink = ink || '';
    return a;
  });
}
function rangeMark(mark, target = rangeTarget()) {
  if (!target) return false;
  // toggle: if every selected char already has this highlight, remove it
  if (mark && allHave(target, a => a.mark === mark)) mark = '';
  return applyToRange(target, a => {
    a.mark = mark || '';
    return a;
  });
}
function rangeStyle(flag, target = rangeTarget()) {
  if (!target) return false;
  const on = !allHave(target, a => a.styles.includes(flag));
  return applyToRange(target, a => {
    a.styles = on ? (a.styles.includes(flag) ? a.styles : a.styles + flag) : a.styles.replace(flag, '');
    return a;
  });
}
function allHave(target, test) {
  const lines =
    target.kind === 'input'
      ? [{ content: target.input.value, from: target.from, to: target.to }]
      : target.lines.map(l => ({ content: l.block.content, from: l.from, to: l.to }));
  return lines.every(l => styledModel(l.content).attrs.slice(l.from, l.to).every(test));
}

// Toolbar swatches / Stabilo / B I U and Alt+Shift shortcuts: with a text selection they
// act on the selection only; without one they keep the old whole-line / whole-box behaviour.
function setInk(color, group) {
  if (!rangeInk(color || '')) wholeInk(color, group);
}
function toggleMark(group) {
  if (!rangeMark('yellow')) wholeMark(group);
}
function applyStyle(mark, group) {
  const flag = { '**': 'b', '//': 'i', __: 'u' }[mark];
  const t = rangeTarget();
  if (t && t.kind === 'dom' && rangeStyle(flag, t)) return;
  wholeStyle(mark, group);
}

// Copying rendered text copies the text, not the selected box.
document.addEventListener(
  'copy',
  e => {
    const sel = document.getSelection();
    if (sel.isCollapsed || typingTarget(e.target)) return;
    const lines = domSelectionLines();
    if (!lines.length) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    e.clipboardData.setData('text/plain', selectedPlain(lines));
  },
  true,
);

function selectedPlain(lines) {
  return lines.map(({ block, from, to }) => styledModel(block.content).plain.slice(from, to)).join('\n');
}
