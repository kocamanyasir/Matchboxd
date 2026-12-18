import { NextRequest, NextResponse } from "next/server";
import {
  compareUserProfiles,
  resolveUsernameAsync,
  validateLetterboxdUsername,
} from "@/lib/letterboxd";
import { handleCorsPreflight, withCors } from "@/lib/cors";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export { handleCorsPreflight as OPTIONS };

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

    const { username1, username2 } = body || {};

    if (
      typeof username1 !== "string" ||
      typeof username2 !== "string" ||
      !username1.trim() ||
      !username2.trim()
    ) {
      return withCors(
        NextResponse.json({ error: "Both usernames are required." }, { status: 400 }),
        req
      );
    }

    const [cleanUser1, cleanUser2] = await Promise.all([
      resolveUsernameAsync(username1),
      resolveUsernameAsync(username2),
    ]);

    if (!cleanUser1 || !cleanUser2) {
      return withCors(
        NextResponse.json(
          { error: "Please enter valid Letterboxd usernames or links." },
          { status: 400 }
        ),
        req
      );
    }

    if (cleanUser1.toLowerCase() === cleanUser2.toLowerCase()) {
      return withCors(
        NextResponse.json(
          { error: "Please enter two different Letterboxd usernames." },
          { status: 400 }
        ),
        req
      );
    }

    // Pre-flight hafif doğrulama: Ağır Chromium başlatılmadan önce her iki kullanıcı hızlıca HTTP üzerinden kontrol edilir
    const [v1, v2] = await Promise.all([
      validateLetterboxdUsername(cleanUser1),
      validateLetterboxdUsername(cleanUser2),
    ]);

    if (!v1.valid) {
      return withCors(
        NextResponse.json(
          { error: v1.error || `@${cleanUser1} profili bulunamadı.` },
          { status: 400 }
        ),
        req
      );
    }
    if (!v2.valid) {
      return withCors(
        NextResponse.json(
          { error: v2.error || `@${cleanUser2} profili bulunamadı.` },
          { status: 400 }
        ),
        req
      );
    }

    const result = await compareUserProfiles(cleanUser1, cleanUser2, { signal: req.signal });
    return withCors(NextResponse.json(result), req);
  } catch (err: any) {
    if (req.signal.aborted || err.message?.includes("Aborted") || err.message?.includes("iptal edildi")) {
      return withCors(NextResponse.json({ error: "İstek iptal edildi." }, { status: 499 }), req);
    }

    const isRateLimited =
      err.message &&
      (err.message.includes("429") ||
        err.message.includes("403") ||
        err.message.toLowerCase().includes("rate limit") ||
        err.message.includes("Letterboxd şu an yoğun"));
    if (isRateLimited) {
      return withCors(
        NextResponse.json(
          { error: "Letterboxd şu an yoğun, lütfen birkaç saniye sonra tekrar deneyin." },
          { status: 429 }
        ),
        req
      );
    }

    const isQueueTimeout =
      err.message && (err.message.includes("yoğun") || err.message.includes("timeout"));
    if (isQueueTimeout) {
      return withCors(
        NextResponse.json(
          { error: "Sunucu şu an çok yoğun. Lütfen 30 saniye sonra tekrar deneyin." },
          { status: 503 }
        ),
        req
      );
    }

    console.error("Match API error:", err);
    const isUserError =
      err.message &&
      (err.message.includes("gizli") ||
        err.message.includes("bulunamadı") ||
        err.message.includes("not found") ||
        err.message.includes("valid"));
    return withCors(
      NextResponse.json(
        { error: isUserError ? err.message : "Failed to compare Letterboxd accounts." },
        { status: isUserError ? 400 : 500 }
      ),
      req
    );
  }
}
