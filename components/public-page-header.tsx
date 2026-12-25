import Image from "next/image";
import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";

export function PublicPageHeader() {
  return (
    <header className="topbar">
      <div className="topbar-brand">
        <span className="brand-logo">
          <Image src="/images/logo-ntt.jpg" alt="Logo Provinsi Nusa Tenggara Timur" width={358} height={336} priority />
        </span>
        <div>
          <div className="eyebrow">SKP ACTIVITY TRACKER</div>
          <h1>SKP Activity Tracker</h1>
        </div>
      </div>
      <div className="topbar-actions">
        <Link className="secondary-link" href="/">Kembali ke aplikasi</Link>
        <ThemeToggle />
      </div>
    </header>
  );
}
