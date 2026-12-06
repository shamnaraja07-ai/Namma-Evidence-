import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  MessageSquareWarning,
  Lock,
  CalendarClock,
  FileText,
  FileBadge2,
  Compass,
  Shield,
  LogOut,
  Sparkles
} from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { apiRequest, clearSession, getStoredSession } from '../utils/api';

import OverviewTab from '../components/tabs/OverviewTab';
import IncidentTab from '../components/tabs/IncidentTab';
import EvidenceTab from '../components/tabs/EvidenceTab';
import TimelineTab from '../components/tabs/TimelineTab';
import ComplaintTab from '../components/tabs/ComplaintTab';
import CertificateTab from '../components/tabs/CertificateTab';
import NextStepsTab from '../components/tabs/NextStepsTab';
import PrivacyTab from '../components/tabs/PrivacyTab';

const TAB_CONFIG = [
  { id: 'overview', key: 'overview', icon: LayoutDashboard },
  { id: 'incident', key: 'incident', icon: MessageSquareWarning },
  { id: 'evidence', key: 'evidence', icon: Lock },
  { id: 'timeline', key: 'timeline', icon: CalendarClock },
  { id: 'complaint', key: 'complaint', icon: FileText },
  { id: 'certificate', key: 'certificate', icon: FileBadge2 },
  { id: 'nextSteps', key: 'nextSteps', icon: Compass },
  { id: 'privacy', key: 'privacy', icon: Shield }
];

export default function DashboardPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('overview');
  const [overview, setOverview] = useState(null);
  const [error, setError] = useState('');

  const session = getStoredSession();

  const loadOverview = useCallback(async () => {
    try {
      const res = await apiRequest('/api/case/overview');
      setOverview(res);
    } catch (err) {
      if (err.status === 401) {
        clearSession();
        navigate('/login');
      } else {
        setError(err.message);
      }
    }
  }, [navigate]);

  useEffect(() => {
    if (!session?.token) {
      navigate('/login');
      return;
    }
    loadOverview();
  }, [session?.token, navigate, loadOverview]);

  function handleLockAndExit() {
    clearSession();
    navigate('/');
  }

  if (!session) return null;

  return (
    <div className="space-y-6">
      {/* Synthetic Demo Banner */}
      {(session.isDemo || overview?.case?.isDemo) && (
        <div
          role="note"
          className="no-print rounded-2xl border border-[#FFB020]/50 bg-[#FFB020]/10 px-4 py-3 text-sm text-[#FFB020] flex items-center gap-2.5"
        >
          <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{t('dashboard.demoBanner')}</span>
        </div>
      )}

      {/* Case Top Bar */}
      <div className="no-print surface-card py-4 px-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="text-xs uppercase tracking-wider text-[#A3A3A3]">
            {t('dashboard.caseLabel')}
          </span>
          <span className="font-heading font-bold text-lg text-[#FFB020] tracking-wider">
            {overview?.case?.caseCode || session.caseCode}
          </span>
        </div>

        <button
          type="button"
          onClick={handleLockAndExit}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#2A2A2A] bg-[#0A0A0A] px-3.5 py-2 text-xs font-medium text-[#A3A3A3] hover:text-[#F5F5F5] hover:border-[#FFB020]"
        >
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{t('dashboard.signOut')}</span>
        </button>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Case sections"
        className="no-print flex flex-wrap gap-2 border-b border-[#2A2A2A] pb-3"
      >
        {TAB_CONFIG.map(({ id, key, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition ${
                active
                  ? 'bg-[#FFB020] text-[#0A0A0A] font-semibold shadow-amberGlow'
                  : 'bg-[#141414] border border-[#2A2A2A] text-[#A3A3A3] hover:text-[#F5F5F5]'
              }`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
              <span>{t(`dashboard.tabs.${key}`)}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-[#FF5252]/50 bg-[#FF5252]/10 p-3 text-sm text-[#FF5252]">
          {error}
        </div>
      )}

      {/* Active Tab Panel */}
      <div role="tabpanel">
        {activeTab === 'overview' && <OverviewTab overview={overview} onRefresh={loadOverview} />}
        {activeTab === 'incident' && <IncidentTab onDataChanged={loadOverview} />}
        {activeTab === 'evidence' && <EvidenceTab onDataChanged={loadOverview} />}
        {activeTab === 'timeline' && <TimelineTab onDataChanged={loadOverview} />}
        {activeTab === 'complaint' && (
          <ComplaintTab
            caseCode={overview?.case?.caseCode || session.caseCode}
            onDataChanged={loadOverview}
          />
        )}
        {activeTab === 'certificate' && (
          <CertificateTab
            caseCode={overview?.case?.caseCode || session.caseCode}
            onDataChanged={loadOverview}
          />
        )}
        {activeTab === 'nextSteps' && <NextStepsTab onDataChanged={loadOverview} />}
        {activeTab === 'privacy' && <PrivacyTab overview={overview} onRefresh={loadOverview} />}
      </div>
    </div>
  );
}
