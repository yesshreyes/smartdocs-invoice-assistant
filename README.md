# The Invoice That Almost Got Paid
## SmartDocs Invoice Assistant — Shreyas Deshmukh

> **Live demo:** https://smartdocs-invoice-assistant.vercel.app/  
> **GitHub:** _link added after push_  
> **Demo video:** _link added in Sprint 8_

---

## The problem, in my words

_Sprint 8 — to be completed_

## Questions I asked (and the answers), and questions I'd still ask

See [`docs/questions-and-assumptions.md`](docs/questions-and-assumptions.md)

## Assumptions I made

See [`docs/questions-and-assumptions.md`](docs/questions-and-assumptions.md) Section 2.

## What I built and how to run it

### Tech stack
- **Framework:** Next.js 15 (App Router, TypeScript)
- **Styling:** Tailwind CSS v4
- **AI:** Google Gemini Flash (vision model, server-side only)
- **Schema validation:** Zod
- **Business logic:** Pure TypeScript functions
- **Testing:** Vitest
- **Storage:** localStorage / IndexedDB (browser-local, prototype only)
- **Hosting:** Vercel (free tier)

### Local setup

```bash
git clone https://github.com/<your-username>/smartdocs-invoice-assistant
cd smartdocs-invoice-assistant
npm install

# Create your environment file
cp .env.example .env.local
# Edit .env.local and add your GEMINI_API_KEY

npm run dev
# Open http://localhost:3000
```

### Security decisions
- The Gemini API key lives only in `.env.local` (local) or Vercel environment variables (production).
- It is never referenced in any client-side file.
- Uploaded invoice files are never stored on the server — processed in memory, then discarded.
- File size is validated on both client and server (10 MB limit).

### Architecture

```
Browser (React / Next.js)
  |-- Dashboard (/)
  |-- Upload (/upload)
  |-- Review (/review/[id])
  |-- History (/history)
        |
        v (fetch POST)
API route: /api/extract  ← API key lives here, server-side only
        |
        v
Google Gemini Flash (vision model)
        |
        v (structured JSON + Zod validation)
Domain logic (lib/validation/) ← pure functions, no React/AI imports
        |
        v
localStorage / IndexedDB (browser storage)
```

## How I checked it works

See [`docs/verification-log.md`](docs/verification-log.md)

## How I used AI tools

_Sprint 8 — to be completed_

## What I'd do next

- Supplier master list / vendor matching
- Payment system integration and CSV export
- Authentication and role-based approval (clerk / supervisor)
- Audit log
- Secure cloud storage and database (replace localStorage)
- Fuzzy duplicate matching (edit distance)
- Support for more languages and currencies
- Batch upload
- Better OCR fallback for very poor scans
- Confidence calibration testing

## Demo

_Sprint 8 — 3-5 minute video link to be added_
