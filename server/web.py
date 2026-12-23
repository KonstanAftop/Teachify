"""The local web server: the app's files, the notes folder (/api/notes) and the AI (/api/ai)."""
import functools
import http.server
import json
import os
import shutil
import sys
from pathlib import Path

from . import ai
from .notes import IMAGE_NAME, NOTE_ID, NoteError, Notes

APP_DIR = Path(__file__).resolve().parent.parent / "app"
PORT = int(os.environ.get("TEACHIFY_PORT", "5173"))
ALLOWED_ORIGINS = {f"http://localhost:{PORT}", f"http://127.0.0.1:{PORT}"}
NOTES_DIR = Path(os.environ.get("TEACHIFY_NOTES") or Path.home() / "Documents" / "Teachify")
NOTES = Notes(NOTES_DIR)
MAX_BODY, MAX_NOTE, MAX_IMAGE, MAX_PDF = 200_000, 40_000_000, 60_000_000, 500_000_000


class Handler(http.server.SimpleHTTPRequestHandler):
    # Windows takes these from the registry, where they can be missing or wrong; modules then don't load.
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
                      ".svg": "image/svg+xml", ".woff2": "font/woff2", ".wasm": "application/wasm"}

    def log_request(self, code="-", size="-"):
        if str(code) >= "400":  # keep the window quiet unless something is wrong
            super().log_request(code, size)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _json(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    # Only the Teachify page may use the notes and the AI: the Host check stops other sites that point
    # a name at this computer, the Origin check stops requests sent from other pages.
    def _own_page(self):
        host, origin = self.headers.get("Host", ""), self.headers.get("Origin")
        return "http://" + host in ALLOWED_ORIGINS and (not origin or origin in ALLOWED_ORIGINS)

    # ---------- Notes ----------
    def _notes(self):
        try:
            if not self._own_page():
                raise NoteError(403, "Refused.")
            if self.command != "GET" and self.headers.get("X-Teachify") != "1":
                raise NoteError(403, "Refused.")
            self._note_route(self.path.split("?")[0].removeprefix("/api/notes").strip("/").split("/"))
        except NoteError as e:
            self.close_connection = True  # an unread request body must not be taken for the next request
            self._json(e.status, e.payload)
        except (ValueError, TypeError, AttributeError, KeyError):
            self.close_connection = True
            self._json(400, {"error": "Bad request."})
        except OSError as e:
            self.close_connection = True
            print(f"Notes folder error: {e}", file=sys.stderr)
            self._json(507 if e.errno == 28 else 500, {"error": "The disk is full." if e.errno == 28 else "The notes folder can't be written."})

    def _body(self, limit):
        length = int(self.headers.get("Content-Length") or 0)
        if length > limit:
            raise NoteError(413, "This file is too large.")
        data = self.rfile.read(length)
        if len(data) != length:
            raise NoteError(400, "Bad request.")
        return data

    def _file(self, path):
        if not path.is_file():
            raise NoteError(404, "Not found.")
        with open(path, "rb") as f:
            self.send_response(200)
            self.send_header("Content-Type", "application/octet-stream")  # never opened as a page
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Content-Length", str(os.fstat(f.fileno()).st_size))
            self.end_headers()
            shutil.copyfileobj(f, self.wfile)

    def _note_route(self, parts):
        method, note_id = self.command, parts[0]
        if not note_id:
            if method == "GET":
                return self._json(200, NOTES.list())
            raise NoteError(405, "Bad request.")
        if not NOTE_ID.fullmatch(note_id):
            raise NoteError(404, "Not found.")
        what = parts[1] if len(parts) > 1 else ""
        if len(parts) == 1 and method == "GET":
            return self._json(200, NOTES.get(note_id))
        if len(parts) == 1 and method == "PUT":
            req = json.loads(self._body(MAX_NOTE))
            if not isinstance(req["state"], dict) or not isinstance(req["state"].get("docs"), dict):
                raise ValueError("no note")
            return self._json(200, NOTES.put(note_id, str(req.get("title") or ""), req["state"], int(req.get("base") or 0)))
        if len(parts) == 2 and method == "POST" and what in ("trash", "restore", "duplicate", "rename"):
            body = self._body(10_000)
            if what == "rename":
                return self._json(200, NOTES.rename(note_id, str(json.loads(body)["title"])))
            return self._json(200, NOTES.duplicate(note_id) if what == "duplicate" else NOTES.move(note_id, what == "trash"))
        if (len(parts) == 2 and what == "pdf") or (len(parts) == 3 and what == "images" and IMAGE_NAME.fullmatch(parts[2])):
            name = "problem.pdf" if what == "pdf" else "images/" + parts[2]
            if method == "GET":
                return self._file(NOTES.need(note_id)[0] / name)
            if method == "PUT":
                data = self._body(MAX_PDF if what == "pdf" else MAX_IMAGE)
                with NOTES.lock:
                    NOTES.write(NOTES.need(note_id, NOTES.root)[0] / name, data)
                return self._json(200, {"ok": True})
        raise NoteError(404, "Not found.")

    def do_GET(self):
        if self.path.split("?")[0].startswith("/api/notes"):
            return self._notes()
        super().do_GET()

    def do_PUT(self):
        if self.path.startswith("/api/notes"):
            return self._notes()
        self._json(404, {"error": "Not found."})

    def do_POST(self):
        if self.path.startswith("/api/notes"):
            return self._notes()
        if self.path != "/api/ai":
            return self._json(404, {"error": "Not found."})
        if not self._own_page():  # it spends API credits
            return self._json(403, {"error": "Refused."})
        if not (self.headers.get("Content-Type") or "").startswith("application/json"):
            return self._json(415, {"error": "Bad request."})
        length = int(self.headers.get("Content-Length") or 0)
        if length > MAX_BODY:
            return self._json(413, {"error": "This text is too long for the AI."})
        try:
            req = json.loads(self.rfile.read(length) or b"{}")
            mode = req.get("mode")
            steps = [
                {"type": s["type"], "content": str(s["content"])}
                for s in req.get("steps", [])
                if s.get("type") in ("math", "text")
            ][:ai.MAX_STEPS]
        except (ValueError, AttributeError, KeyError, TypeError):
            return self._json(400, {"error": "Bad request."})
        if mode not in ai.TASKS:
            return self._json(400, {"error": "Bad request."})
        if not steps:
            return self._json(400, {"error": "There is no text yet."})
        try:
            return self._json(200, ai.ai_steps(mode, str(req.get("title", ""))[:200], steps))
        except ai.AIError as e:
            return self._json(502, {"error": str(e)})
        except Exception as e:  # never leave the browser waiting without an answer
            self.log_error("AI error: %r", e)
            return self._json(500, {"error": "The AI did not respond."})


class Server(http.server.ThreadingHTTPServer):
    daemon_threads = True
    # On Windows this option would let two Teachify windows share the port and answer in turns.
    allow_reuse_address = os.name != "nt"


def make_server():
    """Raises OSError when the port is taken."""
    return Server(("127.0.0.1", PORT), functools.partial(Handler, directory=str(APP_DIR)))
