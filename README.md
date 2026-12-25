# SKP Activity Tracker

A separate web application for recording SKP work activities. This repository is intentionally independent from the Finance Tracker.

## Stage 1 scope

Included:
- Next.js App Router starter using Next.js 15, React 19, TypeScript, and Supabase JS.
- Supabase email/password sign-in.
- Per-user profile (nama, NIP, Nama OPD, Bidang/Unit Kerja) edited on `/profile` and shown on the dashboard.
- Create, list, edit, and delete SKP activities.
- Per-user SKP indicator list generated from the uploaded annual SKP PDF (columns `ASPEK` and `INDIKATOR KINERJA INDIVIDU`), plus manually added indicators; every indicator can be edited or deleted.
- Activity date handling based on Asia/Makassar (WITA).
- Optional activity start and end time (`Waktu Mulai-Selesai`).
- Activity history paginated at 10 activities per page.
- NTT provincial logo on the sign-in screen, the app header, the reset-password screen, and the browser tab icon.
- Dashboard footer link **Ada kendala, kontak developer** to `https://linktr.ee/skptracker` (WhatsApp and email contact).
- Supabase SQL migration with per-user Row Level Security, explicit Data API grants, and a per-user `skp_indicators` table.

Not included yet:
- AI extraction or n8n webhook integration.
- WhatsApp-to-app synchronization. The current decision is web-only, so WhatsApp entries are not included in this app.
- Analytics and AI/n8n extraction.
- Bulk activity import and screenshot conversion (removed from the current app).

## Architecture decisions

- App: SKP Activity Tracker.
- Deployment: production at `https://skp-tracker.vercel.app` (Vercel project `skp-tracker-app`). The old default domain `https://skp-tracker-app.vercel.app` was removed from the Vercel project on 26 Dec 2026 to avoid confusion.
- Database: dedicated Supabase project `skp-tracker` (`tnksnsslohnvrscdbktx`); do not reuse Finance Tracker tables or credentials.
- Source: web only in this stage.
- Indicator: user-selected from the per-user indicator list generated from the uploaded annual SKP PDF or added manually; no AI classification.
- Evidence: the app saves the activity first, then uploads an optional image or document to a private Google Drive folder.
- Existing WhatsApp n8n workflow remains unchanged.

## Requirements

- Node.js 22.x. The project pins the Node 22 major line for compatibility with Supabase JS.
- npm.
- A dedicated Supabase project.

## Local setup

1. Clone this repository.
2. Install dependencies:

   ```bash
   npm install
   ```

3. Copy `.env.example` to `.env.local`.
4. The Supabase URL is already set in the example file. Copy the project's **publishable key** from Supabase Dashboard → Project Settings → API Keys, then set:

   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://tnksnsslohnvrscdbktx.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```

5. Previous migrations have been applied to the connected SKP Supabase project. Apply the pending migrations in its SQL Editor before using the matching feature: `supabase/migrations/20261225130000_user_profiles.sql` for **Profil pengguna** and `supabase/migrations/20261225140000_manual_skp_indicators.sql` for manual SKP indicators. For a new environment, run the files in `supabase/migrations/` in filename order in its SQL Editor: `0001_initial_schema.sql`, then `20261121081113_google_drive_connections.sql`, then `20261124152200_activity_time_range.sql`, then `20261225120000_user_skp_indicators.sql`, then `20261225130000_user_profiles.sql`, then `20261225140000_manual_skp_indicators.sql`.
6. In Supabase Authentication, enable the Email provider and allow email sign-ups. Configure the email-confirmation template if confirmation is required.
7. Run:

   ```bash
   npm run dev
   ```

8. Open `http://localhost:3000`, create an account, then sign in. If email confirmation is enabled, verify the email first.

## Pendaftaran akun

Layar masuk menyediakan **Buat akun baru**. Pendaftaran menggunakan Supabase Auth email/password dan meminta konfirmasi password. Bila konfirmasi email aktif, pengguna harus membuka tautan verifikasi yang dikirim Supabase sebelum dapat masuk.

Tambahkan URL dasar aplikasi ke **Supabase Dashboard → Authentication → URL Configuration → Redirect URLs** agar tautan verifikasi kembali ke aplikasi:

- `http://localhost:3000` untuk pengembangan lokal.
- `https://<domain-produksi>` untuk produksi.

