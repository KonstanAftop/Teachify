// ---------- Right-click menu ----------
const ctxMenu = document.getElementById('ctxMenu');
let ctxTarget = null,
  ctxLine = null;

function closeCtx() {
  ctxMenu.hidden = true;
  ctxTarget = null;
  ctxLine = null;
}

function ctxButton(cls, html, title, action, disabled = false) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.innerHTML = html;
  b.title = title;
  b.setAttribute('aria-label', title);
  b.setAttribute('role', 'menuitem');
  b.disabled = disabled;
  b.onpointerdown = b.onmousedown = e => e.preventDefault(); // keep focus and selection
  b.onclick = () => {
    const t = ctxTarget,
      line = ctxLine;
    closeCtx();
    action(t, line);
  };
  return b;
}

// Without a selection, the menu acts on the whole line under the cursor.
function wholeLineTarget(line) {
  if (!line) return null;
  const block = state.blocks.find(b => 'line-' + b.id === line.id);
  if (!block) return null;
  if (document.activeElement === line)
    return { kind: 'input', input: line, from: 0, to: styledModel(line.value).plain.length };
  return { kind: 'dom', lines: [{ block, from: 0, to: styledModel(block.content).plain.length }] };
}

// Every writing step of a box, as a target for colours and styles.
function wholeBoxTarget(group) {
  const lines = state.blocks
    .filter(b => String(b.group) === String(group) && isWriting(b) && b.content)
    .map(block => ({ block, from: 0, to: styledModel(block.content).plain.length }));
  return lines.length ? { kind: 'dom', lines } : null;
}

function openCtx(x, y, target, line, group = null) {
  ctxTarget = target || (line ? wholeLineTarget(line) : group != null ? wholeBoxTarget(group) : null);
  ctxLine = line;
  ctxMenu.replaceChildren();
  const row = () => {
    const d = document.createElement('div');
    d.className = 'ctx-row';
    ctxMenu.append(d);
    return d;
  };
  const rule = () => {
    if (ctxMenu.lastChild && ctxMenu.lastChild.tagName !== 'HR') ctxMenu.append(document.createElement('hr'));
  };

  if (ctxTarget) {
    const inks = row();
    for (const [ink, name] of INKS) {
      const b = ctxButton('ctx-swatch', '', ink ? name : 'Default colour', t => {
        rangeInk(ink, t);
      });
      b.style.setProperty('--sw', ink ? `var(--ink-${ink})` : 'var(--fg)');
      inks.append(b);
    }
    const hls = row();
    for (const [hl, name] of HIGHLIGHTS) {
      const b = ctxButton('ctx-hl', '', 'Highlighter ' + name.toLowerCase(), t => {
        rangeMark(hl, t);
      });
      b.dataset.hl = hl;
      hls.append(b);
    }
    hls.append(
      ctxButton('ctx-hl ctx-none', '', 'Remove highlight', t => {
        applyToRange(t, a => {
          a.mark = '';
          return a;
        });
      }),
    );
    row().append(
      ctxButton('ctx-style st-b', 'B', 'Bold (Ctrl+B)', t => {
        rangeStyle('b', t);
      }),
      ctxButton('ctx-style st-i', 'I', 'Italic (Ctrl+I)', t => {
        rangeStyle('i', t);
      }),
      ctxButton('ctx-style st-u', 'U', 'Underline (Ctrl+U)', t => {
        rangeStyle('u', t);
      }),
    );
  }

  const inInput = target?.kind === 'input' || (line && document.activeElement === line);
  if (target || inInput) rule();
  if (target)
    ctxMenu.append(
      ctxButton('ctx-item', 'Copy', 'Copy (Ctrl+C)', t => copyTarget(t, false)),
      ctxButton('ctx-item', 'Cut', 'Cut (Ctrl+X)', t => copyTarget(t, true)),
    );
  if (inInput) ctxMenu.append(ctxButton('ctx-item', 'Paste', 'Paste (Ctrl+V)', (t, l) => pasteInto(l)));

  if (group != null && !target) {
    rule();
    if (state.blocks.some(b => String(b.group) === String(group) && isWriting(b)))
      ctxMenu.append(ctxButton('ctx-item', 'Tidy up with AI', 'Tidy up and add explanations', () => runAi(group)));
    const l = state.layouts[group];
    if (!isBoard() && l && state.pages > 1) {
      const pages = document.createElement('select');
      pages.className = 'ctx-page';
      pages.setAttribute('aria-label', 'Move to page');
      for (let n = 0; n < state.pages; n++) pages.add(new Option('Page ' + (n + 1), n, false, n === l.page));
      pages.onchange = () => {
        l.page = activePage = Number(pages.value);
        closeCtx();
        save();
        render();
        document.getElementById('object-' + group)?.scrollIntoView({ block: 'nearest' });
      };
      ctxMenu.append(pages);
    }
    ctxMenu.append(ctxButton('ctx-item ctx-danger', 'Delete', 'Delete', () => deleteGroup(group)));
  }
  if (!ctxMenu.childElementCount) {
    closeCtx();
    return;
  }
  ctxMenu.hidden = false;
  const r = ctxMenu.getBoundingClientRect();
  ctxMenu.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + 'px';
  ctxMenu.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + 'px';
}

