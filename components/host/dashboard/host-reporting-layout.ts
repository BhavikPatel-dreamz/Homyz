/** Shared geometry for the host's reporting surfaces. Dense detail reports may
 * opt into the same width without inheriting a separate visual system. */
export const HOST_REPORTING_CONTAINER_CLASS = "max-w-7xl px-4 sm:px-6";
export const HOST_REPORTING_MAIN_CLASS = "w-full min-w-0 flex-1 pb-12 pt-6 sm:pb-24 sm:pt-8";
export const HOST_REPORTING_PAGE_SHELL_CLASS =
  "flex min-h-screen flex-col overflow-x-clip bg-[#f7f7f6] pb-[calc(110px+env(safe-area-inset-bottom))] font-sans text-[#1F1F1F] selection:bg-[#FCDF9C] sm:pb-0";
