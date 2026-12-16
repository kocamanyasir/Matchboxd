import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { getFirebaseDb } from "./firebase";
import type { LetterboxdFilmMetadata } from "./letterboxd";

const COLLECTION_NAME = "film_cache";
const READ_TIMEOUT_MS = 2500;
const COOLDOWN_MS = 5 * 60 * 1000;

let firestoreDisabledUntil = 0;

function buildSlugDocId(slug: string): string {
  return slug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "_");
}

function buildLegacyYearDocId(slug: string, filmYear: number): string {
  return `${buildSlugDocId(slug)}_${filmYear}`;
}

function isFirestoreTemporarilyDisabled(): boolean {
  return Date.now() < firestoreDisabledUntil;
}

function handleFirestoreError(err: any, action: "read" | "write"): void {
  const code = String(err?.code || err?.message || "");
  if (
    code.includes("permission-denied") ||
    code.includes("PERMISSION_DENIED") ||
    code.includes("unauthenticated")
  ) {
    firestoreDisabledUntil = Date.now() + COOLDOWN_MS;
    console.warn(
      `[firestore-film-cache] Firestore '${COLLECTION_NAME}' ${action} izni yok (permission-denied). 5 dk devre dışı bırakıldı.`
    );
    return;
  }
  console.warn(`[firestore-film-cache] ${action} hatası:`, err?.message || err);
}

/**
 * Firestore `film_cache` koleksiyonundan bir grup filmin metadata bilgisini paralel okur.
 * Hata veya zaman aşımı durumunda sessizce boş Map döner, ana akışı asla kilitlemez.
 */
export async function getFilmsMetadataFromFirestore(
  movies: Array<{ slug: string; filmYear?: number }>
): Promise<Map<string, LetterboxdFilmMetadata>> {
  const result = new Map<string, LetterboxdFilmMetadata>();
  if (typeof window !== "undefined" || movies.length === 0 || isFirestoreTemporarilyDisabled()) {
    return result;
  }

  const db = getFirebaseDb();
  const BATCH_SIZE = 40;

  for (let i = 0; i < movies.length; i += BATCH_SIZE) {
    if (isFirestoreTemporarilyDisabled()) break;
    const batch = movies.slice(i, i + BATCH_SIZE);

    await Promise.all(
      batch.map(async ({ slug, filmYear }) => {
        if (!slug || isFirestoreTemporarilyDisabled()) return;
        const cleanSlug = slug.trim().toLowerCase();
        const slugDocId = buildSlugDocId(cleanSlug);

        try {
          const readDocWithTimeout = async (docId: string) =>
            Promise.race([
              getDoc(doc(db, COLLECTION_NAME, docId)),
              new Promise<null>((resolve) => setTimeout(() => resolve(null), READ_TIMEOUT_MS)),
            ]);

          let snap = await readDocWithTimeout(slugDocId);
          // Geriye dönük uyumluluk: Eski `${slug}_${year}` anahtarıyla kaydedilmiş dökümanları da yakala
          if ((!snap || !snap.exists()) && typeof filmYear === "number" && !isFirestoreTemporarilyDisabled()) {
            snap = await readDocWithTimeout(buildLegacyYearDocId(cleanSlug, filmYear));
          }

          if (!snap || !snap.exists()) return;
          const data = snap.data() as Record<string, any>;
          if (!data) return;

          // Yıl bilgisi hem girdide hem cache'te varsa (>1 yıl farkta) yanlış eşleşmeyi reddet
          const cachedYear = typeof data.filmYear === "number" ? data.filmYear : undefined;
          if (typeof filmYear === "number" && cachedYear && Math.abs(cachedYear - filmYear) > 1) {
            return;
          }

          const details: LetterboxdFilmMetadata = {
            posterUrl: typeof data.posterUrl === "string" ? data.posterUrl : undefined,
            director: typeof data.director === "string" ? data.director : undefined,
            cast: Array.isArray(data.cast)
              ? data.cast.filter((c): c is string => typeof c === "string")
              : [],
            directorUrls:
              data.directorUrls && typeof data.directorUrls === "object"
                ? data.directorUrls
                : undefined,
            castUrls:
              data.castUrls && typeof data.castUrls === "object" ? data.castUrls : undefined,
            filmYear: typeof data.filmYear === "number" ? data.filmYear : filmYear,
            filmTitle: typeof data.filmTitle === "string" ? data.filmTitle : undefined,
          };

          if (details.posterUrl || details.director || details.cast.length > 0) {
            result.set(cleanSlug, details);
          }
        } catch (err) {
          handleFirestoreError(err, "read");
        }
      })
    );
  }

  return result;
}

/**
 * Çözümlenen film bilgisini arka planda Firestore `film_cache` koleksiyonuna kaydeder.
 * Hata toleranslıdır; ana isteği bekletmez.
 */
export async function saveFilmMetadataToFirestore(
  slug: string,
  filmYear: number | undefined,
  details: LetterboxdFilmMetadata
): Promise<void> {
  if (typeof window !== "undefined" || !slug || isFirestoreTemporarilyDisabled()) return;
  if (!details.posterUrl && !details.director && (!details.cast || details.cast.length === 0)) {
    return;
  }

  try {
    const db = getFirebaseDb();
    // Letterboxd slug'ı film başına benzersizdir; doğrudan slug ID'sine yazarak
    // ilk taramada filmYear bilinmese bile sonraki sorgularda %100 cache hit sağlanır.
    const docId = buildSlugDocId(slug);

    const payload: Record<string, any> = {
      slug: slug.trim().toLowerCase(),
      cast: Array.isArray(details.cast) ? details.cast.slice(0, 15) : [],
      updatedAt: serverTimestamp(),
    };

    if (details.posterUrl && !details.posterUrl.includes("empty-poster")) {
      payload.posterUrl = details.posterUrl;
    }
    if (details.director) payload.director = details.director;
    if (details.directorUrls && Object.keys(details.directorUrls).length > 0) {
      payload.directorUrls = details.directorUrls;
    }
    if (details.castUrls && Object.keys(details.castUrls).length > 0) {
      payload.castUrls = details.castUrls;
    }
    if (typeof (details.filmYear ?? filmYear) === "number") {
      payload.filmYear = details.filmYear ?? filmYear;
    }
    if (details.filmTitle) payload.filmTitle = details.filmTitle;

    await setDoc(doc(db, COLLECTION_NAME, docId), payload, { merge: true });
  } catch (err) {
    handleFirestoreError(err, "write");
  }
}
