import type { Metadata } from "next";
import Link from "next/link";
import { PublicPageHeader } from "@/components/public-page-header";

export const metadata: Metadata = {
  title: "Syarat & Ketentuan - SKP Activity Tracker",
  description: "Syarat & Ketentuan penggunaan SKP Activity Tracker.",
};

export default function TermsPage() {
  return (
    <main className="app-shell legal-shell">
      <PublicPageHeader />
      <article className="panel legal-doc">
        <p className="legal-meta">Terakhir diperbarui: 25 Desember 2026</p>

        <h2>1. Penerimaan syarat</h2>
        <p>
          Dengan mengakses atau menggunakan SKP Activity Tracker, pengguna menyetujui Syarat &amp; Ketentuan ini beserta{" "}
          <Link href="/privacy">Kebijakan Privasi</Link>.
        </p>

        <h2>2. Tentang layanan</h2>
        <p>
          SKP Activity Tracker adalah alat bantu untuk mencatat, meninjau, dan melaporkan aktivitas kerja, mengelola daftar
          indikator SKP, serta mengunggah bukti dukung ke Google Drive pengguna. Aplikasi ini adalah alat bantu pencatatan
          dan bukan pengganti sistem resmi kepegawaian atau SKP yang berlaku.
        </p>

        <h2>3. Akun</h2>
        <p>
          Pengguna wajib memberikan alamat email yang valid, menjaga kerahasiaan password, dan bertanggung jawab atas
          aktivitas yang dilakukan melalui akunnya. Segera hubungi kontak di bawah jika menduga ada akses tidak sah.
        </p>

        <h2>4. Konten dan penggunaan yang diizinkan</h2>
        <ul>
          <li>
            Pengguna bertanggung jawab atas data dan berkas yang dimasukkan, termasuk memastikan memiliki hak untuk
            mengunggah bukti dukung.
          </li>
          <li>
            Pengguna setuju untuk tidak menyalahgunakan aplikasi, mencoba mengakses data pengguna lain, atau mengunggah
            konten yang melanggar hukum.
          </li>
          <li>
            Format berkas bukti dukung yang didukung: JPG/JPEG, PNG, WebP, PDF, DOC/DOCX, XLS/XLSX, dan PPT/PPTX, dengan
            ukuran maksimal 4 MB per berkas.
          </li>
        </ul>

        <h2>5. Google Drive</h2>
        <p>
          Pengguna menyambungkan akun Google Drive miliknya sendiri, dan penggunaannya juga tunduk pada ketentuan Google.
          Aplikasi menyimpan refresh token terenkripsi untuk mengunggah bukti dukung ke folder <strong>SKP Activity Tracker</strong>.
          Menghapus aktivitas atau memutus koneksi tidak menghapus berkas di Google Drive; pengguna dapat menghapusnya secara
          manual atau mencabut akses melalui pengaturan izin Akun Google. Aplikasi tidak membuat izin berbagi publik.
        </p>

        <h2>6. Privasi</h2>
        <p>
          Pengelolaan data dijelaskan dalam <Link href="/privacy">Kebijakan Privasi</Link>.
        </p>

        <h2>7. Ketersediaan dan perubahan layanan</h2>
        <p>
          Layanan disediakan sebagaimana adanya dan dapat berubah, terganggu, atau dihentikan sewaktu-waktu, termasuk karena
          pemeliharaan atau gangguan penyedia pihak ketiga (Supabase, Vercel, dan Google). Pengelola berupaya menjaga layanan,
          tetapi tidak menjamin layanan bebas kesalahan atau selalu tersedia.
        </p>

        <h2>8. Batasan tanggung jawab</h2>
        <p>
          Sejauh diizinkan oleh hukum, pengelola tidak bertanggung jawab atas kerugian tidak langsung, gangguan layanan pihak
          ketiga, kehilangan data akibat tindakan pengguna, atau penggunaan aplikasi di luar fungsinya. Pengguna disarankan
          menyimpan salinan penting atas bukti dukungnya.
        </p>

        <h2>9. Perubahan syarat</h2>
        <p>
          Pengelola dapat memperbarui syarat ini. Tanggal pembaruan terakhir tercantum di bagian atas halaman. Penggunaan
          aplikasi setelah pembaruan berarti pengguna menyetujui versi terbaru.
        </p>

        <h2>10. Kontak</h2>
        <p>
          Pertanyaan terkait syarat ini dapat dikirim ke{" "}
          <a href="mailto:aris.disnakertrans.pemprovntt@gmail.com">aris.disnakertrans.pemprovntt@gmail.com</a>.
        </p>
      </article>
      <nav className="legal-nav" aria-label="Tautan halaman publik">
        <Link href="/">Beranda</Link>
        <Link href="/privacy">Kebijakan Privasi</Link>
      </nav>
    </main>
  );
}
