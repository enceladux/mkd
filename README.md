# MarkItDown Studio

A polished, private local interface for [Microsoft MarkItDown](https://github.com/microsoft/markitdown). Convert one file or a batch of up to 30 files, automatically order screenshot pages, combine the output, inspect individual results, or safely convert a public URL.

## Run locally

Requirements: Python 3.10–3.14, Node.js 22+, and pnpm. Install [Tesseract OCR](https://tesseract-ocr.github.io/) for screenshot page-label detection (`brew install tesseract` on macOS); filename-based ordering works without it.

```bash
chmod +x start.sh
./start.sh
```

Open the local address printed in the terminal (normally `http://localhost:3000`). The first run installs the Python dependencies into `.venv`.

## Development

Run the two services in separate terminals:

```bash
.venv/bin/uvicorn backend.app:app --host 127.0.0.1 --port 8788 --reload
pnpm run dev
```

The API accepts up to 30 files, 50 MB each and 200 MB per batch. Explicit page numbers in filenames are used first; images are then checked for printed page labels when Tesseract is available; otherwise upload order is preserved. URL conversion checks every redirect, rejects embedded credentials and private-network targets, limits downloads to 50 MB, and uses bounded timeouts.

## Security model

- Both services bind to the local machine only.
- Uploaded files are processed in memory and are not retained by the app.
- MarkItDown plugins and API documentation endpoints are disabled.
- URL conversion blocks non-public destinations, including redirect targets.
- Browser origins, request sizes, redirect count, and remote request time are restricted.
