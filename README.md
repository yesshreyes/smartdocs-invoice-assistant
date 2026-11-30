# The Invoice That Almost Got Paid: Shreyas Deshmukh

> **Live demo:** https://smartdocs-invoice-assistant.vercel.app/  
> **GitHub:** https://github.com/yesshreyes/smartdocs-invoice-assistant  
> **Demo video:** https://drive.google.com/file/d/17nTVyiK6789btOadRfMNWrwWBmAvVsrd/view?usp=sharing

---

## The problem, in my words

A city council accounts team receives hundreds of supplier invoices every week as digital PDFs, scanned documents, and phone photos. Staff manually retype every field into the payment system, which leads to predictable, expensive mistakes:

- **Manual data-entry errors** (typos in invoice numbers, dates, or vendor names)
- **Incorrect invoice totals** slipping through without line-by-line verification
- **Missing or ambiguous information** (e.g., missing invoice numbers or `03/04/2026` dates)
- **Duplicate payments** (paying the same supplier invoice twice because it arrived again or was formatted slightly differently like `INV-001` vs `inv 001`)
- **No triage signal** showing which invoices are clean and which need a closer look

**How this tool solves it:**  
Instead of letting an AI model "decide" whether to pay an invoice, the app enforces a strict separation of responsibilities:

> **AI extracts information → Deterministic TypeScript validates it → The human clerk makes the final decision.**

Every status badge explicitly reminds the clerk that **nothing in this tool authorises payment**.

---

## Questions I asked (and the answers), and questions I'd still ask

Before writing code in Sprint 0, I documented 21 discovery questions for the council's accounts team in [`docs/questions-and-assumptions.md`](docs/questions-and-assumptions.md). Since no council stakeholder was available to answer them during the challenge, **all 21 remain open** and development proceeded under explicit assumptions.

Key questions I would still ask before taking this to production:
- **Data privacy (blocking):** Can supplier invoices be sent to a third-party cloud vision API under UK GDPR / council policy, or is an on-premises model required?
- **Supplier master list:** Is there an approved-vendor database we should match extracted supplier names against?
- **Duplicate rules & payment system:** How does the council define a duplicate, and what format (CSV / API) does the downstream payment system expect?
- **Approval workflow:** Is there a supervisor sign-off threshold (e.g., above ₹50,000 / £5,000), and how long must invoice files/metadata be retained?

---

## Assumptions I made

Full rationale is in [`docs/questions-and-assumptions.md`](docs/questions-and-assumptions.md) (Section 2). Summary:

| Area | Assumption | Why |
|---|---|---|
| **Language** | English invoices only | Avoids multilingual prompt complexity in the prototype |
| **File formats & size** | PDF, JPG, JPEG, PNG up to **10 MB** | Covers digital PDFs, scans, and phone photos within serverless/API limits |
| **Currencies** | **INR (₹) and GBP (£)** supported; extracted ISO currency preserved | Covers Indian Rupees (₹) and UK Pounds (£) without hardcoding a narrow whitelist |
| **Dates** | Normalised to ISO `YYYY-MM-DD`; ambiguous dates flagged | Prevents silent day/month swaps (`03/04/2026`) |
| **Supplier database** | None available | Duplicate checks compare against previously processed invoices only |
| **Duplicate definition** | Same normalised vendor name + normalised invoice number | Catches formatting variants (`INV-001` vs `inv 001`); amount/date used as supporting signal |
| **Storage & privacy** | Files processed in memory on server and discarded; metadata + corrections stored in browser `localStorage` | Zero server-side document retention for the prototype |
| **Low confidence** | AI flags uncertain fields (`uncertain: true` + note); clerk must verify | AI confidence is treated as a hint, never proof |
| **Payment integration** | None — tool never approves or triggers payment | Keeps scope safe and human-controlled |

---

## What I built and how to run it

### Screenshots

## Screenshots

