// Notes: every note is a folder on this computer, written by serve.py (see its header).
// The open note is also in localStorage, as before; that copy is what a reload shows first and what
// keeps the writing safe while the server is off. `link` says how that copy relates to the folder.
//   state.id   which note the copy is (stays with the content, so undo and other tabs can't mix notes up)
//   link       { id, rev: last version known in the folder, dirty: changed since, pdf: the PDF still has to go }
const LINK = 'teachify-note';
let link = (() => {
  try {
    return JSON.parse(localStorage.getItem(LINK)) || {};
  } catch {
    return {};
  }
})();
const notes = {
  on: false,
  list: [],
  trash: [],
  inTrash: false,
  query: '',
  menu: null,
  naming: null,
  stored: new Set(),
  timer: 0,
  retry: 0,
  warned: false,
  opening: false,
};
const notesPanel = $('notesPanel');

function setLink(change) {
  link = { ...link, ...change };
  try {
    localStorage.setItem(LINK, JSON.stringify(link));
  } catch {}
}
addEventListener('storage', e => {
  if (e.key === LINK && e.newValue)
    try {
      link = JSON.parse(e.newValue);
    } catch {}
});

// ---------- Talking to the folder ----------
class NoteFault extends Error {
  constructor(status, data) {
    super(data?.error || '');
    this.status = status;
    this.data = data;
  }
}
async function api(path, method = 'GET', body = null) {
  const raw = body instanceof Blob;
  const res = await fetch('/api/notes' + path, {
    method,
    cache: 'no-store',
    headers: {
      ...(method === 'GET' ? {} : { 'X-Teachify': '1' }),
      ...(body && !raw ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body && !raw ? JSON.stringify(body) : body,
  });
  if (res.headers.get('Content-Type')?.startsWith('application/octet-stream')) return res.blob();
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new NoteFault(data ? res.status : 0, data);
  return data;
}

// ---------- Saving ----------
// Called by save(). Goes to the folder shortly after the last change.
function noteChanged() {
  if (!state.id) return;
  if (!link.dirty || link.id !== state.id)
    setLink({ dirty: true, ...(link.id === state.id ? {} : { id: state.id, rev: 0 }) });
  schedulePush(700);
}
function schedulePush(wait) {
  if (!notes.on) return;
  clearTimeout(notes.timer);
  notes.timer = setTimeout(pushNote, wait);
}

const TYPES = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
  'image/avif': 'avif',
  'image/bmp': 'bmp',
};
const imageFileName = (id, type) => id.slice(4) + '.' + (TYPES[type] || 'bin');
const inOneTab = work => (navigator.locks ? navigator.locks.request('teachify-notes', work) : work());

// → true when the folder has everything.
async function pushNote() {
  clearTimeout(notes.timer);
  if (!notes.on) return false;
  try {
    await inOneTab(async () => {
      try {
        link = JSON.parse(localStorage.getItem(LINK)) || link;
      } catch {}
      if (link.id !== state.id) return;
      while (link.dirty) await pushOnce();
      if (link.pdf) {
        const file = await fileStore('readonly', s => s.get(PDF_FILE));
        if (file) await api('/' + state.id + '/pdf', 'PUT', file);
        setLink({ pdf: false });
      }
    });
  } catch (err) {
    if (err instanceof NoteFault && (err.status === 409 || err.status === 410)) {
      if (!(await alreadyThere())) keepAsCopy();
      return pushNote();
    }
    clearTimeout(notes.retry);
    notes.retry = setTimeout(pushNote, 5000);
    if (!notes.warned) {
      notes.warned = true;
      $('status').textContent = localFull
        ? 'Not saved, the notes folder is not reachable.'
        : err instanceof NoteFault && err.message
          ? err.message
          : 'Notes folder not reachable, changes stay in this browser for now.';
    }
    return false;
  }
  if (notes.warned) {
    notes.warned = false;
    $('status').textContent = 'Everything is in the notes folder again.';
  }
  if (!notesPanel.hidden) refreshNotes();
  return true;
}

async function pushOnce() {
  const id = state.id,
    text = JSON.stringify(state),
    sent = JSON.parse(text);
  if (notes.stored.of !== id) {
    notes.stored = new Set();
    notes.stored.of = id;
  }
  const pictures = new Set(
    allBlocks(sent)
      .filter(isStoredImage)
      .map(b => b.content),
  );
  notes.sent = text;
  if (!link.rev && pictures.size)
    setLink({ rev: (await api('/' + id, 'PUT', { title: sent.title, state: sent, base: 0 })).rev }); // makes the folder
  // pictures first, so the note never mentions one the folder doesn't have
  for (const img of pictures) {
    if (notes.stored.has(img)) continue;
    const f = await fileStore('readonly', s => s.get(img));
    if (f) await api('/' + id + '/images/' + imageFileName(img, f.blob.type), 'PUT', f.blob);
    notes.stored.add(img);
  }
  const meta = await api('/' + id, 'PUT', { title: sent.title, state: sent, base: link.rev || 0 });
  if (state.id !== id) return;
  setLink({ id, rev: meta.rev, dirty: JSON.stringify(state) !== text });
}

// The server saved the last attempt but its answer got lost (it was being restarted): no conflict.
async function alreadyThere() {
  try {
    const note = await api('/' + state.id);
    if (JSON.stringify(note.state.docs) !== JSON.stringify(JSON.parse(notes.sent).docs)) return false;
    setLink({ rev: note.rev });
    return true;
  } catch {
    return false;
  }
}

// The folder has a newer version (another browser or computer), or the note was deleted there:
// nothing is overwritten, what is on screen goes on as a note of its own.
function keepAsCopy() {
  state.id = crypto.randomUUID();
  state.title = (state.title || 'Untitled') + ' copy';
  history = [];
  future = [];
  lastSnapshot = null;
  setLink({ id: state.id, rev: 0, dirty: true, pdf: !!problem.doc });
  save();
  $('title').value = state.title;
  $('status').textContent = 'This note changed somewhere else, so yours is now a copy.';
}

// ---------- Opening ----------
function showNote(next, info) {
  if (activeLine) activeLine.input.blur();
  closeMenus();
  hideToast();
  state = hydrate(next);
  history = [];
  future = [];
  lastSnapshot = null;
  lastTyping = 0;
  lastWriting = null;
  activePage = 0;
  userZoom = false;
  clearSelection();
  try {
    savedText = JSON.stringify(state);
    localStorage.setItem(STORAGE_KEY, savedText);
    localFull = false;
  } catch {
    localFull = true;
  }
  setLink({ pdf: false, ...info, id: state.id });
  render();
  if (lastSnapshot === null) lastSnapshot = JSON.stringify(state);
  $('viewport').scrollTo(0, 0);
  loadImages();
}

async function openNote(id, { keepPage = false } = {}) {
  if (notes.opening) return false;
  notes.opening = true;
  try {
    if (!(await pushNote())) {
      $('status').textContent = 'Notes folder not reachable, this note stays open.';
      return false;
    }
    const note = await api('/' + id),
      page = activePage;
    if (link.dirty && !(await pushNote())) return false; // something was written meanwhile
    showNote({ ...note.state, id: note.id, title: note.title }, { rev: note.rev, dirty: false });
    if (keepPage) goToPage(Math.min(page, state.pages - 1));
    else await showNotePdf(note.pdf);
    return true;
  } catch (err) {
    $('status').textContent = err instanceof NoteFault && err.message ? err.message : 'This note could not be opened.';
    return false;
  } finally {
    notes.opening = false;
  }
}

// The problem PDF belongs to the note.
async function showNotePdf(has) {
  const open = problem.open,
    id = state.id;
  if (!has) {
    closePdf();
    await fileStore('readwrite', s => s.delete(PDF_FILE));
    return;
  }
  try {
    const file = new Blob([await api('/' + id + '/pdf')], { type: 'application/pdf' });
    if (state.id !== id) return;
    await fileStore('readwrite', s => s.put(file, PDF_FILE));
    Object.assign(problem, { page: 0, at: 0, scale: 1, open: false });
    if (await showPdf(file)) showProblem(open);
  } catch {
    closePdf();
    $('status').textContent = "This note's PDF can't be opened.";
  }
}
function pdfChanged() {
  if (state.id) {
    setLink({ pdf: true });
    schedulePush(0);
  }
}

// Pictures of a note that this browser has not stored yet.
async function fetchNoteImage(img) {
  if (!notes.on || !state.id) return null;
  const files =
    notes.files?.id === state.id
      ? notes.files.names
      : (notes.files = { id: state.id, names: (await api('/' + state.id)).images }).names;
  const name = files.find(n => n.startsWith(img.slice(4) + '.'));
  if (!name) return null;
  const ext = name.split('.').pop(),
    type = Object.keys(TYPES).find(t => TYPES[t] === ext) || '';
  const blob = new Blob([await api('/' + state.id + '/images/' + name)], { type });
  await fileStore('readwrite', s => s.put({ blob, at: Date.now() }, img));
  return { blob };
}

const blankNote = () => {
  const b = state.docs.book;
  return {
    id: crypto.randomUUID(),
    title: 'Untitled',
    mode: 'book',
    paper: state.paper,
    docs: {
      book: { ...emptyDoc(), layout: LAYOUT_VERSION, ...(b.portrait ? { portrait: true } : {}) },
      board: emptyDoc(),
    },
  };
};
async function newNote(name = true) {
  if (notes.opening) return;
  if (!(await pushNote())) {
    $('status').textContent = 'Notes folder not reachable, this note stays open.';
    return;
  }
  const open = !notesPanel.hidden;
  showNote(blankNote(), { rev: 0, dirty: true });
  await showNotePdf(false);
  await pushNote();
  if (!open) return;
  notes.inTrash = false;
  notes.query = '';
  await refreshNotes();
  if (name) {
    notes.naming = state.id;
  }
  showPanel(true);
}

// ---------- Changes from the list ----------
async function listAction(work) {
  try {
    return await work();
  } catch (err) {
    $('status').textContent =
      err instanceof NoteFault && err.message ? err.message : 'Notes folder not reachable, nothing was changed.';
  } finally {
    await refreshNotes();
  }
}
const trashNote = id =>
  listAction(async () => {
    const current = id === state.id;
    if (current && !(await pushNote())) throw new Error('offline');
    await api('/' + id + '/trash', 'POST');
    if (current) {
      const next = (await api('')).notes[0];
      setLink({ dirty: false, pdf: false });
      if (!next || !(await openNote(next.id))) await newNote(false);
      showPanel(true);
    }
    notifyAction('Deleted.', () =>
      listAction(async () => {
        await api('/' + id + '/restore', 'POST');
        if (current) {
          await openNote(id);
        }
      }),
    );
  });
const restoreNote = id => listAction(() => api('/' + id + '/restore', 'POST'));
const copyNote = id =>
  listAction(async () => {
    if (id === state.id && !(await pushNote())) throw new Error('offline');
    await api('/' + id + '/duplicate', 'POST');
  });
function renameNote(id, title) {
  title = title.trim();
  const old = notes.list.find(n => n.id === id);
  if (!title || !old || title === (id === state.id ? state.title : old.title)) return;
  old.title = title;
  if (id === state.id) {
    state.title = $('title').value = title;
    save();
    schedulePush(0);
  } else listAction(() => api('/' + id + '/rename', 'POST', { title }));
}

// ---------- The list ----------
const NOTE_ICONS = {
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  rename: '<path d="M4 20l1-4L16 5l3 3L8 19z"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
  restore: '<path d="M4 9h10a5 5 0 0 1 0 10H8M8 5L4 9l4 4"/>',
};
const noteIcon = name => `<svg aria-hidden="true" viewBox="0 0 24 24">${NOTE_ICONS[name]}</svg>`;

function noteDate(ms) {
  const d = new Date(ms),
    now = new Date(),
    two = n => String(n).padStart(2, '0');
  const days = Math.round(
    (new Date(now.getFullYear(), now.getMonth(), now.getDate()) -
      new Date(d.getFullYear(), d.getMonth(), d.getDate())) /
      864e5,
  );
  const month = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()];
  const day =
    days === 0
      ? 'Today'
      : days === 1
        ? 'Yesterday'
        : d.getDate() + ' ' + month + (d.getFullYear() === now.getFullYear() ? '' : ' ' + d.getFullYear());
  return day + ', ' + two(d.getHours()) + ':' + two(d.getMinutes());
}