## Lupa password

Pengguna dapat memilih **Lupa password** dari layar masuk. Aplikasi mengirim permintaan ke Supabase Auth; bila email terdaftar, Supabase mengirim email berisi tautan sekali pakai ke halaman reset. Halaman tersebut meminta password baru dan memperbaruinya melalui sesi pemulihan dari tautan email.

Sebelum diuji atau dirilis, tambahkan URL berikut di **Supabase Dashboard → Authentication → URL Configuration → Redirect URLs**:

- `http://localhost:3000/reset-password` untuk pengembangan lokal.
- `https://<domain-produksi>/reset-password` untuk produksi (gunakan domain aplikasi yang sebenarnya).

Pastikan **Site URL** di halaman yang sama diisi dengan URL produksi aplikasi. Bila template email pemulihan pernah dikustomisasi, tautan di template harus menggunakan `{{ .RedirectTo }}` agar URL reset dari aplikasi dipakai. Pengguna selalu menerima respons netral dari aplikasi, sehingga email yang terdaftar tidak dapat ditebak dari formulir ini.

## Logo aplikasi

- Aplikasi memakai lambang Provinsi Nusa Tenggara Timur (logo NTT) sebagai identitas visual.
- Berkas logo ada di `public/images/logo-ntt.jpg` (358 × 336 piksel) dan ditampilkan di layar masuk (di atas judul aplikasi), bilah atas setelah login, dan halaman reset password.
- Ikon tab peramban memakai versi persegi 256 × 256 piksel dari logo yang sama di `app/icon.png`, yang otomatis disajikan Next.js sebagai favicon.
- Kedua berkas adalah aset statis; menampilkan logo tidak memerlukan variabel lingkungan, migrasi basis data, atau konfigurasi tambahan di Vercel.

## Profil pengguna

Setelah masuk, buka halaman **Profil pengguna** (`/profile`) melalui tautan **Isi profil** atau **Edit profil** di kartu profil pada dashboard. Halaman ini berisi empat kolom: **Nama**, **NIP**, **Nama OPD**, dan **Bidang/Unit Kerja**.

- Profil disimpan per user di `public.skp_user_profiles` (satu baris per `user_id`, RLS owner-only). Semua kolom wajib diisi; nilai disimpan setelah spasi awal/akhir dipangkas.
- Setelah disimpan dan kembali ke dashboard, **Nama OPD** dan **Bidang/Unit Kerja** tampil di bawah judul **PERSONAL WORK LOG / SKP Activity Tracker** dengan format `Nama OPD - Bidang/Unit Kerja`.
- **Nama** dan **NIP** tampil di samping ikon ceklis pada kartu profil di ringkasan dashboard, bersama email login.
- Kartu profil di dashboard menampilkan ikon ceklis bila profil sudah terisi, atau ikon silang bila profil belum diisi. Teks `Profil sudah dilengkapi` atau `Profil belum dilengkapi` muncul sebagai tooltip saat kursor diarahkan ke ikon tersebut (atau saat ikon difokuskan lewat keyboard). Judul halaman **Profil pengguna** menampilkan badge `Profil sudah diisi` atau `Profil belum diisi`.
- Sebelum profil diisi, header tidak menampilkan baris OPD dan kartu profil menampilkan ikon silang dengan penanda `Nama dan NIP belum diisi` serta tautan **Isi profil**.
- Halaman `/profile` mengarahkan pengunjung yang belum login kembali ke halaman login. Menyimpan ulang profil memperbarui baris yang sama; data profil hanya dapat dibaca dan diubah oleh pemiliknya melalui RLS.
- Migration required: apply `supabase/migrations/20261225130000_user_profiles.sql`. Until it is applied, the dashboard shows the migration hint below the summary and the **Profil pengguna** page shows the same hint; the rest of the dashboard still works.

## Security notes

- Never put a Supabase `service_role` or secret API key in `NEXT_PUBLIC_*` variables or browser code.
- The browser uses the project's publishable key only. Row Level Security restricts every row to its authenticated owner. The XLSX endpoint requires the current user's access token and forwards it to Supabase; it does not use a service-role key.
- The table grants Data API access to the `authenticated` role only; anonymous access is revoked.
- Use a dedicated Supabase project and credentials for SKP.
- Do not commit `.env.local`.
- Do not put Google Drive or n8n credentials in this repository.

