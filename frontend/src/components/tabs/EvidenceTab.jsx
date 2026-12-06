import React, { useEffect, useState } from 'react';
import { Upload, ShieldCheck, AlertTriangle, Download, Trash2, FileCheck2 } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { apiRequest, triggerBlobDownload } from '../../utils/api';
import { computeFileSha256 } from '../../utils/cryptoClient';

export default function EvidenceTab({ onDataChanged }) {
  const { t } = useI18n();
  const [items, setItems] = useState([]);
  const [file, setFile] = useState(null);
  const [clientHash, setClientHash] = useState('');
  const [platform, setPlatform] = useState('');
  const [senderUsername, setSenderUsername] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [seenAt, setSeenAt] = useState('');
  const [notes, setNotes] = useState('');
  const [uploading, setUploading] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  async function loadEvidence() {
    try {
      const res = await apiRequest('/api/evidence');
      setItems(res.evidence || []);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadEvidence();
  }, []);

  async function handleFileSelect(e) {
    setError('');
    setStatusMsg('');
    const selected = e.target.files?.[0];
    setFile(selected || null);
    setClientHash('');
    if (!selected) return;

    if (selected.size > 25 * 1024 * 1024) {
      setError('File exceeds 25 MB limit.');
      setFile(null);
      return;
    }

    try {
      const digest = await computeFileSha256(selected);
      setClientHash(digest);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleUpload(e) {
    e.preventDefault();
    if (!file || !clientHash) return;
    setUploading(true);
    setError('');
    setStatusMsg('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('clientSha256', clientHash);
      formData.append('platform', platform);
      formData.append('senderUsername', senderUsername);
      formData.append('sourceUrl', sourceUrl);
      formData.append('seenAt', seenAt);
      formData.append('notes', notes);

      await apiRequest('/api/evidence', {
        method: 'POST',
        body: formData,
        isFormData: true
      });

      setFile(null);
      setClientHash('');
      setPlatform('');
      setSenderUsername('');
      setSourceUrl('');
      setSeenAt('');
      setNotes('');
      setStatusMsg('Evidence uploaded, SHA-256 verified, and encrypted in vault.');
      await loadEvidence();
      await onDataChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  }

  async function handleVerify(id) {
    setError('');
    try {
      const res = await apiRequest(`/api/evidence/${id}/verify`, { method: 'POST' });
      setStatusMsg(`Integrity check: ${res.status}`);
      await loadEvidence();
      await onDataChanged();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDownload(item) {
    setError('');
    try {
      const blob = await apiRequest(`/api/evidence/${item.id}/download`);
      triggerBlobDownload(blob, item.original_filename);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDelete(id) {
    setError('');
    try {
      await apiRequest(`/api/evidence/${id}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      await loadEvidence();
      await onDataChanged();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-6">
      <div className="surface-card space-y-5">
        <div>
          <h2 className="font-heading text-xl font-bold text-[#F5F5F5]">{t('evidence.title')}</h2>
          <p className="text-sm text-[#A3A3A3] mt-1">{t('evidence.subtitle')}</p>
        </div>

        <form onSubmit={handleUpload} className="space-y-4">
          <div>
            <label htmlFor="evidenceFile" className="block text-sm font-medium text-[#F5F5F5] mb-1.5">
              {t('evidence.fileLabel')}
            </label>
            <input
              id="evidenceFile"
              type="file"
              accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,.zip,.mp3,.wav,.ogg,.m4a"
              onChange={handleFileSelect}
              className="block w-full text-sm text-[#A3A3A3] file:mr-4 file:rounded-xl file:border-0 file:bg-[#FFB020] file:px-4 file:py-2.5 file:text-sm file:font-semibold file:text-[#0A0A0A] hover:file:bg-[#ffc04d]"
            />
          </div>

          {clientHash && (
            <div className="rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] p-3 text-xs">
              <span className="text-[#A3A3A3] block">{t('evidence.clientHashLabel')}:</span>
              <code className="font-mono text-[#FFB020] break-all">{clientHash}</code>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="evPlatform" className="block text-sm font-medium text-[#F5F5F5] mb-1.5">
                {t('evidence.platformLabel')}
              </label>
              <input
                id="evPlatform"
                type="text"
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
                placeholder="Instagram / WhatsApp"
                className="input-dark"
              />
            </div>
            <div>
              <label htmlFor="evSender" className="block text-sm font-medium text-[#F5F5F5] mb-1.5">
                {t('evidence.senderLabel')}
              </label>
              <input
                id="evSender"
                type="text"
                value={senderUsername}
                onChange={(e) => setSenderUsername(e.target.value)}
                placeholder="@username"
                className="input-dark"
              />
            </div>
            <div>
              <label htmlFor="evUrl" className="block text-sm font-medium text-[#F5F5F5] mb-1.5">
                {t('evidence.urlLabel')}
              </label>
              <input
                id="evUrl"
                type="text"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="https://..."
                className="input-dark"
              />
            </div>
            <div>
              <label htmlFor="evSeenAt" className="block text-sm font-medium text-[#F5F5F5] mb-1.5">
                {t('evidence.seenAtLabel')}
              </label>
              <input
                id="evSeenAt"
                type="datetime-local"
                value={seenAt}
                onChange={(e) => setSeenAt(e.target.value)}
                className="input-dark"
              />
            </div>
          </div>

          <div>
            <label htmlFor="evNotes" className="block text-sm font-medium text-[#F5F5F5] mb-1.5">
              {t('evidence.notesLabel')}
            </label>
            <textarea
              id="evNotes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="input-dark"
            />
          </div>

          {error && (
            <div role="alert" className="rounded-xl border border-[#FF5252]/50 bg-[#FF5252]/10 p-3 text-sm text-[#FF5252]">
              {error}
            </div>
          )}
          {statusMsg && (
            <div aria-live="polite" className="rounded-xl border border-[#4CAF50]/40 bg-[#4CAF50]/10 p-3 text-sm text-[#4CAF50]">
              {statusMsg}
            </div>
          )}

          <button type="submit" disabled={uploading || !file || !clientHash} className="amber-btn inline-flex items-center gap-2">
            <Upload className="w-4 h-4" />
            <span>{uploading ? t('evidence.uploading') : t('evidence.uploadBtn')}</span>
          </button>
        </form>
      </div>

      {/* Vault List */}
      <div className="space-y-3">
        {items.length === 0 ? (
          <div className="surface-card text-sm text-[#A3A3A3]">{t('evidence.empty')}</div>
        ) : (
          items.map((item) => (
            <div key={item.id} className="surface-card space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <FileCheck2 className="w-4 h-4 text-[#FFB020]" aria-hidden="true" />
                    <span className="font-heading font-semibold text-[#F5F5F5]">
                      {item.original_filename}
                    </span>
                    <span className="text-xs text-[#A3A3A3]">
                      ({(item.size_bytes / 1024).toFixed(1)} KB)
                    </span>
                  </div>
                  <div className="text-xs text-[#A3A3A3]">
                    {item.platform || '—'} • {item.sender_username || '—'} • {item.seen_at || '—'}
                  </div>
                </div>

                <span
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                    item.integrity_status === 'verified'
                      ? 'border-[#4CAF50]/40 bg-[#4CAF50]/10 text-[#4CAF50]'
                      : 'border-[#FF5252]/40 bg-[#FF5252]/10 text-[#FF5252]'
                  }`}
                >
                  {item.integrity_status === 'verified' ? (
                    <ShieldCheck className="w-3.5 h-3.5" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {item.integrity_status === 'verified'
                      ? t('evidence.verifiedBadge')
                      : t('evidence.tamperBadge')}
                  </span>
                </span>
              </div>

              <div className="rounded-lg bg-[#0A0A0A] border border-[#2A2A2A] px-3 py-2 text-xs font-mono text-[#A3A3A3] break-all">
                SHA-256: <span className="text-[#F5F5F5]">{item.sha256_hash}</span>
              </div>

              {item.notes && <p className="text-sm text-[#A3A3A3]">{item.notes}</p>}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleVerify(item.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3 py-2 text-xs font-medium text-[#F5F5F5] hover:border-[#FFB020]"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#FFB020]" />
                  <span>{t('evidence.verifyBtn')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDownload(item)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3 py-2 text-xs font-medium text-[#F5F5F5] hover:border-[#FFB020]"
                >
                  <Download className="w-3.5 h-3.5 text-[#FFB020]" />
                  <span>{t('evidence.downloadBtn')}</span>
                </button>

                {confirmDeleteId === item.id ? (
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#FF5252] bg-[#FF5252]/15 px-3 py-2 text-xs font-semibold text-[#FF5252]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t('evidence.confirmDelete')}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(item.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3 py-2 text-xs font-medium text-[#A3A3A3] hover:border-[#FF5252] hover:text-[#FF5252]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t('evidence.deleteBtn')}</span>
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
