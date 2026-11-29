# Questions and Assumptions
## SmartDocs Invoice Assistant — Sprint 0 Requirement Analysis

> **Status:** Draft — answers pending from city council accounts team  
> **Author:** Shreyas Deshmukh  
> **Date:** 2026-11-29

---

## 1. Questions for the City Council Accounts Team

The following questions were identified during Sprint 0 analysis. Without answers, development proceeds under the stated assumptions below.

### 1.1 Invoice Content & Formats

| # | Question | Why it matters |
|---|----------|----------------|
| Q1 | Are invoices always in English, or can they arrive in other languages? | Affects the AI prompt design and field-label matching. |
| Q2 | Which exact file formats are received — PDF (digital/searchable), PDF (scanned), JPG, PNG, WEBP, photos taken on phones? Can invoices span multiple pages? | Determines upload handling, preview logic, and whether single-page-only restrictions apply. |
| Q3 | What currencies and date formats are used? Is the council VAT-registered and dealing with both VAT-inclusive and VAT-exclusive invoices? | Affects normalisation rules, calculation tolerance, and flagging of ambiguous dates like `03/04/2026`. |
| Q4 | Is there a maximum file size that reflects what email or the council's document portal already enforces? | Helps set a sensible client and server limit. |
| Q5 | Do any invoices use multiple VAT/tax rates on the same document? | Affects how line-item tax totals are validated without false flags. |

### 1.2 Supplier & Reference Data

| # | Question | Why it matters |
|---|----------|----------------|
| Q6 | Is there an existing approved-supplier register or vendor master list to match extracted vendor names against? | A matched vendor list would let the tool flag unrecognised suppliers. Without it, vendor matching is impossible. |
| Q7 | Does each supplier have a fixed format for their invoice numbers (e.g. always `INV-YYYY-NNN`)? | Structural patterns would allow tighter validation of invoice number fields. |
| Q8 | Is a purchase order (PO) number always required, or only for some supplier types? | Determines whether a missing PO number is an error or expected. |

### 1.3 Duplicate Detection Rules

| # | Question | Why it matters |
|---|----------|----------------|
| Q9 | How does the council currently define a duplicate invoice — same vendor + invoice number, or also same amount, same date? | Defines the duplicate-detection logic precisely. |
| Q10 | Should the tool check for duplicates only within invoices processed by this tool, or should it also query a central payment system? | A payment-system query would catch invoices already paid outside the tool, but requires integration. |
| Q11 | Has the team kept records of the invoice that was paid twice? Understanding that case would directly inform what the duplicate check must catch. | Real-world anchor for the detection algorithm. |

### 1.4 Data Privacy & Security

| # | Question | Why it matters |
|---|----------|----------------|
| Q12 | Is sending invoice images to a third-party AI cloud service (e.g. Google Gemini or Anthropic Claude) permitted under council data-protection and UK GDPR policies? | This is a **blocking question**. If not permitted, the architecture must change to an on-premises or self-hosted model. |
| Q13 | Should uploaded invoice files be retained server-side for audit purposes, or deleted immediately after extraction? | Determines server-side storage architecture. The prototype stores nothing on the server. |
| Q14 | Who has access to the tool — all accounts staff, or only authorised clerks with login credentials? | Affects whether authentication is in scope. |
| Q15 | Is there a data retention policy for processed invoice metadata (how long, who can delete it)? | Affects localStorage/database design and a future "clear data" feature. |

### 1.5 Workflow & Approvals

| # | Question | Why it matters |
|---|----------|----------------|
| Q16 | Who are the actors — is it a single accounts clerk, or is there a clerk-then-supervisor workflow with approval limits (e.g. clerk up to £5,000, supervisor above)? | Determines whether a multi-role approval flow is in scope. |
| Q17 | What happens after a clerk marks an invoice as "reviewed"? Does it feed into a payment system automatically, or is it a manual handoff? | Determines whether payment-system integration is in scope. |
| Q18 | What format does the downstream payment system expect (CSV export, API, specific field names)? | Required for any future export feature. |
| Q19 | Is there a service-level agreement (SLA) on invoice processing time (e.g. pay within 30 days)? | A due-date proximity warning could be added if SLAs are tight. |

### 1.6 Volume & Performance

| # | Question | Why it matters |
|---|----------|----------------|
| Q20 | How many invoices arrive per week, and what is the peak daily volume? | Helps design rate limiting and assess whether a free AI API tier is realistic. |
| Q21 | Are there batch-upload requirements (multiple invoices at once), or is single-at-a-time acceptable for the prototype? | Batch upload is excluded from the prototype but would be a next step. |

---

## 2. Assumptions (Used When Answers Are Unavailable)

The following assumptions allow development to proceed. Each should be revisited when real answers are available.

