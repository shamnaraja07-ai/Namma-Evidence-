import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldAlert, Copy, Download, Check, Eye, EyeOff, ArrowRight } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { apiRequest, saveSession, triggerBlobDownload } from '../utils/api';
import { evaluatePassphraseStrength } from '../utils/cryptoClient';

export default function CreateCasePage() {
  const { lang, t } = useI18n();
  const navigate = useNavigate();

  const [consentAccepted, setConsentAccepted] = useState(false);
  const [passphrase, setPassphrase] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [retentionDays, setRetentionDays] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [createdData, setCreatedData] = useState(null);
  const [copied, setCopied] = useState(false);

  const consentPoints = t('create.consentPoints') || [];
  const strength = evaluatePassphraseStrength(passphrase);

  const strengthColors = {
    weak: 'bg-[#FF5252] w-1/4',
    fair: 'bg-[#FFB020]/70 w-2/4',
    good: 'bg-[#FFB020] w-3/4',
    strong: 'bg-[#4CAF50] w-full'
  };

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!consentAccepted) {
      setError('Please accept the privacy consent first.');
      return;
    }
    if (passphrase.length < 10) {
      setError('Passphrase must be at least 10 characters.');
      return;
    }
    if (passphrase !== confirmPass) {
      setError('Passphrases do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest('/api/cases', {
        method: 'POST',
        body: {
          passphrase,
          consentAccepted: true,
          consentVersion: 'v1.0',
          language: lang,
          retentionDays: retentionDays ? Number(retentionDays) : null
        }
      });
      saveSession({ token: res.token, caseId: res.caseId, caseCode: res.caseCode, isDemo: false });
      setCreatedData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function buildCredentialText() {
    if (!createdData) return '';
    return [
      'NAMMA EVIDENCE (நம்ம ஆதாரம்) — PRIVATE CASE CREDENTIALS',
      `Case ID: ${createdData.caseCode}`,
      `One-Time Recovery Code: ${createdData.recoveryCode}`,
      `Passphrase: ${passphrase}`,
      '',
      `WARNING: ${createdData.warning}`
    ].join('\n');
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(buildCredentialText());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (_) {
      // ignore clipboard errors
    }
  }

  function handleDownloadTxt() {
    const blob = new Blob([buildCredentialText()], { type: 'text/plain;charset=utf-8' });
    triggerBlobDownload(blob, `${createdData.caseCode}-credentials.txt`);
  }

  if (createdData) {
    return (
      <div className="max-w-2xl mx-auto surface-card space-y-6">
        <div className="flex items-start gap-3">
          <ShieldAlert className="w-6 h-6 text-[#FFB020] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h1 className="font-heading text-2xl font-bold text-[#F5F5F5]">
              {t('create.createdTitle')}
            </h1>
            <p className="text-sm text-[#FF5252] font-medium mt-1">
              {t('create.createdWarning')}
            </p>
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] p-5">
          <div>
            <div className="text-xs text-[#A3A3A3]">{t('create.caseIdLabel')}</div>
            <div className="font-heading text-2xl font-bold text-[#FFB020] tracking-wider">
              {createdData.caseCode}
            </div>
          </div>
          <div className="pt-2 border-t border-[#2A2A2A]">
            <div className="text-xs text-[#A3A3A3]">{t('create.recoveryCodeLabel')}</div>
            <div className="font-mono text-lg font-semibold text-[#F5F5F5] tracking-wider">
              {createdData.recoveryCode}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-2 rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-4 py-2.5 text-sm font-medium text-[#F5F5F5] hover:border-[#FFB020]"
          >
            {copied ? <Check className="w-4 h-4 text-[#4CAF50]" /> : <Copy className="w-4 h-4 text-[#FFB020]" />}
            <span>{copied ? t('create.copied') : t('create.copyAll')}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadTxt}
            className="inline-flex items-center gap-2 rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-4 py-2.5 text-sm font-medium text-[#F5F5F5] hover:border-[#FFB020]"
          >
            <Download className="w-4 h-4 text-[#FFB020]" />
            <span>{t('create.downloadTxt')}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => navigate('/case')}
          className="amber-btn w-full inline-flex items-center justify-center gap-2"
        >
          <span>{t('create.enterDashboard')}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto surface-card space-y-6">
      <div>
        <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[#F5F5F5]">
          {t('create.title')}
        </h1>
        <p className="text-sm text-[#A3A3A3] mt-1">{t('create.subtitle')}</p>
      </div>

      <div className="rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] p-5 space-y-3">
        <h2 className="font-heading text-base font-semibold text-[#FFB020]">
          {t('create.consentHeading')}
        </h2>
        <ul className="space-y-2 text-sm text-[#A3A3A3] list-disc pl-5">
          {consentPoints.map((pt, idx) => (
            <li key={idx}>{pt}</li>
          ))}
        </ul>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <label className="flex items-start gap-3 cursor-pointer rounded-xl border border-[#2A2A2A] p-4 hover:border-[#FFB020]/60">
          <input
            type="checkbox"
            checked={consentAccepted}
            onChange={(e) => setConsentAccepted(e.target.checked)}
            className="mt-1 h-4 w-4 accent-[#FFB020]"
            required
          />
          <span className="text-sm text-[#F5F5F5]">{t('create.consentCheckbox')}</span>
        </label>

        <div>
          <label htmlFor="passphrase" className="block text-sm font-medium text-[#F5F5F5] mb-1.5">
            {t('create.passphraseLabel')}
          </label>
          <div className="relative">
            <input
              id="passphrase"
              type={showPass ? 'text' : 'password'}
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              minLength={10}
              required
              autoComplete="new-password"
              className="input-dark pr-12"
            />
            <button
              type="button"
              onClick={() => setShowPass((v) => !v)}
              aria-label={showPass ? 'Hide passphrase' : 'Show passphrase'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#A3A3A3] hover:text-[#F5F5F5]"
            >
              {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          {passphrase && (
            <div className="mt-2 space-y-1">
              <div className="h-1.5 w-full rounded-full bg-[#2A2A2A] overflow-hidden">
                <div className={`h-full transition-all ${strengthColors[strength.key]}`} />
              </div>
              <div className="text-xs text-[#A3A3A3]">{t(`create.strength.${strength.key}`)}</div>
            </div>
          )}
        </div>

        <div>
          <label htmlFor="confirmPass" className="block text-sm font-medium text-[#F5F5F5] mb-1.5">
            {t('create.confirmPassphraseLabel')}
          </label>
          <input
            id="confirmPass"
            type={showPass ? 'text' : 'password'}
            value={confirmPass}
            onChange={(e) => setConfirmPass(e.target.value)}
            minLength={10}
            required
            autoComplete="new-password"
            className="input-dark"
          />
        </div>

        <div>
          <label htmlFor="retentionDays" className="block text-sm font-medium text-[#F5F5F5] mb-1.5">
            {t('create.retentionLabel')}
          </label>
          <select
            id="retentionDays"
            value={retentionDays}
            onChange={(e) => setRetentionDays(e.target.value)}
            className="input-dark"
          >
            <option value="">{t('create.retentionNever')}</option>
            <option value="30">{t('create.retentionDays', { days: 30 })}</option>
            <option value="90">{t('create.retentionDays', { days: 90 })}</option>
            <option value="180">{t('create.retentionDays', { days: 180 })}</option>
          </select>
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-[#FF5252]/50 bg-[#FF5252]/10 p-3 text-sm text-[#FF5252]">
            {error}
          </div>
        )}

        <button type="submit" disabled={loading} className="amber-btn w-full">
          {loading ? t('create.creating') : t('create.submit')}
        </button>
      </form>
    </div>
  );
}
