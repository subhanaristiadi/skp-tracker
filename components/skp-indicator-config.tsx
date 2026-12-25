"use client";

import { FormEvent, useEffect, useState } from "react";
import { Check, Pencil, Plus, RefreshCw, Trash2, Upload, X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import {
  explainDatabaseError,
  formatIndicatorLabel,
  MANUAL_INDICATOR_HINT,
  MAX_SKP_PDF_SIZE,
  parseManualIndicator,
  type SkpIndicatorRecord,
} from "@/lib/skp";
import type { SkpPdfIndicator } from "@/lib/skp-pdf";

type SkpIndicatorConfigProps = {
  userId: string;
  indicators: SkpIndicatorRecord[];
  loading: boolean;
  sourceError: string;
  onSaved: () => Promise<void> | void;
};

type ParseResponse = {
  fileName?: string;
  indicators?: SkpPdfIndicator[];
  error?: string;
};

function validatePdfFile(file: File): string | null {
  if (file.size <= 0) return "File PDF kosong.";
  if (file.size > MAX_SKP_PDF_SIZE) return "Ukuran file PDF SKP maksimal 5 MB.";
  if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") {
    return "File harus berformat PDF (.pdf).";
  }
  return null;
}

export function SkpIndicatorConfig({ userId, indicators, loading, sourceError, onSaved }: SkpIndicatorConfigProps) {
  const [file, setFile] = useState<File | null>(null);
  const [inputKey, setInputKey] = useState(0);
  const [manualLabel, setManualLabel] = useState("");
  const [uploadBusy, setUploadBusy] = useState(false);
  const [manualBusy, setManualBusy] = useState(false);
  const [rowBusyId, setRowBusyId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const busy = uploadBusy || manualBusy || rowBusyId !== null;

  const sourceFiles = Array.from(new Set(
    indicators.map(item => item.sumber_file).filter((value): value is string => Boolean(value)),
  ));

  // Close an inline edit if the row disappears after a reload/upload.
  useEffect(() => {
    if (editingId && !indicators.some(item => item.id === editingId)) {
      setEditingId(null);
      setEditLabel("");
    }
  }, [editingId, indicators]);

  async function replaceIndicators(parsed: SkpPdfIndicator[], fileName: string) {
    if (!supabase) throw new Error("Konfigurasi Supabase belum tersedia.");

    const rows = parsed.map((item, index) => ({
      user_id: userId,
      aspek: item.aspek.trim(),
      indikator: item.indikator.trim(),
      urutan: index + 1,
      sumber_file: fileName,
      is_manual: false,
      updated_at: new Date().toISOString(),
    }));

    const { data: savedRows, error: upsertError } = await supabase
      .from("skp_indicators")
      .upsert(rows, { onConflict: "user_id,aspek,indikator" })
      .select("id");

    if (upsertError) throw new Error(explainDatabaseError(upsertError.message));
    if (!savedRows || savedRows.length === 0) {
      throw new Error("Daftar indikator gagal disimpan. Coba lagi.");
    }

    // Remove PDF-derived indicators that are no longer present in the latest uploaded PDF.
    // Manual indicators are not tied to a PDF file, so they are kept.
    const savedIds = savedRows.map(row => row.id as string);
    const { error: cleanupError } = await supabase
      .from("skp_indicators")
      .delete()
      .eq("user_id", userId)
      .eq("is_manual", false)
      .not("id", "in", `(${savedIds.join(",")})`);

    if (cleanupError) throw new Error(explainDatabaseError(cleanupError.message));
  }

  async function handleManualAdd(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");

    if (!supabase) {
      setError("Konfigurasi Supabase belum tersedia.");
      return;
    }
    if (busy) return;

    const parsed = parseManualIndicator(manualLabel);
    if ("error" in parsed) {
      setError(parsed.error);
      return;
    }

    const label = formatIndicatorLabel(parsed.aspek, parsed.indikator);
    if (indicators.some(item => formatIndicatorLabel(item.aspek, item.indikator) === label)) {
      setError("Indikator tersebut sudah ada pada daftar.");
      return;
    }

    const nextOrder = indicators.reduce((max, item) => Math.max(max, item.urutan), 0) + 1;
    setManualBusy(true);
    try {
      const { error: insertError } = await supabase
        .from("skp_indicators")
        .insert({
          user_id: userId,
          aspek: parsed.aspek,
          indikator: parsed.indikator,
          urutan: nextOrder,
          sumber_file: null,
          is_manual: true,
          updated_at: new Date().toISOString(),
        });

      if (insertError) {
        if (/duplicate key|unique constraint/i.test(insertError.message)) {
          throw new Error("Indikator tersebut sudah ada pada daftar.");
        }
        throw new Error(explainDatabaseError(insertError.message));
      }

      setManualLabel("");
      setMessage(`Indikator manual "${label}" berhasil ditambahkan.`);
      await onSaved();
    } catch (insertError) {
      setError(insertError instanceof Error ? insertError.message : "Indikator manual gagal ditambahkan.");
    } finally {
      setManualBusy(false);
    }
  }

  function startIndicatorEdit(item: SkpIndicatorRecord) {
    setEditingId(item.id);
    setEditLabel(formatIndicatorLabel(item.aspek, item.indikator));
    setError("");
    setMessage("");
  }

  function cancelIndicatorEdit() {
    setEditingId(null);
    setEditLabel("");
    setError("");
  }

  async function handleIndicatorUpdate(event: FormEvent, item: SkpIndicatorRecord) {
    event.preventDefault();
    setError("");
    setMessage("");

    if (!supabase) {
      setError("Konfigurasi Supabase belum tersedia.");
      return;
    }
    if (busy) return;

    const parsed = parseManualIndicator(editLabel);
    if ("error" in parsed) {
      setError(parsed.error);
      return;
    }

    const currentLabel = formatIndicatorLabel(item.aspek, item.indikator);
    const nextLabel = formatIndicatorLabel(parsed.aspek, parsed.indikator);
    if (nextLabel === currentLabel) {
      setEditingId(null);
      setEditLabel("");
      return;
    }
    if (indicators.some(other => other.id !== item.id && formatIndicatorLabel(other.aspek, other.indikator) === nextLabel)) {
      setError("Indikator tersebut sudah ada pada daftar.");
      return;
    }

    setRowBusyId(item.id);
    try {
      // Keep the row's is_manual, urutan, and sumber_file. A PDF-derived row
      // will be rebuilt from the PDF on the next upload; a manual row persists.
      const { data: updatedRows, error: updateError } = await supabase
        .from("skp_indicators")
        .update({
          aspek: parsed.aspek,
          indikator: parsed.indikator,
          updated_at: new Date().toISOString(),
        })
        .eq("id", item.id)
        .eq("user_id", userId)
        .select("id");

      if (updateError) {
        if (/duplicate key|unique constraint/i.test(updateError.message)) {
          throw new Error("Indikator tersebut sudah ada pada daftar.");
        }
        throw new Error(explainDatabaseError(updateError.message));
      }
      if (!updatedRows || updatedRows.length === 0) {
        throw new Error("Indikator tidak ditemukan atau sudah berubah. Muat ulang daftar indikator.");
      }

      setEditingId(null);
      setEditLabel("");
      setMessage("Indikator berhasil diperbarui. Aktivitas yang sudah tersimpan tidak berubah.");
      await onSaved();
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Indikator gagal diperbarui.");
    } finally {
      setRowBusyId(null);
    }
  }

  async function handleIndicatorDelete(item: SkpIndicatorRecord) {
    setError("");
    setMessage("");

    if (!supabase) {
      setError("Konfigurasi Supabase belum tersedia.");
      return;
    }
    if (busy) return;

    const label = formatIndicatorLabel(item.aspek, item.indikator);
    const note = item.is_manual
      ? "Aktivitas yang sudah tersimpan tidak berubah."
      : "Aktivitas yang sudah tersimpan tidak berubah. Indikator hasil PDF akan muncul kembali jika PDF tersebut diunggah ulang.";
    if (!window.confirm(`Hapus indikator "${label}"? ${note}`)) return;

    setRowBusyId(item.id);
    try {
      const { data: deletedRows, error: deleteError } = await supabase
        .from("skp_indicators")
        .delete()
        .eq("id", item.id)
        .eq("user_id", userId)
        .select("id");

      if (deleteError) throw new Error(explainDatabaseError(deleteError.message));
      if (!deletedRows || deletedRows.length === 0) {
        throw new Error("Indikator tidak ditemukan atau sudah dihapus. Muat ulang daftar indikator.");
      }

      if (editingId === item.id) {
        setEditingId(null);
        setEditLabel("");
      }
      setMessage("Indikator berhasil dihapus. Aktivitas yang sudah tersimpan tidak berubah.");
      await onSaved();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Indikator gagal dihapus.");
    } finally {
      setRowBusyId(null);
    }
  }

  async function handleUpload(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");

    if (!supabase) {
      setError("Konfigurasi Supabase belum tersedia.");
      return;
    }
    if (!file) {
      setError("Pilih file PDF SKP tahunan terlebih dahulu.");
      return;
    }

    const validationError = validatePdfFile(file);
    if (validationError) {
      setError(validationError);
      return;
    }

    setUploadBusy(true);
    try {
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) throw new Error("Sesi login tidak tersedia. Silakan login kembali.");

      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/skp-indicators/parse", {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}` },
        body: formData,
      });
      const result = await response.json().catch(() => null) as ParseResponse | null;

      if (!response.ok) {
        throw new Error(result?.error || "PDF SKP tahunan gagal diproses.");
      }
      if (!result?.indicators || result.indicators.length === 0) {
        throw new Error("Tidak ada indikator SKP yang ditemukan pada PDF ini.");
      }

      await replaceIndicators(result.indicators, file.name || result.fileName || "skp-tahunan.pdf");
      setFile(null);
      setInputKey(current => current + 1);
      setMessage(`${result.indicators.length} indikator SKP berhasil dibuat dari ${file.name || "PDF SKP tahunan"}.`);
      await onSaved();
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "PDF SKP tahunan gagal diproses.");
    } finally {
      setUploadBusy(false);
    }
  }

  return (
    <div className="skp-indicator-config">
      {sourceError && <p className="alert error" role="alert">{sourceError}</p>}

      {loading && indicators.length === 0 && !sourceError && (
        <p className="field-hint">Memuat daftar indikator SKP...</p>
      )}

      {!loading && indicators.length === 0 && !sourceError && (
        <div className="empty">
          Belum ada indikator SKP. Unggah PDF SKP tahunan Anda atau tambahkan indikator manual di bawah agar daftar indikator di formulir aktivitas terisi.
        </div>
      )}

      {indicators.length > 0 && (
        <div className="indicator-summary">
          <p className="field-hint">
            {indicators.length} indikator aktif
            {sourceFiles.length > 0 ? ` · sumber: ${sourceFiles.join(", ")}` : ""}
          </p>
          <ol className="indicator-list">
            {indicators.map(item => {
              const label = formatIndicatorLabel(item.aspek, item.indikator);
              const isEditing = editingId === item.id;
              const actionDisabled = busy || Boolean(sourceError) || (editingId !== null && !isEditing);
              return (
                <li key={item.id} className="indicator-item">
                  <div className="indicator-item-main">
                    <span className="indicator-item-label">
                      {label}
                      {item.is_manual && <span className="indicator-manual-tag">Manual</span>}
                    </span>
                    {!isEditing && (
                      <div className="indicator-item-actions">
                        <button
                          type="button"
                          className="text-button compact-button"
                          disabled={actionDisabled}
                          aria-label={`Edit indikator: ${label}`}
                          onClick={() => startIndicatorEdit(item)}
                        >
                          <Pencil size={13} aria-hidden="true" /> Edit
                        </button>
                        <button
                          type="button"
                          className="danger-text-button compact-button"
                          disabled={actionDisabled}
                          aria-label={`Hapus indikator: ${label}`}
                          onClick={() => void handleIndicatorDelete(item)}
                        >
                          <Trash2 size={13} aria-hidden="true" />
                          {rowBusyId === item.id ? "Menghapus..." : "Hapus"}
                        </button>
                      </div>
                    )}
                  </div>
                  {isEditing && (
                    <form className="indicator-edit-form" onSubmit={event => void handleIndicatorUpdate(event, item)}>
                      <label>
                        <span className="visually-hidden">Edit indikator</span>
                        <input
                          type="text"
                          autoComplete="off"
                          autoFocus
                          placeholder="Aspek - Indikator Kinerja Individu"
                          value={editLabel}
                          disabled={busy}
                          onChange={event => {
                            setEditLabel(event.target.value);
                            setError("");
                            setMessage("");
                          }}
                        />
                      </label>
                      <div className="indicator-edit-actions">
                        <button
                          type="submit"
                          className="primary compact-button"
                          disabled={busy || Boolean(sourceError) || !editLabel.trim()}
                        >
                          {rowBusyId === item.id
                            ? <RefreshCw size={13} className="spin" aria-hidden="true" />
                            : <Check size={13} aria-hidden="true" />}
                          {rowBusyId === item.id ? "Menyimpan..." : "Simpan"}
                        </button>
                        <button
                          type="button"
                          className="secondary compact-button"
                          disabled={busy}
                          onClick={cancelIndicatorEdit}
                        >
                          <X size={13} aria-hidden="true" /> Batal
                        </button>
                      </div>
                      <span className="field-hint">
                        Format: Aspek - Indikator Kinerja Individu.
                        {!item.is_manual && " Baris hasil PDF akan dibangun ulang saat PDF diunggah ulang."}
                      </span>
                    </form>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      )}

      <form className="skp-pdf-form" onSubmit={handleUpload}>
        <label>
          File PDF SKP tahunan
          <input
            key={inputKey}
            type="file"
            accept=".pdf,application/pdf"
            disabled={busy}
            onChange={event => {
              setFile(event.target.files?.[0] ?? null);
              setError("");
              setMessage("");
            }}
          />
          <span className="field-hint">
            PDF dibaca di server untuk mengambil kolom ASPEK dan INDIKATOR KINERJA INDIVIDU pada tabel HASIL KERJA (A. UTAMA dan B. TAMBAHAN). Maksimal 5 MB. File PDF tidak disimpan.
          </span>
        </label>
        <div className="skp-pdf-actions">
          <button className="primary" type="submit" disabled={busy || !file}>
            {uploadBusy ? <RefreshCw size={15} className="spin" aria-hidden="true" /> : <Upload size={15} aria-hidden="true" />}
            {uploadBusy ? "Membaca PDF..." : indicators.length > 0 ? "Perbarui dari PDF" : "Generate indikator"}
          </button>
        </div>
      </form>
      <p className="field-hint">
        Indikator hasil PDF maupun manual dapat diedit atau dihapus dari daftar. Mengunggah PDF baru akan membangun ulang daftar indikator hasil PDF; indikator manual tetap dipertahankan. Aktivitas yang sudah tersimpan tidak berubah.
      </p>

      <form className="skp-manual-form" onSubmit={handleManualAdd}>
        <label>
          Tambah indikator manual
          <input
            type="text"
            autoComplete="off"
            placeholder="Aspek - Indikator Kinerja Individu"
            value={manualLabel}
            disabled={busy}
            onChange={event => {
              setManualLabel(event.target.value);
              setError("");
              setMessage("");
            }}
          />
          <span className="field-hint">{MANUAL_INDICATOR_HINT}</span>
        </label>
        <div className="skp-pdf-actions">
          <button className="secondary" type="submit" disabled={busy || !manualLabel.trim() || Boolean(sourceError)}>
            {manualBusy ? <RefreshCw size={15} className="spin" aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}
            {manualBusy ? "Menyimpan..." : "Tambah indikator"}
          </button>
        </div>
      </form>

      {message && <p className="alert success" role="status">{message}</p>}
      {error && <p className="alert error" role="alert">{error}</p>}
    </div>
  );
}
