"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

const recoveryKey = "skp-password-recovery-user";

export default function ResetPasswordPage() {
  const [checking, setChecking] = useState(true);
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const client = supabase;
    if (!client) { setChecking(false); return; }
    let active = true;
    let recoveryUser: string | null = null;
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const params = new URLSearchParams(window.location.search);
    const linkError = hash.has("error") || params.has("error");
    if (linkError) {
      window.history.replaceState(null, "", "/reset-password");
      sessionStorage.removeItem(recoveryKey);
    }
    const { data: listener } = client.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" && session && !linkError) {
        recoveryUser = session.user.id;
        sessionStorage.setItem(recoveryKey, session.user.id);
      }
      if (event === "SIGNED_OUT" && active) {
        sessionStorage.removeItem(recoveryKey);
        setReady(false);
      }
    });
    async function checkRecovery() {
      try {
        // Wait for Supabase to consume and verify the email's recovery tokens.
        const { data: { session }, error: sessionError } = await client!.auth.getSession();
        const { data: { user }, error: userError } = await client!.auth.getUser();
        if (!active) return;
        const allowed = !linkError && !sessionError && !userError && !!session && !!user
          && (recoveryUser === user.id || sessionStorage.getItem(recoveryKey) === user.id);
        setReady(allowed);
        if (!allowed) setError("Link reset tidak valid atau sudah kedaluwarsa. Kembali ke login dan minta link baru melalui tombol Lupa password.");
      } catch {
        if (active) setError("Link belum dapat diverifikasi. Periksa koneksi dan buka kembali link reset Anda.");
      } finally {
        if (active) setChecking(false);
      }
    }
    void checkRecovery();
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, []);

  async function resetPassword(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !ready || busy) return;
    setError("");
    if (password.length < 8) return setError("Password baru minimal 8 karakter.");
    if (password !== confirmation) return setError("Konfirmasi password tidak sama.");
    setBusy(true);
    try {
      // Supabase authorizes this change using the verified recovery session, not an email/user ID from the form.
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError(updateError.code === "same_password"
          ? "Password baru harus berbeda dari password lama."
          : "Password belum dapat diubah. Pastikan memenuhi kebijakan password; jika link kedaluwarsa, minta link baru.");
        return;
      }
      sessionStorage.removeItem(recoveryKey);
      setPassword(""); setConfirmation(""); setReady(false); setDone(true);
      // Finish the recovery session; sign in again with the new password.
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) await supabase.auth.signOut({ scope: "local" });
    } catch {
      setError("Terjadi gangguan koneksi. Jika password sudah berubah, coba masuk menggunakan password baru.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-wrap">
      <section className="login-card">
        <div className="eyebrow">SKP ACTIVITY TRACKER</div>
        <h1>Reset password</h1>
        {checking ? <p className="muted" role="status">Memverifikasi link reset...</p> : done ? (
          <p className="alert success" role="status">Password berhasil diubah. Silakan masuk kembali menggunakan password baru.</p>
        ) : <>
          {!supabase && <p className="alert error" role="alert">Konfigurasi Supabase belum tersedia.</p>}
          {ready && <form className="stack" onSubmit={resetPassword}>
            <p className="muted">Buat password baru minimal 8 karakter sesuai kebijakan password akun.</p>
            <label>Password baru<input type="password" autoComplete="new-password" minLength={8} value={password} onChange={event => setPassword(event.target.value)} required disabled={busy} /></label>
            <label>Konfirmasi password baru<input type="password" autoComplete="new-password" minLength={8} value={confirmation} onChange={event => setConfirmation(event.target.value)} required disabled={busy} /></label>
            <button className="primary" disabled={busy}>{busy ? "Menyimpan..." : "Simpan password baru"}</button>
          </form>}
        </>}
        {error && <p className="alert error" role="alert">{error}</p>}
        {!busy && <p className="hint"><Link href="/">Kembali ke login</Link></p>}
      </section>
    </main>
  );
}
