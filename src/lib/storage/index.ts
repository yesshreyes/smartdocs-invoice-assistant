/**
 * src/lib/storage/index.ts
 *
 * Browser-local storage layer for SmartDocs Invoice Assistant.
 *
 * Implementation: localStorage (synchronous, zero setup, adequate for prototype)
 * Upgrade path: replace with IndexedDB for larger datasets or offline-first use.
 *
 * Keys used:
 *   "smartdocs:invoices"      → JSON array of StoredInvoice (all invoice records)
 *   "smartdocs:preview:<id>"  → base64 data URL of image invoices only
 *                               (PDFs omitted — typically too large for localStorage)
 *
 * All functions are safe to call during SSR (they check for window availability).
 * All functions handle JSON parse errors and storage quota errors gracefully.
 *
 * API:
 *   getAllInvoices()           → StoredInvoice[]
 *   getInvoice(id)             → StoredInvoice | null
 *   saveInvoice(invoice)       → void
 *   updateInvoiceStatus(id, status) → void
 *   updateCorrections(id, corrections) → void
 *   deleteInvoice(id)          → void
 *   clearAllInvoices()         → void
 *   savePreview(id, dataUrl)   → void
 *   getPreview(id)             → string | null
 */

import type { StoredInvoice, InvoiceStatus, ExtractedInvoice } from "@/lib/types";

// ── Types ─────────────────────────────────────────────────────────────────────

/**
 * Fields the clerk can correct on the extracted invoice.
 * These are stored separately from the original AI extraction
 * so we can always show both values side-by-side.
 */
export interface InvoiceCorrections {
  vendorName?: string;
  vendorAddress?: string;
  vendorTaxId?: string;
  invoiceNumber?: string;
  invoiceDate?: string;
  dueDate?: string;
  currency?: string;
  subtotal?: number;
  taxAmount?: number;
  discount?: number;
  grandTotal?: number;
}

/**
 * Extended stored record with clerk corrections and review notes.
 * Extends StoredInvoice from types.ts.
 */
export interface FullStoredInvoice extends StoredInvoice {
  corrections: InvoiceCorrections;
  reviewedAt: string | null;   // ISO 8601 timestamp when clerk took action
  reviewNote: string | null;   // Optional free-text note from clerk
}

// ── Storage keys ──────────────────────────────────────────────────────────────

const INVOICES_KEY = "smartdocs:invoices";
const PREVIEW_PREFIX = "smartdocs:preview:";

// ── Safety helpers ────────────────────────────────────────────────────────────

function isClient(): boolean {
  return typeof window !== "undefined";
}

function readRaw(): string | null {
  if (!isClient()) return null;
  try {
    return localStorage.getItem(INVOICES_KEY);
  } catch {
    return null;
  }
}

function writeRaw(data: FullStoredInvoice[]): void {
  if (!isClient()) return;
  try {
    localStorage.setItem(INVOICES_KEY, JSON.stringify(data));
  } catch (err) {
    // QuotaExceededError — notify caller via console; UI shows a banner in Sprint 6
    console.error("[storage] localStorage quota exceeded:", err);
    throw new Error(
      "Storage is full. Please clear some invoice history to continue."
    );
  }
}

// ── Core CRUD ─────────────────────────────────────────────────────────────────

/**
 * Load all invoices from localStorage, newest first.
 * Returns an empty array on any parse error.
 */
export function getAllInvoices(): FullStoredInvoice[] {
  const raw = readRaw();
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as FullStoredInvoice[];
    // Sort newest first by uploadedAt
    return parsed.sort(
      (a, b) =>
        new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime()
    );
  } catch {
    return [];
  }
}

/**
 * Load a single invoice by ID. Returns null if not found.
 */
export function getInvoice(id: string): FullStoredInvoice | null {
  return getAllInvoices().find((inv) => inv.id === id) ?? null;
}

/**
 * Save a new invoice record (or overwrite if the ID already exists).
 * Merges corrections and review fields with defaults if not provided.
 */
export function saveInvoice(
  extracted: ExtractedInvoice,
  validationStatus: InvoiceStatus,
  issues: import("@/lib/types").ValidationIssue[]
): void {
  const all = getAllInvoices();

  const record: FullStoredInvoice = {
    id: extracted.id,
    uploadedAt: extracted.uploadedAt,
    fileName: extracted.fileName,
    status: validationStatus,
    extracted,
    validation: { status: validationStatus, issues },
    corrections: {},
    reviewedAt: null,
    reviewNote: null,
  };

  // Replace existing record with the same id, or prepend new one
  const idx = all.findIndex((inv) => inv.id === extracted.id);
  if (idx >= 0) {
    all[idx] = record;
  } else {
    all.unshift(record);
  }

  writeRaw(all);
}

