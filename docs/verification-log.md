# Verification Log
## SmartDocs Invoice Assistant

> **Status:** Sprint 7 — Completed  
> **Author:** Shreyas Deshmukh  
> **Model Tested:** `gemini-3-flash-preview`  
> **Automated Tests:** `npm test` — 48/48 passing (`src/lib/validation/validation.test.ts`: 44 tests, `src/app/api/extract/route.test.ts`: 4 tests)

---

## Test Invoice Results (Synthetic Non-Sensitive Fixtures)

All 6 synthetic fixtures are stored in `test-invoices/` (no real supplier or personal data committed). Test #7 re-uses fixture #1 to verify duplicate detection.

| # | Invoice | Format | Expected | AI Extracted | Validation Result | Correct? |
|---|---------|--------|----------|--------------|-------------------|----------|
| 1 | `01-clean-digital.pdf` | PDF | Normal extraction, no issues | `Acme Council Supplies Ltd`, `INV-2026-101`, `2026-11-20`, 2 line items, Subtotal £1,000.00, Tax £200.00, Grand Total £1,200.00 | `ready_for_review` (0 issues) | Yes |
| 2 | `02-scanned-invoice.jpg` | JPG | Image-based extraction (tilted + noisy scan) | `METRO PRINT SERVICES LTD`, `MP-4402`, `2026-11-18`, 1 line item, Subtotal £450.00, Tax £90.00, Grand Total £540.00 | `ready_for_review` (0 issues) | Yes |
| 3 | `03-poor-quality-photo.jpg` | JPG | Uncertain / blurry fields and ambiguous date flagged | `GREENFIELD LANDSCAPING`, `GFL-772`, `2026-04-03`, £850.00; AI flagged 8 fields `uncertain: true` (out of focus + ambiguous `03/04/2026`) | `needs_attention` (8 uncertainty issues) | Yes |
| 4 | `04-missing-invoice-number.pdf` | PDF | Missing-field detection | `Apex IT Consulting Ltd`, `invoiceNumber: null`, `2026-11-22`, Grand Total £1,500.00 | `needs_attention` (`Missing field: Invoice number`) | Yes |
| 5 | `05-incorrect-total.pdf` | PDF | Calculation mismatch detected | `BuildRight Contractors Ltd`, `BR-2026-099`, Subtotal £2,000.00, Tax £400.00, Grand Total £2,650.00 | `needs_attention` (`Total mismatch`: £2,400.00 vs £2,650.00, diff £250.00) | Yes |
| 6 | `06-multi-line-invoice.pdf` | PDF | Multi-line extraction & totals | `Civic Office Equipment plc`, `COE-2026-508`, 5 line items, Subtotal £1,575.00, Tax £315.00, Grand Total £1,890.00 | `ready_for_review` (0 issues) | Yes |
| 7 | `01-clean-digital.pdf` (2nd upload) | PDF | Duplicate warning | Matches stored `Acme Council Supplies Ltd` + `INV-2026-101` + £1,200.00 | `possible_duplicate` | Yes |

### Real-World Observation (Personal Amazon.in PDF — Local Only, Not Committed)
During Sprint 4/5 testing on a multi-page Amazon.in GST PDF (`invoice (1).pdf`), we observed two important edge cases:
1. **Multi-invoice PDF:** Page 1 was the watch invoice (`HYD3-133589`, ₹5,355.85) and Page 2 was a separate COD fee invoice (`POD-27-201785975`, ₹17.00). The AI extracted Page 1 cleanly and recorded Page 2 in `AI Notes` without mixing totals.
2. **Pre-discounted subtotal:** Amazon India prints `Unit Price` (pre-discount), `Discount`, and `Net Amount` (post-discount), so `subtotal` was already net of discount. Our initial Sprint 4 inline check double-subtracted the discount and raised a false `Total mismatch`. In Sprint 5, `validateCalculations` was updated to support both Layout A (`subtotal + tax = grandTotal`) and Layout B (`subtotal + tax - discount = grandTotal`), eliminating that false positive.

---

## Additional Checks

| Check | Result | Verification Method & Notes |
|-------|--------|-----------------------------|
| Unsupported file type (`.docx`) | Pass (HTTP 415) | Automated test in `src/app/api/extract/route.test.ts`; client also blocks via `useFileUpload.ts` |
| Corrupted / empty PDF (0 bytes) | Pass (HTTP 400) | Automated test in `src/app/api/extract/route.test.ts`; client also blocks via `useFileUpload.ts` |
| Oversized file (>10 MB) | Pass (HTTP 413) | Automated test in `src/app/api/extract/route.test.ts`; client also blocks via `useFileUpload.ts` |
| Missing file in form data | Pass (HTTP 400) | Automated test in `src/app/api/extract/route.test.ts` |
| AI API failure / retired model | Pass (Fixed) | Initially `gemini-1.5-flash` returned 404 and `friendlyError` masked it as a network error (`msg.includes("fetch")`). Fixed default to `gemini-3-flash-preview` and narrowed network check to `fetch failed`. |
| Rounding difference (£0.01) | Pass | Automated test in `src/lib/validation/validation.test.ts` (`ROUNDING_TOLERANCE = 0.02`) |
| Duplicate formatting (`INV-001` vs `inv 001`) | Pass | Automated test in `src/lib/validation/validation.test.ts` (`normalise`) |
| Refresh — confirm saved records persist | Pass | `localStorage` persistence implemented in `src/lib/storage/index.ts` and verified in Review/Dashboard/History |
| Edit a field — confirm validation updates | Pass | `EditableField` in `src/app/review/[id]/page.tsx` calls `revalidate()` after every save |
| Mobile layout | Pass (Code) | Responsive Tailwind grid (`grid-cols-1 lg:grid-cols-2`, `hidden md:table-cell`, `sm:flex-row`) |
