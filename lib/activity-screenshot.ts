import { normalizeTime, validateTimeRange } from "./skp";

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
  indikator: string;
  /** 0..1 token-similarity score of the indicator match. */
  indikatorScore: number;
  /** 1-based line number in the OCR text where the row started. */
  sourceLine: number;
};

/** An RGBA pixel buffer, as returned by `canvas.getImageData()`. */
export type ScreenshotPixels = {
  data: Uint8ClampedArray;
  width: number;
  height: number;
};

/** A time badge: saturated blue background with white digits. */
function isBadgeBlue(red: number, green: number, blue: number): boolean {
  return blue > 120 && blue - red > 60 && blue - green > 30;
}

// Digits interrupt the blue pill, so a gap this small still belongs to one badge.
const BADGE_GAP = 20;
// Ordinary text carries blue-tinted subpixel antialiasing edges, so a badge pixel
// is only accepted when its whole 5x5 neighbourhood is blue as well.
const BADGE_WINDOW = 2;
const BADGE_WINDOW_MIN = 16;
// Pixels wiped around each pill so its outline does not reach OCR as a box.
const BADGE_EDGE = 3;

/**
 * Rewrites a screenshot so OCR can read the coloured time badges.
 *
 * The badges are white digits on saturated blue. Tesseract reads them as a dark
 * blob and, worse, spills that blob into the activity text next to it — a row whose
 * activity reads perfectly on its own becomes unreadable when the badge is present.
 * Inside each badge the transform flips the colours to black digits on white and
 * leaves every other pixel alone, so the rest of the table reaches OCR untouched.
 */
export function prepareScreenshotPixels(source: ScreenshotPixels): ScreenshotPixels {
  const { width, height } = source;
  const data = new Uint8ClampedArray(source.data);

  // A dark-theme screenshot arrives as white text on a dark page; flip it first.
  let luminance = 0;
  for (let index = 0; index < data.length; index += 4) {
    luminance += 0.2126 * data[index] + 0.7152 * data[index + 1] + 0.0722 * data[index + 2];
  }
  if (luminance / Math.max(1, data.length / 4) < 110) {
    for (let index = 0; index < data.length; index += 4) {
      data[index] = 255 - data[index];
      data[index + 1] = 255 - data[index + 1];
      data[index + 2] = 255 - data[index + 2];
    }
  }

  const blue = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      if (isBadgeBlue(data[index], data[index + 1], data[index + 2])) blue[y * width + x] = 1;
    }
  }

  // Summed-area table: lets each pixel ask how much blue surrounds it in O(1).
  const rowWidth = width + 1;
  const summed = new Int32Array(rowWidth * (height + 1));
  for (let y = 0; y < height; y += 1) {
    let rowSum = 0;
    for (let x = 0; x < width; x += 1) {
      rowSum += blue[y * width + x];
      summed[(y + 1) * rowWidth + x + 1] = summed[y * rowWidth + x + 1] + rowSum;
    }
  }

  const isDenseBlue = (x: number, y: number) => {
    const x0 = Math.max(0, x - BADGE_WINDOW);
    const y0 = Math.max(0, y - BADGE_WINDOW);
    const x1 = Math.min(width - 1, x + BADGE_WINDOW);
    const y1 = Math.min(height - 1, y + BADGE_WINDOW);
    const total =
      summed[(y1 + 1) * rowWidth + x1 + 1] -
      summed[y0 * rowWidth + x1 + 1] -
      summed[(y1 + 1) * rowWidth + x0] +
      summed[y0 * rowWidth + x0];
    return total >= BADGE_WINDOW_MIN;
  };

  const flipBadgeSpan = (y: number, from: number, to: number) => {
    const left = Math.max(0, from - BADGE_EDGE);
    const right = Math.min(width - 1, to + BADGE_EDGE);

    for (let x = left; x <= right; x += 1) {
      const index = (y * width + x) * 4;
      const red = data[index];
      const green = data[index + 1];
      const blueChannel = data[index + 2];

      if (x < from || x > to) {
        // The pill's own outline is what OCR reads instead of digits, so the ring
        // around the badge is wiped to white. Plain page pixels stay untouched.
        if (red < 235 || green < 235 || blueChannel < 235) {
          data[index] = 255;
          data[index + 1] = 255;
          data[index + 2] = 255;
        }
        continue;
      }

      if (isBadgeBlue(red, green, blueChannel)) {
        data[index] = 255;
        data[index + 1] = 255;
        data[index + 2] = 255;
      } else if (red > 150 && green > 150 && blueChannel > 150) {
        // White pixels inside the pill are the digits themselves.
        data[index] = 0;
        data[index + 1] = 0;
        data[index + 2] = 0;
      } else {
        // Leftover outline pixels between the digits.
        data[index] = 255;
        data[index + 1] = 255;
        data[index + 2] = 255;
      }
    }
  };

  for (let y = 0; y < height; y += 1) {
    let spanStart = -1;
    let spanEnd = -1;
    let lastDense = -1;

    for (let x = 0; x < width; x += 1) {
      if (!isDenseBlue(x, y)) continue;

      if (spanStart < 0) {
        spanStart = x;
      } else if (x - lastDense > BADGE_GAP) {
        flipBadgeSpan(y, spanStart, spanEnd);
        spanStart = x;
      }
      spanEnd = x;
      lastDense = x;
    }

    if (spanStart >= 0) flipBadgeSpan(y, spanStart, spanEnd);
  }

  return { data, width, height };
}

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