| # | Question it covers | Assumption | Rationale |
|---|--------------------|------------|-----------|
| A1 | Q1 | Invoices are in **English only**. | Multilingual support requires a substantially more complex prompt and date/number normalisation. |
| A2 | Q2 | Accepted formats: **PDF, JPG, JPEG, PNG**. Multi-page PDFs are supported by sending the whole PDF to the vision model; only the first visible page's data is extracted for the prototype. | Phone photos (.jpg/.png) cover the scan-on-phone scenario without adding WEBP or HEIC. |
| A3 | Q2 | File size limit: **10 MB per upload**. | Balances large scanned PDFs against free-tier API payload limits. |
| A4 | Q3 | Primary currencies: **GBP and INR** (used in test invoices). The tool stores the extracted currency symbol without enforcing a whitelist. | Covers the two most likely currencies for the team without hardcoding all ISO codes. |
| A5 | Q3 | Dates are normalised to **ISO 8601 (YYYY-MM-DD)**. Dates that could be read in more than one way (e.g. `03/04/2026`) are flagged as ambiguous. | Avoids silent mis-entry of day/month. |
| A6 | Q5 | VAT is treated as a single rate per invoice for validation purposes. If multiple rates are detected, the total is flagged rather than rejected. | Prevents false failures on complex invoices without supporting multi-rate line-item tax. |
| A7 | Q6 | **No supplier master list exists**. Vendor matching is by normalised string comparison against previously processed invoices only. | Without a reference list, automated vendor validation is not possible. |
| A8 | Q8 | A missing PO number is a **flag ("Needs Attention")**, not an error that blocks review. | PO numbers are optional on many legitimate invoices. |
| A9 | Q9, Q10 | A **duplicate** is defined as: same normalised vendor name + same normalised invoice number. Same amount on the same date is a **supporting signal** shown in the warning. The tool only compares against invoices already processed by this tool (no payment-system link). | Keeps duplicate detection deterministic and reproducible. |
| A10 | Q12 | Sending invoice images to a third-party AI API (Gemini Flash) is **assumed permitted** for the prototype. The tool never retains uploaded files on the server; they are processed in memory and discarded immediately. | The assumption must be validated with the DPO before production use. |
| A11 | Q13 | Uploaded files are **not stored on the server**. Only extracted metadata and clerk corrections are stored, in the browser (localStorage/IndexedDB). | Minimises data-protection risk in the prototype. |
| A12 | Q14 | The prototype has **no authentication**. It is intended for a single trusted user on a trusted device. | Authentication is listed as a "next step" and is out of scope for the prototype. |
| A13 | Q16 | There is a **single clerk role**. No supervisor approval flow is implemented. | Multi-role workflow would require a backend database and authentication. |
| A14 | Q17, Q18 | The tool **never triggers or integrates with a payment system**. "Reviewed" is an internal status only. This is shown prominently in the UI. | Prevents accidental misuse and keeps scope manageable. |
| A15 | Q20 | The tool is designed for **low volume** (prototype use, not hundreds of invoices per hour). Rate limiting on the extraction endpoint is set at 10 requests per minute per IP. | Free AI API quotas and serverless cold-start times are unsuitable for high-throughput production use. |

---

## 3. Requirements Checklist

### Functional Requirements

- [x] Upload invoice as PDF, JPG, JPEG, or PNG (up to 10 MB)
- [x] Preview original file (image in `<img>`, PDF in `<embed>`)
- [x] Send file to server-side API route for AI extraction
- [x] Extract: vendor name, vendor address, vendor tax ID
- [x] Extract: invoice number, invoice date, due date, PO number, currency
- [x] Extract: line items (description, quantity, unit price, tax rate, line total)
- [x] Extract: subtotal, tax amount, discount, grand total
- [x] Per-field: `uncertain` flag and AI note when field is ambiguous
- [x] Validate required fields (vendor name, invoice number, date, currency, grand total)
- [x] Validate line totals (quantity × unit price ≈ line total, within tolerance)
- [x] Validate financial summary (subtotal + tax − discount ≈ grand total, within tolerance)
- [x] Flag ambiguous dates
- [x] Detect possible duplicates against stored invoices
- [x] Assign review status: **Ready for review / Needs attention / Possible duplicate**
- [x] Display validation results with plain-English explanations (not just icons)
- [x] Allow clerk to edit any extracted field
- [x] Track original AI value vs. clerk-corrected value per field
- [x] Re-run validation after every edit
- [x] Mark invoice as "Reviewed" or "Flagged for investigation"
- [x] Save extracted data, corrections and status to localStorage/IndexedDB
- [x] Show history list (vendor, invoice number, date, status)
- [x] Load history and dashboard counts from stored records
- [x] Run duplicate detection against stored records
- [x] Clear data option with storage error handling

### Non-Functional Requirements

