#!/usr/bin/env python3
"""Start Teachify:  python3 serve.py          then open http://localhost:5173
                 python3 serve.py --open   also opens the browser

Settings (environment variables, all optional):
    TEACHIFY_PORT     another port than 5173
    TEACHIFY_NOTES    another notes folder than Documents/Teachify
    For the AI, see server/ai.py.
"""
import sys

if sys.version_info < (3, 9):
    sys.exit("Teachify needs Python 3.9 or newer. Get it from https://www.python.org/downloads/")

import urllib.request
import webbrowser

from server import ai, web


def already_running(url):
    try:
        with urllib.request.urlopen(url, timeout=2) as page:
            return b"<title>Teachify</title>" in page.read(4000)
    except OSError:
        return False


def main():
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(errors="replace")  # a folder name the terminal can't show must not stop us
    url, open_browser = f"http://localhost:{web.PORT}", "--open" in sys.argv[1:]
    try:
        server = web.make_server()
    except OSError:
        if already_running(url):
            print(f"Teachify is already running: {url}")
            if open_browser:
                webbrowser.open(url)
            return
        sys.exit(f"Port {web.PORT} is used by another program. Close it, or set TEACHIFY_PORT to another number.")
    print(f"Teachify: {url}")
    print(f"Notes: {web.NOTES_DIR}")
    print(f"AI: {ai.MODEL} via {ai.GATEWAY_URL + ' (OpenAI format)' if ai.GATEWAY_URL else 'Anthropic API'}")
    print("Keep this window open while teaching. Close it, or press Ctrl+C, to stop.", flush=True)
    if open_browser:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nTeachify stopped. Your notes are saved.")


if __name__ == "__main__":
    main()
