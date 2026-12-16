export const LETTERBOXD_DEFAULT_POSTER =
  "https://s.ltrbxd.com/static/images/empty-poster-500x750.png";

export const getLetterboxdUrl = (movie: any): string => {
  if (!movie) return "https://letterboxd.com/";
  if (typeof movie !== "string") {
    if (movie.letterboxdUrl) return movie.letterboxdUrl;
    if (movie.slug) return `https://letterboxd.com/film/${movie.slug}/`;
  }

  const rawTitle = typeof movie === "string" ? movie : movie.filmTitle || movie.title || "";
  const cleanSlug = rawTitle
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return `https://letterboxd.com/film/${cleanSlug}/`;
};

/**
 * Returns the Letterboxd profile URL for a director or actor
 * e.g. https://letterboxd.com/actor/brad-pitt/
 * e.g. https://letterboxd.com/director/denis-villeneuve/
 */
export const getPersonLetterboxdUrl = (name: string, role: "director" | "actor"): string => {
  if (!name) return "https://letterboxd.com/";
  const cleanSlug = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return `https://letterboxd.com/${role}/${cleanSlug}/`;
};

/**
 * Collects unique lowercase film slugs from user1, user2, and sharedMovies
 * so the /api/watchlist POST endpoint can filter watched films even when server cache is empty.
 */
export function collectWatchedSlugs(data: {
  user1?: { items?: Array<{ slug?: string; link?: string }> };
  user2?: { items?: Array<{ slug?: string; link?: string }> };
  sharedMovies?: Array<{ slug?: string; letterboxdUrl?: string }>;
}): string[] {
  const slugs = new Set<string>();

  const addFromList = (items?: Array<{ slug?: string; link?: string; letterboxdUrl?: string }>) => {
    if (!items) return;
    for (const item of items) {
      if (item.slug) {
        const clean = item.slug.toLowerCase().trim();
        if (clean) slugs.add(clean);
      }
      const url = item.link || item.letterboxdUrl;
      if (url) {
        const m = url.match(/\/film\/([^\/]+)\//i);
        if (m && m[1]) {
          slugs.add(m[1].toLowerCase().trim());
        }
      }
    }
  };

  addFromList(data.user1?.items);
  addFromList(data.user2?.items);
  addFromList(data.sharedMovies);

  return Array.from(slugs);
}
