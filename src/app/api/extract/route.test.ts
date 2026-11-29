/**
 * src/app/api/extract/route.test.ts
 *
 * Unit tests for server-side upload validation in POST /api/extract.
 * Tests empty files, unsupported MIME types, oversized files, and missing fields
 * without making any external AI API calls.
 */

import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "./route";

function makeFormRequest(file: File | null, ip = "127.0.0.1"): NextRequest {
  const form = new FormData();
  if (file) {
    form.append("file", file);
  }
  return new NextRequest("http://localhost:3000/api/extract", {
    method: "POST",
    body: form,
    headers: { "x-forwarded-for": ip },
  });
}

describe("POST /api/extract — upload validation", () => {
  it("returns 400 when no file is provided", async () => {
    const req = makeFormRequest(null, "10.0.0.1");
    const res = await POST(req);
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toContain("No file provided");
  });

  it("returns 400 for an empty (0-byte) PDF", async () => {
    const emptyFile = new File([], "empty.pdf", { type: "application/pdf" });
    const req = makeFormRequest(emptyFile, "10.0.0.2");
    const res = await POST(req);
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toContain("empty or corrupted");
  });

  it("returns 415 for an unsupported file type (.docx)", async () => {
    const docx = new File(["dummy"], "invoice.docx", {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });
    const req = makeFormRequest(docx, "10.0.0.3");
    const res = await POST(req);
    expect(res.status).toBe(415);
    const body = (await res.json()) as { error: string };
    expect(body.error).toContain("Unsupported file type");
  });

  it("returns 413 for an oversized file (> 10 MB)", async () => {
    const oversizedBytes = new Uint8Array(10 * 1024 * 1024 + 1);
    const bigFile = new File([oversizedBytes], "huge.pdf", {
      type: "application/pdf",
    });
    const req = makeFormRequest(bigFile, "10.0.0.4");
    const res = await POST(req);
    expect(res.status).toBe(413);
    const body = (await res.json()) as { error: string };
    expect(body.error).toContain("too large");
  });
});