function noteButton(cls, html, title, action) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.innerHTML = html;
  if (title) {
    b.title = title;
    b.setAttribute('aria-label', title);
  }
  b.onclick = action;
  return b;
}

function drawNotes() {
  const box = $('noteList'),
    q = notes.query.trim().toLowerCase(),
    top = box.scrollTop;
  const shown = (notes.inTrash ? notes.trash : notes.list).filter(n => n.title.toLowerCase().includes(q));
  $('noteSearch').placeholder = notes.inTrash ? 'Search Trash' : 'Search';
  $('noteTrash').setAttribute('aria-pressed', String(notes.inTrash));
  $('noteTrash').hidden = $('newNote').hidden = $('noteSearch').parentElement.hidden = !notes.on;
  notes.drawing = true;
  box.replaceChildren(
    ...shown.map(n => {
      const row = document.createElement('div'),
        current = n.id === state.id && !notes.inTrash;
      row.className = 'note-row';
      row.dataset.id = n.id;
      row.classList.toggle('current', current);
      if (notes.naming === n.id) {
        const input = document.createElement('input');
        input.className = 'note-name';
        input.value = current ? state.title : n.title;
        input.maxLength = 200;
        input.setAttribute('aria-label', 'Note name');
        const done = keep => {
          if (notes.naming !== n.id) return;
          notes.naming = null;
          if (keep) renameNote(n.id, input.value);
          drawNotes();
        };
        input.onblur = () => {
          if (!notes.drawing) done(true);
        };
        input.onkeydown = e => {
          if (e.key !== 'Enter' && e.key !== 'Escape') return;
          e.preventDefault();
          e.stopPropagation();
          done(e.key === 'Enter');
          box.querySelector(`[data-id="${n.id}"] .note-open`)?.focus();
        };
        row.append(input);
        return row;
      }
      const open = noteButton('note-open', '<b></b><span></span>', '', () => {
        if (notes.inTrash) return;
        if (current) {
          showPanel(false);
          return;
        }
        openNote(n.id).then(ok => {
          if (ok) showPanel(false);
        });
      });
      open.firstChild.textContent = current ? state.title || 'Untitled' : n.title;
      open.lastChild.textContent = noteDate(n.updated);
      if (current) open.setAttribute('aria-current', 'true');
      row.append(open);
      if (notes.inTrash) {
        open.disabled = true;
        row.append(noteButton('note-more', noteIcon('restore'), 'Restore', () => restoreNote(n.id)));
        return row;
      }
      const more = noteButton('note-more', noteIcon('more'), 'More options', () => {
        notes.menu = notes.menu === n.id ? null : n.id;
        drawNotes();
      });
      more.setAttribute('aria-expanded', String(notes.menu === n.id));
      row.append(more);
      row.oncontextmenu = e => {
        e.preventDefault();
        e.stopPropagation();
        notes.menu = n.id;
        drawNotes();
      };
      if (notes.menu !== n.id) return row;
      row.classList.add('on');
      const menu = document.createElement('div');
      menu.className = 'note-menu';
      const item = (icon, text, action, cls = '') =>
        menu.append(
          noteButton(cls, noteIcon(icon) + `<span>${text}</span>`, '', () => {
            notes.menu = null;
            action();
          }),
        );
      item('rename', 'Rename', () => {
        notes.naming = n.id;
        drawNotes();
      });
      item('copy', 'Duplicate', () => copyNote(n.id));
      item('trash', 'Delete', () => trashNote(n.id), 'danger');
      row.append(menu);
      return row;
    }),
  );
  notes.drawing = false;
  if (!shown.length) {
    const p = document.createElement('p');
    p.textContent = !notes.on
      ? 'Restart serve.py to keep notes in a folder.'
      : q
        ? 'Nothing found.'
        : notes.inTrash
          ? 'Trash is empty.'
          : 'No notes yet.';
    box.append(p);
  }
  box.scrollTop = top;
  const name = box.querySelector('.note-name');
  if (name) {
    name.focus();
    name.select();
  }
  // near the bottom the menu opens upwards
  const menu = box.querySelector('.note-menu');
  if (
    menu &&
    menu.getBoundingClientRect().bottom > box.getBoundingClientRect().bottom &&
    menu.parentElement.offsetTop > menu.offsetHeight
  )
    menu.classList.add('up');
}

