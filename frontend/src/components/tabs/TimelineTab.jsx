import React, { useEffect, useState } from 'react';
import { Calendar, Plus, Printer, ShieldCheck, AlertTriangle, Edit3, Trash2 } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { apiRequest } from '../../utils/api';

export default function TimelineTab({ onDataChanged }) {
  const { t } = useI18n();
  const [events, setEvents] = useState([]);
  const [auditEntries, setAuditEntries] = useState([]);
  const [auditVerification, setAuditVerification] = useState(null);

  const [filterPlatform, setFilterPlatform] = useState('');
  const [filterType, setFilterType] = useState('');

  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({
    title: '',
    eventDate: new Date().toISOString().slice(0, 16),
    eventType: 'incident',
    platform: '',
    description: ''
  });
  const [error, setError] = useState('');

  async function loadAll() {
    try {
      const params = new URLSearchParams();
      if (filterPlatform) params.set('platform', filterPlatform);
      if (filterType) params.set('type', filterType);

      const [tlRes, audRes] = await Promise.all([
        apiRequest(`/api/timeline?${params.toString()}`),
        apiRequest('/api/audit')
      ]);
      setEvents(tlRes.events || []);
      setAuditEntries(audRes.entries || []);
      setAuditVerification(audRes.verification || null);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadAll();
  }, [filterPlatform, filterType]);

  async function handleSaveEvent(e) {
    e.preventDefault();
    setError('');
    try {
      if (editingId) {
        await apiRequest(`/api/timeline/events/${editingId}`, { method: 'PUT', body: form });
      } else {
        await apiRequest('/api/timeline/events', { method: 'POST', body: form });
      }
      setEditingId(null);
      setForm({
        title: '',
        eventDate: new Date().toISOString().slice(0, 16),
        eventType: 'incident',
        platform: '',
        description: ''
      });
      await loadAll();
      await onDataChanged();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteEvent(id) {
    try {
      await apiRequest(`/api/timeline/events/${id}`, { method: 'DELETE' });
      await loadAll();
      await onDataChanged();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleVerifyChain() {
    setError('');
    try {
      const res = await apiRequest('/api/audit/verify', { method: 'POST' });
      setAuditVerification(res);
      await loadAll();
    } catch (err) {
      setAuditVerification({ valid: false, reason: err.message });
    }
  }

  const platforms = Array.from(new Set(events.map((e) => e.platform).filter(Boolean)));

  return (
    <div className="space-y-8">
      <div className="surface-card space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-heading text-xl font-bold text-[#F5F5F5] flex items-center gap-2">
            <Calendar className="w-5 h-5 text-[#FFB020]" />
            <span>{t('timeline.title')}</span>
          </h2>

          <button
            type="button"
            onClick={() => window.print()}
            className="no-print inline-flex items-center gap-2 rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2 text-xs font-medium text-[#F5F5F5] hover:border-[#FFB020]"
          >
            <Printer className="w-4 h-4 text-[#FFB020]" />
            <span>{t('timeline.printBtn')}</span>
          </button>
        </div>

        {/* Filters */}
        <div className="no-print grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="fltPlatform" className="block text-xs text-[#A3A3A3] mb-1">
              {t('timeline.filterPlatform')}
            </label>
            <select
              id="fltPlatform"
              value={filterPlatform}
              onChange={(e) => setFilterPlatform(e.target.value)}
              className="input-dark py-2 text-sm"
            >
              <option value="">{t('timeline.all')}</option>
              {platforms.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="fltType" className="block text-xs text-[#A3A3A3] mb-1">
              {t('timeline.filterType')}
            </label>
            <select
              id="fltType"
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="input-dark py-2 text-sm"
            >
              <option value="">{t('timeline.all')}</option>
              <option value="incident">incident</option>
              <option value="threat">threat</option>
              <option value="blackmail">blackmail</option>
              <option value="contact">contact</option>
              <option value="report">report</option>
              <option value="other">other</option>
            </select>
          </div>
        </div>

        {/* Chronological Events */}
        <div className="space-y-3 border-l-2 border-[#FFB020]/40 pl-4">
          {events.map((ev) => (
            <div
              key={ev.id}
              className="rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] p-4 flex flex-wrap items-start justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="text-xs text-[#FFB020] font-mono">
                  {ev.event_date} • {ev.event_type} {ev.platform ? `• ${ev.platform}` : ''}
                </div>
                <div className="font-heading font-semibold text-[#F5F5F5]">{ev.title}</div>
                {ev.description && <p className="text-sm text-[#A3A3A3]">{ev.description}</p>}
              </div>

              <div className="no-print flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(ev.id);
                    setForm({
                      title: ev.title,
                      eventDate: ev.event_date.slice(0, 16),
                      eventType: ev.event_type,
                      platform: ev.platform || '',
                      description: ev.description || ''
                    });
                  }}
                  aria-label="Edit event"
                  className="p-2 rounded-lg border border-[#2A2A2A] text-[#A3A3A3] hover:text-[#FFB020]"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteEvent(ev.id)}
                  aria-label="Delete event"
                  className="p-2 rounded-lg border border-[#2A2A2A] text-[#A3A3A3] hover:text-[#FF5252]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Add / Edit Event Form */}
        <form onSubmit={handleSaveEvent} className="no-print rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] p-4 space-y-3">
          <div className="text-sm font-semibold text-[#FFB020] flex items-center gap-1.5">
            <Plus className="w-4 h-4" />
            <span>{editingId ? 'Edit Event' : t('timeline.addEventBtn')}</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder={t('timeline.eventTitle')}
              required
              className="input-dark text-sm py-2"
            />
            <input
              type="datetime-local"
              value={form.eventDate}
              onChange={(e) => setForm({ ...form, eventDate: e.target.value })}
              required
              className="input-dark text-sm py-2"
            />
            <select
              value={form.eventType}
              onChange={(e) => setForm({ ...form, eventType: e.target.value })}
              className="input-dark text-sm py-2"
            >
              <option value="incident">incident</option>
              <option value="threat">threat</option>
              <option value="blackmail">blackmail</option>
              <option value="contact">contact</option>
              <option value="report">report</option>
              <option value="other">other</option>
            </select>
            <input
              type="text"
              value={form.platform}
              onChange={(e) => setForm({ ...form, platform: e.target.value })}
              placeholder={t('timeline.eventPlatform')}
              className="input-dark text-sm py-2"
            />
          </div>
          <textarea
            rows={2}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder={t('timeline.eventDesc')}
            className="input-dark text-sm py-2"
          />
          {error && <div className="text-xs text-[#FF5252]">{error}</div>}
          <button type="submit" className="amber-btn py-2 text-sm">
            {t('timeline.saveEvent')}
          </button>
        </form>
      </div>

      {/* Tamper-Evident Audit Log */}
      <div className="no-print surface-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-heading text-lg font-bold text-[#F5F5F5]">
            {t('timeline.auditTitle')}
          </h3>

          <div className="flex items-center gap-3">
            {auditVerification && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                  auditVerification.valid
                    ? 'border-[#4CAF50]/40 bg-[#4CAF50]/10 text-[#4CAF50]'
                    : 'border-[#FF5252]/40 bg-[#FF5252]/10 text-[#FF5252]'
                }`}
              >
                {auditVerification.valid ? (
                  <ShieldCheck className="w-4 h-4" />
                ) : (
                  <AlertTriangle className="w-4 h-4" />
                )}
                <span>
                  {auditVerification.valid ? t('timeline.chainIntact') : t('timeline.chainBroken')} (
                  {auditVerification.totalEntries})
                </span>
              </span>
            )}

            <button
              type="button"
              onClick={handleVerifyChain}
              className="rounded-xl border border-[#FFB020]/50 bg-[#FFB020]/10 px-3.5 py-2 text-xs font-semibold text-[#FFB020] hover:bg-[#FFB020]/20"
            >
              {t('timeline.verifyChainBtn')}
            </button>
          </div>
        </div>

        <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
          {auditEntries.map((entry) => (
            <div
              key={entry.id}
              className="rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2"
            >
              <div>
                <span className="text-[#FFB020] font-mono mr-2">#{entry.seq_no}</span>
                <span className="font-semibold text-[#F5F5F5] mr-2">{entry.action}</span>
                <span className="text-[#A3A3A3]">{entry.summary}</span>
              </div>
              <div className="font-mono text-[11px] text-[#A3A3A3]">
                {entry.entry_hash.slice(0, 14)}… • {new Date(entry.created_at).toLocaleString()}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
