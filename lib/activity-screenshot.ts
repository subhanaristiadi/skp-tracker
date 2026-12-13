import { normalizeTime, SKP_INDICATORS, validateTimeRange, type SkpIndicator } from "./skp";

/**
 * Turns OCR text from an activity screenshot into lines for the bulk import form.
 *
 * The parser is deliberately tolerant: OCR mangles this table in predictable ways
 * (stray table borders, "(3" for the calendar icon, "jumian" for "jumlah"), so
 * indicators are matched by token similarity instead of an exact string compare.
 */

export type ScreenshotRow = {
  tanggal: string;
  waktu_mulai: string | null;
  waktu_selesai: string | null;
  aktivitas: string;
  indikator: SkpIndicator;
  /** 0..1 token-similarity score of the indicator match. */
  indikatorScore: number;
  /** 1-based line number in the OCR text where the row started. */
  sourceLine: number;
};

export type ScreenshotParseResult = {
  /** Ready-to-paste lines in the "Tanggal | Aktivitas | Indikator" format. */
  lines: string[];
  rows: ScreenshotRow[];
  /** Rows or fragments the parser could not turn into a valid line. */
  warnings: string[];
};

const MONTH_NUMBERS: Record<string, number> = {
  januari: 1, februari: 2, maret: 3, april: 4, mei: 5, juni: 6,
  juli: 7, agustus: 8, september: 9, oktober: 10, november: 11, desember: 12,
};

const DAY_NAMES = "senin|selasa|rabu|kamis|jumat|jum'at|jum at|sabtu|minggu";

// "Senin, 07 Desember 2026" with any noise in front, e.g. the "(3" icon artifact.
const DATE_HEADER = new RegExp(
  `(?:${DAY_NAMES})?[,\\s]*(\\d{1,2})\\s+(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)\\s+(\\d{4})`,
  "i",
);

// A new activity row: "1. ..." or "| 3. ...".
const ROW_START = /^\s*\|?\s*(\d{1,2})\s*[.)]\s+(.*)$/;

// Time ranges only count at the start of an activity, where the badge sits.
const LEADING_TIME_RANGE = /^\s*(\d{1,2}[:.]\d{2})\s*[-–—]\s*(\d{1,2}[:.]\d{2})\b\s*/;

// Fallback when OCR drops the column separator: the indicator is the row's tail.
const MIN_INDICATOR_SCORE = 0.7;
const MIN_GUESS_SCORE = 0.5;

const SEGMENT_MARK = "\u0001";

/** Stray punctuation OCR leaves around cell text, e.g. a lone "=" or "|" from a border. */
const EDGE_NOISE = /^[\s.,;:=+*_|–—-]+|[\s.,;:=+*_|–—-]+$/g;

type IndicatorKey = { indikator: SkpIndicator; tokens: string[] };

const INDICATOR_KEYS: IndicatorKey[] = SKP_INDICATORS.map(indikator => ({
  indikator,
  tokens: tokenize(indikator.split(" - ").slice(1).join(" - ") || indikator),
}));

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(token => token.length > 0);
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const current: number[] = [i];
    for (let j = 1; j <= b.length; j += 1) {
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[b.length];
}

/** 1 for identical tokens, 0 for completely different ones. */
function tokenSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  const longest = Math.max(a.length, b.length);
  if (longest === 0) return 1;
  // Two short tokens that differ by one character are still different words.
  return 1 - levenshtein(a, b) / longest;
}

const TOKEN_MATCH_THRESHOLD = 0.8;

function matchesToken(token: string, candidates: string[]): boolean {
  return candidates.some(candidate => tokenSimilarity(token, candidate) >= TOKEN_MATCH_THRESHOLD);
}

/** How many of the indicator's own words appear in the given text. */
function scoreIndicator(key: IndicatorKey, text: string): number {
  if (key.tokens.length === 0) return 0;
  const candidates = tokenize(text);
  if (candidates.length === 0) return 0;
  const matched = key.tokens.filter(token => matchesToken(token, candidates)).length;
  return matched / key.tokens.length;
}

