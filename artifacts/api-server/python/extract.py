"""Reads an uploaded file on stdin and prints its text. Usage: extract.py FILENAME"""
import io
import os
import re
import sys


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


if __name__ == "__main__":
    try:
        sys.stdout.buffer.write(extract(sys.argv[1], sys.stdin.buffer.read()).encode("utf-8", "replace"))
    except Exception as e:
        sys.stderr.write(f"{type(e).__name__}: {e}")
        sys.exit(1)
