import { LetterboxdItem, WatchlistItem } from "./types";
// [b1] Eşzamanlılık ve bellek yönetimi kuyruğu
import { b1WithBrowserLock } from "./b1-cache";
import {
  resolveUsernameAsync,
  parseProfileDetailsFromHtml,
  parseFilmsFromHtml,
  parseWatchlistHtml,
  parseFilmMetadataFromHtml,
  LetterboxdFilmMetadata,
  fetchUserFilms,
  fetchRssItems,
  parseTotalFilmsCount,
  LETTERBOXD_DEFAULT_POSTER,
} from "./letterboxd";
import { extractYearFromSlug } from "./username-utils";

interface ScrapedFilm {
  slug: string;
  name: string;
  poster: string;
  rating: number;
  year?: number;
}

export const DEFAULT_MAX_SCRAPE_PAGES = 100;

export interface UserFilmsScrapeResult {
  films: LetterboxdItem[];
  profileDetails: { displayName: string; avatarUrl?: string };
}

let cachedPuppeteerExtraPromise: Promise<any> | null = null;

async function getPuppeteerExtra() {
  if (!cachedPuppeteerExtraPromise) {
    cachedPuppeteerExtraPromise = (async () => {
      const puppeteerExtra = (await import("puppeteer-extra")).default;
      const StealthPlugin = (await import("puppeteer-extra-plugin-stealth")).default;
      puppeteerExtra.use(StealthPlugin());
      return puppeteerExtra;
    })();
  }
  return cachedPuppeteerExtraPromise;
}

const BLOCKED_RESOURCE_TYPES = new Set(["image", "stylesheet", "font", "media"]);
const BLOCKED_URL_PATTERNS = [
  "googletagmanager.com",
  "google-analytics.com",
  "doubleclick.net",
  "googlesyndication.com",
  "scorecardresearch.com",
  "facebook.net",
  "amazon-adsystem.com",
];

async function configureFastPage(page: any): Promise<void> {
  await page.setViewport({ width: 1280, height: 800 });
  await page.setRequestInterception(true);
  page.on("request", (req: any) => {
    const resourceType = req.resourceType();
    if (BLOCKED_RESOURCE_TYPES.has(resourceType)) {
      req.abort().catch(() => {});
      return;
    }
    const url = req.url();
    if (BLOCKED_URL_PATTERNS.some((pattern) => url.includes(pattern))) {
      req.abort().catch(() => {});
      return;
    }
    req.continue().catch(() => {});
  });
}

