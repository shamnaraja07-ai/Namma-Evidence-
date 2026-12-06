import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, LogOut, Shield, Languages } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { clearSession, getApiBase } from '../utils/api';

const NEUTRAL_EXIT_URL = 'https://www.weather.com';

export function performQuickExit(onBeforeRedirect) {
  clearSession();
  try {
    if (navigator.sendBeacon) {
      navigator.sendBeacon(`${getApiBase()}/api/auth/logout`);
    }
  } catch (_) {
    // ignore
  }
  if (typeof onBeforeRedirect === 'function') {
    onBeforeRedirect();
  }
  if (typeof window !== 'undefined' && window.location?.replace) {
    window.location.replace(NEUTRAL_EXIT_URL);
  }
}

export default function Layout({ children, onQuickExit }) {
  const { lang, setLang, t } = useI18n();
  const lastEscTime = useRef(0);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        const now = Date.now();
        if (now - lastEscTime.current <= 750) {
          performQuickExit(onQuickExit);
        }
        lastEscTime.current = now;
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onQuickExit]);

  return (
    <div className="min-h-screen flex flex-col bg-[#0A0A0A] text-[#F5F5F5]">
      {/* Emergency Banner */}
      <div
        role="region"
        aria-label="Emergency helpline"
        className="no-print bg-[#141414] border-b border-[#FF5252]/50 px-4 py-2 text-sm"
      >
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-[#F5F5F5]">
            <AlertTriangle className="w-4 h-4 text-[#FF5252] shrink-0" aria-hidden="true" />
            <span>{t('emergencyBanner')}</span>
          </p>
          <div className="flex items-center gap-3 text-xs font-medium">
            <a
              href="tel:112"
              className="px-2.5 py-1 rounded-lg bg-[#FF5252]/15 text-[#FF5252] border border-[#FF5252]/40 hover:bg-[#FF5252]/25"
            >
              112
            </a>
            <a
              href="tel:181"
              className="px-2.5 py-1 rounded-lg bg-[#FF5252]/15 text-[#FF5252] border border-[#FF5252]/40 hover:bg-[#FF5252]/25"
            >
              181
            </a>
          </div>
        </div>
      </div>

      {/* Header */}
      <header className="no-print sticky top-0 z-40 bg-[#0A0A0A]/95 backdrop-blur border-b border-[#2A2A2A]">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-2.5 group">
            <span className="w-9 h-9 rounded-xl bg-[#FFB020]/15 border border-[#FFB020]/40 flex items-center justify-center">
              <Shield className="w-5 h-5 text-[#FFB020]" aria-hidden="true" />
            </span>
            <span>
              <span className="font-heading font-bold text-lg tracking-tight text-[#F5F5F5] block leading-tight">
                {t('appName')}
              </span>
              <span className="text-xs text-[#A3A3A3] block leading-tight">{t('appNameTa')}</span>
            </span>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Language Toggle */}
            <div
              role="group"
              aria-label="Language toggle"
              className="inline-flex items-center rounded-xl border border-[#2A2A2A] bg-[#141414] p-1"
            >
              <Languages className="w-4 h-4 text-[#A3A3A3] ml-2 mr-1 hidden sm:block" aria-hidden="true" />
              <button
                type="button"
                onClick={() => setLang('ta')}
                aria-pressed={lang === 'ta'}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                  lang === 'ta'
                    ? 'bg-[#FFB020] text-[#0A0A0A]'
                    : 'text-[#A3A3A3] hover:text-[#F5F5F5]'
                }`}
              >
                {t('langToggle.ta')}
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                aria-pressed={lang === 'en'}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                  lang === 'en'
                    ? 'bg-[#FFB020] text-[#0A0A0A]'
                    : 'text-[#A3A3A3] hover:text-[#F5F5F5]'
                }`}
              >
                {t('langToggle.en')}
              </button>
            </div>

            {/* Always-Visible Quick Exit */}
            <button
              type="button"
              onClick={() => performQuickExit(onQuickExit)}
              title={t('quickExitHint')}
              className="inline-flex items-center gap-2 rounded-xl border border-[#FF5252]/60 bg-[#FF5252]/15 text-[#FF5252] hover:bg-[#FF5252] hover:text-[#0A0A0A] px-3.5 py-2 text-xs sm:text-sm font-semibold transition"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>{t('quickExit')}</span>
              <span className="hidden md:inline text-[11px] opacity-80">({t('quickExitHint')})</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-8">{children}</main>

      <footer className="no-print border-t border-[#2A2A2A] bg-[#0A0A0A] px-4 py-5 text-center text-xs text-[#A3A3A3]">
        <p className="max-w-3xl mx-auto">{t('footerDisclaimer')}</p>
      </footer>
    </div>
  );
}
