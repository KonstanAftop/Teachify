""""Tidy up with AI": cleans up one box of writing. Optional; the rest of Teachify works without it.

It talks to one of two kinds of backend:

1. Anthropic API (default): needs `pip install anthropic` and ANTHROPIC_API_KEY
   (optionally ANTHROPIC_BASE_URL for an Anthropic-compatible gateway).
2. An OpenAI-format gateway, used when TEACHIFY_AI_URL is set:
     TEACHIFY_AI_URL=https://gateway.example/v1  (base URL; /chat/completions is appended)
     TEACHIFY_AI_KEY=...                         (sent as a Bearer token)
     TEACHIFY_MODEL=...                          (model name on that gateway)
"""
import json
import os
import re
import sys
import urllib.error
import urllib.request

MODEL = os.environ.get("TEACHIFY_MODEL", "claude-opus-5-5")
GATEWAY_URL = os.environ.get("TEACHIFY_AI_URL", "").rstrip("/")
GATEWAY_KEY = os.environ.get("TEACHIFY_AI_KEY", "")
MAX_STEPS = 80

SYSTEM_PROMPT = """Kamu membantu seorang tutor matematika merapikan catatan di aplikasi papan tulis Teachify. Tutor menulis dengan keyboard tanpa stylus, jadi tulisannya sering singkat, ada salah ketik, dan notasinya tidak konsisten. Hasilmu langsung menggantikan isi satu kotak catatan yang dilihat siswa.

Setiap baris punya tipe:
- "math": satu langkah persamaan atau ekspresi, ditulis dalam sintaks Teachify (bukan LaTeX):
  pangkat x^2 atau x^(n+1); indeks x_1, a_(n+1); pecahan (a)/(b), dengan kurung bila pembilang atau penyebut lebih dari satu suku, misalnya (x + 1)/(2); akar sqrt(x), akar pangkat n root(3, 8); perkalian *; ≤ ≥ ≠ ditulis <= >= !=; ± ditulis +-; π ditulis pi; ∞ ditulis inf; panah →  ditulis ->;
  limit lim(x->0) sin(x)/x; integral tak tentu int x^2 dx; integral tentu int(0,1) x^2 dx; turunan d/dx (x^2), dy/dx, d^2y/dx^2, f'(x), f''(x); turunan parsial partial f/partial x; sigma sum(i=1,n) i^2; fungsi sin^2 x, log_2(8), ln(x); nilai mutlak |x|; matriks [[1, 2], [3, 4]]; vektor vec(AB).
  Jangan menaruh kalimat penjelasan di baris math.
- "text": penjelasan singkat untuk siswa, dengan gaya tutor yang ramah dan jelas, dalam bahasa yang dipakai tutor di catatannya. Kalau tidak ada tulisannya, pakai bahasa Indonesia.

Aturan:
- Pertahankan maksud dan urutan langkah tutor. Satu langkah per baris math, dengan spasi di sekitar operator (2x + 3 = 11).
- Tambahkan penjelasan satu kalimat sebelum langkah yang memang perlu dijelaskan, tidak di setiap baris.
- Baris text dari tutor boleh dirapikan bahasanya, tetapi isinya jangan dibuang.
- Jangan menambah judul, emoji, atau format Markdown. Penanda gaya dari tutor (**tebal**, //miring//, __garis bawah__, warna {red:...} {blue:...} {green:...} {orange:...} {purple:...}, stabilo {highlight-yellow:...} {highlight-green:...} {highlight-pink:...} {highlight-blue:...}, juga nama Indonesianya seperti {merah:...} dan {stabilo-kuning:...}) dipertahankan apa adanya, mengapit bagian yang sama.
- Bila ada langkah yang salah secara matematis, perbaiki dan sebutkan perbaikannya di "note".
- "note": satu kalimat pendek dalam bahasa Inggris untuk tutor tentang apa yang kamu ubah, tanpa emoji dan tanpa simbol titik tengah, elipsis, atau panah."""

TASKS = {
    "tidy": "Rapikan penulisan dan tambahkan penjelasan singkat. Jangan melanjutkan penyelesaian melewati langkah terakhir yang ditulis tutor."
}

OUTPUT_SCHEMA = {
    "type": "object",
    "properties": {
        "steps": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "type": {"type": "string", "enum": ["math", "text"]},
                    "content": {"type": "string"},
                },
                "required": ["type", "content"],
                "additionalProperties": False,
            },
        },
        "note": {"type": "string"},
    },
    "required": ["steps", "note"],
    "additionalProperties": False,
}


class AIError(Exception):
    """An error whose message can be shown to the tutor as-is."""


def user_message(mode, title, steps):
    box = json.dumps(steps, ensure_ascii=False, indent=1)
    return f"Judul catatan: {title or '-'}\n\nTugas: {TASKS[mode]}\n\nIsi kotak (urut dari atas):\n{box}"


def clean_result(data):
    if not isinstance(data, dict) or not isinstance(data.get("steps"), list):
        raise AIError("The AI answer could not be read.")
    clean = [
        {"type": s["type"], "content": s["content"].strip()}
        for s in data["steps"]
        if isinstance(s, dict) and s.get("type") in ("math", "text")
        and isinstance(s.get("content"), str) and s["content"].strip()
    ]
    if not clean:
        raise AIError("The AI gave no result.")
    return {"steps": clean[:MAX_STEPS * 2], "note": str(data.get("note", "")).strip()}


