"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { bookingDateKey } from "@/lib/booking/booking-date";
import type { ComparisonMode } from "@/services/admin-analytics/analytics-contracts";

interface DatePickerPopoverProps {
  currentPeriod: string;
  startDate?: string;
  endDate?: string;
  comparisonMode?: ComparisonMode;
  onSelectPeriod: (period: string, customStart?: string, customEnd?: string) => void;
  onSelectComparisonMode?: (mode: ComparisonMode) => void;
  disabled?: boolean;
}

const PRESET_OPTIONS = [
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "7d", label: "Last 7 days" },
  { id: "30d", label: "Last 30 days" },
  { id: "this_month", label: "This month" },
  { id: "last_month", label: "Last month" },
  { id: "90d", label: "Last 90 days" },
  { id: "this_year", label: "This year" },
  { id: "custom", label: "Custom range…" },
];

const COMPARISON_OPTIONS: Array<{ id: ComparisonMode; label: string; desc: string }> = [
  { id: "previous_period", label: "Previous Period", desc: "Equivalent preceding timeframe" },
  { id: "previous_year", label: "Same Period Last Year", desc: "Year-over-Year (YoY) alignment" },
  { id: "none", label: "No Comparison", desc: "Do not compare against historical baseline" },
];

export function AnalyticsDatePickerPopover({
  currentPeriod,
  startDate,
  endDate,
  comparisonMode = "previous_period",
  onSelectPeriod,
  onSelectComparisonMode,
  disabled = false,
}: DatePickerPopoverProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [mobileTab, setMobileTab] = useState<"presets" | "custom">("presets");

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverCardRef = useRef<HTMLDivElement>(null);

  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number; placement: "bottom" | "top" }>({
    top: 0,
    left: 0,
    placement: "bottom",
  });

  const todayKey = bookingDateKey(new Date());

  // Custom calendar state
  const [selectingStart, setSelectingStart] = useState<string | null>(startDate || null);
  const [selectingEnd, setSelectingEnd] = useState<string | null>(endDate || null);
  const [hoveredDate, setHoveredDate] = useState<string | null>(null);
  const [selectedCompMode, setSelectedCompMode] = useState<ComparisonMode>(comparisonMode);
  const [viewDate, setViewDate] = useState<Date>(() => {
    if (startDate) {
      const parts = startDate.split("-").map(Number);
      if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1])) {
        return new Date(Date.UTC(parts[0], parts[1] - 1, 1));
      }
    }
    return new Date();
  });

  // Ensure client-side portal mounting
  useEffect(() => {
    setMounted(true);
    setIsMobile(window.innerWidth < 640);
  }, []);

  // Keep in sync with incoming props
  useEffect(() => {
    setSelectingStart(startDate || null);
    setSelectingEnd(endDate || null);
    setSelectedCompMode(comparisonMode);
    if (currentPeriod === "custom") {
      setMobileTab("custom");
    }
  }, [startDate, endDate, comparisonMode, currentPeriod]);

  // Sync viewDate to selected startDate if available
  useEffect(() => {
    if (startDate) {
      const parts = startDate.split("-").map(Number);
      if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1])) {
        setViewDate(new Date(Date.UTC(parts[0], parts[1] - 1, 1)));
      }
    }
  }, [startDate]);

  // Smart Popover Positioning Calculation
  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const smallScreen = window.innerWidth < 640;
    setIsMobile(smallScreen);

    if (smallScreen) {
      return;
    }

    const popoverWidth = 560;
    const popoverHeight = 440;
    const margin = 8;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    // Vertical placement: open below trigger unless constrained
    const spaceBelow = viewportHeight - rect.bottom;
    const spaceAbove = rect.top;
    let top: number;
    let placement: "bottom" | "top" = "bottom";

    if (spaceBelow < popoverHeight && spaceAbove > spaceBelow) {
      top = Math.max(margin, rect.top - popoverHeight - margin);
      placement = "top";
    } else {
      top = rect.bottom + margin;
      placement = "bottom";
    }

    // Horizontal placement: align with trigger left edge by default
    let left = rect.left;

    // Boundary check: prevent overflowing right edge of viewport
    if (left + popoverWidth > viewportWidth - margin) {
      left = Math.max(margin, viewportWidth - popoverWidth - margin);
    }

    // Boundary check: prevent overflowing left edge of viewport
    left = Math.max(margin, left);

    setPopoverPos({ top, left, placement });
  }, []);

  // Update position on open, scroll, or resize
  useEffect(() => {
    if (!isOpen) return;
    updatePosition();

    const handleWindowResize = () => {
      updatePosition();
    };

    const handleWindowScroll = () => {
      updatePosition();
    };

    window.addEventListener("resize", handleWindowResize, { passive: true });
    window.addEventListener("scroll", handleWindowScroll, { capture: true, passive: true });

    return () => {
      window.removeEventListener("resize", handleWindowResize);
      window.removeEventListener("scroll", handleWindowScroll, true);
    };
  }, [isOpen, updatePosition]);

  // Close on outside click
  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverCardRef.current?.contains(target)
      ) {
        return;
      }
      handleCancel();
    }

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen, startDate, endDate, comparisonMode]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        handleCancel();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const currentLabel =
    PRESET_OPTIONS.find((p) => p.id === currentPeriod)?.label ||
    (startDate && endDate ? `${startDate} – ${endDate}` : "Select timeframe");

  const handleCancel = () => {
    setSelectingStart(startDate || null);
    setSelectingEnd(endDate || null);
    setHoveredDate(null);
    setSelectedCompMode(comparisonMode);
    setIsOpen(false);
  };

  const handlePresetClick = (id: string) => {
    if (id !== "custom") {
      onSelectPeriod(id);
      if (onSelectComparisonMode && selectedCompMode !== comparisonMode) {
        onSelectComparisonMode(selectedCompMode);
      }
      setIsOpen(false);
    } else {
      setMobileTab("custom");
    }
  };

  const handleApplyCustom = () => {
    if (selectingStart && selectingEnd) {
      const s = selectingStart < selectingEnd ? selectingStart : selectingEnd;
      const e = selectingStart < selectingEnd ? selectingEnd : selectingStart;
      onSelectPeriod("custom", s, e);
      if (onSelectComparisonMode) {
        onSelectComparisonMode(selectedCompMode);
      }
      setIsOpen(false);
    }
  };

  const handleCompModeSelect = (mode: ComparisonMode) => {
    setSelectedCompMode(mode);
    if (currentPeriod !== "custom" && onSelectComparisonMode) {
      onSelectComparisonMode(mode);
    }
  };

  // Month navigation
  const prevMonth = () => {
    setViewDate((d) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1)));
  };

  const nextMonth = () => {
    const nextD = new Date(Date.UTC(viewDate.getUTCFullYear(), viewDate.getUTCMonth() + 1, 1));
    const now = new Date();
    // Allow viewing up to 1 month beyond current month
    if (nextD <= new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1))) {
      setViewDate(nextD);
    }
  };

  // Month rendering generator
  const renderMonthDays = (baseDate: Date) => {
    const y = baseDate.getUTCFullYear();
    const m = baseDate.getUTCMonth();
    const firstDay = new Date(Date.UTC(y, m, 1)).getUTCDay(); // 0 is Sun
    const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

    const days: Array<{ key: string; dayNum: number; isInMonth: boolean; isFuture: boolean }> = [];

    // Blank cells before month start
    for (let i = 0; i < firstDay; i++) {
      days.push({ key: `blank-${i}`, dayNum: 0, isInMonth: false, isFuture: false });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      days.push({ key, dayNum: d, isInMonth: true, isFuture: key > todayKey });
    }

    return days;
  };

  const monthYearLabel = (d: Date) =>
    new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(d);

  const handleDateClick = (key: string, isFuture: boolean) => {
    if (isFuture) return;

    if (!selectingStart || (selectingStart && selectingEnd)) {
      setSelectingStart(key);
      setSelectingEnd(null);
      setHoveredDate(null);
    } else if (selectingStart && !selectingEnd) {
      if (key < selectingStart) {
        setSelectingEnd(selectingStart);
        setSelectingStart(key);
      } else {
        setSelectingEnd(key);
      }
      setHoveredDate(null);
    }
  };

  const handleDateHover = (key: string, isFuture: boolean) => {
    if (isFuture || !selectingStart || selectingEnd) return;
    setHoveredDate(key);
  };

  const isInRange = (key: string) => {
    const end = selectingEnd || (selectingStart && hoveredDate ? hoveredDate : null);
    if (!selectingStart || !end) return false;
    const s = selectingStart < end ? selectingStart : end;
    const e = selectingStart < end ? end : selectingStart;
    return key > s && key < e;
  };

  // Preset Column JSX (Reused on desktop & mobile)
  const presetsColumn = (
    <div className="flex flex-col justify-between h-full">
      <div>
        <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mb-2">
          Timeframe
        </p>
        <div className="space-y-0.5">
          {PRESET_OPTIONS.map((opt) => {
            const isSelected = currentPeriod === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handlePresetClick(opt.id)}
                className={`w-full text-left px-3 py-1.5 rounded-lg transition-colors cursor-pointer text-xs ${
                  isSelected
                    ? "bg-[var(--accent)] text-white font-medium"
                    : "text-foreground hover:bg-[var(--surface-secondary)] font-normal"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Comparison Mode Selector */}
      <div className="mt-4 pt-3 border-t border-[var(--border)]">
        <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mb-2">
          Compare Baseline
        </p>
        <div className="space-y-1">
          {COMPARISON_OPTIONS.map((comp) => {
            const isSelected = selectedCompMode === comp.id;
            return (
              <button
                key={comp.id}
                type="button"
                onClick={() => handleCompModeSelect(comp.id)}
                className={`w-full text-left px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer text-[11px] ${
                  isSelected
                    ? "bg-[var(--surface-secondary)] text-foreground font-medium border border-[var(--border)]"
                    : "text-muted-foreground hover:text-foreground font-normal"
                }`}
              >
                <span className="block">{comp.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  // Calendar Column JSX (Reused on desktop & mobile)
  const calendarColumn = (
    <div className="flex flex-col justify-between h-full min-w-0">
      <div>
        {/* Month Header & Controls */}
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-xs font-medium text-foreground">
            {monthYearLabel(viewDate)}
          </h4>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={prevMonth}
              className="p-1 rounded-lg hover:bg-[var(--surface-secondary)] text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
              title="Previous month"
            >
              <svg className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <button
              type="button"
              onClick={nextMonth}
              className="p-1 rounded-lg hover:bg-[var(--surface-secondary)] text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
              title="Next month"
            >
              <svg className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>
        </div>

        {/* Weekday headers */}
        <div className="grid grid-cols-7 gap-1 text-center text-[10px] text-muted-foreground font-medium mb-1.5">
          <span>Su</span>
          <span>Mo</span>
          <span>Tu</span>
          <span>We</span>
          <span>Th</span>
          <span>Fr</span>
          <span>Sa</span>
        </div>

        {/* Day Grid */}
        <div
          className="grid grid-cols-7 gap-1"
          onMouseLeave={() => setHoveredDate(null)}
        >
          {renderMonthDays(viewDate).map((day, idx) => {
            if (!day.isInMonth) {
              return <div key={idx} className="h-7 w-7 sm:h-8 sm:w-8" />;
            }

            const isStart = day.key === selectingStart;
            const isEnd = day.key === selectingEnd;
            const inRange = isInRange(day.key);

            return (
              <button
                key={day.key}
                type="button"
                disabled={day.isFuture}
                onClick={() => handleDateClick(day.key, day.isFuture)}
                onMouseEnter={() => handleDateHover(day.key, day.isFuture)}
                className={`h-7 w-7 sm:h-8 sm:w-8 mx-auto flex items-center justify-center text-xs font-normal transition-all cursor-pointer ${
                  day.isFuture
                    ? "text-zinc-300 dark:text-zinc-600 opacity-40 cursor-not-allowed"
                    : isStart && isEnd
                    ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 font-medium rounded-lg shadow-2xs"
                    : isStart
                    ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 font-medium rounded-l-lg shadow-2xs"
                    : isEnd
                    ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 font-medium rounded-r-lg shadow-2xs"
                    : inRange
                    ? "bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200 rounded-none"
                    : "text-foreground hover:bg-[var(--surface-secondary)] rounded-lg"
                }`}
              >
                {day.dayNum}
              </button>
            );
          })}
        </div>
      </div>

      {/* Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-3.5 border-t border-[var(--border)] mt-4 text-xs">
        <span className="text-[11px] font-normal text-muted-foreground truncate max-w-[200px]">
          {selectingStart && selectingEnd
            ? `${selectingStart} to ${selectingEnd}`
            : selectingStart
            ? `From ${selectingStart}…`
            : "Select start and end dates"}
        </span>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCancel}
            className="px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground font-medium rounded-lg hover:bg-[var(--surface-secondary)] cursor-pointer transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!selectingStart || !selectingEnd}
            onClick={handleApplyCustom}
            className="px-3.5 py-1.5 text-xs rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white dark:bg-white dark:text-zinc-900 font-medium disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shadow-2xs transition-all"
          >
            Apply Range
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="inline-block font-sans text-xs">
      {/* Trigger Button */}
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => {
          if (!isOpen) {
            updatePosition();
          }
          setIsOpen(!isOpen);
        }}
        className={`inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-secondary)] px-3.5 py-2 font-medium text-foreground transition-all shadow-2xs disabled:opacity-50 cursor-pointer ${
          isOpen ? "ring-2 ring-[var(--accent)]/30 border-[var(--accent)]" : ""
        }`}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
      >
        <svg
          className="size-3.5 text-muted-foreground"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
          />
        </svg>
        <span>{currentLabel}</span>
        <svg
          className={`size-3 text-muted-foreground transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {/* Portal Popover Card (Bypasses parent overflow & stacking-context traps) */}
      {isOpen &&
        mounted &&
        typeof document !== "undefined" &&
        createPortal(
          isMobile ? (
            /* Mobile View: Clean Bottom-Sheet / Dialog with Segmented View */
            <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in-0 duration-200">
              <div
                ref={popoverCardRef}
                className="relative w-full max-w-sm max-h-[90vh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4 shadow-2xl overflow-y-auto animate-in slide-in-from-bottom duration-200"
              >
                {/* Mobile Header with Segmented Navigation */}
                <div className="flex items-center justify-between pb-3 border-b border-[var(--border)] mb-3">
                  <div className="inline-flex items-center rounded-xl bg-[var(--surface-secondary)] p-1 border border-[var(--border)] text-xs">
                    <button
                      type="button"
                      onClick={() => setMobileTab("presets")}
                      className={`px-3 py-1 rounded-lg font-medium transition-colors cursor-pointer text-xs ${
                        mobileTab === "presets"
                          ? "bg-[var(--surface)] text-foreground shadow-2xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Presets
                    </button>
                    <button
                      type="button"
                      onClick={() => setMobileTab("custom")}
                      className={`px-3 py-1 rounded-lg font-medium transition-colors cursor-pointer text-xs ${
                        mobileTab === "custom"
                          ? "bg-[var(--surface)] text-foreground shadow-2xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Custom Calendar
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleCancel}
                    className="size-7 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-[var(--surface-secondary)] cursor-pointer"
                    aria-label="Close"
                  >
                    <svg className="size-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>

                {/* Mobile Tab Content */}
                {mobileTab === "presets" ? (
                  <div className="py-2">{presetsColumn}</div>
                ) : (
                  <div className="py-2">{calendarColumn}</div>
                )}
              </div>
            </div>
          ) : (
            /* Desktop / Tablet View: Floating Popover Directly Anchored Below Trigger */
            <div
              ref={popoverCardRef}
              style={{
                position: "fixed",
                top: `${popoverPos.top}px`,
                left: `${popoverPos.left}px`,
              }}
              className="z-[100] w-[560px] max-w-[calc(100vw-32px)] rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xl backdrop-blur-xs animate-in fade-in-0 zoom-in-95 duration-150"
            >
              <div className="flex gap-5">
                {/* Left Column: Preset Options & Comparison Mode */}
                <div className="w-44 shrink-0 border-r border-[var(--border)] pr-4">
                  {presetsColumn}
                </div>

                {/* Right Column: Interactive Calendar for Custom Range */}
                <div className="flex-1 pl-1 min-w-0">
                  {calendarColumn}
                </div>
              </div>
            </div>
          ),
          document.body
        )}
    </div>
  );
}
