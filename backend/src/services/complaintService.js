const config = require('../config');

const INCIDENT_TYPE_LABELS = {
  threat: { en: 'Online Threat / Intimidation', ta: 'ஆன்லைன் மிரட்டல்' },
  blackmail: { en: 'Blackmail / Extortion', ta: 'பணம் / கட்டாய மிரட்டல் (Blackmail)' },
  fake_profile: { en: 'Fake Profile / Impersonation', ta: 'போலி கணக்கு / ஆள்மாறாட்டம்' },
  morphed_or_leaked_image: { en: 'Morphed or Non-Consensual Image', ta: 'மார்பிங் / அனுமதியின்றி படப் பகிர்வு' },
  stalking: { en: 'Cyberstalking / Persistent Harassment', ta: 'ஆன்லைன் பின்தொடர்தல் / தொல்லை' },
  other: { en: 'Online Harassment (Other)', ta: 'பிற ஆன்லைன் துன்புறுத்தல்' }
};

function buildTemplateComplaint({ caseRecord, incidents, indicators, evidenceList, events, complainantInfo = {} }) {
  const latestIncident = incidents[0] || {};
  const typeMeta = INCIDENT_TYPE_LABELS[latestIncident.incident_type] || INCIDENT_TYPE_LABELS.other;
  const activeIndicators = indicators.filter((i) => i.status !== 'dismissed');

  const platforms = Array.from(
    new Set([
      ...incidents.map((i) => i.platform).filter(Boolean),
      ...evidenceList.map((e) => e.platform).filter(Boolean)
    ])
  );
  const handles = Array.from(
    new Set([
      ...incidents.map((i) => i.profile_or_handle).filter(Boolean),
      ...evidenceList.map((e) => e.sender_username).filter(Boolean)
    ])
  );

  const firstSeen =
    latestIncident.first_seen_date ||
    (events.length > 0 ? events[0].event_date : null) ||
    new Date().toISOString().slice(0, 10);

  const complainantName = complainantInfo.name || '[Victim / Complainant Name - Optional / Pseudonym]';
  const complainantCity = complainantInfo.city || '[City / District, Tamil Nadu]';
  const stationOrUnit = complainantInfo.policeStation || 'Cyber Crime Police Station / cybercrime.gov.in';

  const evidenceSummaryLinesEn =
    evidenceList.length > 0
      ? evidenceList.map(
          (e, idx) =>
            `${idx + 1}. ${e.original_filename} | Platform: ${e.platform || 'N/A'} | Sender: ${e.sender_username || 'N/A'} | Seen: ${e.seen_at || 'N/A'} | SHA-256: ${e.sha256_hash}`
        )
      : ['No digital files attached yet in vault.'];

  const evidenceSummaryLinesTa =
    evidenceList.length > 0
      ? evidenceList.map(
          (e, idx) =>
            `${idx + 1}. ${e.original_filename} | தளம்: ${e.platform || 'குறிப்பிடவில்லை'} | அனுப்பியவர்: ${e.sender_username || 'குறிப்பிடவில்லை'} | தேதி: ${e.seen_at || 'குறிப்பிடவில்லை'} | SHA-256: ${e.sha256_hash}`
        )
      : ['ஆதாரக் கோப்புகள் இன்னும் இணைக்கப்படவில்லை.'];

  const indicatorSummaryEn =
    activeIndicators.length > 0
      ? activeIndicators.map((i) => `${i.category} (${i.confidence} screening signal)`).join(', ')
      : 'User-reported harassment narrative';

  const sections = {
    caseCode: caseRecord.case_code,
    generatedAt: new Date().toISOString(),
    recipient: stationOrUnit,
    complainantName,
    complainantCity,
    subjectEn: `Complaint regarding ${typeMeta.en} on ${platforms.join(', ') || 'online platform'} (Case Ref: ${caseRecord.case_code})`,
    subjectTa: `${platforms.join(', ') || 'ஆன்லைன் தளம்'} வழியாக நடந்த ${typeMeta.ta} தொடர்பான புகார் (வழக்கு எண்: ${caseRecord.case_code})`,
    whatHappenedEn:
      incidents.length > 0
        ? incidents.map((i, n) => `Incident ${n + 1} (${i.platform || 'Online'}, first seen ${i.first_seen_date || 'N/A'}): ${i.narrative}`).join('\n\n')
        : 'Please describe the incident details here.',
    whatHappenedTa:
      incidents.length > 0
        ? `${firstSeen} முதல் ${platforms.join(', ') || 'ஆன்லைன் தளம்'} வழியாக ${handles.join(', ') || 'அடையாளம் தெரியாத கணக்கு'} என்ற கணக்கிலிருந்து எனக்குத் தொடர்ந்து ${typeMeta.ta} மற்றும் மன உளைச்சல் அளிக்கப்பட்டு வருகிறது.\n\nபாதிக்கப்பட்டவரின் விவரம்:\n${incidents.map((i) => i.narrative).join('\n')}`
        : 'நடந்த சம்பவத்தின் விவரங்களை இங்கே குறிப்பிடவும்.',
    whenAndWhereEn: `First observed on: ${firstSeen}. Platforms involved: ${platforms.join(', ') || 'Not specified'}. Total timeline entries recorded: ${events.length}.`,
    whenAndWhereTa: `முதல் சம்பவம் கண்டறியப்பட்ட தேதி: ${firstSeen}. பயன்படுத்தப்பட்ட தளங்கள்: ${platforms.join(', ') || 'குறிப்பிடவில்லை'}. பதிவு செய்யப்பட்ட காலவரிசை நிகழ்வுகள்: ${events.length}.`,
    accusedDetailsEn: `Suspected account(s) / URL(s): ${handles.join(', ') || 'Unknown / Fake account'}. Automated screening flags (non-legal): ${indicatorSummaryEn}.`,
    accusedDetailsTa: `சந்தேகிக்கப்படும் கணக்கு(கள்) / இணைப்பு(கள்): ${handles.join(', ') || 'அடையாளம் தெரியாத / போலி கணக்கு'}.`,
    evidenceListEn: evidenceSummaryLinesEn.join('\n'),
    evidenceListTa: evidenceSummaryLinesTa.join('\n'),
    impactEn:
      complainantInfo.impactEn ||
      'This continuous online harassment, intimidation, and threat to reputation/safety has caused severe mental distress, fear for personal safety, and disruption to daily life and studies/work.',
    impactTa:
      complainantInfo.impactTa ||
      'இந்தத் தொடர் மிரட்டல் மற்றும் அவதூறு நடவடிக்கைகள் எனக்குக் கடுமையான மன உளைச்சலையும், தனிப்பட்ட பாதுகாப்பு குறித்த அச்சத்தையும், அன்றாட வாழ்க்கை/கல்வி பாதிப்பையும் ஏற்படுத்தியுள்ளது.',
    requestedActionEn:
      complainantInfo.requestedActionEn ||
      '1. Register this complaint and initiate cyber investigation.\n2. Trace IP logs, device details, and subscriber information of the reported account(s).\n3. Direct the concerned platform(s) to preserve account logs and take down infringing/abusive content.\n4. Take appropriate action under applicable laws (BNS / IT Act).',
    requestedActionTa:
      complainantInfo.requestedActionTa ||
      '1. இந்தப் புகாரைப் பதிவு செய்து சைபர் கிரைம் விசாரணை தொடங்க வேண்டுகிறேன்.\n2. சம்பந்தப்பட்ட கணக்குகளின் IP மற்றும் பயனர் விவரங்களைக் கண்டறிய வேண்டுகிறேன்.\n3. சர்ச்சைக்குரிய கணக்கு/பதிவுகளை நீக்கி, டிஜிட்டல் ஆதாரங்களைப் பாதுகாக்க தளத்திற்கு உத்தரவிட வேண்டுகிறேன்.\n4. உரிய சட்டப் பிரிவுகளின் கீழ் நடவடிக்கை எடுக்க வேண்டுகிறேன்.'
  };

  return {
    provider: 'template-bilingual-v1',
    disclaimer: 'Support draft only, not legal advice. Review and edit before submission.',
    sections
  };
}

async function generateComplaintDraft(params) {
  const baseDraft = buildTemplateComplaint(params);
  if (config.llmProvider === 'openai_compatible' && config.llmApiUrl && config.llmApiKey) {
    try {
      const resp = await fetch(config.llmApiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.llmApiKey}`
        },
        body: JSON.stringify({
          model: config.llmModel || 'gpt-4o-mini',
          messages: [
            {
              role: 'system',
              content:
                'Refine grammar and clarity of this bilingual Tamil+English cyber harassment victim complaint draft without adding fabricated facts or legal advice. Return JSON with the same keys.'
            },
            { role: 'user', content: JSON.stringify(baseDraft.sections) }
          ]
        })
      });
      if (resp.ok) {
        const data = await resp.json();
        const content = data?.choices?.[0]?.message?.content;
        if (content) {
          const parsed = JSON.parse(content);
          return {
            ...baseDraft,
            provider: 'openai_compatible',
            sections: { ...baseDraft.sections, ...parsed }
          };
        }
      }
    } catch (_) {
      // Fallback cleanly to deterministic bilingual template
    }
  }
  return baseDraft;
}

module.exports = {
  generateComplaintDraft,
  buildTemplateComplaint,
  INCIDENT_TYPE_LABELS
};
