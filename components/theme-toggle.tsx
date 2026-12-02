"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { applyTheme, currentTheme, readStoredTheme, systemTheme, THEME_CHANGE_EVENT, type Theme } from "@/lib/theme";

type ThemeToggleProps = {
  className?: string;
};

export function ThemeToggle({ className }: ThemeToggleProps) {
  const [theme, setTheme] = useState<Theme>("light");

  useEffect(() => {
    const sync = () => setTheme(currentTheme());
    sync();
    window.addEventListener(THEME_CHANGE_EVENT, sync);

    // Keep following the operating system until the user picks a theme explicitly.
    const system = window.matchMedia("(prefers-color-scheme: dark)");
    const followSystem = () => {
      if (!readStoredTheme()) applyTheme(systemTheme(), false);
    };
    system.addEventListener("change", followSystem);

    return () => {
      window.removeEventListener(THEME_CHANGE_EVENT, sync);
      system.removeEventListener("change", followSystem);
    };
  }, []);

  const label = theme === "dark" ? "Ganti ke mode terang" : "Ganti ke mode gelap";

  return (
    <button
      type="button"
      className={`secondary theme-toggle${className ? ` ${className}` : ""}`}
      onClick={() => applyTheme(theme === "dark" ? "light" : "dark", true)}
      aria-label={label}
      aria-pressed={theme === "dark"}
      title={label}
    >
      {/* The icon swap is CSS-driven so it is already correct before hydration. */}
      <Sun className="theme-toggle-icon theme-toggle-icon-light" size={16} aria-hidden="true" />
      <Moon className="theme-toggle-icon theme-toggle-icon-dark" size={16} aria-hidden="true" />
    </button>
  );
}
