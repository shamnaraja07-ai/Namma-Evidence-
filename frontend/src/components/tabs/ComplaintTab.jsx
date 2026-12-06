import React, { useEffect, useState } from 'react';
import { FileText, Download, Save, RefreshCw } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { apiRequest, triggerBlobDownload } from '../../utils/api';

const EMPTY_SECTIONS = {
  recipient: 'Cyber Crime Police Station / cybercrime.gov.in',
  complainantName: '',
  complainantCity: '',
  subjectTa: '',
  subjectEn: '',
  whatHappenedTa: '',
  whatHappenedEn: '',
  whenAndWhereTa: '',
  whenAndWhereEn: '',
  accusedDetailsTa: '',
  accusedDetailsEn: '',
  evidenceListTa: '',
  evidenceListEn: '',
  impactTa: '',
  impactEn: '',
  requestedActionTa: '',
  requestedActionEn: ''
};

export default function ComplaintTab({ caseCode, onDataChanged }) {
  const { t } = useI18n();
  const [sections, setSections] = useState(EMPTY_SECTIONS);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest('/api/documents')
      .then((res) => {
        const saved = res.documents?.complaint_draft?.content?.sections;
        if (saved) setSections((prev) => ({ ...prev, ...saved }));
      })
      .catch((err) => setError(err.message));
  }, []);

  async function handleGenerate() {
    setLoading(true);
    setError('');
    setStatusMsg('');
    try {
      const res = await apiRequest('/api/documents/complaint/generate', {
        method: 'POST',
        body: {
          complainantInfo: {
            name: sections.complainantName,
            city: sections.complainantCity,
            policeStation: sections.recipient
          }
        }
      });
      setSections((prev) => ({ ...prev, ...res.draft.sections }));
      setStatusMsg('Bilingual draft generated from saved case data.');
      await onDataChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleSave(e) {
    e.preventDefault();
    setLoading(true);
    setError('');
    setStatusMsg('');
    try {
      await apiRequest('/api/documents/complaint', {
        method: 'PUT',
        body: { sections }
      });
      setStatusMsg('Complaint draft edits saved.');
      await onDataChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleExportPdf() {
    setError('');
    try {
      const blob = await apiRequest('/api/documents/complaint/pdf');
      triggerBlobDownload(blob, `${caseCode || 'namma-evidence'}-complaint-draft.pdf`);
    } catch (err) {
      setError(err.message);
    }
  }

  const field = (key, label, rows = 3) => (
    <div key={key}>
      <label htmlFor={`comp-${key}`} className="block text-xs font-medium text-[#A3A3A3] mb-1">
        {label}
      </label>
      {rows === 1 ? (
        <input
          id={`comp-${key}`}
          type="text"
          value={sections[key] || ''}
          onChange={(e) => setSections({ ...sections, [key]: e.target.value })}
          className="input-dark text-sm py-2"
        />
      ) : (
        <textarea
          id={`comp-${key}`}
          rows={rows}
          value={sections[key] || ''}
          onChange={(e) => setSections({ ...sections, [key]: e.target.value })}
          className="input-dark text-sm py-2"
        />
      )}
    </div>
  );

  return (
    <div className="surface-card space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-heading text-xl font-bold text-[#F5F5F5] flex items-center gap-2">
            <FileText className="w-5 h-5 text-[#FFB020]" />
            <span>{t('complaint.title')}</span>
          </h2>
          <p className="text-sm text-[#A3A3A3] mt-1">{t('complaint.subtitle')}</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleGenerate}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-[#FFB020]/50 bg-[#FFB020]/10 px-4 py-2.5 text-xs font-semibold text-[#FFB020] hover:bg-[#FFB020]/20"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>{t('complaint.generateBtn')}</span>
          </button>

          <button type="button" onClick={handleExportPdf} className="amber-btn py-2.5 text-xs inline-flex items-center gap-2">
            <Download className="w-4 h-4" />
            <span>{t('complaint.exportPdfBtn')}</span>
          </button>
        </div>
      </div>

      {error && <div role="alert" className="text-sm text-[#FF5252]">{error}</div>}
      {statusMsg && <div aria-live="polite" className="text-sm text-[#FFB020]">{statusMsg}</div>}

      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {field('complainantName', t('complaint.complainantName'), 1)}
          {field('complainantCity', t('complaint.complainantCity'), 1)}
          {field('recipient', t('complaint.recipient'), 1)}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {field('subjectTa', 'Subject (தமிழ்)', 2)}
          {field('subjectEn', 'Subject (English)', 2)}
          {field('whatHappenedTa', 'What Happened (தமிழ்)', 5)}
          {field('whatHappenedEn', 'What Happened (English)', 5)}
          {field('whenAndWhereTa', 'When & Where (தமிழ்)', 2)}
          {field('whenAndWhereEn', 'When & Where (English)', 2)}
          {field('accusedDetailsTa', 'Suspected Account / Person (தமிழ்)', 2)}
          {field('accusedDetailsEn', 'Suspected Account / Person (English)', 2)}
          {field('evidenceListTa', 'Evidence & SHA-256 Hashes (தமிழ்)', 3)}
          {field('evidenceListEn', 'Evidence & SHA-256 Hashes (English)', 3)}
          {field('impactTa', 'Impact (தமிழ்)', 3)}
          {field('impactEn', 'Impact (English)', 3)}
          {field('requestedActionTa', 'Requested Action (தமிழ்)', 4)}
          {field('requestedActionEn', 'Requested Action (English)', 4)}
        </div>

        <button type="submit" disabled={loading} className="amber-btn inline-flex items-center gap-2">
          <Save className="w-4 h-4" />
          <span>{t('complaint.saveBtn')}</span>
        </button>
      </form>
    </div>
  );
}
