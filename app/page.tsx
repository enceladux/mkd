"use client";

import { ChangeEvent, DragEvent, FormEvent, useMemo, useRef, useState } from "react";
import Link from "next/link";

const API_BASE = "http://127.0.0.1:8788";
const MAX_BYTES = 50 * 1024 * 1024;
const MAX_BATCH_BYTES = 200 * 1024 * 1024;
const MAX_FILES = 30;

type Mode = "file" | "url";
type View = "preview" | "source";
type ResultItem = { filename: string; source_name: string; markdown: string; position: number; detected_page: number | null; sort_source: string };

const starterMarkdown = `# Your documents, distilled.

Drop in one file or a complete batch. Screenshot pages are placed in reading order automatically when page labels are available.

## One clean workflow

- Convert up to 30 files at once
- Combine pages into one Markdown document
- Review or download every result

> Files are processed on your computer by the local MarkItDown service.`;

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
}

function filenameToMarkdown(name: string) {
  return `${name.replace(/\.[^.]+$/, "") || "document"}.md`;
}

function InlineText({ text }: { text: string }) {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g);
  return <>{parts.map((part, index) => {
    if (part.startsWith("`") && part.endsWith("`")) return <code key={index}>{part.slice(1, -1)}</code>;
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>;
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link) return <a key={index} href={link[2]} target="_blank" rel="noreferrer">{link[1]}</a>;
    return part;
  })}</>;
}

function MarkdownPreview({ markdown }: { markdown: string }) {
  const lines = markdown.split("\n");
  let inCode = false;
  let code: string[] = [];
  const content: React.ReactNode[] = [];
  lines.forEach((line, index) => {
    if (line.trim().startsWith("```")) {
      if (inCode) { content.push(<pre key={`code-${index}`}><code>{code.join("\n")}</code></pre>); code = []; }
      inCode = !inCode; return;
    }
    if (inCode) { code.push(line); return; }
    if (line.startsWith("### ")) content.push(<h3 key={index}><InlineText text={line.slice(4)} /></h3>);
    else if (line.startsWith("## ")) content.push(<h2 key={index}><InlineText text={line.slice(3)} /></h2>);
    else if (line.startsWith("# ")) content.push(<h1 key={index}><InlineText text={line.slice(2)} /></h1>);
    else if (/^[-*] /.test(line)) content.push(<div className="preview-list" key={index}><span>•</span><p><InlineText text={line.slice(2)} /></p></div>);
    else if (/^\d+\. /.test(line)) content.push(<div className="preview-list" key={index}><span>{line.match(/^\d+/)?.[0]}.</span><p><InlineText text={line.replace(/^\d+\. /, "")} /></p></div>);
    else if (line.startsWith("> ")) content.push(<blockquote key={index}><InlineText text={line.slice(2)} /></blockquote>);
    else if (line.trim() === "---") content.push(<hr key={index} />);
    else if (line.trim().startsWith("<!--")) return;
    else if (line.trim()) content.push(<p key={index}><InlineText text={line} /></p>);
    else content.push(<div className="preview-gap" key={index} />);
  });
  if (code.length) content.push(<pre key="code-last"><code>{code.join("\n")}</code></pre>);
  return <div className="markdown-preview">{content}</div>;
}

