const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');

const FONTS_DIR = path.resolve(__dirname, '../../assets/fonts');
const TAMIL_FONT_PATH = path.join(FONTS_DIR, 'NotoSansTamil-Regular.ttf');
const LATIN_FONT_PATH = path.join(FONTS_DIR, 'NotoSans-Regular.ttf');

function registerFonts(doc) {
  const hasTamil = fs.existsSync(TAMIL_FONT_PATH);
  const hasLatin = fs.existsSync(LATIN_FONT_PATH);

  if (hasLatin) {
    doc.registerFont('NotoLatin', LATIN_FONT_PATH);
  }
  if (hasTamil) {
    doc.registerFont('NotoTamil', TAMIL_FONT_PATH);
  }
  return { hasTamil, hasLatin };
}

/**
 * Splits text into runs of Tamil script vs non-Tamil so both scripts render
 * using their respective embedded Noto Sans fonts without missing-glyph boxes.
 */
function renderBilingualText(doc, text, fonts, options = {}) {
  const str = String(text || '');
  if (!str) return;

  const lines = str.split(/\r?\n/);
  const { fontSize = 10.5, color = '#111111', lineGap = 3 } = options;
  doc.fontSize(fontSize).fillColor(color);

  lines.forEach((line) => {
    if (!line.trim()) {
      doc.moveDown(0.5);
      return;
    }
    const segments = line.match(/[\u0B80-\u0BFF\s\d.,:;!?()\-/'"]+|[^\u0B80-\u0BFF]+/gu) || [line];
    // Split more strictly by Tamil presence per token
    const tokens = [];
    const regex = /([\u0B80-\u0BFF]+)|([^\u0B80-\u0BFF]+)/gu;
    let m;
    while ((m = regex.exec(line)) !== null) {
      tokens.push({ text: m[0], isTamil: Boolean(m[1]) });
    }
    if (tokens.length === 0) {
      doc.moveDown(0.4);
      return;
    }
    tokens.forEach((tok, idx) => {
      const isLast = idx === tokens.length - 1;
      if (tok.isTamil && fonts.hasTamil) {
        doc.font('NotoTamil');
      } else if (fonts.hasLatin) {
        doc.font('NotoLatin');
      } else {
        doc.font('Helvetica');
      }
      doc.text(tok.text, {
        continued: !isLast,
        lineGap
      });
    });
  });
}

function renderSectionHeader(doc, title, fonts) {
  doc.moveDown(0.6);
  doc
    .font(fonts.hasLatin ? 'NotoLatin' : 'Helvetica-Bold')
    .fontSize(12)
    .fillColor('#B45309')
    .text(title);
  doc
    .moveTo(doc.page.margins.left, doc.y + 2)
    .lineTo(doc.page.width - doc.page.margins.right, doc.y + 2)
    .strokeColor('#E5E7EB')
    .lineWidth(0.75)
    .stroke();
  doc.moveDown(0.4);
}

function generateComplaintPdfBuffer(draftData) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 48,
      info: {
        Title: `Namma Evidence Complaint Draft - ${draftData?.sections?.caseCode || 'CASE'}`,
        Author: 'Namma Evidence (Support Tool)'
      }
    });

    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const fonts = registerFonts(doc);
    const s = draftData.sections || {};

    doc.font(fonts.hasLatin ? 'NotoLatin' : 'Helvetica-Bold').fontSize(17).fillColor('#111111');
    doc.text('NAMMA EVIDENCE — BILINGUAL COMPLAINT DRAFT', { align: 'left' });
    if (fonts.hasTamil) {
      doc.font('NotoTamil').fontSize(13).fillColor('#374151');
      doc.text('நம்ம ஆதாரம் — தமிழ் மற்றும் ஆங்கிலப் புகார் வரைவு');
    }
    doc.moveDown(0.3);
    doc.font(fonts.hasLatin ? 'NotoLatin' : 'Helvetica').fontSize(9).fillColor('#6B7280');
    doc.text(
      `Case Reference: ${s.caseCode || 'N/A'}   |   Generated: ${s.generatedAt || new Date().toISOString()}`
    );
    doc.text('DISCLAIMER: Support draft only, not legal advice. Verify all facts before filing.');
    doc.moveDown(0.6);

    renderSectionHeader(doc, 'To / பெறுநர் & Complainant / புகார்தாரர்', fonts);
    renderBilingualText(
      doc,
      `To: ${s.recipient || 'Cyber Crime Police Station / cybercrime.gov.in'}\nComplainant: ${s.complainantName || 'Pseudonym'}\nLocation: ${s.complainantCity || 'Tamil Nadu'}`,
      fonts
    );

    renderSectionHeader(doc, 'Subject / பொருள்', fonts);
    renderBilingualText(doc, `EN: ${s.subjectEn || ''}\nTA: ${s.subjectTa || ''}`, fonts);

    renderSectionHeader(doc, '1. What Happened (English) / நடந்த சம்பவம் (தமிழ்)', fonts);
    renderBilingualText(doc, s.whatHappenedTa || '', fonts);
    doc.moveDown(0.4);
    renderBilingualText(doc, s.whatHappenedEn || '', fonts);

    renderSectionHeader(doc, '2. When & Where / எப்போது மற்றும் எங்கே', fonts);
    renderBilingualText(doc, `${s.whenAndWhereTa || ''}\n${s.whenAndWhereEn || ''}`, fonts);

    renderSectionHeader(doc, '3. Suspected Account(s) / சந்தேகப்படும் கணக்கு விவரம்', fonts);
    renderBilingualText(doc, `${s.accusedDetailsTa || ''}\n${s.accusedDetailsEn || ''}`, fonts);

    renderSectionHeader(doc, '4. Digital Evidence & SHA-256 Hashes / டிஜிட்டல் ஆதாரங்கள்', fonts);
    renderBilingualText(doc, s.evidenceListTa || '', fonts, { fontSize: 9.5 });
    doc.moveDown(0.3);
    renderBilingualText(doc, s.evidenceListEn || '', fonts, { fontSize: 9.5 });

    renderSectionHeader(doc, '5. Impact / பாதிப்பு', fonts);
    renderBilingualText(doc, `${s.impactTa || ''}\n${s.impactEn || ''}`, fonts);

    renderSectionHeader(doc, '6. Requested Action / கோரப்படும் நடவடிக்கை', fonts);
    renderBilingualText(doc, `${s.requestedActionTa || ''}\n\n${s.requestedActionEn || ''}`, fonts);

    doc.end();
  });
}

