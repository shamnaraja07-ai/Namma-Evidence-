import React, { useEffect, useState } from 'react';
import { Compass, PhoneCall, ExternalLink, Save, CheckSquare } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { apiRequest } from '../../utils/api';

const DEFAULT_ANSWERS = {
  immediateDanger: false,
  onlineThreatOrBlackmail: true,
  financialFraud: false,
  intimateImageAdult: false,
  intimateImageMinor: false,
  collegeSetting: false
};

export default function NextStepsTab({ onDataChanged }) {
  const { t } = useI18n();
  const [answers, setAnswers] = useState(DEFAULT_ANSWERS);
  const [acknowledgementNo, setAcknowledgementNo] = useState('');
  const [complaintDate, setComplaintDate] = useState('');
  const [checklist, setChecklist] = useState({
    savedScreenshots: false,
    recordedHashes: false,
    filedCybercrime: false,
    contactedIcc: false
  });
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest('/api/next-steps')
      .then((res) => {
        if (res.answers) setAnswers({ ...DEFAULT_ANSWERS, ...res.answers });
        if (res.acknowledgementNo) setAcknowledgementNo(res.acknowledgementNo);
        if (res.complaintDate) setComplaintDate(res.complaintDate);
        if (res.checklist) setChecklist((prev) => ({ ...prev, ...res.checklist }));
      })
      .catch((err) => setError(err.message));
  }, []);

  async function handleSave(e) {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    try {
      await apiRequest('/api/next-steps', {
        method: 'PUT',
        body: { answers, acknowledgementNo, complaintDate, checklist }
      });
      setStatusMsg('Next-step guidance and tracker saved.');
      await onDataChanged();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-6">
      <div className="surface-card space-y-4">
        <div>
          <h2 className="font-heading text-xl font-bold text-[#F5F5F5] flex items-center gap-2">
            <Compass className="w-5 h-5 text-[#FFB020]" />
            <span>{t('nextSteps.title')}</span>
          </h2>
          <p className="text-xs text-[#A3A3A3] mt-1">{t('nextSteps.disclaimer')}</p>
        </div>

        <h3 className="text-sm font-semibold text-[#FFB020]">{t('nextSteps.questionsTitle')}</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {Object.keys(DEFAULT_ANSWERS).map((key) => (
            <label
              key={key}
              className="flex items-start gap-3 rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] p-3.5 cursor-pointer hover:border-[#FFB020]/60"
            >
              <input
                type="checkbox"
                checked={Boolean(answers[key])}
                onChange={(e) => setAnswers({ ...answers, [key]: e.target.checked })}
                className="mt-1 h-4 w-4 accent-[#FFB020]"
              />
              <span className="text-sm text-[#F5F5F5]">{t(`nextSteps.questions.${key}`)}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Dynamic Action Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {answers.immediateDanger && (
          <div className="surface-card border-[#FF5252]/60 space-y-2">
            <div className="flex items-center gap-2 text-[#FF5252] font-heading font-bold">
              <PhoneCall className="w-5 h-5" />
              <span>Immediate Danger — Call 112 or 181</span>
            </div>
            <p className="text-sm text-[#A3A3A3]">
              Move to a safe place and contact a trusted person. Call <strong>112</strong> (National Emergency) or{' '}
              <strong>181</strong> (Women Helpline).
            </p>
          </div>
        )}

        {answers.onlineThreatOrBlackmail && (
          <div className="surface-card space-y-2">
            <div className="font-heading font-bold text-[#FFB020] flex items-center justify-between">
              <span>National Cyber Crime Portal (cybercrime.gov.in)</span>
              <a
                href="https://cybercrime.gov.in"
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs inline-flex items-center gap-1 underline"
              >
                Open <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <p className="text-xs text-[#A3A3A3]">Checklist of what to prepare before filing manually:</p>
            <ul className="text-xs text-[#F5F5F5] list-disc pl-4 space-y-1">
              <li>Bilingual Complaint PDF & incident timeline</li>
              <li>Original screenshots / chat exports & SHA-256 hashes</li>
              <li>Profile URLs, @usernames, phone numbers, dates/times</li>
            </ul>
          </div>
        )}

        {answers.financialFraud && (
          <div className="surface-card space-y-2">
            <div className="font-heading font-bold text-[#FFB020]">
              Financial Cyber Fraud Helpline — Call 1930
            </div>
            <p className="text-sm text-[#A3A3A3]">
              Report UPI / bank extortion demands or transfers immediately by calling <strong>1930</strong> with transaction IDs and timestamps.
            </p>
          </div>
        )}

        {answers.intimateImageAdult && (
          <div className="surface-card space-y-2">
            <div className="font-heading font-bold text-[#FFB020] flex items-center justify-between">
              <span>StopNCII.org (Adult Non-Consensual Images)</span>
              <a
                href="https://stopncii.org"
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs inline-flex items-center gap-1 underline"
              >
                Visit <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <p className="text-sm text-[#A3A3A3]">
              Generates a hash locally on your device to help participating platforms block non-consensual intimate images without uploading the image itself.
            </p>
          </div>
        )}

        {answers.intimateImageMinor && (
          <div className="surface-card space-y-2">
            <div className="font-heading font-bold text-[#FFB020] flex items-center justify-between">
              <span>Take It Down (NCMEC — Under 18)</span>
              <a
                href="https://takeitdown.ncmec.org"
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs inline-flex items-center gap-1 underline"
              >
                Visit <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <p className="text-sm text-[#A3A3A3]">
              Free service helping remove or stop the online sharing of nude or sexually explicit images of minors under 18.
            </p>
          </div>
        )}

        {answers.collegeSetting && (
          <div className="surface-card space-y-2">
            <div className="font-heading font-bold text-[#FFB020]">
              College Internal Complaints Committee (ICC)
            </div>
            <p className="text-sm text-[#A3A3A3]">
              If harassment involves a classmate, senior, staff member, or hostel, you may submit a confidential written complaint with your timeline and evidence hash list to the college ICC.
            </p>
          </div>
        )}
      </div>

      {/* Tracker Form */}
      <form onSubmit={handleSave} className="surface-card space-y-4">
        <h3 className="font-heading text-lg font-bold text-[#F5F5F5] flex items-center gap-2">
          <CheckSquare className="w-5 h-5 text-[#FFB020]" />
          <span>{t('nextSteps.trackingTitle')}</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="ackNo" className="block text-xs font-medium text-[#A3A3A3] mb-1">
              {t('nextSteps.ackLabel')}
            </label>
            <input
              id="ackNo"
              type="text"
              value={acknowledgementNo}
              onChange={(e) => setAcknowledgementNo(e.target.value)}
              placeholder="e.g. 32911260012345"
              className="input-dark text-sm py-2"
            />
          </div>
          <div>
            <label htmlFor="filedDate" className="block text-xs font-medium text-[#A3A3A3] mb-1">
              {t('nextSteps.dateLabel')}
            </label>
            <input
              id="filedDate"
              type="date"
              value={complaintDate}
              onChange={(e) => setComplaintDate(e.target.value)}
              className="input-dark text-sm py-2"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
          {[
            ['savedScreenshots', 'Saved original screenshots / chat exports'],
            ['recordedHashes', 'Recorded SHA-256 hashes & Section 63 Part A'],
            ['filedCybercrime', 'Submitted complaint on cybercrime.gov.in / Police'],
            ['contactedIcc', 'Notified ICC / trusted counsellor (if applicable)']
          ].map(([k, lbl]) => (
            <label key={k} className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(checklist[k])}
                onChange={(e) => setChecklist({ ...checklist, [k]: e.target.checked })}
                className="h-4 w-4 accent-[#FFB020]"
              />
              <span className="text-[#F5F5F5]">{lbl}</span>
            </label>
          ))}
        </div>

        {error && <div className="text-sm text-[#FF5252]">{error}</div>}
        {statusMsg && <div aria-live="polite" className="text-sm text-[#FFB020]">{statusMsg}</div>}

        <button type="submit" className="amber-btn inline-flex items-center gap-2">
          <Save className="w-4 h-4" />
          <span>{t('nextSteps.saveTrackerBtn')}</span>
        </button>
      </form>
    </div>
  );
}
