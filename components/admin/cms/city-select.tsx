"use client";

import { useCallback, useEffect, useRef, useState, useMemo } from "react";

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
}: CitySelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [options, setOptions] = useState<CityOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [previousCountryCode, setPreviousCountryCode] = useState(countryCode || "");

  useEffect(() => {
    if (countryCode !== previousCountryCode) {
      if (value) {
        onChange("", null);
        setSearchQuery("");
      }
      setPreviousCountryCode(countryCode || "");
    }
  }, [countryCode, value, onChange]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 150);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    if (!debouncedQuery || debouncedQuery.length < 2) {
      setOptions([]);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const params = new URLSearchParams({ q: debouncedQuery });
    if (countryCode) params.set("countryCode", countryCode);
    fetch(`/api/v1/admin/cms/locations/cities?${params.toString()}`, { signal: controller.signal })
      .then((res) => res.json())
      .then((json) => {
        const data = json.data || json;
        setOptions(data);
        setSelectedIndex(-1);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [debouncedQuery, countryCode]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (inputRef.current && !inputRef.current.contains(e.target as Node)) {
        if (listRef.current && !listRef.current.contains(e.target as Node)) {
          setIsOpen(false);
        }
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (!isOpen) {
        if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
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
          setSelectedIndex((prev) => Math.max(prev - 1, -1));
          break;
        case "Enter":
          e.preventDefault();
          if (selectedIndex >= 0 && options[selectedIndex]) {
            const opt = options[selectedIndex];
            onChange(opt.id, opt);
            setSearchQuery(opt.name);
            setIsOpen(false);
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
    [isOpen, options, onChange, disabled]
  );

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const val = e.target.value;
      setSearchQuery(val);
      if (!disabled) setIsOpen(true);
    },
    [disabled]
  );

  const handleOptionClick = useCallback(
    (option: CityOption) => {
      onChange(option.id, option);
      setSearchQuery(option.name);
      setIsOpen(false);
      inputRef.current?.blur();
    },
    [onChange]
  );

  const handleClear = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      onChange("", null);
      setSearchQuery("");
      setIsOpen(false);
    },
    [onChange]
  );

  const displayValue = useMemo(() => {
    if (isOpen) return searchQuery;
    if (value) {
      const found = options.find((o) => o.id === value);
      if (found) return `${found.name}${found.stateName ? `, ${found.stateName}` : ""}, ${found.countryName}`;
      return selectedLabel || value;
    }
    return searchQuery;
  }, [isOpen, value, options, searchQuery, selectedLabel]);

  const noCountrySelected = !countryCode || countryCode.trim() === "";

  return (
    <div className={`relative ${className}`}>
      {label && <label className="block text-xs font-medium text-zinc-700 mb-1.5">{label}</label>}
      <div className="relative">
        <input
          ref={inputRef}
          type="text"
          value={displayValue}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          onFocus={(event) => {
            if (!disabled) {
              const selected = options.find((option) => option.id === value);
              const displayName = selectedLabel || selected?.name || value;
              setSearchQuery(displayName);
              setIsOpen(true);
              event.currentTarget.select();
            }
          }}
          placeholder={noCountrySelected ? "Select a country first…" : placeholder}
          disabled={disabled || noCountrySelected}
          className={`w-full rounded-xl border px-3 py-2 text-sm font-normal transition ${
            error
              ? "border-rose-300 bg-rose-50 focus:border-rose-500 focus:ring-rose-200"
              : "border-zinc-200 bg-white focus:border-zinc-900 focus:ring-zinc-200"
          } ${disabled || noCountrySelected ? "bg-zinc-50 cursor-not-allowed" : "hover:border-zinc-300"} pr-10`}
          aria-autocomplete="list"
          aria-controls="city-listbox"
          aria-expanded={isOpen}
          role="combobox"
        />
        {clearable && value && (
          <button
            type="button"
            onClick={handleClear}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600"
            aria-label="Clear selection"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
        {loading && (
          <div className="absolute right-10 top-1/2 -translate-y-1/2">
            <div className="w-4 h-4 border-2 border-zinc-900 border-t-transparent rounded-full animate-spin" />
          </div>
        )}
      </div>
      {noCountrySelected && (
        <p className="mt-1.5 text-xs text-zinc-500">Select a country to enable city search</p>
      )}
      {isOpen && options.length > 0 && (
        <ul
          ref={listRef}
          id="city-listbox"
          role="listbox"
          className="absolute z-50 mt-1 w-full max-h-60 overflow-y-auto rounded-xl border border-zinc-200 bg-white shadow-lg py-1"
        >
          {options.map((option, idx) => (
            <li key={option.id}>
              <button
                type="button"
                role="option"
                aria-selected={idx === selectedIndex}
                onClick={() => handleOptionClick(option)}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2 text-left text-sm ${
                  idx === selectedIndex ? "bg-zinc-100" : "hover:bg-zinc-50"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <span className="truncate block font-medium text-zinc-900">{option.name}</span>
                  {(option.stateName || option.countryName) && (
                    <span className="truncate block text-xs text-zinc-500">
                      {option.stateName ? `${option.stateName}, ` : ""}{option.countryName}
                    </span>
                  )}
                </div>
                {value === option.id && (
                  <svg className="shrink-0 w-4 h-4 text-zinc-900" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      {isOpen && !loading && options.length === 0 && debouncedQuery && debouncedQuery.length >= 2 && (
        <div className="absolute z-50 mt-1 w-full rounded-xl border border-zinc-200 bg-white shadow-lg py-3 px-3 text-center text-sm text-zinc-500">
          No cities found for "{debouncedQuery}"{countryCode ? ` in ${countryCode}` : ""}
        </div>
      )}
      {error && <p className="mt-1.5 text-xs text-rose-600">{error}</p>}
    </div>
  );
}