async function extractFilmsFromDom(page: any): Promise<ScrapedFilm[]> {
  return page.evaluate((defaultPoster: string) => {
    let items = Array.from(document.querySelectorAll("li.griditem, ul.poster-list > li, li.poster-container"));
    if (items.length === 0) {
      items = Array.from(document.querySelectorAll("div.film-poster"));
    }

    return items
      .map((el) => {
        const reactComp = el.querySelector(".react-component") || el;
        const posterDiv = el.classList.contains("film-poster")
          ? el
          : (el.querySelector(".film-poster") || reactComp);
        const img = el.querySelector("img");

        const slug =
          el.querySelector("a")?.getAttribute("href")?.match(/\/film\/([^\/]+)\//)?.[1] ||
          posterDiv.getAttribute("data-target-link")?.match(/\/film\/([^\/]+)\//)?.[1] ||
          reactComp.getAttribute("data-item-slug") ||
          reactComp.getAttribute("data-film-slug") ||
          posterDiv.getAttribute("data-film-slug") ||
          posterDiv.getAttribute("data-item-slug") ||
          el.getAttribute("data-film-slug") ||
          el.getAttribute("data-item-slug") ||
          "";

        const name =
          reactComp.getAttribute("data-item-full-display-name") ||
          reactComp.getAttribute("data-item-name") ||
          img?.getAttribute("alt") ||
          posterDiv.getAttribute("data-film-name") ||
          posterDiv.getAttribute("data-item-name") ||
          "";

        const yearAttr =
          reactComp.getAttribute("data-film-release-year") ||
          reactComp.getAttribute("data-release-year") ||
          reactComp.getAttribute("data-item-release-year") ||
          posterDiv.getAttribute("data-film-release-year") ||
          posterDiv.getAttribute("data-release-year") ||
          el.getAttribute("data-film-release-year") ||
          el.getAttribute("data-release-year") ||
          el.getAttribute("data-year") ||
          "";

        let year: number | undefined = undefined;
        if (/^\d{4}$/.test(yearAttr)) {
          year = parseInt(yearAttr, 10);
        } else {
          const nameYearMatch = name.match(/\((\d{4})\)/);
          if (nameYearMatch) {
            year = parseInt(nameYearMatch[1], 10);
          } else {
            const slugYearMatch = slug.match(/-(\d{4})$/);
            if (slugYearMatch) {
              const parsedSlugYear = parseInt(slugYearMatch[1], 10);
              const maxYear = new Date().getFullYear() + 2;
              const cleanName = name.replace(/\s*\(\d{4}\)\s*$/, "").trim();
              const titleEndsWithSameDigits = new RegExp(`(?:^|\\s|[^0-9])${parsedSlugYear}$`).test(cleanName);
              if (parsedSlugYear >= 1888 && parsedSlugYear <= maxYear && !titleEndsWithSameDigits) {
                year = parsedSlugYear;
              }
            }
          }
        }

        const candidateSources = [
          (img?.getAttribute("srcset") || img?.srcset)?.split(",")[0]?.trim().split(" ")[0]?.trim(),
          img?.getAttribute("data-original"),
          img?.getAttribute("data-src"),
          img?.getAttribute("src"),
        ];

        let posterUrl: string | null = null;
        for (const c of candidateSources) {
          if (
            c &&
            !c.includes("empty-poster") &&
            !c.includes("spacer.gif") &&
            !c.includes("transparent.gif") &&
            !c.includes("/avatar/") &&
            !c.startsWith("data:image")
          ) {
            posterUrl = c.trim();
            break;
          }
        }

        if (posterUrl && posterUrl.startsWith("//")) {
          posterUrl = "https:" + posterUrl;
        }

        if (posterUrl && posterUrl.includes("a.ltrbxd.com/resized/")) {
          posterUrl = posterUrl.replace(/-\d+-\d+-\d+-\d+-crop\./, "-0-500-0-750-crop.");
        }

        // DOM'da gerçek afiş yoksa tahmini URL üretme; defaultPoster bırak ki
        // ensureAuthenticPosters Letterboxd'nin resmi afişini eksiksiz çeksin.
        const finalPoster = posterUrl || defaultPoster;

        const ratingEl = el.querySelector('.poster-viewingdata .rating, .rating, .poster-viewingdata [class*="rated-"]');
        let rating = 0;
        if (ratingEl) {
          const match =
            ratingEl.className.match(/\brated-(\d+)\b/) ||
            ratingEl.querySelector('[class*="rated-"]')?.className.match(/\brated-(\d+)\b/);
          if (match) {
            const val = parseInt(match[1], 10);
            if (val >= 1 && val <= 10) {
              rating = val / 2;
            }
          } else {
            const starText = ratingEl.textContent || "";
            const fullStars = (starText.match(/★/g) || []).length;
            const halfStar = /½/.test(starText) ? 0.5 : 0;
            if ((fullStars > 0 || halfStar > 0) && fullStars + halfStar <= 5) {
              rating = fullStars + halfStar;
            }
          }
        }

        return { slug: slug.trim().toLowerCase(), name, poster: finalPoster, rating, year };
      })
      .filter((f) => Boolean(f.slug));
  }, LETTERBOXD_DEFAULT_POSTER);
}

function checkProfileErrors(html: string, cleanUsername: string): void {
  if (
    html.includes("This profile is private") ||
    html.includes("This member’s profile is private") ||
    html.includes("This member's profile is private") ||
    html.includes("profile-message-private")
  ) {
    throw new Error(`@${cleanUsername} profili gizlidir.`);
  }

  if (
    html.includes("Page not found") &&
    (html.includes("Sorry, we can’t find the page") || html.includes("Sorry, we can't find the page"))
  ) {
    throw new Error(`@${cleanUsername} profili bulunamadı.`);
  }
}

function detectPagesToFetch(html: string, cleanUsername: string, maxPagesCap: number): number {
  const parsedCount = parseTotalFilmsCount(html, cleanUsername);
  const countBasedPages = parsedCount && parsedCount > 0 ? Math.ceil(parsedCount / 72) : 1;

  const pageMatches = Array.from(html.matchAll(/\/films\/page\/(\d+)\//gi));
  const pageNums = pageMatches.map((m) => parseInt(m[1], 10)).filter((n) => !isNaN(n));
  const maxPaginationPage = pageNums.length > 0 ? Math.max(...pageNums) : 1;

  const detected = Math.max(countBasedPages, maxPaginationPage);
  return Math.min(detected, maxPagesCap);
}

function isCloudflareChallengeHtml(html: string): boolean {
  return (
    html.includes("Just a moment...") ||
    html.includes("cf-browser-verification") ||
    html.includes("Enable JavaScript and cookies to continue")
  );
}

/**
 * Verilen browser instance'ı üzerinde tek bir sayfa (sekme) açarak
 * kullanıcının tüm Letterboxd filmlerini ve profil detaylarını kazır.
 * 1. sayfada Cloudflare oturumu açıldıktan sonra 2..N sayfalar aynı oturum içinden
 * paralel batch fetch ile çekilir; başarısız olan sayfa olursa otomatik page.goto fallback'i çalışır.
 */
export async function scrapeUserProfileAndFilms(
  browser: any,
  username: string,
  maxPagesCap: number = DEFAULT_MAX_SCRAPE_PAGES,
  signal?: AbortSignal
): Promise<UserFilmsScrapeResult> {
  if (signal?.aborted) {
    throw new Error("İstek iptal edildi (Aborted).");
  }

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

  const appendDomFilms = (films: ScrapedFilm[]) => {
    films.forEach((f) => {
      let filmTitle = f.name
        .replace(/^(poster for|a poster for)\s+/i, "")
        .replace(/\s+poster$/i, "")
        .trim();

      let filmYear: number | undefined = f.year;
      const yearMatch = filmTitle.match(/\((\d{4})\)$/);
      if (yearMatch) {
        filmYear = filmYear || parseInt(yearMatch[1], 10);
        filmTitle = filmTitle.replace(/\s*\(\d{4}\)$/, "").trim();
      }
      if (!filmYear && f.slug) {
        filmYear = extractYearFromSlug(f.slug, filmTitle);
      }

      addItem({
        guid: `letterboxd-${f.slug}`,
        title: f.name,
        filmTitle: filmTitle || f.slug,
        filmYear,
        slug: f.slug,
        link: `https://letterboxd.com/film/${f.slug}/`,
        posterUrl: f.poster || undefined,
        memberRating: f.rating > 0 ? f.rating : undefined,
        pubDate: new Date().toISOString(),
      });
    });
  };

  if (typeof window !== "undefined") {
    return fetchUserFilms(cleanUsername, maxPagesCap);
  }

  // RSS verisini tarayıcı kazımasıyla paralel başlat (sıfır ek bekleme)
  const rssPromise = fetchRssItems(cleanUsername).catch(() => [] as LetterboxdItem[]);

  const page = await browser.newPage();

  try {
    await configureFastPage(page);

    const page1Url = `https://letterboxd.com/${cleanUsername}/films/`;
    const response = await page.goto(page1Url, {
      waitUntil: "domcontentloaded",
      timeout: 15000,
    });

    const status = response ? response.status() : 200;
    if (status === 404) {
      throw new Error(`@${cleanUsername} profili bulunamadı (404).`);
    }

    await page.waitForSelector(".poster-list, ul.poster-list, li.griditem, body", { timeout: 5000 }).catch(() => {});

    const html1 = await page.content();
    if (isCloudflareChallengeHtml(html1)) {
      throw new Error("Letterboxd şu an yoğun, lütfen birkaç saniye sonra tekrar deneyin.");
    }
    checkProfileErrors(html1, cleanUsername);

    profileDetails = parseProfileDetailsFromHtml(html1, cleanUsername);
    let pagesToFetch = detectPagesToFetch(html1, cleanUsername, maxPagesCap);

    let page1Items = parseFilmsFromHtml(html1);
    if (page1Items.length === 0) {
      const domFilms = await extractFilmsFromDom(page);
      appendDomFilms(domFilms);
    } else {
      page1Items.forEach(addItem);
    }

    console.log(
      `[@${cleanUsername}] Sayfa 1: ${allUserMovies.length} film okundu. Hedef toplam sayfa: ${pagesToFetch}`
    );

    const navigateAndParsePage = async (pageNum: number): Promise<{ itemsCount: number; html: string }> => {
      const pageUrl = `https://letterboxd.com/${cleanUsername}/films/page/${pageNum}/`;
      const res = await page.goto(pageUrl, {
        waitUntil: "domcontentloaded",
        timeout: 15000,
      });
      if (res && res.status() === 404) {
        return { itemsCount: 0, html: "" };
      }
      await page.waitForSelector(".poster-list, ul.poster-list, li.griditem, body", { timeout: 5000 }).catch(() => {});
      const html = await page.content();
      let items = parseFilmsFromHtml(html);
      if (items.length === 0) {
        const domFilms = await extractFilmsFromDom(page);
        appendDomFilms(domFilms);
        return { itemsCount: domFilms.length, html };
      }
      items.forEach(addItem);
      return { itemsCount: items.length, html };
    };

    // Sayfa 2..N için aynı tarayıcı oturumu içinde paralel batch fetch
    if (pagesToFetch > 1 && allUserMovies.length > 0) {
      const BATCH_SIZE = 5;
      let lastFetchedHtml = html1;
      let reachedEnd = false;

      for (let startPage = 2; startPage <= pagesToFetch && !reachedEnd; startPage += BATCH_SIZE) {
        if (signal?.aborted) {
          throw new Error("İstek iptal edildi (Aborted).");
        }

        const batchPages: number[] = [];
        for (let p = startPage; p < startPage + BATCH_SIZE && p <= pagesToFetch; p++) {
          batchPages.push(p);
        }

        const batchResults: Array<{ pageNum: number; status: number; html: string }> = await page
          .evaluate(
            async (user: string, pages: number[]) => {
              return Promise.all(
                pages.map(async (p) => {
                  try {
                    const r = await fetch(`/${user}/films/page/${p}/`, {
                      credentials: "same-origin",
                    });
                    const text = await r.text();
                    return { pageNum: p, status: r.status, html: text };
                  } catch {
                    return { pageNum: p, status: 0, html: "" };
                  }
                })
              );
            },
            cleanUsername,
            batchPages
          )
          .catch(() => batchPages.map((p) => ({ pageNum: p, status: 0, html: "" })));

        for (const br of batchResults) {
          if (signal?.aborted) {
            throw new Error("İstek iptal edildi (Aborted).");
          }

          if (br.status === 200 && br.html && !isCloudflareChallengeHtml(br.html)) {
            const parsedItems = parseFilmsFromHtml(br.html);
            if (parsedItems.length > 0) {
              parsedItems.forEach(addItem);
              lastFetchedHtml = br.html;
              console.log(`[@${cleanUsername}] Sayfa ${br.pageNum}: ${parsedItems.length} film (hızlı fetch).`);
            } else {
              // Beklenen sayfa boş geldiyse DOM/goto fallback ile doğrula
              const fallback = await navigateAndParsePage(br.pageNum).catch(() => ({ itemsCount: 0, html: "" }));
              console.log(`[@${cleanUsername}] Sayfa ${br.pageNum}: ${fallback.itemsCount} film (fallback).`);
              if (fallback.itemsCount === 0) {
                reachedEnd = true;
                break;
              }
              lastFetchedHtml = fallback.html;
            }
          } else if (br.status === 404) {
            reachedEnd = true;
            break;
          } else {
            // 403/429 veya ağ hatasında doğrudan page.goto fallback
            const fallback = await navigateAndParsePage(br.pageNum).catch(() => ({ itemsCount: 0, html: "" }));
            console.log(`[@${cleanUsername}] Sayfa ${br.pageNum}: ${fallback.itemsCount} film (goto fallback).`);
            if (fallback.itemsCount === 0 && br.pageNum > 1) {
              reachedEnd = true;
              break;
            }
            if (fallback.html) lastFetchedHtml = fallback.html;
          }
        }

        // Eğer son hedef sayfaya gelindiyse ve hala next linki varsa devam sayfalarını yakala
        if (!reachedEnd && startPage + BATCH_SIZE > pagesToFetch && pagesToFetch < maxPagesCap) {
          const nextPageNum = pagesToFetch + 1;
          if (
            lastFetchedHtml.includes(`/films/page/${nextPageNum}/`) ||
            lastFetchedHtml.includes('rel="next"')
          ) {
            const extraMax = detectPagesToFetch(lastFetchedHtml, cleanUsername, maxPagesCap);
            pagesToFetch = Math.min(Math.max(pagesToFetch + 1, extraMax), maxPagesCap);
          }
        }
      }
    }
  } finally {
    // SEKME VE YÜK YÖNETİMİ: İş bittiğinde sekme derhal kapatılır
    await page.close().catch(() => {});
  }

  // Merging RSS feed items for latest high fidelity ratings
  try {
    const rssItems = await rssPromise;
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
          if (
            (!existing.posterUrl || existing.posterUrl.includes("empty-poster")) &&
            rssItem.posterUrl &&
            !rssItem.posterUrl.includes("empty-poster")
          ) {
            existing.posterUrl = rssItem.posterUrl;
          }
        }
      }
    });
  } catch {
    // RSS fallback
  }

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(2);
  console.log(
    `[@${cleanUsername}] Tekilleştirilmiş Net Film Sayısı: ${allUserMovies.length} (Geçen süre : ${elapsed}s)`
  );
  return { films: allUserMovies, profileDetails };
}

