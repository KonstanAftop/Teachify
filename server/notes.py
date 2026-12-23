"""The notes folder: one plain folder per note, so notes can be copied, synced and backed up.

    2026-12-23 Quadratic equations/
        note.json        title, dates and the whole note (Book, Board, pen strokes)
        problem.pdf      the PDF next to the notes, if any
        images/          pictures used in the note
        history/         older versions of note.json, about one per ten minutes of work
    Trash/               deleted notes, same shape; nothing here is ever removed by the app
"""
import json
import os
import re
import shutil
import threading
import time
import uuid

NOTE_ID = re.compile(r"[0-9a-f-]{8,40}")
IMAGE_NAME = re.compile(r"[0-9a-f-]{8,40}\.(png|jpg|gif|webp|svg|avif|bmp|bin)")


class NoteError(Exception):
    def __init__(self, status, message, **extra):
        super().__init__(message)
        self.status, self.payload = status, {"error": message, **extra}


class Notes:
    HISTORY_EVERY = 600  # seconds between kept versions
    HISTORY_KEEP = 40

    def __init__(self, root):
        self.root, self.trash = root, root / "Trash"
        self.lock = threading.RLock()
        self.cache = {}  # note.json path → (mtime_ns, size, meta)

    # Every file is written next to its place and then moved there, so a crash never leaves half a file.
    @staticmethod
    def write(path, data):
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_name(f".{path.name}.{uuid.uuid4().hex[:8]}.tmp")
        try:
            with open(tmp, "wb") as f:
                f.write(data)
                f.flush()
                os.fsync(f.fileno())
            os.replace(tmp, path)
        finally:
            tmp.unlink(missing_ok=True)

    def scan(self, parent):
        """[(folder, meta)] for every readable note folder in parent."""
        out = []
        if not parent.is_dir():
            return out
        for folder in parent.iterdir():
            path = folder / "note.json"
            try:
                st = path.stat()
                known = self.cache.get(path)
                if not known or known[:2] != (st.st_mtime_ns, st.st_size):
                    d = json.loads(path.read_text("utf-8"))
                    meta = {k: d[k] for k in ("id", "title", "created", "updated", "rev")}
                    known = self.cache[path] = (st.st_mtime_ns, st.st_size, meta)
                out.append((folder, known[2]))
            except (OSError, ValueError, KeyError, TypeError):
                continue  # not a note, or one we can't read: leave it alone
        return out

    def find(self, note_id, parents=None):
        for parent in parents or (self.root, self.trash):
            for folder, meta in self.scan(parent):
                if meta["id"] == note_id:
                    return folder, meta
        return None, None

    def need(self, note_id, parent=None):
        folder, meta = self.find(note_id, [parent] if parent else None)
        if not folder:
            raise NoteError(404, "This note is not in the folder.")
        return folder, meta

    def folder_for(self, parent, title, created, current=None):
        name = re.sub(r'[\x00-\x1f<>:"/\\|?*]+', " ", title)
        name = re.sub(r"\s+", " ", name).strip(" .")[:80].strip(" .") or "Untitled"
        base = time.strftime("%Y-%m-%d", time.localtime(created / 1000)) + " " + name
        n, path = 1, parent / base
        while path.exists() and path != current:
            n += 1
            path = parent / f"{base} ({n})"
        return path

    def list(self):
        with self.lock:
            pick = lambda parent: sorted((m for _, m in self.scan(parent)), key=lambda m: -m["updated"])
            return {"notes": pick(self.root), "trash": pick(self.trash), "folder": str(self.root)}

    def get(self, note_id):
        with self.lock:
            folder, _ = self.need(note_id, self.root)
            note = json.loads((folder / "note.json").read_text("utf-8"))
            note["pdf"] = (folder / "problem.pdf").is_file()
            images = folder / "images"
            note["images"] = [p.name for p in images.iterdir() if IMAGE_NAME.fullmatch(p.name)] if images.is_dir() else []
            return note

    def store(self, folder, meta, state):
        state = {**state, "id": meta["id"], "title": meta["title"]}
        self.write(folder / "note.json", json.dumps({"app": "teachify", **meta, "state": state}, ensure_ascii=False).encode())
        target = self.folder_for(folder.parent, meta["title"], meta["created"], folder)
        if target != folder:
            folder.rename(target)
        return meta

    def put(self, note_id, title, state, base):
        with self.lock:
            now, title = int(time.time() * 1000), (title or "").strip()[:200] or "Untitled"
            folder, meta = self.find(note_id)
            if not folder:
                meta = {"id": note_id, "title": title, "created": now, "updated": now, "rev": 1}
                self.root.mkdir(parents=True, exist_ok=True)
                folder = self.folder_for(self.root, title, now)
                folder.mkdir()
                return self.store(folder, meta, state)
            if folder.parent == self.trash:
                raise NoteError(410, "This note is in the Trash.")
            if meta["rev"] != base:
                raise NoteError(409, "This note was changed somewhere else.", rev=meta["rev"])
            self.keep_version(folder, meta, len(json.dumps(state, ensure_ascii=False)))
            return self.store(folder, {**meta, "title": title, "updated": now, "rev": base + 1}, state)

    def keep_version(self, folder, meta, new_size):
        path, history = folder / "note.json", folder / "history"
        kept = sorted(history.glob("*.json")) if history.is_dir() else []
        old = path.stat()
        shrank = old.st_size > 2000 and new_size < old.st_size / 2  # e.g. everything was cleared
        if kept and not shrank and time.time() - kept[-1].stat().st_mtime < self.HISTORY_EVERY:
            return
        stamp = time.strftime("%Y-%m-%d %H.%M.%S", time.localtime(meta["updated"] / 1000))
        self.write(history / f"{stamp}.json", path.read_bytes())
        for p in kept[:max(0, len(kept) + 1 - self.HISTORY_KEEP)]:
            p.unlink(missing_ok=True)

    def rename(self, note_id, title):
        with self.lock:
            folder, meta = self.need(note_id, self.root)
            state = json.loads((folder / "note.json").read_text("utf-8"))["state"]
            return self.store(folder, {**meta, "title": title.strip()[:200] or "Untitled", "rev": meta["rev"] + 1}, state)

    def move(self, note_id, to_trash):
        with self.lock:
            folder, meta = self.need(note_id, self.root if to_trash else self.trash)
            parent = self.trash if to_trash else self.root
            parent.mkdir(parents=True, exist_ok=True)
            folder.rename(self.folder_for(parent, meta["title"], meta["created"]))
            return meta

    def duplicate(self, note_id):
        with self.lock:
            folder, meta = self.need(note_id, self.root)
            state = json.loads((folder / "note.json").read_text("utf-8"))["state"]
            now = int(time.time() * 1000)
            copy = {"id": str(uuid.uuid4()), "title": meta["title"] + " copy", "created": now, "updated": now, "rev": 1}
            target = self.folder_for(self.root, copy["title"], now)
            target.mkdir()
            for name in ("problem.pdf", "images"):
                if (folder / name).is_dir():
                    shutil.copytree(folder / name, target / name)
                elif (folder / name).is_file():
                    shutil.copy2(folder / name, target / name)
            return self.store(target, copy, state)
