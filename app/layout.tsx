import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SKP Activity Tracker - Sikinerja NTT",
  description: "Pencatatan aktivitas kerja untuk kebutuhan SKP.",
};

// Runs before the first paint so a stored dark choice never flashes the light palette.
// It mirrors the storage key and the fallback rules in lib/theme.ts.
const themeInitScript = `(function(){try{var stored=localStorage.getItem("skp-theme");var dark=stored==="dark"||(stored!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.setAttribute("data-theme",dark?"dark":"light")}catch(error){document.documentElement.setAttribute("data-theme","light")}})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