async function launchStealthBrowser() {
  const puppeteerExtra = await getPuppeteerExtra();
  const executablePath = process.env.PUPPETEER_EXECUTABLE_PATH || undefined;
  return puppeteerExtra.launch({
    headless: true,
    executablePath,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-accelerated-2d-canvas",
      "--disable-gpu",
    ],
  });
}

function attachBrowserAbort(browser: any, signal?: AbortSignal): () => void {
  if (!signal || !browser) return () => {};
  const onAbort = () => {
    browser.close().catch(() => {});
  };
  if (signal.aborted) {
    onAbort();
    return () => {};
  }
  signal.addEventListener("abort", onAbort, { once: true });
  return () => signal.removeEventListener("abort", onAbort);
}

/**
 * TEK TARAYICI ÖRNEĞİ, ÇİFT SEKME (DUAL TABS / PROMISE.ALL)
 * Tek bir Chromium browser örneği başlatır ve iki kullanıcıyı eş zamanlı sekmelerde kazır.
 * Hata izolasyonu sağlayarak kullanıcı hatalarını tespit eder.
 */
export async function scrapeDualUsersWithBrowser(
  user1: string,
  user2: string,
  maxPagesCap: number = DEFAULT_MAX_SCRAPE_PAGES,
  signal?: AbortSignal
): Promise<{ user1Data: UserFilmsScrapeResult; user2Data: UserFilmsScrapeResult }> {
  // [b1] Chromium süreçlerinin eşzamanlı olarak açılarak RAM tüketmesini ve OOM çökmesini engellemek için tekli kuyruk kilidi
  return b1WithBrowserLock(
    async () => {
      if (signal?.aborted) {
        throw new Error("İstek iptal edildi (Aborted).");
      }

      const browser = await launchStealthBrowser();
      const detachAbort = attachBrowserAbort(browser, signal);
      const tabController = new AbortController();
      const onParentAbort = () => tabController.abort();
      if (signal) {
        signal.addEventListener("abort", onParentAbort, { once: true });
      }

      try {
        // İki kullanıcıyı aynı browser altında ayrı sekmelerde paralel çalıştır; biri hata verirse diğerini erken durdur
        const [res1, res2] = await Promise.allSettled([
          scrapeUserProfileAndFilms(browser, user1, maxPagesCap, tabController.signal).catch((err) => {
            tabController.abort();
            throw err;
          }),
          scrapeUserProfileAndFilms(browser, user2, maxPagesCap, tabController.signal).catch((err) => {
            tabController.abort();
            throw err;
          }),
        ]);

        const error1 = res1.status === "rejected" ? res1.reason?.message || `@${user1} verileri alınamadı.` : null;
        const error2 = res2.status === "rejected" ? res2.reason?.message || `@${user2} verileri alınamadı.` : null;

        if (error1 && error2) {
          throw new Error(`${error1} Ayrıca ${error2}`);
        }
        if (error1) {
          throw new Error(error1);
        }
        if (error2) {
          throw new Error(error2);
        }

        return {
          user1Data: (res1 as PromiseFulfilledResult<UserFilmsScrapeResult>).value,
          user2Data: (res2 as PromiseFulfilledResult<UserFilmsScrapeResult>).value,
        };
      } finally {
        if (signal) {
          signal.removeEventListener("abort", onParentAbort);
        }
        detachAbort();
        // Tarayıcıyı mutlaka kapat
        if (browser) {
          await browser.close().catch(() => {});
        }
      }
    },
    { signal, timeoutMs: 120000 }
  );
}