## Monthly XLSX export

The activity history can be exported as an Excel workbook from the **Riwayat Aktivitas** section. Select the reporting month, then choose **Download XLSX**.

### Report scope and access

- The selected month is applied to `skp_activities.tanggal` using a start-inclusive, next-month-exclusive date range.
- The report contains only rows visible to the currently signed-in user. The endpoint validates the user's Supabase JWT and queries through the existing Row Level Security (RLS) policies.
- Records are read in pages to avoid silently truncating reports at the API row limit.
- Filename format: `riwayat-aktivitas-skp-YYYY-MM.xlsx`.
- A month with no activity records still produces a valid workbook with an empty-period message.
- This export requires no additional environment variable, credential, or database migration.

### Workbook columns

| Column | Description |
|---|---|
| No. | Sequential number within the exported report. |
| Tanggal | Activity date, formatted as `DD-MM-YYYY`. |
| Waktu | Activity start-end time as `HH:MM–HH:MM`, or `-` when no time was recorded. |
| Aktivitas | Activity description saved in SKP Tracker. |
| Indikator SKP | The SKP indicator selected from the user's generated list when the activity was recorded. |
| Bukti | Indicates whether an evidence file (image or document) has been uploaded successfully to Google Drive. |

### Bukti status rule

The **Bukti** value is derived from the existing `skp_activities.photo_upload_status` column (a legacy name retained for compatibility), not merely from whether an evidence file was selected on the form.

| `photo_upload_status` | Value in XLSX | Meaning |
|---|---|---|
| `uploaded` | **Sudah** | The evidence file upload to Google Drive completed and the activity row was updated successfully. |
| `not_required` | **Belum** | No evidence file was selected for the activity. |
| `pending` | **Belum** | An evidence file upload is pending or has not completed. |
| `failed` | **Belum** | The evidence file upload failed and can be retried from the activity history. |

Only `uploaded` is reported as **Sudah**. All other supported states are reported as **Belum**. An activity is not marked **Sudah** until its evidence file has been uploaded and the status has been saved as `uploaded`.


## Browsing the activity history

- The history lists **10 activities per page**, newest first. A footer appears below the list once there is more than one page.
- The list follows the **Bulan laporan** month picker: only activities dated inside the selected month are listed, so switching from November to December removes the November rows. Clearing the picker shows every month again, and an empty month shows a message instead of the list.
- The **Total aktivitas** counter at the top of the page uses the same scope as the list, not the whole account: it shows the name of the selected month and the number of activities inside it, and it falls back to every activity when the picker is cleared.
- Saving an activity switches the picker to the month of the saved date, so the new row is visible straight away.
- The footer holds a counter with the visible range, for example `Menampilkan 11–20 dari 47 aktivitas`, and a numbered page control: the current page is highlighted, long lists collapse the middle into an ellipsis, and jump buttons move to the first and last page (each shown when it is not the current page). Both the counter and the pages are scoped to the selected month.
- Paging happens in the browser on the list that is already loaded, so changing pages sends no additional Supabase request. Changing the month returns to page 1, saving a new activity returns to page 1 so the new row is visible, and deleting the last row of the last page falls back to the previous page.
- The monthly XLSX export is not paginated; it always contains every activity of the selected month.

## Deleting an activity

- The owner can delete an activity from the history list. The browser asks for confirmation before removing the Supabase row.
- The delete query is scoped to the signed-in user's ID and is also protected by the existing `authenticated` DELETE RLS policy. No service-role key or schema migration is required.
- Deleting an activity does **not** delete its Google Drive evidence file. The confirmation panel warns about this and provides the stored Drive file link when available.
- After deletion, when the activity has a successful Drive upload, the app displays a reminder to manually delete the evidence file from the private `SKP Activity Tracker` folder and provides its stored Drive link when available. This is intentionally a manual step; the app does not send a Drive delete request.

## Editing an activity

- The activity owner can select **Edit** from the history list to change the activity date, the optional start-end time, the description, and the SKP indicator. The edit form always includes the activity's current indicator, even if it is no longer in the latest generated list.
- The update query is scoped to both the activity ID and signed-in user's ID, and remains subject to the existing `authenticated` UPDATE RLS policy. No service-role key, RLS-policy change, or environment variable is required; editing a time range needs the activity time-range migration described below.
- Saving an edit updates `updated_at`. It does not alter `drive_file_id`, `drive_file_url`, or `photo_upload_status`; existing evidence files and their upload status are preserved.
- While editing, the evidence upload and delete actions for that activity are hidden to avoid conflicting changes. The **Batal** action leaves the saved activity unchanged.

