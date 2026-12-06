import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, RefreshCw } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { apiRequest, saveSession } from '../utils/api';

export default function LoginPage() {
  const { t } = useI18n();
  const navigate = useNavigate();

  const [recoveryMode, setRecoveryMode] = useState(false);
  const [caseCode, setCaseCode] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [newPassphrase, setNewPassphrase] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleLogin(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: { caseCode: caseCode.trim().toUpperCase(), passphrase }
      });
      saveSession(res);
      navigate('/case');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleRecover(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest('/api/auth/recover', {
        method: 'POST',
        body: {
          caseCode: caseCode.trim().toUpperCase(),
          recoveryCode: recoveryCode.trim().toUpperCase(),
          newPassphrase
        }
      });
      saveSession(res);
      navigate('/case');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-lg mx-auto surface-card space-y-6">
      <div className="flex items-center gap-3">
        <KeyRound className="w-6 h-6 text-[#FFB020]" aria-hidden="true" />
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#F5F5F5]">{t('login.title')}</h1>
          <p className="text-sm text-[#A3A3A3]">{t('login.subtitle')}</p>
        </div>
      </div>

      {!recoveryMode ? (
        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label htmlFor="caseCode" className="block text-sm font-medium text-[#F5F5F5] mb-1.5">
              {t('login.caseIdLabel')}
            </label>
            <input
              id="caseCode"
              type="text"
              value={caseCode}
              onChange={(e) => setCaseCode(e.target.value)}
              placeholder="NE-7K4P-92QX"
              required
              className="input-dark uppercase font-mono"
            />
          </div>

          <div>
            <label htmlFor="loginPassphrase" className="block text-sm font-medium text-[#F5F5F5] mb-1.5">
              {t('login.passphraseLabel')}
            </label>
            <input
              id="loginPassphrase"
              type="password"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              required
              autoComplete="current-password"
              className="input-dark"
            />
          </div>

          {error && (
            <div role="alert" className="rounded-xl border border-[#FF5252]/50 bg-[#FF5252]/10 p-3 text-sm text-[#FF5252]">
              {error}
            </div>
          )}

          <button type="submit" disabled={loading} className="amber-btn w-full">
            {loading ? t('login.unlocking') : t('login.submit')}
          </button>

          <button
            type="button"
            onClick={() => {
              setRecoveryMode(true);
              setError('');
            }}
            className="text-xs text-[#FFB020] hover:underline flex items-center gap-1.5 pt-2"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t('login.useRecovery')}</span>
          </button>
        </form>
      ) : (
        <form onSubmit={handleRecover} className="space-y-4">
          <div>
            <label htmlFor="recCaseCode" className="block text-sm font-medium text-[#F5F5F5] mb-1.5">
              {t('login.caseIdLabel')}
            </label>
            <input
              id="recCaseCode"
              type="text"
              value={caseCode}
              onChange={(e) => setCaseCode(e.target.value)}
              required
              className="input-dark uppercase font-mono"
            />
          </div>

          <div>
            <label htmlFor="recoveryCode" className="block text-sm font-medium text-[#F5F5F5] mb-1.5">
              {t('login.recoveryCodeLabel')}
            </label>
            <input
              id="recoveryCode"
              type="text"
              value={recoveryCode}
              onChange={(e) => setRecoveryCode(e.target.value)}
              placeholder="NR-XXXX-XXXX-XXXX"
              required
              className="input-dark uppercase font-mono"
            />
          </div>

          <div>
            <label htmlFor="newPass" className="block text-sm font-medium text-[#F5F5F5] mb-1.5">
              {t('login.newPassphraseLabel')}
            </label>
            <input
              id="newPass"
              type="password"
              value={newPassphrase}
              onChange={(e) => setNewPassphrase(e.target.value)}
              minLength={10}
              required
              className="input-dark"
            />
          </div>

          {error && (
            <div role="alert" className="rounded-xl border border-[#FF5252]/50 bg-[#FF5252]/10 p-3 text-sm text-[#FF5252]">
              {error}
            </div>
          )}

          <button type="submit" disabled={loading} className="amber-btn w-full">
            {loading ? '...' : t('login.recoverSubmit')}
          </button>

          <button
            type="button"
            onClick={() => {
              setRecoveryMode(false);
              setError('');
            }}
            className="text-xs text-[#A3A3A3] hover:text-[#F5F5F5]"
          >
            {t('login.backToPassphrase')}
          </button>
        </form>
      )}
    </div>
  );
}
