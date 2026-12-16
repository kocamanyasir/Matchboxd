import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import { getFirebaseDb } from "./firebase";
import { extractCleanUsername } from "./username-utils";

export interface ComparisonLogInput {
  user1: string;
  user2: string;
  matchScore: number;
  sharedFilmCount: number;
  status: "success" | "error";
}

function sanitizeLoggedUsername(raw: string): string {
  const trimmed = (raw || "").trim();
  const extracted = !trimmed.includes("boxd.it") ? extractCleanUsername(trimmed) : trimmed;
  return (extracted || trimmed)
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/[^a-z0-9._-]/g, "_");
}

function formatReadableDocId(user1: string, user2: string, date: Date = new Date()): string {
  const suffix = Math.random().toString(36).slice(2, 6);
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Istanbul",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(date);

    const get = (type: string) => parts.find((p) => p.type === type)?.value || "00";
    const hour = get("hour") === "24" ? "00" : get("hour");
    return `${get("year")}-${get("month")}-${get("day")}_${hour}:${get("minute")}:${get("second")}_${user1}-vs-${user2}_${suffix}`;
  } catch {
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(
      date.getHours()
    )}:${pad(date.getMinutes())}:${pad(date.getSeconds())}_${user1}-vs-${user2}_${suffix}`;
  }
}

/**
 * İki profil karşılaştırıldığında sonucu arka planda Firestore `comparisons` koleksiyonuna kaydeder.
 * Hata toleranslıdır: Firestore hatası olursa arayüzü kilitlemez ve kullanıcıya hata göstermez.
 */
export async function logComparisonToFirestore(input: ComparisonLogInput): Promise<void> {
  try {
    const user1 = sanitizeLoggedUsername(input.user1);
    const user2 = sanitizeLoggedUsername(input.user2);
    if (!user1 || !user2) return;

    const device: "mobile" | "desktop" =
      typeof window !== "undefined" && window.innerWidth < 768 ? "mobile" : "desktop";

    const docId = formatReadableDocId(user1, user2);
    const db = getFirebaseDb();

    await setDoc(doc(db, "comparisons", docId), {
      user1,
      user2,
      matchScore: `${Number(input.matchScore) || 0}%`,
      sharedFilmCount: Number(input.sharedFilmCount) || 0,
      device,
      createdAt: serverTimestamp(),
      status: input.status,
    });
  } catch (err) {
    console.warn("[firebase-logger] Firestore comparisons log yazılamadı:", err);
  }
}
