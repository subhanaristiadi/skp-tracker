import { createClient } from "@supabase/supabase-js";
import { MAX_SKP_PDF_SIZE } from "@/lib/skp";
import { extractSkpIndicatorsFromPages, type PdfPageSpans } from "@/lib/skp-pdf";
import { readSkpPdfPages } from "@/lib/skp-pdf-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_INDICATORS_MESSAGE =
  "Kolom ASPEK dan INDIKATOR KINERJA INDIVIDU pada bagian HASIL KERJA (A. UTAMA / B. TAMBAHAN) tidak ditemukan di PDF ini. Gunakan PDF SKP tahunan dari Sikinerja yang berisi teks (bukan hasil scan).";

export async function POST(request: Request) {
  try {
    const authorization = request.headers.get("authorization") ?? "";
    const token = authorization.startsWith("Bearer ")
      ? authorization.slice("Bearer ".length).trim()
      : "";

    if (!token) {
      return Response.json({ error: "Sesi login tidak ditemukan. Silakan login kembali." }, { status: 401 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabasePublishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

    if (!supabaseUrl || !supabasePublishableKey) {
      return Response.json({ error: "Konfigurasi Supabase belum lengkap di server." }, { status: 500 });
    }

    const supabase = createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
      global: {
        headers: { Authorization: `Bearer ${token}` },
      },
    });

    const { data: authData, error: authError } = await supabase.auth.getUser(token);
    if (authError || !authData.user) {
      return Response.json({ error: "Sesi login tidak valid atau sudah kedaluwarsa. Silakan login kembali." }, { status: 401 });
    }

    const formData = await request.formData().catch(() => null);
    const uploaded = formData?.get("file");
    if (!uploaded || typeof uploaded === "string") {
      return Response.json({ error: "Pilih file PDF SKP tahunan terlebih dahulu." }, { status: 400 });
    }

    if (uploaded.size <= 0) {
      return Response.json({ error: "File PDF kosong." }, { status: 400 });
    }
    if (uploaded.size > MAX_SKP_PDF_SIZE) {
      return Response.json({ error: "Ukuran file PDF SKP maksimal 5 MB." }, { status: 413 });
    }

    const bytes = new Uint8Array(await uploaded.arrayBuffer());
    const isPdf = bytes.length >= 5 && Buffer.from(bytes.subarray(0, 5)).toString("ascii") === "%PDF-";
    if (!isPdf) {
      return Response.json({ error: "File bukan PDF yang valid." }, { status: 400 });
    }

    let pages: PdfPageSpans[];
    try {
      pages = await readSkpPdfPages(bytes);
    } catch (parseError) {
      console.error("SKP PDF read failed:", parseError instanceof Error ? parseError.message : "unknown error");
      if (parseError instanceof Error && parseError.message === "PDF terlalu panjang untuk dibaca.") {
        return Response.json({ error: "PDF terlalu panjang (maksimal 30 halaman)." }, { status: 400 });
      }
      return Response.json({ error: "PDF tidak dapat dibaca. Pastikan file tidak rusak atau terenkripsi." }, { status: 422 });
    }

    const indicators = extractSkpIndicatorsFromPages(pages);
    if (indicators.length === 0) {
      return Response.json({ error: NO_INDICATORS_MESSAGE }, { status: 422 });
    }

    return Response.json({
      fileName: uploaded.name || "skp-tahunan.pdf",
      indicators,
    });
  } catch (error) {
    console.error("SKP PDF indicator extraction failed:", error instanceof Error ? error.message : "unknown error");
    return Response.json({ error: "Terjadi kesalahan saat membaca PDF SKP tahunan." }, { status: 500 });
  }
}
