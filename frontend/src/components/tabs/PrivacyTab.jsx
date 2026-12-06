import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Archive, Shield, Trash2, Clock } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { apiRequest, clearSession, triggerBlobDownload } from '../../utils/api';

export default function PrivacyTab({ overview, onRefresh }) {
  const { t } = useI18n();
  const navigate = useNavigate();

  const caseInfo = overview?.case;
  const consent = overview?.consentRecord;

  const [retentionDays, setRetentionDays] = useState(
    caseInfo?.retentionDays ? String(caseInfo.retentionDays) : ''
  );
  const [confirmCode, setConfirmCode] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);

  async function handleExportZip() {
    setExporting(true);
    setError('');
    try {
      const blob = await apiRequest('/api/case/export.zip');
      triggerBlobDownload(blob, `${caseInfo?.caseCode || 'case'}-bundle.zip`);
    } catch (err) {
      setError(err.message);
    } finally {
      setExporting(false);
    }
  }

  async function handleUpdateRetention(e) {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    try {
      await apiRequest('/api/case/retention', {
        method: 'PATCH',
        body: { retentionDays: retentionDays ? Number(retentionDays) : null }
      });
      setStatusMsg('Retention policy updated.');
      await onRefresh();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteCase(e) {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/api/case', {
        method: 'DELETE',
        body: { confirmCaseCode: confirmCode.trim().toUpperCase() }
      });
      clearSession();
      navigate('/');
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-6">
      {/* Export ZIP */}
      <div className="surface-card space-y-3">
        <h2 className="font-heading text-xl font-bold text-[#F5F5F5] flex items-center gap-2">
          <Archive className="w-5 h-5 text-[#FFB020]" />
          <span>{t('privacy.exportTitle')}</span>
        </h2>
        <p className="text-sm text-[#A3A3A3]">{t('privacy.exportDesc')}</p>
        <button
          type="button"
          onClick={handleExportZip}
          disabled={exporting}
          className="amber-btn inline-flex items-center gap-2"
        >
          <Archive className="w-4 h-4" />
          <span>{exporting ? 'Preparing ZIP...' : t('privacy.exportBtn')}</span>
        </button>
      </div>

      {/* Consent Record */}
      <div className="surface-card space-y-2">
        <h3 className="font-heading text-lg font-bold text-[#F5F5F5] flex items-center gap-2">
          <Shield className="w-5 h-5 text-[#FFB020]" />
          <span>{t('privacy.consentTitle')}</span>
        </h3>
        {consent ? (
          <div className="rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] p-4 text-xs space-y-1 text-[#A3A3A3]">
            <div>
              Version: <span className="text-[#F5F5F5]">{consent.consent_version}</span> • Accepted:{' '}
              <span className="text-[#F5F5F5]">{new Date(consent.accepted_at).toLocaleString()}</span>
            </div>
            <p className="text-[#F5F5F5]">{consent.consent_text_summary}</p>
          </div>
        ) : (
          <p className="text-sm text-[#A3A3A3]">No consent record found.</p>
        )}
      </div>

      {/* Retention Policy */}
      <form onSubmit={handleUpdateRetention} className="surface-card space-y-4">
        <h3 className="font-heading text-lg font-bold text-[#F5F5F5] flex items-center gap-2">
          <Clock className="w-5 h-5 text-[#FFB020]" />
          <span>{t('privacy.retentionTitle')}</span>
        </h3>
        <select
          value={retentionDays}
          onChange={(e) => setRetentionDays(e.target.value)}
          className="input-dark max-w-md"
        >
          <option value="">{t('create.retentionNever')}</option>
          <option value="7">{t('create.retentionDays', { days: 7 })}</option>
          <option value="30">{t('create.retentionDays', { days: 30 })}</option>
          <option value="90">{t('create.retentionDays', { days: 90 })}</option>
          <option value="180">{t('create.retentionDays', { days: 180 })}</option>
        </select>
        {caseInfo?.expiresAt && (
          <p className="text-xs text-[#FFB020]">
            Scheduled auto-delete: {new Date(caseInfo.expiresAt).toLocaleString()}
          </p>
        )}
        {statusMsg && <div className="text-xs text-[#FFB020]">{statusMsg}</div>}
        <div>
          <button type="submit" className="amber-btn py-2.5 text-sm">
            {t('privacy.saveRetentionBtn')}
          </button>
        </div>
      </form>

      {/* Permanent Delete */}
      <form onSubmit={handleDeleteCase} className="surface-card border-[#FF5252]/40 space-y-4">
        <h3 className="font-heading text-lg font-bold text-[#FF5252] flex items-center gap-2">
          <Trash2 className="w-5 h-5" />
          <span>{t('privacy.deleteTitle')}</span>
        </h3>
        <p className="text-sm text-[#A3A3A3]">{t('privacy.deleteWarning')}</p>
        <input
          type="text"
          value={confirmCode}
          onChange={(e) => setConfirmCode(e.target.value)}
          placeholder={t('privacy.deleteConfirmPlaceholder')}
          className="input-dark max-w-sm font-mono uppercase"
          required
        />
        {error && <div role="alert" className="text-sm text-[#FF5252]">{error}</div>}
        <div>
          <button
            type="submit"
            disabled={confirmCode.trim().toUpperCase() !== caseInfo?.caseCode}
            className="rounded-xl bg-[#FF5252] text-[#0A0A0A] font-semibold px-5 py-2.5 text-sm disabled:opacity-40"
          >
            {t('privacy.deleteBtn')}
          </button>
        </div>
      </form>
    </div>
  );
}
