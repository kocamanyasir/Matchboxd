import { UserProfile, LetterboxdItem, ComparisonResult, MatchedMovie, CompatibilityScoreResult, WatchlistItem, MIN_HOT_TAKE_DIFF } from "./types";
import { getMovieCredits, computeCinemaSynergy } from "./movie-credits";
import { fetchTmdbFallbackDetails } from "./tmdb";
import { XMLParser } from "fast-xml-parser";
import * as cheerio from "cheerio";
// [b1] Önbellekleme ve eşzamanlılık yönetimi
import {
  b1GetUserCache,
  b1SetUserCache,
  b1GetComparisonCache,
  b1SetComparisonCache,
  b1WithUserDeduplication,
  b1GetInFlightUser,
  b1TrackInFlightUser,
  type B1CachedUserData,
} from "./b1-cache";
import {
  extractCleanUsername,
  slugifyLetterboxdTitle,
  normalizeTitle,
  upgradeLetterboxdAvatarUrl,
  extractYearFromSlug,
} from "./username-utils";
import {
  LETTERBOXD_DEFAULT_POSTER,
  getLetterboxdUrl,
  getPersonLetterboxdUrl,
} from "./letterboxd-urls";
import {
  getFilmsMetadataFromFirestore,
  saveFilmMetadataToFirestore,
} from "./firestore-film-cache";
import {
  resolveBoxdItUrl,
  resolveUsernameAsync,
  validateLetterboxdUsername,
} from "./username-validator";

// [u1] Vercel-Ready Saf HTTP (Pure HTTP) Modu
// Letterboxd Cloudflare WAF, sayfa 2 ve sonrasındaki istekleri saf fetch ile çağıran istemcilere HTTP 403 (challenge) vermektedir.
// Bu sebeple Puppeteer + Stealth birincil ve eksiksiz kazıyıcı olarak kullanılır.
export const ENABLE_PURE_HTTP_U1 = false;

export {
  extractCleanUsername,
  slugifyLetterboxdTitle,
  normalizeTitle,
  resolveBoxdItUrl,
  resolveUsernameAsync,
  validateLetterboxdUsername,
  LETTERBOXD_DEFAULT_POSTER,
  getLetterboxdUrl,
  getPersonLetterboxdUrl,
};