/**
 * Geriye dönük uyumluluk için tek kullanıcı çekme fonksiyonu
 */
export async function fetchUserFilmsWithBrowser(
  username: string,
  maxPagesCap: number = DEFAULT_MAX_SCRAPE_PAGES,
  signal?: AbortSignal
): Promise<UserFilmsScrapeResult> {
  // [b1] Chromium tekil oturum kilidi
  return b1WithBrowserLock(
    async () => {
      if (signal?.aborted) {
        throw new Error("İstek iptal edildi (Aborted).");
      }

      const browser = await launchStealthBrowser();
      const detachAbort = attachBrowserAbort(browser, signal);

      try {
        return await scrapeUserProfileAndFilms(browser, username, maxPagesCap, signal);
      } finally {
        detachAbort();
        if (browser) {
          await browser.close().catch(() => {});
        }
      }
    },
    { signal, timeoutMs: 120000 }
  );
}

/**
 * [1. Jeneratör - Letterboxd İçi Yedek]
 * Düz Node fetch 403/429 (Cloudflare) ile engellendiğinde, Stealth Chromium oturumu
 * içinden her film için /film/<slug>/ (JSON-LD + kadro) ve /film/<slug>/poster/std/230/
 * endpoint'lerini paralel batch halinde çözer.
 */
