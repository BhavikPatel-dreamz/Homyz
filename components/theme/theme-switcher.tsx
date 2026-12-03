"use client";

import React, { useState, useRef, useEffect } from "react";
import { useTheme, Theme } from "./theme-provider";
import { useLanguage } from "@/lib/i18n/language-context";

export function ThemeSwitcher({ compact = false }: { compact?: boolean }) {
  const { t } = useLanguage();
  const { theme, setTheme, resolvedTheme } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const themes: { id: Theme; label: string; icon: React.ReactNode }[] = [
    {
      id: "light",
      label: t("theme_light", "Light"),
      icon: (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
        </svg>
      ),
    },
    {
      id: "dark",
      label: t("theme_dark", "Dark"),
      icon: (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
        </svg>
      ),
    },
    {
      id: "system",
      label: t("theme_system", "System"),
      icon: (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
        </svg>
      ),
    },
  ];

  const currentIcon = mounted && resolvedTheme === "dark" ? themes[1].icon : themes[0].icon;
  const activeThemeLabel = mounted ? (themes.find((item) => item.id === theme)?.label ?? theme) : t("theme_system", "System");

  if (compact) {
    return (
      <div className="flex items-center rounded-full border border-[var(--border)] bg-[var(--surface-secondary)] p-0.5">
        {themes.map((themeOption) => (
          <button
            key={themeOption.id}
            type="button"
            onClick={() => setTheme(themeOption.id)}
            title={t("theme_switch_to_mode", { mode: themeOption.label }, "Switch to {mode} mode")}
            className={`flex h-7 w-7 items-center justify-center rounded-full transition-all ${
              mounted && theme === themeOption.id
                ? "bg-[var(--surface)] text-muted-foreground shadow-xs"
                : "text-[var(--muted-foreground)] hover:text-muted-foreground"
            }`}
          >
            {themeOption.icon}
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label={t("theme_toggle_menu_aria", "Toggle theme menu")}
        className="flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-muted-foreground transition-all hover:border-[var(--muted-foreground)] hover:shadow-2xs"
      >
        <span className="text-[var(--muted-foreground)]">{currentIcon}</span>
        <span className="capitalize">{activeThemeLabel}</span>
        <svg className="w-3 h-3 text-[var(--muted-foreground)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-36 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-lg z-50 animate-in fade-in zoom-in-95">
          {themes.map((themeOption) => (
            <button
              key={themeOption.id}
              type="button"
              onClick={() => {
                setTheme(themeOption.id);
                setIsOpen(false);
              }}
              className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
                theme === themeOption.id
                  ? "bg-[var(--accent)] text-[var(--accent-foreground)] font-medium"
                  : "text-muted-foreground hover:bg-[var(--muted)]"
              }`}
            >
              <span>{themeOption.icon}</span>
              <span>{themeOption.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
