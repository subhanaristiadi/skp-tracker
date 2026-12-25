export const MAX_SKP_PDF_SIZE = 5 * 1024 * 1024;
export const MAX_EVIDENCE_FILE_SIZE = 4 * 1024 * 1024;
export const EVIDENCE_ACCEPT = [
  ".jpg", ".jpeg", ".png", ".webp",
  ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx",
].join(",");

const EVIDENCE_EXTENSIONS = new Set([
  "jpg", "jpeg", "png", "webp", "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx",
]);

export function validateEvidenceFile(file: File): string | null {
  if (file.size <= 0) return "File bukti tidak boleh kosong.";
  if (file.size > MAX_EVIDENCE_FILE_SIZE) return "Ukuran file bukti maksimal 4 MB.";

  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!EVIDENCE_EXTENSIONS.has(extension)) {
    return "Format bukti harus JPG, PNG, WebP, PDF, Word, Excel, atau PowerPoint.";
  }

  return null;
}

export type SkpIndicatorRecord = {
  id: string;
  aspek: string;
  indikator: string;
  urutan: number;
  sumber_file: string | null;
  is_manual: boolean;
  updated_at: string;
};

export const MANUAL_INDICATOR_EXAMPLE =
  "Waktu - Terlaksananya Tugas Lain yang Diberikan Oleh Atasan Baik Secara Lisan / Tertulis";

export const MANUAL_INDICATOR_HINT =
  `Tambahkan indikator manual dengan format Aspek - Indikator Kinerja Individu, contoh: ${MANUAL_INDICATOR_EXAMPLE}`;

/** Splits a manually entered "Aspek - Indikator Kinerja Individu" label. */
export function parseManualIndicator(value: string): { aspek: string; indikator: string } | { error: string } {
  const trimmed = value.trim();
  const separatorIndex = trimmed.indexOf(" - ");
  if (separatorIndex <= 0) {
    return { error: 'Format harus "Aspek - Indikator Kinerja Individu".' };
  }

  const aspek = trimmed.slice(0, separatorIndex).trim();
  const indikator = trimmed.slice(separatorIndex + 3).trim();
  if (!aspek || !indikator) return { error: "Aspek dan indikator tidak boleh kosong." };

  return { aspek, indikator };
}

export type SkpUserProfile = {
  user_id: string;
  nama: string;
  nip: string;
  nama_opd: string;
  bidang_unit_kerja: string;
  updated_at: string;
};

/** Dashboard organization line: "Nama OPD - Bidang/Unit Kerja". */
export function formatProfileOrganization(
  profile: Pick<SkpUserProfile, "nama_opd" | "bidang_unit_kerja">,
): string {
  return [profile.nama_opd.trim(), profile.bidang_unit_kerja.trim()].filter(Boolean).join(" - ");
}

/** Indicator text stored on an activity: "ASPEK - INDIKATOR KINERJA INDIVIDU". */
export function formatIndicatorLabel(aspek: string, indikator: string): string {
  return `${aspek.trim()} - ${indikator.trim()}`;
}

export type SkpActivity = {
  id: string;
  tanggal: string;
  aktivitas: string;
  indikator: string;
  photo_upload_status: "not_required" | "pending" | "uploaded" | "failed";
  drive_file_url: string | null;
  waktu_mulai: string | null;
  waktu_selesai: string | null;
  created_at: string;
};

export function todayInMakassar(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Makassar",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function formatDate(value: string): string {
  const [year, month, day] = value.split("-");
  return `${day}-${month}-${year}`;
}

const MONTH_NAMES = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

/** Turns a "YYYY-MM" month value into "Desember 2026"; other input is returned unchanged. */
export function formatMonth(value: string): string {
  const [year, month] = value.split("-");
  const name = MONTH_NAMES[Number(month) - 1];
  return name ? `${name} ${year}` : value;
}

// Time range helpers for the optional "Waktu Mulai-Selesai" field.
// Values are wall-clock WITA times ("HH:MM") and never carry a time zone.

export const MIN_TIME_MINUTES = 0;
// 23:55 keeps every slider value representable by <input type="time">.
export const MAX_TIME_MINUTES = 23 * 60 + 55;
export const TIME_STEP_MINUTES = 5;

