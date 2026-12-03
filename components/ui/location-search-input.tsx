"use client";

import React, { useState, useEffect, useRef, useId } from "react";
import { useLanguage } from "@/lib/i18n/language-context";
import { searchLocations, StructuredLocation, POPULAR_GLOBAL_DESTINATIONS } from "@/lib/location/geocoding";

type LocationSearchInputProps = {
  value: string;
  onChange: (val: string, locationData?: StructuredLocation) => void;
  disabled?: boolean;
};

export function LocationSearchInput({
  value = "",
  onChange,
  disabled = false,
}: LocationSearchInputProps) {
  const { t } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<StructuredLocation[]>(POPULAR_GLOBAL_DESTINATIONS);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputId = useId();

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Debounced Place Search
  useEffect(() => {
    if (!isOpen) return;

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const results = await searchLocations(value);
        setSuggestions(results);
      } catch {
        setSuggestions([]);
      } finally {
        setLoading(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [value, isOpen]);

  const handleSelect = (dest: StructuredLocation) => {
    onChange(dest.formattedAddress, dest);
    setIsOpen(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!isOpen) setIsOpen(true);
      setActiveIndex((prev) => (prev < suggestions.length - 1 ? prev + 1 : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev > 0 ? prev - 1 : suggestions.length - 1));
    } else if (e.key === "Enter") {
      if (activeIndex >= 0 && suggestions[activeIndex]) {
        e.preventDefault();
        handleSelect(suggestions[activeIndex]);
      }
    } else if (e.key === "Escape") {
      setIsOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <label htmlFor={inputId} className="block text-sm font-normal text-[#1F1F1F] mb-1.5">
        {t("profile_photos_location", "Location")}
      </label>

      <div className="relative">
        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#727272] text-sm pointer-events-none">
          📍
        </span>

        <input
          id={inputId}
          name="location-picker"
          type="text"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          data-form-type="other"
          data-lpignore="true"
          data-1p-ignore="true"
          disabled={disabled}
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            if (!isOpen) setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder={t("ui_location_placeholder", "Search a place... (e.g. Paris, France)")}
          className={`w-full pl-9 pr-9 py-2.5 rounded-lg border bg-white text-sm text-[#1F1F1F] placeholder-zinc-400 transition-all shadow-2xs min-h-[45px] outline-none ${
            isOpen ? "border-[#1F1F1F]" : "border-zinc-200 hover:border-zinc-300"
          } ${disabled ? "opacity-60 cursor-not-allowed" : ""}`}
        />

        {value && !disabled && (
          <button
            type="button"
            onClick={() => {
              onChange("");
              setIsOpen(true);
            }}
            className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-zinc-100 hover:bg-zinc-200 text-[#727272] text-[11px] flex items-center justify-center transition-colors cursor-pointer"
            title={t("ui_location_clear", "Clear location")}
          >
            ✕
          </button>
        )}
      </div>

      {/* Location Suggestions Dropdown */}
      {isOpen && (
        <div className="absolute left-0 right-0 top-full mt-1 z-50 max-h-60 overflow-y-auto rounded-2xl bg-white border border-zinc-200 shadow-xl py-1.5 animate-in fade-in">
          {loading ? (
            <div className="px-4 py-3 text-xs text-[#727272] flex items-center gap-2">
              <svg className="w-3.5 h-3.5 animate-spin text-[#727272]" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" className="opacity-25" />
                <path fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" className="opacity-75" />
              </svg>
              <span>{t("ui_location_searching", "Searching places...")}</span>
            </div>
          ) : suggestions.length === 0 ? (
            <div className="px-4 py-3 text-xs text-[#727272] italic text-center">
              {t("ui_location_empty", "No places found")}
            </div>
          ) : (
            suggestions.map((dest, index) => {
              const isActive = index === activeIndex;
              const isSelected = dest.formattedAddress.toLowerCase() === value.toLowerCase();

              return (
                <div
                  key={`${dest.formattedAddress}-${index}`}
                  onClick={() => handleSelect(dest)}
                  className={`px-3.5 py-2 flex items-center gap-2.5 text-xs transition-colors cursor-pointer  ${
                    isSelected
                      ? "bg-amber-100 text-amber-900 font-medium"
                      : isActive
                      ? "bg-amber-50 text-[#1F1F1F] font-medium"
                      : "hover:bg-zinc-50 text-zinc-800"
                  }`}
                >
                  <span className="text-[#727272] text-xs shrink-0">📍</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-mediun text-[#1F1F1F] truncate">{dest.locationName}</p>
                    <p className="text-xs text-[#727272] truncate">{dest.formattedAddress}</p>
                  </div>
                  {dest.countryCode && (
                    <span className="text-[10px] font-medium text-[#727272] bg-zinc-100 px-1.5 py-0.5 rounded shrink-0">
                      {dest.countryCode}
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
