import { NextRequest, NextResponse } from "next/server";

/**
 * POST /api/extract
 *
 * Sprint 1 placeholder — returns a 501 Not Implemented.
 * This route will be fully implemented in Sprint 4.
 *
 * Security reminder: the AI API key is loaded here on the server.
 * It is never sent to the browser. Never import this route from client code.
 */
export async function POST(_req: NextRequest) {
  // TODO (Sprint 4): validate file, call vision model, parse + validate JSON with Zod
  return NextResponse.json(
    {
      error: "Extraction not yet implemented. This is the Sprint 1 skeleton.",
    },
    { status: 501 }
  );
}