export async function resolveFilmsWithBrowser(
  movies: Array<{ slug: string; filmYear?: number; filmTitle?: string }>,
  signal?: AbortSignal
): Promise<Map<string, LetterboxdFilmMetadata>> {
  const resultMap = new Map<string, LetterboxdFilmMetadata>();
  if (!movies || movies.length === 0) return resultMap;

  return b1WithBrowserLock(
    async () => {
      if (signal?.aborted) {
        throw new Error("İstek iptal edildi (Aborted).");
      }

      const browser = await launchStealthBrowser();
      const detachAbort = attachBrowserAbort(browser, signal);
      const page = await browser.newPage();

      try {
        await configureFastPage(page);
        await page.goto("https://letterboxd.com/", {
          waitUntil: "domcontentloaded",
          timeout: 15000,
        });

        const BATCH_SIZE = 24;
        for (let i = 0; i < movies.length; i += BATCH_SIZE) {
          if (signal?.aborted) break;
          const batch = movies.slice(i, i + BATCH_SIZE);

          const batchResults: Array<{
            slug: string;
            filmYear?: number;
            html: string;
            posterEndpointUrl?: string;
          }> = await page
            .evaluate(
              async (items: Array<{ slug: string; filmYear?: number }>) => {
                return Promise.all(
                  items.map(async (item) => {
                    const cleanSlug = item.slug.trim().toLowerCase();
                    let html = "";
                    let posterEndpointUrl: string | undefined = undefined;

                    try {
                      const r = await fetch(`/film/${cleanSlug}/`, { credentials: "same-origin" });
                      if (r.ok) {
                        html = await r.text();
                      }
                    } catch {
                      // ignore
                    }

                    // Eğer JSON-LD sayfasında görsel yoksa resmi Letterboxd LazyPoster endpoint'inden al
                    if (!html || !html.includes("application/ld+json")) {
                      try {
                        const pr = await fetch(`/film/${cleanSlug}/poster/std/230/`, {
                          credentials: "same-origin",
                        });
                        if (pr.ok) {
                          const pj = await pr.json();
                          posterEndpointUrl = pj?.url2x || pj?.url || undefined;
                        }
                      } catch {
                        // ignore
                      }
                    }

                    return { slug: cleanSlug, filmYear: item.filmYear, html, posterEndpointUrl };
                  })
                );
              },
              batch.map((b) => ({ slug: b.slug, filmYear: b.filmYear }))
            )
            .catch(() => []);

          for (const br of batchResults) {
            let details: LetterboxdFilmMetadata | null = null;
            if (br.html && !isCloudflareChallengeHtml(br.html)) {
              const parsed = parseFilmMetadataFromHtml(br.html, br.filmYear);
              if (!parsed.rejectedByYear && parsed.details) {
                details = parsed.details;
              }
            }

            if (br.posterEndpointUrl && (!details || !details.posterUrl)) {
              details = {
                posterUrl: br.posterEndpointUrl,
                director: details?.director,
                cast: details?.cast || [],
                filmYear: details?.filmYear || br.filmYear,
                filmTitle: details?.filmTitle,
              };
            }

            if (details) {
              resultMap.set(br.slug, details);
            }
          }
        }
      } finally {
        detachAbort();
        await page.close().catch(() => {});
        await browser.close().catch(() => {});
      }

      return resultMap;
    },
    { signal, timeoutMs: 120000 }
  );
}

