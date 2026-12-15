import { NextRequest, NextResponse } from "next/server";
import { validateLetterboxdUsername } from "@/lib/username-validator";
import { handleCorsPreflight, withCors } from "@/lib/cors";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export { handleCorsPreflight as OPTIONS };

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const username = searchParams.get("username");

  if (!username) {
    return withCors(
      NextResponse.json({ valid: false, error: "Username is required." }, { status: 400 }),
      req
    );
  }

  const result = await validateLetterboxdUsername(username);
  return withCors(NextResponse.json(result), req);
}
