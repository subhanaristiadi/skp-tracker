import type { Metadata } from "next";
import Link from "next/link";
import { PublicPageHeader } from "@/components/public-page-header";

export const metadata: Metadata = {
  title: "Kebijakan Privasi - SKP Activity Tracker",
  description: "Kebijakan Privasi SKP Activity Tracker, termasuk penggunaan data dan Google Drive.",
};

export default function PrivacyPage() {
  return (
    <main className="app-shell legal-shell">
      <PublicPageHeader />
      <article className="panel legal-doc">
        <p className="legal-meta">Terakhir diperbarui: 25 Desember 2026</p>

        <h2>1. Tentang aplikasi ini</h2>
        <p>
          SKP Activity Tracker adalah aplikasi web untuk mencatat, meninjau, dan melaporkan aktivitas kerja,
          mengelola daftar indikator SKP, serta mengunggah bukti dukung ke Google Drive milik pengguna.
          Kebijakan ini menjelaskan data yang diproses aplikasi, cara data digunakan, dan pilihan yang dimiliki pengguna.
        </p>

        <h2>2. Data yang dikumpulkan</h2>
        <ul>
          <li>
            <strong>Data akun:</strong> alamat email dan proses autentikasi login. Autentikasi dan kredensial dikelola
            oleh Supabase Auth; password tidak disimpan atau ditampilkan oleh aplikasi.
          </li>
          <li>
            <strong>Data profil:</strong> nama, NIP, nama OPD, dan bidang/unit kerja yang diisi pengguna di halaman Profil.
          </li>
          <li>
            <strong>Data aktivitas SKP:</strong> tanggal, waktu mulai dan waktu selesai (opsional), uraian aktivitas,
            indikator SKP yang dipilih, serta status dan tautan bukti dukung.
          </li>
          <li>
            <strong>Data indikator SKP:</strong> daftar indikator yang diambil dari PDF SKP tahunan yang diunggah atau
            ditambahkan secara manual. PDF hanya diproses untuk mengambil daftar indikator dan tidak disimpan oleh aplikasi.
          </li>
          <li>
            <strong>Berkas bukti dukung:</strong> berkas yang pengguna pilih untuk diunggah ke Google Drive miliknya sendiri.
            Aplikasi menyimpan ID berkas, tautan Drive, dan status unggah.
          </li>
          <li>
            <strong>Koneksi Google Drive:</strong> refresh token OAuth yang dienkripsi, ID folder aplikasi di Drive,
            serta waktu koneksi.
          </li>
          <li>
            <strong>Preferensi dan sesi di browser:</strong> pilihan tema terang/gelap disimpan di localStorage;
            sesi login dikelola oleh Supabase di browser.
          </li>
        </ul>

        <h2>3. Akses ke Google Drive dan data pengguna Google</h2>
        <p>
          Aplikasi meminta izin Google dengan cakupan (scope) <code>https://www.googleapis.com/auth/drive.file</code>.
          Cakupan ini hanya memungkinkan aplikasi membuat dan mengelola berkas atau folder yang dibuat atau dibuka melalui
          aplikasi, yaitu folder <strong>SKP Activity Tracker</strong>, subfolder bulanan{" "}
          <strong>Bukti Dukung SKP - &lt;bulan&gt;</strong>, dan berkas bukti dukung yang pengguna unggah.
        </p>
        <p>
          Aplikasi tidak dapat melihat, mengubah, atau menghapus berkas Google Drive lain yang tidak dibuat atau dibuka
          melalui aplikasi. Aplikasi tidak membuat izin berbagi publik atas berkas Drive pengguna.
        </p>
        <p>
          Penggunaan dan transfer oleh SKP Activity Tracker atas informasi yang diterima dari Google API akan mematuhi
          Kebijakan Data Pengguna Layanan Google API (Google API Services User Data Policy), termasuk Persyaratan
          Penggunaan Terbatas (Limited Use Requirements). Informasi dari Google tidak dijual, tidak digunakan untuk iklan,
          dan tidak digunakan untuk tujuan yang tidak terkait dengan fungsi aplikasi.
        </p>
        <p>
          Jika penyimpanan metadata aktivitas gagal setelah unggahan, aplikasi dapat menghapus berkas yang baru saja
          diunggah tersebut dari Google Drive.
        </p>

        <h2>4. Cara data digunakan</h2>
        <ul>
          <li>Menyediakan login, profil pengguna, pencatatan, penyuntingan, dan penghapusan aktivitas.</li>
          <li>Menyimpan daftar indikator SKP dan menghasilkan laporan XLSX bulanan.</li>
          <li>Menghubungkan akun Google Drive, membuat folder, dan mengunggah berkas bukti dukung.</li>
          <li>Menjaga keamanan, mencegah penyalahgunaan, dan memelihara layanan.</li>
        </ul>
        <p>Data tidak digunakan untuk iklan dan tidak dijual kepada pihak lain.</p>

        <h2>5. Penyimpanan dan keamanan data</h2>
        <ul>
          <li>
            Data disimpan di Supabase dengan Row Level Security (RLS) per pengguna, sehingga pengguna hanya dapat mengakses
            datanya sendiri.
          </li>
          <li>
            Refresh token Google disimpan terenkripsi AES-256-GCM di tabel <code>google_drive_connections</code>. Hanya kode
            server dengan kunci rahasia Supabase yang dapat membacanya; token tidak pernah dikirim ke browser.
          </li>
          <li>Koneksi ke aplikasi menggunakan HTTPS.</li>
          <li>
            Layanan pihak ketiga yang digunakan: Supabase (autentikasi dan basis data), Vercel (hosting aplikasi), dan
            Google (OAuth serta Google Drive API). Penyedia tersebut dapat memproses data pada infrastruktur mereka untuk
            menyediakan layanan.
          </li>
        </ul>

        <h2>6. Berbagi data</h2>
        <p>
          Pengelola tidak menjual atau menyewakan data pengguna. Data hanya dibagikan kepada penyedia layanan di atas
          sejauh diperlukan untuk menjalankan aplikasi, atau bila diwajibkan oleh hukum yang berlaku.
        </p>

        <h2>7. Retensi dan penghapusan</h2>
        <ul>
          <li>Data disimpan selama akun digunakan. Pengguna dapat mengubah profil serta menyunting atau menghapus aktivitas.</li>
          <li>
            Menghapus aktivitas tidak menghapus berkas bukti dukung di Google Drive. Pengguna perlu menghapus berkas tersebut
            secara manual dari Drive.
          </li>
          <li>
            Tombol <strong>Putuskan Google Drive</strong> menghapus refresh token terenkripsi dan ID folder dari Supabase.
            Berkas yang sudah ada di Google Drive tetap tersimpan.
          </li>
          <li>
            Pengguna dapat mencabut akses aplikasi melalui{" "}
            <a href="https://myaccount.google.com/permissions" target="_blank" rel="noreferrer">
              pengaturan izin Akun Google
            </a>.
          </li>
          <li>Untuk meminta penghapusan akun atau data lainnya, hubungi kontak di bawah.</li>
        </ul>

        <h2>8. Hak pengguna</h2>
        <p>
          Pengguna dapat mengakses, memperbaiki, dan menghapus data melalui aplikasi, serta meminta informasi atau
          penghapusan data melalui kontak di bawah.
        </p>

        <h2>9. Perubahan kebijakan</h2>
        <p>
          Kebijakan ini dapat diperbarui. Tanggal pembaruan terakhir tercantum di bagian atas halaman. Penggunaan aplikasi
          setelah pembaruan berarti pengguna menerima kebijakan yang diperbarui.
        </p>

        <h2>10. Kontak</h2>
        <p>
          Pertanyaan atau permintaan terkait kebijakan privasi dapat dikirim ke{" "}
          <a href="mailto:aris.disnakertrans.pemprovntt@gmail.com">aris.disnakertrans.pemprovntt@gmail.com</a>.
        </p>
      </article>
      <nav className="legal-nav" aria-label="Tautan halaman publik">
        <Link href="/">Beranda</Link>
        <Link href="/terms">Syarat &amp; Ketentuan</Link>
      </nav>
    </main>
  );
}
