"use client";

import Image from "next/image";
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { Check, Download, ExternalLink, LogOut, Paperclip, Pencil, Plus, RefreshCw, Trash2, Upload, X } from "lucide-react";
import { HistoryPagination } from "@/components/history-pagination";
import { SkpIndicatorConfig } from "@/components/skp-indicator-config";
import { ThemeToggle } from "@/components/theme-toggle";
import { TimeRangeSlider } from "@/components/time-range-slider";
import { supabase } from "@/lib/supabase";
import { defaultTimeRange, EVIDENCE_ACCEPT, explainDatabaseError, formatDate, formatIndicatorLabel, formatMonth, formatProfileOrganization, formatTimeRange, normalizeTime, SkpActivity, SkpIndicatorRecord, SkpUserProfile, todayInMakassar, toDatabaseTime, validateEvidenceFile, validateTimeRange } from "@/lib/skp";
import { fetchSkpUserProfile } from "@/lib/skp-profile";

const HISTORY_PAGE_SIZE = 10;
const DEVELOPER_CONTACT_URL = "https://linktr.ee/aristiadintt";

export default function HomePage() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [activities, setActivities] = useState<SkpActivity[]>([]);
  const [indicators, setIndicators] = useState<SkpIndicatorRecord[]>([]);
  const [indicatorsLoading, setIndicatorsLoading] = useState(false);
  const [indicatorConfigError, setIndicatorConfigError] = useState("");
  const [historyPage, setHistoryPage] = useState(1);
  const historyListRef = useRef<HTMLDivElement | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [forgotPassword, setForgotPassword] = useState(false);
  const [signingUp, setSigningUp] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [activity, setActivity] = useState("");
  const [date, setDate] = useState("");
  const [timeRange, setTimeRange] = useState(() => defaultTimeRange());
  const [indicator, setIndicator] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ message: string; folderUrl?: string }>({ message: "" });
  const { message } = notice;
  function setMessage(message: string, folderUrl?: string) {
    setNotice({ message, folderUrl });
  }
  const [error, setError] = useState("");
  const [reportMonth, setReportMonth] = useState(todayInMakassar().slice(0, 7));
  const [exporting, setExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState("");
  const [exportError, setExportError] = useState("");
  const [evidence, setEvidence] = useState<File | null>(null);
  const [evidenceInputKey, setEvidenceInputKey] = useState(0);
  const [uploadingActivityId, setUploadingActivityId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editActivity, setEditActivity] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editTimeRange, setEditTimeRange] = useState({ start: "", end: "" });
  const [editIndicator, setEditIndicator] = useState("");
  const [updatingActivityId, setUpdatingActivityId] = useState<string | null>(null);
  const [deleteCandidate, setDeleteCandidate] = useState<SkpActivity | null>(null);
  const [deletingActivityId, setDeletingActivityId] = useState<string | null>(null);
  const [deletedEvidenceReminder, setDeletedEvidenceReminder] = useState<{
    aktivitas: string;
    driveFileUrl: string | null;
  } | null>(null);
  const [googleDriveConnected, setGoogleDriveConnected] = useState<boolean | null>(null);
  const [googleDriveBusy, setGoogleDriveBusy] = useState(false);
  const [profile, setProfile] = useState<SkpUserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState("");
  const profileRequestRef = useRef(0);

  // The history only shows the selected reporting month; a cleared picker shows every month.
  const monthlyActivities = useMemo(
    () => (reportMonth ? activities.filter(item => item.tanggal.slice(0, 7) === reportMonth) : activities),
    [activities, reportMonth],
  );
  const totalPages = Math.max(1, Math.ceil(monthlyActivities.length / HISTORY_PAGE_SIZE));
  // Deleting the last row of the last page shrinks the list; clamp instead of resetting.
  const currentPage = Math.min(historyPage, totalPages);
  const pagedActivities = useMemo(
    () => monthlyActivities.slice((currentPage - 1) * HISTORY_PAGE_SIZE, currentPage * HISTORY_PAGE_SIZE),
    [monthlyActivities, currentPage],
  );

  const changePage = useCallback((next: number) => {
    setHistoryPage(next);
    historyListRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === "PASSWORD_RECOVERY" && nextSession) {
        window.location.replace("/reset-password");
        return;
      }
      setSession(nextSession);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id;

  // Only show profile data that belongs to the currently signed-in user.
  const activeProfile = profile && profile.user_id === userId ? profile : null;
  const profileOrganization = activeProfile ? formatProfileOrganization(activeProfile) : "";

  const indicatorLabels = useMemo(
    () => Array.from(new Set(indicators.map(item => formatIndicatorLabel(item.aspek, item.indikator)))),
    [indicators],
  );

  const loadIndicators = useCallback(async () => {
    if (!supabase || !userId) {
      setIndicators([]);
      setIndicatorConfigError("");
      return;
    }

    setIndicatorsLoading(true);
    const { data, error: queryError } = await supabase
      .from("skp_indicators")
      .select("id,aspek,indikator,urutan,sumber_file,is_manual,updated_at")
      .order("urutan", { ascending: true })
      .order("created_at", { ascending: true });
    setIndicatorsLoading(false);

    if (queryError) {
      setIndicatorConfigError(explainDatabaseError(queryError.message));
    } else {
      setIndicators((data ?? []) as SkpIndicatorRecord[]);
      setIndicatorConfigError("");
    }
  }, [userId]);

  useEffect(() => {
    void loadIndicators();
  }, [loadIndicators]);

  // Re-uploading the PDF can remove an option that was selected in the add form.
  useEffect(() => {
    setIndicator(current => (current && !indicatorLabels.includes(current) ? "" : current));
  }, [indicatorLabels]);

  const loadProfile = useCallback(async () => {
    const requestId = profileRequestRef.current + 1;
    profileRequestRef.current = requestId;

    if (!supabase || !userId) {
      setProfile(null);
      setProfileLoading(false);
      setProfileError("");
      return;
    }

    setProfile(null);
    setProfileError("");
    setProfileLoading(true);

    const { profile: savedProfile, error: loadError } = await fetchSkpUserProfile(userId);
    // Ignore responses that arrive after sign-out or a newer profile request.
    if (profileRequestRef.current !== requestId) return;
    setProfileLoading(false);

    if (loadError) {
      setProfileError(loadError);
      return;
    }

    if (savedProfile) setProfile(savedProfile);
  }, [userId]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const loadGoogleDriveStatus = useCallback(async () => {
    if (!supabase || !session) return;
    const { data } = await supabase.auth.getSession();
    const accessToken = data.session?.access_token;
    if (!accessToken) return;
    const response = await fetch("/api/google-drive/connection", { headers: { Authorization: `Bearer ${accessToken}` } });
    const result = await response.json().catch(() => null) as { connected?: boolean } | null;
    if (response.ok) setGoogleDriveConnected(result?.connected === true);
  }, [session]);

  useEffect(() => {
    void loadGoogleDriveStatus();
  }, [loadGoogleDriveStatus]);

  async function connectGoogleDrive() {
    if (!supabase) return;
    setGoogleDriveBusy(true);
    try {
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) throw new Error("Sesi login tidak tersedia. Silakan login kembali.");
      const response = await fetch("/api/google-drive/connect", { headers: { Authorization: `Bearer ${accessToken}` } });
      const result = await response.json().catch(() => null) as { authorizationUrl?: string; error?: string } | null;
      if (!response.ok || !result?.authorizationUrl) throw new Error(result?.error || "Google Drive belum dapat disambungkan.");
      window.location.assign(result.authorizationUrl);
    } catch (connectError) {
      setError(connectError instanceof Error ? connectError.message : "Google Drive belum dapat disambungkan.");
      setGoogleDriveBusy(false);
    }
  }

  async function disconnectGoogleDrive() {
    if (!supabase || !window.confirm("Putuskan koneksi Google Drive? Bukti yang sudah tersimpan tidak akan dihapus.")) return;
    setGoogleDriveBusy(true);
    try {
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) throw new Error("Sesi login tidak tersedia. Silakan login kembali.");
      const response = await fetch("/api/google-drive/connection", { method: "DELETE", headers: { Authorization: `Bearer ${accessToken}` } });
      if (!response.ok) throw new Error("Koneksi Google Drive belum dapat diputus.");
      setGoogleDriveConnected(false);
      setMessage("Koneksi Google Drive telah diputus.");
    } catch (disconnectError) {
      setError(disconnectError instanceof Error ? disconnectError.message : "Koneksi Google Drive belum dapat diputus.");
    } finally {
      setGoogleDriveBusy(false);
    }
  }

  const loadActivities = useCallback(async () => {
    if (!supabase || !userId) return;

    const { data, error: queryError } = await supabase
      .from("skp_activities")
      .select("id,tanggal,aktivitas,indikator,photo_upload_status,drive_file_url,created_at,waktu_mulai,waktu_selesai")
      .order("tanggal", { ascending: false })
      .order("created_at", { ascending: false });

    if (queryError) setError(explainDatabaseError(queryError.message));
    else setActivities((data ?? []) as SkpActivity[]);
  }, [userId]);

  useEffect(() => {
    void loadActivities();
  }, [loadActivities]);

  // The summary follows the same scope as the history: the selected month, or
  // every month when the picker is cleared.
  const count = monthlyActivities.length;

  async function signIn(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");

    if (!supabase) {
      setError("Konfigurasi Supabase belum diisi. Salin .env.example menjadi .env.local.");
      return;
    }

    setAuthBusy(true);
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (authError) {
        setError(authError.code === "invalid_credentials" || authError.message === "Invalid login credentials"
          ? "Email atau password salah. Lupa password? Silahkan klik tombol lupa password."
          : "Tidak dapat masuk. Periksa koneksi Anda atau hubungi administrator.");
      }
    } catch {
      setError("Tidak dapat terhubung. Periksa koneksi Anda dan coba lagi.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function signUp(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");

    if (!supabase) {
      setError("Konfigurasi Supabase belum tersedia.");
      return;
    }

    if (password.length < 8) {
      setError("Password harus terdiri dari minimal 8 karakter.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Konfirmasi password tidak sama.");
      return;
    }

    setAuthBusy(true);
    try {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { emailRedirectTo: window.location.origin },
      });

      if (signUpError) {
        setError("Pendaftaran belum dapat diproses. Periksa data Anda lalu coba lagi.");
      } else if (!data.session) {
        setMessage("Pendaftaran berhasil. Periksa email Anda untuk memverifikasi akun sebelum masuk.");
      } else {
        setMessage("Pendaftaran berhasil. Anda telah masuk.");
      }
    } catch {
      setError("Tidak dapat terhubung. Periksa koneksi Anda dan coba lagi.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function requestPasswordReset(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");

    if (!supabase) {
      setError("Konfigurasi Supabase belum tersedia.");
      return;
    }

    setAuthBusy(true);
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (resetError) {
        setError("Permintaan reset belum dapat diproses. Tunggu beberapa saat lalu coba lagi atau hubungi administrator.");
      } else {
        // This stays neutral so the form cannot be used to discover which email addresses have accounts.
        setMessage("Jika email terdaftar, link reset password akan dikirim. Periksa kotak masuk dan folder spam.");
      }
    } catch {
      setError("Tidak dapat terhubung. Periksa koneksi Anda dan coba lagi.");
    } finally {
      setAuthBusy(false);
    }
  }

  const uploadEvidenceForActivity = useCallback(async (activityId: string, file: File): Promise<{ error?: string; folderUrl?: string }> => {
    if (!supabase) return { error: "Konfigurasi Supabase belum tersedia." };
    const validationError = validateEvidenceFile(file);
    if (validationError) return { error: validationError };

    setUploadingActivityId(activityId);

    try {
      const { data, error: sessionError } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;

      if (sessionError || !accessToken) {
        throw new Error("Sesi login tidak tersedia. Silakan login kembali.");
      }

      const formData = new FormData();
      formData.append("activityId", activityId);
      formData.append("evidence", file);

      const response = await fetch("/api/activities/photo", {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}` },
        body: formData,
      });

      const result = await response.json().catch(() => null) as { error?: string; success?: boolean; driveFolderUrl?: string } | null;
      if (!response.ok) {
        throw new Error(result?.error || "File bukti gagal diunggah.");
      }

      return { folderUrl: result?.driveFolderUrl };
    } catch (uploadError) {
      return { error: uploadError instanceof Error ? uploadError.message : "Terjadi kesalahan saat mengunggah bukti." };
    } finally {
      setUploadingActivityId(null);
    }
  }, []);

  async function saveActivity(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");

    if (!supabase || !userId) return;
    if (!activity.trim() || !indicator) {
      setError("Lengkapi aktivitas dan pilih indikator.");
      return;
    }
    if (!indicatorLabels.includes(indicator)) {
      setError("Indikator SKP tidak ada pada daftar indikator akun ini. Pilih ulang indikator atau unggah PDF SKP tahunan terbaru.");
      return;
    }

    const timeError = validateTimeRange(timeRange.start, timeRange.end);
    if (timeError) {
      setError(timeError);
      return;
    }

    const selectedEvidence = evidence;
    if (selectedEvidence) {
      if (googleDriveConnected !== true) {
        setError("Sambungkan Google Drive Anda sebelum mengunggah bukti.");
        return;
      }
      const validationError = validateEvidenceFile(selectedEvidence);
      if (validationError) {
        setError(validationError);
        return;
      }
    }

    // The history is scoped to the reporting month, so the month of the saved date wins.
    const savedDate = date || todayInMakassar();
    setSaving(true);
    const { data: insertedActivity, error: insertError } = await supabase
      .from("skp_activities")
      .insert({
        user_id: userId,
        tanggal: savedDate,
        aktivitas: activity.trim(),
        indikator: indicator,
        waktu_mulai: toDatabaseTime(timeRange.start),
        waktu_selesai: toDatabaseTime(timeRange.end),
        source: "web",
        photo_upload_status: selectedEvidence ? "pending" : "not_required",
      })
      .select("id")
      .single();
    setSaving(false);

    if (insertError || !insertedActivity) {
      setError(insertError ? explainDatabaseError(insertError.message) : "Aktivitas gagal disimpan.");
      return;
    }

    setActivity("");
    setDate(todayInMakassar());
    setTimeRange(defaultTimeRange());
    setIndicator("");
    setHistoryPage(1);
    if (savedDate.slice(0, 7) !== reportMonth) setReportMonth(savedDate.slice(0, 7));
    setEvidence(null);
    setEvidenceInputKey(current => current + 1);
    setMessage("Aktivitas berhasil disimpan.");

    if (selectedEvidence) {
      setMessage("Aktivitas tersimpan. Bukti sedang diunggah ke Google Drive...");
      const uploadResult = await uploadEvidenceForActivity(insertedActivity.id, selectedEvidence);
      if (uploadResult.error) {
        setMessage("");
        setError(`Aktivitas tetap tersimpan, tetapi bukti belum berhasil diunggah: ${uploadResult.error}`);
      } else {
        setMessage("Aktivitas dan bukti berhasil disimpan ke Google Drive.", uploadResult.folderUrl);
      }
    }

    await loadActivities();
  }

  async function deleteActivity(item: SkpActivity) {
    if (!supabase || !userId) {
      setError("Sesi login tidak tersedia. Silakan login kembali.");
      return;
    }

    setError("");
    setMessage("");
    setDeletingActivityId(item.id);

    try {
      const { data: deletedActivity, error: deleteError } = await supabase
        .from("skp_activities")
        .delete()
        .eq("id", item.id)
        .eq("user_id", userId)
        .select("id")
        .maybeSingle();

      if (deleteError) {
        throw new Error(deleteError.message);
      }

      if (!deletedActivity) {
        throw new Error("Aktivitas tidak ditemukan atau tidak dapat dihapus. Muat ulang riwayat.");
      }

      setActivities(current => current.filter(activityItem => activityItem.id !== item.id));
      setDeleteCandidate(null);

      if (item.drive_file_url || item.photo_upload_status === "uploaded") {
        setDeletedEvidenceReminder({
          aktivitas: item.aktivitas,
          driveFileUrl: item.drive_file_url,
        });
      } else {
        setDeletedEvidenceReminder(null);
      }

      setMessage("Aktivitas berhasil dihapus dari SKP Tracker.");
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Aktivitas gagal dihapus.");
    } finally {
      setDeletingActivityId(null);
    }
  }

  function beginEdit(item: SkpActivity) {
    setError("");
    setMessage("");
    setDeleteCandidate(null);
    setEditingId(item.id);
    setEditActivity(item.aktivitas);
    setEditDate(item.tanggal);
    setEditTimeRange({
      start: normalizeTime(item.waktu_mulai) ?? "",
      end: normalizeTime(item.waktu_selesai) ?? "",
    });
    setEditIndicator(item.indikator);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditActivity("");
    setEditDate("");
    setEditTimeRange({ start: "", end: "" });
    setEditIndicator("");
  }

  async function updateActivity(event: FormEvent, activityId: string) {
    event.preventDefault();
    setError("");
    setMessage("");

    if (!supabase || !userId) {
      setError("Sesi login tidak tersedia. Silakan login kembali.");
      return;
    }
    if (!editActivity.trim() || !editDate || !editIndicator) {
      setError("Lengkapi aktivitas, tanggal, dan pilih indikator.");
      return;
    }

    const timeError = validateTimeRange(editTimeRange.start, editTimeRange.end);
    if (timeError) {
      setError(timeError);
      return;
    }

    setUpdatingActivityId(activityId);
    try {
      const { data: updatedActivity, error: updateError } = await supabase
        .from("skp_activities")
        .update({
          tanggal: editDate,
          aktivitas: editActivity.trim(),
          indikator: editIndicator,
          waktu_mulai: toDatabaseTime(editTimeRange.start),
          waktu_selesai: toDatabaseTime(editTimeRange.end),
          updated_at: new Date().toISOString(),
        })
        .eq("id", activityId)
        .eq("user_id", userId)
        .select("id")
        .maybeSingle();

      if (updateError) throw new Error(explainDatabaseError(updateError.message));
      if (!updatedActivity) throw new Error("Aktivitas tidak ditemukan atau Anda tidak memiliki akses untuk mengubahnya.");

      cancelEdit();
      setMessage("Aktivitas berhasil diperbarui.");
      await loadActivities();
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Aktivitas gagal diperbarui.");
    } finally {
      setUpdatingActivityId(null);
    }
  }

  async function downloadMonthlyReport() {
    if (!supabase || !session) return;

    setExporting(true);
    setExportMessage("");
    setExportError("");

    try {
      const { data, error: sessionError } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;

      if (sessionError || !accessToken) {
        throw new Error("Sesi login tidak tersedia. Silakan login kembali.");
      }

      const response = await fetch(`/api/reports/monthly?month=${encodeURIComponent(reportMonth)}`, {
        method: "GET",
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      if (!response.ok) {
        const result = await response.json().catch(() => null) as { error?: string } | null;
        throw new Error(result?.error || "Gagal mengunduh laporan XLSX.");
      }

      const blob = await response.blob();
      if (!blob.size) throw new Error("File XLSX yang diterima kosong.");

      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = `riwayat-aktivitas-skp-${reportMonth}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);

      setExportMessage("File XLSX berhasil dibuat dan diunduh.");
    } catch (downloadError) {
      setExportError(downloadError instanceof Error ? downloadError.message : "Terjadi kesalahan saat mengunduh file.");
    } finally {
      setExporting(false);
    }
  }

  async function signOut() {
    if (supabase) await supabase.auth.signOut();
    profileRequestRef.current += 1;
    setActivities([]);
    setIndicators([]);
    setIndicatorConfigError("");
    setProfile(null);
    setProfileLoading(false);
    setProfileError("");
    cancelEdit();
  }

  if (loading) return <main className="center"><p>Memuat aplikasi...</p></main>;

  if (!session) {
    return (
      <main className="login-wrap">
        <ThemeToggle className="login-theme-toggle" />
        <div className="login-content">
          <div className="login-brand" aria-label="Identitas aplikasi">
            <div className="login-logo">
              <Image src="/images/logo-ntt.jpg" alt="Logo Provinsi Nusa Tenggara Timur" width={358} height={336} priority />
            </div>
            <div className="eyebrow">PROVINSI NUSA TENGGARA TIMUR</div>
            <h1>SKP Activity Tracker</h1>
            <p>Sikinerja NTT</p>
          </div>
          <section className="login-card">
            <div className="eyebrow">LOGIN USER</div>
            <h2>SKP Activity Tracker - Sikinerja NTT</h2>
            <p className="muted">{forgotPassword ? "Masukkan email akun untuk menerima link reset password." : signingUp ? "Daftarkan akun baru untuk mulai mencatat aktivitas kerja." : "Masuk untuk mencatat dan meninjau aktivitas kerja."}</p>
            {!supabase && <div className="alert error">Konfigurasi Supabase belum tersedia. Isi variabel pada file .env.local.</div>}
            <form onSubmit={forgotPassword ? requestPasswordReset : signingUp ? signUp : signIn} className="stack">
              <label>Email<input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required /></label>
              {!forgotPassword && <label>Password<input type="password" autoComplete={signingUp ? "new-password" : "current-password"} value={password} onChange={e=>setPassword(e.target.value)} required /></label>}
              {signingUp && <label>Konfirmasi password<input type="password" autoComplete="new-password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} required /></label>}
              <button className="primary" disabled={!supabase || authBusy}>{authBusy ? "Memproses..." : forgotPassword ? "Kirim link reset password" : signingUp ? "Daftar" : "Masuk"}</button>
              <button
                className="secondary"
                type="button"
                disabled={authBusy}
                onClick={() => {
                  setForgotPassword(current => !current);
                  setSigningUp(false);
                  setPassword("");
                  setConfirmPassword("");
                  setError("");
                  setMessage("");
                }}
              >
                {forgotPassword ? "Kembali ke login" : "Lupa password"}
              </button>
              {!forgotPassword && <button
                className="secondary"
                type="button"
                disabled={authBusy}
                onClick={() => {
                  setSigningUp(current => !current);
                  setPassword("");
                  setConfirmPassword("");
                  setError("");
                  setMessage("");
                }}
              >
                {signingUp ? "Sudah punya akun? Masuk" : "Buat akun baru"}
              </button>}
            </form>
            {error && <p className="alert error" role="alert">{error}</p>}
            {message && <p className="alert success" role="status">{message}</p>}
            {signingUp && <p className="hint">Setelah mendaftar, verifikasi email Anda bila diminta oleh Supabase.</p>}
          </section>
          <section className="login-info" aria-labelledby="tentang-aplikasi">
            <h2 id="tentang-aplikasi">Tentang SKP Activity Tracker</h2>
            <p>Aplikasi web untuk mencatat, meninjau, dan melaporkan aktivitas kerja harian guna mendukung penyusunan SKP.</p>
            <ul>
              <li>Catat aktivitas harian dengan tanggal, waktu mulai-selesai, dan indikator SKP.</li>
              <li>Buat daftar indikator dari PDF SKP tahunan atau tambahkan manual.</li>
              <li>Unggah bukti dukung opsional ke Google Drive pribadi Anda.</li>
              <li>Ekspor riwayat aktivitas bulanan ke XLSX.</li>
            </ul>
            <p className="login-info-links">
              <Link href="/privacy">Kebijakan Privasi</Link>
              <span className="dot" aria-hidden="true">·</span>
              <Link href="/terms">Syarat &amp; Ketentuan</Link>
            </p>
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="topbar-brand">
          <span className="brand-logo">
            <Image src="/images/logo-ntt.jpg" alt="Logo Provinsi Nusa Tenggara Timur" width={358} height={336} priority />
          </span>
          <div><div className="eyebrow">PERSONAL WORK LOG</div><h1>SKP Activity Tracker</h1>{profileOrganization && <p className="brand-organization">{profileOrganization}</p>}</div>
        </div>
        <div className="topbar-actions">
          <button className="secondary" type="button" onClick={googleDriveConnected ? disconnectGoogleDrive : connectGoogleDrive} disabled={googleDriveBusy || googleDriveConnected === null}>
            {googleDriveBusy ? "Memproses..." : googleDriveConnected ? "Putuskan Google Drive" : "Sambungkan Google Drive"}
          </button>
          <button className="secondary" onClick={signOut}><LogOut size={16}/> Keluar</button>
          <ThemeToggle />
        </div>
      </header>

      <section className="summary">
        <div><span className="muted">Total aktivitas{reportMonth ? ` ${formatMonth(reportMonth)}` : ""}</span><strong>{count}</strong></div>
        <div className="account-summary">
          <div className="account-identity">
            {profileLoading ? (
              <strong className="account-name">Memuat profil...</strong>
            ) : activeProfile ? (
              <>
                <span
                  className="profile-status-icon is-filled"
                  role="img"
                  aria-label="Profil sudah dilengkapi"
                  data-tooltip="Profil sudah dilengkapi"
                  tabIndex={0}
                >
                  <Check size={13} strokeWidth={3} aria-hidden="true" />
                </span>
                <strong className="account-name">{activeProfile.nama}</strong>
                <span className="account-nip">NIP {activeProfile.nip}</span>
              </>
            ) : (
              <>
                <span
                  className="profile-status-icon is-empty"
                  role="img"
                  aria-label="Profil belum dilengkapi"
                  data-tooltip="Profil belum dilengkapi"
                  tabIndex={0}
                >
                  <X size={13} strokeWidth={3} aria-hidden="true" />
                </span>
                <strong className="account-name">Nama dan NIP belum diisi</strong>
              </>
            )}
          </div>
          <div className="account-meta">
            <span className="account-email">{session.user.email}</span>
            {!profileLoading && <Link className="account-edit-link" href="/profile">{activeProfile ? "Edit profil" : "Isi profil"}</Link>}
          </div>
        </div>
      </section>

      {profileError && <p className="alert error profile-error" role="alert">{profileError}</p>}

      <section className="panel">
        <div className="section-heading">
          <div>
            <h2>Indikator SKP tahunan</h2>
            <p className="muted">Generate daftar indikator dari PDF SKP tahunan Anda atau tambahkan indikator manual. Aplikasi mengambil kolom ASPEK dan INDIKATOR KINERJA INDIVIDU pada tabel HASIL KERJA bagian A. UTAMA dan B. TAMBAHAN.</p>
          </div>
        </div>
        <SkpIndicatorConfig
          userId={session.user.id}
          indicators={indicators}
          loading={indicatorsLoading}
          sourceError={indicatorConfigError}
          onSaved={loadIndicators}
        />
      </section>

      <section className="panel">
        <div className="section-heading"><div><h2>Tambah aktivitas</h2><p className="muted">Pilih indikator dari daftar PDF SKP tahunan atau indikator manual Anda.</p></div></div>
        <form onSubmit={saveActivity} className="form-grid">
          <label className="full">Aktivitas<textarea value={activity} onChange={e=>setActivity(e.target.value)} placeholder="Contoh: Menyusun lesson plan untuk unit kompetensi..." rows={3} required /></label>
          <label>Tanggal<input type="date" value={date || todayInMakassar()} onChange={e=>setDate(e.target.value)} required /></label>
          <div className="full time-range-field">
            <TimeRangeSlider start={timeRange.start} end={timeRange.end} onChange={(start, end) => setTimeRange({ start, end })} />
            <span className="field-hint">Waktu mulai dan selesai aktivitas. Kosongkan kedua kolom bila tidak perlu dicatat.</span>
          </div>
          <label className="full">Indikator SKP
            <select value={indicator} onChange={e=>setIndicator(e.target.value)} required disabled={indicatorLabels.length === 0}>
              <option value="">{indicatorLabels.length === 0 ? "Unggah PDF SKP tahunan atau tambahkan indikator manual" : "Pilih satu indikator"}</option>
              {indicatorLabels.map((item, index)=><option key={item} value={item}>{index+1}. {item}</option>)}
            </select>
            <span className="field-hint">Daftar ini berasal dari PDF SKP tahunan yang diunggah atau indikator manual pada panel Indikator SKP tahunan.</span>
          </label>
          <label className="full">Bukti pendukung (opsional)
            <input
              key={evidenceInputKey}
              type="file"
              accept={EVIDENCE_ACCEPT}
              onChange={e=>setEvidence(e.target.files?.[0] ?? null)}
            />
            <span className="field-hint">Gambar (JPG, PNG, WebP), PDF, Word (DOC/DOCX), Excel (XLS/XLSX), atau PowerPoint (PPT/PPTX) · Maksimal 4 MB. File diunggah ke folder bulan aktivitas di Google Drive Anda setelah aktivitas tersimpan.</span>
          </label>
          {evidence && <div className="full selected-evidence"><Paperclip size={15}/><span>{evidence.name}</span><button type="button" className="text-button" onClick={()=>setEvidence(null)}>Hapus</button></div>}
          <div className="full actions"><button className="primary" type="submit" disabled={saving || uploadingActivityId !== null || indicatorLabels.length === 0}><Plus size={16}/>{saving ? "Menyimpan aktivitas..." : uploadingActivityId ? "Mengunggah bukti..." : "Simpan aktivitas"}</button></div>
        </form>
        {message && <p className="alert success" role="status">{message}{notice.folderUrl && <> <a href={notice.folderUrl} target="_blank" rel="noreferrer">Buka folder Google Drive <ExternalLink size={13}/></a></>}</p>}
        {deletedEvidenceReminder && (
          <div className="alert delete-reminder" role="status">
            <strong>Pengingat file bukti di Google Drive</strong>
            <p>Catatan &quot;{deletedEvidenceReminder.aktivitas}&quot; sudah dihapus dari aplikasi, tetapi file bukti di Drive tetap ada. Hapus file tersebut secara manual dari folder <strong>SKP Activity Tracker</strong>.</p>
            {deletedEvidenceReminder.driveFileUrl && (
              <a href={deletedEvidenceReminder.driveFileUrl} target="_blank" rel="noreferrer">
                Buka file bukti terkait di Google Drive <ExternalLink size={13}/>
              </a>
            )}
          </div>
        )}
        {error && <p className="alert error">{error}</p>}
      </section>

      <section className="panel">
        <div className="section-heading history-heading">
          <div><h2>Riwayat aktivitas</h2><p className="muted">Data yang ditampilkan berasal dari akun ini dan mengikuti bulan laporan yang dipilih.</p></div>
          <div className="history-actions">
            <button className="secondary" type="button" onClick={loadActivities}><RefreshCw size={15}/> Muat ulang</button>
          </div>
        </div>
        <div className="export-controls">
          <label className="month-picker">Bulan laporan
            <input type="month" value={reportMonth} onChange={e=>{ setReportMonth(e.target.value); setHistoryPage(1); }} />
          </label>
          <button className="primary export-button" type="button" onClick={downloadMonthlyReport} disabled={exporting || !reportMonth}>
            <Download size={16}/>{exporting ? "Menyiapkan XLSX..." : "Download XLSX"}
          </button>
        </div>
        {exportMessage && <p className="alert success" role="status">{exportMessage}</p>}
        {exportError && <p className="alert error" role="alert">{exportError}</p>}
        {monthlyActivities.length === 0 ? (
          <div className="empty">
            {activities.length === 0
              ? "Belum ada aktivitas. Tambahkan catatan pertama melalui formulir di atas."
              : `Belum ada aktivitas pada ${formatMonth(reportMonth)}. Pilih bulan lain atau tambahkan aktivitas baru.`}
          </div>
        ) : (
          <><div className="activity-list" ref={historyListRef}>{pagedActivities.map(item=><article className="activity" key={item.id}>
            <div className="activity-meta"><span>{[formatDate(item.tanggal), formatTimeRange(item.waktu_mulai, item.waktu_selesai)].filter(Boolean).join(" · ")}</span><span className="status">{item.photo_upload_status === "uploaded" ? "Bukti tersimpan" : item.photo_upload_status === "failed" ? "Upload bukti gagal" : item.photo_upload_status === "pending" ? "Menunggu upload bukti" : "Tanpa bukti"}</span></div>
            {editingId !== item.id && <><p>{item.aktivitas}</p><small>{item.indikator}</small></>}
            {editingId === item.id ? (
              <form className="form-grid edit-form" onSubmit={event => void updateActivity(event, item.id)}>
                <label className="full">Aktivitas
                  <textarea value={editActivity} onChange={event => setEditActivity(event.target.value)} rows={3} required />
                </label>
                <label>Tanggal
                  <input type="date" value={editDate} onChange={event => setEditDate(event.target.value)} required />
                </label>
                <div className="full">
                  <TimeRangeSlider start={editTimeRange.start} end={editTimeRange.end} onChange={(start, end) => setEditTimeRange({ start, end })} />
                </div>
                <label className="full">Indikator SKP
                  <select value={editIndicator} onChange={event => setEditIndicator(event.target.value)} required>
                    <option value="">Pilih satu indikator</option>
                    {Array.from(new Set([...indicatorLabels, item.indikator])).map((value, index) => <option key={value} value={value}>{index + 1}. {value}</option>)}
                  </select>
                </label>
                <div className="full edit-note">Bukti dukung yang sudah tersimpan tidak diubah.</div>
                <div className="full edit-actions">
                  <button className="secondary" type="button" onClick={cancelEdit} disabled={updatingActivityId === item.id}><X size={16}/> Batal</button>
                  <button className="primary" type="submit" disabled={updatingActivityId === item.id}><Check size={16}/>{updatingActivityId === item.id ? "Menyimpan..." : "Simpan perubahan"}</button>
                </div>
              </form>
            ) : deleteCandidate?.id === item.id ? (
              <div className="delete-confirmation">
                <div>
                  <strong>Konfirmasi penghapusan</strong>
                  <p>Aktivitas ini akan dihapus dari SKP Tracker. File bukti dukung di Google Drive tidak ikut terhapus otomatis.</p>
                  {item.drive_file_url ? (
                    <a className="evidence-link" href={item.drive_file_url} target="_blank" rel="noreferrer">
                      <ExternalLink size={14}/> Buka bukti di Google Drive sebelum menghapus
                    </a>
                  ) : (
                    <p className="delete-reminder-copy">Jika file bukti untuk aktivitas ini pernah diunggah, periksa folder <strong>SKP Activity Tracker</strong> dan hapus secara manual.</p>
                  )}
                </div>
                <div className="delete-confirmation-actions">
                  <button className="secondary" type="button" onClick={() => setDeleteCandidate(null)} disabled={deletingActivityId === item.id}>
                    Batal
                  </button>
                  <button
                    className="danger-button"
                    type="button"
                    onClick={() => void deleteActivity(item)}
                    disabled={deletingActivityId !== null || uploadingActivityId !== null || saving}
                  >
                    <Trash2 size={14}/>{deletingActivityId === item.id ? "Menghapus..." : "Ya, hapus aktivitas"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="activity-evidence-actions">
                {item.drive_file_url ? (
                  <a className="evidence-link" href={item.drive_file_url} target="_blank" rel="noreferrer"><ExternalLink size={14}/> Lihat bukti di Google Drive</a>
                ) : (
                  <label className={`evidence-upload-trigger ${uploadingActivityId === item.id ? "disabled" : ""}`}>
                    <input
                      className="visually-hidden"
                      type="file"
                      accept={EVIDENCE_ACCEPT}
                      disabled={uploadingActivityId !== null || deletingActivityId !== null}
                      onChange={e=>{
                        const selectedFile=e.target.files?.[0] ?? null;
                        e.target.value="";
                        if(selectedFile) {
                          void uploadEvidenceForActivity(item.id, selectedFile).then(async uploadResult=>{
                            if(uploadResult.error) setError(`Bukti belum berhasil diunggah: ${uploadResult.error}`);
                            else setMessage("Bukti berhasil diunggah ke Google Drive.", uploadResult.folderUrl);
                            await loadActivities();
                          });
                        }
                      }}
                    />
                    {uploadingActivityId === item.id ? <RefreshCw size={14}/> : <Upload size={14}/>}
                    {uploadingActivityId === item.id ? "Mengunggah..." : item.photo_upload_status === "failed" ? "Coba unggah ulang" : "Unggah bukti"}
                  </label>
                )}
                <button
                  className="secondary compact-button"
                  type="button"
                  onClick={() => beginEdit(item)}
                  disabled={uploadingActivityId !== null || deletingActivityId !== null || saving || editingId !== null}
                >
                  <Pencil size={14}/> Edit
                </button>
                <button
                  className="danger-text-button"
                  type="button"
                  onClick={() => {
                    setError("");
                    setMessage("");
                    setDeleteCandidate(item);
                  }}
                  disabled={uploadingActivityId !== null || deletingActivityId !== null || saving}
                >
                  <Trash2 size={14}/> Hapus aktivitas
                </button>
              </div>
            )}
          </article>)}</div>
            {totalPages > 1 && (
              <HistoryPagination currentPage={currentPage} totalItems={monthlyActivities.length} pageSize={HISTORY_PAGE_SIZE} onChange={changePage} />
            )}
          </>)}
      </section>
      <footer>
        SKP Activity Tracker · Zona waktu acuan: Asia/Makassar (WITA) ·{" "}
        <span className="footer-links">
          <Link href="/privacy">Kebijakan Privasi</Link>
          <Link href="/terms">Syarat &amp; Ketentuan</Link>
          <a href={DEVELOPER_CONTACT_URL} target="_blank" rel="noopener noreferrer">Ada kendala, kontak developer</a>
        </span>
      </footer>
    </main>
  );
}