<table>
  <tr>
    <td align="center" width="50%">
      <strong>Dashboard</strong><br/>
      <img src="docs/screenshots/Dashboard.png" width="420" alt="Dashboard"/>
    </td>
    <td align="center" width="50%">
      <strong>Upload & Preview</strong><br/>
      <img src="docs/screenshots/Upload.png" width="420" alt="Upload and Preview"/>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <strong>Review — Original & Validation</strong><br/>
      <img src="docs/screenshots/Review1.png" width="420" alt="Review page top"/>
    </td>
    <td align="center" width="50%">
      <strong>Review — Financial Summary & Actions</strong><br/>
      <img src="docs/screenshots/Review2.png" width="420" alt="Review page bottom"/>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <strong>Invoice History</strong><br/>
      <img src="docs/screenshots/History.png" width="420" alt="Invoice history"/>
    </td>
    <td></td>
  </tr>
</table>

### Tech stack
- **Framework:** Next.js 15 (App Router, TypeScript)
- **Styling:** Tailwind CSS v4
- **AI Vision Extraction:** Google Gemini (`gemini-3-flash-preview` via `@google/generative-ai`, server-side only)
- **Schema Validation:** Zod (`InvoiceExtractionSchema`)
- **Domain / Business Logic:** Pure TypeScript functions in `src/lib/validation/`
- **Testing:** Vitest (48 unit tests across validation and API upload checks)
- **Persistence:** Browser `localStorage` (`src/lib/storage/index.ts`)
- **Hosting:** Vercel (free tier)

### Architecture

```mermaid
flowchart TD
    A["Client UI - Next.js"] --> B["API Route - File Validation"]
    B --> C["Gemini AI - Invoice Extraction"]
    C --> D["Zod - Schema Validation"]
    D --> E["Business Validation Engine"]
    E --> F["Browser Storage - localStorage"]
    F --> G["Clerk Reviews and Edits"]
    G --> E
```

### Local setup

```bash
git clone https://github.com/yesshreyes/smartdocs-invoice-assistant.git
cd smartdocs-invoice-assistant
npm install

# Create your local environment file
cp .env.example .env.local
# Edit .env.local and add your GEMINI_API_KEY from https://aistudio.google.com/app/apikey

npm run dev
# Open http://localhost:3000
```

Run tests and type-checking:
```bash
npm test            # Runs 48 Vitest unit tests (no API key required)
npx tsc --noEmit    # Strict TypeScript check
npm run build       # Production build check
```

### Security & design choices
- **Secret isolation:** `GEMINI_API_KEY` is read only in `src/lib/ai/index.ts` on the server; never exposed to client bundles or Git.
- **No server-side file retention:** Uploaded files are converted to base64 in memory, sent to Gemini, and discarded immediately.
- **Dual-layer upload validation:** File type (PDF, JPG, JPEG, PNG), empty-file (0 bytes), and size (10 MB) are enforced on both client (`useFileUpload.ts`) and server (`/api/extract/route.ts`), plus basic per-IP rate limiting (10 req/min).
- **Audit trail on edits:** Original AI-extracted values are never overwritten; clerk edits are stored separately in `corrections`, badged `✏ Corrected`, and re-validated live.
- **Known limits:** `localStorage` is per-browser/device; PDFs aren't previewed inline after navigating away from `/upload` (too large for `localStorage`); line items are read-only on `/review/[id]` while header/summary fields are editable.

---

## How I checked it works

Full details are recorded in [`docs/verification-log.md`](docs/verification-log.md).

- **Automated unit tests (`npm test` — 48/48 passing):**
  - `src/lib/validation/validation.test.ts` (44 tests): required fields, calculation checks (including both pre-discounted and separate-discount layouts), `0.02` rounding tolerance (e.g. ₹0.02), uncertainty surfacing, duplicate normalisation (`INV-001` vs `inv 001` vs `INV001`), and status priority.
  - `src/app/api/extract/route.test.ts` (4 tests): missing file (`400`), empty 0-byte PDF (`400`), unsupported `.docx` (`415`), oversized >10 MB (`413`).
