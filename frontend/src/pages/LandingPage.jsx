import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ShieldCheck, Lock, FileText, ArrowRight, Sparkles, KeyRound } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { apiRequest, saveSession } from '../utils/api';

export default function LandingPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [error, setError] = useState('');

  const steps = t('landing.steps') || [];
  const privacyBullets = t('landing.privacyBullets') || [];

  async function handleTryDemo() {
    setLoadingDemo(true);
    setError('');
    try {
      const res = await apiRequest('/api/auth/demo', { method: 'POST' });
      saveSession(res);
      navigate('/case');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingDemo(false);
    }
  }

  return (
    <div className="space-y-12">
      {/* Hero */}
      <section className="surface-card p-8 sm:p-12 border-[#2A2A2A]">
        <div className="max-w-3xl space-y-6">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#FFB020]/40 bg-[#FFB020]/10 px-3.5 py-1 text-xs font-medium text-[#FFB020]">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            {t('landing.badge')}
          </span>

          <h1 className="font-heading text-3xl sm:text-5xl font-bold tracking-tight text-[#F5F5F5] leading-tight">
            {t('landing.heroTitle')}
          </h1>

          <p className="text-base sm:text-lg text-[#A3A3A3] leading-relaxed">
            {t('landing.heroSubtitle')}
          </p>

          {error && (
            <div role="alert" className="rounded-xl border border-[#FF5252]/50 bg-[#FF5252]/10 p-3 text-sm text-[#FF5252]">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <Link to="/create" className="amber-btn inline-flex items-center gap-2">
              <span>{t('landing.startCase')}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>

            <Link
              to="/login"
              className="inline-flex items-center gap-2 rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-5 py-3 text-sm font-semibold text-[#F5F5F5] hover:border-[#FFB020] transition"
            >
              <KeyRound className="w-4 h-4 text-[#FFB020]" aria-hidden="true" />
              <span>{t('landing.openCase')}</span>
            </Link>

            <button
              type="button"
              onClick={handleTryDemo}
              disabled={loadingDemo}
              className="inline-flex items-center gap-2 rounded-xl border border-[#FFB020]/40 bg-[#FFB020]/10 px-5 py-3 text-sm font-semibold text-[#FFB020] hover:bg-[#FFB020]/20 transition disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              <span>{loadingDemo ? '...' : t('landing.tryDemo')}</span>
            </button>
          </div>

          <p className="text-xs text-[#A3A3A3]">{t('landing.demoBadge')}</p>
        </div>
      </section>

      {/* 6-step strip */}
      <section className="space-y-5">
        <h2 className="font-heading text-2xl font-bold text-[#F5F5F5]">
          {t('landing.howItWorksTitle')}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {steps.map((step, idx) => (
            <div key={idx} className="surface-card flex flex-col gap-2">
              <div className="text-sm font-heading font-semibold text-[#FFB020]">{step.title}</div>
              <p className="text-sm text-[#A3A3A3] leading-relaxed">{step.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Privacy promise */}
      <section className="surface-card space-y-4">
        <div className="flex items-center gap-2.5">
          <Lock className="w-5 h-5 text-[#FFB020]" aria-hidden="true" />
          <h2 className="font-heading text-xl font-bold text-[#F5F5F5]">
            {t('landing.privacyTitle')}
          </h2>
        </div>
        <ul className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {privacyBullets.map((item, idx) => (
            <li
              key={idx}
              className="rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] p-4 text-sm text-[#F5F5F5] flex items-start gap-3"
            >
              <FileText className="w-4 h-4 text-[#FFB020] shrink-0 mt-0.5" aria-hidden="true" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
