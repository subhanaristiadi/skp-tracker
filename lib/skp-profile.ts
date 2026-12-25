import { supabase } from "@/lib/supabase";
import { explainDatabaseError, type SkpUserProfile } from "@/lib/skp";

export type SkpUserProfileForm = {
  nama: string;
  nip: string;
  namaOpd: string;
  bidangUnitKerja: string;
};

export const EMPTY_PROFILE_FORM: SkpUserProfileForm = {
  nama: "",
  nip: "",
  namaOpd: "",
  bidangUnitKerja: "",
};

export function profileToForm(profile: SkpUserProfile): SkpUserProfileForm {
  return {
    nama: profile.nama,
    nip: profile.nip,
    namaOpd: profile.nama_opd,
    bidangUnitKerja: profile.bidang_unit_kerja,
  };
}

const PROFILE_COLUMNS = "user_id,nama,nip,nama_opd,bidang_unit_kerja,updated_at";

export async function fetchSkpUserProfile(
  userId: string,
): Promise<{ profile: SkpUserProfile | null; error: string }> {
  if (!supabase) return { profile: null, error: "Konfigurasi Supabase belum tersedia." };

  const { data, error: queryError } = await supabase
    .from("skp_user_profiles")
    .select(PROFILE_COLUMNS)
    .eq("user_id", userId)
    .maybeSingle();

  if (queryError) return { profile: null, error: explainDatabaseError(queryError.message) };
  return { profile: data ? (data as SkpUserProfile) : null, error: "" };
}

export async function saveSkpUserProfile(
  userId: string,
  form: SkpUserProfileForm,
): Promise<{ profile: SkpUserProfile | null; error: string }> {
  if (!supabase) return { profile: null, error: "Sesi login tidak tersedia. Silakan login kembali." };

  const nama = form.nama.trim();
  const nip = form.nip.trim();
  const namaOpd = form.namaOpd.trim();
  const bidangUnitKerja = form.bidangUnitKerja.trim();

  if (!nama || !nip || !namaOpd || !bidangUnitKerja) {
    return { profile: null, error: "Lengkapi nama, NIP, nama OPD, dan bidang/unit kerja." };
  }

  const { data, error: queryError } = await supabase
    .from("skp_user_profiles")
    .upsert({
      user_id: userId,
      nama,
      nip,
      nama_opd: namaOpd,
      bidang_unit_kerja: bidangUnitKerja,
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id" })
    .select(PROFILE_COLUMNS)
    .single();

  if (queryError) return { profile: null, error: explainDatabaseError(queryError.message) };
  if (!data) return { profile: null, error: "Profil gagal disimpan. Coba lagi." };
  return { profile: data as SkpUserProfile, error: "" };
}