async function copyTarget(t, cut) {
  if (!t) return;
  let text;
  if (t.kind === 'input') {
    const { input } = t,
      s = input.selectionStart,
      e = input.selectionEnd;
    text = input.value.slice(s, e);
    if (cut) {
      input.setRangeText('', s, e, 'start');
      input.dispatchEvent(new Event('input'));
    }
  } else {
    text = selectedPlain(t.lines);
    if (cut) {
      const keep = [...selection];
      for (const { block, from, to } of t.lines) {
        block.content = removePlainRange(block.content, from, to);
        block.type = lineKind(block.content);
      }
      save();
      render();
      selection = new Set(keep);
      paintSelection();
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    $('status').textContent = cut ? 'Cut.' : 'Copied.';
  } catch {
    $('status').textContent = cut ? 'Press Ctrl+X to cut.' : 'Press Ctrl+C to copy.';
  }
}

async function pasteInto(line) {
  if (!line) return;
  try {
    const text = await navigator.clipboard.readText();
    line.focus();
    line.setRangeText(text.replace(/\r?\n/g, ' '), line.selectionStart, line.selectionEnd, 'end');
    line.dispatchEvent(new Event('input'));
  } catch {
    $('status').textContent = 'Press Ctrl+V to paste.';
  }
}

document.addEventListener('contextmenu', e => {
  if (e.shiftKey || document.querySelector('dialog[open]')) {
    closeCtx();
    return;
  }
  const wrap = e.target.closest?.('#surface .line-wrap');
  const target = rangeTarget();
  const box = e.target.closest?.('.book-object');
  if (!box && !target) {
    closeCtx();
    return;
  }
  e.preventDefault();
  // text selected with Esc: the menu is for all of it, not for the line under the mouse
  const whole = box && selection.has(box.dataset.group) && !box.querySelector('.editing');
  openCtx(
    e.clientX,
    e.clientY,
    target,
    (!whole && wrap?.querySelector('.line-input')) || null,
    box?.dataset.group ?? null,
  );
});
document.addEventListener(
  'pointerdown',
  e => {
    if (!ctxMenu.hidden && !ctxMenu.contains(e.target)) closeCtx();
  },
  true,
);
document.addEventListener(
  'keydown',
  e => {
    if (e.key === 'Escape' && !ctxMenu.hidden) {
      e.stopPropagation();
      closeCtx();
    }
  },
  true,
);
document.getElementById('viewport').addEventListener('scroll', closeCtx);
window.addEventListener('blur', closeCtx);