function drawDraftWatermark(doc, fonts) {
  doc.save();
  doc.rotate(-35, { origin: [doc.page.width / 2, doc.page.height / 2] });
  doc
    .font(fonts.hasLatin ? 'NotoLatin' : 'Helvetica-Bold')
    .fontSize(26)
    .fillColor('#DC2626')
    .fillOpacity(0.14)
    .text(
      "DRAFT: requires the party's signature and legal review",
      40,
      doc.page.height / 2 - 20,
      { align: 'center', width: doc.page.width - 80 }
    );
  doc.restore();
  doc.fillOpacity(1);
}

function generateSection63PartAPdfBuffer(certData) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 48,
      info: {
        Title: `Section 63 BSA 2023 Part A Draft - ${certData.caseCode || 'CASE'}`,
        Author: 'Namma Evidence (Support Tool)'
      }
    });

    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const fonts = registerFonts(doc);
    drawDraftWatermark(doc, fonts);

    doc.font(fonts.hasLatin ? 'NotoLatin' : 'Helvetica-Bold').fontSize(15).fillColor('#111111');
    doc.text('SECTION 63 (BHARATIYA SAKSHYA ADHINIYAM, 2023) — PART A DRAFT');
    if (fonts.hasTamil) {
      doc.font('NotoTamil').fontSize(11).fillColor('#374151');
      doc.text('பிரிவு 63 (BSA 2023) — பகுதி A சான்றிதழ் வரைவு (வழக்கறிஞர் சரிபார்ப்பு அவசியம்)');
    }
    doc.moveDown(0.3);
    doc.font(fonts.hasLatin ? 'NotoLatin' : 'Helvetica').fontSize(9.5).fillColor('#B91C1C');
    doc.text("WATERMARK: DRAFT: requires the party's signature and legal review.");
    doc.fillColor('#4B5563').text(
      'NOTE: Check the current BSA 2023 Schedule on IndiaCode and consult a lawyer. Part B is to be completed by the expert and is NOT generated by this tool.'
    );

    renderSectionHeader(doc, 'Part A — Party & Electronic Record Details', fonts);
    renderBilingualText(
      doc,
      [
        `Case Reference: ${certData.caseCode || 'N/A'}`,
        `Party / Declarant Name: ${certData.partyName || '[REQUIRED: Fill party name]'}`,
        `Role / Relationship to Device: ${certData.partyRole || '[REQUIRED: Owner / User of device]'}`,
        `Address / Contact (if filing): ${certData.partyAddress || '[Optional / Fill before signing]'}`,
        `Device Make / Model / OS: ${certData.deviceDetails || '[REQUIRED: e.g., Android phone / Windows laptop]'}`,
        `Source Platform / URL / Account: ${certData.sourceDetails || '[REQUIRED: Platform & account]'}`,
        `Date & Time of Extraction / Capture: ${certData.captureDateTime || '[REQUIRED]'}`,
        `Hash Algorithm: ${certData.hashAlgorithm || 'SHA-256'}`,
        `Primary Hash Value: ${certData.hashValue || '[REQUIRED: Select evidence or enter SHA-256]'}`
      ].join('\n'),
      fonts
    );

    renderSectionHeader(doc, 'Statement Regarding Lawful Control & Working Condition', fonts);
    renderBilingualText(
      doc,
      certData.declarationText ||
        'I hereby state that the electronic record(s) described above were produced/captured from a computer or communication device regularly used and controlled by me in the ordinary course of activities, and the device was operating properly at the material time.',
      fonts
    );

    if (Array.isArray(certData.evidenceItems) && certData.evidenceItems.length > 0) {
      renderSectionHeader(doc, 'Referenced Digital Evidence Hashes (SHA-256)', fonts);
      const lines = certData.evidenceItems.map(
        (item, idx) =>
          `${idx + 1}. ${item.original_filename} | Seen: ${item.seen_at || 'N/A'} | SHA-256: ${item.sha256_hash}`
      );
      renderBilingualText(doc, lines.join('\n'), fonts, { fontSize: 9 });
    }

    renderSectionHeader(doc, 'Part B — Expert Section (Not Generated)', fonts);
    renderBilingualText(
      doc,
      'Part B (Expert certification under Section 63(4)(c) BSA 2023) is to be completed by the expert / forensic examiner. Namma Evidence never generates or signs Part B.',
      fonts,
      { fontSize: 9.5, color: '#6B7280' }
    );

    doc.moveDown(1.2);
    renderBilingualText(
      doc,
      'Signature of Party (Part A): ___________________________     Date: ______________\nPlace: ___________________________',
      fonts
    );

    doc.end();
  });
}

module.exports = {
  generateComplaintPdfBuffer,
  generateSection63PartAPdfBuffer,
  TAMIL_FONT_PATH,
  LATIN_FONT_PATH
};