const DEFAULT_RANGE_MINUTES = 90;

export function parseTimeToMinutes(value: string | null | undefined): number | null {
  if (!value) return null;
  const match = /^(\d{1,2}):(\d{2})/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function minutesToTime(minutes: number): string {
  const clamped = Math.min(Math.max(Math.round(minutes), 0), 23 * 60 + 59);
  const hours = Math.floor(clamped / 60);
  return `${String(hours).padStart(2, "0")}:${String(clamped % 60).padStart(2, "0")}`;
}

export function nowInMakassar(): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Makassar",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date());
}

export function defaultTimeRange(): { start: string; end: string } {
  const now = parseTimeToMinutes(nowInMakassar()) ?? 0;
  const roundedEnd = Math.floor(now / TIME_STEP_MINUTES) * TIME_STEP_MINUTES;
  const end = Math.min(Math.max(roundedEnd, TIME_STEP_MINUTES), MAX_TIME_MINUTES);
  const start = Math.max(MIN_TIME_MINUTES, end - DEFAULT_RANGE_MINUTES);
  return { start: minutesToTime(start), end: minutesToTime(end) };
}

/** Trims a database `time` value ("10:00:00") down to "HH:MM". */
export function normalizeTime(value: string | null | undefined): string | null {
  const minutes = parseTimeToMinutes(value);
  return minutes === null ? null : minutesToTime(minutes);
}

export function formatTimeRange(start: string | null, end: string | null): string {
  const startTime = normalizeTime(start);
  const endTime = normalizeTime(end);
  return startTime && endTime ? `${startTime}–${endTime}` : "";
}

export function validateTimeRange(start: string, end: string): string | null {
  const startMinutes = parseTimeToMinutes(start);
  const endMinutes = parseTimeToMinutes(end);
  if (startMinutes === null && endMinutes === null) return null;
  if (startMinutes === null || endMinutes === null) {
    return "Lengkapi waktu mulai dan waktu selesai, atau kosongkan keduanya.";
  }
  if (endMinutes <= startMinutes) {
    return "Waktu selesai harus lebih lambat dari waktu mulai.";
  }
  return null;
}

/** Converts form input into a value Supabase can store, or null when empty. */
export function toDatabaseTime(value: string): string | null {
  const minutes = parseTimeToMinutes(value);
  return minutes === null ? null : minutesToTime(minutes);
}

const TIME_COLUMN_HINT =
  "Kolom waktu belum tersedia di database. Jalankan migration supabase/migrations/20261124152200_activity_time_range.sql di SQL Editor Supabase, lalu muat ulang halaman.";

const INDICATOR_TABLE_HINT =
  "Tabel indikator SKP belum tersedia di database. Jalankan migration supabase/migrations/20261225120000_user_skp_indicators.sql di SQL Editor Supabase, lalu muat ulang halaman.";

const INDICATOR_CONSTRAINT_HINT =
  "Indikator dari SKP tahunan belum dapat disimpan pada aktivitas. Jalankan migration supabase/migrations/20261225120000_user_skp_indicators.sql di SQL Editor Supabase, lalu muat ulang halaman.";

const MANUAL_INDICATOR_COLUMN_HINT =
  "Kolom indikator manual belum tersedia di database. Jalankan migration supabase/migrations/20261225140000_manual_skp_indicators.sql di SQL Editor Supabase, lalu muat ulang halaman.";

const PROFILE_TABLE_HINT =
  "Tabel profil pengguna belum tersedia di database. Jalankan migration supabase/migrations/20261225130000_user_profiles.sql di SQL Editor Supabase, lalu muat ulang halaman.";

/** Turns a PostgREST "column does not exist" error into an actionable hint. */
export function explainDatabaseError(message: string): string {
  if (/is_manual/i.test(message)) return MANUAL_INDICATOR_COLUMN_HINT;
  if (/skp_user_profiles/i.test(message)) return PROFILE_TABLE_HINT;
  if (/waktu_(mulai|selesai)/i.test(message)) return TIME_COLUMN_HINT;
  if (/skp_indicators/i.test(message)) return INDICATOR_TABLE_HINT;
  if (/skp_activities_indikator_check/i.test(message)) return INDICATOR_CONSTRAINT_HINT;
  return message;
}