## Waktu Mulai-Selesai (activity time range)

Each activity can record an optional start and end time next to its date.

- The **Waktu Mulai-Selesai** field appears in the add form and in the edit form. The two time inputs are native `time` controls; the track below them has two handles that can be dragged, clicked, or moved with the arrow keys (5-minute steps, 30-minute with Page Up/Page Down).
- Times are wall-clock WITA values stored as `time without time zone`; they are never converted between time zones, and the activity date stays in `tanggal`.
- The range is optional but atomic: either both times are empty or both are filled, and the end must be later than the start. The database enforces the same rule through `skp_activities_waktu_range_check`.
- A new activity is pre-filled with a 90-minute block ending at the current Asia/Makassar time. Clearing both inputs stores no time.
- The range is shown in the activity history and in the **Waktu** column of the monthly XLSX export.
- Migration required: apply `supabase/migrations/20261124152200_activity_time_range.sql` (adds `waktu_mulai` and `waktu_selesai`). Existing rows keep `null`. Until it is applied, saving or listing an activity shows a hint pointing to this migration instead of a raw PostgREST error.

## Indikator SKP (PDF tahunan dan manual)

The **Indikator SKP tahunan** panel at the top of the app fills the indicator list from the user's annual SKP PDF (the printout from Sikinerja, for example `SKP tahunan.pdf`) and from indicators the user adds manually.

- The user chooses a PDF and selects **Generate indikator** (or **Perbarui dari PDF** when a list already exists). The browser sends the file to `POST /api/skp-indicators/parse` with the signed-in user's access token.
- The server reads the PDF text and takes the `ASPEK` and `INDIKATOR KINERJA INDIVIDU` columns from the `HASIL KERJA` table, covering both **A. UTAMA** and **B. TAMBAHAN** rows. Each indicator label is stored as `<ASPEK> - <INDIKATOR KINERJA INDIVIDU>`, for example `Kuantitas - Jumlah Media Pembelajaran Berdasarkan Kompetensi`.
- The generated list is saved per user in `public.skp_indicators` (RLS-protected, owner-only). Uploading a newer PDF upserts the extracted indicators and removes PDF-derived indicators that are no longer present in that PDF; manual indicators are kept.
- Manual indicators are added from the **Tambah indikator manual** field in the same panel. Format: `Aspek - Indikator Kinerja Individu`, contoh: `Waktu - Terlaksananya Tugas Lain yang Diberikan Oleh Atasan Baik Secara Lisan / Tertulis`.
- The text is split at the first ` - ` into `aspek` and `indikator`; both parts must be non-blank. The row is stored with `is_manual = true`, `sumber_file = null`, and the next `urutan` value. Duplicates already in the list are rejected. Manual rows show a **Manual** tag in the panel.
- Every row, both PDF-derived and manual, has **Edit** and **Hapus** actions. **Edit** opens an inline field pre-filled with `Aspek - Indikator Kinerja Individu`; saving validates the format and duplicate labels, then updates `aspek`, `indikator`, and `updated_at` while keeping the row's `urutan`, `is_manual`, and `sumber_file`. **Hapus** asks for confirmation and deletes only that row. Uploading a PDF again rebuilds the PDF-derived rows, so edits or deletions on PDF-derived rows are not kept across a re-upload; manual rows remain.
- Editing or deleting an indicator changes the list used by the **Indikator SKP** dropdown for new activities. Existing activity rows keep their stored `indikator` text.
- Active indicators appear in the panel and populate the **Indikator SKP** dropdown in **Tambah aktivitas**. Until there is at least one indicator (from the PDF or added manually), the activity form stays disabled and asks the user to upload the annual SKP PDF or add a manual indicator first.
- Existing activity rows keep their stored `indikator` text. The edit form includes the row's current indicator even when it is no longer in the latest generated list.
- The PDF is parsed only for indicator extraction and is not stored by the app. Limits: PDF only, maximum 5 MB and 30 pages, text-based PDF (scanned/image-only PDFs cannot be read). The table must have the `ASPEK` and `INDIKATOR KINERJA INDIVIDU` column headers.
- Migration required: apply `supabase/migrations/20261225120000_user_skp_indicators.sql`. It creates `public.skp_indicators` with RLS policies and replaces the closed six-value check on `skp_activities.indikator` with a non-blank text check. Until it is applied, the app shows a hint pointing to the migration file.
- Manual indicators require `supabase/migrations/20261225140000_manual_skp_indicators.sql`, which adds `is_manual boolean not null default false` (existing rows default to `false`) and reuses the existing RLS policies and grants. Until it is applied, the panel shows a hint pointing to that migration file.
- The indicator list is stored per user, so User A's uploaded SKP does not affect User B.

