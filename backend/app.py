from __future__ import annotations

import io
import ipaddress
import re
import shutil
import socket
import time
from pathlib import Path
from typing import Annotated
from urllib.parse import urljoin, urlparse

import httpx
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from markitdown import MarkItDown, StreamInfo
from pydantic import BaseModel, Field

MAX_BYTES = 50 * 1024 * 1024
MAX_BATCH_BYTES = 200 * 1024 * 1024
MAX_FILES = 30
MAX_URL_BYTES = 50 * 1024 * 1024
MAX_REDIRECTS = 5
IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".tif", ".tiff", ".bmp", ".heic"}

app = FastAPI(title="MarkItDown Studio API", version="2.0.0", docs_url=None, redoc_url=None)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000", "http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)

converter = MarkItDown(enable_plugins=False)


class UrlRequest(BaseModel):
    url: str = Field(min_length=8, max_length=2048)


def clean_filename(value: str | None) -> str:
    name = Path((value or "document").replace("\\", "/")).name
    cleaned = re.sub(r"[^\w.()\- ]+", "_", name, flags=re.UNICODE).strip(" .")
    return cleaned[:180] or "document"


def output_name(source: str) -> str:
    stem = Path(source).stem or "converted"
    return f"{stem}.md"


def validate_public_host(hostname: str, port: int) -> None:
    if hostname.lower() == "localhost":
        raise HTTPException(400, "Local and private-network URLs are not allowed")
    try:
        addresses = socket.getaddrinfo(hostname, port, type=socket.SOCK_STREAM)
    except socket.gaierror as exc:
        raise HTTPException(400, "That host could not be resolved") from exc
    if not addresses:
        raise HTTPException(400, "That host could not be resolved")
    for result in addresses:
        address = ipaddress.ip_address(result[4][0].split("%")[0])
        if not address.is_global:
            raise HTTPException(400, "Local and private-network URLs are not allowed")


def safe_public_url(value: str) -> str:
    parsed = urlparse(value)
    if parsed.scheme not in {"http", "https"} or not parsed.hostname or parsed.username or parsed.password:
        raise HTTPException(400, "Enter a public http:// or https:// URL without embedded credentials")
    validate_public_host(parsed.hostname, parsed.port or (443 if parsed.scheme == "https" else 80))
    return value


def fetch_public_url(value: str) -> tuple[bytes, str, str | None]:
    current = safe_public_url(value)
    headers = {"User-Agent": "MarkItDown-Studio/2.0", "Accept": "*/*"}
    try:
        with httpx.Client(follow_redirects=False, timeout=httpx.Timeout(20.0, connect=8.0), trust_env=False) as client:
            for _ in range(MAX_REDIRECTS + 1):
                safe_public_url(current)
                with client.stream("GET", current, headers=headers) as response:
                    if response.status_code in {301, 302, 303, 307, 308}:
                        location = response.headers.get("location")
                        if not location:
                            raise HTTPException(422, "The remote server returned an invalid redirect")
                        current = urljoin(current, location)
                        continue
                    response.raise_for_status()
                    declared = response.headers.get("content-length")
                    if declared and int(declared) > MAX_URL_BYTES:
                        raise HTTPException(413, "The remote content exceeds the 50 MB limit")
                    body = bytearray()
                    for chunk in response.iter_bytes():
                        body.extend(chunk)
                        if len(body) > MAX_URL_BYTES:
                            raise HTTPException(413, "The remote content exceeds the 50 MB limit")
                    return bytes(body), current, response.headers.get("content-type", "").split(";", 1)[0] or None
            raise HTTPException(422, "The URL redirected too many times")
    except HTTPException:
        raise
    except (httpx.HTTPError, ValueError) as exc:
        raise HTTPException(422, "The remote content could not be downloaded safely") from exc


async def read_upload(file: UploadFile) -> tuple[str, bytes, str | None]:
    filename = clean_filename(file.filename)
    data = await file.read(MAX_BYTES + 1)
    await file.close()
    if len(data) > MAX_BYTES:
        raise HTTPException(413, f"{filename} exceeds the 50 MB per-file limit")
    if not data:
        raise HTTPException(400, f"{filename} is empty")
    return filename, data, file.content_type


def convert_bytes(data: bytes, filename: str, content_type: str | None) -> tuple[str, str | None]:
    try:
        result = converter.convert_stream(
            io.BytesIO(data),
            stream_info=StreamInfo(filename=filename, extension=Path(filename).suffix.lower() or None, mimetype=content_type),
        )
        return result.markdown or "", result.title
    except Exception as exc:
        raise HTTPException(422, f"MarkItDown could not convert {filename}") from exc