// A new activity row: "1. ...", "| 3. ...", and also "2 ..." because OCR sometimes
// drops the number's dot. The separator after the number is required so a bare
// "10:00 - 11:30" line is never mistaken for a row.
const ROW_START = /^\s*\|?\s*(\d{1,2})(?:\s*[.)]\s*|\s+)(.*)$/;
// What may follow the row number: the activity text, or the time badge OCR now reads.
const ROW_CONTENT_START = /^(?:[A-Za-zÀ-ÿ"'“(]|\d{1,2}[:.]\d{2}\s*[-–—.]\s*\d{1,2}[:.]\d{2})/;

// Time ranges only count at the start of an activity, where the badge sits.
const LEADING_TIME_RANGE = /^\s*(\d{1,2}[:.]\d{2})\s*[-–—.]\s*(\d{1,2}[:.]\d{2})\b\s*/;

// Fallback when OCR drops the column separator: the indicator is the row's tail.
const MIN_INDICATOR_SCORE = 0.7;
const MIN_GUESS_SCORE = 0.5;
// A tail only counts as the indicator when this much of it matches, so a partial
// indicator read still gets cut away from the activity instead of merged into it.
const MIN_TAIL_SCORE = 0.6;

const SEGMENT_MARK = "\u0001";

/** Stray punctuation OCR leaves around cell text, e.g. "=", "|", or the pencil icon's "»". */
const EDGE_NOISE = /^[\s.,;:=+*_|–—»«“”"'`~-]+|[\s.,;:=+*_|–—»«“”"'`~-]+$/g;

type IndicatorKey = { indikator: string; tokens: string[] };

/** Builds match keys from the user's own indicator labels (from the annual SKP PDF). */
function buildIndicatorKeys(indicators: string[]): IndicatorKey[] {
  return indicators.map(indikator => ({
    indikator,
    // Match on the indicator part, dropping the leading "ASPEK - " when present.
    tokens: tokenize(indikator.split(" - ").slice(1).join(" - ") || indikator),
  }));
}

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

function bestIndicator(keys: IndicatorKey[], text: string): { key: IndicatorKey; score: number } | null {
  let best: { key: IndicatorKey; score: number } | null = null;
  for (const key of keys) {
    const score = scoreIndicator(key, text);
    if (!best || score > best.score) best = { key, score };
  }
  return best;
}

/**
 * Splits a continuation line between the two columns it can belong to.
 *
 * A wrapped row often continues the activity and the indicator on the same OCR
 * line ("menggunakan Photoshop Kompetensi"), so only the trailing words that
 * finish indicator words still missing move to the indicator; the rest stays work
 * description.
 */
function splitContinuation(
  line: string,
  indicatorText: string,
  rowText: string,
  keys: IndicatorKey[],
): { activity: string; indicator: string } {
  let candidate = bestIndicator(keys, indicatorText);
  if (!candidate || candidate.score === 0) candidate = bestIndicator(keys, rowText);
  if (!candidate || candidate.score === 0) return { activity: line, indicator: "" };

  const already = tokenize(indicatorText);
  const missing = candidate.key.tokens.filter(token => !matchesToken(token, already));
  if (missing.length === 0) return { activity: line, indicator: "" };

  const words = line.split(/\s+/).filter(Boolean);
  let cut = words.length;
  while (cut > 0) {
    const word = tokenize(words[cut - 1]);
    if (word.length === 0) {
      // Punctuation such as the "/" inside an indicator travels with the indicator.
      cut -= 1;
      continue;
    }
    if (!matchesToken(word[0], missing)) break;
    cut -= 1;
  }

  if (cut === words.length) return { activity: line, indicator: "" };
  return { activity: words.slice(0, cut).join(" "), indicator: words.slice(cut).join(" ") };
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

/**
 * Drops the stray characters the pencil icon leaves at the end of an activity.
 *
 * The icon between the two columns survives OCR as two or three junk characters
 * ("kd", "Ka)", "(2]"), so short or symbol-carrying trailing tokens are removed.
 * Real abbreviations are uppercase ("UPTD LK") and are kept.
 */
function stripTrailingArtifacts(text: string): string {
  const tokens = text.split(/\s+/).filter(Boolean);

  while (tokens.length > 1) {
    const token = tokens[tokens.length - 1];
    const letters = token.replace(/[^\p{L}\p{N}]/gu, "");
    const carriesSymbol = letters.length !== token.length;

    if (carriesSymbol && token.length <= 4) {
      tokens.pop();
      continue;
    }
    if (letters.length <= 2 && token !== token.toUpperCase()) {
      tokens.pop();
      continue;
    }
    break;
  }

  return tokens.join(" ");
}

const ANCHOR_SIMILARITY = 0.75;

/**
 * Finds where a trailing indicator starts when no column border survived OCR.
 *
 * The cut is anchored on the indicator's own first word, because a tail that
 * merely contains indicator words is not enough: it would also let the tail start
 * inside the activity.
 */
function splitTrailingIndicator(text: string, keys: IndicatorKey[]): { aktivitas: string; indikator: string } {
  const tokens = text.split(/\s+/).filter(Boolean);
  if (tokens.length < 2) return { aktivitas: text, indikator: "" };

  const candidate = bestIndicator(keys, text);
  if (!candidate || candidate.score === 0) return { aktivitas: text, indikator: "" };

  const openingToken = candidate.key.tokens[0];
  let anchor = -1;
  for (let index = 1; index < tokens.length; index += 1) {
    const word = tokenize(tokens[index]);
    if (word.length === 0) continue;
    if (tokenSimilarity(word[0], openingToken) >= ANCHOR_SIMILARITY) {
      anchor = index;
      break;
    }
  }

  if (anchor < 0) return { aktivitas: text, indikator: "" };
  if (scoreIndicator(candidate.key, tokens.slice(anchor).join(" ")) < MIN_TAIL_SCORE) {
    return { aktivitas: text, indikator: "" };
  }

  return {
    aktivitas: stripTrailingArtifacts(tokens.slice(0, anchor).join(" ")),
    indikator: tokens.slice(anchor).join(" "),
  };
}

/** Punctuation stuck to a single word, e.g. the quote in `"CorelDRAW` or the dot in `data.`. */
const TOKEN_EDGE_NOISE = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;

function cleanActivity(text: string): string {
  return text
    .replace(LEADING_TIME_RANGE, "")
    .split(/\s+/)
    .map(token => token.replace(TOKEN_EDGE_NOISE, ""))
    // Icon and border noise reduces to punctuation only ("(3", "[#", "—"), so those
    // tokens disappear entirely while real words keep their letters.
    .filter(token => token.length > 0)
    .join(" ")
    .replace(EDGE_NOISE, "")
    .trim();
}

type Draft = {
  tanggal: string;
  sourceLine: number;
  activityParts: string[];
  indicatorParts: string[];
};

function finalizeDraft(draft: Draft, keys: IndicatorKey[]): { row: ScreenshotRow | null; warning: string | null } {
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
  const candidate = bestIndicator(keys, indicatorText);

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

export function parseActivityScreenshotText(text: string, indicators: string[]): ScreenshotParseResult {
  const keys = buildIndicatorKeys(indicators);
  if (keys.length === 0) {
    return {
      lines: [],
      rows: [],
      warnings: ["Belum ada daftar indikator SKP. Unggah PDF SKP tahunan terlebih dahulu."],
    };
  }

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
    if (rowMatch && ROW_CONTENT_START.test(rowMatch[2].trim())) {
      if (!currentDate) {
        warnings.push(`Baris ${index + 1}: aktivitas ditemukan sebelum tanggal apa pun, dilewati.`);
        current = null;
        continue;
      }

      const segments = segmentRow(rowMatch[2]);
      let activityText = segments.join(" ");
      let indicatorText = "";

      if (segments.length >= 2) {
        // Anything between the first and last fragment is a border or icon artifact.
        activityText = stripTrailingArtifacts(segments.slice(0, -1).join(" "));
        indicatorText = segments[segments.length - 1];
      } else if (segments.length === 1) {
        const split = splitTrailingIndicator(segments[0], keys);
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

    // A wrapped row can continue the activity, the indicator, or both on one line.
    if (!current) continue;

    const indicatorSoFar = current.indicatorParts.join(" ");
    const rowText = [...current.activityParts, indicatorSoFar].join(" ");
    const split = splitContinuation(line, indicatorSoFar, rowText, keys);
    if (split.indicator) current.indicatorParts.push(split.indicator);
    if (split.activity.trim()) current.activityParts.push(split.activity);
  }

  const rows: ScreenshotRow[] = [];
  for (const draft of drafts) {
    const { row, warning } = finalizeDraft(draft, keys);
    if (warning) warnings.push(warning);
    if (row) rows.push(row);
  }

  if (rows.length === 0 && warnings.length === 0) {
    warnings.push("Tidak ada aktivitas yang dikenali. Pastikan gambar memuat tabel aktivitas dengan tanggal dan indikator.");
  }

  return { lines: rows.map(formatScreenshotRow), rows, warnings };
}
