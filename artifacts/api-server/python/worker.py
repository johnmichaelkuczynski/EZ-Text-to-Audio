"""Kokoro-82M worker. Speaks JSON lines on stdin/stdout; all library noise goes to stderr."""
import base64
import io
import json
import os
import re
import sys
import threading
from collections import deque

OUT = sys.stdout
sys.stdout = sys.stderr
out_lock = threading.Lock()

REPO = "hexgrad/Kokoro-82M"
RATE = 24000
CHUNK_CHARS = 400
SAMPLE_TEXT = "Hello, this is a short sample of how my voice sounds."


def send(msg):
    with out_lock:
        OUT.write(json.dumps(msg) + "\n")
        OUT.flush()


def describe(err):
    return f"{type(err).__name__}: {err}"


# ---------- text chunking (never alters text: ''.join(chunks) == text) ----------
BOUNDARY = re.compile(r'(?:[.!?\u2026]+["\'\u201d\u2019)\]]*\s+|\n+)')
ABBREV = re.compile(r"\b(?:Mr|Mrs|Ms|Dr|Prof|St|Jr|Sr|vs|etc|e\.g|i\.e)\.\s+$")


def split_chunks(text):
    sentences, start = [], 0
    for m in BOUNDARY.finditer(text):
        piece = text[start : m.end()]
        if "\n" not in m.group() and ABBREV.search(piece[-12:]):
            continue
        sentences.append(piece)
        start = m.end()
    if start < len(text):
        sentences.append(text[start:])
    chunks, current = [], ""
    for s in sentences:
        if current and len(current) + len(s) > CHUNK_CHARS:
            chunks.append(current)
            current = ""
        current += s
    if current:
        chunks.append(current)
    return chunks


# ---------- model ----------
_model = None
_pipelines = {}


def pipeline_for(voice):
    global _model
    from kokoro import KModel, KPipeline

    if _model is None:
        _model = KModel(repo_id=REPO).to("cpu").eval()
    lang = voice[0]  # 'a' American, 'b' British
    if lang not in _pipelines:
        _pipelines[lang] = KPipeline(lang_code=lang, repo_id=REPO, model=_model)
    return _pipelines[lang]


def synthesize(chunks, voice, speed, path):
    """Generator: writes one MP3, yielding the number of chunks finished."""
    import soundfile as sf

    pipeline = pipeline_for(voice)
    part = path + ".part"
    wrote = False
    try:
        with sf.SoundFile(part, "w", samplerate=RATE, channels=1, format="MP3") as mp3:
            for i, chunk in enumerate(chunks):
                if chunk.strip():
                    for result in pipeline(chunk, voice=voice, speed=speed):
                        if result.audio is not None:
                            mp3.write(result.audio.numpy())
                            wrote = True
                yield i + 1
        if not wrote:
            raise ValueError("The model produced no audio for this text (nothing speakable found).")
        os.replace(part, path)
    finally:
        if os.path.exists(part):
            os.remove(part)


# ---------- file text extraction ----------
def extract(filename, data):
    ext = os.path.splitext(filename)[1].lower()
    if ext == ".txt":
        if data[:2] in (b"\xff\xfe", b"\xfe\xff"):
            return data.decode("utf-16")
        try:
            return data.decode("utf-8-sig")
        except UnicodeDecodeError:
            return data.decode("cp1252")
    if ext == ".docx":
        from docx import Document
        from docx.table import Table

        lines = []
        for block in Document(io.BytesIO(data)).iter_inner_content():
            if isinstance(block, Table):
                lines += ["\t".join(c.text for c in row.cells) for row in block.rows]
            else:
                lines.append(block.text)
        return "\n".join(lines)
    if ext == ".pdf":
        from pypdf import PdfReader

        pages = [p.extract_text() or "" for p in PdfReader(io.BytesIO(data)).pages]
        text = "\n\n".join(pages)
        # PDFs hard-wrap lines; rejoin the ones that are clearly mid-sentence.
        text = re.sub(r"(?<=[\w,;]) *\n(?=[a-z])", " ", text)
        if not text.strip():
            raise ValueError("No text found in this PDF. It may be a scanned image.")
        return text
    raise ValueError("Unsupported file type. Please use .txt, .docx or .pdf.")


def handle_extract(req):
    try:
        text = extract(req["filename"], base64.b64decode(req["data"]))
        send({"id": req["id"], "event": "done", "text": text})
    except Exception as e:
        send({"id": req["id"], "event": "error", "error": describe(e)})


# ---------- scheduling: samples jump ahead of long jobs, between chunks ----------
samples, jobs = deque(), deque()
wake = threading.Condition()
closed = False


def read_stdin():
    global closed
    for line in sys.stdin:
        req = json.loads(line)
        if req["type"] == "extract":
            threading.Thread(target=handle_extract, args=(req,), daemon=True).start()
            continue
        with wake:
            (samples if req["type"] == "sample" else jobs).append(req)
            wake.notify()
    with wake:
        closed = True
        wake.notify()


def run_sample(req):
    try:
        if not os.path.exists(req["path"]):
            for _ in synthesize([req.get("text", SAMPLE_TEXT)], req["voice"], req.get("speed", 1.0), req["path"]):
                pass
        send({"id": req["id"], "event": "done"})
    except Exception as e:
        send({"id": req["id"], "event": "error", "error": describe(e)})


def serve():
    threading.Thread(target=read_stdin, daemon=True).start()
    current = None  # (request, generator, total)
    while True:
        with wake:
            while not (samples or jobs or current or closed):
                wake.wait()
            if closed:
                return
            sample = samples.popleft() if samples else None
            job = jobs.popleft() if not sample and not current and jobs else None
        if sample:
            run_sample(sample)
            continue
        try:
            if job:
                chunks = split_chunks(job["text"])
                current = (job, synthesize(chunks, job["voice"], job["speed"], job["path"]), len(chunks))
                send({"id": job["id"], "event": "progress", "done": 0, "total": len(chunks)})
            req, gen, total = current
            done = next(gen, None)
            if done is None:
                send({"id": req["id"], "event": "done"})
                current = None
            else:
                send({"id": req["id"], "event": "progress", "done": done, "total": total})
        except Exception as e:
            failed = current[0] if current else job
            send({"id": failed["id"], "event": "error", "error": describe(e)})
            current = None


def prefetch(voices, sample_dir):
    os.makedirs(sample_dir, exist_ok=True)
    for voice in voices:
        for _ in synthesize([SAMPLE_TEXT], voice, 1.0, os.path.join(sample_dir, f"{voice}.mp3")):
            pass
        print(f"ready: {voice}")


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--prefetch":
        prefetch(sys.argv[3:], sys.argv[2])
    else:
        serve()