def filename_page_number(filename: str) -> int | None:
    stem = Path(filename).stem
    patterns = (
        r"(?i)(?:page|pg|p)[\s_.-]*0*(\d{1,5})(?:\D|$)",
        r"(?i)0*(\d{1,5})\s*(?:of|\/)[\s]*\d{1,5}(?:\D|$)",
        r"(?:^|[\s_.-])0*(\d{1,4})$",
    )
    for pattern in patterns:
        match = re.search(pattern, stem)
        if match:
            return int(match.group(1))
    return None


def ocr_page_number(data: bytes, filename: str) -> int | None:
    if Path(filename).suffix.lower() not in IMAGE_EXTENSIONS or not shutil.which("tesseract"):
        return None
    try:
        import pytesseract
        from PIL import Image, ImageOps

        image = Image.open(io.BytesIO(data))
        image = ImageOps.exif_transpose(image).convert("L")
        width, height = image.size
        crops = (image.crop((0, 0, width, max(1, height // 4))), image.crop((0, height * 3 // 4, width, height)))
        text = "\n".join(pytesseract.image_to_string(crop, config="--psm 6") for crop in crops)
        for pattern in (r"(?i)\b(?:page|pg|p)\s*[#:]?\s*(\d{1,5})\b", r"\b(\d{1,5})\s*(?:of|/)\s*\d{1,5}\b"):
            match = re.search(pattern, text)
            if match:
                return int(match.group(1))
    except Exception:
        return None
    return None


def sort_metadata(data: bytes, filename: str, original_index: int) -> tuple[int, str]:
    from_name = filename_page_number(filename)
    if from_name is not None:
        return from_name, "filename"
    from_ocr = ocr_page_number(data, filename)
    if from_ocr is not None:
        return from_ocr, "page label"
    return original_index + 1, "upload order"


@app.get("/api/health")
def health() -> dict[str, object]:
    return {"status": "ok", "ocr_available": bool(shutil.which("tesseract"))}


@app.post("/api/convert/files")
async def convert_files(files: Annotated[list[UploadFile], File(...)]) -> dict[str, object]:
    started = time.perf_counter()
    if not files or len(files) > MAX_FILES:
        raise HTTPException(400, f"Choose between 1 and {MAX_FILES} files")
    uploads = [await read_upload(file) for file in files]
    total_bytes = sum(len(data) for _, data, _ in uploads)
    if total_bytes > MAX_BATCH_BYTES:
        raise HTTPException(413, "The batch exceeds the 200 MB total limit")

    prepared = []
    for index, (filename, data, content_type) in enumerate(uploads):
        page_number, sort_source = sort_metadata(data, filename, index)
        prepared.append((page_number, index, sort_source, filename, data, content_type))
    prepared.sort(key=lambda item: (item[0], item[1]))

    items = []
    for position, (page_number, _, sort_source, filename, data, content_type) in enumerate(prepared, 1):
        markdown, title = convert_bytes(data, filename, content_type)
        items.append({
            "filename": output_name(filename), "source_name": filename, "markdown": markdown, "title": title,
            "position": position, "detected_page": page_number if sort_source != "upload order" else None, "sort_source": sort_source,
        })

    combined = "\n\n---\n\n".join(
        f"<!-- Source {item['position']}: {item['source_name']} -->\n\n{item['markdown']}" for item in items
    )
    batch_name = output_name(Path(items[0]["source_name"]).stem + ("-combined" if len(items) > 1 else ""))
    return {"items": items, "markdown": combined, "filename": batch_name, "elapsed_ms": round((time.perf_counter() - started) * 1000)}


@app.post("/api/convert/file")
async def convert_file(file: UploadFile = File(...)) -> dict[str, object]:
    response = await convert_files([file])
    item = response["items"][0]
    return {"markdown": item["markdown"], "filename": item["filename"], "title": item["title"], "elapsed_ms": response["elapsed_ms"]}


@app.post("/api/convert/url")
def convert_url(payload: UrlRequest) -> dict[str, object]:
    started = time.perf_counter()
    data, final_url, content_type = fetch_public_url(payload.url.strip())
    parsed = urlparse(final_url)
    source_name = clean_filename(Path(parsed.path).name or parsed.hostname or "web-page")
    markdown, title = convert_bytes(data, source_name, content_type)
    return {"markdown": markdown, "filename": output_name(source_name), "title": title, "elapsed_ms": round((time.perf_counter() - started) * 1000)}
