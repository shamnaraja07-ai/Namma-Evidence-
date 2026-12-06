import React, { useEffect, useState } from 'react';
import { FileCheck, AlertTriangle, Download, Save, Info } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { apiRequest, triggerBlobDownload } from '../../utils/api';

export default function CertificateTab({ caseCode, onDataChanged }) {
  const { t } = useI18n();
  const [form, setForm] = useState({
    partyName: '',
    partyRole: '',
    partyAddress: '',
    deviceDetails: '',
    sourceDetails: '',
    captureDateTime: '',
    hashAlgorithm: 'SHA-256',
    hashValue: '',
    declarationText: ''
  });
  const [evidenceList, setEvidenceList] = useState([]);
  const [missingFields, setMissingFields] = useState([]);
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');

  async function loadPrefill() {
    try {
      const res = await apiRequest('/api/documents/section63/prefill');
      setForm(res.partA);
      setEvidenceList(res.evidenceList || []);
      setMissingFields(res.missingFields || []);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadPrefill();
  }, []);

  function computeMissing(next) {
    const missing = [];
    if (!next.partyName?.trim()) missing.push('partyName');
    if (!next.deviceDetails?.trim()) missing.push('deviceDetails');
    if (!next.sourceDetails?.trim()) missing.push('sourceDetails');
    if (!next.captureDateTime?.trim()) missing.push('captureDateTime');
    if (!next.hashValue?.trim()) missing.push('hashValue');
    setMissingFields(missing);
  }

  function handleSelectEvidence(e) {
    const ev = evidenceList.find((x) => x.id === e.target.value);
    if (!ev) return;
    const next = {
      ...form,
      hashValue: ev.sha256_hash,
      captureDateTime: ev.seen_at || form.captureDateTime,
      sourceDetails: [ev.platform, ev.sender_username, ev.source_url].filter(Boolean).join(' | ') || form.sourceDetails
    };
    setForm(next);
    computeMissing(next);
  }

  async function handleSave(e) {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    try {
      await apiRequest('/api/documents/section63', { method: 'PUT', body: form });
      computeMissing(form);
      setStatusMsg('Section 63 Part A draft saved.');
      await onDataChanged();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleExportPdf() {
    setError('');
    try {
      const blob = await apiRequest('/api/documents/section63/pdf');
      triggerBlobDownload(blob, `${caseCode || 'namma-evidence'}-section63-part-a-DRAFT.pdf`);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-6">
      <div className="surface-card space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-heading text-xl font-bold text-[#F5F5F5] flex items-center gap-2">
              <FileCheck className="w-5 h-5 text-[#FFB020]" />
              <span>{t('certificate.title')}</span>
            </h2>
            <p className="text-xs text-[#FFB020] mt-1">{t('certificate.legalNote')}</p>
          </div>

          <button type="button" onClick={handleExportPdf} className="amber-btn py-2.5 text-xs inline-flex items-center gap-2">
            <Download className="w-4 h-4" />
            <span>{t('certificate.exportPdfBtn')}</span>
          </button>
        </div>

        {/* Missing Fields Warning */}
        {missingFields.length > 0 && (
          <div className="rounded-xl border border-[#FFB020]/50 bg-[#FFB020]/10 p-4 text-xs text-[#FFB020] flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <strong>{t('certificate.missingWarning')}</strong>{' '}
              <span>{missingFields.join(', ')}</span>
            </div>
          </div>
        )}

        {evidenceList.length > 0 && (
          <div>
            <label htmlFor="s63EvSelect" className="block text-xs font-medium text-[#A3A3A3] mb-1">
              {t('certificate.selectEvidence')}
            </label>
            <select id="s63EvSelect" onChange={handleSelectEvidence} defaultValue="" className="input-dark text-sm py-2">
              <option value="" disabled>
                -- Choose evidence file --
              </option>
              {evidenceList.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.original_filename} ({ev.sha256_hash.slice(0, 12)}…)
                </option>
              ))}
            </select>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="partyName" className="block text-xs font-medium text-[#A3A3A3] mb-1">
                Party / Declarant Name *
              </label>
              <input
                id="partyName"
                type="text"
                value={form.partyName}
                onChange={(e) => setForm({ ...form, partyName: e.target.value })}
                className="input-dark text-sm py-2"
              />
            </div>

            <div>
              <label htmlFor="partyRole" className="block text-xs font-medium text-[#A3A3A3] mb-1">
                Relationship to Device / Record
              </label>
              <input
                id="partyRole"
                type="text"
                value={form.partyRole}
                onChange={(e) => setForm({ ...form, partyRole: e.target.value })}
                className="input-dark text-sm py-2"
              />
            </div>

            <div>
              <label htmlFor="deviceDetails" className="block text-xs font-medium text-[#A3A3A3] mb-1">
                Device Make, Model & OS *
              </label>
              <input
                id="deviceDetails"
                type="text"
                value={form.deviceDetails}
                onChange={(e) => setForm({ ...form, deviceDetails: e.target.value })}
                placeholder="e.g. Android 14 Smartphone / Windows 11 PC"
                className="input-dark text-sm py-2"
              />
            </div>

            <div>
              <label htmlFor="sourceDetails" className="block text-xs font-medium text-[#A3A3A3] mb-1">
                Source Platform / Account / URL *
              </label>
              <input
                id="sourceDetails"
                type="text"
                value={form.sourceDetails}
                onChange={(e) => setForm({ ...form, sourceDetails: e.target.value })}
                className="input-dark text-sm py-2"
              />
            </div>

            <div>
              <label htmlFor="captureDt" className="block text-xs font-medium text-[#A3A3A3] mb-1">
                Capture Date & Time *
              </label>
              <input
                id="captureDt"
                type="text"
                value={form.captureDateTime}
                onChange={(e) => setForm({ ...form, captureDateTime: e.target.value })}
                className="input-dark text-sm py-2"
              />
            </div>

            <div>
              <label htmlFor="hashAlg" className="block text-xs font-medium text-[#A3A3A3] mb-1">
                Hash Algorithm
              </label>
              <input
                id="hashAlg"
                type="text"
                value="SHA-256"
                readOnly
                className="input-dark text-sm py-2 opacity-80"
              />
            </div>
          </div>

          <div>
            <label htmlFor="hashVal" className="block text-xs font-medium text-[#A3A3A3] mb-1">
              Hash Value (SHA-256) *
            </label>
            <input
              id="hashVal"
              type="text"
              value={form.hashValue}
              onChange={(e) => setForm({ ...form, hashValue: e.target.value })}
              className="input-dark text-xs font-mono py-2"
            />
          </div>

          <div>
            <label htmlFor="declText" className="block text-xs font-medium text-[#A3A3A3] mb-1">
              Part A Statement Text
            </label>
            <textarea
              id="declText"
              rows={3}
              value={form.declarationText}
              onChange={(e) => setForm({ ...form, declarationText: e.target.value })}
              className="input-dark text-sm py-2"
            />
          </div>

          {error && <div role="alert" className="text-sm text-[#FF5252]">{error}</div>}
          {statusMsg && <div aria-live="polite" className="text-sm text-[#FFB020]">{statusMsg}</div>}

          <button type="submit" className="amber-btn inline-flex items-center gap-2">
            <Save className="w-4 h-4" />
            <span>{t('certificate.saveBtn')}</span>
          </button>
        </form>
      </div>

      {/* Part B Notice (Never generated) */}
      <div className="surface-card border-[#2A2A2A] flex items-start gap-3">
        <Info className="w-5 h-5 text-[#FFB020] shrink-0 mt-0.5" />
        <div className="space-y-1 text-sm">
          <div className="font-heading font-semibold text-[#F5F5F5]">
            Part B — Expert Certification (Not Generated)
          </div>
          <p className="text-[#A3A3A3]">{t('certificate.partBNote')}</p>
        </div>
      </div>
    </div>
  );
}