function bestIndicator(text: string): { key: IndicatorKey; score: number } | null {
  let best: { key: IndicatorKey; score: number } | null = null;
  for (const key of INDICATOR_KEYS) {
    const score = scoreIndicator(key, text);
    if (!best || score > best.score) best = { key, score };
  }
  return best;
}

/** Number of indicator words already present in the text, for continuation decisions. */
function matchedTokenCount(key: IndicatorKey, text: string): number {
  const candidates = tokenize(text);
  return key.tokens.filter(token => matchesToken(token, candidates)).length;
}

function formatIsoDate(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const iso = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const parsed = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== iso) return null;
  return iso;
}

function readDateHeader(line: string): string | null {
  const match = DATE_HEADER.exec(line);
  if (!match) return null;
  return formatIsoDate(Number(match[3]), MONTH_NUMBERS[match[2].toLowerCase()], Number(match[1]));
}

/** Splits a row into activity and indicator parts, cutting on the OCR'd column borders. */
function segmentRow(content: string): string[] {
  const marked = content
    .replace(/\[\s*#?\s*\]/g, SEGMENT_MARK)
    .replace(/\(\s*\d\s*\)?/g, SEGMENT_MARK)
    .replace(/\|/g, SEGMENT_MARK)
    .replace(/(^|\s)#(\s|$)/g, `${SEGMENT_MARK}`);

  return marked
    .split(SEGMENT_MARK)
    .map(part => part.replace(EDGE_NOISE, ""))
    .filter(part => part.length > 0);
}

/** Finds where a trailing indicator starts when no column border survived OCR. */
function splitTrailingIndicator(text: string): { aktivitas: string; indikator: string } {
  const tokens = text.split(/\s+/).filter(Boolean);
  let bestCut = -1;
  let bestScore = 0;

  for (let cut = 1; cut < tokens.length; cut += 1) {
    const tail = tokens.slice(cut).join(" ");
    const candidate = bestIndicator(tail);
    if (!candidate) continue;
    const coversWholeTail = scoreIndicator(candidate.key, tail) >= 0.85;
    if (coversWholeTail && candidate.score > bestScore) {
      bestScore = candidate.score;
      bestCut = cut;
    }
  }

  if (bestCut > 0 && bestScore >= MIN_INDICATOR_SCORE) {
    return { aktivitas: tokens.slice(0, bestCut).join(" "), indikator: tokens.slice(bestCut).join(" ") };
  }
  return { aktivitas: text, indikator: "" };
}

function cleanActivity(text: string): string {
  return text
    .replace(LEADING_TIME_RANGE, "")
    .replace(/\s+/g, " ")
    .replace(EDGE_NOISE, "")
    .trim();
}

type Draft = {
  tanggal: string;
  sourceLine: number;
  activityParts: string[];
  indicatorParts: string[];
};

function finalizeDraft(draft: Draft): { row: ScreenshotRow | null; warning: string | null } {
  let waktuMulai: string | null = null;
  let waktuSelesai: string | null = null;

  const rawActivity = draft.activityParts.join(" ");
  const leadingTime = LEADING_TIME_RANGE.exec(rawActivity);
  if (leadingTime) {
    const start = normalizeTime(leadingTime[1].replace(".", ":"));
    const end = normalizeTime(leadingTime[2].replace(".", ":"));
    if (start && end && !validateTimeRange(start, end)) {
      waktuMulai = start;
      waktuSelesai = end;
    }
  }

  const aktivitas = cleanActivity(rawActivity);
  const indicatorText = draft.indicatorParts.join(" ");
  const candidate = bestIndicator(indicatorText);

  if (!aktivitas) {
    return { row: null, warning: `Baris ${draft.sourceLine}: aktivitas kosong setelah pembersihan, dilewati.` };
  }

  if (!candidate || candidate.score < MIN_GUESS_SCORE) {
    return {
      row: null,
      warning: `Baris ${draft.sourceLine} (${draft.tanggal}): indikator tidak terbaca — "${aktivitas}". Tambahkan manual.`,
    };
  }

  const row: ScreenshotRow = {
    tanggal: draft.tanggal,
    waktu_mulai: waktuMulai,
    waktu_selesai: waktuSelesai,
    aktivitas,
    indikator: candidate.key.indikator,
    indikatorScore: candidate.score,
    sourceLine: draft.sourceLine,
  };

  if (candidate.score < MIN_INDICATOR_SCORE) {
    return {
      row,
      warning: `Baris ${draft.sourceLine} (${draft.tanggal}): indikator hanya cocok ${Math.round(candidate.score * 100)}% — periksa "${aktivitas}".`,
    };
  }

  return { row, warning: null };
}

export function formatScreenshotRow(row: ScreenshotRow): string {
  const parts = [row.tanggal];
  if (row.waktu_mulai && row.waktu_selesai) parts.push(`${row.waktu_mulai}-${row.waktu_selesai}`);
  parts.push(row.aktivitas, row.indikator);
  return parts.join(" | ");
}

export function parseActivityScreenshotText(text: string): ScreenshotParseResult {
  const warnings: string[] = [];
  const drafts: Draft[] = [];

  let currentDate: string | null = null;
  let current: Draft | null = null;

  const lines = text.split(/\r?\n/);

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index].trim();
    if (!line) continue;

    const headerDate = readDateHeader(line);
    if (headerDate) {
      currentDate = headerDate;
      current = null;
      continue;
    }

    const rowMatch = ROW_START.exec(line);
    if (rowMatch) {
      if (!currentDate) {
        warnings.push(`Baris ${index + 1}: aktivitas ditemukan sebelum tanggal apa pun, dilewati.`);
        current = null;
        continue;
      }

      const segments = segmentRow(rowMatch[2]);
      let activityText = segments.join(" ");
      let indicatorText = "";

      if (segments.length >= 2) {
        activityText = segments[0];
        indicatorText = segments[segments.length - 1];
        if (segments.length > 2) {
          // Middle fragments are border noise; keep any real words with the activity.
          activityText = segments.slice(0, -1).join(" ");
        }
      } else if (segments.length === 1) {
        const split = splitTrailingIndicator(segments[0]);
        activityText = split.aktivitas;
        indicatorText = split.indikator;
      }

      current = {
        tanggal: currentDate,
        sourceLine: index + 1,
        activityParts: [activityText],
        indicatorParts: indicatorText ? [indicatorText] : [],
      };
      drafts.push(current);
      continue;
    }

    // Continuation of the previous row: belongs to the indicator only if it adds
    // indicator words the row is still missing, otherwise it continues the activity.
    if (!current) continue;

    const indicatorSoFar = current.indicatorParts.join(" ");
    const before = bestIndicator(indicatorSoFar);
    const beforeCount = before ? matchedTokenCount(before.key, indicatorSoFar) : 0;

    const combined = `${indicatorSoFar} ${line}`;
    const after = bestIndicator(combined);
    const afterCount = after ? matchedTokenCount(after.key, combined) : 0;

    if (afterCount > beforeCount && after) {
      current.indicatorParts.push(line);
    } else {
      current.activityParts.push(line);
    }
  }

  const rows: ScreenshotRow[] = [];
  for (const draft of drafts) {
    const { row, warning } = finalizeDraft(draft);
    if (warning) warnings.push(warning);
    if (row) rows.push(row);
  }

  if (rows.length === 0 && warnings.length === 0) {
    warnings.push("Tidak ada aktivitas yang dikenali. Pastikan gambar memuat tabel aktivitas dengan tanggal dan indikator.");
  }

  return { lines: rows.map(formatScreenshotRow), rows, warnings };
}