async function scrapeWatchlistPage(
  browser: any,
  cleanUsername: string,
  signal?: AbortSignal
): Promise<WatchlistItem[]> {
  if (!cleanUsername || signal?.aborted) return [];
  const page = await browser.newPage();

  try {
    await configureFastPage(page);
    await page.goto(`https://letterboxd.com/${cleanUsername}/watchlist/`, {
      waitUntil: "domcontentloaded",
      timeout: 15000,
    });
    const html1 = await page.content();
    if (isCloudflareChallengeHtml(html1)) {
      return [];
    }
    const seenSlugs = new Set<string>();
    const items = parseWatchlistHtml(html1, cleanUsername, seenSlugs);

    for (let p = 2; p <= 3; p++) {
      if (signal?.aborted) break;
      if (html1.includes(`/watchlist/page/${p}/`) || (p === 2 && html1.includes("paginate-next"))) {
        const pageHtml: string = await page
          .evaluate(async (user: string, pageNum: number) => {
            const r = await fetch(`/${user}/watchlist/page/${pageNum}/`, { credentials: "same-origin" });
            return r.ok ? await r.text() : "";
          }, cleanUsername, p)
          .catch(() => "");
        if (pageHtml && !isCloudflareChallengeHtml(pageHtml)) {
          items.push(...parseWatchlistHtml(pageHtml, cleanUsername, seenSlugs));
        } else {
          break;
        }
      } else {
        break;
      }
    }

    return items;
  } catch {
    return [];
  } finally {
    await page.close().catch(() => {});
  }
}

