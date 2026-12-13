"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { Check, LogOut, Pencil, Plus, RefreshCw, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { formatDate, SKP_INDICATORS, SkpActivity, SkpIndicator, todayInMakassar } from "@/lib/skp";

export default function HomePage() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [activities, setActivities] = useState<SkpActivity[]>([]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [forgotPassword, setForgotPassword] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [activity, setActivity] = useState("");
  const [date, setDate] = useState("");
  const [indicator, setIndicator] = useState<SkpIndicator | "">("");
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editActivity, setEditActivity] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editIndicator, setEditIndicator] = useState<SkpIndicator | "">("");
  const [updating, setUpdating] = useState(false);
  const [importText, setImportText] = useState("");
  const [importing, setImporting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!supabase) { setLoading(false); return; }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === "PASSWORD_RECOVERY" && nextSession) {
        sessionStorage.setItem("skp-password-recovery-user", nextSession.user.id);
        window.location.replace("/reset-password");
        return;
      }
      setSession(nextSession);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  async function loadActivities() {
    if (!supabase || !session?.user) return;
    const { data, error: queryError } = await supabase
      .from("skp_activities")
      .select("id,tanggal,aktivitas,indikator,photo_upload_status,drive_file_url,created_at")
      .order("tanggal", { ascending: false })
      .order("created_at", { ascending: false });
    if (queryError) setError(queryError.message);
    else setActivities((data ?? []) as SkpActivity[]);
  }

  useEffect(() => { loadActivities(); }, [session]);

  const count = useMemo(() => activities.length, [activities]);

  async function signIn(event: FormEvent) {
    event.preventDefault();
    setError(""); setMessage("");
    if (!supabase) return setError("Konfigurasi Supabase belum diisi. Salin .env.example menjadi .env.local.");
    setAuthBusy(true);
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (authError) setError(authError.code === "invalid_credentials" || authError.message === "Invalid login credentials"
        ? "Email atau password salah. Lupa password? Silahkan klik tombol lupa password."
        : "Tidak dapat masuk. Periksa koneksi Anda atau hubungi administrator.");
    } catch {
      setError("Tidak dapat terhubung. Periksa koneksi Anda dan coba lagi.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function requestPasswordReset(event: FormEvent) {
    event.preventDefault();
    setError(""); setMessage("");
    if (!supabase) return setError("Konfigurasi Supabase belum tersedia.");
    setAuthBusy(true);
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (resetError) {
        setError("Permintaan reset belum dapat diproses. Tunggu beberapa saat lalu coba lagi atau hubungi administrator.");
      } else {
        setMessage("Jika email terdaftar, link reset password akan dikirim. Periksa kotak masuk dan folder spam. Gunakan link terbaru untuk melanjutkan.");
      }
    } catch {
      setError("Tidak dapat terhubung. Periksa koneksi Anda dan coba lagi.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function saveActivity(event: FormEvent) {
    event.preventDefault();
    setError(""); setMessage("");
    if (!supabase || !session?.user) return;
    if (!activity.trim() || !indicator) return setError("Lengkapi aktivitas dan pilih indikator.");
    setSaving(true);
    const { error: insertError } = await supabase.from("skp_activities").insert({
      user_id: session.user.id,
      tanggal: date || todayInMakassar(),
      aktivitas: activity.trim(),
      indikator: indicator,
      source: "web",
      photo_upload_status: "not_required",
    });
    setSaving(false);
    if (insertError) return setError(insertError.message);
    setActivity(""); setDate(todayInMakassar()); setIndicator("");
    setMessage("Aktivitas berhasil disimpan.");
    await loadActivities();
  }

  function parseImportLines(text: string): { tanggal: string; aktivitas: string; indikator: SkpIndicator }[] | { error: string } {
    const lines = text.split("\n").map(l => l.trim()).filter(l => l.length > 0);
    const results: { tanggal: string; aktivitas: string; indikator: SkpIndicator }[] = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const parts = line.split("|").map(p => p.trim());
      if (parts.length < 3) {
        return { error: `Baris ${i + 1}: format harus "Tanggal | Aktivitas | Indikator SKP"` };
      }
      const [tanggal, aktivitas, indikator] = parts;

      if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
        return { error: `Baris ${i + 1}: tanggal harus dalam format YYYY-MM-DD (ditemukan: ${tanggal})` };
      }
      if (!aktivitas) {
        return { error: `Baris ${i + 1}: aktivitas tidak boleh kosong` };
      }
      if (!SKP_INDICATORS.includes(indikator as SkpIndicator)) {
        return { error: `Baris ${i + 1}: indikator tidak valid. Pilih salah satu dari daftar indikator SKP.` };
      }

      results.push({ tanggal, aktivitas, indikator: indikator as SkpIndicator });
    }

    if (results.length === 0) return { error: "Tidak ada baris yang dapat diimpor." };
    return results;
  }

  async function importActivities() {
    setError(""); setMessage("");
    if (!supabase || !session?.user) return;
    const parsed = parseImportLines(importText);
    if ("error" in parsed) return setError(parsed.error);

    setImporting(true);
    const rows = parsed.map(r => ({
      user_id: session.user.id,
      tanggal: r.tanggal,
      aktivitas: r.aktivitas,
      indikator: r.indikator,
      source: "web",
      photo_upload_status: "not_required" as const,
    }));

    const { error: insertError } = await supabase.from("skp_activities").insert(rows);
    setImporting(false);
    if (insertError) return setError(insertError.message);

    setImportText("");
    setMessage(`${rows.length} aktivitas berhasil diimpor.`);
    await loadActivities();
  }

  async function signOut() {
    if (supabase) await supabase.auth.signOut();
    setActivities([]);
    cancelEdit();
  }

  function beginEdit(item: SkpActivity) {
    setError("");
    setMessage("");
    setEditingId(item.id);
    setEditActivity(item.aktivitas);
    setEditDate(item.tanggal);
    setEditIndicator(item.indikator);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditActivity("");
    setEditDate("");
    setEditIndicator("");
  }

  async function updateActivity(event: FormEvent, activityId: string) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!supabase || !session?.user) return;
    if (!editActivity.trim() || !editDate || !editIndicator) {
      return setError("Lengkapi aktivitas, tanggal, dan pilih indikator.");
    }

    setUpdating(true);
    const { data, error: updateError } = await supabase
      .from("skp_activities")
      .update({
        tanggal: editDate,
        aktivitas: editActivity.trim(),
        indikator: editIndicator,
        updated_at: new Date().toISOString(),
      })
      .eq("id", activityId)
      .eq("user_id", session.user.id)
      .select("id")
      .maybeSingle();
    setUpdating(false);

    if (updateError) return setError(updateError.message);
    if (!data) return setError("Aktivitas tidak ditemukan atau Anda tidak memiliki akses untuk mengubahnya.");

    cancelEdit();
    setMessage("Aktivitas berhasil diperbarui.");
    await loadActivities();
  }

  if (loading) return <main className="center"><p>Memuat aplikasi...</p></main>;

  if (!session) {
    return (
      <main className="login-wrap">
        <section className="login-card">
          <div className="eyebrow">PERSONAL WORK LOG</div>
          <h1>SKP Activity Tracker</h1>
          <p className="muted">{forgotPassword ? "Masukkan email akun untuk menerima link reset password." : "Masuk untuk mencatat dan meninjau aktivitas kerja."}</p>
          {!supabase && <div className="alert error">Konfigurasi Supabase belum tersedia. Isi variabel pada file .env.local.</div>}
          <form onSubmit={forgotPassword ? requestPasswordReset : signIn} className="stack">
            <label>Email<input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required /></label>
            {!forgotPassword && <label>Password<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required /></label>}
            <button className="primary" disabled={!supabase || authBusy}>{authBusy ? "Memproses..." : forgotPassword ? "Kirim link reset password" : "Masuk"}</button>
            <button className="secondary" type="button" disabled={authBusy} onClick={() => { setForgotPassword(!forgotPassword); setPassword(""); setError(""); setMessage(""); }}>
              {forgotPassword ? "Kembali ke login" : "Lupa password"}
            </button>
          </form>
          {error && <p className="alert error" role="alert">{error}</p>}
          {message && <p className="alert success" role="status">{message}</p>}
          <p className="hint">Akun dibuat oleh administrator melalui Supabase. Pendaftaran publik tidak disediakan pada tahap ini.</p>
        </section>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div><div className="eyebrow">PERSONAL WORK LOG</div><h1>SKP Activity Tracker</h1></div>
        <button className="secondary" onClick={signOut}><LogOut size={16}/> Keluar</button>
      </header>

      <section className="summary">
        <div><span className="muted">Total aktivitas tercatat</span><strong>{count}</strong></div>
        <div><span className="muted">Akun aktif</span><strong className="email">{session.user.email}</strong></div>
      </section>

      <section className="panel">
        <div className="section-heading"><div><h2>Tambah aktivitas</h2><p className="muted">Pilih indikator resmi secara manual.</p></div></div>
        <form onSubmit={saveActivity} className="form-grid">
          <label className="full">Aktivitas<textarea value={activity} onChange={e=>setActivity(e.target.value)} placeholder="Contoh: Menyusun lesson plan untuk unit kompetensi..." rows={3} required /></label>
          <label>Tanggal<input type="date" value={date || todayInMakassar()} onChange={e=>setDate(e.target.value)} required /></label>
          <label className="full">Indikator SKP
            <select value={indicator} onChange={e=>setIndicator(e.target.value as SkpIndicator)} required>
              <option value="">Pilih satu indikator</option>
              {SKP_INDICATORS.map((item, index)=><option key={item} value={item}>{index+1}. {item}</option>)}
            </select>
          </label>
          <div className="full upload-note">Foto bersifat opsional dan belum diaktifkan pada tahap pertama. Integrasi Google Drive dikerjakan pada tahap berikutnya.</div>
          <div className="full actions"><button className="primary" type="submit" disabled={saving}><Plus size={16}/>{saving ? "Menyimpan..." : "Simpan aktivitas"}</button></div>
        </form>
        {message && <p className="alert success">{message}</p>}
        {error && <p className="alert error">{error}</p>}
      </section>

      <section className="panel">
        <div className="section-heading"><div><h2>Impor banyak aktivitas</h2><p className="muted">Tempelkan beberapa aktivitas sekaligus. Format per baris: <code>YYYY-MM-DD | Aktivitas | Indikator SKP</code>. Bukti dukung dikosongkan (status: tidak perlu foto).</p></div></div>
        <form onSubmit={(e) => { e.preventDefault(); importActivities(); }} className="form-grid">
          <label className="full">Daftar aktivitas
            <textarea value={importText} onChange={e=>setImportText(e.target.value)} rows={6} placeholder="Contoh:
2026-12-07 | Mempelajari materi pembelajaran Excel di nglikidata.com | Kuantitas - Jumlah Media Pembelajaran Berdasarkan Kompetensi
2026-12-07 | Mengikuti apel kekuatan ASN Pemprov NTT | Waktu - Terlaksananya Tugas Lain yang Diberikan Oleh Atasan Baik Secara Lisan / Tertulis" required /></label>
          <div className="full actions">
            <button className="primary" type="submit" disabled={importing}><Plus size={16}/>{importing ? "Mengimpor..." : "Impor semua aktivitas"}</button>
          </div>
        </form>
        {message && <p className="alert success">{message}</p>}
        {error && <p className="alert error">{error}</p>}
      </section>

      <section className="panel">
        <div className="section-heading"><div><h2>Riwayat aktivitas</h2><p className="muted">Data yang ditampilkan berasal dari akun ini.</p></div><button className="secondary" onClick={loadActivities}><RefreshCw size={15}/> Muat ulang</button></div>
        {activities.length === 0 ? <div className="empty">Belum ada aktivitas. Tambahkan catatan pertama melalui formulir di atas.</div> :
          <div className="activity-list">{activities.map(item => <article className="activity" key={item.id}>
            {editingId === item.id ? (
              <form className="form-grid edit-form" onSubmit={event => updateActivity(event, item.id)}>
                <label className="full">Aktivitas
                  <textarea value={editActivity} onChange={event => setEditActivity(event.target.value)} rows={3} required />
                </label>
                <label>Tanggal
                  <input type="date" value={editDate} onChange={event => setEditDate(event.target.value)} required />
                </label>
                <label className="full">Indikator SKP
                  <select value={editIndicator} onChange={event => setEditIndicator(event.target.value as SkpIndicator)} required>
                    <option value="">Pilih satu indikator</option>
                    {SKP_INDICATORS.map((value, index) => <option key={value} value={value}>{index + 1}. {value}</option>)}
                  </select>
                </label>
                <div className="full edit-note">Bukti dukung yang sudah tersimpan tidak diubah.</div>
                <div className="full actions">
                  <button className="secondary" type="button" onClick={cancelEdit} disabled={updating}><X size={16} />Batal</button>
                  <button className="primary" type="submit" disabled={updating}><Check size={16} />{updating ? "Menyimpan..." : "Simpan perubahan"}</button>
                </div>
              </form>
            ) : <>
              <div className="activity-meta"><span>{formatDate(item.tanggal)}</span><span className="status">{item.photo_upload_status === "uploaded" ? "Foto tersimpan" : item.photo_upload_status === "failed" ? "Upload foto gagal" : "Tanpa foto"}</span></div>
              <p>{item.aktivitas}</p><small>{item.indikator}</small>
              <div className="activity-actions"><button className="secondary" type="button" onClick={() => beginEdit(item)}><Pencil size={15} />Edit</button></div>
            </>}
          </article>)}</div>}
      </section>
      <footer>SKP Activity Tracker · Zona waktu acuan: Asia/Makassar (WITA)</footer>
    </main>
  );
}
