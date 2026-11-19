"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type PropertyCategoryOption = { value: string; label: string };

interface PropertyCategorySelectProps {
  value: string;
  onChange: (value: string) => void;
  city?: string;
  country?: string;
  required?: boolean;
  error?: string;
}

/** A searchable list of property types available in the listing-creation flow. */
export function PropertyCategorySelect({
  value,
  onChange,
  city,
  country,
  required = false,
  error,
}: PropertyCategorySelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [options, setOptions] = useState<PropertyCategoryOption[]>([]);
  const [inputValue, setInputValue] = useState(value);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(searchQuery), 150);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    if (!isOpen) return;

    const controller = new AbortController();
    const params = new URLSearchParams();
    if (debouncedQuery) params.set("q", debouncedQuery);
    if (city) params.set("city", city);
    if (country) params.set("country", country);

    const loadCategories = async () => {
      setLoading(true);
      try {
        const response = await fetch(`/api/v1/admin/cms/sections/categories?${params.toString()}`, {
          signal: controller.signal,
        });
        const json = await response.json();
        if (!controller.signal.aborted) {
          setOptions(json.data || json || []);
          setSelectedIndex(-1);
        }
      } catch {
        if (!controller.signal.aborted) setOptions([]);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void loadCategories();

    return () => controller.abort();
  }, [isOpen, debouncedQuery, city, country]);

  useEffect(() => {
    const closeWhenOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!inputRef.current?.contains(target) && !listRef.current?.contains(target)) {
        setIsOpen(false);
        setInputValue(value);
        setSearchQuery("");
      }
    };
    document.addEventListener("mousedown", closeWhenOutside);
    return () => document.removeEventListener("mousedown", closeWhenOutside);
  }, [value]);

  const selectOption = useCallback((option: PropertyCategoryOption) => {
    onChange(option.value);
    setInputValue(option.label);
    setSearchQuery("");
    setIsOpen(false);
    inputRef.current?.blur();
  }, [onChange]);

  const handleKeyDown = useCallback((event: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen && ["ArrowDown", "Enter", " "].includes(event.key)) {
      event.preventDefault();
      setIsOpen(true);
      return;
    }

    if (!isOpen) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setSelectedIndex((current) => Math.min(current + 1, options.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setSelectedIndex((current) => Math.max(current - 1, -1));
    } else if (event.key === "Enter" && selectedIndex >= 0 && options[selectedIndex]) {
      event.preventDefault();
      selectOption(options[selectedIndex]);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setIsOpen(false);
      setInputValue(value);
      setSearchQuery("");
      inputRef.current?.blur();
    } else if (event.key === "Tab") {
      setIsOpen(false);
      setInputValue(value);
      setSearchQuery("");
    }
  }, [isOpen, options, selectOption, selectedIndex, value]);

  const clear = useCallback((event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    onChange("");
    setInputValue("");
    setSearchQuery("");
    setIsOpen(false);
  }, [onChange]);

  return (
    <div className="relative">
      <label className="mb-1 block text-xs font-medium text-zinc-700">
        Property Category {required ? <span className="text-rose-600">(Required)</span> : "(Optional)"}
      </label>
      <div className="relative">
        <input
          ref={inputRef}
          type="text"
          value={inputValue}
          placeholder="Search property categories…"
          onFocus={(event) => {
            setIsOpen(true);
            setInputValue(value);
            setSearchQuery("");
            event.currentTarget.select();
          }}
          onChange={(event) => {
            setInputValue(event.target.value);
            setSearchQuery(event.target.value);
            setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          className={`w-full rounded-xl border px-3 py-2 pr-10 text-sm transition focus:ring-zinc-200 ${
            error
              ? "border-rose-300 bg-rose-50 focus:border-rose-500"
              : "border-zinc-200 focus:border-zinc-900"
          }`}
          aria-autocomplete="list"
          aria-controls="property-category-listbox"
          aria-expanded={isOpen}
          role="combobox"
        />
        {value ? (
          <button
            type="button"
            onClick={clear}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600"
            aria-label="Clear property category"
          >
            <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
            </svg>
          </button>
        ) : loading ? (
          <span className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin rounded-full border-2 border-zinc-900 border-t-transparent" />
        ) : null}
      </div>
      {isOpen && (
        <ul
          ref={listRef}
          id="property-category-listbox"
          role="listbox"
          className="absolute z-50 mt-1 max-h-28 w-full overflow-y-auto rounded-xl border border-zinc-200 bg-white py-1 shadow-lg"
        >
          {loading ? (
            <li className="px-3 py-2 text-sm text-zinc-500">Loading categories…</li>
          ) : options.length ? options.map((option, index) => (
            <li key={option.value}>
              <button
                type="button"
                role="option"
                aria-selected={value === option.value}
                onClick={() => selectOption(option)}
                className={`flex w-full items-center justify-between px-3 py-2 text-left text-sm ${
                  index === selectedIndex ? "bg-zinc-100" : "hover:bg-zinc-50"
                }`}
              >
                <span className="truncate font-medium text-zinc-900">{option.label}</span>
                {value === option.value ? <span className="text-zinc-700">✓</span> : null}
              </button>
            </li>
          )) : (
            <li className="px-3 py-2 text-sm text-zinc-500">
              No categories found{city || country ? " for this location" : ""}.
            </li>
          )}
        </ul>
      )}
      {error ? <p className="mt-1.5 text-xs text-rose-600">{error}</p> : null}
    </div>
  );
}
