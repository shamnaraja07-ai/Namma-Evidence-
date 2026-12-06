import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Sparkles, Check, X, Edit3, AlertCircle } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { apiRequest } from '../../utils/api';

function HighlightedNarrative({ text, indicators }) {
  const ranges = [];
  (indicators || [])
    .filter((i) => i.status !== 'dismissed')
    .forEach((ind) => {
      (ind.triggers || []).forEach((tr) => {
        if (typeof tr.start === 'number' && typeof tr.end === 'number' && tr.end > tr.start) {
          ranges.push({ start: tr.start, end: tr.end, category: ind.category });
        }
      });
    });

  if (ranges.length === 0) {
    return <p className="text-sm text-[#F5F5F5] whitespace-pre-wrap leading-relaxed">{text}</p>;
  }

  ranges.sort((a, b) => a.start - b.start);
  const merged = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (!last || r.start >= last.end) {
      merged.push({ ...r });
    } else {
      last.end = Math.max(last.end, r.end);
    }
  }

  const parts = [];
  let cursor = 0;
  merged.forEach((r, idx) => {
    if (r.start > cursor) {
      parts.push(<span key={`t-${idx}`}>{text.slice(cursor, r.start)}</span>);
    }
    parts.push(
      <mark
        key={`m-${idx}`}
        className="bg-[#FFB020]/25 text-[#FFB020] rounded px-1 py-0.5 font-medium"
      >
        {text.slice(r.start, r.end)}
      </mark>
    );
    cursor = r.end;
  });
  if (cursor < text.length) {
    parts.push(<span key="tail">{text.slice(cursor)}</span>);
  }

  return <p className="text-sm text-[#F5F5F5] whitespace-pre-wrap leading-relaxed">{parts}</p>;
}