async function refreshNotes() {
  try {
    const d = await api('');
    notes.list = d.notes;
    notes.trash = d.trash;
  } catch {}
  if (!notesPanel.hidden && !notes.naming) drawNotes();
}
function showPanel(on) {
  if (on && notesPanel.hidden) {
    closeMenus();
    if (!notes.naming) {
      notes.inTrash = false;
      notes.query = '';
    }
  }
  if (!on) {
    notes.menu = notes.naming = null;
    if (notesPanel.contains(document.activeElement)) document.activeElement.blur();
  }
  notesPanel.hidden = !on;
  $('notes').setAttribute('aria-expanded', String(on));
  if (!on) return;
  $('noteSearch').value = notes.query;
  drawNotes();
}
$('notes').onclick = () => {
  const on = notesPanel.hidden;
  showPanel(on);
  if (on) refreshNotes();
};
$('newNote').onclick = () => newNote();
$('noteSearch').oninput = e => {
  notes.query = e.target.value;
  notes.menu = null;
  drawNotes();
};
$('noteTrash').onclick = () => {
  notes.inTrash = !notes.inTrash;
  notes.query = $('noteSearch').value = '';
  notes.menu = null;
  drawNotes();
};
document.addEventListener(
  'pointerdown',
  e => {
    if (notesPanel.hidden || e.target.closest?.('#notes, #toast')) return;
    if (!notesPanel.contains(e.target)) {
      document.activeElement?.closest?.('.note-name')?.blur();
      showPanel(false);
    } else if (notes.menu && !e.target.closest('.note-menu, .note-more')) {
      notes.menu = null;
      if (!e.target.closest('.note-open')) drawNotes();
    }
  },
  true,
);
document.addEventListener(
  'keydown',
  e => {
    if (e.key !== 'Escape' || notesPanel.hidden || e.target.closest?.('.note-name')) return;
    e.stopPropagation();
    e.preventDefault();
    if (notes.menu) {
      notes.menu = null;
      drawNotes();
    } else {
      showPanel(false);
      $('notes').focus();
    }
  },
  true,
);