## Google Drive evidence upload

Evidence upload is optional and happens after the SKP activity row has been saved. Each user must select **Sambungkan Google Drive** after logging in and authorize their own Google account. New files are uploaded to a monthly subfolder inside the private `SKP Activity Tracker` folder, based on the saved activity date (for example, `Bukti Dukung SKP - November`). The same month folder is used across years. Existing files remain where they were uploaded. The app does not create public sharing permissions. The server validates the file extension against its actual signature or container and accepts image files (JPG/JPEG, PNG, WebP) and documents (PDF, Word DOC/DOCX, Excel XLS/XLSX, PowerPoint PPT/PPTX), up to 4 MB per file.

After a successful upload, the confirmation includes a link to the destination folder in the user's Google Drive.

The server endpoint is `POST /api/activities/photo` (the existing route is retained for compatibility). It requires the signed-in user's JWT, verifies activity ownership through RLS, then uses that user's encrypted Google refresh token to upload the evidence file. Refresh tokens are stored in `public.google_drive_connections`, a RLS-enabled table with no browser-role privileges; server routes access it using a server-only Supabase service-role key. No n8n workflow is involved.

### One-time Google Cloud setup

1. Open the [Google Cloud Console](https://console.cloud.google.com/).
2. Create or select a Google Cloud project and enable **Google Drive API**.
3. Configure the Google Auth Platform consent screen. The OAuth app is **External** with Publishing status **In production** for project `skp-tracker-app`, so any Google account can connect Drive without being added as a test user. See [OAuth audience: production](#oauth-audience-production).
4. Create an OAuth Client ID with application type **Web application**.
5. Add the application callback as an Authorized redirect URI. For local development:

   ```text
   http://localhost:3000/api/google-drive/callback
   ```

6. Declare this least-privilege Drive scope in the consent configuration:

   ```text
   https://www.googleapis.com/auth/drive.file
   ```

7. Copy the OAuth Client ID and Client Secret into the local `.env.local` file (never into GitHub):

   ```env
   GOOGLE_CLIENT_ID=...
   GOOGLE_CLIENT_SECRET=...
   GOOGLE_OAUTH_REDIRECT_URI=http://localhost:3000/api/google-drive/callback
   GOOGLE_TOKEN_ENCRYPTION_KEY=...
   SUPABASE_SECRET_KEY=...
   ```

8. Apply `supabase/migrations/20261121081113_google_drive_connections.sql` to the connected Supabase project.
9. In Vercel → Project `skp-tracker-app` → Settings → Environment Variables, add these five **server-only** variables for Production:
    - `GOOGLE_CLIENT_ID`
    - `GOOGLE_CLIENT_SECRET`
    - `GOOGLE_OAUTH_REDIRECT_URI` (for example `https://skp-tracker.vercel.app/api/google-drive/callback`)
    - `GOOGLE_TOKEN_ENCRYPTION_KEY` (a base64-encoded random 32-byte key)
    - `SUPABASE_SECRET_KEY` (a Supabase Secret Key; the legacy `SUPABASE_SERVICE_ROLE_KEY` is also supported)

    Mark `GOOGLE_CLIENT_SECRET`, `GOOGLE_TOKEN_ENCRYPTION_KEY`, and `SUPABASE_SECRET_KEY` as Sensitive/Encrypted. `GOOGLE_CLIENT_ID` and `GOOGLE_OAUTH_REDIRECT_URI` are configuration values, but remain server-only and must not use a `NEXT_PUBLIC_` prefix.
10. Add the production callback URL from `GOOGLE_OAUTH_REDIRECT_URI` to the OAuth client's Authorized redirect URIs in Google Cloud, then redeploy. Each user authorizes and refreshes their own Drive access through the application; do not configure a shared `GOOGLE_REFRESH_TOKEN`.

### OAuth audience: production

The OAuth app is configured as an **External** app with Publishing status **In production**, so any Google account can select **Sambungkan Google Drive** without being listed as a test user. Testing mode previously limited access to 100 test users and could expire refresh tokens after about seven days.

Before clicking **Google Auth Platform → Audience → Publish app**, complete the Branding page for the OAuth project (`skp-tracker-app`, project number `887693026428`; OAuth client ID prefix `887693026428`). Google requires these public links on the authorized domain:

- Application home page: `https://skp-tracker.vercel.app`
- Application privacy policy link: `https://skp-tracker.vercel.app/privacy`
- Application terms of service link: `https://skp-tracker.vercel.app/terms`

The public pages `/privacy` and `/terms` are part of this repository, and the homepage links to both. The authorized domain `skp-tracker.vercel.app` and production callback URI `https://skp-tracker.vercel.app/api/google-drive/callback` are registered on the OAuth 2.0 Web client.

The Drive scope (`https://www.googleapis.com/auth/drive.file`) is classified by Google as non-sensitive. Brand verification is only needed if the app name and logo should be displayed on the consent screen; otherwise Google shows the authorized domain. Do not add a shared refresh token to Vercel. Local `.env.local` must use the same OAuth client (prefix `887693026428`) as production; if local Google Drive connection is tested, register `http://localhost:3000/api/google-drive/callback` as an authorized redirect URI too.

### Evidence behavior

- New activity first writes to Supabase with the existing `photo_upload_status` set to `pending` when an evidence file was selected.
- The server uploads the file and then updates the row to `uploaded` with Drive metadata.
- If upload fails, the activity remains saved and its evidence upload status becomes `failed`; the user can retry from the activity history.
- File validation accepts JPG/JPEG, PNG, WebP, PDF, DOC/DOCX, XLS/XLSX, and PPT/PPTX, with a maximum size of 4 MB. Server-side validation checks the actual file signature/container.
- Existing activity rows can also receive an evidence file from the history section.
- Evidence files are not synchronized from WhatsApp. The SKP app uses the web-only source decision.

## Tema terang dan gelap

Aplikasi menyediakan mode terang (bawaan) dan mode gelap.

- Palet mode gelap mengikuti acuan konsol Neon: latar hampir hitam, panel `#0f1211`, garis batas netral, teks `#f2f3f2`, teks sekunder `#8f9794`, serta aksen mint `#00cc88` dan `#00c7b8`.
- Setiap layar memiliki tombol tema di kanan atas: bilah aplikasi, layar masuk, dan halaman reset password. Ikon matahari tampil saat mode terang aktif, ikon bulan saat mode gelap aktif.
- Kunjungan pertama mengikuti preferensi sistem operasi (`prefers-color-scheme`). Pilihan manual disimpan di `localStorage` pada kunci `skp-theme`, lalu dipakai pada kunjungan berikutnya dan tidak lagi mengikuti sistem.
- Skrip tema di `app/layout.tsx` berjalan sebelum halaman digambar, sehingga mode gelap tidak didahului kedipan latar terang saat dimuat ulang.
- Seluruh warna didefinisikan sebagai token CSS di `app/globals.css`: `:root` untuk mode terang dan `[data-theme=dark]` untuk mode gelap. Menyesuaikan satu token mengubah kedua mode pada semua komponen.
- Mode gelap menetapkan `color-scheme: dark`, sehingga kontrol bawaan peramban (pemilih tanggal dan waktu, daftar pilihan, bilah gulir) ikut gelap.

## Initial data model

Table: `public.skp_activities`

| Column | Type | Purpose |
|---|---|---|
| id | uuid | Primary key |
| user_id | uuid | Supabase Auth owner |
| tanggal | date | Activity date |
| waktu_mulai | time nullable | Optional activity start time (WITA wall clock, no timezone conversion) |
| waktu_selesai | time nullable | Optional activity end time; must be later than `waktu_mulai` |
| aktivitas | text | Activity description |
| indikator | text | Selected SKP indicator label from the user's generated list (or a previously stored value) |
| source | text | Defaults to `web` |
| drive_file_id | text nullable | Google Drive file ID for the uploaded evidence file |
| drive_file_url | text nullable | Google Drive link for the uploaded evidence file |
| photo_upload_status | text | Legacy column name retained for compatibility; evidence states: `not_required`, `pending`, `uploaded`, `failed` |
| created_at | timestamptz | Creation timestamp |
| updated_at | timestamptz | Timestamp refreshed when an activity is edited |

### `public.skp_indicators`

Per-user indicator list generated from the uploaded annual SKP PDF and from manual entries.

| Column | Type | Meaning |
|---|---|---|
| id | uuid | Primary key |
| user_id | uuid | Supabase Auth owner (references `auth.users(id)`) |
| aspek | text | `ASPEK` value from the SKP PDF or the manual entry before ` - `, e.g. `Kuantitas` |
| indikator | text | `INDIKATOR KINERJA INDIVIDU` value from the SKP PDF or the manual entry after ` - ` |
| urutan | integer | Display order (PDF order: A. UTAMA first, then B. TAMBAHAN; manual rows continue after the highest `urutan`) |
| sumber_file | text nullable | Name of the uploaded PDF; `null` for manual indicators |
| is_manual | boolean | `true` for indicators added manually, `false` for PDF-derived rows |
| created_at / updated_at | timestamptz | Timestamps |

The unique constraint `(user_id, aspek, indikator)` lets a new upload upsert rows; PDF-derived rows missing from the latest PDF (`is_manual = false`) are deleted, while manual rows are kept. RLS is enabled with SELECT/INSERT/UPDATE/DELETE policies restricted to `authenticated` and `auth.uid() = user_id`; Data API privileges are granted to `authenticated` only.

### `public.skp_user_profiles`

Per-user profile edited on `/profile` and shown on the dashboard: nama, NIP, nama OPD, and bidang/unit kerja.

| Column | Type | Meaning |
|---|---|---|
| user_id | uuid | Primary key; Supabase Auth owner (references `auth.users(id)`) |
| nama | text | User's full name, shown in the dashboard profile card |
| nip | text | User's NIP (stored as text to preserve leading zeros), shown in the dashboard profile card |
| nama_opd | text | Nama OPD, shown under the app title |
| bidang_unit_kerja | text | Bidang/Unit Kerja, shown under the app title after `Nama OPD - ` |
| created_at / updated_at | timestamptz | Timestamps |

All four text columns must be non-blank. RLS is enabled with SELECT/INSERT/UPDATE policies restricted to `authenticated` and `auth.uid() = user_id`; Data API privileges are granted to `authenticated` only (no delete grant; rows are removed when the auth user is deleted).

### `public.google_drive_connections`

| Column | Type | Meaning |
|---|---|---|
| user_id | uuid | Supabase Auth user who owns the Drive connection |
| refresh_token_ciphertext | text | AES-256-GCM encrypted, per-user Google refresh token; never returned to the browser |
| drive_folder_id | text nullable | That user's `SKP Activity Tracker` folder ID |
| connected_at / updated_at | timestamptz | Connection lifecycle timestamps |

RLS is enabled without browser-role policies and table privileges are revoked from `anon` and `authenticated`. Only server code using the Supabase Secret Key can access the encrypted value.

This is the SKP Activity Tracker application schema, separate from the existing WhatsApp workflow and Google Sheets schema.

## Verification checklist

- [x] Migration applied to the connected SKP Supabase project.
- [x] `public.skp_activities` exists with the expected columns.
- [x] RLS is enabled.
- [x] SELECT, INSERT, UPDATE, DELETE policies are restricted to `authenticated` and `auth.uid() = user_id`.
- [ ] `npm install` completes.
- [ ] Migration `20261225120000_user_skp_indicators.sql` is applied to the connected Supabase project.
- [ ] Migration `20261225130000_user_profiles.sql` is applied to the connected Supabase project.
- [ ] Migration `20261225140000_manual_skp_indicators.sql` is applied to the connected Supabase project.
- [ ] Uploading the annual SKP PDF generates the ASPEK + INDIKATOR KINERJA INDIVIDU list from A. UTAMA and B. TAMBAHAN.
- [ ] The generated list is saved per user and appears in the activity form; saving an activity with one of the generated indicators succeeds.
- [ ] Adding a manual indicator in the format `Aspek - Indikator Kinerja Individu` (for example `Waktu - Terlaksananya Tugas Lain yang Diberikan Oleh Atasan Baik Secara Lisan / Tertulis`) saves a row marked **Manual**, shows it in the indicator dropdown, and rejects invalid or duplicate entries.
- [ ] Editing a PDF-derived or manual indicator updates its label in the panel and the **Indikator SKP** dropdown; invalid or duplicate labels are rejected and the row keeps its Manual tag/state.
- [ ] Deleting a PDF-derived or manual indicator asks for confirmation, removes it from the panel and dropdown, and leaves other indicators and existing activities unchanged.
- [ ] Uploading a newer SKP PDF replaces the PDF-derived indicators but keeps manual indicators; edits or deletions on PDF-derived rows are reset by the re-upload.
- [ ] A manually created user can sign in.
- [ ] The **Profil pengguna** page at `/profile` saves nama, NIP, Nama OPD, and Bidang/Unit Kerja; after returning to the dashboard, the header shows `Nama OPD - Bidang/Unit Kerja` under the app title and the dashboard profile card shows the check icon (tooltip `Profil sudah dilengkapi`) with the nama and NIP, or the cross icon (tooltip `Profil belum dilengkapi`) with `Nama dan NIP belum diisi` before the profile is filled.
- [ ] Visiting `/profile` while signed out redirects back to the login page.
- [ ] A second user cannot read or update the first user's profile row (RLS test).
- [ ] A failed sign-in shows the password-recovery guidance, and a registered email receives a reset link that can set a new password.
- [ ] User can save an activity with an indicator from their generated list.
- [ ] Activity appears in history after save and page refresh.
- [ ] A second user cannot read or modify the first user's rows (RLS test).
- [ ] The owner can edit an activity's date, start-end time, description, and indicator without changing its Drive metadata or evidence status.
- [ ] Saving an activity with a time range stores both values, and the history plus the XLSX `Waktu` column show `10:00–11:30`.
- [ ] Saving an activity without a time range stores `null` in both time columns, and the history shows only the date.
- [ ] The history shows 10 activities per page; the page control, the range counter, and the first/last jumps match the number of loaded rows.
- [ ] Selecting another month in **Bulan laporan** hides the activities of the previous month, and the counter follows the filtered list.
- [ ] The theme toggle switches every screen between light and dark, and the choice survives a reload.
- [ ] The dashboard footer link **Ada kendala, kontak developer** opens `https://linktr.ee/skptracker` in a new tab.
- [ ] Logo NTT tampil di layar masuk, bilah atas, halaman reset password, dan ikon tab peramban.
- [ ] Monthly XLSX export downloads the selected month and contains the expected rows.
- [ ] Evidence upload requires authentication and rejects unsupported or signature-mismatched files, empty files, and files over 4 MB.
- [ ] Successful Drive upload records the Drive file ID, URL, and uploaded status.
- [ ] Failed evidence upload leaves the activity saved and can be retried.
- [ ] Google Drive OAuth secrets are configured only in local environment/Vercel server-only variables.
- [ ] An empty month produces a valid XLSX workbook.
- [ ] An unauthenticated export request is rejected.
- [ ] No `.env.local` or secrets are committed.

## Known limitations

- The application uses client-side Supabase authentication for the UI and validates the user's JWT again in every privileged server route before accessing a per-user encrypted Drive connection.
- The UI supports create/read/edit/delete and optional evidence upload/retry. Analytics is future work.
- History paging is done in the browser over the rows returned by one query. A single request is still bounded by the project's Data API row limit (1,000 rows by default), so a history larger than that needs server-side paging; the page control itself is unaffected because it counts only the loaded rows.
- The time range is a pair of wall-clock WITA clock times, not a measured interval. It is not used for duration totals, overlap detection, or reporting beyond the `Waktu` column, and it cannot cross midnight because the end must be later than the start on the same date.
- Google Drive upload requires the one-time OAuth configuration described above; no n8n integration is used.
- Annual SKP PDF parsing is deterministic text/column extraction, not AI. It expects a text-based Sikinerja SKP printout whose `HASIL KERJA` table has the `ASPEK` and `INDIKATOR KINERJA INDIVIDU` headers. Scanned/image-only PDFs, different table layouts, or PDFs over 5 MB / 30 pages are rejected with a message. Uploaded PDFs are not stored.
