import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("defines the complete MarkItDown workspace", async () => {
  const [page, layout] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
  ]);
  assert.match(layout, /title: "MarkItDown Studio — local document converter"/i);
  assert.match(page, /Turn almost anything/);
  assert.match(page, /Choose your sources/);
  assert.match(page, /Upload files/);
  assert.match(page, /Paste URL/);
  assert.match(page, /Your Markdown/);
  assert.match(page, /Download/);
  assert.doesNotMatch(page, /codex-preview|react-loading-skeleton|Your site is taking shape/i);
});

test("keeps conversion wired to the local protected API", async () => {
  const [page, backend, packageJson] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../backend/app.py", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
  ]);
  assert.match(page, /http:\/\/127\.0\.0\.1:8788/);
  assert.match(page, /\/api\/convert\/file/);
  assert.match(page, /\/api\/convert\/files/);
  assert.match(page, /multiple/);
  assert.match(page, /\/api\/convert\/url/);
  assert.match(page, /navigator\.clipboard\.writeText/);
  assert.match(backend, /MAX_BYTES = 50 \* 1024 \* 1024/);
  assert.match(backend, /MAX_FILES = 30/);
  assert.match(backend, /fetch_public_url/);
  assert.match(backend, /is_global/);
  assert.match(backend, /ocr_page_number/);
  assert.match(backend, /convert_stream/);
  assert.doesNotMatch(packageJson, /react-loading-skeleton/);
});
