"use client";

import { useCallback, useEffect, useRef, useState } from "react";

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
}: CountrySelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [options, setOptions] = useState<CountryOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 150);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    if (!debouncedQuery && value) return;
    const controller = new AbortController();
    setLoading(true);
    fetch(`/api/v1/admin/cms/locations/countries?q=${encodeURIComponent(debouncedQuery)}`, { signal: controller.signal })
      .then((res) => res.json())
      .then((json) => {
        const data = json.data || json;
        setOptions(data);
        setSelectedIndex(-1);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [debouncedQuery]);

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
          setIsOpen(true);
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
            onChange(opt.isoCode, opt);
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
    [isOpen, options, onChange]
  );

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const val = e.target.value;
      setSearchQuery(val);
      setIsOpen(true);
    },
    []
  );

  const handleOptionClick = useCallback(
    (option: CountryOption) => {
      onChange(option.isoCode, option);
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
      const found = options.find((o) => o.isoCode === value);
      if (found) return found.name;
      return selectedLabel || value;
    }
    return searchQuery;
  }, [isOpen, value, options, searchQuery, selectedLabel]);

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
            const selected = options.find((option) => option.isoCode === value);
            setSearchQuery(selected?.name || selectedLabel || value);
            setIsOpen(true);
            event.currentTarget.select();
          }}
          placeholder={placeholder}
          disabled={disabled}
          className={`w-full rounded-xl border px-3 py-2 text-sm font-normal transition ${
            error
              ? "border-rose-300 bg-rose-50 focus:border-rose-500 focus:ring-rose-200"
              : "border-zinc-200 bg-white focus:border-zinc-900 focus:ring-zinc-200"
          } ${disabled ? "bg-zinc-50 cursor-not-allowed" : "hover:border-zinc-300"} pr-10`}
          aria-autocomplete="list"
          aria-controls="country-listbox"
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
      {isOpen && options.length > 0 && (
        <ul
          ref={listRef}
          id="country-listbox"
          role="listbox"
          className="absolute z-50 mt-1 w-full max-h-60 overflow-y-auto rounded-xl border border-zinc-200 bg-white shadow-lg py-1"
        >
          {options.map((option, idx) => (
            <li key={option.isoCode}>
              <button
                type="button"
                role="option"
                aria-selected={idx === selectedIndex}
                onClick={() => handleOptionClick(option)}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2 text-left text-sm ${
                  idx === selectedIndex ? "bg-zinc-100" : "hover:bg-zinc-50"
                }`}
              >
                <span className="truncate font-medium text-zinc-900">{option.name}</span>
                <span className="shrink-0 text-xs text-zinc-500 font-mono">{option.isoCode}</span>
                {value === option.isoCode && (
                  <svg className="shrink-0 w-4 h-4 text-zinc-900" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      {isOpen && !loading && options.length === 0 && debouncedQuery && (
        <div className="absolute z-50 mt-1 w-full rounded-xl border border-zinc-200 bg-white shadow-lg py-3 px-3 text-center text-sm text-zinc-500">
          No countries found for "{debouncedQuery}"
        </div>
      )}
      {error && <p className="mt-1.5 text-xs text-rose-600">{error}</p>}
    </div>
  );
}

import { useMemo } from "react";