function decodeHtmlEntities(str: string): string {
  if (!str) return "";
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&#39;|&#x27;|&apos;/gi, "'")
    .replace(/&rsquo;|&#8217;/gi, "’")
    .replace(/&lsquo;|&#8216;/gi, "‘")
    .replace(/&rdquo;|&#8221;/gi, "”")
    .replace(/&ldquo;|&#8220;/gi, "“")
    .replace(/&ndash;|&#8211;/gi, "–")
    .replace(/&mdash;|&#8212;/gi, "—")
    .replace(/&nbsp;|&#160;/gi, " ");
}

function pickCheerioAttr($els: cheerio.Cheerio<any>, attrs: string[]): string {
  for (let i = 0; i < $els.length; i++) {
    const el = $els.eq(i);
    for (const attr of attrs) {
      const val = el.attr(attr);
      if (val && val.trim()) {
        return val.trim();
      }
    }
  }
  return "";
}

function isUsablePosterCandidate(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  return (
    trimmed !== "" &&
    !trimmed.includes("spacer.gif") &&
    !trimmed.includes("transparent.gif") &&
    !trimmed.includes("empty-poster") &&
    !trimmed.includes("/avatar/") &&
    !trimmed.startsWith("data:image/gif")
  );
}

function extractPosterSrcFromCheerio($container: cheerio.Cheerio<any>): string {
  const candidates: (string | undefined)[] = [];
  const $img = $container.find("img").first();
  if ($img.length > 0) {
    candidates.push(
      $img.attr("data-original"),
      $img.attr("data-src"),
      $img.attr("data-image"),
      $img.attr("src")
    );
    const srcset = $img.attr("srcset");
    if (srcset) {
      const firstSrc = srcset.split(",")[0]?.trim().split(/\s+/)[0];
      if (firstSrc) candidates.push(firstSrc);
    }
  }

  const $posterHolders = $container.add($container.find("[data-poster-url], [data-image], .film-poster"));
  candidates.push(
    pickCheerioAttr($posterHolders, ["data-poster-url", "data-image", "data-original", "data-src"])
  );

  for (const c of candidates) {
    if (isUsablePosterCandidate(c)) {
      return c!.trim();
    }
  }
  return "";
}

function extractRatingFromCheerio(
  $container: cheerio.Cheerio<any>
): number | undefined {
  // 1. rated-X class token (1..10 half-stars) — strictly inspects DOM class attributes
  const $ratedEls = $container.filter('[class*="rated-"]').add($container.find('[class*="rated-"]'));
  for (let i = 0; i < $ratedEls.length; i++) {
    const classAttr = $ratedEls.eq(i).attr("class") || "";
    const tokens = classAttr.split(/\s+/);
    for (const token of tokens) {
      const match = token.match(/^rated-(\d+)$/i);
      if (match) {
        const val = parseInt(match[1], 10);
        if (val >= 1 && val <= 10) return val / 2;
      }
    }
  }

  // 2. Explicit data-rating attribute
  const $dataRatingEl = $container.filter("[data-rating]").add($container.find("[data-rating]")).first();
  const dataRatingRaw = $dataRatingEl.attr("data-rating")?.trim();
  if (dataRatingRaw) {
    const val = parseFloat(dataRatingRaw);
    if (!dataRatingRaw.includes(".") && Number.isInteger(val) && val >= 1 && val <= 10) {
      return val / 2;
    } else if (!Number.isNaN(val) && val >= 0.5 && val <= 5) {
      return val;
    }
  }

  // 3. Unicode star parsing inside rating container
  const starSpanText = $container.find("span.rating").first().text();
  if (starSpanText) {
    const fullStars = (starSpanText.match(/★/g) || []).length;
    const halfStar = /½|\u00BD/.test(starSpanText) ? 0.5 : 0;
    const total = fullStars + halfStar;
    if (total > 0 && total <= 5) return total;
  }

  // 4. Unicode star parsing in viewingdata paragraph
  const viewingDataText = $container.find("p.poster-viewingdata").first().text();
  if (viewingDataText) {
    const fullStars = (viewingDataText.match(/★/g) || []).length;
    const halfStar = /½|\u00BD/.test(viewingDataText) ? 0.5 : 0;
    const total = fullStars + halfStar;
    if (total > 0 && total <= 5) return total;
  }

  return undefined;
}

export function extractRatingFromHtml(html: string): number | undefined {
  if (!html) return undefined;
  const $ = cheerio.load(html);
  return extractRatingFromCheerio($.root());
}

export function extractAttr(html: string, attrName: string): string {
  if (!html || !attrName) return "";

  const doubleRegex = new RegExp(`(?:\\b${attrName}\\b)\\s*=\\s*"([^"]*)"`, "i");
  const doubleMatch = html.match(doubleRegex);
  if (doubleMatch && doubleMatch[1] !== undefined) {
    return doubleMatch[1];
  }

  const singleRegex = new RegExp(`(?:\\b${attrName}\\b)\\s*=\\s*'([^']*)'`, "i");
  const singleMatch = html.match(singleRegex);
  if (singleMatch && singleMatch[1] !== undefined) {
    return singleMatch[1];
  }

  const unquotedRegex = new RegExp(`(?:\\b${attrName}\\b)\\s*=\\s*([^\\s>]+)`, "i");
  const unquotedMatch = html.match(unquotedRegex);
  if (unquotedMatch && unquotedMatch[1] !== undefined) {
    return unquotedMatch[1];
  }

  return "";
}

export function extractImgAlt(html: string): string {
  if (!html) return "";
  const $ = cheerio.load(html);
  return $("img").first().attr("alt") || "";
}

// LETTERBOXD_DEFAULT_POSTER imported and re-exported from ./letterboxd-urls

export function formatLetterboxdPosterUrl(rawUrl: string): string {
  if (!rawUrl) return "";
  let url = decodeHtmlEntities(rawUrl.trim());
  if (url.startsWith("//")) {
    url = "https:" + url;
  }
  if (url.includes("a.ltrbxd.com/resized/")) {
    url = url.replace(/-\d+-\d+-\d+-\d+-crop\./, "-0-500-0-750-crop.");
  }
  return url;
}

export function extractImgSrc(html: string): string {
  if (!html) return "";
  const $ = cheerio.load(html);
  return extractPosterSrcFromCheerio($.root());
}

export function parseFilmsFromHtml(html: string): LetterboxdItem[] {
  const items: LetterboxdItem[] = [];
  if (!html) return items;

  const $ = cheerio.load(html);
  const $lis = $("li.griditem, li.grid-item, li.poster-container, li.film-poster, li.poster");

  $lis.each((_, el) => {
    const $li = $(el);
    if ($li.parents("li.griditem, li.grid-item, li.poster-container, li.film-poster, li.poster").length > 0) {
      return;
    }

    const $metaEls = $li.add(
      $li.find(
        "[data-item-full-display-name], [data-film-name], [data-item-name], [data-film-slug], [data-item-slug], [data-slug], [data-target-link], [data-item-link], .film-poster, .react-component"
      )
    );

    const filmNameAttr = pickCheerioAttr($metaEls, [
      "data-item-full-display-name",
      "data-film-name",
      "data-item-name",
      "data-name",
      "data-title",
      "data-original-title",
    ]);

    const slugAttr = pickCheerioAttr($metaEls, [
      "data-film-slug",
      "data-item-slug",
      "data-slug",
    ]);

    const targetLinkAttr = pickCheerioAttr($metaEls, [
      "data-target-link",
      "data-item-link",
    ]);

    const hrefAttr = $li.find('a[href*="/film/"]').first().attr("href") || "";
    const imgAlt = $li.find("img").first().attr("alt")?.trim() || "";
    const rawImgSrc = extractPosterSrcFromCheerio($li);

    const yearAttr = pickCheerioAttr($metaEls, [
      "data-film-release-year",
      "data-release-year",
      "data-year",
    ]);

    if (filmNameAttr || slugAttr || targetLinkAttr || hrefAttr || imgAlt) {
      const fullName = decodeHtmlEntities(filmNameAttr || imgAlt);
      let filmTitle = fullName;

      if (filmTitle) {
        filmTitle = filmTitle
          .replace(/^(poster for|a poster for)\s+/i, "")
          .replace(/\s+poster$/i, "")
          .trim();
      }

      let filmYear: number | undefined = undefined;
      if (yearAttr && /^\d{4}$/.test(yearAttr)) {
        filmYear = Number(yearAttr);
      } else {
        const yearInTitle = (fullName || filmTitle).match(/\((\d{4})\)$/);
        if (yearInTitle) {
          filmYear = Number(yearInTitle[1]);
        }
      }

      if (filmTitle) {
        filmTitle = filmTitle.replace(/\s*\(\d{4}\)$/, "").trim();
      }

      let extractedSlug = slugAttr ? slugAttr.trim().toLowerCase() : "";
      const targetLink = targetLinkAttr || hrefAttr;

      // Canonical link içerisindeki slug (örn: /film/whiplash-2014/), yıl eki ile isim benzerliğini çözer
      if (targetLink && targetLink.includes("/film/")) {
        const m = targetLink.match(/\/film\/([^\/]+)\//);
        if (m && m[1]) {
          const canonicalLinkSlug = m[1].trim().toLowerCase();
          if (
            !extractedSlug ||
            (canonicalLinkSlug.endsWith(`-${filmYear}`) && !extractedSlug.endsWith(`-${filmYear}`))
          ) {
            extractedSlug = canonicalLinkSlug;
          }
        }
      }

      if (!filmYear && extractedSlug) {
        filmYear = extractYearFromSlug(extractedSlug, filmTitle);
      }

      // 1. BENZERSİZ KİMLİK: Letterboxd slug zorunlu
      if (!extractedSlug) return;
      const slug = extractedSlug;

      const memberRating = extractRatingFromCheerio($li);
      const link = targetLink
        ? targetLink.startsWith("http")
          ? targetLink
          : `https://letterboxd.com${targetLink.startsWith("/") ? "" : "/"}${targetLink}`
        : `https://letterboxd.com/film/${slug}/`;

      let posterUrl: string = LETTERBOXD_DEFAULT_POSTER;
      if (rawImgSrc) {
        const formatted = formatLetterboxdPosterUrl(rawImgSrc);
        if (
          formatted &&
          !formatted.includes("avatar") &&
          !formatted.includes("spacer") &&
          !formatted.includes("empty-poster")
        ) {
          posterUrl = formatted;
        }
      }

      items.push({
        guid: `letterboxd-${slug}`,
        title: filmTitle || fullName,
        filmTitle: filmTitle || fullName,
        filmYear,
        memberRating,
        pubDate: new Date().toISOString(),
        link,
        slug,
        posterUrl,
      });
    }
  });

  return items;
}

export async function fetchRssItems(cleanUsername: string): Promise<LetterboxdItem[]> {
  try {
    const res = await fetch(`https://letterboxd.com/${cleanUsername}/rss/`, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
      next: { revalidate: 3600 },
    });
    if (!res.ok) return [];
    const xmlText = await res.text();
    const parser = new XMLParser({ ignoreAttributes: false });
    const jsonObj = parser.parse(xmlText);

    const itemsRaw = jsonObj?.rss?.channel?.item;
    if (!itemsRaw) return [];
    const itemArray = Array.isArray(itemsRaw) ? itemsRaw : [itemsRaw];

    const result: LetterboxdItem[] = [];
    for (const item of itemArray) {
      const link = item.link || "";
      const guid = String(item.guid || "");

      // 1. NON-MOVIE FILTER: Letterboxd listeleri, günlük yazıları veya film olmayan öğeleri engelle
      if (
        link.includes("/list/") ||
        guid.includes("list") ||
        (!item["letterboxd:filmTitle"] && !link.includes("/film/"))
      ) {
        continue;
      }

      let rawTitle = decodeHtmlEntities(
        item["letterboxd:filmTitle"] || item.title || ""
      );

      // Clean title from RSS: remove rating text and year
      let filmTitle = rawTitle
        .replace(/\s*-\s*[★½]+.*$/, "")
        .replace(/\s*-\s*\d+(\.\d+)?\/\d+.*$/, "")
        .replace(/,\s*\d{4}\s*$/, "")
        .replace(/\s*\(\d{4}\)\s*$/, "")
        .trim();

      const filmYear = item["letterboxd:filmYear"]
        ? Number(item["letterboxd:filmYear"])
        : undefined;
      const memberRating = item["letterboxd:memberRating"]
        ? Number(item["letterboxd:memberRating"])
        : undefined;

      let posterUrl: string | undefined = undefined;
      const description = item.description || "";
      if (description) {
        const imgMatch = description.match(/<img[^>]+src=["']([^"']+)["']/i);
        if (imgMatch && imgMatch[1]) {
          const formatted = formatLetterboxdPosterUrl(imgMatch[1]);
          if (formatted && !formatted.includes("avatar") && !formatted.includes("spacer")) {
            posterUrl = formatted;
          }
        }
      }
      if (!posterUrl) {
        posterUrl = LETTERBOXD_DEFAULT_POSTER;
      }

      let slug = "";
      if (link) {
        const m = link.match(/\/film\/([^\/]+)\//);
        if (m) slug = m[1].trim().toLowerCase();
      }
      if (!slug) slug = slugifyLetterboxdTitle(filmTitle, filmYear);

      if (filmTitle) {
        result.push({
          guid: item.guid || slug || Math.random().toString(),
          title: filmTitle,
          filmTitle,
          filmYear,
          memberRating,
          pubDate: item.pubDate || new Date().toISOString(),
          link: link || `https://letterboxd.com/film/${slug}/`,
          slug,
          posterUrl,
        });
      }
    }
    return result;
  } catch (err) {
    return [];
  }
}

export function parseProfileDetailsFromHtml(
  html: string,
  username: string
): { displayName: string; avatarUrl?: string } {
  let displayName = "";
  let avatarUrl: string | undefined = undefined;

  if (html) {
    const $ = cheerio.load(html);

    // 1. Display Name from profile header DOM elements first
    const nameSelectors = [
      "h1.profile-name",
      "h1.title-1",
      "h1.name",
      ".profile-header h1",
      ".profile-name",
      ".display-name",
    ];
    for (const sel of nameSelectors) {
      const candidate = $(sel).first().text().trim();
      if (
        candidate &&
        !candidate.toLowerCase().includes("letterboxd") &&
        !candidate.toLowerCase().startsWith("films by")
      ) {
        displayName = decodeHtmlEntities(candidate);
        break;
      }
    }

    if (!displayName) {
      const ogTitle = $('meta[property="og:title"]').attr("content")?.trim();
      if (ogTitle) {
        const cleanTitle = decodeHtmlEntities(ogTitle)
          .replace(/’s\s+(?:profile|films|diary|watchlist|reviews|activity)[\s\S]*/i, "")
          .replace(/'s\s+(?:profile|films|diary|watchlist|reviews|activity)[\s\S]*/i, "")
          .replace(/^films\s+logged\s+by\s+/i, "")
          .replace(/^films\s+watched\s+by\s+/i, "")
          .replace(/\s*•\s*Letterboxd.*/i, "")
          .trim();
        if (cleanTitle && !cleanTitle.toLowerCase().includes("letterboxd")) {
          displayName = cleanTitle;
        }
      }
    }

    const isUsableAvatar = (src?: string): boolean =>
      Boolean(
        src &&
          !src.includes("letterboxd-logo") &&
          !src.includes("default-avatar") &&
          !src.includes("default-share") &&
          !src.includes("avatar220") &&
          !src.includes("avatar80") &&
          !src.includes("avatar-0-80") &&
          !src.includes("empty")
      );

    // 2. Profil avatarını ÖNCE gerçek DOM profil avatar kapsayıcılarından oku (yanlış/yorum avatarını önler)
    const $avatarImgs = $(
      ".profile-avatar img, .profile-header .avatar img, .profile-header img.avatar, a.avatar img, span.avatar img, .avatar img, main img[src*='/avatar/']"
    );
    for (let i = 0; i < $avatarImgs.length; i++) {
      const $img = $avatarImgs.eq(i);
      const src = $img.attr("data-src") || $img.attr("src") || "";
      if (isUsableAvatar(src)) {
        avatarUrl = decodeHtmlEntities(src.trim());
        break;
      }
    }

    // 3. OpenGraph / Twitter image fallback
    if (!avatarUrl) {
      const metaImgs = [
        $('meta[property="og:image"]').attr("content"),
        $('meta[name="twitter:image"]').attr("content"),
      ];
      for (const mImg of metaImgs) {
        if (mImg && isUsableAvatar(mImg)) {
          avatarUrl = decodeHtmlEntities(mImg.trim());
          break;
        }
      }
    }

    // 4. Son çare: CDN avatar linki
    if (!avatarUrl) {
      const ltrbxdAvatarMatch = html.match(
        /(https?:\/\/[as]\.ltrbxd\.com\/(?:resized\/)?avatar\/[^\s"'>]+)/i
      );
      if (ltrbxdAvatarMatch?.[1] && isUsableAvatar(ltrbxdAvatarMatch[1])) {
        avatarUrl = decodeHtmlEntities(ltrbxdAvatarMatch[1]);
      }
    }
  }

  if (!displayName || displayName.trim() === "") {
    displayName = username;
  }

  if (!avatarUrl) {
    avatarUrl = LETTERBOXD_DEFAULT_AVATAR;
  } else {
    avatarUrl = formatLetterboxdAvatarUrl(avatarUrl);
  }

  return { displayName, avatarUrl };
}

export function formatLetterboxdAvatarUrl(rawUrl: string): string {
  return upgradeLetterboxdAvatarUrl(rawUrl) || rawUrl;
}

export const DEFAULT_AVATAR = "/empty-avatar.webp";
export const LETTERBOXD_DEFAULT_AVATAR = DEFAULT_AVATAR;

export async function fetchLetterboxdAvatar(cleanUsername: string): Promise<string> {
  try {
    const res = await fetch(`https://letterboxd.com/${cleanUsername}/`, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      },
      signal: AbortSignal.timeout(3000),
      next: { revalidate: 86400 },
    });
    if (res.ok) {
      const html = await res.text();
      const match = html.match(/(https?:\/\/[as]\.ltrbxd\.com\/(?:resized\/)?avatar\/[^\s"'>]+)/i);
      if (match && match[1]) {
        const found = decodeHtmlEntities(match[1]);
        if (!found.includes("avatar-0-80") && !found.includes("default")) {
          return formatLetterboxdAvatarUrl(found);
        }
      }
      const ogImgMatch =
        html.match(/<meta[^>]*property=["']og:image["'][^>]*content=["'](.*?)["']/i) ||
        html.match(/<meta[^>]*content=["'](.*?)["'][^>]*property=["']og:image["']/i);
      if (ogImgMatch && ogImgMatch[1]) {
        const imgUrl = decodeHtmlEntities(ogImgMatch[1]);
        if (
          !imgUrl.includes("letterboxd-logo") &&
          !imgUrl.includes("default-avatar") &&
          !imgUrl.includes("default-share") &&
          !imgUrl.includes("avatar220") &&
          !imgUrl.includes("avatar80")
        ) {
          return formatLetterboxdAvatarUrl(imgUrl);
        }
      }
    }
  } catch (err) {
    // Fallback
  }

  return LETTERBOXD_DEFAULT_AVATAR;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function parseTotalFilmsCount(html: string, username: string): number | null {
  if (!html) return null;
  const cleanUser = username.toLowerCase();
  const $ = cheerio.load(html);

  const parseIntStrict = (raw?: string | null): number | null => {
    if (!raw) return null;
    const digits = raw.replace(/[^\d]/g, "");
    if (!digits) return null;
    const num = parseInt(digits, 10);
    return !isNaN(num) && num > 0 ? num : null;
  };

  // 1. Tooltip (data-original-title / title="349 films") üzerinde profil istatistikleri / nav
  const $tooltipEls = $(
    '.profile-stats [data-original-title], .profile-stats [title], nav [data-original-title], nav [title], a[href*="/films/"][data-original-title], a[href*="/films/"][title], [data-original-title], [title]'
  );
  for (let i = 0; i < $tooltipEls.length; i++) {
    const tip = ($tooltipEls.eq(i).attr("data-original-title") || $tooltipEls.eq(i).attr("title") || "").replace(
      /\u00a0/g,
      " "
    );
    const m = tip.match(/^([\d,.\s]+)\s+films$/i);
    if (m?.[1]) {
      const n = parseIntStrict(m[1]);
      if (n) return n;
    }
  }

  // 2. .profile-statistic içinde "films" tanımı olan istatistik kutusu
  const $stats = $(".profile-statistic, .profile-stats li, .profile-stats a");
  for (let i = 0; i < $stats.length; i++) {
    const $el = $stats.eq(i);
    const defText = $el.find(".definition").text().trim().toLowerCase();
    const linkHref = $el.attr("href") || $el.find("a").attr("href") || "";
    if (defText === "films" || linkHref.includes(`/${cleanUser}/films/`)) {
      const valText = $el.find(".value, span.count").first().text();
      const n = parseIntStrict(valText);
      if (n) return n;
    }
  }

  // 3. Kullanıcı filmleri bağlantısı içindeki span.count
  const $userFilmLinks = $(`a[href*="/${cleanUser}/films/"], a[href$="/films/"]`);
  for (let i = 0; i < $userFilmLinks.length; i++) {
    const $a = $userFilmLinks.eq(i);
    const href = ($a.attr("href") || "").toLowerCase();
    if (href.includes("/films/page/") || href.includes("/films/rated/")) continue;
    const countText =
      $a.find("span.count, .value").first().text() ||
      $a.parent().find("span.count, .value").first().text();
    const n = parseIntStrict(countText);
    if (n) return n;
  }

  // 4. "Films" başlığı yanındaki span.count
  const $filmsLink = $("a").filter((_, el) => $(el).text().trim().toLowerCase() === "films").first();
  if ($filmsLink.length > 0) {
    const n = parseIntStrict(
      $filmsLink.find("span.count").text() || $filmsLink.next("span.count").text() || $filmsLink.parent().find("span.count").text()
    );
    if (n) return n;
  }

  // 5. Sayfalama bağlantılarından tahmini toplam (max page * 72)
  let maxPage = 0;
  $('a[href*="/films/page/"]').each((_, el) => {
    const href = $(el).attr("href") || "";
    const m = href.match(/\/films\/page\/(\d+)\//i);
    if (m?.[1]) {
      const p = parseInt(m[1], 10);
      if (!isNaN(p) && p > maxPage) maxPage = p;
    }
  });
  if (maxPage > 0) {
    return maxPage * 72;
  }

  return null;
}

export async function fetchUserFilms(
  username: string,
  maxPagesCap: number = 100
): Promise<{ films: LetterboxdItem[]; profileDetails: { displayName: string; avatarUrl?: string } }> {
  const startTime = Date.now();
  const cleanUsername = await resolveUsernameAsync(username);
  const allUserMovies: LetterboxdItem[] = [];
  const seenKeys = new Set<string>();
  let profileDetails: { displayName: string; avatarUrl?: string } = {
    displayName: cleanUsername,
    avatarUrl: undefined,
  };

  const addItem = (item: LetterboxdItem) => {
    const key = item.slug ? item.slug.toLowerCase().trim() : "";
    if (!key || seenKeys.has(key)) return;
    seenKeys.add(key);
    allUserMovies.push(item);
  };

  const headers = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
    Referer: "https://letterboxd.com/",
  };

  let totalFilms = 72;
  let pagesToFetch = 1;

  let wasRateLimited = false;

  for (let page = 1; page <= pagesToFetch; page++) {
    if (page > 1) {
      await sleep(400);
    }

    const pageUrl =
      page === 1
        ? `https://letterboxd.com/${cleanUsername}/films/`
        : `https://letterboxd.com/${cleanUsername}/films/page/${page}/`;

    try {
      const res = await fetch(pageUrl, { headers, next: { revalidate: 3600 } });
      if (!res.ok) {
        if (res.status === 429 || res.status === 403) {
          wasRateLimited = true;
          break;
        }
        if (page === 1) {
          throw new Error(`@${cleanUsername} filmleri Letterboxd'den alınamadı (HTTP ${res.status}).`);
        }
        if (res.status === 404) {
          break;
        }
        continue;
      }

      const html = await res.text();

      if (page === 1) {
        const parsedCount = parseTotalFilmsCount(html, cleanUsername);
        totalFilms = parsedCount || 72;
        const totalPages = Math.ceil(totalFilms / 72);
        pagesToFetch = Math.min(totalPages, maxPagesCap);
        profileDetails = parseProfileDetailsFromHtml(html, cleanUsername);
      }

      const items = parseFilmsFromHtml(html);

      if (items.length === 0 && page > 1) {
        break;
      }

      items.forEach(addItem);
    } catch (err: any) {
      console.warn(`[@${cleanUsername}] Error fetching page ${page}:`, err);
      if (err?.message?.includes("Letterboxd şu an yoğun")) {
        throw err;
      }
      if (page === 1) {
        throw new Error(`@${cleanUsername} filmleri yüklenirken bağlantı hatası oluştu: ${err.message || "Sayfa 1 alınamadı."}`);
      }
    }
  }

  // Merging RSS feed items for latest high fidelity ratings
  try {
    const rssItems = await fetchRssItems(cleanUsername);
    rssItems.forEach((rssItem) => {
      const key = rssItem.slug ? rssItem.slug.toLowerCase().trim() : "";
      if (!key) return;
      if (!seenKeys.has(key)) {
        addItem(rssItem);
      } else {
        const existing = allUserMovies.find(
          (i) => (i.slug ? i.slug.toLowerCase().trim() : "") === key
        );
        if (existing) {
          if (rssItem.memberRating !== undefined) {
            existing.memberRating = rssItem.memberRating;
          }
          if ((!existing.posterUrl || existing.posterUrl.includes("empty-poster")) && rssItem.posterUrl && !rssItem.posterUrl.includes("empty-poster")) {
            existing.posterUrl = rssItem.posterUrl;
          }
        }
      }
    });
  } catch (rssErr) {
    // Silent fallback
  }

  // Enrich ratings from user's ratings endpoint
  try {
    const ratingsRes = await fetch(`https://letterboxd.com/${cleanUsername}/films/ratings/`, {
      headers,
      next: { revalidate: 3600 },
    });
    if (ratingsRes.ok) {
      const ratingsHtml = await ratingsRes.text();
      const ratedItems = parseFilmsFromHtml(ratingsHtml);
      ratedItems.forEach((rItem) => {
        const key = rItem.slug ? rItem.slug.toLowerCase().trim() : "";
        if (!key) return;
        const existing = allUserMovies.find(
          (i) => (i.slug ? i.slug.toLowerCase().trim() : "") === key
        );
        if (existing) {
          if (rItem.memberRating !== undefined) {
            existing.memberRating = rItem.memberRating;
          }
          if ((!existing.posterUrl || existing.posterUrl.includes("empty-poster")) && rItem.posterUrl && !rItem.posterUrl.includes("empty-poster")) {
            existing.posterUrl = rItem.posterUrl;
          }
        } else if (!seenKeys.has(key)) {
          addItem(rItem);
        }
      });
    }
  } catch (ratingsErr) {
    // Silent fallback
  }

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(2);
  if (wasRateLimited && allUserMovies.length === 0) {
    throw new Error("Letterboxd şu an yoğun, lütfen birkaç saniye sonra tekrar deneyin.");
  }
  console.log(
    `[@${cleanUsername}] Tekilleştirilmiş Net Film Sayısı: ${allUserMovies.length} (Geçen süre : ${elapsed}s)`
  );
  return { films: allUserMovies, profileDetails };
}

export async function fetchLetterboxdProfile(
  username: string,
  maxPages: number = 100,
  signal?: AbortSignal
): Promise<UserProfile> {
  const cleanUsername = await resolveUsernameAsync(username);

  // [b1] Kullanıcı profil önbelleği kontrolü
  const cachedUserData = b1GetUserCache(cleanUsername);
  if (cachedUserData) {
    return {
      username: cleanUsername,
      displayName: cachedUserData.profileDetails?.displayName || cleanUsername,
      avatarUrl: cachedUserData.profileDetails?.avatarUrl || LETTERBOXD_DEFAULT_AVATAR,
      ratingsCount: cachedUserData.films.length,
      items: cachedUserData.films,
    };
  }

  // [u1] Saf HTTP Modu + [b1] In-flight Deduplication
  const getFilmsData = async () => {
    const sharedPromise = b1WithUserDeduplication(cleanUsername, async () => {
      if (!ENABLE_PURE_HTTP_U1 && typeof window === "undefined") {
        try {
          const { fetchUserFilmsWithBrowser } = await import("./puppeteer-scraper");
          return await fetchUserFilmsWithBrowser(cleanUsername, maxPages);
        } catch (e: any) {
          if (
            e?.message &&
            (e.message.includes("gizli") ||
              e.message.includes("bulunamadı") ||
              e.message.includes("404") ||
              e.message.includes("Page not found") ||
              e.message.includes("Aborted") ||
              e.message.includes("iptal edildi"))
          ) {
            throw e;
          }
          return await fetchUserFilms(cleanUsername, maxPages);
        }
      }
      return await fetchUserFilms(cleanUsername, maxPages);
    });

    if (!signal) return sharedPromise;
    if (signal.aborted) throw new Error("İstek iptal edildi (Aborted).");
    return new Promise<Awaited<typeof sharedPromise>>((resolve, reject) => {
      const onAbort = () => reject(new Error("İstek iptal edildi (Aborted)."));
      signal.addEventListener("abort", onAbort, { once: true });
      sharedPromise.then(
        (val) => {
          signal.removeEventListener("abort", onAbort);
          resolve(val);
        },
        (err) => {
          signal.removeEventListener("abort", onAbort);
          reject(err);
        }
      );
    });
  };

  const [avatarUrlFromMicro, filmsData] = await Promise.all([
    fetchLetterboxdAvatar(cleanUsername),
    getFilmsData(),
  ]);

  const { films: allUserMovies, profileDetails } = filmsData;

  if (allUserMovies.length === 0) {
    const validation = await validateLetterboxdUsername(cleanUsername);
    if (!validation.valid) {
      throw new Error(`No Letterboxd profile found for @${cleanUsername}.`);
    }
  }

  const avatarUrl =
    (profileDetails.avatarUrl && !profileDetails.avatarUrl.includes("ui-avatars.com") ? profileDetails.avatarUrl : null) ||
    (avatarUrlFromMicro && !avatarUrlFromMicro.includes("ui-avatars.com") ? avatarUrlFromMicro : null) ||
    LETTERBOXD_DEFAULT_AVATAR;
  const displayName = profileDetails.displayName || cleanUsername;

  // [b1] Kullanıcı verisini önbelleğe kaydet
  b1SetUserCache(cleanUsername, {
    films: allUserMovies,
    profileDetails: {
      displayName,
      avatarUrl,
    },
  });

  return {
    username: cleanUsername,
    displayName,
    avatarUrl,
    ratingsCount: allUserMovies.length,
    items: allUserMovies,
  };
}

/**
 * Watchlist HTML sayfasından film öğelerini ayıklar
 */
export function parseWatchlistHtml(
  html: string,
  cleanUsername: string,
  seenSlugs: Set<string>
): WatchlistItem[] {
  const items: WatchlistItem[] = [];
  if (!html) return items;

  const $ = cheerio.load(html);
  const $lis = $("li.griditem, li.grid-item, li.poster-container, li.film-poster");

  $lis.each((_, el) => {
    const $li = $(el);
    if ($li.parents("li.griditem, li.grid-item, li.poster-container, li.film-poster").length > 0) {
      return;
    }

    const $metaEls = $li.add(
      $li.find(
        "[data-item-slug], [data-film-slug], [data-slug], [data-target-link], [data-item-link], [data-item-full-display-name], [data-item-name], [data-film-name], .film-poster, .react-component"
      )
    );

    let slug = pickCheerioAttr($metaEls, ["data-item-slug", "data-film-slug", "data-slug"]);

    if (!slug) {
      const targetLink =
        pickCheerioAttr($metaEls, ["data-target-link", "data-item-link"]) ||
        $li.find('a[href*="/film/"]').first().attr("href") ||
        "";
      const linkMatch = targetLink.match(/\/film\/([^\/]+)\//i);
      if (linkMatch?.[1]) slug = linkMatch[1];
    }

    if (!slug) return;
    const cleanSlug = slug.toLowerCase().trim();
    if (seenSlugs.has(cleanSlug)) return;
    seenSlugs.add(cleanSlug);

    const fullName = pickCheerioAttr($metaEls, [
      "data-item-full-display-name",
      "data-item-name",
      "data-film-name",
    ]);

    let filmTitle = decodeHtmlEntities(fullName);
    let filmYear: number | undefined = undefined;

    const yearInTitle = filmTitle.match(/\((\d{4})\)$/);
    if (yearInTitle) {
      filmYear = parseInt(yearInTitle[1], 10);
      filmTitle = filmTitle.replace(/\s*\(\d{4}\)$/, "").trim();
    } else {
      const yearAttr = pickCheerioAttr($metaEls, [
        "data-film-release-year",
        "data-release-year",
        "data-year",
      ]);
      if (yearAttr && /^\d{4}$/.test(yearAttr)) {
        filmYear = parseInt(yearAttr, 10);
      }
    }

    if (!filmTitle) {
      const alt = $li.find("img").first().attr("alt");
      if (alt) filmTitle = decodeHtmlEntities(alt.trim());
    }

    let posterUrl = "";
    const rawImgSrc = extractPosterSrcFromCheerio($li);
    if (rawImgSrc && !rawImgSrc.includes("empty-poster") && !rawImgSrc.includes("spacer")) {
      posterUrl = formatLetterboxdPosterUrl(rawImgSrc);
    }

    if (!posterUrl) {
      const liSerialized = $li.html() || "";
      const uidMatch =
        liSerialized.match(/uid&quot;:&quot;film:(\d+)&quot;/i) ||
        liSerialized.match(/"uid":\s*"film:(\d+)"/i);
      if (uidMatch) {
        const filmId = uidMatch[1];
        const pathParts = filmId.split("").join("/");
        const cacheMatch =
          liSerialized.match(/cacheBustingKey&quot;:&quot;([^&"]+)&quot;/i) ||
          liSerialized.match(/"cacheBustingKey":\s*"([^"]+)"/i);
        const cacheKey = cacheMatch ? cacheMatch[1] : "";
        posterUrl = `https://a.ltrbxd.com/resized/film-poster/${pathParts}/${filmId}-${cleanSlug}-0-500-0-750-crop.jpg${
          cacheKey ? `?v=${cacheKey}` : ""
        }`;
      }
    }

    if (!posterUrl) {
      posterUrl = LETTERBOXD_DEFAULT_POSTER;
    }

    items.push({
      filmTitle: filmTitle || cleanSlug,
      filmYear,
      slug: cleanSlug,
      posterUrl,
      letterboxdUrl: `https://letterboxd.com/film/${cleanSlug}/`,
      fromUser: cleanUsername,
    });
  });

  return items;
}

async function fetchWatchlistHttpOnly(
  cleanUsername: string,
  signal?: AbortSignal
): Promise<{ items: WatchlistItem[]; needsBrowser: boolean }> {
  try {
    if (!cleanUsername || signal?.aborted) {
      return { items: [], needsBrowser: false };
    }

    const url = `https://letterboxd.com/${cleanUsername}/watchlist/`;
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
      signal,
    });

    if (!res.ok) {
      if (res.status === 403 || res.status === 429) {
        return { items: [], needsBrowser: true };
      }
      console.warn(`[watchlist] Failed to fetch watchlist for ${cleanUsername}: ${res.status}`);
      return { items: [], needsBrowser: false };
    }

    const html = await res.text();
    if (html.includes("Just a moment...") || html.includes("cf-browser-verification")) {
      return { items: [], needsBrowser: true };
    }

    const seenSlugs = new Set<string>();
    const items = parseWatchlistHtml(html, cleanUsername, seenSlugs);

    for (let page = 2; page <= 3; page++) {
      if (signal?.aborted) break;
      if (html.includes(`/watchlist/page/${page}/`) || (page === 2 && html.includes("paginate-next"))) {
        try {
          const pageRes = await fetch(`https://letterboxd.com/${cleanUsername}/watchlist/page/${page}/`, {
            headers: {
              "User-Agent":
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
              Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            },
            signal,
          });
          if (pageRes.ok) {
            const pageHtml = await pageRes.text();
            if (pageHtml.includes("Just a moment...") || pageHtml.includes("cf-browser-verification")) {
              return { items: [], needsBrowser: true };
            }
            const pageItems = parseWatchlistHtml(pageHtml, cleanUsername, seenSlugs);
            items.push(...pageItems);
            if (!pageHtml.includes(`/watchlist/page/${page + 1}/`) && !pageHtml.includes("paginate-next")) {
              break;
            }
          } else {
            if (pageRes.status === 403 || pageRes.status === 429) {
              return { items: [], needsBrowser: true };
            }
            break;
          }
        } catch {
          break;
        }
      } else {
        break;
      }
    }

    return { items, needsBrowser: false };
  } catch (err: any) {
    if (err?.name === "AbortError" || signal?.aborted) {
      return { items: [], needsBrowser: false };
    }
    console.warn(`[watchlist] Error fetching watchlist for ${cleanUsername}:`, err);
    return { items: [], needsBrowser: false };
  }
}

/**
 * Letterboxd kullanıcısının izleme listesini (Watchlist) çeker:
 * https://letterboxd.com/<username>/watchlist/
 */
export async function fetchUserWatchlist(username: string): Promise<WatchlistItem[]> {
  try {
    const cleanUsername = await resolveUsernameAsync(username);
    const { items, needsBrowser } = await fetchWatchlistHttpOnly(cleanUsername);
    if (needsBrowser && typeof window === "undefined") {
      console.warn(`[watchlist] ${cleanUsername} Cloudflare/403, Puppeteer jeneratörüne geçiliyor...`);
      const { fetchWatchlistWithBrowser } = await import("./puppeteer-scraper");
      return await fetchWatchlistWithBrowser(cleanUsername);
    }
    return items;
  } catch (err) {
    console.warn(`[watchlist] Error fetching watchlist for ${username}:`, err);
    return [];
  }
}

/**
 * İki kullanıcının Watchlist verisini çeker. Düz HTTP engellenirse tek Chromium örneğinde
 * iki sekmeyle (scrapeDualWatchlistsWithBrowser) paralel olarak çeker.
 */
export async function fetchDualUserWatchlists(
  user1: string,
  user2: string,
  signal?: AbortSignal
): Promise<{ w1: WatchlistItem[]; w2: WatchlistItem[] }> {
  const [r1, r2] = await Promise.all([
    user1 ? fetchWatchlistHttpOnly(user1, signal) : Promise.resolve({ items: [], needsBrowser: false }),
    user2 ? fetchWatchlistHttpOnly(user2, signal) : Promise.resolve({ items: [], needsBrowser: false }),
  ]);

  let w1 = r1.items;
  let w2 = r2.items;

  if (typeof window === "undefined" && !signal?.aborted && (r1.needsBrowser || r2.needsBrowser)) {
    if (r1.needsBrowser && r2.needsBrowser) {
      console.warn(`[watchlist] Her iki profil Cloudflare'e takıldı (@${user1}, @${user2}), tek Chrome'da çift sekme açılıyor...`);
      const { scrapeDualWatchlistsWithBrowser } = await import("./puppeteer-scraper");
      const dual = await scrapeDualWatchlistsWithBrowser(user1, user2, signal);
      w1 = dual.w1;
      w2 = dual.w2;
    } else if (r1.needsBrowser) {
      console.warn(`[watchlist] @${user1} Cloudflare'e takıldı, Puppeteer'a geçiliyor...`);
      const { fetchWatchlistWithBrowser } = await import("./puppeteer-scraper");
      w1 = await fetchWatchlistWithBrowser(user1, signal);
    } else if (r2.needsBrowser) {
      console.warn(`[watchlist] @${user2} Cloudflare'e takıldı, Puppeteer'a geçiliyor...`);
      const { fetchWatchlistWithBrowser } = await import("./puppeteer-scraper");
      w2 = await fetchWatchlistWithBrowser(user2, signal);
    }
  }

  return { w1, w2 };
}

/**
 * Letterboxd film sayfasından resmi dikey yüksek çözünürlüklü orijinal afiş URL'sini çeker.
 * Letterboxd'nin JSON-LD şemasında her film için daima dikey orijinal afiş (0-600-0-900) bulunur.
 */
export async function fetchFilmRealPoster(slug: string): Promise<string | null> {
  try {
    const cleanSlug = slug.toLowerCase().trim();
    const res = await fetch(`https://letterboxd.com/film/${cleanSlug}/`, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
      },
    });
    if (!res.ok) return null;
    const html = await res.text();

    // 1. JSON-LD Schema (Letterboxd'nin resmi Movie şeması her zaman gerçek dikey 2:3 orijinal afişi içerir)
    const jsonLdMatch = html.match(
      /<script\s+type=["']application\/ld\+json["']>([\s\S]*?)<\/script>/i
    );
    if (jsonLdMatch) {
      try {
        const cleanJson = jsonLdMatch[1]
          .replace(/\/\* <\!\[CDATA\[ \*\/|\/\* \]\]> \*\//g, "")
          .trim();
        const parsed = JSON.parse(cleanJson);
        if (
          parsed &&
          typeof parsed.image === "string" &&
          parsed.image.startsWith("http") &&
          !parsed.image.includes("default-share") &&
          !parsed.image.includes("empty-poster")
        ) {
          return parsed.image;
        }
      } catch {
        // Fallback'lere geç
      }
    }

    // 2. Doğrudan dikey film-poster veya sm/upload CDN linki (0-600-0-900 veya 0-500-0-750)
    const posterMatch = html.match(
      /https?:\/\/a\.ltrbxd\.com\/resized\/(?:film-poster|sm\/upload)\/[0-9a-zA-Z\/_-]+-0-\d+-0-\d+-crop\.jpg[^\s"']*/i
    );
    if (posterMatch) {
      return posterMatch[0];
    }

    // 3. Herhangi bir film-poster veya sm/upload CDN linki
    const anyPosterMatch = html.match(
      /https?:\/\/a\.ltrbxd\.com\/resized\/(?:film-poster|sm\/upload)\/[^\s"']+-crop\.jpg[^\s"']*/i
    );
    if (anyPosterMatch) {
      return anyPosterMatch[0].replace(/-\d+-\d+-\d+-\d+-crop\./, "-0-500-0-750-crop.");
    }

    // 4. data-poster-url veya poster sarmalayıcısı
    const dataPosterMatch = html.match(/data-poster-url=["']([^"']+)["']/i);
    if (dataPosterMatch && dataPosterMatch[1]) {
      return formatLetterboxdPosterUrl(dataPosterMatch[1]);
    }

    // 5. OpenGraph görseli (SADECE dikey afiş ise; yatay backdrop'lar ASLA alınmaz)
    const ogMatch = html.match(
      /<meta\s+property=["']og:image["']\s+content=["']([^"']+)["']/i
    );
    if (
      ogMatch &&
      ogMatch[1] &&
      !ogMatch[1].includes("default-share") &&
      !ogMatch[1].includes("backdrop") &&
      !ogMatch[1].includes("1200-1200-675-675")
    ) {
      return ogMatch[1];
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Fisher-Yates algoritması ile diziyi rastgele karıştırır
 */
export function shuffleArray<T>(array: T[]): T[] {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Her iki kullanıcının watchlist'inden önce ortak filmleri (mutual),
 * ardından ilk sıradaki filmler yerine kalan filmlerden RANDOM (rastgele) filmler alarak
 * en fazla 6 filmlik öneri listesi oluşturur.
 * Seçilen 6 filmin afişleri paralel olarak doğrulanır ve önceden yüklemeye hazır hale getirilir.
 */
export async function buildWatchlistRecommendations(
  user1Watchlist: WatchlistItem[],
  user2Watchlist: WatchlistItem[],
  user1Name: string,
  user2Name: string,
  user1Avatar?: string,
  user2Avatar?: string,
  user1Watched?: LetterboxdItem[],
  user2Watched?: LetterboxdItem[],
  extraWatchedSlugs?: string[],
  signal?: AbortSignal
): Promise<WatchlistItem[]> {
  // 0. İki taraftan herhangi birinin izlediği filmleri tespit etmek için Set oluştur
  const watchedSlugs = new Set<string>();
  const watchedTitleYears = new Map<string, Set<number | "unknown">>();

  if (Array.isArray(extraWatchedSlugs)) {
    for (const s of extraWatchedSlugs) {
      if (typeof s === "string") {
        const clean = s.toLowerCase().trim();
        if (clean) watchedSlugs.add(clean);
      }
    }
  }

  const registerWatched = (items?: LetterboxdItem[]) => {
    if (!items) return;
    for (const item of items) {
      if (item.slug) {
        watchedSlugs.add(item.slug.toLowerCase().trim());
      }
      const rawTitle = item.filmTitle || item.title || "";
      if (rawTitle) {
        const norm = normalizeTitle(rawTitle);
        if (norm) {
          if (!watchedTitleYears.has(norm)) {
            watchedTitleYears.set(norm, new Set());
          }
          watchedTitleYears.get(norm)!.add(item.filmYear ?? "unknown");
        }
      }
      if (item.link) {
        const m = item.link.match(/\/film\/([^\/]+)\//i);
        if (m && m[1]) {
          watchedSlugs.add(m[1].toLowerCase().trim());
        }
      }
    }
  };

  registerWatched(user1Watched);
  registerWatched(user2Watched);

  const isWatchedByEither = (item: WatchlistItem): boolean => {
    const s = (item.slug || "").toLowerCase().trim();
    if (s && watchedSlugs.has(s)) return true;
    if (item.letterboxdUrl) {
      const m = item.letterboxdUrl.match(/\/film\/([^\/]+)\//i);
      if (m && m[1] && watchedSlugs.has(m[1].toLowerCase().trim())) return true;
    }
    const t = normalizeTitle(item.filmTitle || "");
    if (t && watchedTitleYears.has(t)) {
      const years = watchedTitleYears.get(t)!;
      if (!item.filmYear || years.has("unknown") || years.has(item.filmYear)) {
        return true;
      }
    }
    return false;
  };

  // İki kullanıcının da HENÜZ İZLEMEDİĞİ watchlist filmlerini filtrele
  const cleanUser1Watchlist = user1Watchlist.filter((item) => !isWatchedByEither(item));
  const cleanUser2Watchlist = user2Watchlist.filter((item) => !isWatchedByEither(item));

  const user2Map = new Map<string, WatchlistItem>();
  for (const item of cleanUser2Watchlist) {
    if (item.slug) user2Map.set(item.slug.toLowerCase().trim(), item);
  }

  const mutualList: WatchlistItem[] = [];
  const seenSlugs = new Set<string>();

  // 1. Önce her iki kullanıcının da watchlist'inde yer alan ve ikisinin de İZLEMEDİĞİ ortak filmler
  for (const item of cleanUser1Watchlist) {
    const slug = (item.slug || "").toLowerCase().trim();
    if (slug && user2Map.has(slug)) {
      mutualList.push({
        ...item,
        isMutual: true,
        fromUser: "Both",
        targetUser: "Watch Together",
      });
      seenSlugs.add(slug);
    }
  }

  // Ortak filmler her zaman en başta yer alır (varsa en fazla 6)
  const recs: WatchlistItem[] = [...mutualList.slice(0, 6)];

  // 2. Ortak filmler 6'dan azsa, ilk filmler yerine kalan filmlerden RANDOM (rastgele) seçilir
  if (recs.length < 6) {
    const u1Remaining = shuffleArray(
      cleanUser1Watchlist.filter((i) => !seenSlugs.has((i.slug || "").toLowerCase().trim()))
    );
    const u2Remaining = shuffleArray(
      cleanUser2Watchlist.filter((i) => !seenSlugs.has((i.slug || "").toLowerCase().trim()))
    );

    let idx1 = 0;
    let idx2 = 0;
    while (recs.length < 6 && (idx1 < u1Remaining.length || idx2 < u2Remaining.length)) {
      if (idx1 < u1Remaining.length && recs.length < 6) {
        const item = u1Remaining[idx1++];
        recs.push({
          ...item,
          isMutual: false,
          fromUser: item.fromUser || user1Name,
          fromUserDisplayName: user1Name,
          fromUserAvatar: user1Avatar,
          targetUser: user2Name,
        });
      }
      if (idx2 < u2Remaining.length && recs.length < 6) {
        const item = u2Remaining[idx2++];
        recs.push({
          ...item,
          isMutual: false,
          fromUser: item.fromUser || user2Name,
          fromUserDisplayName: user2Name,
          fromUserAvatar: user2Avatar,
          targetUser: user1Name,
        });
      }
    }
  }

  // 3. Önceden seçilen 6 filmin afişlerini 3 katmanlı jeneratör zinciriyle doğrula/çözümle
  const top6 = recs.slice(0, 6);
  const needsFallback: WatchlistItem[] = [];

  await Promise.all(
    top6.map(async (item) => {
      if (item.slug) {
        const realPoster = await fetchFilmRealPoster(item.slug);
        if (realPoster) {
          item.posterUrl = realPoster;
          return;
        }
      }
      needsFallback.push(item);
    })
  );

  // 1. Jeneratör (Puppeteer Letterboxd) - Watchlist afişleri düz fetch'te engellendiyse
  if (needsFallback.length > 0 && typeof window === "undefined" && !signal?.aborted) {
    try {
      const { resolveFilmsWithBrowser } = await import("./puppeteer-scraper");
      const resolvedMap = await resolveFilmsWithBrowser(
        needsFallback
          .filter((i) => Boolean(i.slug))
          .map((i) => ({ slug: i.slug!, filmYear: i.filmYear, filmTitle: i.filmTitle })),
        signal
      );
      for (const item of needsFallback) {
        if (item.slug) {
          const details = resolvedMap.get(item.slug.toLowerCase().trim());
          if (details?.posterUrl) {
            item.posterUrl = details.posterUrl;
          }
        }
      }
    } catch {
      // Fallback 2'ye devret
    }
  }

  // 2. Jeneratör (TMDb Son Çare) - Halen afişi eksik kalan varsa
  const stillMissingPoster = top6.filter(
    (item) => !item.posterUrl || item.posterUrl.includes("empty-poster")
  );
  if (stillMissingPoster.length > 0) {
    await Promise.all(
      stillMissingPoster.map(async (item) => {
        const tmdb = await fetchTmdbFallbackDetails(item.filmTitle, item.filmYear);
        if (tmdb?.posterUrl) {
          item.posterUrl = tmdb.posterUrl;
        }
      })
    );
  }

  return top6;
}

// getLetterboxdUrl & getPersonLetterboxdUrl imported and re-exported from ./letterboxd-urls

/**
 * Calculates compatibility score between two users:
 * Weighted Model: 40% Catalog Overlap + 60% Rating Affinity
 *
 * 1. Catalog Score = min(100, (ortakFilm / min(FilmA, FilmB)) * 100)
 * 2. Rating Affinity = Average of (1 - |r1 - r2| / 4.5) * 100 for all movies both users rated.
 *    If no shared movies have mutual ratings, default neutral score is 75%.
 * 3. Final Score = round((Catalog Score * 0.40) + (Rating Affinity * 0.60))
 *
 * (Not: "klm iptal" denirse eski sade formüle geri dönülecek şekilde yedeklenmiştir)
 */
export function calculateCompatibilityScore(
  ortakFilm: number,
  filmA: number,
  filmB: number,
  sharedMovies?: MatchedMovie[]
): CompatibilityScoreResult {
  if (ortakFilm <= 0 || filmA <= 0 || filmB <= 0) {
    return {
      score: 0,
      scoreFormatted: "0%",
    };
  }

  const minFilms = Math.min(filmA, filmB);
  if (minFilms <= 0) {
    return {
      score: 0,
      scoreFormatted: "0%",
    };
  }

  // 1. Katalog Örtüşmesi (Hacim): %40 Ağırlık
  const rawCatalogScore = (ortakFilm / minFilms) * 100;
  const catalogScore = Math.min(100, Math.max(0, rawCatalogScore));

  // 2. Puan Uyumu (Beğeni Benzerliği): %60 Ağırlık
  // Letterboxd'de maksimum puan farkı 4.5 olabilir (5.0 vs 0.5).
  // Fark 0 ise uyum %100, fark 4.5 ise uyum %0.
  let ratingAffinityScore = 75; // Varsayılan nötr (%75) puan uyumu (yalnızca izlendi işaretleyip puan vermeyenler için)

  if (sharedMovies && sharedMovies.length > 0) {
    const ratedSharedMovies = sharedMovies.filter(
      (m) =>
        m.user1Rating !== null &&
        m.user1Rating !== undefined &&
        m.user2Rating !== null &&
        m.user2Rating !== undefined &&
        !isNaN(Number(m.user1Rating)) &&
        !isNaN(Number(m.user2Rating))
    );

    if (ratedSharedMovies.length > 0) {
      const totalAffinity = ratedSharedMovies.reduce((acc, m) => {
        const r1 = Number(m.user1Rating);
        const r2 = Number(m.user2Rating);
        const diff = Math.abs(r1 - r2);
        const movieAffinity = Math.max(0, Math.min(100, (1 - diff / 4.5) * 100));
        return acc + movieAffinity;
      }, 0);

      ratingAffinityScore = totalAffinity / ratedSharedMovies.length;
    }
  }

  // 3. Nihai Skor: %40 Katalog + %60 Puan Uyumu
  const finalScore = Math.round(
    Math.min(100, Math.max(0, catalogScore * 0.4 + ratingAffinityScore * 0.6))
  );

  return {
    score: finalScore,
    scoreFormatted: `${finalScore}%`,
  };
}

// ============================================================================
// ============================================================================
// KANONİK AFİŞ VE EKİP (CAST/DIRECTOR) ÇÖZÜMLEME MOTORU
// ============================================================================
export interface LetterboxdFilmMetadata {
  posterUrl?: string;
  director?: string;
  cast: string[];
  directorUrls?: Record<string, string>;
  castUrls?: Record<string, string>;
  filmYear?: number;
  filmTitle?: string;
}

const MAX_FILM_DETAILS_CACHE = 800;
const filmDetailsCache = new Map<string, LetterboxdFilmMetadata | null>();
const canonicalPosterCache = new Map<string, string>();

function setBoundedFilmDetailsCache(key: string, value: LetterboxdFilmMetadata | null) {
  if (filmDetailsCache.size >= MAX_FILM_DETAILS_CACHE) {
    const oldest = filmDetailsCache.keys().next().value;
    if (oldest !== undefined) filmDetailsCache.delete(oldest);
  }
  filmDetailsCache.set(key, value);
}

export function cacheFilmMetadata(
  slug: string,
  filmYear: number | undefined,
  details: LetterboxdFilmMetadata
): void {
  const cleanSlug = slug.trim().toLowerCase();
  const effectiveYear = filmYear ?? details.filmYear;
  const cacheKey = effectiveYear ? `${cleanSlug}:${effectiveYear}` : cleanSlug;
  setBoundedFilmDetailsCache(cacheKey, details);
  if (!effectiveYear) {
    setBoundedFilmDetailsCache(cleanSlug, details);
  }
  if (details.posterUrl) {
    if (canonicalPosterCache.size >= MAX_FILM_DETAILS_CACHE) {
      const oldestPoster = canonicalPosterCache.keys().next().value;
      if (oldestPoster !== undefined) canonicalPosterCache.delete(oldestPoster);
    }
    canonicalPosterCache.set(cacheKey, details.posterUrl);
    if (!effectiveYear) {
      canonicalPosterCache.set(cleanSlug, details.posterUrl);
    }
  }
}

/**
 * Letterboxd film HTML sayfasından afiş, yönetmen, kadro ve yıl verisini ayrıştırır.
 * Hem Node fetch (Ana Hat) hem Puppeteer (1. Jeneratör) tarafından ortak kullanılır.
 */
export function parseFilmMetadataFromHtml(
  html: string,
  targetYear?: number
): { rejectedByYear: boolean; details: LetterboxdFilmMetadata | null } {
  if (!html) return { rejectedByYear: false, details: null };

  const $ = cheerio.load(html);

  // Sayfadaki yapım yılını tespit et (isim benzerliği doğrulaması için)
  let pageYear: number | undefined = undefined;
  const fullTitle =
    $('meta[property="og:title"]').attr("content") ||
    $('meta[name="twitter:title"]').attr("content") ||
    $("title").first().text() ||
    "";
  const titleYearMatch = fullTitle.match(/\((\d{4})\)/);
  if (titleYearMatch) {
    pageYear = parseInt(titleYearMatch[1], 10);
  } else {
    const yearHref = $('a[href^="/films/year/"]').first().attr("href") || "";
    const dataReleaseYear = $("[data-release-year]").first().attr("data-release-year") || "";
    const releaseYearText = $(".releaseyear").first().text() || "";
    const releaseYearMatch =
      yearHref.match(/\/films\/year\/(\d{4})\//i) ||
      dataReleaseYear.match(/^(\d{4})$/) ||
      releaseYearText.match(/(\d{4})/);
    if (releaseYearMatch) {
      pageYear = parseInt(releaseYearMatch[1], 10);
    }
  }

  // İSİM BENZERLİĞİ DENETİMİ:
  // Eğer hedeflenen yıl belli ve sayfadaki yıl tespit edildiyse, fark 1 yıldan fazlaysa
  // bu aynı adlı başka bir yapımdır (remake/orijinal). Bu sayfayı reddet!
  if (targetYear && pageYear && Math.abs(pageYear - targetYear) > 1) {
    return { rejectedByYear: true, details: null };
  }

  let posterUrl: string | undefined = undefined;
  let director: string | undefined = undefined;
  const cast: string[] = [];
  const directorUrls: Record<string, string> = {};
  const castUrls: Record<string, string> = {};

  const normalizePersonUrl = (raw?: string): string | undefined => {
    if (!raw || typeof raw !== "string") return undefined;
    const trimmed = raw.trim();
    if (!trimmed) return undefined;
    if (trimmed.startsWith("http")) return trimmed;
    if (trimmed.startsWith("/")) return `https://letterboxd.com${trimmed}`;
    return undefined;
  };

  // 1. JSON-LD içinden resmi afiş, yönetmen ve oyuncu kadrosunu (gerçek sameAs URL'leriyle) al
  const $jsonLdScripts = $('script[type="application/ld+json"]');
  for (let i = 0; i < $jsonLdScripts.length; i++) {
    try {
      const rawJson = $jsonLdScripts.eq(i).html() || "";
      const clean = rawJson.replace(/\/\* <\!\[CDATA\[ \*\/|\/\* \]\]> \*\//g, "").trim();
      if (!clean) continue;
      const data = JSON.parse(clean);
      if (
        !posterUrl &&
        data &&
        typeof data.image === "string" &&
        data.image.startsWith("http") &&
        !data.image.includes("default-share") &&
        !data.image.includes("empty-poster")
      ) {
        posterUrl = data.image;
      }
      if (!director && data && data.director) {
        const dirArr = Array.isArray(data.director) ? data.director : [data.director];
        const dirNames: string[] = [];
        for (const d of dirArr) {
          const dName = typeof d === "string" ? d.trim() : d?.name?.trim();
          if (dName) {
            dirNames.push(dName);
            const sameAs = typeof d === "object" ? normalizePersonUrl(d?.sameAs) : undefined;
            if (sameAs) {
              directorUrls[dName] = sameAs;
            }
          }
        }
        if (dirNames.length > 0) {
          director = dirNames.join(" & ");
        }
      }
      if (cast.length === 0 && data && data.actor && Array.isArray(data.actor)) {
        for (const a of data.actor) {
          const aName = typeof a === "string" ? a.trim() : a?.name?.trim();
          if (aName) {
            cast.push(aName);
            const sameAs = typeof a === "object" ? normalizePersonUrl(a?.sameAs) : undefined;
            if (sameAs) {
              castUrls[aName] = sameAs;
            }
          }
        }
      }
    } catch {
      // Fallback'lere geç
    }
  }

  // 2. HTML Meta Fallback (Letterboxd <meta name="twitter:data1" content="Director Name">)
  if (!director) {
    const twitterDir = $('meta[name="twitter:data1"]').attr("content")?.trim();
    if (twitterDir && !twitterDir.includes("http")) {
      director = decodeHtmlEntities(twitterDir);
    }
  }

  // 3. HTML /director/ ve /actor/ linklerinden gerçek URL'leri tamamla
  $('a[href^="/director/"]').each((_, el) => {
    const href = $(el).attr("href") || "";
    const name = decodeHtmlEntities($(el).text().trim());
    if (name && name !== "…" && !name.includes("More")) {
      if (!director) director = name;
      if (!directorUrls[name]) {
        const url = normalizePersonUrl(href);
        if (url) directorUrls[name] = url;
      }
    }
  });

  $('a[href^="/actor/"]').each((_, el) => {
    const href = $(el).attr("href") || "";
    const name = decodeHtmlEntities($(el).text().trim());
    if (name && name !== "…" && !name.includes("More") && !castUrls[name]) {
      const url = normalizePersonUrl(href);
      if (url) castUrls[name] = url;
    }
  });

  // 4. OpenGraph og:image kontrolü (16:9 yatay backdrop görseli olmamasını sağla)
  if (!posterUrl) {
    const ogImg = $('meta[property="og:image"]').attr("content");
    if (
      ogImg &&
      ogImg.includes("a.ltrbxd.com") &&
      !ogImg.includes("empty-poster") &&
      !ogImg.includes("-1200-1200-675-675-")
    ) {
      posterUrl = ogImg;
    }
  }

  if (posterUrl || director || cast.length > 0) {
    return {
      rejectedByYear: false,
      details: {
        posterUrl,
        director,
        cast,
        directorUrls: Object.keys(directorUrls).length > 0 ? directorUrls : undefined,
        castUrls: Object.keys(castUrls).length > 0 ? castUrls : undefined,
        filmYear: pageYear || targetYear,
        filmTitle: fullTitle ? fullTitle.replace(/\s*\(\d{4}\)$/, "").trim() : undefined,
      },
    };
  }

  return { rejectedByYear: false, details: null };
}

interface ResolveWithStatusResult {
  details: LetterboxdFilmMetadata | null;
  blocked: boolean;
}

async function resolveLetterboxdDetailsWithStatus(
  slug: string,
  filmYear?: number
): Promise<ResolveWithStatusResult> {
  if (!slug) return { details: null, blocked: false };
  const cleanSlug = slug.trim().toLowerCase();

  let targetYear = filmYear;
  if (!targetYear) {
    targetYear = extractYearFromSlug(cleanSlug);
  }

  const cacheKey = targetYear ? `${cleanSlug}:${targetYear}` : cleanSlug;
  if (filmDetailsCache.has(cacheKey)) {
    return { details: filmDetailsCache.get(cacheKey) ?? null, blocked: false };
  }

  const urlsToTry: string[] = [];
  urlsToTry.push(`https://letterboxd.com/film/${cleanSlug}/`);
  if (targetYear && !cleanSlug.endsWith(`-${targetYear}`)) {
    urlsToTry.push(`https://letterboxd.com/film/${cleanSlug}-${targetYear}/`);
  }
  if (extractYearFromSlug(cleanSlug) !== undefined) {
    const slugNoYear = cleanSlug.replace(/-\d{4}$/, "");
    if (slugNoYear !== cleanSlug) {
      urlsToTry.push(`https://letterboxd.com/film/${slugNoYear}/`);
    }
  }

  let sawBlockOrError = false;
  let sawValidNotFound = false;

  for (const url of urlsToTry) {
    try {
      const res = await fetch(url, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        },
        redirect: "follow",
        signal: AbortSignal.timeout(2500),
      });

      if (res.status === 403 || res.status === 429 || res.status >= 500) {
        sawBlockOrError = true;
        continue;
      }
      if (res.status === 404) {
        sawValidNotFound = true;
        continue;
      }
      if (!res.ok) {
        sawBlockOrError = true;
        continue;
      }

      const html = await res.text();
      if (html.includes("Just a moment...") || html.includes("cf-browser-verification")) {
        sawBlockOrError = true;
        continue;
      }

      const parsed = parseFilmMetadataFromHtml(html, targetYear);
      if (parsed.rejectedByYear) {
        continue;
      }

      if (parsed.details) {
        cacheFilmMetadata(cleanSlug, targetYear, parsed.details);
        return { details: parsed.details, blocked: false };
      }
    } catch {
      sawBlockOrError = true;
    }
  }

  // Yalnızca bloklanma/ağ hatası yoksa null sonucunu önbelleğe al (geçici 403/429 önbelleği zehirlemesin)
  if (!sawBlockOrError && sawValidNotFound) {
    setBoundedFilmDetailsCache(cacheKey, null);
  }
  return { details: null, blocked: sawBlockOrError };
}

/**
 * Letterboxd film sayfasından resmi, en güncel JSON-LD verisini çeker.
 * İsim benzerliğinden doğabilecek yanlış film/afiş eşleşmesini engellemek için
 * yıl doğrulaması (year validation) yapar.
 */
export async function resolveLetterboxdDetails(
  slug: string,
  filmYear?: number
): Promise<LetterboxdFilmMetadata | null> {
  const res = await resolveLetterboxdDetailsWithStatus(slug, filmYear);
  return res.details;
}

/**
 * Geriye dönük uyumluluk: Resmi en güncel afişi çeker.
 */
export async function resolveCanonicalLetterboxdPoster(slug: string): Promise<string | null> {
  const details = await resolveLetterboxdDetails(slug);
  return details?.posterUrl || null;
}

/**
 * Karşılaştırma sonuçlarındaki filmlerin afişlerini ve ekip (cast/director) bilgilerini denetler.
 * Eksik afişleri veya veritabanında yer almayan filmlerin yönetmen ve oyuncu kadrosunu
 * dinamik olarak Letterboxd resmi JSON-LD kaynağından günceller.
 */
export async function ensureAuthenticPosters(
  movies: MatchedMovie[],
  signal?: AbortSignal
): Promise<void> {
  // 1. Önce yerel veritabanında bilinen filmlerin ekip bilgilerini filme doğrudan aktar
  for (const movie of movies) {
    if (!movie.filmYear && movie.slug) {
      movie.filmYear = extractYearFromSlug(movie.slug, movie.filmTitle);
    }
    const local = getMovieCredits(movie);
    if (local.cast && local.cast.length > 0 && (!movie.cast || movie.cast.length === 0)) {
      movie.cast = local.cast;
    }
    if (local.director && !movie.director) {
      movie.director = local.director;
    }
  }

  const isCorruptPoster = (url?: string) =>
    !url ||
    url === LETTERBOXD_DEFAULT_POSTER ||
    url.includes("empty-poster") ||
    url.includes("spacer") ||
    url.includes("transparent.gif") ||
    url.startsWith("data:") ||
    url.includes("alternative-poster");

  // 2. Afişi eksik/bozuk olan veya henüz oyuncu kadrosu ya da yönetmeni bulunamamış filmleri tespit et
  const needsResolution = movies.filter((m) => {
    const hasCorrupt = isCorruptPoster(m.posterUrl);
    const needsCredits = (!m.cast || m.cast.length === 0) || !m.director;
    return hasCorrupt || needsCredits;
  });

  const applyDetails = (movie: MatchedMovie, details: LetterboxdFilmMetadata) => {
    if (details.posterUrl && isCorruptPoster(movie.posterUrl)) {
      movie.posterUrl = details.posterUrl;
    }
    if (details.director && !movie.director) {
      movie.director = details.director;
    }
    if (details.cast && details.cast.length > 0 && (!movie.cast || movie.cast.length === 0)) {
      movie.cast = details.cast;
    }
    if (details.directorUrls) {
      movie.directorUrls = { ...(movie.directorUrls || {}), ...details.directorUrls };
    }
    if (details.castUrls) {
      movie.castUrls = { ...(movie.castUrls || {}), ...details.castUrls };
    }
    if (!movie.filmYear && details.filmYear) {
      movie.filmYear = details.filmYear;
    }
  };

  // 2.5 KALICI ÖNBELLEK (Firestore `film_cache`): Daha önce çözülmüş filmleri anında yükle
  let remainingToResolve = needsResolution;
  if (needsResolution.length > 0 && typeof window === "undefined" && !signal?.aborted) {
    const fsHits = await getFilmsMetadataFromFirestore(
      needsResolution
        .filter((m) => Boolean(m.slug))
        .map((m) => ({ slug: m.slug!, filmYear: m.filmYear }))
    );

    if (fsHits.size > 0) {
      const fsHitSlugs = new Set<string>();
      for (const movie of needsResolution) {
        if (!movie.slug) continue;
        const slugKey = movie.slug.trim().toLowerCase();
        const hit = fsHits.get(slugKey);
        if (hit) {
          fsHitSlugs.add(slugKey);
          applyDetails(movie, hit);
          cacheFilmMetadata(movie.slug, movie.filmYear, hit);
        }
      }
      remainingToResolve = needsResolution.filter((m) => {
        const hasCorrupt = isCorruptPoster(m.posterUrl);
        if (hasCorrupt || !m.director) return true;
        // Firestore hit'i zaten geldiyse boş cast (belgesel/kısa film) için tekrar HTTP isteği atma
        const slugKey = m.slug?.trim().toLowerCase();
        if (slugKey && fsHitSlugs.has(slugKey)) return false;
        return !m.cast || m.cast.length === 0;
      });
    }
  }

  // ANA HAT (Şebeke): Hızlı Node fetch (/film/<slug>/ JSON-LD) + Erken Cloudflare Devre Kesici
  const tier1Candidates: MatchedMovie[] = [];

  if (remainingToResolve.length > 0) {
    const batchSize = 16;
    for (let i = 0; i < remainingToResolve.length; i += batchSize) {
      if (signal?.aborted) return;
      const batch = remainingToResolve.slice(i, i + batchSize);
      let blockedInBatch = 0;

      await Promise.all(
        batch.map(async (movie) => {
          if (!movie.slug || signal?.aborted) return;
          const { details, blocked } = await resolveLetterboxdDetailsWithStatus(
            movie.slug,
            movie.filmYear
          );
          if (details) {
            applyDetails(movie, details);
            void saveFilmMetadataToFirestore(movie.slug, movie.filmYear, details);
          }
          if (blocked) {
            blockedInBatch++;
          }
          if (blocked || isCorruptPoster(movie.posterUrl)) {
            tier1Candidates.push(movie);
          }
        })
      );

      // Cloudflare düz fetch'i blokluyorsa kalan yüzlerce film için boşa fetch beklemeyip doğrudan Puppeteer'a geç
      if (blockedInBatch >= 8 && i + batchSize < remainingToResolve.length) {
        console.warn(
          `[ensureAuthenticPosters] Cloudflare blokajı tespit edildi (${blockedInBatch}/${batch.length}); kalan ${remainingToResolve.length - (i + batchSize)} film doğrudan Puppeteer'a aktarılıyor.`
        );
        tier1Candidates.push(...remainingToResolve.slice(i + batchSize));
        break;
      }
    }
  }

  if (signal?.aborted) return;

  // 1. JENERATÖR (Letterboxd İçi Yedek): Düz fetch 403/429 yediyse veya afiş gelmediyse
  // Cloudflare'i geçmiş Puppeteer oturumu içinden gerçek Letterboxd afiş/detaylarını al
  if (tier1Candidates.length > 0 && typeof window === "undefined") {
    try {
      console.warn(
        `[generator-1] Ana hatta ${tier1Candidates.length} film için blok/eksik tespit edildi, Puppeteer Letterboxd yedeği devreye giriyor...`
      );
      const { resolveFilmsWithBrowser } = await import("./puppeteer-scraper");
      const browserResolved = await resolveFilmsWithBrowser(
        tier1Candidates
          .filter((m) => Boolean(m.slug))
          .map((m) => ({ slug: m.slug!, filmYear: m.filmYear, filmTitle: m.filmTitle })),
        signal
      );

      for (const movie of tier1Candidates) {
        if (!movie.slug) continue;
        const details = browserResolved.get(movie.slug.trim().toLowerCase());
        if (details) {
          applyDetails(movie, details);
          cacheFilmMetadata(movie.slug, movie.filmYear, details);
          void saveFilmMetadataToFirestore(movie.slug, movie.filmYear, details);
        }
      }
    } catch (err) {
      console.warn("[generator-1] Puppeteer film yedeği hatası:", err);
    }
  }

  // 2. JENERATÖR (TMDb Son Çare Sigortası): Üstteki iki Letterboxd katmanı da başarısız olduysa
  // yalnızca afişi/bilgisi hala eksik kalan filmler için TMDB_API_KEY varsa TMDb'den kurtar
  const tier2Candidates = movies.filter((m) => isCorruptPoster(m.posterUrl));
  if (tier2Candidates.length > 0 && process.env.TMDB_API_KEY) {
    console.warn(
      `[generator-2] ${tier2Candidates.length} film Letterboxd katmanlarından çözülemedi, TMDb son çare yedeği devreye giriyor...`
    );
    const tmdbBatchSize = 8;
    for (let i = 0; i < tier2Candidates.length; i += tmdbBatchSize) {
      const batch = tier2Candidates.slice(i, i + tmdbBatchSize);
      await Promise.all(
        batch.map(async (movie) => {
          const tmdb = await fetchTmdbFallbackDetails(movie.filmTitle, movie.filmYear);
          if (tmdb) {
            if (tmdb.posterUrl && isCorruptPoster(movie.posterUrl)) {
              movie.posterUrl = tmdb.posterUrl;
            }
            if (tmdb.director && !movie.director) {
              movie.director = tmdb.director;
            }
            if (tmdb.cast && tmdb.cast.length > 0 && (!movie.cast || movie.cast.length === 0)) {
              movie.cast = tmdb.cast;
            }
          }
        })
      );
    }
  }

  // 3. Son denetim: Eğer hala kadrosu veya yönetmeni boş olan varsa başlık normalizasyonuyla yerel veritabanından çek
  for (const movie of movies) {
    const fallback = getMovieCredits(movie);
    if (!movie.cast || movie.cast.length === 0) {
      if (fallback.cast && fallback.cast.length > 0) {
        movie.cast = fallback.cast;
      }
    }
    if (!movie.director && fallback.director) {
      movie.director = fallback.director;
    }
  }
}

export async function compareUserProfiles(
  user1Name: string,
  user2Name: string,
  options?: { maxPages?: number; signal?: AbortSignal }
): Promise<ComparisonResult> {
  const [cleanUser1, cleanUser2] = await Promise.all([
    resolveUsernameAsync(user1Name),
    resolveUsernameAsync(user2Name),
  ]);
  const maxPages = options?.maxPages ?? 100;
  const signal = options?.signal;

  // [b1] 1. İkili Karşılaştırma Önbelleği (Comparison Cache) Kontrolü (10 dk)
  const cachedComparison = b1GetComparisonCache(cleanUser1, cleanUser2);
  if (cachedComparison) {
    const hasAltPosters = cachedComparison.sharedMovies.some(
      (m) => m.posterUrl && m.posterUrl.includes("alternative-poster")
    );
    if (!hasAltPosters) {
      return cachedComparison;
    }
    console.log(`[b1-cache] Alternatif afiş tespit edildi, ikili önbellek yenileniyor...`);
  }

  let profile1: UserProfile;
  let profile2: UserProfile;

  // [b1] 2. Bireysel Profil Önbelleği + Devam Eden İstek (inFlightUserPromises) Kontrolü
  const cachedUser1 = b1GetUserCache(cleanUser1);
  const cachedUser2 = b1GetUserCache(cleanUser2);
  const inFlightUser1 = cachedUser1 ? null : b1GetInFlightUser(cleanUser1);
  const inFlightUser2 = cachedUser2 ? null : b1GetInFlightUser(cleanUser2);

  const cachedToUserProfile = (username: string, cached: B1CachedUserData): UserProfile => ({
    username,
    displayName: cached.profileDetails?.displayName || username,
    avatarUrl: cached.profileDetails?.avatarUrl || LETTERBOXD_DEFAULT_AVATAR,
    ratingsCount: cached.films.length,
    items: cached.films,
  });

  const resolveOrReuseUser = async (
    rawName: string,
    cleanName: string,
    cached: B1CachedUserData | null,
    inFlight: Promise<B1CachedUserData> | null
  ): Promise<UserProfile> => {
    if (cached) return cachedToUserProfile(cleanName, cached);
    if (inFlight) {
      try {
        console.log(`[b1-cache] DEDUPLICATION: @${cleanName} için devam eden tarama bekleniyor.`);
        const shared = await inFlight;
        return cachedToUserProfile(cleanName, shared);
      } catch (err) {
        if (signal?.aborted) throw err;
        console.warn(`[b1-cache] Paylaşılan @${cleanName} isteği başarısız oldu, tekil taramaya düşülüyor.`);
      }
    }
    return fetchLetterboxdProfile(rawName, maxPages, signal);
  };

  if (cachedUser1 && cachedUser2) {
    console.log(`[b1-cache] HER İKİ KULLANICI ÖNBELLEKTE: @${cleanUser1} ve @${cleanUser2} için Chromium açılmadan bellekten analiz yapılıyor.`);
    profile1 = cachedToUserProfile(cleanUser1, cachedUser1);
    profile2 = cachedToUserProfile(cleanUser2, cachedUser2);
  } else if (cachedUser1 || inFlightUser1 || cachedUser2 || inFlightUser2) {
    console.log(
      `[b1-cache] KISMİ ÖNBELLEK / PAYLAŞIM: @${cleanUser1} (${cachedUser1 ? "cache" : inFlightUser1 ? "in-flight" : "fetch"}) ve @${cleanUser2} (${cachedUser2 ? "cache" : inFlightUser2 ? "in-flight" : "fetch"}) çözümleniyor.`
    );
    const [p1, p2] = await Promise.all([
      resolveOrReuseUser(user1Name, cleanUser1, cachedUser1, inFlightUser1),
      resolveOrReuseUser(user2Name, cleanUser2, cachedUser2, inFlightUser2),
    ]);
    profile1 = p1;
    profile2 = p2;
  } else if (ENABLE_PURE_HTTP_U1) {
    // [u1] Vercel-Ready Saf HTTP Modu:
    // Chromium/Puppeteer başlatmadan iki kullanıcıyı doğrudan paralel HTTP fetch ile 1-2 saniyede çeker.
    console.log(`[u1] Saf HTTP modu devrede: @${cleanUser1} ve @${cleanUser2} paralel olarak çekiliyor.`);
    const [p1, p2] = await Promise.all([
      fetchLetterboxdProfile(user1Name, maxPages, signal),
      fetchLetterboxdProfile(user2Name, maxPages, signal),
    ]);
    profile1 = p1;
    profile2 = p2;
  } else if (typeof window === "undefined") {
    try {
      // 1. TEK TARAYICI ÖRNEĞİ, ÇİFT SEKME (DUAL TABS) + EŞZAMANLI İSTEK TEKİLLEŞTİRME
      const dualPromise = (async (): Promise<{ user1: B1CachedUserData; user2: B1CachedUserData }> => {
        const { scrapeDualUsersWithBrowser } = await import("./puppeteer-scraper");

        const [avatar1Promise, avatar2Promise, dualScraped] = await Promise.all([
          fetchLetterboxdAvatar(cleanUser1).catch(() => null),
          fetchLetterboxdAvatar(cleanUser2).catch(() => null),
          scrapeDualUsersWithBrowser(cleanUser1, cleanUser2, maxPages),
        ]);

        const { user1Data, user2Data } = dualScraped;

        // 0 film durumunda profil varlığı denetimi
        if (user1Data.films.length === 0) {
          const validation = await validateLetterboxdUsername(cleanUser1);
          if (!validation.valid) {
            throw new Error(`@${cleanUser1} için geçerli bir Letterboxd profili bulunamadı.`);
          }
        }
        if (user2Data.films.length === 0) {
          const validation = await validateLetterboxdUsername(cleanUser2);
          if (!validation.valid) {
            throw new Error(`@${cleanUser2} için geçerli bir Letterboxd profili bulunamadı.`);
          }
        }

        const isValidAvatar = (url?: string | null) =>
          Boolean(
            url &&
              !url.includes("ui-avatars.com") &&
              !url.includes("default-share") &&
              !url.includes("avatar-0-80") &&
              !url.includes("letterboxd-logo")
          );

        const p1Details = {
          displayName: user1Data.profileDetails?.displayName || cleanUser1,
          avatarUrl:
            (isValidAvatar(user1Data.profileDetails?.avatarUrl) ? user1Data.profileDetails.avatarUrl : null) ||
            (isValidAvatar(avatar1Promise) ? avatar1Promise : null) ||
            LETTERBOXD_DEFAULT_AVATAR,
        };
        const p2Details = {
          displayName: user2Data.profileDetails?.displayName || cleanUser2,
          avatarUrl:
            (isValidAvatar(user2Data.profileDetails?.avatarUrl) ? user2Data.profileDetails.avatarUrl : null) ||
            (isValidAvatar(avatar2Promise) ? avatar2Promise : null) ||
            LETTERBOXD_DEFAULT_AVATAR,
        };

        b1SetUserCache(cleanUser1, {
          films: user1Data.films,
          profileDetails: p1Details,
        });
        b1SetUserCache(cleanUser2, {
          films: user2Data.films,
          profileDetails: p2Details,
        });

        const now = Date.now();
        return {
          user1: {
            films: user1Data.films,
            profileDetails: p1Details,
            cachedAt: now,
          },
          user2: {
            films: user2Data.films,
            profileDetails: p2Details,
            cachedAt: now,
          },
        };
      })();

      // İkili tarama bitene kadar her iki kullanıcıyı da inFlightUserPromises'a kaydet
      b1TrackInFlightUser(
        cleanUser1,
        dualPromise.then((res) => res.user1)
      );
      b1TrackInFlightUser(
        cleanUser2,
        dualPromise.then((res) => res.user2)
      );

      const { user1: resolvedUser1, user2: resolvedUser2 } = signal
        ? await new Promise<Awaited<typeof dualPromise>>((resolve, reject) => {
            if (signal.aborted) {
              reject(new Error("İstek iptal edildi (Aborted)."));
              return;
            }
            const onAbort = () => reject(new Error("İstek iptal edildi (Aborted)."));
            signal.addEventListener("abort", onAbort, { once: true });
            dualPromise.then(
              (val) => {
                signal.removeEventListener("abort", onAbort);
                resolve(val);
              },
              (err) => {
                signal.removeEventListener("abort", onAbort);
                reject(err);
              }
            );
          })
        : await dualPromise;
      profile1 = cachedToUserProfile(cleanUser1, resolvedUser1);
      profile2 = cachedToUserProfile(cleanUser2, resolvedUser2);
    } catch (dualErr: any) {
      if (
        dualErr.message &&
        (dualErr.message.includes("gizli") ||
          dualErr.message.includes("bulunamadı") ||
          dualErr.message.includes("404") ||
          dualErr.message.includes("Page not found") ||
          dualErr.message.includes("Aborted") ||
          dualErr.message.includes("iptal edildi"))
      ) {
        throw dualErr;
      }
      console.warn("Çift sekme tarayıcı kazıma hatası, standart fallback'e geçiliyor:", dualErr);
      const [p1, p2] = await Promise.all([
        fetchLetterboxdProfile(user1Name, maxPages, signal),
        fetchLetterboxdProfile(user2Name, maxPages, signal),
      ]);
      profile1 = p1;
      profile2 = p2;
    }
  } else {
    const [p1, p2] = await Promise.all([
      fetchLetterboxdProfile(user1Name, maxPages, signal),
      fetchLetterboxdProfile(user2Name, maxPages, signal),
    ]);
    profile1 = p1;
    profile2 = p2;
  }

  // Index User 2 archive items strictly by unique Letterboxd slug (PRIMARY KEY)
  const user2Map = new Map<string, LetterboxdItem>();

  profile2.items.forEach((item) => {
    const slugKey = item.slug ? item.slug.toLowerCase().trim() : "";
    if (slugKey) {
      user2Map.set(slugKey, item);
    }
  });

  const sharedMovies: MatchedMovie[] = [];
  const seenSlugs = new Set<string>();

  for (const item1 of profile1.items) {
    const slug1 = item1.slug ? item1.slug.toLowerCase().trim() : "";
    if (!slug1 || seenSlugs.has(slug1)) continue;

    // Direct O(1) matching: user1Film.slug === user2Film.slug
    const item2 = user2Map.get(slug1);

    // KESİN KESİŞİM (STRICT INTERSECTION ONLY): Only include if ALSO present in user 2's archive via slug
    if (item2) {
      seenSlugs.add(slug1);

      const r1 = item1.memberRating !== undefined && item1.memberRating !== null ? Number(item1.memberRating) : null;
      const r2 = item2.memberRating !== undefined && item2.memberRating !== null ? Number(item2.memberRating) : null;

      const hasBothRatings = r1 !== null && r2 !== null && !isNaN(r1) && !isNaN(r2);
      const diff = hasBothRatings ? Math.round(Math.abs(r1 - r2) * 10) / 10 : 0;
      const avg = hasBothRatings
        ? Math.round(((r1 + r2) / 2) * 10) / 10
        : r1 !== null && !isNaN(r1)
          ? r1
          : r2 !== null && !isNaN(r2)
            ? r2
            : 0;

      // Afiş önceliklendirme: Version hash (?v=) içeren çalışan CDN linki > Herhangi geçerli link > Default poster
      const hasVersion = (url?: string) => Boolean(url && url.includes("?v="));
      const isRealPoster = (url?: string) =>
        Boolean(
          url &&
          !url.startsWith("data:") &&
          !url.includes("empty-poster") &&
          !url.includes("spacer.gif") &&
          !url.includes("transparent.gif") &&
          url !== LETTERBOXD_DEFAULT_POSTER
        );

      // Poster önceliği: Resmi afiş (a.ltrbxd.com ile ?v= versiyon hash'i), kullanıcının seçtiği /alternative-poster/'a tercih edilir
      const isOfficialPoster = (url?: string) =>
        Boolean(
          url &&
          url.includes("a.ltrbxd.com") &&
          !url.includes("alternative-poster") &&
          !url.includes("empty-poster") &&
          !url.includes("spacer") &&
          hasVersion(url)
        );

      let posterUrl = LETTERBOXD_DEFAULT_POSTER;
      if (isOfficialPoster(item1.posterUrl)) {
        posterUrl = item1.posterUrl!;
      } else if (isOfficialPoster(item2.posterUrl)) {
        posterUrl = item2.posterUrl!;
      } else if (hasVersion(item1.posterUrl) && !item1.posterUrl?.includes("alternative-poster")) {
        posterUrl = item1.posterUrl!;
      } else if (hasVersion(item2.posterUrl) && !item2.posterUrl?.includes("alternative-poster")) {
        posterUrl = item2.posterUrl!;
      } else if (hasVersion(item1.posterUrl)) {
        posterUrl = item1.posterUrl!;
      } else if (hasVersion(item2.posterUrl)) {
        posterUrl = item2.posterUrl!;
      } else if (isRealPoster(item1.posterUrl)) {
        posterUrl = item1.posterUrl!;
      } else if (isRealPoster(item2.posterUrl)) {
        posterUrl = item2.posterUrl!;
      }

      const filmSlug = slug1;
      const letterboxdUrl =
        item1.link || item2.link || `https://letterboxd.com/film/${filmSlug}/`;

      let filmYear = item1.filmYear || item2.filmYear;
      if (!filmYear && filmSlug) {
        filmYear = extractYearFromSlug(filmSlug, item1.filmTitle);
      }

      sharedMovies.push({
        filmTitle: item1.filmTitle,
        filmYear,
        user1Rating: r1,
        user2Rating: r2,
        ratingDiff: diff,
        averageRating: avg,
        posterUrl,
        slug: filmSlug,
        letterboxdUrl,
      });
    }
  }

  console.log(
    `[@${profile1.username}] Toplam: ${profile1.items.length} | [@${profile2.username}] Toplam: ${profile2.items.length} | KESİN ORTAK: ${sharedMovies.length}`
  );

  // Sort by highest combined rating score
  sharedMovies.sort((a, b) => {
    const bothA = a.user1Rating !== null && a.user2Rating !== null;
    const bothB = b.user1Rating !== null && b.user2Rating !== null;
    if (bothA && !bothB) return -1;
    if (!bothA && bothB) return 1;

    if (bothA && bothB) {
      const avgA = (Number(a.user1Rating) + Number(a.user2Rating)) / 2;
      const avgB = (Number(b.user1Rating) + Number(b.user2Rating)) / 2;
      if (avgB !== avgA) return avgB - avgA;
      const diffA = Math.abs(Number(a.user1Rating) - Number(a.user2Rating));
      const diffB = Math.abs(Number(b.user1Rating) - Number(b.user2Rating));
      if (diffA !== diffB) return diffA - diffB;
      return (b.filmYear || 0) - (a.filmYear || 0);
    }

    return b.averageRating - a.averageRating;
  });

  // 3. AFİŞ DOĞRULAMA VE EN GÜNCEL KANONİK AFİŞLERİ GARANTİLEME
  await ensureAuthenticPosters(sharedMovies, signal);

  // Calculate compatibility score with weighted model: 40% Catalog Overlap + 60% Rating Affinity
  const filmA = profile1.items.length;
  const filmB = profile2.items.length;
  const ortakFilm = sharedMovies.length;

  const { score: matchPercentage, scoreFormatted } = calculateCompatibilityScore(
    ortakFilm,
    filmA,
    filmB,
    sharedMovies
  );

  let finalSharedMovies = sharedMovies;
  let posters = sharedMovies.map((m) => m.posterUrl).filter(Boolean);
  let isGenreMatchFallback = false;

  if (sharedMovies.length === 0) {
    // 0 Shared Movies -> Zıt Kutuplar Mode (%0 Kesişim)
    isGenreMatchFallback = true;

    // Extract top rated unshared movies from profile1 and profile2 for recommendations
    const user1Only = profile1.items
      .filter((i) => !user2Map.has(i.slug ? i.slug.toLowerCase().trim() : ""))
      .sort((a, b) => (b.memberRating ?? 0) - (a.memberRating ?? 0))
      .slice(0, 8);

    const user1Slugs = new Set(
      profile1.items.map((i) => (i.slug ? i.slug.toLowerCase().trim() : "")).filter(Boolean)
    );

    const user2Only = profile2.items
      .filter((i) => !user1Slugs.has(i.slug ? i.slug.toLowerCase().trim() : ""))
      .sort((a, b) => (b.memberRating ?? 0) - (a.memberRating ?? 0))
      .slice(0, 8);

    const recommendations: MatchedMovie[] = [];

    const isReal = (url?: string) =>
      Boolean(url && !url.includes("empty-poster") && !url.includes("spacer"));

    user1Only.forEach((item1) => {
      const filmSlug = item1.slug ? item1.slug.toLowerCase().trim() : "";
      if (!filmSlug) return;
      const posterUrl = isReal(item1.posterUrl) ? item1.posterUrl! : LETTERBOXD_DEFAULT_POSTER;
      recommendations.push({
        filmTitle: item1.filmTitle,
        filmYear: item1.filmYear,
        user1Rating: item1.memberRating ?? null,
        user2Rating: null,
        ratingDiff: 0,
        averageRating: item1.memberRating ?? 0,
        posterUrl,
        slug: filmSlug,
        letterboxdUrl: item1.link || `https://letterboxd.com/film/${filmSlug}/`,
        isRecommendation: true,
      });
    });

    user2Only.forEach((item2) => {
      const filmSlug = item2.slug ? item2.slug.toLowerCase().trim() : "";
      if (!filmSlug) return;
      const posterUrl = isReal(item2.posterUrl) ? item2.posterUrl! : LETTERBOXD_DEFAULT_POSTER;
      recommendations.push({
        filmTitle: item2.filmTitle,
        filmYear: item2.filmYear,
        user1Rating: null,
        user2Rating: item2.memberRating ?? null,
        ratingDiff: 0,
        averageRating: item2.memberRating ?? 0,
        posterUrl,
        slug: filmSlug,
        letterboxdUrl: item2.link || `https://letterboxd.com/film/${filmSlug}/`,
        isRecommendation: true,
      });
    });

    await ensureAuthenticPosters(recommendations, signal);
    finalSharedMovies = recommendations;
    posters = recommendations.map((m) => m.posterUrl).filter(Boolean);
  }

  // Hot takes: both users rated & rating difference >= MIN_HOT_TAKE_DIFF stars
  const hotTakes = [...sharedMovies]
    .filter((m) => m.user1Rating !== null && m.user2Rating !== null && m.ratingDiff >= MIN_HOT_TAKE_DIFF)
    .sort((a, b) => b.ratingDiff - a.ratingDiff);

  // KURAL 1: GEÇERLİ PUAN KONTROLÜ (Hem kullanıcı 1 hem de kullanıcı 2 geçerli sayısal puan vermiş olmalı)
  const bothRatedShared = sharedMovies.filter(
    (m) =>
      m.user1Rating !== null &&
      m.user2Rating !== null &&
      typeof m.user1Rating === "number" &&
      typeof m.user2Rating === "number" &&
      !isNaN(m.user1Rating) &&
      !isNaN(m.user2Rating) &&
      m.user1Rating > 0 &&
      m.user2Rating > 0
  );

  let topMatch: MatchedMovie | null = null;

  if (bothRatedShared.length > 0) {
    const sortedCandidates = [...bothRatedShared].sort((a, b) => {
      const r1A = Number(a.user1Rating);
      const r2A = Number(a.user2Rating);
      const avgA = (r1A + r2A) / 2;
      const diffA = Math.abs(r1A - r2A);

      const r1B = Number(b.user1Rating);
      const r2B = Number(b.user2Rating);
      const avgB = (r1B + r2B) / 2;
      const diffB = Math.abs(r1B - r2B);

      // KURAL 1: En Yüksek Ortalama Puan (avgScore)
      if (avgB !== avgA) {
        return avgB - avgA;
      }

      // KURAL 2: Tie-Breaker 1 - En Küçük Puan Farkı (En çok anlaşılan)
      if (diffA !== diffB) {
        return diffA - diffB;
      }

      // KURAL 3: Tie-Breaker 2 - Çıkış Yılı (Yeni olan önce)
      const yearA = a.filmYear || 0;
      const yearB = b.filmYear || 0;
      if (yearB !== yearA) {
        return yearB - yearA;
      }

      // KURAL 4: Tie-Breaker 3 - Alfabetik Film İsmi
      return a.filmTitle.localeCompare(b.filmTitle, "tr");
    });

    topMatch = sortedCandidates[0];
  } else if (sharedMovies.length > 0) {
    const singleRatedCandidates = sharedMovies.filter(
      (m) => (m.user1Rating !== null && m.user1Rating > 0) || (m.user2Rating !== null && m.user2Rating > 0)
    );
    if (singleRatedCandidates.length > 0) {
      topMatch = [...singleRatedCandidates].sort((a, b) => b.averageRating - a.averageRating)[0];
    } else {
      topMatch = sharedMovies[0] || null;
    }
  }

  // Watchlist Roulette: Dashboard lazy olarak /api/watchlist üzerinden çeker;
  // ana eşleşme yanıtını bloklayıp geciktirmemek için burada bekletilmez.
  const watchlistRecommendations: WatchlistItem[] = [];

  const cinemaSynergy = isGenreMatchFallback
    ? computeCinemaSynergy([])
    : computeCinemaSynergy(finalSharedMovies);

  const comparisonResult: ComparisonResult = {
    user1: profile1,
    user2: profile2,
    matchPercentage,
    scoreFormatted,
    sharedMovies: finalSharedMovies,
    topMatch,
    hotTakes,
    posters,
    isGenreMatchFallback,
    watchlistRecommendations,
    cinemaSynergy,
  };

  // [b1] Karşılaştırma sonucunu önbelleğe kaydet (10 dakika)
  b1SetComparisonCache(cleanUser1, cleanUser2, comparisonResult);

  return comparisonResult;
}
