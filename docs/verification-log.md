# Verification Log
## SmartDocs Invoice Assistant

> **Status:** Sprint 7 — to be completed  
> **Author:** Shreyas Deshmukh

---

## Test Invoice Results

| # | Invoice | Format | Expected | AI Extracted | Validation Result | Correct? |
|---|---------|--------|----------|--------------|-------------------|---------|
| 1 | Clean digital PDF | PDF | Normal extraction | TBC | TBC | TBC |
| 2 | Scanned invoice | JPG | Image-based extraction | TBC | TBC | TBC |
| 3 | Poor quality photo | JPG | Uncertain fields flagged | TBC | TBC | TBC |
| 4 | Missing invoice number | PDF | Missing-field detection | TBC | TBC | TBC |
| 5 | Incorrect total | PDF | Calculation mismatch | TBC | TBC | TBC |
| 6 | Duplicate upload | PDF | Duplicate warning | TBC | TBC | TBC |
| 7 | Multi-line invoice | PDF | Line items and totals | TBC | TBC | TBC |

---

## Additional Checks

| Check | Result | Notes |
|-------|--------|-------|
| Unsupported file type (.docx) | TBC | |
| Corrupted / empty PDF | TBC | |
| Oversized file (>10 MB) | TBC | |
| Network off during extraction | TBC | |
| AI API failure | TBC | |
| Missing JSON fields in AI response | TBC | |
| Rounding difference (£0.01) | TBC | |
| Refresh — confirm saved records persist | TBC | |
| Edit a field — confirm validation updates | TBC | |
| Mobile layout | TBC | |

---

_Results to be filled in during Sprint 7_
