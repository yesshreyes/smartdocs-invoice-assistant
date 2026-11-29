"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Card from "@/components/Card";
import { useFileUpload, friendlySize } from "@/hooks/useFileUpload";
import { saveInvoice, savePreview, getAllInvoices } from "@/lib/storage";
import { runAllValidations } from "@/lib/validation";
import type { ExtractedInvoice } from "@/lib/types";

type ExtractionState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string };

export default function UploadPage() {
  const {
    file,
    previewUrl,
    isDragging,
    validationError,
    inputRef,
    handleRemove,
    handleDrop,
    handleDragOver,
    handleDragLeave,
    handleInputChange,
  } = useFileUpload();

  const [extraction, setExtraction] = useState<ExtractionState>({
    status: "idle",
  });
  const router = useRouter();

  async function handleExtract() {
    if (!file) return;

    setExtraction({ status: "loading" });

    try {
      const body = new FormData();
      body.append("file", file);

      const res = await fetch("/api/extract", { method: "POST", body });
      const data = (await res.json()) as { invoice?: ExtractedInvoice; error?: string };

      if (!res.ok) {
        setExtraction({
          status: "error",
          message: data.error ?? `Server error (${res.status}). Please try again.`,
        });
        return;
      }

      if (!data.invoice) {
        setExtraction({
          status: "error",
          message: "Unexpected server response. Please try again.",
        });
        return;
      }

      const invoice = data.invoice;

      // ── 1. Run validation (with duplicate detection against stored invoices) ──
      const allStored = getAllInvoices();
      const { status, issues } = runAllValidations(invoice, allStored);

      // ── 2. Persist to localStorage ────────────────────────────────────────────
      try {
        saveInvoice(invoice, status, issues);
      } catch (storageErr) {
        // Storage full — warn but don't block the clerk from reviewing
        console.warn("[upload] Could not save invoice to storage:", storageErr);
      }

      // ── 3. Save image preview (not PDF — too large) ───────────────────────────
      if (file.type !== "application/pdf" && previewUrl) {
        try {
          // Convert blob URL → base64 for persistent storage
          const resp = await fetch(previewUrl);
          const blob = await resp.blob();
          const reader = new FileReader();
          reader.onloadend = () => {
            if (typeof reader.result === "string") {
              savePreview(invoice.id, reader.result);
            }
          };
          reader.readAsDataURL(blob);
        } catch {
          // Preview storage failure is non-fatal
        }
      }

      // ── 4. Also keep in sessionStorage for immediate access on Review page ────
      sessionStorage.setItem(`invoice:${invoice.id}`, JSON.stringify(invoice));

      router.push(`/review/${invoice.id}`);
    } catch {
      setExtraction({
        status: "error",
        message:
          "Network error — could not reach the server. Check your connection and try again.",
      });
    }
  }

  const isPdf = file?.type === "application/pdf";
  const isLoading = extraction.status === "loading";

  return (
    <div className="max-w-2xl space-y-6">
      {/* Page header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Upload Invoice</h1>
        <p className="mt-1 text-sm text-gray-500">
          Upload a PDF or image. The original document will appear beside the
          extracted data for verification.
        </p>
      </div>

      {/* Client-side validation error */}
      {validationError && (
        <div className="rounded-md bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          <strong>Invalid file:</strong> {validationError}
        </div>
      )}

      {/* API / network error */}
      {extraction.status === "error" && (
        <div className="rounded-md bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          <strong>Extraction failed:</strong> {extraction.message}
        </div>
      )}

      {/* Drop zone */}
      {!file && (
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          className={`flex flex-col items-center justify-center border-2 border-dashed rounded-lg p-12 text-center cursor-pointer transition-colors ${
            isDragging
              ? "border-blue-400 bg-blue-50"
              : "border-gray-300 hover:border-blue-400 hover:bg-gray-50 bg-white"
          }`}
        >
          <div className="text-5xl mb-3 select-none">📄</div>
          <p className="text-sm font-medium text-gray-700">
            Drag and drop an invoice here
          </p>
          <p className="text-xs text-gray-500 mt-1 mb-4">
            PDF, JPG, JPEG or PNG — max 10 MB
          </p>
          <span className="inline-flex items-center px-4 py-2 rounded-md bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors pointer-events-none">
            Browse files
          </span>
          <input
            ref={inputRef}
            type="file"
            accept=".pdf,.jpg,.jpeg,.png"
            className="hidden"
            onChange={handleInputChange}
          />
        </div>
      )}

      {/* File selected: info + preview */}
      {file && previewUrl && (
        <Card title="Selected file">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-gray-900 truncate">
                {file.name}
              </p>
              <p className="text-xs text-gray-500 mt-0.5">
                {friendlySize(file.size)} &middot; {file.type}
              </p>
            </div>
            <button
              onClick={() => {
                handleRemove();
                setExtraction({ status: "idle" });
              }}
              disabled={isLoading}
              className="shrink-0 text-xs text-red-600 hover:underline font-medium disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Remove
            </button>
          </div>

          {/* Preview */}
          <div className="mt-4 rounded-md overflow-hidden border border-gray-200 bg-gray-50">
            {isPdf ? (
              <embed
                src={previewUrl}
                type="application/pdf"
                className="w-full h-96"
                title="Invoice PDF preview"
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewUrl}
                alt="Invoice preview"
                className="max-h-96 w-full object-contain p-2"
              />
            )}
          </div>
        </Card>
      )}

      {/* Action buttons */}
      {file && (
        <div className="flex gap-3">
          <button
            onClick={handleExtract}
            disabled={isLoading}
            className="flex-1 py-2.5 rounded-md bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {isLoading ? (
              <>
                <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Extracting…
              </>
            ) : (
              "Extract Invoice Data"
            )}
          </button>
          <button
            onClick={() => {
              handleRemove();
              setExtraction({ status: "idle" });
            }}
            disabled={isLoading}
            className="px-4 py-2.5 rounded-md border border-gray-300 text-sm text-gray-700 hover:bg-gray-50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Loading detail */}
      {isLoading && (
        <div className="rounded-md bg-blue-50 border border-blue-200 px-4 py-3 text-sm text-blue-800">
          <strong>Extracting invoice data…</strong>
          <p className="mt-0.5 text-xs text-blue-600">
            The document is being analysed by AI. This usually takes 5–15 seconds.
          </p>
        </div>
      )}

      {/* Privacy notice */}
      <p className="text-xs text-gray-400">
        Files are processed securely on the server and are not stored. Only
        extracted metadata is saved locally in your browser.
      </p>
    </div>
  );
}
