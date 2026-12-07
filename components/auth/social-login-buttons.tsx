"use client";

import type { SocialProvider } from "./auth-form.types";
import { useLanguage } from "@/lib/i18n/language-context";

interface SocialLoginButtonsProps {
  onLogin: (provider: SocialProvider) => void;
  loadingProvider?: SocialProvider | null;
}

const socialButtonClass = "h-[52px] sm:h-[56px] rounded-[30px] bg-[#E9EBFF] hover:bg-[#dce0fd] border border-[#727272] flex items-center justify-center gap-2.5 px-3 font-['Poppins'] font-medium text-[15px] sm:text-[16px] xl:text-[18px] leading-[23px] text-[#1F1F1F] transition-all cursor-pointer shadow-xs select-none disabled:cursor-not-allowed disabled:opacity-65";

// Keep every supported provider visible. A provider without server credentials is
// handled by the form with an actionable message instead of disappearing or
// submitting a broken OAuth request.
export function SocialLoginButtons({ onLogin, loadingProvider = null }: SocialLoginButtonsProps) {
  const { t } = useLanguage();
  const googleLabel = t("auth_provider_google", "Google");
  const appleLabel = t("auth_provider_apple", "Apple");
  const facebookLabel = t("auth_provider_facebook", "Facebook");

  return (
    <div className="grid w-full grid-cols-3 gap-2.5 sm:gap-4">
      <SocialButton provider="google" label={googleLabel} title={t("auth_continue_with_provider", { provider: googleLabel }, "Continue with {provider}")} onLogin={onLogin} loadingProvider={loadingProvider}><svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" /><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" /><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" /><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" /></svg></SocialButton>
      <SocialButton provider="facebook" label={facebookLabel} title={t("auth_continue_with_provider", { provider: facebookLabel }, "Continue with {provider}")} onLogin={onLogin} loadingProvider={loadingProvider}><svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="12" fill="#1F1F1F" /><path d="M15.5 12h-2v7h-3v-7h-1.5v-2.5h1.5v-1.6c0-2.1 1.2-3.4 3.3-3.4.9 0 1.7.1 1.7.1v2.3h-1c-1 0-1.3.6-1.3 1.3V9.5h2.5l-.5 2.5z" fill="white" /></svg></SocialButton>
      <SocialButton provider="apple" label={appleLabel} title={t("auth_continue_with_provider", { provider: appleLabel }, "Continue with {provider}")} onLogin={onLogin} loadingProvider={loadingProvider}><svg className="w-5 h-5 shrink-0 fill-[#1F1F1F]" viewBox="0 0 24 24" aria-hidden="true"><path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.37c.62-.75 1.04-1.8 0.92-2.85-.9.04-2 .6-2.65 1.35-.58.67-.99 1.74-.88 2.76 1.02.08 2.01-.51 2.61-1.26z" /></svg></SocialButton>
    </div>
  );
}

function SocialButton({ provider, label, title, onLogin, loadingProvider, children }: { provider: SocialProvider; label: string; title: string; onLogin: (provider: SocialProvider) => void; loadingProvider: SocialProvider | null; children: React.ReactNode }) {
  const isLoading = loadingProvider === provider;
  return <button type="button" onClick={() => onLogin(provider)} disabled={loadingProvider !== null} className={socialButtonClass} title={title} aria-label={title} aria-busy={isLoading}>{isLoading ? <span className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-[#1F1F1F]/25 border-t-[#1F1F1F]" aria-hidden="true" /> : children}<span className="hidden sm:inline">{label}</span></button>;
}