export default function IncidentTab({ onDataChanged }) {
  const { t } = useI18n();
  const [narrative, setNarrative] = useState('');
  const [incidentType, setIncidentType] = useState('blackmail');
  const [platform, setPlatform] = useState('');
  const [firstSeenDate, setFirstSeenDate] = useState('');
  const [profileOrHandle, setProfileOrHandle] = useState('');

  const [listening, setListening] = useState(false);
  const [speechSupported] = useState(() => {
    if (typeof window === 'undefined') return false;
    return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  });
  const recognitionRef = useRef(null);

  const [previewResult, setPreviewResult] = useState(null);
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [editingIndicator, setEditingIndicator] = useState(null);
  const [editForm, setEditForm] = useState({ category: 'threat', confidence: 'Medium', userNote: '' });
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  async function loadIncidents() {
    try {
      const res = await apiRequest('/api/incidents');
      setIncidents(res.incidents || []);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadIncidents();
  }, []);

  function toggleVoice() {
    if (!speechSupported) return;
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const rec = new SpeechRec();
    rec.lang = 'ta-IN';
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (event) => {
      let transcript = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        transcript += event.results[i][0].transcript + ' ';
      }
      setNarrative((prev) => (prev ? `${prev} ${transcript.trim()}` : transcript.trim()));
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    rec.start();
    setListening(true);
  }

  async function handlePreviewAnalyze() {
    if (!narrative.trim()) return;
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest('/api/analyze', {
        method: 'POST',
        body: { text: narrative, saveIndicators: false }
      });
      setPreviewResult(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveIncident(e) {
    e.preventDefault();
    setLoading(true);
    setError('');
    setStatusMsg('');
    try {
      await apiRequest('/api/incidents', {
        method: 'POST',
        body: {
          narrative,
          incidentType,
          platform,
          firstSeenDate,
          profileOrHandle
        }
      });
      setNarrative('');
      setPreviewResult(null);
      setStatusMsg('Incident saved and screened.');
      await loadIncidents();
      await onDataChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function updateIndicator(id, payload) {
    try {
      await apiRequest(`/api/indicators/${id}`, { method: 'PATCH', body: payload });
      setEditingIndicator(null);
      await loadIncidents();
      await onDataChanged();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-6">
      <div className="surface-card space-y-5">
        <h2 className="font-heading text-xl font-bold text-[#F5F5F5]">{t('incident.title')}</h2>

        <form onSubmit={handleSaveIncident} className="space-y-4">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <label htmlFor="incidentNarrative" className="text-sm font-medium text-[#F5F5F5]">
                {t('incident.narrativeLabel')}
              </label>

              {speechSupported ? (
                <button
                  type="button"
                  onClick={toggleVoice}
                  className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium ${
                    listening
                      ? 'border-[#FF5252] bg-[#FF5252]/15 text-[#FF5252]'
                      : 'border-[#FFB020]/50 bg-[#FFB020]/10 text-[#FFB020]'
                  }`}
                >
                  {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  <span>{listening ? t('incident.voiceStop') : t('incident.voiceStart')}</span>
                </button>
              ) : (
                <span className="text-xs text-[#A3A3A3]">{t('incident.voiceUnsupported')}</span>
              )}
            </div>

            <textarea
              id="incidentNarrative"
              rows={5}
              value={narrative}
              onChange={(e) => setNarrative(e.target.value)}
              placeholder={t('incident.narrativePlaceholder')}
              required
              className="input-dark"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="incidentType" className="block text-sm font-medium text-[#F5F5F5] mb-1.5">
                {t('incident.typeLabel')}
              </label>
              <select
                id="incidentType"
                value={incidentType}
                onChange={(e) => setIncidentType(e.target.value)}
                className="input-dark"
              >
                {Object.entries(t('incident.types')).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="incPlatform" className="block text-sm font-medium text-[#F5F5F5] mb-1.5">
                {t('incident.platformLabel')}
              </label>
              <input
                id="incPlatform"
                type="text"
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
                placeholder="Instagram / WhatsApp / Telegram"
                className="input-dark"
              />
            </div>

            <div>
              <label htmlFor="firstSeen" className="block text-sm font-medium text-[#F5F5F5] mb-1.5">
                {t('incident.firstSeenLabel')}
              </label>
              <input
                id="firstSeen"
                type="date"
                value={firstSeenDate}
                onChange={(e) => setFirstSeenDate(e.target.value)}
                className="input-dark"
              />
            </div>

            <div>
              <label htmlFor="incHandle" className="block text-sm font-medium text-[#F5F5F5] mb-1.5">
                {t('incident.handleLabel')}
              </label>
              <input
                id="incHandle"
                type="text"
                value={profileOrHandle}
                onChange={(e) => setProfileOrHandle(e.target.value)}
                placeholder="@account_name or URL"
                className="input-dark"
              />
            </div>
          </div>

          {error && (
            <div role="alert" className="rounded-xl border border-[#FF5252]/50 bg-[#FF5252]/10 p-3 text-sm text-[#FF5252]">
              {error}
            </div>
          )}
          {statusMsg && (
            <div aria-live="polite" className="rounded-xl border border-[#FFB020]/40 bg-[#FFB020]/10 p-3 text-sm text-[#FFB020]">
              {statusMsg}
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handlePreviewAnalyze}
              disabled={loading || !narrative.trim()}
              className="inline-flex items-center gap-2 rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-4 py-3 text-sm font-semibold text-[#F5F5F5] hover:border-[#FFB020] disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4 text-[#FFB020]" />
              <span>{t('incident.screenOnlyBtn')}</span>
            </button>

            <button type="submit" disabled={loading} className="amber-btn">
              {loading ? t('incident.saving') : t('incident.saveBtn')}
            </button>
          </div>
        </form>

        {/* Live AI Preview */}
        {previewResult && (
          <div className="rounded-xl border border-[#FFB020]/40 bg-[#0A0A0A] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#FFB020] flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4" />
                {t('incident.disclaimer')}
              </span>
              <span className="text-xs text-[#A3A3A3]">
                {t('incident.detectedLang')}: <strong className="text-[#F5F5F5]">{previewResult.detectedLanguage}</strong>
              </span>
            </div>

            <HighlightedNarrative text={narrative} indicators={previewResult.indicators} />

            <div className="flex flex-wrap gap-2">
              {previewResult.indicators.map((ind, idx) => (
                <span
                  key={idx}
                  className="rounded-lg border border-[#2A2A2A] bg-[#141414] px-3 py-1 text-xs text-[#F5F5F5]"
                >
                  <strong className="text-[#FFB020]">{ind.category}</strong> • {ind.confidence}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Saved Incidents */}
      <div className="space-y-4">
        <h3 className="font-heading text-lg font-bold text-[#F5F5F5]">
          {t('incident.savedIncidentsTitle')}
        </h3>

        {incidents.map((inc) => (
          <div key={inc.id} className="surface-card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#A3A3A3]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-lg bg-[#FFB020]/15 text-[#FFB020] px-2.5 py-1 font-semibold">
                  {inc.incident_type}
                </span>
                {inc.platform && <span>{inc.platform}</span>}
                {inc.profile_or_handle && <span className="font-mono text-[#F5F5F5]">{inc.profile_or_handle}</span>}
                {inc.first_seen_date && <span>• {inc.first_seen_date}</span>}
              </div>
              <span>
                {t('incident.detectedLang')}: {inc.detected_language || 'unknown'}
              </span>
            </div>

            <HighlightedNarrative text={inc.narrative} indicators={inc.indicators} />

            {/* Extracted Entities */}
            {(inc.extractedEntities?.urls?.length > 0 ||
              inc.extractedEntities?.usernames?.length > 0 ||
              inc.extractedEntities?.dates?.length > 0) && (
              <div className="rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] p-3 text-xs space-y-1">
                <div className="font-semibold text-[#FFB020]">{t('incident.extractedTitle')}</div>
                {inc.extractedEntities.usernames?.length > 0 && (
                  <div className="text-[#A3A3A3]">
                    Usernames: <span className="text-[#F5F5F5]">{inc.extractedEntities.usernames.join(', ')}</span>
                  </div>
                )}
                {inc.extractedEntities.urls?.length > 0 && (
                  <div className="text-[#A3A3A3] break-all">
                    URLs: <span className="text-[#F5F5F5]">{inc.extractedEntities.urls.join(', ')}</span>
                  </div>
                )}
                {inc.extractedEntities.dates?.length > 0 && (
                  <div className="text-[#A3A3A3]">
                    Dates: <span className="text-[#F5F5F5]">{inc.extractedEntities.dates.join(', ')}</span>
                  </div>
                )}
              </div>
            )}

            {/* Indicators */}
            {inc.indicators?.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-[#2A2A2A]">
                <div className="text-xs text-[#A3A3A3]">{t('incident.disclaimer')}</div>
                {inc.indicators.map((ind) => (
                  <div
                    key={ind.id}
                    className="rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] p-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-sm">
                        <span className="font-semibold text-[#FFB020]">{ind.category}</span>
                        <span
                          className={`text-xs px-2 py-0.5 rounded ${
                            ind.confidence === 'High'
                              ? 'bg-[#FF5252]/15 text-[#FF5252]'
                              : 'bg-[#2A2A2A] text-[#F5F5F5]'
                          }`}
                        >
                          {ind.confidence}
                        </span>
                        <span className="text-xs text-[#A3A3A3]">[{ind.status}]</span>
                      </div>
                      <p className="text-xs text-[#A3A3A3]">{ind.explanation}</p>
                      {ind.user_note && <p className="text-xs text-[#F5F5F5]">Note: {ind.user_note}</p>}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => updateIndicator(ind.id, { status: 'accepted' })}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#2A2A2A] px-2.5 py-1.5 text-xs hover:border-[#FFB020]"
                      >
                        <Check className="w-3.5 h-3.5 text-[#FFB020]" />
                        {t('incident.accept')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingIndicator(ind.id);
                          setEditForm({
                            category: ind.category,
                            confidence: ind.confidence,
                            userNote: ind.user_note || ''
                          });
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#2A2A2A] px-2.5 py-1.5 text-xs hover:border-[#FFB020]"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-[#A3A3A3]" />
                        {t('incident.edit')}
                      </button>
                      <button
                        type="button"
                        onClick={() => updateIndicator(ind.id, { status: 'dismissed' })}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#2A2A2A] px-2.5 py-1.5 text-xs hover:border-[#FF5252] text-[#A3A3A3]"
                      >
                        <X className="w-3.5 h-3.5" />
                        {t('incident.dismiss')}
                      </button>
                    </div>

                    {editingIndicator === ind.id && (
                      <div className="w-full pt-3 mt-2 border-t border-[#2A2A2A] grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <select
                          value={editForm.category}
                          onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}
                          className="input-dark text-xs py-2"
                        >
                          <option value="threat">threat</option>
                          <option value="blackmail">blackmail</option>
                          <option value="sexual_harassment">sexual_harassment</option>
                          <option value="body_shaming">body_shaming</option>
                          <option value="abuse">abuse</option>
                        </select>
                        <select
                          value={editForm.confidence}
                          onChange={(e) => setEditForm({ ...editForm, confidence: e.target.value })}
                          className="input-dark text-xs py-2"
                        >
                          <option value="Low">Low</option>
                          <option value="Medium">Medium</option>
                          <option value="High">High</option>
                        </select>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={editForm.userNote}
                            onChange={(e) => setEditForm({ ...editForm, userNote: e.target.value })}
                            placeholder="Note"
                            className="input-dark text-xs py-2"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateIndicator(ind.id, {
                                status: 'edited',
                                category: editForm.category,
                                confidence: editForm.confidence,
                                userNote: editForm.userNote
                              })
                            }
                            className="amber-btn py-2 px-3 text-xs"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