/**
 * Update the review status of an invoice (e.g. "reviewed" or "flagged").
 */
export function updateInvoiceStatus(
  id: string,
  status: InvoiceStatus,
  reviewNote?: string
): void {
  const all = getAllInvoices();
  const idx = all.findIndex((inv) => inv.id === id);
  if (idx < 0) return;

  all[idx] = {
    ...all[idx],
    status,
    reviewedAt: new Date().toISOString(),
    reviewNote: reviewNote ?? all[idx].reviewNote,
  };

  writeRaw(all);
}

/**
 * Save clerk corrections for a specific invoice.
 * Merges with existing corrections (partial updates are OK).
 */
export function updateCorrections(
  id: string,
  corrections: InvoiceCorrections
): void {
  const all = getAllInvoices();
  const idx = all.findIndex((inv) => inv.id === id);
  if (idx < 0) return;

  all[idx] = {
    ...all[idx],
    corrections: { ...all[idx].corrections, ...corrections },
  };

  writeRaw(all);
}

/**
 * Remove a single invoice record (and its preview).
 */
export function deleteInvoice(id: string): void {
  const all = getAllInvoices().filter((inv) => inv.id !== id);
  writeRaw(all);
  if (isClient()) {
    try {
      localStorage.removeItem(`${PREVIEW_PREFIX}${id}`);
    } catch {
      // Ignore
    }
    void deleteFilePreviewBlob(id);
  }
}

/**
 * Remove all invoice records and all previews.
 * Used by the "Clear data" option.
 */
export function clearAllInvoices(): void {
  if (!isClient()) return;
  try {
    // Remove all smartdocs keys
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith("smartdocs:")) keys.push(key);
    }
    keys.forEach((k) => localStorage.removeItem(k));
    void clearFilePreviewBlobs();
  } catch {
    // Ignore
  }
}

// ── Preview storage ───────────────────────────────────────────────────────────

/**
 * Store an image preview (base64 data URL) for an invoice.
 * Not used for PDFs — too large for localStorage.
 * Silently swallows quota errors (preview is optional).
 */
export function savePreview(id: string, dataUrl: string): void {
  if (!isClient()) return;
  try {
    localStorage.setItem(`${PREVIEW_PREFIX}${id}`, dataUrl);
  } catch {
    // Quota exceeded — preview won't be stored, extraction still works
    console.warn("[storage] Could not save invoice preview — storage may be full.");
  }
}

/**
 * Retrieve a stored image preview. Returns null if not found.
 */
export function getPreview(id: string): string | null {
  if (!isClient()) return null;
  try {
    return localStorage.getItem(`${PREVIEW_PREFIX}${id}`);
  } catch {
    return null;
  }
}

// ── IndexedDB Blob preview storage (supports PDFs & large images) ─────────────

const IDB_NAME = "smartdocs-previews";
const IDB_STORE = "files";

function openPreviewDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) {
        req.result.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Store a raw File/Blob (PDF or image) in IndexedDB so it can be previewed
 * side-by-side on the Review page without hitting localStorage's 5 MB limit.
 */
export async function saveFilePreviewBlob(id: string, blob: Blob): Promise<void> {
  if (!isClient() || typeof indexedDB === "undefined") return;
  try {
    const db = await openPreviewDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(blob, id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Non-fatal — extraction and metadata still work
  }
}

/**
 * Retrieve a stored File/Blob preview from IndexedDB.
 */
export async function getFilePreviewBlob(id: string): Promise<Blob | null> {
  if (!isClient() || typeof indexedDB === "undefined") return null;
  try {
    const db = await openPreviewDb();
    const blob = await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(id);
      req.onsuccess = () => resolve((req.result as Blob | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return blob;
  } catch {
    return null;
  }
}

async function deleteFilePreviewBlob(id: string): Promise<void> {
  if (!isClient() || typeof indexedDB === "undefined") return;
  try {
    const db = await openPreviewDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }
}

async function clearFilePreviewBlobs(): Promise<void> {
  if (!isClient() || typeof indexedDB === "undefined") return;
  try {
    const db = await openPreviewDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }
}

// ── Dashboard stats ───────────────────────────────────────────────────────────

export interface DashboardStats {
  total: number;
  needsAttention: number;
  possibleDuplicates: number;
}

/**
 * Compute summary stats for the dashboard from stored invoices.
 */
export function getDashboardStats(): DashboardStats {
  const all = getAllInvoices();
  return {
    total: all.length,
    needsAttention: all.filter((i) => i.status === "needs_attention").length,
    possibleDuplicates: all.filter((i) => i.status === "possible_duplicate").length,
  };
}
