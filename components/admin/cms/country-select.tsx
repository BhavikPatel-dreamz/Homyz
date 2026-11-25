"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";

export interface CountryOption {
  name: string;
  isoCode: string;
  phoneCode: string;
  latitude: number;
  longitude: number;
}

interface CountrySelectProps {
  value: string;
  onChange: (value: string, option?: CountryOption | null) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  label?: string;
  error?: string;
  clearable?: boolean;
  selectedLabel?: string;
  required?: boolean;
}

export function CountrySelect({
  value,
  onChange,
  placeholder = "Search countries…",
  disabled = false,
  className = "",
  label,
  error,
  clearable = true,
  selectedLabel,
  required = false,
}: CountrySelectProps) {
  const listboxId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [options, setOptions] = useState<CountryOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const selectedOption = useMemo(
    () => options.find((o) => o.isoCode === value || o.name.toLowerCase() === value.toLowerCase()),
    [options, value],
  );
  const resolvedLabel = selectedOption?.name || selectedLabel || value;

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 150);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    if (!isOpen && (options.length > 0 || !value || Boolean(selectedLabel))) return;
    // When user focuses the input and hasn't changed away from the selected label, show full list so switching is effortless.
    const queryToSend =
      isOpen && resolvedLabel && debouncedQuery.trim() === resolvedLabel.trim()
        ? ""
        : debouncedQuery.trim();

    const controller = new AbortController();
    void (async () => {
      await Promise.resolve();
      if (controller.signal.aborted) return;
      setLoading(true);
      try {
        const res = await fetch(
          `/api/v1/admin/cms/locations/countries?q=${encodeURIComponent(queryToSend)}`,
          { signal: controller.signal },
        );
        const json = await res.json();
        if (controller.signal.aborted) return;
        const data = json.data || json;
        const list = Array.isArray(data) ? data : [];
        setOptions(list);
        setSelectedIndex(list.length > 0 ? 0 : -1);
      } catch {
        // Ignore aborted requests
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, [debouncedQuery, isOpen, options.length, resolvedLabel, selectedLabel, value]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (!isOpen || selectedIndex < 0 || !listRef.current) return;
    const item = listRef.current.children[selectedIndex] as HTMLElement | undefined;
    item?.scrollIntoView({ block: "nearest" });
  }, [isOpen, selectedIndex]);

  const handleOptionClick = useCallback(
    (option: CountryOption) => {
      onChange(option.isoCode, option);
      setSearchQuery(option.name);
      setIsOpen(false);
      inputRef.current?.blur();
    },
    [onChange],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (!isOpen) {
        if (e.key === "ArrowDown" || e.key === "Enter") {
          e.preventDefault();
          if (!disabled) setIsOpen(true);
        }
        return;
      }

      switch (e.key) {
        case "ArrowDown":
          e.preventDefault();
          setSelectedIndex((prev) => Math.min(prev + 1, options.length - 1));
          break;
        case "ArrowUp":
          e.preventDefault();
          setSelectedIndex((prev) => Math.max(prev - 1, 0));
          break;
        case "Enter":
          e.preventDefault();
          if (selectedIndex >= 0 && options[selectedIndex]) {
            handleOptionClick(options[selectedIndex]);
          }
          break;
        case "Escape":
          e.preventDefault();
          setIsOpen(false);
          inputRef.current?.blur();
          break;
        case "Tab":
          setIsOpen(false);
          break;
      }
    },
    [isOpen, options, selectedIndex, handleOptionClick, disabled],
  );

  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
    setIsOpen(true);
  }, []);

  const handleClear = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      onChange("", null);
      setSearchQuery("");
      setIsOpen(true);
      inputRef.current?.focus();
    },
    [onChange],
  );

  const displayValue = useMemo(() => {
    if (isOpen) return searchQuery;
    return value ? resolvedLabel : "";
  }, [isOpen, value, resolvedLabel, searchQuery]);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {label && (
        <label className="block text-xs font-medium text-[var(--foreground)] mb-1.5">
          {label}
          {required ? " *" : ""}
        </label>
      )}
      <div className="relative">
        <input
          ref={inputRef}
          type="text"
          value={displayValue}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          onFocus={(event) => {
            if (disabled) return;
            setSearchQuery(resolvedLabel || "");
            setIsOpen(true);
            event.currentTarget.select();
          }}
          placeholder={placeholder}
          disabled={disabled}
          autoComplete="off"
          className={`h-10 w-full rounded-xl border px-3 text-sm font-normal transition ${
            error
              ? "border-rose-300 bg-rose-50 text-rose-900 focus:border-rose-500 focus:outline-none dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-100"
              : "border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:border-zinc-900 focus:outline-none dark:focus:border-amber-400"
          } ${disabled ? "opacity-60 cursor-not-allowed" : "hover:border-zinc-400 dark:hover:border-zinc-600"} ${clearable && value ? "pr-14" : "pr-9"}`}
          aria-autocomplete="list"
          aria-controls={listboxId}
          aria-expanded={isOpen}
          role="combobox"
        />

        <div className="pointer-events-none absolute inset-y-0 right-3 flex items-center gap-1.5">
          {loading && (
            <div className="size-3.5 rounded-full border-2 border-[var(--foreground)] border-t-transparent animate-spin" />
          )}
          <svg
            className={`size-4 text-[var(--muted-foreground)] transition-transform ${isOpen ? "rotate-180" : ""}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
          </svg>
        </div>

        {clearable && value && !disabled && (
          <button
            type="button"
            onClick={handleClear}
            className="absolute right-8 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--muted-foreground)] hover:bg-[var(--surface-secondary)] hover:text-[var(--foreground)] cursor-pointer"
            aria-label="Clear country selection"
          >
            <svg className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>

      {isOpen && options.length > 0 && (
        <ul
          ref={listRef}
          id={listboxId}
          role="listbox"
          className="absolute z-[120] mt-1.5 max-h-60 w-full overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] py-1 shadow-xl"
        >
          {options.map((option, idx) => {
            const isHighlighted = idx === selectedIndex;
            const isChosen = value === option.isoCode;
            return (
              <li key={option.isoCode}>
                <button
                  type="button"
                  role="option"
                  aria-selected={isHighlighted}
                  onClick={() => handleOptionClick(option)}
                  className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm transition-colors cursor-pointer ${
                    isHighlighted
                      ? "bg-[var(--surface-secondary)]"
                      : "hover:bg-[var(--surface-secondary)]/70"
                  }`}
                >
                  <span className="truncate font-medium text-[var(--foreground)]">{option.name}</span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="font-mono text-xs text-[var(--muted-foreground)]">
                      {option.isoCode}
                    </span>
                    {isChosen && (
                      <svg
                        className="size-4 text-emerald-600 dark:text-emerald-400"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        viewBox="0 0 24 24"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {isOpen && !loading && options.length === 0 && debouncedQuery.trim() && (
        <div className="absolute z-[120] mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-center text-xs text-[var(--muted-foreground)] shadow-xl">
          No countries found for &ldquo;{debouncedQuery}&rdquo;
        </div>
      )}

      {error && <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">{error}</p>}
    </div>
  );
}
