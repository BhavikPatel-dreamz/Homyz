"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";

export interface CityOption {
  id: string;
  name: string;
  stateCode: string | null;
  stateName: string | null;
  countryCode: string;
  countryName: string;
  latitude: number;
  longitude: number;
}

interface CitySelectProps {
  value: string;
  onChange: (value: string, option?: CityOption | null) => void;
  countryCode?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  label?: string;
  error?: string;
  clearable?: boolean;
  selectedLabel?: string;
  required?: boolean;
  /** When true, allows typing and confirming a custom city name not listed in country-state-city. */
  allowCustom?: boolean;
  /** When true, lets the user search cities globally even before selecting a country. */
  allowSearchWithoutCountry?: boolean;
  onCustomInput?: (text: string) => void;
}

export function CitySelect({
  value,
  onChange,
  countryCode,
  placeholder = "Search cities…",
  disabled = false,
  className = "",
  label,
  error,
  clearable = true,
  selectedLabel,
  required = false,
  allowCustom = false,
  allowSearchWithoutCountry = false,
  onCustomInput,
}: CitySelectProps) {
  const listboxId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [options, setOptions] = useState<CityOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const prevCountryRef = useRef(countryCode || "");

  const selectedOption = useMemo(
    () => options.find((o) => o.id === value || o.name.toLowerCase() === value.toLowerCase()),
    [options, value],
  );
  const resolvedLabel = selectedLabel || selectedOption?.name || value;

  useEffect(() => {
    const normalized = countryCode || "";
    if (normalized === prevCountryRef.current) return;
    prevCountryRef.current = normalized;
    // Preserve selection when picking a city auto-populated its own countryCode (e.g. id "AE:dubai" -> countryCode "AE").
    if (normalized && value && value.toUpperCase().startsWith(`${normalized.toUpperCase()}:`)) {
      return;
    }
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setOptions([]);
      setSearchQuery("");
      setDebouncedQuery("");
      if (value) {
        onChange("", null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [countryCode, value, onChange]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 150);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const noCountrySelected = !allowSearchWithoutCountry && (!countryCode || countryCode.trim() === "");

  useEffect(() => {
    if (!isOpen) return;
    if ((!countryCode || countryCode.trim() === "") && debouncedQuery.trim().length < 1) {
      return;
    }

    const queryToSend =
      resolvedLabel && debouncedQuery.trim() === resolvedLabel.trim()
        ? ""
        : debouncedQuery.trim();

    const controller = new AbortController();
    const params = new URLSearchParams({ q: queryToSend });
    if (countryCode) params.set("countryCode", countryCode);

    void (async () => {
      await Promise.resolve();
      if (controller.signal.aborted) return;
      setLoading(true);
      try {
        const res = await fetch(`/api/v1/admin/cms/locations/cities?${params.toString()}`, {
          signal: controller.signal,
        });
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
  }, [debouncedQuery, countryCode, isOpen, resolvedLabel]);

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
    (option: CityOption) => {
      onChange(option.id, option);
      setSearchQuery(option.name);
      setIsOpen(false);
      inputRef.current?.blur();
    },
    [onChange],
  );

  const handleUseCustom = useCallback(
    (text: string) => {
      const cleaned = text.trim();
      if (!cleaned) return;
      onCustomInput?.(cleaned);
      setSearchQuery(cleaned);
      setIsOpen(false);
      inputRef.current?.blur();
    },
    [onCustomInput],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (!isOpen) {
        if (e.key === "ArrowDown" || e.key === "Enter") {
          e.preventDefault();
          if (!disabled && !noCountrySelected) setIsOpen(true);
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
          } else if (allowCustom && searchQuery.trim()) {
            handleUseCustom(searchQuery);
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
    [isOpen, options, selectedIndex, handleOptionClick, disabled, noCountrySelected, allowCustom, searchQuery, handleUseCustom],
  );

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const val = e.target.value;
      setSearchQuery(val);
      if ((!countryCode || countryCode.trim() === "") && val.trim().length < 1) {
        setOptions([]);
      }
      if (allowCustom) {
        onCustomInput?.(val);
      }
      if (!disabled && !noCountrySelected) {
        setIsOpen(true);
      }
    },
    [countryCode, disabled, noCountrySelected, allowCustom, onCustomInput],
  );

  const handleClear = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      onChange("", null);
      setSearchQuery("");
      if (!countryCode || countryCode.trim() === "") {
        setOptions([]);
      }
      setIsOpen(true);
      inputRef.current?.focus();
    },
    [countryCode, onChange],
  );

  const displayValue = useMemo(() => {
    if (isOpen) return searchQuery;
    if (value) {
      if (selectedOption) {
        return `${selectedOption.name}${selectedOption.stateName ? `, ${selectedOption.stateName}` : ""}`;
      }
      return selectedLabel || value;
    }
    return searchQuery;
  }, [isOpen, value, selectedOption, searchQuery, selectedLabel]);

  const trimmedQuery = searchQuery.trim();
  const hasExactMatch = options.some((opt) => opt.name.toLowerCase() === trimmedQuery.toLowerCase());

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
            if (!disabled && !noCountrySelected) {
              setSearchQuery(resolvedLabel || "");
              setIsOpen(true);
              event.currentTarget.select();
            }
          }}
          placeholder={noCountrySelected ? "Select a country first…" : placeholder}
          disabled={disabled || noCountrySelected}
          autoComplete="off"
          className={`h-10 w-full rounded-xl border px-3 text-sm font-normal transition ${
            error
              ? "border-rose-300 bg-rose-50 text-rose-900 focus:border-rose-500 focus:outline-none dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-100"
              : "border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:border-zinc-900 focus:outline-none dark:focus:border-amber-400"
          } ${disabled || noCountrySelected ? "opacity-60 cursor-not-allowed" : "hover:border-zinc-400 dark:hover:border-zinc-600"} ${clearable && value ? "pr-14" : "pr-9"}`}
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

        {clearable && value && !disabled && !noCountrySelected && (
          <button
            type="button"
            onClick={handleClear}
            className="absolute right-8 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--muted-foreground)] hover:bg-[var(--surface-secondary)] hover:text-[var(--foreground)] cursor-pointer"
            aria-label="Clear city selection"
          >
            <svg className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>

      {noCountrySelected && (
        <p className="mt-1 text-[11px] text-[var(--muted-foreground)]">
          Select a country to search cities
        </p>
      )}

      {isOpen && (options.length > 0 || (allowCustom && trimmedQuery && !hasExactMatch)) && (
        <ul
          ref={listRef}
          id={listboxId}
          role="listbox"
          className="absolute z-[120] mt-1.5 max-h-60 w-full overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] py-1 shadow-xl"
        >
          {options.map((option, idx) => {
            const isHighlighted = idx === selectedIndex;
            const isChosen = value === option.id || value.toLowerCase() === option.name.toLowerCase();
            return (
              <li key={option.id}>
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
                  <div className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-[var(--foreground)]">
                      {option.name}
                    </span>
                    {(option.stateName || option.countryName) && (
                      <span className="block truncate text-xs text-[var(--muted-foreground)]">
                        {option.stateName ? `${option.stateName}, ` : ""}
                        {option.countryName}
                      </span>
                    )}
                  </div>
                  {isChosen && (
                    <svg
                      className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      viewBox="0 0 24 24"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                </button>
              </li>
            );
          })}

          {allowCustom && trimmedQuery && !hasExactMatch && (
            <li className={options.length > 0 ? "border-t border-[var(--border-subtle)] mt-1 pt-1" : ""}>
              <button
                type="button"
                onClick={() => handleUseCustom(trimmedQuery)}
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-medium text-amber-700 hover:bg-amber-50/70 dark:text-amber-300 dark:hover:bg-amber-950/30 cursor-pointer"
              >
                <span className="truncate">Use custom city &ldquo;{trimmedQuery}&rdquo;</span>
                <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] dark:bg-amber-900/60">
                  Custom
                </span>
              </button>
            </li>
          )}
        </ul>
      )}

      {isOpen && !loading && options.length === 0 && (!allowCustom || !trimmedQuery) && (
        <div className="absolute z-[120] mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-center text-xs text-[var(--muted-foreground)] shadow-xl">
          {debouncedQuery.trim()
            ? `No cities found for "${debouncedQuery}"${countryCode ? ` in ${countryCode}` : ""}`
            : "Type a city name to search…"}
        </div>
      )}

      {error && <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">{error}</p>}
    </div>
  );
}