// ---------- Start ----------
async function startNotes() {
  let found;
  try {
    found = await api('');
  } catch {
    return;
  } // an older serve.py: notes stay in this browser
  notes.on = true;
  notes.list = found.notes;
  notes.trash = found.trash;
  const known = id => found.notes.find(n => n.id === id),
    first = !state.id;
  if (first && !hadNotes && found.notes.length) {
    // a browser that has never been used here
    if (await openNote(found.notes[0].id)) return;
  }
  if (first) {
    // the notes from before the folder existed become the first note
    state.id = crypto.randomUUID();
    if (lastSnapshot !== null) lastSnapshot = JSON.stringify(state);
    setLink({
      id: state.id,
      rev: 0,
      dirty: true,
      pdf: !!(await fileStore('readonly', s => s.get(PDF_FILE)).catch(() => null)),
    });
    save();
  } else if (link.id !== state.id)
    setLink({ id: state.id, rev: known(state.id)?.rev || 0, dirty: !known(state.id), pdf: false });
  if (!link.dirty) {
    const now = known(state.id);
    if (!now && found.trash.some(n => n.id === state.id)) {
      // deleted from another browser
      if (found.notes.length) await openNote(found.notes[0].id);
      else await newNote(false);
      return;
    }
    if (!now)
      setLink({ rev: 0, dirty: true, pdf: !!problem.doc }); // the folder was moved or emptied: write it again
    else if (now.rev !== link.rev) await openNote(state.id, { keepPage: true });
  }
  await pushNote();
  loadImages();
}
// Changed in another browser while this one was idle: take that version over.
async function catchUp() {
  if (!notes.on || notes.opening) return;
  if (link.dirty) {
    pushNote();
    return;
  }
  try {
    const now = (await api('')).notes.find(n => n.id === state.id);
    if (now && now.rev > link.rev && !link.dirty && !activeLine) await openNote(state.id, { keepPage: true });
  } catch {}
}
addEventListener('focus', () => setTimeout(catchUp, 200));
document.addEventListener('visibilitychange', () => {
  if (document.hidden && link.dirty) pushNote();
});
addEventListener('beforeunload', e => {
  if (localFull && link.dirty) e.preventDefault();
});
