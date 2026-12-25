/**
 * Extracts SKP indicators from the annual SKP PDF's "HASIL KERJA" table.
 *
 * The table has separate columns for ASPEK and INDIKATOR KINERJA INDIVIDU under
 * the "A. UTAMA" and "B. TAMBAHAN" sections. This module works only on text
 * spans that already carry page coordinates, so it stays independent from the
 * PDF reader and can be tested with plain data.
 */

export type PdfTextSpan = {
  text: string;
  /** Left edge in page coordinates (points, origin top-left). */
  x0: number;
  /** Right edge in page coordinates. */
  x1: number;
  /** Text baseline in page coordinates (points, origin top-left). */
  y: number;
  /** Font height in points. */
  height: number;
};

export type PdfPageSpans = {
  pageNumber: number;
  width: number;
  height: number;
  spans: PdfTextSpan[];
};

export type SkpPdfIndicator = {
  aspek: string;
  indikator: string;
};

type Span = PdfTextSpan & { cx: number };
type Band = { x0: number; x1: number };

type PageColumns = {
  no: Band;
  aspek: Band;
  indikator: Band;
};

type TableHeader = {
  aspek: Span;
  indikator: Span[];
  headerBottom: number;
};

const EDGE_NOISE = /^[\s.,;:=+*_|–—»«“”"'`~-]+|[\s.,;:=+*_|–—»«“”"'`~-]+$/g;
const FOOTER_TEXT = /^(?:https?:\/\/|www\.)|\d+\s+of\s+\d+$|^\d{1,2}\/\d{1,2}\/\d{4}/i;
const ROW_NUMBER = /^\d{1,3}\.?$/;
const CONTINUATION_TOP = 16;

function normalizeText(text: string): string {
  return text
    .replace(/[\u00ad\u200b-\u200d\ufeff]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function asSpan(span: PdfTextSpan): Span {
  return { ...span, cx: (span.x0 + span.x1) / 2 };
}

function findTableHeader(spans: Span[]): TableHeader | null {
  const aspekCandidates = spans.filter(span => {
    const text = normalizeText(span.text);
    return text.length <= 24 && /(^|\s)ASPEK(\s|$)/i.test(text);
  });

  for (const aspek of aspekCandidates) {
    const tolerance = Math.max(aspek.height, 8) * 3.5;
    const nearby = spans.filter(span => Math.abs(span.y - aspek.y) <= tolerance);
    const indikator: Span[] = [];

    for (const span of nearby) {
      const text = normalizeText(span.text);
      if (/INDIKATOR/i.test(text) && /INDIVIDU/i.test(text)) {
        indikator.push(span);
      } else if (/^INDIKATOR\b/i.test(text) || /^INDIVIDU\b/i.test(text)) {
        // Header text may wrap onto a second line in other PDF layouts.
        const partner = nearby.some(other => other !== span && (
          (/^INDIVIDU\b/i.test(text) && /INDIKATOR/i.test(other.text)) ||
          (/^INDIKATOR\b/i.test(text) && /INDIVIDU/i.test(other.text))
        ));
        if (partner) indikator.push(span);
      }
    }

    if (indikator.length === 0) continue;

    const headerBottom = Math.max(...nearby.map(span => span.y + span.height));
    return { aspek, indikator, headerBottom };
  }

  return null;
}

function buildBands(spans: Span[]): Band[] {
  const intervals = spans
    .filter(span => span.x1 - span.x0 > 0.05)
    .map(span => ({ x0: span.x0, x1: span.x1 }))
    .sort((a, b) => a.x0 - b.x0);

  const bands: Band[] = [];
  for (const interval of intervals) {
    const last = bands[bands.length - 1];
    if (last && interval.x0 <= last.x1 + 0.05) {
      last.x1 = Math.max(last.x1, interval.x1);
    } else {
      bands.push({ ...interval });
    }
  }
  return bands;
}

function bandForSpan(bands: Band[], x0: number, x1: number): Band | null {
  let best: Band | null = null;
  let bestOverlap = 0;
  for (const band of bands) {
    const overlap = Math.max(0, Math.min(band.x1, x1) - Math.max(band.x0, x0));
    if (overlap > bestOverlap) {
      best = band;
      bestOverlap = overlap;
    }
  }
  if (best && bestOverlap > 0) return best;
  const cx = (x0 + x1) / 2;
  return bands.find(band => cx >= band.x0 && cx <= band.x1) ?? null;
}

function buildColumns(spans: Span[], bands: Band[], header: TableHeader): PageColumns | null {
  const aspek = bandForSpan(bands, header.aspek.x0, header.aspek.x1);
  const indicatorX0 = Math.min(...header.indikator.map(span => span.x0));
  const indicatorX1 = Math.max(...header.indikator.map(span => span.x1));
  const indikator = bandForSpan(bands, indicatorX0, indicatorX1);

  if (!aspek || !indikator || aspek === indikator) return null;

  const noHeader = spans.find(span => {
    const text = normalizeText(span.text);
    return /^NO\.?$/i.test(text) && Math.abs(span.y - header.aspek.y) <= Math.max(header.aspek.height, 8) * 3.5;
  });
  // Row numbers sit directly under the "NO." header. Limit the band to that
  // column with a small margin: text extents can merge the NO column with the
  // next column when a section heading spans both.
  const no = noHeader
    ? { x0: noHeader.x0 - 6, x1: noHeader.x1 + 6 }
    : bands[0];

  if (!no || no === aspek || no === indikator) return null;
  return { no, aspek, indikator };
}

function isFooterSpan(span: Span): boolean {
  return FOOTER_TEXT.test(normalizeText(span.text));
}

function isInsideBand(span: Span, band: Band): boolean {
  return span.cx >= band.x0 && span.cx <= band.x1;
}

/** Joins the text spans of one table cell in reading order. */
function joinCellSpans(spans: Span[]): string {
  const ordered = [...spans].sort((a, b) => (Math.abs(a.y - b.y) <= 1 ? a.x0 - b.x0 : a.y - b.y));
  const lines: { y: number; text: string }[] = [];

  for (const span of ordered) {
    const text = normalizeText(span.text);
    if (!text) continue;
    const last = lines[lines.length - 1];
    if (last && Math.abs(last.y - span.y) <= Math.max(1.5, span.height * 0.25)) {
      last.text = `${last.text} ${text}`;
    } else {
      lines.push({ y: span.y, text });
    }
  }

  return normalizeText(lines.map(line => line.text).join(" ")).replace(EDGE_NOISE, "");
}

function parseRows(
  spans: Span[],
  columns: PageColumns,
  bodyStartY: number,
  regionEnd: number,
): SkpPdfIndicator[] {
  const bodySpans = spans.filter(span =>
    span.y > bodyStartY &&
    span.y <= regionEnd &&
    !isFooterSpan(span),
  );

  const rowNumbers = bodySpans
    .filter(span => isInsideBand(span, columns.no) && ROW_NUMBER.test(normalizeText(span.text)))
    .sort((a, b) => a.y - b.y);

  if (rowNumbers.length === 0) return [];

  const results: SkpPdfIndicator[] = [];
  for (let index = 0; index < rowNumbers.length; index += 1) {
    const current = rowNumbers[index];
    const top = index === 0 ? bodyStartY : (rowNumbers[index - 1].y + current.y) / 2;
    const bottom = index === rowNumbers.length - 1
      ? regionEnd
      : (current.y + rowNumbers[index + 1].y) / 2;

    const inRow = bodySpans.filter(span => span.y > top && span.y <= bottom);
    const aspek = joinCellSpans(inRow.filter(span => isInsideBand(span, columns.aspek)));
    const indikator = joinCellSpans(inRow.filter(span => isInsideBand(span, columns.indikator)));

    if (aspek && indikator) results.push({ aspek, indikator });
  }
  return results;
}

/**
 * Returns ASPEK + INDIKATOR pairs for the HASIL KERJA table in document order.
 * Duplicate pairs are kept once, at their first position.
 */
export function extractSkpIndicatorsFromPages(pages: PdfPageSpans[]): SkpPdfIndicator[] {
  const results: SkpPdfIndicator[] = [];
  const seen = new Set<string>();
  let columns: PageColumns | null = null;
  let tableActive = false;

  const push = (indicator: SkpPdfIndicator) => {
    const key = `${indicator.aspek.toLowerCase()}\u0000${indicator.indikator.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    results.push(indicator);
  };

  for (const page of pages) {
    const spans = page.spans
      .map(span => ({
        ...asSpan(span),
        text: normalizeText(span.text),
        height: span.height > 0 ? span.height : 8,
      }))
      .filter(span => span.text.length > 0 && span.x1 >= span.x0);

    if (spans.length === 0) continue;

    const header = findTableHeader(spans);
    let pageColumns: PageColumns | null = null;
    let bodyStartY: number;

    if (header) {
      const regionTop = header.aspek.y - Math.max(header.aspek.height, 8) * 4;
      const regionSpans = spans.filter(span => span.y >= regionTop && !isFooterSpan(span));
      const bands = buildBands(regionSpans);
      pageColumns = buildColumns(spans, bands, header);
      if (!pageColumns) {
        tableActive = false;
        columns = null;
        continue;
      }
      tableActive = true;
      columns = pageColumns;
      bodyStartY = header.headerBottom + 0.5;
    } else if (tableActive && columns) {
      pageColumns = columns;
      bodyStartY = CONTINUATION_TOP;
    } else {
      continue;
    }

    const footerTop = Math.min(
      ...spans.filter(span => isFooterSpan(span) && span.y > page.height * 0.7).map(span => span.y),
      Number.POSITIVE_INFINITY,
    );
    const perilaku = spans
      .filter(span => span.y > bodyStartY && /^PERILAKU\s+KERJA\b/i.test(span.text))
      .sort((a, b) => a.y - b.y)[0];
    const firstRowY = spans
      .filter(span => span.y > bodyStartY && isInsideBand(span, pageColumns!.no) && ROW_NUMBER.test(span.text))
      .sort((a, b) => a.y - b.y)[0]?.y ?? Number.POSITIVE_INFINITY;

    if (!header && perilaku && perilaku.y < firstRowY) {
      tableActive = false;
      columns = null;
      continue;
    }

    const perilakuEnd = perilaku ? perilaku.y - perilaku.height * 1.2 : Number.POSITIVE_INFINITY;
    const regionEnd = Math.min(perilakuEnd, footerTop) - 0.5;
    if (regionEnd <= bodyStartY) {
      if (perilaku) tableActive = false;
      continue;
    }

    const parsed = parseRows(spans, pageColumns, bodyStartY, regionEnd);
    if (!header && parsed.length === 0) {
      tableActive = false;
      columns = null;
      continue;
    }
    for (const indicator of parsed) push(indicator);

    if (perilaku) {
      tableActive = false;
      columns = null;
    }
  }

  return results;
}
