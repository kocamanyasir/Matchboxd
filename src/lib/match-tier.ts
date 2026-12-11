import { Language } from "./i18n";

export interface MatchTier {
  label: string;
  title: string;
  desc: string;
  accentColor: string;
}

export function getMatchTier(
  matchPercentage: number,
  isParallel: boolean,
  language: Language = "en"
): MatchTier {
  const isTr = language === "tr";

  if (isParallel || matchPercentage <= 0) {
    return {
      label: isTr ? "UYUM HAVASI" : "MATCH VIBE",
      title: isTr ? "Keşfedilmemiş Evren" : "Uncharted Crossover",
      desc: isTr
        ? "Farklı salonlar, ilk ortak filmi bekliyor."
        : "Different theaters, waiting for a first shared film.",
      accentColor: "#FF8000",
    };
  }
  if (matchPercentage >= 90) {
    return {
      label: isTr ? "UYUM SEVİYESİ" : "MATCH TIER",
      title: isTr ? "Sinema Ruh İkizleri" : "Cinema Soulmates",
      desc: isTr
        ? "Aynı sinema beynini paylaşıyor gibisiniz."
        : "Practically sharing the same watchlist brain.",
      accentColor: "#00E054",
    };
  }
  if (matchPercentage >= 75) {
    return {
      label: isTr ? "UYUM SEVİYESİ" : "MATCH TIER",
      title: isTr ? "Altın İkili" : "Golden Duo",
      desc: isTr
        ? "İlk sahneden jeneriğe aynı frekanstasınız."
        : "Same wavelength from opening scene to credits.",
      accentColor: "#00E054",
    };
  }
  if (matchPercentage >= 55) {
    return {
      label: isTr ? "UYUM SEVİYESİ" : "MATCH TIER",
      title: isTr ? "Salon Ortakları" : "Popcorn Allies",
      desc: isTr
        ? "Aynı kafa, tatlı tartışmalara da yer var."
        : "Same vibe, with just enough room for debate.",
      accentColor: "#40BCF4",
    };
  }
  if (matchPercentage >= 30) {
    return {
      label: isTr ? "UYUM SEVİYESİ" : "MATCH TIER",
      title: isTr ? "Bölünmüş Jüri" : "Split Jury",
      desc: isTr
        ? "Yarı yarıya hemfikir, çıkışta tartışmaya hazır."
        : "Half in sync, half ready to argue at credits.",
      accentColor: "#FF8000",
    };
  }
  return {
    label: isTr ? "UYUM SEVİYESİ" : "MATCH TIER",
    title: isTr ? "Rakip Perdeler" : "Rival Screens",
    desc: isTr
      ? "Bambaşka iki zevk, riskli bir film gecesi."
      : "Two wildly different tastes, one risky movie night.",
    accentColor: "#FF8000",
  };
}