/**
 * Watchlist düz fetch'te Cloudflare 403/429 yerse Stealth tarayıcı oturumu üzerinden çeker.
 */
export async function fetchWatchlistWithBrowser(
  username: string,
  signal?: AbortSignal
): Promise<WatchlistItem[]> {
  const cleanUsername = await resolveUsernameAsync(username);
  return b1WithBrowserLock(
    async () => {
      if (signal?.aborted) return [];
      const browser = await launchStealthBrowser();
      const detachAbort = attachBrowserAbort(browser, signal);
      try {
        return await scrapeWatchlistPage(browser, cleanUsername, signal);
      } finally {
        detachAbort();
        await browser.close().catch(() => {});
      }
    },
    { signal, timeoutMs: 120000 }
  );
}

/**
 * İki kullanıcının Watchlist sayfasını tek Chromium örneğinde, iki ayrı sekmede paralel çeker.
 */
export async function scrapeDualWatchlistsWithBrowser(
  user1: string,
  user2: string,
  signal?: AbortSignal
): Promise<{ w1: WatchlistItem[]; w2: WatchlistItem[] }> {
  const [cleanUser1, cleanUser2] = await Promise.all([
    user1 ? resolveUsernameAsync(user1) : Promise.resolve(""),
    user2 ? resolveUsernameAsync(user2) : Promise.resolve(""),
  ]);

  return b1WithBrowserLock(
    async () => {
      if (signal?.aborted) return { w1: [], w2: [] };
      const browser = await launchStealthBrowser();
      const detachAbort = attachBrowserAbort(browser, signal);
      try {
        const [r1, r2] = await Promise.allSettled([
          cleanUser1 ? scrapeWatchlistPage(browser, cleanUser1, signal) : Promise.resolve([]),
          cleanUser2 ? scrapeWatchlistPage(browser, cleanUser2, signal) : Promise.resolve([]),
        ]);
        return {
          w1: r1.status === "fulfilled" ? r1.value : [],
          w2: r2.status === "fulfilled" ? r2.value : [],
        };
      } finally {
        detachAbort();
        await browser.close().catch(() => {});
      }
    },
    { signal, timeoutMs: 120000 }
  );
}
