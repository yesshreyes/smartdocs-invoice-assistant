"use client";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import Card from "@/components/Card";

type FileState = {
  file: File;
  previewUrl: string;
} | null;

const ACCEPTED_TYPES = ["application/pdf", "image/jpeg", "image/png"];
const MAX_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

function friendlySize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function UploadPage() {
  const [fileState, setFileState] = useState<FileState>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  function validate(file: File): string | null {
    if (!ACCEPTED_TYPES.includes(file.type))
      return "Unsupported file type. Please upload a PDF, JPG, or PNG.";
    if (file.size > MAX_SIZE_BYTES)
      return `File is too large (${friendlySize(file.size)}). Maximum size is 10 MB.`;
    return null;
  }

  function handleFile(file: File) {
    const error = validate(file);
    if (error) {
      setValidationError(error);
      setFileState(null);
      return;
    }
    setValidationError(null);
    if (fileState?.previewUrl) URL.revokeObjectURL(fileState.previewUrl);
    setFileState({ file, previewUrl: URL.createObjectURL(file) });
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  }

  function handleRemove() {
    if (fileState?.previewUrl) URL.revokeObjectURL(fileState.previewUrl);
    setFileState(null);
    setValidationError(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  // Sprint 4: this will call /api/extract and redirect to /review/[id]
  function handleExtract() {
    router.push("/review/demo");
  }

  const isPdf = fileState?.file.type === "application/pdf";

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

      {/* Validation error */}
      {validationError && (
        <div className="rounded-md bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {validationError}
        </div>
      )}

      {/* Drop zone (only shown when no file selected) */}
      {!fileState && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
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
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
            }}
          />
        </div>
      )}

      {/* File selected: info + preview */}
      {fileState && (
        <Card title="Selected file">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-gray-900 truncate">
                {fileState.file.name}
              </p>
              <p className="text-xs text-gray-500 mt-0.5">
                {friendlySize(fileState.file.size)} &middot;{" "}
                {fileState.file.type}
              </p>
            </div>
            <button
              onClick={handleRemove}
              className="shrink-0 text-xs text-red-600 hover:underline font-medium"
            >
              Remove
            </button>
          </div>

          {/* Preview */}
          <div className="mt-4 rounded-md overflow-hidden border border-gray-200 bg-gray-50">
            {isPdf ? (
              <embed
                src={fileState.previewUrl}
                type="application/pdf"
                className="w-full h-96"
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={fileState.previewUrl}
                alt="Invoice preview"
                className="max-h-96 w-full object-contain p-2"
              />
            )}
          </div>
        </Card>
      )}

      {/* Action buttons */}
      {fileState && (
        <div className="flex gap-3">
          <button
            onClick={handleExtract}
            className="flex-1 py-2.5 rounded-md bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors"
          >
            Extract Invoice Data
          </button>
          <button
            onClick={handleRemove}
            className="px-4 py-2.5 rounded-md border border-gray-300 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
          >
            Cancel
          </button>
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
