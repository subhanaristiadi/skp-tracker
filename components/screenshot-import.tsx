"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, Loader2, ScanText, Upload } from "lucide-react";
import { parseActivityScreenshotText, prepareScreenshotPixels, type ScreenshotRow } from "@/lib/activity-screenshot";

const OCR_LANGUAGES = "ind+eng";

// Status strings reported by Tesseract's logger.
const STATUS_LABELS: Record<string, string> = {
  "loading tesseract core": "Memuat mesin OCR",
  "initializing tesseract": "Menyiapkan mesin OCR",
  "loading language traineddata": "Mengunduh data bahasa",
  "initializing api": "Menyiapkan pembacaan",
  "recognizing text": "Membaca teks dari gambar",
};

type ScreenshotImportProps = {
  onUse: (text: string) => void;
  /** Indicator labels configured from the user's annual SKP PDF. */
  indicators: string[];
};

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Gambar tidak dapat dibaca."));
    reader.readAsDataURL(file);
  });
}

function loadImage(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Gambar tidak dapat dibuka."));
    image.src = source;
  });
}

/** Draws the screenshot onto a canvas and rewrites it so the time badges reach OCR. */
async function prepareImage(file: File): Promise<HTMLCanvasElement> {
  const image = await loadImage(await readAsDataUrl(file));
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;

  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas tidak tersedia di browser ini.");

  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  pixels.data.set(prepareScreenshotPixels(pixels).data);
  context.putImageData(pixels, 0, 0);

  return canvas;
}

export function ScreenshotImport({ onUse, indicators }: ScreenshotImportProps) {
  const [fileName, setFileName] = useState("");
  const noIndicators = indicators.length === 0;
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState("");
  const [rows, setRows] = useState<ScreenshotRow[]>([]);
  const [lines, setLines] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [rawText, setRawText] = useState("");
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [copied, setCopied] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const runOcr = useCallback(async (file: File) => {
    setError("");
    setLines([]);
    setRows([]);
    setWarnings([]);
    setRawText("");
    setCopied(false);
    if (indicators.length === 0) {
      setError("Daftar indikator SKP belum tersedia. Unggah PDF SKP tahunan terlebih dahulu.");
      return;
    }
    setFileName(file.name || "gambar-tempelan.png");
    setBusy(true);
    setProgress(0);
    setStatus("Menyiapkan mesin OCR");

    try {
      // Loaded on demand so the OCR engine stays out of the page's first bundle.
      const image = await prepareImage(file);
      const { createWorker } = await import("tesseract.js");
      const worker = await createWorker(OCR_LANGUAGES, undefined, {
        logger: message => {
          if (typeof message.progress === "number") setProgress(Math.round(message.progress * 100));
          const label = STATUS_LABELS[message.status];
          if (label) setStatus(label);
        },
      });

      try {
        const { data } = await worker.recognize(image);
        const result = parseActivityScreenshotText(data.text, indicators);
        setRawText(data.text);
        setRows(result.rows);
        setLines(result.lines);
        setWarnings(result.warnings);
        if (result.lines.length === 0) {
          setError("Tidak ada aktivitas yang bisa dibaca dari gambar ini. Coba potong gambar agar hanya memuat tabel aktivitas.");
        }
      } finally {
        await worker.terminate();
      }
    } catch (ocrError) {
      setError(
        ocrError instanceof Error
          ? `Pembacaan gambar gagal: ${ocrError.message}`
          : "Pembacaan gambar gagal. Periksa koneksi internet lalu coba lagi.",
      );
    } finally {
      setBusy(false);
      setStatus("");
    }
  }, [indicators]);

  // Ctrl+V anywhere on the page pastes a copied screenshot, but never steals a
  // paste aimed at the import textarea or another field.
  useEffect(() => {
    function handlePaste(event: ClipboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;

      const clipboard = event.clipboardData;
      // Chrome puts a copied image in `files`; other browsers expose it only as an item.
      const image =
        Array.from(clipboard?.files ?? []).find(file => file.type.startsWith("image/")) ??
        Array.from(clipboard?.items ?? [])
          .filter(item => item.kind === "file" && item.type.startsWith("image/"))
          .map(item => item.getAsFile())
          .find((file): file is File => file !== null);

      if (!image) return;

      event.preventDefault();
      void runOcr(image);
    }

    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [runOcr]);

  function handleDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    const file = Array.from(event.dataTransfer.files).find(item => item.type.startsWith("image/"));
    if (file) void runOcr(file);
  }

  async function copyLines() {
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Tidak dapat menyalin otomatis. Salin manual dari kotak hasil di bawah.");
    }
  }

  const missingTime = rows.some(row => !row.waktu_mulai);

  return (
    <div className="screenshot-import">
      <div
        className={`screenshot-drop${dragging ? " dragging" : ""}${busy ? " busy" : ""}`}
        onDragOver={event => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
      >
        <input
          ref={fileInputRef}
          className="visually-hidden"
          type="file"
          accept="image/*"
          disabled={busy || noIndicators}
          onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void runOcr(file);
          }}
        />
        <ScanText size={20} aria-hidden="true" />
        <div className="screenshot-drop-text">
          <strong>Konversi screenshot aktivitas</strong>
          <span className="field-hint">
            {noIndicators
              ? "Unggah PDF SKP tahunan terlebih dahulu agar indikator hasil OCR dapat dicocokkan dengan daftar indikator Anda."
              : "Pilih gambar, tempel dengan Ctrl+V, atau seret ke sini. Teks dibaca di browser Anda; pemakaian pertama mengunduh data bahasa."}
          </span>
        </div>
        <button
          className="secondary"
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={busy || noIndicators}
        >
          {busy ? <Loader2 size={15} className="spin" aria-hidden="true" /> : <Upload size={15} aria-hidden="true" />}
          {busy ? "Memproses..." : "Pilih gambar"}
        </button>
      </div>

      {busy && (
        <div className="ocr-progress" role="status" aria-live="polite">
          <div className="ocr-progress-track">
            <span className="ocr-progress-fill" style={{ width: `${Math.max(progress, 3)}%` }} />
          </div>
          <span className="field-hint">
            {status}
            {progress > 0 ? ` · ${progress}%` : ""}
          </span>
        </div>
      )}

      {fileName && !busy && <p className="field-hint">Berkas: {fileName}</p>}
      {error && <p className="alert error" role="alert">{error}</p>}

      {lines.length > 0 && (
        <div className="ocr-result">
          <div className="ocr-result-head">
            <strong>{lines.length} aktivitas terbaca</strong>
            <div className="ocr-result-actions">
              <button className="secondary compact-button" type="button" onClick={copyLines}>
                {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                {copied ? "Tersalin" : "Salin"}
              </button>
              <button className="primary compact-button" type="button" onClick={() => onUse(lines.join("\n"))}>
                Isi ke formulir impor
              </button>
            </div>
          </div>
          <pre className="ocr-lines">{lines.join("\n")}</pre>
          {missingTime && (
            <p className="field-hint">
              Sebagian jam tidak terbaca dari gambar ini. Lengkapi lewat tombol Edit setelah aktivitas tersimpan.
            </p>
          )}
        </div>
      )}

      {warnings.length > 0 && (
        <div className="ocr-warnings">
          <strong>Perlu diperiksa</strong>
          <ul>
            {warnings.map(warning => <li key={warning}>{warning}</li>)}
          </ul>
        </div>
      )}

      {rawText && (
        <details className="ocr-raw">
          <summary>Teks mentah hasil OCR</summary>
          <pre>{rawText}</pre>
        </details>
      )}
    </div>
  );
}
