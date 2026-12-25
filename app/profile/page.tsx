"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { Check, RefreshCw, Save, X } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { supabase } from "@/lib/supabase";
import { formatProfileOrganization, type SkpUserProfile } from "@/lib/skp";
import { EMPTY_PROFILE_FORM, fetchSkpUserProfile, profileToForm, saveSkpUserProfile, type SkpUserProfileForm } from "@/lib/skp-profile";

export default function ProfilePage() {
  const router = useRouter();
  const [checkingSession, setCheckingSession] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<SkpUserProfile | null>(null);
  const [profileForm, setProfileForm] = useState<SkpUserProfileForm>(EMPTY_PROFILE_FORM);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [profileMessage, setProfileMessage] = useState("");
  const profileRequestRef = useRef(0);

  useEffect(() => {
    if (!supabase) {
      setCheckingSession(false);
      setProfileLoading(false);
      return;
    }

    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      if (!data.session) {
        router.replace("/");
        return;
      }
      setUserId(data.session.user.id);
      setCheckingSession(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      if (!session) {
        router.replace("/");
        return;
      }
      setUserId(session.user.id);
      setCheckingSession(false);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [router]);

  const loadProfile = useCallback(async () => {
    const requestId = profileRequestRef.current + 1;
    profileRequestRef.current = requestId;

    if (!userId) return;

    setProfile(null);
    setProfileForm(EMPTY_PROFILE_FORM);
    setProfileError("");
    setProfileMessage("");
    setProfileLoading(true);

    const { profile: savedProfile, error: loadError } = await fetchSkpUserProfile(userId);
    // Ignore responses that arrive after a newer profile request or sign-out.
    if (profileRequestRef.current !== requestId) return;
    setProfileLoading(false);

    if (loadError) {
      setProfileError(loadError);
      return;
    }

    if (savedProfile) {
      setProfile(savedProfile);
      setProfileForm(profileToForm(savedProfile));
    }
  }, [userId]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const profileOrganization = profile ? formatProfileOrganization(profile) : "";

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    if (profileSaving) return;

    if (!userId || !supabase) {
      setProfileError("Sesi login tidak tersedia. Silakan login kembali.");
      return;
    }

    setProfileError("");
    setProfileMessage("");
    setProfileSaving(true);
    const requestId = profileRequestRef.current + 1;
    profileRequestRef.current = requestId;

    try {
      const { profile: savedProfile, error: saveError } = await saveSkpUserProfile(userId, profileForm);
      // Ignore the response if the user signed out or a newer request started while saving.
      if (profileRequestRef.current !== requestId) return;
      if (saveError || !savedProfile) {
        setProfileError(saveError || "Profil gagal disimpan. Coba lagi.");
        return;
      }

      setProfile(savedProfile);
      setProfileForm(profileToForm(savedProfile));
      setProfileMessage("Profil berhasil disimpan.");
    } catch (saveError) {
      if (profileRequestRef.current !== requestId) return;
      setProfileError(saveError instanceof Error ? saveError.message : "Profil gagal disimpan.");
    } finally {
      if (profileRequestRef.current === requestId) setProfileSaving(false);
    }
  }

  if (checkingSession) {
    return <main className="center"><p>Memuat halaman profil...</p></main>;
  }

  if (!supabase) {
    return <main className="center"><p>Konfigurasi Supabase belum tersedia. <Link href="/">Kembali ke dashboard</Link></p></main>;
  }

  if (!userId) {
    return <main className="center"><p>Mengalihkan ke halaman login...</p></main>;
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="topbar-brand">
          <span className="brand-logo">
            <Image src="/images/logo-ntt.jpg" alt="Logo Provinsi Nusa Tenggara Timur" width={358} height={336} priority />
          </span>
          <div>
            <div className="eyebrow">PERSONAL WORK LOG</div>
            <h1>SKP Activity Tracker</h1>
            {profileOrganization && <p className="brand-organization">{profileOrganization}</p>}
          </div>
        </div>
        <div className="topbar-actions">
          <Link className="secondary-link" href="/">Kembali ke dashboard</Link>
          <ThemeToggle />
        </div>
      </header>

      <section className="panel">
        <div className="section-heading profile-heading">
          <div>
            <h2>Profil pengguna</h2>
            <p className="muted">Isi nama, NIP, nama OPD, dan bidang/unit kerja Anda. Data profil yang sudah disimpan akan tampil di dashboard.</p>
          </div>
          {!profileLoading && (
            <span className={`profile-status-badge ${profile ? "is-filled" : "is-empty"}`}>
              {profile ? <Check size={14} strokeWidth={3} aria-hidden="true" /> : <X size={14} strokeWidth={3} aria-hidden="true" />}
              {profile ? "Profil sudah diisi" : "Profil belum diisi"}
            </span>
          )}
        </div>
        {profileLoading ? (
          <p className="field-hint">Memuat profil...</p>
        ) : (
          <form onSubmit={saveProfile} className="form-grid">
            <label>Nama
              <input
                type="text"
                autoComplete="name"
                value={profileForm.nama}
                onChange={event => setProfileForm(current => ({ ...current, nama: event.target.value }))}
                required
                disabled={profileSaving}
              />
            </label>
            <label>NIP
              <input
                type="text"
                autoComplete="off"
                value={profileForm.nip}
                onChange={event => setProfileForm(current => ({ ...current, nip: event.target.value }))}
                required
                disabled={profileSaving}
              />
            </label>
            <label>Nama OPD
              <input
                type="text"
                autoComplete="organization"
                value={profileForm.namaOpd}
                onChange={event => setProfileForm(current => ({ ...current, namaOpd: event.target.value }))}
                required
                disabled={profileSaving}
              />
            </label>
            <label>Bidang/Unit Kerja
              <input
                type="text"
                autoComplete="off"
                value={profileForm.bidangUnitKerja}
                onChange={event => setProfileForm(current => ({ ...current, bidangUnitKerja: event.target.value }))}
                required
                disabled={profileSaving}
              />
            </label>
            <div className="full actions">
              <button className="primary" type="submit" disabled={profileSaving}>
                {profileSaving ? <RefreshCw size={16} className="spin" aria-hidden="true"/> : <Save size={16} aria-hidden="true"/>}
                {profileSaving ? "Menyimpan profil..." : profile ? "Simpan perubahan profil" : "Simpan profil"}
              </button>
            </div>
          </form>
        )}
        {profileMessage && <p className="alert success" role="status">{profileMessage}</p>}
        {profileError && <p className="alert error" role="alert">{profileError}</p>}
      </section>
    </main>
  );
}
