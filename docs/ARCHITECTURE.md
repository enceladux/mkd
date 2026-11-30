# Architecture

MarkItDown Studio has two local services: a React frontend and a FastAPI conversion API. Both bind to loopback addresses and are started together by the platform launch script.

```text
Browser (localhost:3000)
        |
        | files or public URL
        v
FastAPI (127.0.0.1:8788)
        |
        | validated in-memory input
        v
Microsoft MarkItDown
        |
        v
Markdown response in the browser
```

## Frontend

The `app/` directory contains the React interface. It handles file selection, client-side status, result previews, clipboard operations, and downloads. It sends conversion requests only to the loopback API.

Vinext and Vite build the frontend. The supporting integration lives in `build/`, `worker/`, `vite.config.ts`, and `.openai/hosting.json`.

## Backend

`backend/app.py` owns the conversion boundary:

- validates file counts and request sizes;
- sanitizes filenames;
- orders screenshots from filenames or OCR page labels;
- restricts URL conversion to public HTTP and HTTPS destinations;
- follows redirects only after validating each destination; and
- converts inputs in memory through Microsoft MarkItDown.

The API intentionally disables interactive documentation and MarkItDown plugins. See [SECURITY.md](../SECURITY.md) for reporting and deployment guidance.

## Request limits

| Limit | Value |
| --- | ---: |
| Files per batch | 30 |
| Size per file | 50 MB |
| Total batch size | 200 MB |
| Remote URL response | 50 MB |
| Remote redirects | 5 |

## Launchers

`start.sh` supports macOS and Linux. `start.ps1` supports Windows. Each launcher creates `.venv`, installs pinned dependencies, starts the API on port 8788, and starts the UI on port 3000.
