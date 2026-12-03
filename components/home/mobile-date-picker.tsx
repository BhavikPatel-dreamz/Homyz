"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import { useLanguage } from "@/lib/i18n/language-context";
import { formatFlexibleStaySummary } from "@/lib/search/flexible-stays";

export interface DatePreferences {
  mode: "dates" | "months" | "flexible";
  tolerance: number;
  stay: "Weekend" | "Week" | "Month";
  months: string[];
}

export const initialDatePreferences: DatePreferences = {
  mode: "dates",
  tolerance: 0,
  stay: "Weekend",
  months: [],
};

/** A single display contract for the merged desktop “When” field. */
export function formatFlexibleDateSummary(preferences: DatePreferences, locale = "en-US"): string {
  return formatFlexibleStaySummary(preferences.stay, preferences.months, locale);
}

const dateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const pill = "shrink-0 rounded-full border px-3 h-[26px] text-[12px] transition-colors cursor-pointer";

export function MobileDatePicker({
  checkIn,
  checkOut,
  onDatesChange,
  preferences,
  onPreferencesChange,
  desktop = false,
  selectionTarget,
}: {
  desktop?: boolean;
  selectionTarget?: "checkIn" | "checkOut";
  checkIn: string;
  checkOut: string;
  onDatesChange: (start: string, end: string) => void;
  preferences: DatePreferences;
  onPreferencesChange: (value: DatePreferences) => void;
}) {
  const { t, language } = useLanguage();
  const pickerId = useId();
  const monthSliderRef = useRef<HTMLDivElement>(null);
  const [sliderEdges, setSliderEdges] = useState({ start: true, end: false });

  const locale = language === "ar" ? "ar-EG" : language === "hi" ? "hi-IN" : language;
  const monthLabel = (date: Date) => date.toLocaleDateString(locale, { month: "long", year: "numeric" });
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Date(2026, 0, 4 + i).toLocaleDateString(locale, { weekday: "narrow" })
  );

  useEffect(() => {
    const slider = monthSliderRef.current;
    if (!slider) return;
    const updateEdges = () =>
      setSliderEdges({
        start: slider.scrollLeft <= 1,
        end: slider.scrollLeft + slider.clientWidth >= slider.scrollWidth - 1,
      });
    const observer = new ResizeObserver(updateEdges);
    observer.observe(slider);
    slider.addEventListener("scroll", updateEdges, { passive: true });
    return () => {
      observer.disconnect();
      slider.removeEventListener("scroll", updateEdges);
    };
  }, [preferences.mode]);

  const slideMonths = (direction: number) => {
    const slider = monthSliderRef.current;
    if (!slider) return;
    const card = slider.firstElementChild as HTMLElement | null;
    const distance = card ? card.offsetWidth + 8 : slider.clientWidth;
    slider.scrollBy({
      left: direction * distance,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  };

  const [today] = useState(() => new Date());
  const [monthOffset, setMonthOffset] = useState(0);
  const update = (patch: Partial<DatePreferences>) => onPreferencesChange({ ...preferences, ...patch });

  const selectDate = (value: string) => {
    if (selectionTarget === "checkIn") {
      onDatesChange(value, checkOut > value ? checkOut : "");
      return;
    }
    if (selectionTarget === "checkOut" && checkIn && value > checkIn) {
      onDatesChange(checkIn, value);
      return;
    }
    if (!checkIn || checkOut || value <= checkIn) onDatesChange(value, "");
    else onDatesChange(checkIn, value);
  };

  const toggleMonth = (key: string) =>
    update({
      months: preferences.months.includes(key)
        ? preferences.months.filter((month) => month !== key)
        : [...preferences.months, key].sort(),
    });

  const tabKeys = {
    dates: "home_when_tab_dates",
    months: "home_when_tab_months",
    flexible: "home_when_tab_flexible",
  } as const;

  const stayOptions = [
    { key: "Weekend", labelKey: "home_when_stay_weekend" },
    { key: "Week", labelKey: "home_when_stay_week" },
    { key: "Month", labelKey: "home_when_stay_month" },
  ] as const;

  return (
    <div className={desktop ? "mx-auto w-full max-w-[664px]" : ""}>
      <div
        className={`mx-auto mb-5 flex w-full overflow-hidden rounded-full ${
          desktop ? "max-w-[286px] bg-[#dedede] p-1" : "bg-white"
        }`}
        role="tablist"
        aria-label={t("home_date_selection_aria", "Date selection")}
      >
        {(["dates", "flexible"] as const).map((mode) => (
          <button
            key={mode}
            id={`${pickerId}-tab-${mode}`}
            type="button"
            role="tab"
            aria-selected={preferences.mode === mode}
            aria-controls={`${pickerId}-panel`}
            onClick={() => update({
              mode,
              // A Flexible search is incomplete without an explicit month.
              // Seed the first available month while preserving a deliberate
              // multi-month selection when the user returns to this tab.
              ...(mode === "flexible" && preferences.months.length === 0
                ? { months: [dateKey(today).slice(0, 7)] }
                : {}),
            })}
            className={`flex h-9 min-w-0 flex-1 items-center justify-center rounded-full px-3 text-[14px] font-normal leading-none capitalize text-[#1f1f1f] transition-colors duration-300 cursor-pointer ${
              preferences.mode === mode ? "bg-white shadow-sm" : "hover:bg-white/60"
            }`}
          >
            {t(tabKeys[mode])}
          </button>
        ))}
      </div>
      <div
        id={`${pickerId}-panel`}
        role="tabpanel"
        aria-labelledby={`${pickerId}-tab-${preferences.mode}`}
        className={`bg-white ${desktop ? "rounded-[22px] px-8 py-5 shadow-[0_1px_0_rgba(0,0,0,0.02)]" : "rounded-[22px] px-3 py-4"}`}
      >
        {preferences.mode === "dates" ? (
          <>
            <p className="sr-only" aria-live="polite">
              {!checkIn ? t("home_choose_checkin_date", "Choose check-in date") : !checkOut ? t("home_choose_checkout_date", "Choose check-out date") : t("home_date_range_to", { checkIn, checkOut })}
            </p>
            <div className={desktop ? "grid grid-cols-2 gap-8" : ""}>
              {[0, 1].map((offset) => {
                const month = new Date(today.getFullYear(), today.getMonth() + monthOffset + offset, 1);
                const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
                return (
                  <div key={dateKey(month)} className={offset && !desktop ? "mt-6" : ""}>
                    <div className="mb-4 flex items-center justify-between">
                      <button
                        type="button"
                        aria-label={t("home_prev_month_aria", "Previous month")}
                        disabled={monthOffset === 0}
                        onClick={() => setMonthOffset((n) => n - 1)}
                        className={`h-7 w-7 text-xl cursor-pointer disabled:opacity-20 ${offset === 1 ? "invisible" : ""}`}
                      >
                        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="mx-auto size-5"><path d="m15 18-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                      </button>
                      <h4 className="text-[16px] font-medium">{monthLabel(month)}</h4>
                      <button
                        type="button"
                        aria-label={t("home_next_month_aria", "Next month")}
                        onClick={() => setMonthOffset((n) => n + 1)}
                        className={`h-7 w-7 text-xl cursor-pointer ${offset === 0 ? "invisible" : ""}`}
                      >
                        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="mx-auto size-5"><path d="m9 18 6-6-6-6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                      </button>
                    </div>
                    <div className="grid grid-cols-7 text-center text-[12px]">
                      {weekdays.map((day, i) => (
                        <span key={i} className="pb-2 text-[#a09d96]">
                          {day}
                        </span>
                      ))}
                      {Array.from({ length: month.getDay() }, (_, i) => (
                        <span key={`blank-${i}`} />
                      ))}
                      {Array.from({ length: days }, (_, i) => {
                        const date = new Date(month.getFullYear(), month.getMonth(), i + 1);
                        const key = dateKey(date);
                        const isCheckIn = key === checkIn;
                        const isCheckOut = key === checkOut;
                        const isInRange = Boolean(checkIn && checkOut && key > checkIn && key < checkOut);
                        return (
                          <button
                            key={key}
                            type="button"
                            disabled={key < dateKey(today)}
                            aria-label={date.toLocaleDateString(locale, { dateStyle: "full" })}
                            aria-pressed={isCheckIn || isCheckOut}
                            onClick={() => selectDate(key)}
                            className={`h-10 rounded-full border border-transparent cursor-pointer disabled:opacity-25 ${
                              isCheckIn
                                ? "border-[#1f1f1f] bg-white text-[#1f1f1f]"
                                : isCheckOut
                                ? "border-[#f2bd40] bg-[#fcdf9c] text-[#1f1f1f]"
                                : isInRange
                                ? "bg-[#fcdf9c] text-[#1f1f1f]"
                                : "hover:bg-gray-100"
                            }`}
                          >
                            {i + 1}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="no-scrollbar mt-6 flex gap-2 overflow-x-auto">
              {[0, 1, 2, 3, 7, 14].map((days) => (
                <button
                  type="button"
                  key={days}
                  aria-pressed={preferences.tolerance === days}
                  onClick={() => update({ tolerance: days })}
                  className={`${pill} ${
                    preferences.tolerance === days ? "border-[#777] bg-[#f3f4f5]" : "border-[#aaa]"
                  }`}
                >
                  {days === 0
                    ? t("home_when_exact_dates")
                    : t(days === 1 ? "home_when_plus_minus_day" : "home_when_plus_minus_days", { count: days })}
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            {preferences.mode === "flexible" && (
              <>
                <h4 className="mb-4 mt-0.5 text-center text-[16px] font-medium">{t("home_when_how_stay", "How would you like to stay?")}</h4>
                <div className="flex justify-center gap-2">
                  {stayOptions.map(({ key, labelKey }) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={preferences.stay === key}
                      onClick={() => update({ stay: key })}
                      className={`${pill} ${
                        preferences.stay === key ? "border-[#1f1f1f] bg-white shadow-sm" : "border-[#d4d4d4] bg-white hover:border-[#727272]"
                      }`}
                    >
                      {t(labelKey)}
                    </button>
                  ))}
                </div>
              </>
            )}
            <h4 className="mb-4 mt-7 text-center text-[16px] font-medium">
              {preferences.mode === "flexible" ? t("home_when_go_anytime", "Go anytime") : t("home_when_which_months")}
            </h4>
            <div className="flex items-center gap-2">
              {desktop && (
                <button
                  type="button"
                  aria-label={t("home_prev_months_aria", "Previous months")}
                  aria-controls={`${pickerId}-months`}
                  disabled={sliderEdges.start}
                  onClick={() => slideMonths(-1)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#d4d4d4] bg-white hover:bg-[#f3f4f5] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" className="h-4 w-4">
                    <path d="m14 5-7 7 7 7" />
                  </svg>
                </button>
              )}
              <div
                ref={monthSliderRef}
                id={`${pickerId}-months`}
                aria-label={t("home_available_months_aria", "Available months")}
                className="no-scrollbar flex min-w-0 flex-1 snap-x snap-mandatory gap-2 overflow-x-auto overscroll-x-contain py-1"
              >
                {Array.from({ length: 12 }, (_, i) => {
                  const month = new Date(today.getFullYear(), today.getMonth() + i, 1);
                  const key = dateKey(month).slice(0, 7);
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-label={monthLabel(month)}
                      aria-pressed={preferences.months.includes(key)}
                      onClick={() => toggleMonth(key)}
                      className={`flex min-w-0 shrink-0 snap-start flex-col items-center rounded-[20px] border px-2 py-3.5 font-medium cursor-pointer transition-colors ${
                        desktop ? "basis-[calc((100%-2rem)/5)] text-[10px] lg:text-xs" : "basis-[calc((100%-1rem)/2.8)] text-xs"
                      } ${preferences.months.includes(key) ? "border-[#1f1f1f] bg-[#fcdf9c] shadow-sm" : "border-[#dedede] bg-white hover:border-[#727272]"}`}
                    >
                      <Image src="/images/icons/date-picker-icon.svg" alt="" width={28} height={28} className="mb-1 h-7 w-7" style={{ width: "auto", height: "auto" }} />
                      <span className="max-w-full truncate">
                        {month.toLocaleDateString(locale, { month: desktop ? "long" : "short" })}
                      </span>
                      <span>{month.getFullYear()}</span>
                    </button>
                  );
                })}
              </div>
              {desktop && (
                <button
                  type="button"
                  aria-label={t("home_next_months_aria", "Next months")}
                  aria-controls={`${pickerId}-months`}
                  disabled={sliderEdges.end}
                  onClick={() => slideMonths(1)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#d4d4d4] bg-white hover:bg-[#f3f4f5] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" className="h-4 w-4">
                    <path d="m10 5 7 7-7 7" />
                  </svg>
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
