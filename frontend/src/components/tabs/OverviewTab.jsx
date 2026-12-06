import React, { useState } from 'react';
import { CheckCircle2, Circle, ShieldCheck, AlertTriangle, RefreshCw } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { apiRequest } from '../../utils/api';

export default function OverviewTab({ overview, onRefresh }) {
  const { t } = useI18n();
  const [verifying, setVerifying] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  if (!overview) {
    return <div className="surface-card text-sm text-[#A3A3A3]">Loading overview...</div>;
  }

  const { case: c, counts, checklist } = overview;

  async function handleVerifyAll() {
    setVerifying(true);
    setStatusMsg('');
    try {
      const res = await apiRequest('/api/evidence/verify-all', { method: 'POST' });
      setStatusMsg(
        res.status === 'verified'
          ? t('overview.status.verified')
          : res.status === 'tamper_alert'
          ? t('overview.status.tamper_alert')
          : t('overview.status.unverified')
      );
      await onRefresh();
    } catch (err) {
      setStatusMsg(err.message);
    } finally {
      setVerifying(false);
    }
  }

  const integrityColor =
    c.lastIntegrityStatus === 'verified'
      ? 'text-[#4CAF50] border-[#4CAF50]/40 bg-[#4CAF50]/10'
      : c.lastIntegrityStatus === 'tamper_alert'
      ? 'text-[#FF5252] border-[#FF5252]/40 bg-[#FF5252]/10'
      : 'text-[#A3A3A3] border-[#2A2A2A] bg-[#0A0A0A]';

  return (
    <div className="space-y-6">
      <div className="surface-card flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-xl font-bold text-[#F5F5F5]">{t('overview.title')}</h2>
          <p className="text-xs text-[#A3A3A3] mt-1">
            {t('overview.integrityLabel')}:{' '}
            {c.lastIntegrityCheckAt ? new Date(c.lastIntegrityCheckAt).toLocaleString() : '—'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold ${integrityColor}`}
          >
            {c.lastIntegrityStatus === 'tamper_alert' ? (
              <AlertTriangle className="w-4 h-4" aria-hidden="true" />
            ) : (
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{t(`overview.status.${c.lastIntegrityStatus || 'unverified'}`)}</span>
          </span>

          <button
            type="button"
            onClick={handleVerifyAll}
            disabled={verifying}
            className="inline-flex items-center gap-2 rounded-xl border border-[#FFB020]/50 bg-[#FFB020]/10 px-4 py-2 text-sm font-semibold text-[#FFB020] hover:bg-[#FFB020]/20 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${verifying ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{verifying ? t('overview.verifying') : t('overview.verifyAll')}</span>
          </button>
        </div>
      </div>

      {statusMsg && (
        <div aria-live="polite" className="text-xs text-[#FFB020] px-1">
          {statusMsg}
        </div>
      )}

      {/* Key Counts */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: t('overview.counts.incidents'), value: counts.incidents },
          { label: t('overview.counts.evidence'), value: counts.evidence },
          { label: t('overview.counts.verified'), value: counts.verifiedEvidence },
          { label: t('overview.counts.events'), value: counts.events }
        ].map((item, idx) => (
          <div key={idx} className="surface-card">
            <div className="text-xs text-[#A3A3A3]">{item.label}</div>
            <div className="font-heading text-3xl font-bold text-[#FFB020] mt-2">{item.value}</div>
          </div>
        ))}
      </div>

      {/* Progress Checklist */}
      <div className="surface-card space-y-4">
        <h3 className="font-heading text-lg font-bold text-[#F5F5F5]">
          {t('overview.checklistTitle')}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {Object.entries(checklist || {}).map(([key, done]) => (
            <div
              key={key}
              className="flex items-center gap-3 rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-4 py-3 text-sm"
            >
              {done ? (
                <CheckCircle2 className="w-4 h-4 text-[#4CAF50] shrink-0" aria-hidden="true" />
              ) : (
                <Circle className="w-4 h-4 text-[#A3A3A3] shrink-0" aria-hidden="true" />
              )}
              <span className={done ? 'text-[#F5F5F5]' : 'text-[#A3A3A3]'}>
                {t(`overview.checklistItems.${key}`)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
