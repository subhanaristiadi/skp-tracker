# SKP Activity Tracker

A separate web application for recording SKP work activities. This repository is intentionally independent from the Finance Tracker.

## Stage 1 scope

Included:
- Next.js App Router starter using the same major stack as the existing Finance Tracker repository (Next.js 15, React 19, TypeScript, Supabase JS).
- Supabase email/password sign-in.
- Create and list SKP activities.
- Manual selection from the exact six official SKP indicators.
- Activity date input and display based on `Asia/Makassar` (WITA).
- Supabase SQL migration with closed-list validation and per-user Row Level Security.

Not included yet:
- AI extraction or n8n webhook integration.
- WhatsApp-to-app synchronization (decision: `web`, so WhatsApp entries are not included in this app).
- Google Drive upload.
- Photo upload UI.
- Edit/delete UI, analytics, exports, and deployment.

## Architecture decisions

- App name: SKP Activity Tracker
- Suggested repository: `skp-activity-tracker`
- Database: a dedicated Supabase project for SKP; do not reuse Finance Tracker tables or credentials.
- Source: `web` only in this first stage.
- Indicator: user-selected; no AI classification.
- Photo: future flow will save the activity first, then upload the optional photo to Google Drive. The activity row has nullable Drive metadata fields ready for that later phase.
- Existing WhatsApp n8n workflow remains unchanged.

## Requirements

- Node.js 20.9+ recommended for Next.js 15.
- npm
- A dedicated Supabase project.

## Local setup

1. Create a new, private GitHub repository named `skp-activity-tracker`.
2. Extract this project folder and push its contents to that repository.
3. Install dependencies:

   ```bash
   npm install
   ```

4. Copy `.env.example` to `.env.local`.
5. In the dedicated SKP Supabase project, open SQL Editor and run `supabase/migrations/0001_initial_schema.sql`.
6. Set the two environment variables in `.env.local`:

   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR-SKP-PROJECT.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY
   ```

7. In Supabase Authentication, create the first user manually. For a personal/private app, keep public sign-ups disabled unless there is a specific reason to enable them.
8. Run:

   ```bash
   npm run dev
   ```

9. Open `http://localhost:3000`, then sign in with the user created in Supabase.

## Security notes

- Never put a Supabase `service_role` key in `NEXT_PUBLIC_*` variables or browser code.
- The browser uses only the project's publishable/anon key. Row Level Security is required and enabled by the migration.
- Use a dedicated Supabase project and credentials for SKP.
- Do not commit `.env.local`.
- Do not put Google Drive or n8n credentials in this repository.

## Initial data model

Table: `public.skp_activities`

| Column | Type | Purpose |
|---|---|---|
| id | uuid | Primary key |
| user_id | uuid | Supabase Auth owner |
| tanggal | date | Activity date |
| aktivitas | text | Activity description |
| indikator | text | One exact official SKP indicator |
| source | text | Defaults to `web` |
| drive_file_id | text nullable | Reserved for later Drive integration |
| drive_file_url | text nullable | Reserved for later Drive integration |
| photo_upload_status | text | `not_required`, `pending`, `uploaded`, `failed` |
| created_at | timestamptz | Creation timestamp |
| updated_at | timestamptz | Reserved for future update flow |

The migration is a proposed Stage 1 application schema, not a change to the existing WhatsApp workflow or Google Sheets schema.

## Verification checklist

- [ ] `npm install` completes.
- [ ] SQL migration succeeds in the dedicated SKP Supabase project.
- [ ] A manually created user can sign in.
- [ ] User can save an activity with each of the six valid indicators.
- [ ] Activity appears in history after save and page refresh.
- [ ] A second user cannot read or modify the first user's rows (RLS test).
- [ ] Invalid indicator values are rejected by the database.
- [ ] No `.env.local` or secrets are committed.

## Lupa password dan reset melalui email

Alur ini memakai Supabase Auth, tanpa backend email tambahan atau migrasi database:

1. Tombol **Lupa password** selalu tersedia pada formulir login. Kegagalan kredensial menampilkan: `Email atau password salah. Lupa password? Silahkan klik tombol lupa password.`
2. User memasukkan email dan memilih **Kirim link reset password**. Aplikasi memanggil `resetPasswordForEmail` dengan redirect ke `/reset-password` pada origin aplikasi.
3. Supabase mengirim email recovery. Halaman reset memverifikasi sesi recovery sebelum menampilkan formulir password baru dan konfirmasi (minimal 8 karakter; kebijakan Supabase tetap berlaku).
4. Setelah berhasil, aplikasi mengakhiri sesi dan meminta user login kembali. Link tidak valid/kedaluwarsa diarahkan untuk meminta link baru. Respons permintaan email tidak mengungkap apakah akun terdaftar.

### Konfigurasi Supabase sebelum produksi

- Pada **Authentication > URL Configuration**, isi **Site URL** dengan URL produksi aplikasi. Tambahkan URL redirect yang tepat: `https://DOMAIN-APLIKASI/reset-password` dan, untuk pengujian lokal, `http://localhost:3000/reset-password`. Jangan gunakan wildcard luas pada produksi.
- Pada template email **Reset Password**, pertahankan tautan `{{ .ConfirmationURL }}` agar Supabase memverifikasi token sebelum kembali ke aplikasi. Jangan menggantinya dengan link langsung ke halaman reset atau template callback lain tanpa implementasi yang sesuai.
- Pastikan pengiriman email Auth aktif. Untuk produksi, konfigurasikan custom SMTP dan domain pengirim terverifikasi; layanan email bawaan dapat membatasi penerima dan laju pengiriman. Jangan menaruh kredensial SMTP atau service-role key di frontend.
- Semua perubahan kode dapat dikirim dalam satu commit/push. Konfigurasi dashboard Supabase/SMTP tidak ikut berubah melalui push aplikasi dan harus disiapkan terpisah. Tidak ada perubahan pada tabel aktivitas.

### Uji penerimaan setelah deploy

- Login dengan password salah: pesan bantuan dan tombol Lupa password muncul.
- Minta reset akun yang dikelola administrator; periksa email masuk/spam, domain link dan redirect HTTPS yang benar.
- Buka link dari email, termasuk di browser baru; pastikan formulir reset muncul, bukan dashboard aktivitas.
- Password pendek atau konfirmasi berbeda ditolak; password valid berhasil disimpan. Password lama gagal login dan password baru berhasil.
- Buka `/reset-password` tanpa link/sesi recovery: formulir tidak tersedia. Coba link kedaluwarsa/sudah dipakai: minta link baru.
- Muat ulang halaman saat recovery; coba email tidak terdaftar, jaringan gagal, dan pembatasan pengiriman. Jangan tampilkan status keberadaan akun.

## Known limitations

- The app currently has no server-side route protection; the data boundary is enforced by Supabase RLS. Add server-side session handling before expanding privileged features.
- The current UI supports create/read only. Update/delete and photo retry are future work.
- The SQL migration does not create a storage bucket or Google Drive connection.