export default function Home() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<Mode>("file");
  const [view, setView] = useState<View>("preview");
  const [files, setFiles] = useState<File[]>([]);
  const [results, setResults] = useState<ResultItem[]>([]);
  const [selectedResult, setSelectedResult] = useState(-1);
  const [url, setUrl] = useState("");
  const [markdown, setMarkdown] = useState(starterMarkdown);
  const [resultName, setResultName] = useState("welcome.md");
  const [status, setStatus] = useState<"idle" | "working" | "done" | "error">("idle");
  const [message, setMessage] = useState("Ready when you are");
  const [dragging, setDragging] = useState(false);
  const [copied, setCopied] = useState(false);

  const totalBytes = useMemo(() => files.reduce((sum, file) => sum + file.size, 0), [files]);
  const stats = useMemo(() => ({ words: markdown.trim() ? markdown.trim().split(/\s+/).length : 0, chars: markdown.length }), [markdown]);

  function chooseFiles(incoming: File[]) {
    const next = [...files];
    for (const file of incoming) {
      if (!next.some((item) => item.name === file.name && item.size === file.size && item.lastModified === file.lastModified)) next.push(file);
    }
    if (next.length > MAX_FILES) { setStatus("error"); setMessage(`Choose no more than ${MAX_FILES} files`); return; }
    const tooLarge = next.find((file) => file.size > MAX_BYTES);
    if (tooLarge) { setStatus("error"); setMessage(`${tooLarge.name} is over the 50 MB per-file limit`); return; }
    if (next.reduce((sum, file) => sum + file.size, 0) > MAX_BATCH_BYTES) { setStatus("error"); setMessage("This batch is over the 200 MB total limit"); return; }
    setFiles(next);
    setResults([]);
    setResultName(next.length > 1 ? "combined.md" : filenameToMarkdown(next[0]?.name || "document"));
    setStatus("idle");
    setMessage(`${next.length} ${next.length === 1 ? "file" : "files"} ready · ${formatBytes(next.reduce((sum, file) => sum + file.size, 0))}`);
    if (inputRef.current) inputRef.current.value = "";
  }

  function removeFile(index: number) {
    const next = files.filter((_, itemIndex) => itemIndex !== index);
    setFiles(next); setResults([]); setStatus("idle");
    setMessage(next.length ? `${next.length} ${next.length === 1 ? "file" : "files"} ready` : "Ready when you are");
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault(); setDragging(false); chooseFiles(Array.from(event.dataTransfer.files || []));
  }

  function showResult(index: number) {
    if (index < 0) {
      const combined = results.map((item) => `<!-- Source ${item.position}: ${item.source_name} -->\n\n${item.markdown}`).join("\n\n---\n\n");
      setMarkdown(combined); setResultName(results.length > 1 ? "combined.md" : results[0]?.filename || "converted.md");
    } else {
      setMarkdown(results[index].markdown); setResultName(results[index].filename);
    }
    setSelectedResult(index);
  }

  async function convert(event: FormEvent) {
    event.preventDefault();
    if (mode === "file" && !files.length) { setStatus("error"); setMessage("Choose at least one file first"); return; }
    if (mode === "url" && !url.trim()) { setStatus("error"); setMessage("Paste a URL first"); return; }
    setStatus("working");
    setMessage(mode === "file" ? `Converting and ordering ${files.length} ${files.length === 1 ? "file" : "files"}…` : "Fetching the page safely…");
    try {
      let response: Response;
      if (mode === "file") {
        const body = new FormData(); files.forEach((file) => body.append("files", file));
        response = await fetch(`${API_BASE}/api/convert/files`, { method: "POST", body });
      } else {
        response = await fetch(`${API_BASE}/api/convert/url`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: url.trim() }) });
      }
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Conversion failed");
      setMarkdown(data.markdown || ""); setResultName(data.filename || resultName);
      setResults(data.items || []); setSelectedResult(-1); setStatus("done");
      setMessage(mode === "file" && files.length > 1 ? `${files.length} files converted and ordered in ${data.elapsed_ms} ms` : `Converted in ${data.elapsed_ms} ms`);
      setView("preview");
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof TypeError ? "The local converter is offline — run ./start.sh" : error instanceof Error ? error.message : "Conversion failed");
    }
  }

  async function copyMarkdown() { await navigator.clipboard.writeText(markdown); setCopied(true); window.setTimeout(() => setCopied(false), 1400); }
  function downloadMarkdown() {
    const objectUrl = URL.createObjectURL(new Blob([markdown], { type: "text/markdown;charset=utf-8" }));
    const anchor = document.createElement("a"); anchor.href = objectUrl; anchor.download = resultName; anchor.click(); URL.revokeObjectURL(objectUrl);
  }

  return <main className="app-shell">
    <header className="topbar">
      <Link className="brand" href="/" aria-label="MarkItDown Studio home"><span className="brand-mark"><span>M</span><i>↓</i></span><span>MarkItDown <em>Studio</em></span></Link>
      <div className="local-pill"><span className="pulse" /> Private local workspace</div>
      <a className="github-link" href="https://github.com/microsoft/markitdown" target="_blank" rel="noreferrer"><span className="github-dot">⌘</span> View engine <span>↗</span></a>
    </header>

    <section className="hero">
      <div className="eyebrow"><span>✦</span> Batch workspace · built on Microsoft MarkItDown</div>
      <h1>Turn almost anything<br />into <span>useful Markdown.</span></h1>
      <p>Documents, screenshot sequences, media, and web pages in. Clean, ordered Markdown out—all from your machine.</p>
    </section>

    <form className="workspace" onSubmit={convert}>
      <section className="input-panel">
        <div className="panel-heading"><div><span className="step">01</span><h2>Choose your sources</h2></div><span className="support-label">30 files · 200 MB</span></div>
        <div className="tabs" role="tablist" aria-label="Source type">
          <button type="button" className={mode === "file" ? "active" : ""} onClick={() => setMode("file")}><span>▱</span> Upload files</button>
          <button type="button" className={mode === "url" ? "active" : ""} onClick={() => setMode("url")}><span>↗</span> Paste URL</button>
        </div>

        {mode === "file" ? <>
          <div className={`dropzone ${dragging ? "dragging" : ""} ${files.length ? "has-file" : ""}`} onDragOver={(e) => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={onDrop} onClick={() => inputRef.current?.click()} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") inputRef.current?.click(); }}>
            <input ref={inputRef} type="file" multiple onChange={(e: ChangeEvent<HTMLInputElement>) => chooseFiles(Array.from(e.target.files || []))} />
            <div className="upload-icon"><span>↑</span></div>
            <h3>{files.length ? "Add more files" : "Drop files or screenshots here"}</h3>
            <p>{files.length ? `${files.length} selected · ${formatBytes(totalBytes)}` : "Select a whole sequence at once—we’ll find the reading order"}</p>
            <div className="file-types"><span>PDF</span><span>DOCX</span><span>PPTX</span><span>XLSX</span><span>IMAGES</span><span>+ more</span></div>
          </div>
          {files.length > 0 && <div className="file-queue" aria-label="Selected files">
            {files.map((file, index) => <div className="queue-item" key={`${file.name}-${file.lastModified}`}><span className="queue-order">{index + 1}</span><div><strong>{file.name}</strong><small>{formatBytes(file.size)}</small></div><button type="button" onClick={() => removeFile(index)} aria-label={`Remove ${file.name}`}>×</button></div>)}
          </div>}
          <p className="ordering-note"><span>⌁</span> Screenshot order is detected from page labels and filenames; otherwise upload order is preserved.</p>
        </> : <div className="url-box"><label htmlFor="source-url">Public web page, document, or YouTube URL</label><div><span>↗</span><input id="source-url" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com/document" /></div><p>Redirects are checked and private-network destinations are blocked.</p></div>}

        <button className="convert-button" type="submit" disabled={status === "working"}>{status === "working" ? <><span className="spinner" /> Converting…</> : <>Convert to Markdown <span>→</span></>}</button>
        <div className={`status-line ${status}`} role="status"><span />{message}</div>
      </section>

      <section className="output-panel">
        <div className="panel-heading output-heading"><div><span className="step">02</span><h2>Your Markdown</h2></div><div className="output-actions"><button type="button" onClick={copyMarkdown} aria-label="Copy Markdown">{copied ? "Copied!" : "Copy"}</button><button type="button" className="download-button" onClick={downloadMarkdown}>Download <span>↓</span></button></div></div>
        {results.length > 1 && <div className="result-tabs" aria-label="Converted documents"><button type="button" className={selectedResult === -1 ? "active" : ""} onClick={() => showResult(-1)}>Combined</button>{results.map((item, index) => <button type="button" className={selectedResult === index ? "active" : ""} onClick={() => showResult(index)} key={`${item.source_name}-${index}`} title={item.source_name}><span>{item.position}</span>{item.detected_page ? `Page ${item.detected_page}` : item.source_name}</button>)}</div>}
        <div className="document-bar"><div><span className="md-icon">MD</span><strong>{resultName}</strong></div><div className="view-switcher"><button type="button" className={view === "preview" ? "active" : ""} onClick={() => setView("preview")}>Preview</button><button type="button" className={view === "source" ? "active" : ""} onClick={() => setView("source")}>Source</button></div></div>
        <div className="output-content">{view === "preview" ? <MarkdownPreview markdown={markdown} /> : <textarea aria-label="Markdown source" value={markdown} onChange={(e) => setMarkdown(e.target.value)} spellCheck={false} />}</div>
        <footer className="output-footer"><span>{stats.words.toLocaleString()} words</span><span>{stats.chars.toLocaleString()} characters</span>{results.length > 1 && <span>{results.length} sources</span>}<span className="encoding">UTF-8</span></footer>
      </section>
    </form>

    <section className="format-strip"><p>One workspace for</p><div><span><b>▤</b> Documents</span><span><b>▦</b> Spreadsheets</span><span><b>◫</b> Presentations</span><span><b>◉</b> Screenshots & media</span><span><b>↗</b> Web pages</span><span><b>◇</b> Archives</span></div></section>
    <footer className="site-footer"><span>Powered by <a href="https://github.com/microsoft/markitdown" target="_blank" rel="noreferrer">Microsoft MarkItDown</a></span><span>Your files stay on your machine.</span></footer>
  </main>;
}
