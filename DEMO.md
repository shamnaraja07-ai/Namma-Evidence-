# Namma Evidence — 2-Minute Demo Click Path

Follow these steps to demonstrate every core capability end to end:

1. **Landing & Safety Features (`0:00 – 0:20`)**
   - Open `http://localhost:5173`.
   - Point out the top emergency banner (`112` / `181`), the persistent **Quick exit** button (also triggered by pressing `Esc` twice), and the **தமிழ் / English** toggle in the header.
   - Click **Try demo case** (`NE-DEMO-2026`) — notice the clearly labelled **SYNTHETIC DEMO CASE** banner (college student, fake Instagram account `@priya.official.fake99`, threatening Tanglish messages).

2. **Incident Intake & Tamil/Tanglish AI Screening (`0:20 – 0:45`)**
   - Open the **Incident** tab.
   - Paste or speak (via `ta-IN` mic button) a Tanglish message such as:
     `@fake_acc 5000 Rs GPay pannu illana un photo viral panniduven. Kolluven.`
   - Click **Preview AI Screening** (or **Save Incident & Screen**).
   - Point out the detected language (`tanglish`), highlighted trigger phrases, extracted `@username`, the mandatory disclaimer (*"Automated screening result, not a legal finding."*), and click **Accept** or **Edit** on an indicator.

3. **Encrypted Evidence Vault & SHA-256 Integrity (`0:45 – 1:10`)**
   - Open the **Evidence** tab.
   - Select any `.png`, `.pdf`, or `.txt` file — observe the browser immediately computing the **SHA-256** hash via Web Crypto before upload.
   - Fill platform/sender/notes and click **Verify Hash & Encrypt into Vault**.
   - Click **Verify integrity** on any evidence card to confirm green **Verified** status (and note how AES-256-GCM detects any disk modification as **Tamper alert**).

4. **Victim Timeline & Hash-Chained Audit Log (`1:10 – 1:25`)**
   - Open the **Timeline** tab.
   - Filter events by platform/type or add a manual event, then scroll to **Tamper-Evident Audit Log** and click **Verify log chain** to prove all actions are hash-chained and intact.

5. **Bilingual Complaint PDF & Section 63 Part A Draft (`1:25 – 1:45`)**
   - Open the **Complaint** tab -> click **Generate / Refresh from Case Data** -> edit any Tamil or English text -> click **Export Complaint PDF (Noto Sans Tamil)**.
   - Open the **Certificate** tab -> pick a vault file to prefill SHA-256 & source details -> note missing-field warnings and the **Part B is to be completed by the expert** notice -> click **Export Part A PDF (Watermarked Draft)**.

6. **Next-Step Guidance & Privacy Controls (`1:45 – 2:00`)**
   - Open **Next steps** -> toggle situation checkboxes (e.g. *Online threats*, *College setting*) to see tailored helplines (`112`, `181`, `1930`, `cybercrime.gov.in`, `StopNCII.org`, `ICC`) and save a filing acknowledgement number.
   - Open **Privacy** -> show **Download Full Case ZIP**, retention auto-delete policy, and permanent deletion confirmation.