- [x] API key never exposed in client code or Git history
- [x] Uploaded files never stored on the server (processed in memory, discarded)
- [x] File type and size validated on client **and** server
- [x] Zod schema validation on all AI JSON responses
- [x] One retry on malformed AI JSON before returning a clear error
- [x] Graceful handling: timeouts, rate limits, network failures, API errors
- [x] Business logic as pure TypeScript functions (no UI/AI dependency)
- [x] Unit tests (Vitest) for all validation functions
- [x] Mobile-responsive layout (stacked on small screens)
- [x] Clear UI note: statuses do not authorise payment
- [x] HTTPS only (default on Vercel)

### Out of Scope (Prototype)

- Authentication and roles
- Supplier master list / vendor matching beyond processed invoices
- Payment system integration or export
- Batch upload
- Multilingual invoices
- Server-side file storage
- Audit log
- Fuzzy duplicate matching (beyond normalised string comparison)
- Multi-currency conversion

---

## 4. Required Invoice Fields

### Mandatory (missing = "Needs Attention")
1. Vendor name
2. Invoice number
3. Invoice date
4. Currency
5. Grand total

### Important but not blocking
6. Vendor address
7. Due date
8. Subtotal
9. Tax amount
10. Line items (at least one, if subtotal is present)

### Optional / Supporting
11. Vendor tax ID / VAT number
12. PO number
13. Discount
14. Per-line: quantity, unit price, tax rate

---

## 5. What "Safe to Approve" Means (and What It Does Not)

> **The tool never approves an invoice for payment.**

The tool assigns one of three statuses:

| Status | Meaning | Does it authorise payment? |
|--------|---------|---------------------------|
| **Ready for review** | No automated validation issues detected. All required fields present. All totals reconcile. No duplicate found. | ❌ No. A human must still review and approve. |
| **Needs attention** | One or more issues: missing required field, calculation mismatch, ambiguous date, AI uncertainty. | ❌ No. Human review is mandatory. |
| **Possible duplicate** | Same vendor + invoice number found in stored records. | ❌ No. Must be investigated before any payment decision. |

The clerk's actions are:
- **Mark as reviewed** — the clerk has checked the extracted data against the original and is satisfied.
- **Flag for investigation** — the clerk believes something is wrong and the invoice needs further examination.

Neither action triggers any payment.

---

## 6. Failure Scenarios to Handle

| Scenario | Expected tool behaviour |
|----------|------------------------|
| Blurry / low-resolution scan | Extract what is readable; mark unreadable fields as uncertain; status → Needs Attention |
| Missing invoice number | Required-field check fires; status → Needs Attention |
| Incorrect total on invoice | Calculation check fires with explanation; status → Needs Attention |
| Duplicate invoice uploaded | Possible-duplicate check fires with matching invoice details |
| Multi-page PDF | Whole PDF sent to vision model; extraction covers visible content; clerk should verify multi-page manually |
| Non-invoice file (e.g. a photo of a receipt or a contract) | AI returns nulls for most fields; required-field check fires; tool flags it |
| Unsupported file type (e.g. .docx, .xlsx) | Client-side validation rejects before upload |
| Corrupted or empty PDF | Server returns parsing error; displayed as extraction failure |
| File exceeds size limit | Client and server both reject with clear message |
| Network off during extraction | Timeout / network error caught; displayed with retry option |
| AI API failure / rate limit | Error caught; displayed with retry option; no silent failure |
| AI returns malformed JSON | One automatic retry; if still malformed, return structured error |
| AI returns JSON that fails Zod schema | Zod error logged; displayed as extraction failure with explanation |
| AI "hallucinates" a field value | Tool shows extracted value and uncertain flag; clerk must verify against original |

---

## 7. Architecture Decision Notes (Sprint 0)

These are decisions made before writing a line of code, to be revisited if requirements change.

1. **Vision model over OCR + parser:** Sending the raw PDF/image to a vision-capable model (Gemini Flash) is simpler than running a separate OCR step and then parsing text. It also handles scanned and digital PDFs uniformly.

2. **Server-side extraction only:** The browser never sees the AI API key. The `/api/extract` route receives the file, calls the AI, and returns only the structured JSON.

3. **Zod as the contract:** The AI prompt specifies the JSON schema; Zod enforces it. If the AI deviates, the error is caught and surfaced — never silently ignored.

4. **Pure validation functions:** All business logic (field checks, calculations, duplicate detection, status assignment) lives in `lib/validation/`. It has no imports from Next.js, React, or any AI library. This makes it trivially unit-testable with Vitest.

5. **Browser-local storage:** For the prototype, `localStorage`/`IndexedDB` is sufficient and avoids the need for a backend database, authentication, and server-side data retention — all of which carry data-protection implications.

6. **No floating-point currency arithmetic:** Line-item and total calculations use minor-unit integers (multiply by 100, compare as integers, then divide) to avoid IEEE 754 rounding surprises. A tolerance of ±2 minor units (£0.02) covers legitimate rounding differences.

---

*End of Sprint 0 — Questions and Assumptions*
