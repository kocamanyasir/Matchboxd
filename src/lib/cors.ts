import { NextRequest, NextResponse } from "next/server";

const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGIN || "*")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

export function getCorsHeaders(req?: NextRequest): Record<string, string> {
  const requestOrigin = req?.headers.get("origin") || "";
  const isWildcard = ALLOWED_ORIGINS.includes("*") || !requestOrigin;
  const allowOrigin = isWildcard
    ? "*"
    : ALLOWED_ORIGINS.includes(requestOrigin)
    ? requestOrigin
    : ALLOWED_ORIGINS[0];

  const headers: Record<string, string> = {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
  };

  if (!isWildcard) {
    headers["Vary"] = "Origin";
  }

  return headers;
}

export function withCors(res: NextResponse, req?: NextRequest): NextResponse {
  const headers = getCorsHeaders(req);
  for (const [k, v] of Object.entries(headers)) {
    res.headers.set(k, v);
  }
  return res;
}

export function handleCorsPreflight(req: NextRequest): NextResponse {
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(req),
  });
}
