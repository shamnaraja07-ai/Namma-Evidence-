const config = require('../config');

/**
 * Rule-based Tamil, Tanglish, and English screening lexicon with context rules.
 * Designed with a clean interface so an external Hugging Face Python service
 * can be plugged in via AI_PROVIDER=huggingface_http & ML_SERVICE_URL.
 */

const CATEGORY_RULES = {
  threat: {
    labelEn: 'Threat / Intimidation',
    labelTa: 'மிரட்டல் / அச்சுறுத்தல்',
    patterns: [
      { regex: /\b(kill|murder|stab|burn|acid|shoot|finish you|end your life|ruin your life|destroy you)\b/gi, weight: 0.9 },
      { regex: /\b(kolluven|konnuduven|kolluvom|saagadippen|acid oothuven|erichuduven|azhichiduven)\b/gi, weight: 0.92 },
      { regex: /\b(watch out|careful|come to your (house|college|hostel|home)|know where you live|wait outside)\b/gi, weight: 0.72 },
      { regex: /\b(veetukku varuven|college vasal|hostel pakkathula|paathukalam|vechukiren|vida maaten|vidamaten)\b/gi, weight: 0.75 },
      { regex: /(கொல்லுவேன்|கொன்னுடுவேன்|சாகடிப்பேன்|அழிச்சிடுவேன்|விடமாட்டேன்|வீட்டுக்கு வருவேன்|ஆசிட்)/gu, weight: 0.92 },
      { regex: /(பயமா இல்லையா|நடமாட முடியாது|உன் வாழ்க்கைய நாசம்)/gu, weight: 0.78 }
    ],
    contextBoosters: [/\b(tonight|tomorrow|today|address|hostel|college|family|parents|appa|amma)\b/i, /(இன்றைக்கு|நாளைக்கு|வீடு|கல்லூரி|குடும்பம்)/u]
  },
  blackmail: {
    labelEn: 'Blackmail / Extortion / Non-consensual sharing threat',
    labelTa: 'பணம் அல்லது கட்டாய மிரட்டல் (Blackmail)',
    patterns: [
      { regex: /\b(send money|pay me|gpay|phonepe|upi|transfer|ransom|blackmail|or else|otherwise i will)\b/gi, weight: 0.78 },
      { regex: /\b(leak|post|viral|share|forward|send to (everyone|parents|friends|college|group|family|relatives))\b/gi, weight: 0.85 },
      { regex: /\b(photo|video|screenshot|chat|nude|morphed|deepfake|edited pic|private pic)\b/gi, weight: 0.55 },
      { regex: /\b(panam anuppu|kasu kodu|illa na|illana|viral panniduven|ellarkum anuppiduven|parents ku anuppuven|group la poduven)\b/gi, weight: 0.9 },
      { regex: /\b(video call vaa|block panna|reply pannala na|solradha kelu)\b/gi, weight: 0.78 },
      { regex: /(பணம் அனுப்பு|காசு கொடு|இல்லனா|வைரல்|எல்லாருக்கும் அனுப்பிடுவேன்|அப்பா அம்மாவுக்கு|போட்டோ போடுவேன்|வீடியோ லீக்)/gu, weight: 0.92 }
    ],
    contextBoosters: [/\b(\d{3,6}\s*(rs|rupees|inr)|₹|upi|gpay|phonepe|if you block|reply|else)\b/i, /(ரூபாய்|பிளாக் பண்ணா)/u]
  },
  sexual_harassment: {
    labelEn: 'Sexual harassment / Unwanted sexual demands',
    labelTa: 'பாலியல் துன்புறுத்தல் / ஆபாச தொல்லை',
    patterns: [
      { regex: /\b(send nudes|nude pic|sex chat|video sex|sleep with|come to room|show body|undress)\b/gi, weight: 0.92 },
      { regex: /\b(sexy|hot pic|boobs|bra|panty|kiss me|bed|lust)\b/gi, weight: 0.65 },
      { regex: /\b(dress illama|photo anuppu|kama|nude|sex|room ku vaa|night vaa)\b/gi, weight: 0.84 },
      { regex: /(ஆபாச|நிர்வாண|பாலியல்|அனுப்புடி|ரூமுக்கு வா|செக்ஸ்)/gu, weight: 0.9 }
    ],
    contextBoosters: [/\b(send|now|alone|force|must)\b/i]
  },
  body_shaming: {
    labelEn: 'Body-shaming / Appearance mockery',
    labelTa: 'உடல் தோற்ற கேலி (Body-shaming)',
    patterns: [
      { regex: /\b(ugly|fat|pig|cow|disgusting body|flat|dark|blackie|karuppu|gundu|kuchi|asingam|characterless|slut|whore)\b/gi, weight: 0.76 },
      { regex: /\b(moonji|body|figure|looking cheap|item|vesham)\b/gi, weight: 0.68 },
      { regex: /(அசிங்கம்|குண்டு|கருப்பு|மூஞ்சி|உடல்|கேவலம்|தேவடியா|பொறுக்கி)/gu, weight: 0.82 }
    ],
    contextBoosters: [/\b(look at|your|face|body|photo)\b/i]
  },
  abuse: {
    labelEn: 'Verbal abuse / Slurs / Harassment',
    labelTa: 'வசைச் சொற்கள் / மன உளைச்சல்',
    patterns: [
      { regex: /\b(bitch|bastard|idiot|stupid|loser|cheap|shameless|die|go die|worthless|mental)\b/gi, weight: 0.68 },
      { regex: /\b(naaye|poda|podi|loosu|muttal|thevidiya|panni|cha|kevalam|velai illa|sethudu)\b/gi, weight: 0.78 },
      { regex: /(நாயே|லூசு|முட்டாள்|கேவலம்|செத்துடு|போடி|போடா|மடச்சி)/gu, weight: 0.82 }
    ],
    contextBoosters: [/\b(daily|every day|nonstop|multiple accounts|fake id)\b/i]
  }
};

