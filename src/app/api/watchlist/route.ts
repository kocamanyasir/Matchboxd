import { NextRequest, NextResponse } from "next/server";
import { fetchDualUserWatchlists, buildWatchlistRecommendations } from "@/lib/letterboxd";
import { resolveUsernameAsync } from "@/lib/username-validator";
import { b1GetUserCache } from "@/lib/b1-cache";
import { handleCorsPreflight, withCors } from "@/lib/cors";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export { handleCorsPreflight as OPTIONS };

async function handleWatchlistRequest(
  req: NextRequest,
  params: { user1?: string | null; user2?: string | null; watchedSlugs?: unknown }
) {
  const { user1, user2, watchedSlugs } = params;

  if (!user1 && !user2) {
    return withCors(
      NextResponse.json({ error: "At least one username is required." }, { status: 400 }),
      req
    );
  }

  const [cleanUser1, cleanUser2] = await Promise.all([
    typeof user1 === "string" && user1.trim() ? resolveUsernameAsync(user1) : Promise.resolve(""),
    typeof user2 === "string" && user2.trim() ? resolveUsernameAsync(user2) : Promise.resolve(""),
  ]);

  if (!cleanUser1 && !cleanUser2) {
    return withCors(
      NextResponse.json({ error: "At least one valid username is required." }, { status: 400 }),
      req
    );
  }

  const { w1, w2 } = await fetchDualUserWatchlists(cleanUser1, cleanUser2, req.signal);

  if (req.signal.aborted) {
    return withCors(NextResponse.json({ error: "İstek iptal edildi." }, { status: 499 }), req);
  }

  const user1Cache = cleanUser1 ? b1GetUserCache(cleanUser1) : null;
  const user2Cache = cleanUser2 ? b1GetUserCache(cleanUser2) : null;

  const extraWatchedSlugs = Array.isArray(watchedSlugs)
    ? watchedSlugs.filter((s): s is string => typeof s === "string")
    : undefined;

  const recs = await buildWatchlistRecommendations(
    w1,
    w2,
    user1Cache?.profileDetails?.displayName || cleanUser1,
    user2Cache?.profileDetails?.displayName || cleanUser2,
    user1Cache?.profileDetails?.avatarUrl,
    user2Cache?.profileDetails?.avatarUrl,
    user1Cache?.films,
    user2Cache?.films,
    extraWatchedSlugs,
    req.signal
  );

  return withCors(
    NextResponse.json({
      recommendations: recs,
      user1Watchlist: w1,
      user2Watchlist: w2,
    }),
    req
  );
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    return await handleWatchlistRequest(req, {
      user1: searchParams.get("user1"),
      user2: searchParams.get("user2"),
    });
  } catch (err: any) {
    if (req.signal.aborted || err?.name === "AbortError") {
      return withCors(NextResponse.json({ error: "İstek iptal edildi." }, { status: 499 }), req);
    }
    console.error("Watchlist API error:", err);
    return withCors(
      NextResponse.json({ error: err.message || "Failed to fetch watchlist" }, { status: 500 }),
      req
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    let body: any;
    try {
      body = await req.json();
    } catch {
      return withCors(
        NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 }),
        req
      );
    }

    return await handleWatchlistRequest(req, {
      user1: body?.user1,
      user2: body?.user2,
      watchedSlugs: body?.watchedSlugs,
    });
  } catch (err: any) {
    if (req.signal.aborted || err?.name === "AbortError") {
      return withCors(NextResponse.json({ error: "İstek iptal edildi." }, { status: 499 }), req);
    }
    console.error("Watchlist API error:", err);
    return withCors(
      NextResponse.json({ error: err.message || "Failed to fetch watchlist" }, { status: 500 }),
      req
    );
  }
}
