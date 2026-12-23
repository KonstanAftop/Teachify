// Pictures live in IndexedDB (room for hundreds of MB); a note only keeps "img:<id>".
// localStorage, where the notes are, holds about 5 MB in total.
const images = new Map(); // id → { url, w, h }

function fileStore(mode, action) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('teachify', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('files');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result,
        tx = db.transaction('files', mode),
        r = action(tx.objectStore('files'));
      tx.oncomplete = () => {
        db.close();
        resolve(r?.result);
      };
      tx.onerror = tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}

const isStoredImage = b => b.type === 'image' && String(b.content).startsWith('img:');
const allBlocks = s => [...s.docs.book.blocks, ...s.docs.board.blocks];

async function cacheImage(id, blob) {
  const url = URL.createObjectURL(blob),
    probe = new Image();
  probe.src = url;
  try {
    await probe.decode();
  } catch {
    URL.revokeObjectURL(url);
    throw new Error('unreadable');
  }
  images.set(id, { url, w: probe.naturalWidth, h: probe.naturalHeight });
}

// Returns what goes in block.content. The picture is safely stored before the note mentions it.
async function storeImage(blob) {
  const id = 'img:' + crypto.randomUUID();
  await cacheImage(id, blob);
  await fileStore('readwrite', s => s.put({ blob, at: Date.now() }, id));
  return id;
}

function imageElement(content) {
  const img = new Image(),
    known = images.get(content);
  img.alt = 'Picture';
  if (known) {
    img.width = known.w;
    img.height = known.h;
    img.src = known.url;
  } // size known up front: no jumping
  else if (!String(content).startsWith('img:')) img.src = content;
  else img.alt = 'Picture not loaded yet';
  return img;
}

// Loads pictures the notes mention but this tab has not read yet; redraws when any arrived.
async function loadImages() {
  const wanted = [
    ...new Set(
      allBlocks(state)
        .filter(isStoredImage)
        .map(b => b.content),
    ),
  ].filter(id => !images.has(id));
  const got = await Promise.all(
    wanted.map(async id => {
      try {
        const f = (await fileStore('readonly', s => s.get(id))) || (await fetchNoteImage(id));
        if (!f) return false;
        await cacheImage(id, f.blob);
        return true;
      } catch {
        return false;
      }
    }),
  );
  if (got.some(Boolean)) redrawWhenIdle();
}
function redrawWhenIdle() {
  if (activeLine) activeLine.input.addEventListener('blur', () => setTimeout(redrawWhenIdle), { once: true });
  else render();
}

// Pictures saved inside the notes by earlier versions move out, which frees the notes' space.
async function moveOldImages() {
  const old = [
    ...new Set(
      allBlocks(state)
        .filter(b => b.type === 'image' && String(b.content).startsWith('data:'))
        .map(b => b.content),
    ),
  ];
  const moved = new Map();
  for (const data of old)
    try {
      moved.set(data, await storeImage(await (await fetch(data)).blob()));
    } catch {}
  if (!moved.size) return;
  const swap = s => {
    for (const b of allBlocks(s)) if (moved.has(b.content)) b.content = moved.get(b.content);
  };
  swap(state);
  save();
  redrawWhenIdle();
}

// The copy of the notes from before the 24px grid also sat in localStorage.
async function moveBackup() {
  const name = 'teachify-backup-16px',
    copy = localStorage.getItem(name);
  if (!copy) return;
  await fileStore('readwrite', s => s.put(copy, name));
  localStorage.removeItem(name);
}

// Deleted pictures stay a week (undo, other tabs), then go.
async function dropUnusedImages() {
  const used = new Set(allBlocks(state).map(b => b.content)),
    ids = await fileStore('readonly', s => s.getAllKeys());
  for (const id of ids.filter(k => String(k).startsWith('img:') && !used.has(k))) {
    const f = await fileStore('readonly', s => s.get(id));
    if (Date.now() - (f?.at || 0) > 7 * 864e5) await fileStore('readwrite', s => s.delete(id));
  }
}

async function startImages() {
  try {
    await loadImages();
    await moveOldImages();
    await moveBackup();
    await dropUnusedImages();
  } catch {}
}