const TANGLISH_HINTS = [
  'illa', 'illana', 'panren', 'pannuven', 'panniduven', 'anuppu', 'anuppiduven',
  'sollu', 'solren', 'vaa', 'poda', 'podi', 'naaye', 'loosu', 'kasu', 'panam',
  'ellarkum', 'parents ku', 'veetukku', 'pakka', 'theriyum', 'unna', 'enna',
  'enna di', 'romba', 'paathukalam', 'vidamaten', 'sethudu', 'moonji', 'asingam'
];

function detectLanguage(text) {
  const tamilChars = (text.match(/[\u0B80-\u0BFF]/g) || []).length;
  const latinChars = (text.match(/[a-zA-Z]/g) || []).length;
  const lower = text.toLowerCase();
  const tanglishHits = TANGLISH_HINTS.filter((w) => new RegExp(`\\b${w}\\b`, 'i').test(lower)).length;

  if (tamilChars > 10 && latinChars > 15) {
    return tanglishHits >= 1 ? 'ta+tanglish' : 'ta+en';
  }
  if (tamilChars > 5) return 'ta';
  if (tanglishHits >= 2) return 'tanglish';
  if (tanglishHits === 1 && latinChars > 0) return 'tanglish';
  return 'en';
}

function extractEntities(text) {
  const urls = Array.from(
    new Set(text.match(/https?:\/\/[^\s<>"')]+|(?:instagram\.com|t\.me|wa\.me|facebook\.com|x\.com)\/[^\s<>"')]+/gi) || [])
  );
  const usernames = Array.from(
    new Set((text.match(/(?:^|[\s,(])(@[a-zA-Z0-9._]{2,40})/g) || []).map((m) => m.trim().replace(/^[,(]+/, '')))
  );
  const dates = Array.from(
    new Set(
      text.match(
        /\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}(?:,?\s+\d{4})?|\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?:\s+\d{4})?|yesterday|today|last night|நேற்று|இன்று)\b/gi
      ) || []
    )
  );
  const phonesOrUpi = Array.from(
    new Set(text.match(/\b[a-zA-Z0-9._-]+@(?:okaxis|okicici|okhdfcbank|oksbi|ybl|ibl|paytm|upi)\b/gi) || [])
  );

  return { urls, usernames, dates, upiIds: phonesOrUpi };
}

function scoreToConfidence(score) {
  if (score >= 0.82) return 'High';
  if (score >= 0.55) return 'Medium';
  return 'Low';
}

function runLexiconScreening(text) {
  const detectedLanguage = detectLanguage(text);
  const extractedEntities = extractEntities(text);
  const indicators = [];

  for (const [category, rule] of Object.entries(CATEGORY_RULES)) {
    const triggers = [];
    let maxWeight = 0;

    for (const { regex, weight } of rule.patterns) {
      regex.lastIndex = 0;
      let match;
      while ((match = regex.exec(text)) !== null) {
        const phrase = match[0];
        if (!triggers.some((t) => t.start === match.index && t.end === match.index + phrase.length)) {
          triggers.push({
            phrase,
            start: match.index,
            end: match.index + phrase.length
          });
        }
        if (weight > maxWeight) maxWeight = weight;
        if (match.index === regex.lastIndex) regex.lastIndex += 1;
      }
    }

    if (triggers.length > 0) {
      let score = maxWeight;
      if (triggers.length >= 2) score = Math.min(0.98, score + 0.08);
      if (triggers.length >= 4) score = Math.min(0.99, score + 0.06);

      for (const booster of rule.contextBoosters || []) {
        if (booster.test(text)) {
          score = Math.min(0.99, score + 0.07);
        }
      }

      // Context co-occurrence boost: private media mention + sharing/money demand
      if (category === 'blackmail' && /\b(photo|video|pic|image|chat)\b/i.test(text) && /\b(leak|viral|parents|money|panam|anuppu)\b/i.test(text)) {
        score = Math.max(score, 0.9);
      }

      indicators.push({
        category,
        confidence: scoreToConfidence(score),
        score: Number(score.toFixed(2)),
        triggers,
        explanation: `${rule.labelEn} (${rule.labelTa}) — matched ${triggers.length} trigger phrase(s)`
      });
    }
  }

  indicators.sort((a, b) => b.score - a.score);

  return {
    provider: 'lexicon-v1',
    disclaimer: 'Automated screening result, not a legal finding.',
    detectedLanguage,
    indicators,
    extractedEntities
  };
}

async function analyzeIncidentText(text) {
  if (config.aiProvider === 'huggingface_http' && config.mlServiceUrl) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), config.mlServiceTimeoutMs);
      const headers = { 'Content-Type': 'application/json' };
      if (config.mlServiceApiKey) {
        headers.Authorization = `Bearer ${config.mlServiceApiKey}`;
      }
      const resp = await fetch(config.mlServiceUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({ text }),
        signal: controller.signal
      });
      clearTimeout(timer);
      if (resp.ok) {
        const mlResult = await resp.json();
        return {
          provider: mlResult.provider || 'huggingface_http',
          disclaimer: 'Automated screening result, not a legal finding.',
          detectedLanguage: mlResult.detectedLanguage || detectLanguage(text),
          indicators: Array.isArray(mlResult.indicators) ? mlResult.indicators : [],
          extractedEntities: mlResult.extractedEntities || extractEntities(text)
        };
      }
    } catch (_) {
      // Fallback cleanly to deterministic built-in Tamil/Tanglish lexicon
    }
  }
  return runLexiconScreening(text);
}

module.exports = {
  analyzeIncidentText,
  detectLanguage,
  extractEntities,
  runLexiconScreening
};
