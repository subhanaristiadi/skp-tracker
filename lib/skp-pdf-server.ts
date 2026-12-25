import { getDocument, Util } from "pdfjs-dist/legacy/build/pdf.mjs";
import { WorkerMessageHandler } from "pdfjs-dist/legacy/build/pdf.worker.mjs";
import type { PdfPageSpans } from "./skp-pdf";

export const MAX_SKP_PDF_PAGES = 30;

// PDF.js otherwise loads its worker with a dynamic import that serverless
// bundlers do not trace, so the worker file is missing at runtime. Registering
// the statically imported worker makes the server bundle include it.
const workerGlobal = globalThis as typeof globalThis & {
  pdfjsWorker?: { WorkerMessageHandler: unknown };
};
workerGlobal.pdfjsWorker ??= { WorkerMessageHandler };

export async function readSkpPdfPages(bytes: Uint8Array): Promise<PdfPageSpans[]> {
  // The legacy build runs in Node without a browser worker.
  const loadingTask = getDocument({
    data: bytes,
    useWorkerFetch: false,
    useSystemFonts: false,
    disableFontFace: true,
    verbosity: 0,
  });

  const pdf = await loadingTask.promise;
  try {
    if (pdf.numPages > MAX_SKP_PDF_PAGES) {
      throw new Error("PDF terlalu panjang untuk dibaca.");
    }

    const pages: PdfPageSpans[] = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const spans: PdfPageSpans["spans"] = [];

      for (const item of content.items) {
        if (!("str" in item)) continue;
        const text = item.str.replace(/\s+/g, " ").trim();
        if (!text) continue;

        const transform = Util.transform(viewport.transform, item.transform);
        const x = transform[4];
        const y = transform[5];
        spans.push({
          text,
          x0: x,
          x1: x + item.width,
          y,
          height: item.height || Math.abs(transform[3]) || 10,
        });
      }

      pages.push({ pageNumber, width: viewport.width, height: viewport.height, spans });
      page.cleanup();
    }
    return pages;
  } finally {
    await loadingTask.destroy();
  }
}
