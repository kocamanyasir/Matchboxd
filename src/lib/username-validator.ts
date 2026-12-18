import { extractCleanUsername } from "./username-utils";
import { b1GetUserCache } from "./b1-cache";

export async function resolveBoxdItUrl(shortUrl: string): Promise<string | null> {
  try {
    let target = shortUrl.trim();
    if (!target.startsWith("http://") && !target.startsWith("https://")) {
      target = `https://${target}`;
    }

    let parsedTarget: URL;
    try {
      parsedTarget = new URL(target);
    } catch {
      return null;
    }

    const host = parsedTarget.hostname.toLowerCase();
    if (
      (parsedTarget.protocol !== "https:" && parsedTarget.protocol !== "http:") ||
      (host !== "boxd.it" && host !== "www.boxd.it")
    ) {
      return null;
    }

    const userAgent =
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

    const tryResolve = async (method: "GET" | "HEAD") => {
      const res = await fetch(parsedTarget.toString(), {
        method,
        redirect: "follow",
        headers: { "User-Agent": userAgent },
        signal: AbortSignal.timeout(5000),
      });
      const finalUrl = res.url || "";
      let parsedFinal: URL;
      try {
        parsedFinal = new URL(finalUrl);
      } catch {
        return null;
      }
      const finalHost = parsedFinal.hostname.toLowerCase();
      if (finalHost === "letterboxd.com" || finalHost === "www.letterboxd.com") {
        const match = parsedFinal.pathname.match(/^\/([a-zA-Z0-9_-]{2,30})(?:\/|$)/i);
        if (match && match[1]) {
          const captured = match[1].toLowerCase();
          const reserved = [
            "film", "films", "members", "journal", "activity", "list",
            "lists", "search", "actor", "director", "writer", "producer",
            "studio", "crew", "tag", "year", "genre"
          ];
          if (!reserved.includes(captured)) {
            return captured;
          }
        }
      }
      return null;
    };

    try {
      const resolved = await tryResolve("GET");
      if (resolved) return resolved;
    } catch {
      try {
        const resolved = await tryResolve("HEAD");
        if (resolved) return resolved;
      } catch {
        // ignore
      }
    }
  } catch {
    // Ignore error
  }
  return null;
}

export async function resolveUsernameAsync(input: string): Promise<string> {
  if (!input) return "";
  const cleanInput = input.trim();

  // Step 1 (boxd.it check):
  if (/^(?:https?:\/\/)?(?:www\.)?boxd\.it\//i.test(cleanInput)) {
    const resolvedBoxdIt = await resolveBoxdItUrl(cleanInput);
    if (resolvedBoxdIt) {
      return resolvedBoxdIt;
    }
  }

  // Step 2 & 3: Standard link or handle clean
  return extractCleanUsername(cleanInput);
}

export async function validateLetterboxdUsername(username: string): Promise<{
  valid: boolean;
  unverified?: boolean;
  username: string;
  error?: string;
}> {
  if (!username) {
    return { valid: false, username: "", error: "Username cannot be empty." };
  }

  const cleanUsername = await resolveUsernameAsync(username);

  if (!cleanUsername) {
    return { valid: false, username: "", error: "Username cannot be empty." };
  }

  if (!/^[a-zA-Z0-9_-]{2,30}$/.test(cleanUsername)) {
    return {
      valid: false,
      username: cleanUsername,
      error: `Cannot search by display name ("${cleanUsername}"). Please enter the username handle from the profile URL or paste the profile link.`,
    };
  }

  // Önbellekte zaten varsa anında doğrula
  if (b1GetUserCache(cleanUsername)) {
    return { valid: true, username: cleanUsername };
  }

  const headers = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
  };

  const checkUrl = async (url: string): Promise<"ok" | "not_found" | "other"> => {
    try {
      const res = await fetch(url, {
        method: "GET",
        headers,
        cache: "no-store",
        signal: AbortSignal.timeout(3000),
      });
      if (res.status === 404) return "not_found";
      if (res.ok) return "ok";
      return "other";
    } catch {
      return "other";
    }
  };

  // Önce en hızlı ve Cloudflare'sız RSS ucunu dene; engellenirse /films/ ve / uçlarını paralel kontrol et
  const rssStatus = await checkUrl(`https://letterboxd.com/${cleanUsername}/rss/`);
  if (rssStatus === "not_found") {
    return {
      valid: false,
      username: cleanUsername,
      error: `No Letterboxd profile found for @${cleanUsername}.`,
    };
  }
  if (rssStatus === "ok") {
    return { valid: true, username: cleanUsername };
  }

  const [filmsStatus, profileStatus] = await Promise.all([
    checkUrl(`https://letterboxd.com/${cleanUsername}/films/`),
    checkUrl(`https://letterboxd.com/${cleanUsername}/`),
  ]);

  if (filmsStatus === "ok" || profileStatus === "ok") {
    return { valid: true, username: cleanUsername };
  }
  if (filmsStatus === "not_found" || profileStatus === "not_found") {
    return {
      valid: false,
      username: cleanUsername,
      error: `No Letterboxd profile found for @${cleanUsername}.`,
    };
  }

  // Could not confirm via HTTP (e.g. Cloudflare 403); allow submission to Puppeteer without showing a false green tick
  return { valid: true, unverified: true, username: cleanUsername };
}
