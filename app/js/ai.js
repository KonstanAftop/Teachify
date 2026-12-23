// ---------- AI: tidy / finish a box (via serve.py → Claude) ----------
const aiBusy = new Set();

// Busy boxes are locked so typing can't race with the AI result.
function paintAiBusy() {
  document.querySelectorAll('.book-object').forEach(el => {
    const busy = aiBusy.has(el.dataset.group);
    el.classList.toggle('ai-busy', busy);
    el.querySelectorAll('textarea').forEach(t => {
      t.readOnly = busy;
    });
  });
}

async function runAi(group) {
  group = String(group);
  if (aiBusy.has(group)) return;
  const steps = state.blocks
    .filter(b => String(b.group) === group && isWriting(b) && b.content.trim())
    .map(b => ({ type: b.type, content: removeSlashes(b.content) }));
  if (!steps.length) {
    $('status').textContent = 'There is no text yet.';
    return;
  }
  aiBusy.add(group);
  paintAiBusy();
  $('status').textContent = 'The AI is tidying up.';
  try {
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'tidy', title: state.title, steps }),
    });
    let data = null;
    try {
      data = await res.json();
    } catch {}
    if (!res.ok || !Array.isArray(data?.steps)) {
      throw new Error(
        data?.error ||
          (res.status === 404 || res.status === 501 ? 'Run serve.py to use the AI.' : 'The AI did not respond.'),
      );
    }
    applyAiSteps(group, data.steps);
    notifyUndo(data.note || 'Tidied up.');
  } catch (err) {
    $('status').textContent = err instanceof TypeError ? 'The Teachify server is not responding.' : err.message;
  } finally {
    aiBusy.delete(group);
    paintAiBusy();
  }
}

// Replace the box's steps with the AI's steps, in place (one undo step).
function applyAiSteps(group, steps) {
  const doc = Object.values(state.docs).find(d => d.layouts?.[group]);
  if (!doc) throw new Error('This text was deleted.');
  const old = doc.blocks.filter(b => String(b.group) === group);
  const colors = new Set(old.filter(isWriting).map(b => b.color || ''));
  const color = colors.size === 1 ? [...colors][0] : ''; // keep the box colour if it had one
  const fresh = steps
    .filter(s => ['math', 'text'].includes(s?.type) && typeof s.content === 'string' && s.content.trim())
    .map(s => ({ id: uid(), type: s.type, content: addSlashes(s.content.trim()), group, ...(color ? { color } : {}) }));
  if (!fresh.length) throw new Error('The AI gave no result.');
  const at = old.length
    ? doc.blocks.slice(0, doc.blocks.indexOf(old[0])).filter(b => String(b.group) !== group).length
    : doc.blocks.length;
  doc.blocks = doc.blocks.filter(b => String(b.group) !== group);
  doc.blocks.splice(at, 0, ...fresh);
  save();
  render();
}
