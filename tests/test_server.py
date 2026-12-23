"""Checks of the local server and the notes folder. Run from the project folder: python3 -m unittest

Everything happens in a temporary folder; your own notes are not touched.
"""
import http.client
import json
import os
import tempfile
import threading
import unittest
from pathlib import Path

PORT = 5987
os.environ["TEACHIFY_PORT"] = str(PORT)
_folder = tempfile.TemporaryDirectory()
os.environ["TEACHIFY_NOTES"] = _folder.name

from server import web  # noqa: E402  (reads the settings above)

ROOT = Path(_folder.name)
ID = "11111111-2222-4333-8444-555555555555"


def state(text="2x = 4"):
    return {"docs": {"book": {"blocks": [{"id": 1, "type": "math", "content": text}]}, "board": {"blocks": []}}}


class ServerTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = web.make_server()
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        _folder.cleanup()

    def setUp(self):
        for note in self.call("GET", "/api/notes")[1]["notes"]:
            self.call("POST", f"/api/notes/{note['id']}/trash")
        for note in list((ROOT / "Trash").glob("*/note.json")):
            for file in sorted(note.parent.rglob("*"), reverse=True):
                file.rmdir() if file.is_dir() else file.unlink()
            note.parent.rmdir()

    def call(self, method, path, body=None, **headers):
        head = {"X-Teachify": "1", "Origin": f"http://localhost:{PORT}", "Host": f"localhost:{PORT}", **headers}
        head = {k.replace("_", "-"): v for k, v in head.items() if v is not None}
        if isinstance(body, dict):
            body = json.dumps(body).encode()
        http_ = http.client.HTTPConnection("127.0.0.1", PORT, timeout=5)
        http_.request(method, path, body, head)
        res = http_.getresponse()
        data = res.read()
        http_.close()
        kind = res.headers.get("Content-Type", "")
        return res.status, json.loads(data) if kind.startswith("application/json") else data

    def save(self, title="Linear", text="2x = 4", base=0):
        return self.call("PUT", f"/api/notes/{ID}", {"title": title, "state": state(text), "base": base})

    def folder(self, parent=ROOT):
        return next(p.parent for p in parent.glob("*/note.json"))

    def test_app_files_have_the_right_type(self):
        for path, kind in (("/", "text/html"), ("/js/state.js", "text/javascript"),
                           ("/vendor/pdfjs/pdf.min.mjs", "text/javascript"), ("/favicon.svg", "image/svg+xml")):
            http_ = http.client.HTTPConnection("127.0.0.1", PORT, timeout=5)
            http_.request("GET", path)
            res = http_.getresponse()
            res.read()
            http_.close()
            self.assertEqual((res.status, res.headers["Content-Type"].split(";")[0]), (200, kind), path)

    def test_save_open_and_rename(self):
        self.assertEqual(self.save()[1]["rev"], 1)
        self.assertEqual(self.call("GET", f"/api/notes/{ID}")[1]["state"]["docs"], state()["docs"])
        self.assertEqual(self.call("POST", f"/api/notes/{ID}/rename", {"title": 'A/B: "limits"?'})[0], 200)
        self.assertTrue(self.folder().name.endswith("A B limits"))

    def test_a_newer_version_is_never_overwritten(self):
        self.save()
        self.save(text="x = 2", base=1)
        self.assertEqual(self.save(text="old copy", base=1)[0], 409)
        self.assertIn("x = 2", (self.folder() / "note.json").read_text("utf-8"))

    def test_older_versions_are_kept(self):
        self.save()
        self.save(text="x = 2", base=1)
        kept = list((self.folder() / "history").glob("*.json"))
        self.assertEqual(len(kept), 1)
        self.assertIn("2x = 4", kept[0].read_text("utf-8"))

    def test_trash_and_restore(self):
        self.save()
        self.call("POST", f"/api/notes/{ID}/trash")
        self.assertEqual(self.save(base=1)[0], 410)
        self.assertEqual(len(self.call("GET", "/api/notes")[1]["trash"]), 1)
        self.call("POST", f"/api/notes/{ID}/restore")
        self.assertEqual(self.folder().parent, ROOT)

    def test_duplicate_copies_the_pdf_and_pictures(self):
        self.save()
        self.call("PUT", f"/api/notes/{ID}/pdf", b"%PDF-1.4")
        self.call("PUT", f"/api/notes/{ID}/images/{ID}.png", b"png")
        copy = self.call("POST", f"/api/notes/{ID}/duplicate")[1]
        self.assertEqual(self.call("GET", f"/api/notes/{copy['id']}/pdf"), (200, b"%PDF-1.4"))
        self.assertEqual(self.call("GET", f"/api/notes/{copy['id']}/images/{ID}.png"), (200, b"png"))

    def test_other_sites_are_refused(self):
        note = {"title": "x", "state": state(), "base": 0}
        ask = {"mode": "tidy", "steps": [{"type": "math", "content": "1"}]}
        for method, path, body in (("GET", "/api/notes", None), ("PUT", f"/api/notes/{ID}", note), ("POST", "/api/ai", ask)):
            self.assertEqual(self.call(method, path, body, Origin="http://evil.example")[0], 403, path)
            self.assertEqual(self.call(method, path, body, Host="evil.example")[0], 403, path)
        self.assertEqual(self.call("PUT", f"/api/notes/{ID}", note, X_Teachify=None, **{"X-Teachify": None})[0], 403)

    def test_paths_stay_inside_the_folder(self):
        self.save()
        for path in (f"/api/notes/{ID}/images/..%2f..%2fnote.json", f"/api/notes/{ID}/images/../note.json",
                     "/api/notes/..", "/../serve.py", "/%2e%2e/serve.py"):
            self.assertEqual(self.call("GET", path)[0], 404, path)


if __name__ == "__main__":
    unittest.main()
