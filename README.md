# MarkItDown Studio

A polished, private local interface for [Microsoft MarkItDown](https://github.com/microsoft/markitdown).

[![CI](https://github.com/enceladux/mkd/actions/workflows/ci.yml/badge.svg)](https://github.com/enceladux/mkd/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-2563eb.svg)](LICENSE)
[![Runs locally](https://img.shields.io/badge/privacy-runs%20locally-0f766e.svg)](#security-model)

Convert one file or a batch of up to 30 files, automatically order screenshot pages, combine the output, inspect individual results, or safely convert a public URL.

## Features

- Convert documents, spreadsheets, presentations, PDFs, images, audio, archives, and web pages to Markdown.
- Process up to 30 files at once and download individual or combined results.
- Sort screenshots by page numbers found in filenames or printed on the page.
- Keep processing local; uploaded files and converted text are not stored by the app.
- Use a calm blue interface that works on desktop and mobile.

## Contents

- [Easiest installation](#easiest-installation)
- [Using the app](#using-the-app)
- [Updating](#updating)
- [Development](#development)
- [Project structure](#project-structure)
- [Security model](#security-model)
- [Contributing](#contributing)

## Easiest installation

### macOS — copy and paste

```bash
brew install git node python@3.12 pnpm tesseract && git clone https://github.com/enceladux/mkd.git && cd mkd && ./start.sh
```

That single command installs the requirements, downloads MarkItDown Studio, sets it up, and starts it. Open [http://localhost:3000](http://localhost:3000). On later visits, open Terminal in the `mkd` folder and run `./start.sh`.

If Homebrew is not installed, get it from [brew.sh](https://brew.sh/) first.

### Windows

1. Install [Git](https://git-scm.com/download/win), [Python 3](https://www.python.org/downloads/windows/), and [Node.js 22 LTS](https://nodejs.org/).
2. Open PowerShell and run:

```powershell
npm install --global pnpm
git clone https://github.com/enceladux/mkd.git
cd mkd
.\start.ps1
```

Then open [http://localhost:3000](http://localhost:3000). If Windows blocks the script, run `Set-ExecutionPolicy -Scope Process Bypass` in that PowerShell window and try again.

### Linux

Install Git, Python 3.10+, Node.js 22+, and pnpm using your distribution's package manager, then run:

```bash
git clone https://github.com/enceladux/mkd.git
cd mkd
./start.sh
```

The launch scripts automatically create the Python environment, download all app dependencies on the first run, and start both local services. [Tesseract OCR](https://tesseract-ocr.github.io/) is optional but recommended for detecting page numbers printed inside screenshots; filename-based ordering works without it.

## Using the app

1. Open [http://localhost:3000](http://localhost:3000).
2. Drop files into the upload area, or switch to **Paste URL**.
3. Review the generated Markdown, copy it, or download the result.

For screenshot batches, names such as `page-01.png`, `page-02.png`, and `page-03.png` give the most predictable ordering.

## Updating

From the `mkd` folder:

```bash
git pull
./start.sh
```

Your uploaded files and converted text are not stored by the application.

## Development

### Requirements

- Python 3.10–3.14
- Node.js 22+
- pnpm 11+
- Tesseract OCR (optional)

Install dependencies once:

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
pnpm install --frozen-lockfile
```

Run the two services in separate terminals:

```bash
.venv/bin/uvicorn backend.app:app --host 127.0.0.1 --port 8788 --reload
pnpm run dev
```

Useful checks:

```bash
pnpm lint
pnpm test
```

The API accepts up to 30 files, 50 MB each and 200 MB per batch. Explicit page numbers in filenames are used first; images are then checked for printed page labels when Tesseract is available; otherwise upload order is preserved. URL conversion checks every redirect, rejects embedded credentials and private-network targets, limits downloads to 50 MB, and uses bounded timeouts.

## Project structure

```text
app/                 React UI and styles
backend/             Local FastAPI conversion service
build/               Build integration used by the frontend
docs/                Architecture and project documentation
public/              Static icons and assets
tests/               Automated frontend integration checks
worker/              Local frontend worker entry point
.github/              CI, dependency updates, and contribution templates
start.sh              macOS and Linux launcher
start.ps1             Windows launcher
```

See [Architecture](docs/ARCHITECTURE.md) for the request flow and component responsibilities.

## Security model

- Both services bind to the local machine only.
- Uploaded files are processed in memory and are not retained by the app.
- MarkItDown plugins and API documentation endpoints are disabled.
- URL conversion blocks non-public destinations, including redirect targets.
- Browser origins, request sizes, redirect count, and remote request time are restricted.

Please report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).

## Contributing

Bug reports, feature ideas, and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) before making a change.

MarkItDown Studio is available under the [MIT License](LICENSE).
