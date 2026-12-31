/**
 * Centralized motion tokens for Homyz.
 * Mirrors the CSS custom properties defined in `app/globals.css` so JS timers
 * (toast dismissals, sheet cleanups, carousel delays) stay in sync with CSS.
 */
export const MOTION_DURATION = {
  /** Button press & tactile feedback (100–150ms) */
  press: 120,
  /** Hover transitions on cards, links, and icons (150–200ms) */
  hover: 180,
  /** Dropdowns, popovers, tooltips, and toast exits (180–250ms) */
  popover: 200,
  /** Cards and modal dialog transitions (200–300ms) */
  surface: 260,
  /** Mobile drawers and bottom sheets (250–350ms) */
  sheet: 300,
  /** Page and section entrance transitions (200–350ms) */
  page: 280,
} as const;

export const MOTION_EASING = {
  standard: "cubic-bezier(0.2, 0, 0, 1)",
  decelerate: "cubic-bezier(0.16, 1, 0.3, 1)",
  accelerate: "cubic-bezier(0.4, 0, 1, 1)",
  spring: "cubic-bezier(0.34, 1.56, 0.64, 1)",
} as const;

export const MOTION_CLASSES = {
  press: "motion-press",
  card: "motion-card",
  popover: "motion-popover",
  sheet: "motion-sheet",
  page: "motion-page",
  heartPop: "motion-heart-pop",
  toastIn: "motion-toast-in",
} as const;

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

