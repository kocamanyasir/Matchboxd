import { NextRequest, NextResponse } from "next/server";
import { handleCorsPreflight, withCors } from "@/lib/cors";

export const dynamic = "force-dynamic";

export { handleCorsPreflight as OPTIONS };

export async function GET(req: NextRequest) {
  return withCors(
    NextResponse.json(
      { ok: true, status: "healthy", timestamp: new Date().toISOString() },
      { status: 200 }
    ),
    req
  );
}