def ai_steps(mode, title, steps):
    if GATEWAY_URL:
        return clean_result(gateway_call(mode, title, steps))
    return clean_result(anthropic_call(mode, title, steps))


def anthropic_call(mode, title, steps):
    try:
        import anthropic  # imported lazily so the app runs without the SDK
    except ImportError:
        raise AIError("Run pip install anthropic to use the AI.")

    try:
        client = anthropic.Anthropic()
        response = client.beta.messages.create(
            model=MODEL,
            max_tokens=16000,
            # If the model declines, the API retries on a fallback model in the same call.
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            system=SYSTEM_PROMPT,
            output_config={
                "effort": "medium",
                "format": {"type": "json_schema", "schema": OUTPUT_SCHEMA},
            },
            messages=[{"role": "user", "content": user_message(mode, title, steps)}],
        )
    except anthropic.AuthenticationError:
        raise AIError("ANTHROPIC_API_KEY is not valid.")
    except anthropic.PermissionDeniedError:
        raise AIError("This API key has no access to the model.")
    except anthropic.RateLimitError:
        raise AIError("The AI is busy, try again in a moment.")
    except anthropic.APIConnectionError:
        raise AIError("The AI can't be reached, check your internet.")
    except anthropic.APIStatusError as e:
        print(f"AI error {e.status_code}: {e}", file=sys.stderr)
        raise AIError("The AI did not respond.")
    except anthropic.AnthropicError as e:
        # e.g. no credentials configured at all
        print(f"AI error: {e}", file=sys.stderr)
        raise AIError("ANTHROPIC_API_KEY is not set.")

    if response.stop_reason == "refusal":
        raise AIError("The AI declined to tidy this text.")
    if response.stop_reason == "max_tokens":
        raise AIError("This text is too long for the AI.")
    text = next((b.text for b in response.content if b.type == "text"), None)
    if not text:
        raise AIError("The AI gave no result.")
    return json.loads(text)


# ---------- OpenAI-format gateway (e.g. Sumopod) ----------
# Such gateways may ignore response_format, so the JSON shape is required in the prompt,
# the reply is parsed leniently, and one corrective retry is made if it still doesn't fit.
GATEWAY_FORMAT = """

Balas HANYA dengan satu objek JSON, tanpa code fence dan tanpa teks lain, persis dengan bentuk:
{"steps": [{"type": "math" atau "text", "content": "..."}], "note": "..."}"""


def parse_json_reply(text):
    text = re.sub(r"^```(?:json)?\s*|\s*```$", "", (text or "").strip())
    start, end = text.find("{"), text.rfind("}")
    if start < 0 or end <= start:
        return None
    try:
        data = json.loads(text[start:end + 1])
    except ValueError:
        return None
    ok = isinstance(data, dict) and isinstance(data.get("steps"), list) and all(
        isinstance(s, dict) and s.get("type") in ("math", "text") and isinstance(s.get("content"), str)
        for s in data["steps"])
    return data if ok else None


def gateway_request(messages):
    if not GATEWAY_KEY:
        raise AIError("TEACHIFY_AI_KEY is not set.")
    body = json.dumps({"model": MODEL, "max_tokens": 16000, "messages": messages}).encode()
    req = urllib.request.Request(
        GATEWAY_URL + "/chat/completions", data=body, method="POST",
        headers={"Content-Type": "application/json", "Authorization": "Bearer " + GATEWAY_KEY,
                 "User-Agent": "teachify-local"})
    try:
        with urllib.request.urlopen(req, timeout=300) as res:
            data = json.load(res)
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8", "replace")[:300]
        if e.code in (401, 403):
            raise AIError("TEACHIFY_AI_KEY is not valid.")
        if e.code == 429:
            raise AIError("The AI is busy or out of quota.")
        print(f"AI gateway error {e.code}: {detail}", file=sys.stderr)
        raise AIError("The AI did not respond.")
    except (urllib.error.URLError, TimeoutError):
        raise AIError("The AI can't be reached, check your internet and TEACHIFY_AI_URL.")
    except ValueError:
        raise AIError("The AI answer could not be read.")
    try:
        choice = data["choices"][0]
    except (KeyError, IndexError, TypeError):
        raise AIError("The AI gave no result.")
    if choice.get("finish_reason") == "length":
        raise AIError("This text is too long for the AI.")
    content = choice.get("message", {}).get("content")
    if isinstance(content, list):  # some gateways return content parts
        content = "".join(p.get("text", "") for p in content if isinstance(p, dict))
    return content or ""


def gateway_call(mode, title, steps):
    messages = [
        {"role": "system", "content": SYSTEM_PROMPT + GATEWAY_FORMAT},
        {"role": "user", "content": user_message(mode, title, steps)},
    ]
    reply = gateway_request(messages)
    data = parse_json_reply(reply)
    if data is None:
        messages += [
            {"role": "assistant", "content": reply},
            {"role": "user", "content": "Format jawabanmu belum sesuai. Kirim ulang HANYA objek JSON dengan bentuk yang diminta."},
        ]
        data = parse_json_reply(gateway_request(messages))
    if data is None:
        raise AIError("The AI answer could not be read.")
    return data
