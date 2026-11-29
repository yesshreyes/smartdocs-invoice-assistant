"use client";

import { useState, useRef, useEffect, useCallback } from "react";

// ── Constants ────────────────────────────────────────────────────────────────

export const ACCEPTED_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
] as const;

export type AcceptedMimeType = (typeof ACCEPTED_MIME_TYPES)[number];

export const MAX_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

// ── Validation ───────────────────────────────────────────────────────────────

type ValidationError = "invalid_type" | "too_large" | "empty_file";

const ERROR_MESSAGES: Record<ValidationError, (file: File) => string> = {
  invalid_type: (f) =>
    `"${f.name}" is not a supported format. Please upload a PDF, JPG or PNG.`,
  too_large: (f) =>
    `"${f.name}" is ${friendlySize(f.size)} — over the 10 MB limit. Please compress or split the file.`,
  empty_file: (f) =>
    `"${f.name}" appears to be empty or corrupted. Try re-exporting or rescanning it.`,
};

function validateFile(file: File): ValidationError | null {
  if (file.size === 0) return "empty_file";
  if (!ACCEPTED_MIME_TYPES.includes(file.type as AcceptedMimeType))
    return "invalid_type";
  if (file.size > MAX_SIZE_BYTES) return "too_large";
  return null;
}

export function friendlySize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ── Hook ─────────────────────────────────────────────────────────────────────

export type FileUploadResult = {
  file: File | null;
  previewUrl: string | null;
  isDragging: boolean;
  validationError: string | null;
  inputRef: React.RefObject<HTMLInputElement | null>;
  handleFile: (file: File) => void;
  handleRemove: () => void;
  handleDrop: (e: React.DragEvent<HTMLDivElement>) => void;
  handleDragOver: (e: React.DragEvent<HTMLDivElement>) => void;
  handleDragLeave: () => void;
  handleInputChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
};

export function useFileUpload(): FileUploadResult {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  // Track current objectURL in a ref so the unmount cleanup always sees it
  const urlRef = useRef<string | null>(null);

  // Revoke objectURL on unmount to prevent memory leaks
  useEffect(() => {
    return () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    };
  }, []);

  const setPreview = useCallback((newUrl: string | null) => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = newUrl;
    setPreviewUrl(newUrl);
  }, []);

  const handleFile = useCallback(
    (incoming: File) => {
      const errorKey = validateFile(incoming);
      if (errorKey) {
        setValidationError(ERROR_MESSAGES[errorKey](incoming));
        setFile(null);
        setPreview(null);
        return;
      }
      setValidationError(null);
      setFile(incoming);
      setPreview(URL.createObjectURL(incoming));
    },
    [setPreview]
  );

  const handleRemove = useCallback(() => {
    setFile(null);
    setPreview(null);
    setValidationError(null);
    if (inputRef.current) inputRef.current.value = "";
  }, [setPreview]);

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setIsDragging(false);
      const dropped = e.dataTransfer.files[0];
      if (dropped) handleFile(dropped);
    },
    [handleFile]
  );

  const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback(() => setIsDragging(false), []);

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const picked = e.target.files?.[0];
      if (picked) handleFile(picked);
    },
    [handleFile]
  );

  return {
    file,
    previewUrl,
    isDragging,
    validationError,
    inputRef,
    handleFile,
    handleRemove,
    handleDrop,
    handleDragOver,
    handleDragLeave,
    handleInputChange,
  };
}