- **Real AI extraction tests (`test-invoices/` — 6 synthetic non-sensitive fixtures + duplicate test):**
  1. `01-clean-digital.pdf` → clean extraction, `ready_for_review`
  2. `02-scanned-invoice.jpg` (tilted/noisy scan) → accurate image extraction, `ready_for_review`
  3. `03-poor-quality-photo.jpg` (blurry/low-contrast + `03/04/2026`) → AI flagged 8 fields `uncertain: true`, `needs_attention`
  4. `04-missing-invoice-number.pdf` → `invoiceNumber: null` caught as `Missing field: Invoice number`
  5. `05-incorrect-total.pdf` → £2,000 + £400 vs £2,650 caught as `Total mismatch` (diff £250.00)
  6. `06-multi-line-invoice.pdf` → 5 line items + totals extracted accurately
  7. Duplicate re-upload of `01-clean-digital.pdf` → flagged `possible_duplicate`
- **Real-world edge case caught & fixed:** Testing a multi-page Amazon.in GST PDF revealed that some invoices print a **post-discount** `Subtotal` alongside a `Discount` column. My initial formula subtracted the discount twice and raised a false mismatch; updating `validateCalculations` to accept both `subtotal + tax ≈ grandTotal` and `subtotal + tax - discount ≈ grandTotal` fixed it cleanly.

---

## How I used AI tools

I don't specialize in web development, so I used AI tools intentionally as an engineering force multiplier while following a structured **Agile sprint-by-sprint methodology** (Sprints 0 through 8):

- **Prompt & roadmap design with ChatGPT:** Before writing code, I used ChatGPT to structure the problem statement into an 8-sprint Agile roadmap with clear architectural boundaries, security rules, and acceptance criteria—creating a well-scoped master prompt ([full sprint-wise prompt](https://docs.google.com/document/d/1Kw4mSPYBiPdpnUthyF4kVD1hgqDahc1ArGdSAE-1lX0/edit?usp=sharing)) to guide Antigravity.
- **Sprint-by-sprint implementation in Antigravity:** Working inside Antigravity, I paired with **Gemini 4 Hydrogen** and **Claude Sonnet 4.6** to build one sprint at a time (Data Models & Gemini Vision extraction → Pure Validation Engine & Vitest suite → `localStorage` Persistence & Editable Review UI → Synthetic Testing & Documentation).
- **How I reviewed and verified AI-generated output:**
  - I never accepted code blindly—after every sprint I ran `npx tsc --noEmit`, `npm test`, and `npm run build` to verify type safety, tests, and production builds.
  - I tested real invoices end-to-end, which surfaced real issues AI output initially missed (for example, `gemini-1.5-flash` returning `404` while `friendlyError` masked it as a network error, and the pre-discounted subtotal false positive).
  - I kept all business validation in pure, dependency-free TypeScript functions so deterministic logic—not the LLM—controls risk flags.

---

## What I'd do next with more time

- **Supplier master list / vendor matching** against an approved council vendor register
- **Payment-system integration & CSV export** for approved/reviewed batches
- **Authentication and role-based approval** (clerk review vs. supervisor sign-off limits)
- **Immutable audit log** tracking every extraction, edit, and status change
- **Cloud storage & database** (e.g. Postgres + encrypted object storage) to replace browser `localStorage`
- **Fuzzy duplicate matching** (edit distance / Levenshtein) to catch near-duplicate vendor names
- **Multi-language & multi-currency support** with per-line-item tax reconciliation
- **Batch upload** for processing dozens of weekly invoices at once
- **OCR fallback** for severely degraded scans and **confidence calibration** across a larger invoice dataset

---

## Demo: https://drive.google.com/file/d/17nTVyiK6789btOadRfMNWrwWBmAvVsrd/view?usp=sharing
