export type Language = "en" | "tr";

export interface HeroTranslations {
  subtitle: string;
  firstProfileLabel: string;
  secondProfileLabel: string;
  inputPlaceholder: string;
  profileVerified: string;
  helperText: string;
  compareButton: string;
  footerDisclaimer: string;
  initialLoadingQuote: string;
  loadingQuotes: string[];
  languageSelectorLabel: string;
  contactButton: string;
  contactEmailLabel: string;
  contactCopied: string;
  contactSocialLabel: string;
  compareFailedFallback: string;
  genericErrorFallback: string;
}

export const HERO_TRANSLATIONS: Record<Language, HeroTranslations> = {
  en: {
    subtitle: "Compare your Letterboxd film taste with friends!",
    firstProfileLabel: "First Profile",
    secondProfileLabel: "Second Profile",
    inputPlaceholder: "Enter username, profile URL or boxd.it link...",
    profileVerified: "Profile verified!",
    helperText: "You can paste a Letterboxd handle (@username), profile URL, or boxd.it link.",
    compareButton: "Compare Profiles",
    footerDisclaimer: "Not affiliated with or endorsed by Letterboxd.",
    initialLoadingQuote: "Analyzing profiles & matching films...",
    languageSelectorLabel: "Language selector",
    contactButton: "Contact Us",
    contactEmailLabel: "Email",
    contactCopied: "Copied!",
    contactSocialLabel: "X",
    compareFailedFallback: "Failed to compare profiles.",
    genericErrorFallback: "Something went wrong. Please check the usernames and try again.",
    loadingQuotes: [
      "Rewatching the opening scene...",
      "Comparing 5-star masterpieces...",
      "Checking who gave half a star to The Godfather...",
      "Consulting the Criterion closet...",
      "Hunting down the mutual hot takes...",
      "Arguing about Denis Villeneuve in the background...",
      "Checking if anyone logged Barbie and Oppenheimer on the same day...",
      "Checking who logged 100 films this month without sleeping...",
      "Searching for that one film you both rated 5 stars while crying...",
      "Analyzing why you rate everything either 5 stars or 1 star...",
      "Scanning for that one person whose Top 4 changes every 3 business days...",
      "Checking if 'Drive' or 'Blade Runner 2049' is currently your entire personality...",
      "Determining who actually understood the ending of Mulholland Drive...",
      "Ignoring the 1,400 unwatched movies sitting in both your watchlists...",
      "Checking who rated a movie half a star because the main character annoyed them...",
      "Arguing whether animation is cinema (spoiler: it is)...",
      "Comparing notes on which Gaspar Noé movie gave you a headache...",
      "Calculating the emotional damage caused by the box in 'Se7en'...",
      "Determining who was hurt more by the ending of 'La La Land'...",
      "Checking if anyone based their morning routine on Patrick Bateman...",
      "Counting how many feet close-ups you had to endure for Tarantino...",
      "Checking if you understood the timeline in 'Tenet' or just nodded along to the bass...",
      "Debating if 'No Country for Old Men' counts as a comedy because of Javier Bardem's haircut...",
      "Measuring collective emotional paralysis caused by Florence Pugh in 'Midsommar'...",
      "Checking who rewatches 'Gone Girl' when they are feeling slightly inconvenienced...",
      "Checking who wore a scorpion satin jacket unironically...",
      "Measuring heart rate during Jake Gyllenhaal's monologue in 'Nightcrawler'...",
      "Waiting for Stan Lee to walk across the screen...",
      "Looking for the red balloon in 'The Shining' hallway...",
      "Wiping blood off the steering wheel with a Pulp Fiction soundtrack playing...",
      "Checking if there was actually room for Jack on that floating door in 'Titanic'...",
      "Stepping onto the rooftop in 'The Matrix' to dodge a few bullets...",
      "Matching the films one of you called a masterpiece and the other fell asleep to...",
      "Christian Bale is gaining and losing 45 pounds for this comparison...",
      "Tom Cruise is hanging onto an airplane wing to deliver data to our servers...",
      "The stunt double is ready, but we're waiting because the actor insisted on doing it themselves...",
      "Waiting out a 14-minute standing ovation at Cannes...",
      "Writing a petition to the Academy about Jake Gyllenhaal still not having an Oscar...",
    ],
  },
  tr: {
    subtitle: "Letterboxd film zevkini arkadaşlarınla karşılaştır!",
    firstProfileLabel: "Birinci Profil",
    secondProfileLabel: "İkinci Profil",
    inputPlaceholder: "Kullanıcı adı, profil linki veya boxd.it bağlantısı gir...",
    profileVerified: "Profil doğrulandı!",
    helperText: "Letterboxd @kullanici, profil URL'si veya boxd.it linki yapıştırabilirsin.",
    compareButton: "Profilleri Karşılaştır",
    footerDisclaimer: "Letterboxd ile bağlantılı veya onun tarafından onaylı değildir.",
    initialLoadingQuote: "Profiller analiz ediliyor ve filmler eşleştiriliyor...",
    languageSelectorLabel: "Dil seçici",
    contactButton: "Bize Ulaşın",
    contactEmailLabel: "E-posta",
    contactCopied: "Kopyalandı!",
    contactSocialLabel: "X",
    compareFailedFallback: "Profiller karşılaştırılamadı.",
    genericErrorFallback: "Bir sorun oluştu. Kullanıcı adlarını kontrol edip tekrar dene.",
    loadingQuotes: [
      "Açılış sahnesi tekrar izleniyor...",
      "5 yıldızlık başyapıtlar karşılaştırılıyor...",
      "The Godfather'a kim yarım yıldız vermiş kontrol ediliyor...",
      "Criterion Koleksiyonu'na danışılıyor...",
      "Zıt fikirli filmler avlanıyor...",
      "Arka planda Denis Villeneuve tartışılıyor...",
      "Aynı gün Barbie ve Oppenheimer izleyen var mı bakılıyor...",
      "Bu ay uyumadan 100 film loglayan kişi tespit ediliyor...",
      "İkinizin de ağlayarak 5 yıldız verdiği o film aranıyor...",
      "Her şeye neden ya 5 yıldız ya 1 yıldız verdiğiniz analiz ediliyor...",
      "Top 4'ünü 3 iş gününde bir değiştiren kişi aranıyor...",
      "'Drive' veya 'Blade Runner 2049'u kişilik özelliği sanan var mı bakılıyor...",
      "Mulholland Drive'ın sonunu gerçekten kimin anladığı belirleniyor...",
      "İzleme listenizde biriken 1.400 izlenmemiş film görmezden geliniyor...",
      "Ana karakter gıcık diye filme yarım yıldız veren tespit ediliyor...",
      "Animasyon sinema mıdır tartışılıyor (spoiler: öyledir)...",
      "Hangi Gaspar Noé filminin başınızı ağrıttığı karşılaştırılıyor...",
      "'Se7en'daki kutunun bıraktığı duygusal hasar hesaplanıyor...",
      "'La La Land'in sonuna kimin daha çok üzüldüğü ölçülüyor...",
      "Sabah rutinini Patrick Bateman'a göre kuran var mı bakılıyor...",
      "Tarantino hatırına kaç yakın çekim ayak sahnesi izlediğiniz sayılıyor...",
      "'Tenet'taki zaman akışını anladınız mı yoksa müziğin basına kapılıp kafa mı salladınız bakılıyor...",
      "Javier Bardem'in saç kesimi yüzünden 'No Country for Old Men' komedi sayılır mı tartışılıyor...",
      "'Midsommar'da Florence Pugh'nun yaşattığı duygusal felç ölçülüyor...",
      "Canı azıcık sıkılınca 'Gone Girl'ü tekrar açanlar tespit ediliyor...",
      "Saten akrep ceketini şakasına değil ciddi ciddi kimin giydiği aranıyor...",
      "'Nightcrawler'da Jake Gyllenhaal'un monoloğundaki nabzınız ölçülüyor...",
      "Stan Lee'nin kadrajdan geçmesi bekleniyor...",
      "'The Shining' koridorunda kırmızı balon aranıyor...",
      "Arka planda Pulp Fiction müzikleri çalarken direksiyondaki kanlar siliniyor...",
      "'Titanic'te o kapıda Jack için gerçekten yer var mıydı kontrol ediliyor...",
      "'The Matrix'te birkaç mermiden sıyrılmak için çatıya çıkılıyor...",
      "Birinin başyapıt dediğine diğerinin 'uyuyakaldım' dediği filmler eşleştiriliyor...",
      "Christian Bale bu karşılaştırma için 20 kilo alıp veriyor...",
      "Tom Cruise uçağın kanadına tutunarak sunucularımıza veri taşıyor...",
      "Dublör hazır, ama oyuncu 'ben kendim yaparım' dediği için biraz bekliyoruz...",
      "Cannes'da 14 dakikalık ayakta alkış süresi bekleniyor...",
      "Jake Gyllenhaal'ın hâlâ Oscar alamaması için Akademi'ye dilekçe yazılıyor...",
    ],
  },
};

const EXACT_ERROR_MAP: Record<string, Record<Language, string>> = {
  "Username cannot be empty.": {
    en: "Username cannot be empty.",
    tr: "Kullanıcı adı boş bırakılamaz.",
  },
  "Username is required.": {
    en: "Username is required.",
    tr: "Kullanıcı adı gereklidir.",
  },
  "Both usernames are required.": {
    en: "Both usernames are required.",
    tr: "Her iki kullanıcı adı da gereklidir.",
  },
  "Please enter valid Letterboxd usernames or links.": {
    en: "Please enter valid Letterboxd usernames or links.",
    tr: "Lütfen geçerli Letterboxd kullanıcı adları veya profil linkleri girin.",
  },
  "Please enter two different Letterboxd usernames.": {
    en: "Please enter two different Letterboxd usernames.",
    tr: "Lütfen iki farklı Letterboxd kullanıcı adı girin.",
  },
  "Failed to compare profiles.": {
    en: "Failed to compare profiles.",
    tr: "Profiller karşılaştırılamadı.",
  },
  "Something went wrong. Please check the usernames and try again.": {
    en: "Something went wrong. Please check the usernames and try again.",
    tr: "Bir sorun oluştu. Kullanıcı adlarını kontrol edip tekrar dene.",
  },
  "Sunucu şu an çok yoğun. Lütfen 30 saniye sonra tekrar deneyin.": {
    en: "Server is currently very busy. Please try again in 30 seconds.",
    tr: "Sunucu şu an çok yoğun. Lütfen 30 saniye sonra tekrar deneyin.",
  },
  "Letterboxd şu an yoğun, lütfen birkaç saniye sonra tekrar deneyin.": {
    en: "Letterboxd is busy right now, please try again in a few seconds.",
    tr: "Letterboxd şu an yoğun, lütfen birkaç saniye sonra tekrar deneyin.",
  },
  "İstek iptal edildi.": {
    en: "Request was cancelled.",
    tr: "İstek iptal edildi.",
  },
};

export function translateHeroError(rawError: string, lang: Language): string {
  if (!rawError) return rawError;

  const exact = EXACT_ERROR_MAP[rawError];
  if (exact) return exact[lang];

  const trNotFound = rawError.match(/^@([^\s.]+) profili bulunamadı(?:\s*\(404\))?\.?$/);
  if (trNotFound) {
    return lang === "en"
      ? `No Letterboxd profile found for @${trNotFound[1]}.`
      : rawError;
  }

  const trValidNotFound = rawError.match(/^@([^\s.]+) için geçerli bir Letterboxd profili bulunamadı\.?$/);
  if (trValidNotFound) {
    return lang === "en"
      ? `No valid Letterboxd profile found for @${trValidNotFound[1]}.`
      : rawError;
  }

  const trPrivate = rawError.match(/^@([^\s.]+) profili gizlidir\.?$/);
  if (trPrivate) {
    return lang === "en"
      ? `@${trPrivate[1]}'s profile is private.`
      : rawError;
  }

  if (lang === "en") return rawError;

  const displayNameMatch = rawError.match(/^Cannot search by display name \("(.+?)"\)\./);
  if (displayNameMatch) {
    return `Görünen adla ("${displayNameMatch[1]}") arama yapılamaz. Lütfen profil URL'sindeki kullanıcı adını gir veya profil linkini yapıştır.`;
  }

  const notFoundMatch = rawError.match(/^No Letterboxd profile found for @([^\s.]+)\.?$/);
  if (notFoundMatch) {
    return `@${notFoundMatch[1]} için Letterboxd profili bulunamadı.`;
  }

  return rawError;
}

export interface ShowreelTranslations {
  comparisonHeader: string;
  slowingStatus: string;
  streamingActivities: (count: number) => string;
  streamingFilms: (count: number) => string;
  posterFallbackAlt: string;
  openOnLetterboxd: (title: string) => string;
  featuredActivityBadge: string;
  mutualFavoritesBadge: string;
  hotTakesBadge: string;
  detailedAnalysisButton: string;
  parallelBadge: string;
  parallelTitle: string;
  parallelBodyBeforeNames: string;
  parallelBetweenNames: string;
  parallelAfterNames: string;
  parallelButton: string;
}

export const SHOWREEL_TRANSLATIONS: Record<Language, ShowreelTranslations> = {
  en: {
    comparisonHeader: "MATCHBOXD COMPARISON",
    slowingStatus: "Selecting highest rated shared film...",
    streamingActivities: (count) => `${count} Shared Activities Streaming...`,
    streamingFilms: (count) => `${count} Shared Films Streaming...`,
    posterFallbackAlt: "Movie Poster",
    openOnLetterboxd: (title) => `Open ${title} on Letterboxd`,
    featuredActivityBadge: "FEATURED PROFILE ACTIVITY",
    mutualFavoritesBadge: "MUTUAL FAVORITES",
    hotTakesBadge: "🔥 HOT TAKES",
    detailedAnalysisButton: "Detailed Match Analysis",
    parallelBadge: "☯️ PARALLEL UNIVERSES — NO SHARED FILMS",
    parallelTitle: "No Shared Films Found Yet!",
    parallelBodyBeforeNames: "",
    parallelBetweenNames: "and",
    parallelAfterNames:
      "haven't logged any shared films yet. Check out top recommendations from each other's profiles below!",
    parallelButton: "View Recommendations & Analysis",
  },
  tr: {
    comparisonHeader: "MATCHBOXD KARŞILAŞTIRMASI",
    slowingStatus: "En yüksek puanlı ortak film seçiliyor...",
    streamingActivities: (count) => `${count} Ortak Aktivite Akıyor...`,
    streamingFilms: (count) => `${count} Ortak Film Akıyor...`,
    posterFallbackAlt: "Film Afişi",
    openOnLetterboxd: (title) => `${title} filmini Letterboxd'da aç`,
    featuredActivityBadge: "ÖNE ÇIKAN PROFİL AKTİVİTESİ",
    mutualFavoritesBadge: "ORTAK FAVORİLER",
    hotTakesBadge: "🔥 ZIT FİKİRLER",
    detailedAnalysisButton: "Detaylı Eşleşme Analizi",
    parallelBadge: "☯️ PARALEL EVRENLER — ORTAK FİLM YOK",
    parallelTitle: "Henüz Ortak Film Bulunamadı!",
    parallelBodyBeforeNames: "",
    parallelBetweenNames: "ve",
    parallelAfterNames:
      "henüz ortak bir film loglamamış. Aşağıda birbirinizin profillerinden öne çıkan önerilere göz atabilirsin!",
    parallelButton: "Önerileri ve Analizi Gör",
  },
};

export interface ShareTranslations {
  closeModalAria: string;
  reportTitleTop: string;
  reportTitleBottom: string;
  parallelPill: string;
  matchPill: string;
  recommendedPicksHeader: string;
  tiedTopAgreedHeader: string;
  singleTopAgreedHeader: string;
  swapHint: string;
  swapAria: (title: string) => string;
  emptySharedModal: string;
  emptySharedCanvas: string;
  sharedFilmsStat: string;
  mutualFavoritesStat: string;
  hotTakesStat: string;
  footerTitle: string;
  footerSubtitle: string;
  savePng: string;
  saved: string;
  shareCard: string;
  shared: string;
  copyLink: string;
  copied: string;
  nativeShareTitle: string;
  nativeShareText: (u1: string, u2: string, score: string) => string;
  swapPickerHeader: (slotNum: number) => string;
  swapPickerReplacing: (title: string) => string;
  swapPickerCloseAria: string;
}

export const SHARE_TRANSLATIONS: Record<Language, ShareTranslations> = {
  en: {
    closeModalAria: "Close share modal",
    reportTitleTop: "MATCHBOXD",
    reportTitleBottom: "COMPATIBILITY REPORT",
    parallelPill: "Parallel Universes",
    matchPill: "Cinephile Match",
    recommendedPicksHeader: "RECOMMENDED PICKS",
    tiedTopAgreedHeader: "TIED FOR TOP AGREED",
    singleTopAgreedHeader: "#1 MUTUAL FAVORITE",
    swapHint: "Click poster to swap",
    swapAria: (title) => `Swap ${title}`,
    emptySharedModal: "No shared films logged yet — explore recommendations on Matchboxd!",
    emptySharedCanvas: "No shared films logged yet",
    sharedFilmsStat: "Shared Films",
    mutualFavoritesStat: "Mutual Favorites",
    hotTakesStat: "Hot Takes",
    footerTitle: "Find your cinephile match on matchboxd.app",
    footerSubtitle: "Compare your taste with friends",
    savePng: "Save PNG",
    saved: "Saved",
    shareCard: "Share Card",
    shared: "Shared",
    copyLink: "Copy Link",
    copied: "Copied",
    nativeShareTitle: "Matchboxd Compatibility Report",
    nativeShareText: (u1, u2, score) => `@${u1} × @${u2}: ${score} Cinephile Match!`,
    swapPickerHeader: (slotNum) => `Swap Poster #${slotNum}`,
    swapPickerReplacing: (title) => `Replacing: ${title}`,
    swapPickerCloseAria: "Close swap picker",
  },
  tr: {
    closeModalAria: "Paylaşım kartını kapat",
    reportTitleTop: "MATCHBOXD",
    reportTitleBottom: "UYUMLULUK RAPORU",
    parallelPill: "Paralel Evrenler",
    matchPill: "Sinefil Uyumu",
    recommendedPicksHeader: "ÖNERİLEN FİLMLER",
    tiedTopAgreedHeader: "ZİRVEDEKİ ORTAKLAR",
    singleTopAgreedHeader: "#1 ORTAK FAVORİ",
    swapHint: "Tıkla ve değiştir",
    swapAria: (title) => `${title} afişini değiştir`,
    emptySharedModal: "Henüz ortak film yok — Matchboxd'daki önerilere göz at!",
    emptySharedCanvas: "Henüz ortak film yok",
    sharedFilmsStat: "Ortak Filmler",
    mutualFavoritesStat: "Ortak Favoriler",
    hotTakesStat: "Zıt Fikirler",
    footerTitle: "matchboxd.app'te sinefil eşleşmeni bul",
    footerSubtitle: "Arkadaşlarınla film zevkini kıyasla",
    savePng: "PNG İndir",
    saved: "İndirildi",
    shareCard: "Kartı Paylaş",
    shared: "Paylaşıldı",
    copyLink: "Linki Kopyala",
    copied: "Kopyalandı",
    nativeShareTitle: "Matchboxd Uyumluluk Raporu",
    nativeShareText: (u1, u2, score) => `@${u1} × @${u2}: ${score} Sinefil Uyumu!`,
    swapPickerHeader: (slotNum) => `Afiş #${slotNum} Değiştir`,
    swapPickerReplacing: (title) => `Değişen: ${title}`,
    swapPickerCloseAria: "Afiş seçimini kapat",
  },
};

export interface DashboardTranslations {
  unrated: string;
  shareMatch: string;
  shareMatchUnavailable: string;
  shareUnavailableTitle: string;
  shareUnavailableDesc: string;
  newMatch: string;
  previousSlide: string;
  nextSlide: string;
  compatibilityScore: string;
  parallelPill: string;
  matchPill: string;
  comparingPrefix: string;
  comparingBetween: string;
  comparingSuffixEmpty: string;
  comparingSuffixCount: (count: number) => string;
  genreFallbackNotice: string;
  ratingGenerosity: string;
  ratingGenerosityDesc: string;
  sharedRatingsPill: (count: number) => string;
  overallProfileAvgPill: string;
  ratingBalance: string;
  generosityBalanced: string;
  generosityMore: (name: string, diff: string) => string;
  generosityNoRatingsYet: string;
  generosityNeedBothRatings: string;
  personaStarNemesisTitle: string;
  personaStarNemesisDesc: string;
  personaSoberTitle: string;
  personaSoberDesc: string;
  personaPeopleJuryTitle: string;
  personaPeopleJuryDesc: string;
  personaAngelTitle: string;
  personaAngelDesc: string;
  cinemaSynergyTitle: string;
  cinemaSynergyDesc: string;
  synergySharedFilmsPill: (count: number) => string;
  synergyNoSharedFilms: string;
  unifyingDirectorBadge: string;
  unifyingActorBadge: string;
  personOnLetterboxd: (name: string) => string;
  avgLabel: string;
  personSharedFilmsCount: (count: number) => string;
  personTooltipSharedFilms: (count: number) => string;
  noDirectorYetTitle: string;
  noDirectorYetDesc: string;
  noActorYetTitle: string;
  noActorYetDesc: string;
  bannerDot1Aria: string;
  bannerDot2Aria: string;
  bannerDot3Aria: string;
  showRouletteTitle: string;
  showTopAgreedTitle: string;
  showHotTakesTitle: string;
  previousFilmsTitle: string;
  nextFilmsTitle: string;
  filmOnLetterboxdWithYear: (title: string, year?: number | null) => string;
  tiedTopAgreedBadge: string;
  singleTopAgreedBadge: string;
  showingRangeOfFilms: (start: number, end: number, total: number) => string;
  filmsCountParen: (count: number) => string;
  singleFilmParen: string;
  hoverDeckHint: string;
  tiedHotTakesBadge: string;
  singleHotTakeBadge: string;
  noHotTakesBadge: string;
  noHotTakesTitle: string;
  noHotTakesDesc: (u1: string, u2: string) => string;
  loadingWatchlist: string;
  rouletteRoundsCount: (count: number) => string;
  rouletteRoundsLoaded: string;
  rouletteBadge: string;
  bulletsLeftParen: (remaining: number) => string;
  allBulletsSpentParen: (total: number) => string;
  inBothWatchlists: string;
  mutualTag: string;
  fromWatchlistPrefix: string;
  userWatchlistLink: (user: string) => string;
  rouletteReadyTitle: string;
  rouletteFireHint: string;
  rouletteEmptyHint: (total: number) => string;
  rouletteButtonActiveTitle: string;
  rouletteButtonEmptyTitle: (total: number) => string;
  rouletteButtonAria: string;
  rouletteBadgeUpper: string;
  noRecommendationsFound: string;
  spotlightDot1Aria: string;
  spotlightDot2Aria: string;
  spotlightDot3Aria: string;
  parallelBannerBadge: string;
  parallelBannerTitle: string;
  parallelBannerBeforeU1: string;
  parallelBannerBetweenUsers: string;
  parallelBannerAfterU2: string;
  tabAllShared: (count: number) => string;
  tabRecommendedPicks: (count: number) => string;
  tabMutualFavorites: (count: number) => string;
  tabHotTakes: (count: number) => string;
  sortPrefix: string;
  sortAverageCategory: string;
  sortCombinedHigh: string;
  sortCombinedLow: string;
  sortYearCategory: string;
  sortYearDesc: string;
  sortYearDescTitle: string;
  sortYearAsc: string;
  sortYearAscTitle: string;
  sortTitleCategory: string;
  sortTitleAsc: string;
  sortTitleDesc: string;
  sortDirectorCategory: string;
  sortDirectorAsc: string;
  sortDirectorDesc: string;
  sortUserRatingCategory: (name: string) => string;
  sortUserHigh: string;
  sortUserHighTitle: (name: string) => string;
  sortUserLow: string;
  sortUserLowTitle: (name: string) => string;
  filmOnLetterboxd: (title: string) => string;
  userFavoriteBadge: (name: string) => string;
  showMoreFilms: (remaining: number) => string;
  noFilmsFound: string;
  noFilmsFoundHint: string;
  scrollToTop: string;
}

export const DASHBOARD_TRANSLATIONS: Record<Language, DashboardTranslations> = {
  en: {
    unrated: "Unrated",
    shareMatch: "Share Match",
    shareMatchUnavailable: "Share Card Unavailable",
    shareUnavailableTitle: "SHARE CARD UNAVAILABLE",
    shareUnavailableDesc:
      "Both Mutual Favorites and Hot Takes are empty, so a shareable match card cannot be generated.",
    newMatch: "New Match",
    previousSlide: "Previous slide",
    nextSlide: "Next slide",
    compatibilityScore: "Compatibility Score",
    parallelPill: "☯️ Parallel Universes",
    matchPill: "Cinephile Match",
    comparingPrefix: "Comparing",
    comparingBetween: "and",
    comparingSuffixEmpty: " No shared films found yet!",
    comparingSuffixCount: (count) => ` Calculated from ${count} shared films.`,
    genreFallbackNotice:
      "No shared films found; top recommendations from each other's profiles are shown below.",
    ratingGenerosity: "Rating Generosity",
    ratingGenerosityDesc: "Individual rating habits and average scores across shared films",
    sharedRatingsPill: (count) => `${count} Shared Ratings`,
    overallProfileAvgPill: "Overall Profile Average",
    ratingBalance: "Rating Balance",
    generosityBalanced: "Balanced (Rating standards are very close)",
    generosityMore: (name, diff) => `${name} is +${diff} ★ more generous`,
    generosityNoRatingsYet: "No Ratings Yet",
    generosityNeedBothRatings: "Ratings from both profiles are needed to compare",
    personaStarNemesisTitle: "Harsh Critic",
    personaStarNemesisDesc: "Tough to please, stingy with stars",
    personaSoberTitle: "Balanced Rater",
    personaSoberDesc: "Selective, measured, and analytical",
    personaPeopleJuryTitle: "Generous Rater",
    personaPeopleJuryDesc: "Easy to please, generous with stars",
    personaAngelTitle: "5-Star Giver",
    personaAngelDesc: "Welcomes every film with high praise",
    cinemaSynergyTitle: "CINEMA SYNERGY: CAST & CREW",
    cinemaSynergyDesc: "Directors and actors where your ratings peak together",
    synergySharedFilmsPill: (count) => `${count} Shared Films`,
    synergyNoSharedFilms: "No Shared Films",
    unifyingDirectorBadge: "THE UNIFYING DIRECTOR",
    unifyingActorBadge: "THE UNIFYING ACTOR",
    personOnLetterboxd: (name) => `${name} on Letterboxd`,
    avgLabel: "Avg:",
    personSharedFilmsCount: (count) => `${count} Shared ${count === 1 ? "Film" : "Films"}`,
    personTooltipSharedFilms: (count) => `Shared Films (${count})`,
    noDirectorYetTitle: "No Unifying Director Yet",
    noDirectorYetDesc:
      "At least 2 shared films by a director are needed for reliable synergy detection.",
    noActorYetTitle: "No Unifying Actor Yet",
    noActorYetDesc:
      "At least 2 shared films with an actor are needed for reliable synergy detection.",
    bannerDot1Aria: "Slide 1: Compatibility Score",
    bannerDot2Aria: "Slide 2: Rating Generosity",
    bannerDot3Aria: "Slide 3: Cinema Synergy: Cast & Crew",
    showRouletteTitle: "Show Watchlist Roulette",
    showTopAgreedTitle: "Show Top Agreed",
    showHotTakesTitle: "Show Hot Takes",
    previousFilmsTitle: "Previous films",
    nextFilmsTitle: "Next films",
    filmOnLetterboxdWithYear: (title, year) => `${title} (${year || ""}) - Open on Letterboxd`,
    tiedTopAgreedBadge: "Tied for Top Agreed",
    singleTopAgreedBadge: "#1 Mutual Favorite",
    showingRangeOfFilms: (start, end, total) => `(Showing ${start}-${end} of ${total} Films)`,
    filmsCountParen: (count) => `(${count} Films)`,
    singleFilmParen: "(1 Film)",
    hoverDeckHint: "Hover over the deck to reveal individual posters.",
    tiedHotTakesBadge: "Tied Hot Takes",
    singleHotTakeBadge: "Hot Take",
    noHotTakesBadge: "NO POLARIZING TAKES",
    noHotTakesTitle: "Total Cinematic Harmony",
    noHotTakesDesc: (u1, u2) =>
      `${u1} and ${u2} rated their shared films with consistent scores. No major disagreements found!`,
    loadingWatchlist: "Loading Watchlist from Letterboxd...",
    rouletteRoundsCount: (count) => `${count} ${count === 1 ? "ROUND" : "ROUNDS"}`,
    rouletteRoundsLoaded: "LOADED",
    rouletteBadge: "Watchlist Roulette",
    bulletsLeftParen: (remaining) =>
      `(${remaining} ${remaining === 1 ? "bullet" : "bullets"} left)`,
    allBulletsSpentParen: (total) =>
      `(All ${total} ${total === 1 ? "bullet" : "bullets"} spent)`,
    inBothWatchlists: "In Both of Your Watchlists",
    mutualTag: "(Mutual)",
    fromWatchlistPrefix: "From",
    userWatchlistLink: (user) => `${user}'s Watchlist`,
    rouletteReadyTitle: "Watchlist Roulette is Ready",
    rouletteFireHint:
      "Click the cylinder on the right to fire — one bullet disappears with each shot.",
    rouletteEmptyHint: (total) =>
      `All ${total} ${total === 1 ? "bullet" : "bullets"} spent! Cylinder empty.`,
    rouletteButtonActiveTitle: "Click to fire & spin",
    rouletteButtonEmptyTitle: (total) =>
      `All ${total} ${total === 1 ? "bullet" : "bullets"} spent`,
    rouletteButtonAria: "Fire and spin revolver cylinder",
    rouletteBadgeUpper: "WATCHLIST ROULETTE",
    noRecommendationsFound: "No recommendations found",
    spotlightDot1Aria: "Slide 1: Top Agreed",
    spotlightDot2Aria: "Slide 2: Hot Takes",
    spotlightDot3Aria: "Slide 3: Watchlist Roulette",
    parallelBannerBadge: "☯️ PARALLEL UNIVERSES — NO SHARED FILMS",
    parallelBannerTitle: "Recommended Watchlist From Each Other's Profiles",
    parallelBannerBeforeU1: "No shared films found. Below are top-rated recommendations from",
    parallelBannerBetweenUsers: "and",
    parallelBannerAfterU2: "'s profiles.",
    tabAllShared: (count) => `All Shared (${count})`,
    tabRecommendedPicks: (count) => `Recommended Picks (${count})`,
    tabMutualFavorites: (count) => `Mutual Favorites (${count})`,
    tabHotTakes: (count) => `Hot Takes (${count})`,
    sortPrefix: "Sort:",
    sortAverageCategory: "Average Rating",
    sortCombinedHigh: "Highest Rated Together",
    sortCombinedLow: "Lowest Rated Together",
    sortYearCategory: "Release Year",
    sortYearDesc: "Newest First",
    sortYearDescTitle: "Release Year (Newest)",
    sortYearAsc: "Oldest First",
    sortYearAscTitle: "Release Year (Oldest)",
    sortTitleCategory: "Film Title",
    sortTitleAsc: "Film Title (A-Z)",
    sortTitleDesc: "Film Title (Z-A)",
    sortDirectorCategory: "Director",
    sortDirectorAsc: "Director (A-Z)",
    sortDirectorDesc: "Director (Z-A)",
    sortUserRatingCategory: (name) => `${name}'s Rating`,
    sortUserHigh: "Highest Rated",
    sortUserHighTitle: (name) => `${name}: Highest`,
    sortUserLow: "Lowest Rated",
    sortUserLowTitle: (name) => `${name}: Lowest`,
    filmOnLetterboxd: (title) => `${title} on Letterboxd`,
    userFavoriteBadge: (name) => `${name}'s Favorite`,
    showMoreFilms: (remaining) => `Show More Films (${remaining} remaining)`,
    noFilmsFound: "No films found",
    noFilmsFoundHint: "Try changing your search or sort criteria.",
    scrollToTop: "Scroll to top",
  },
  tr: {
    unrated: "Puansız",
    shareMatch: "Eşleşmeyi Paylaş",
    shareMatchUnavailable: "Paylaşım Kartı Kullanılamaz",
    shareUnavailableTitle: "PAYLAŞIM KARTI KULLANILAMAZ",
    shareUnavailableDesc:
      "Hem Ortak Favoriler hem de Zıt Fikirler boş olduğu için paylaşım kartı oluşturulamıyor.",
    newMatch: "Yeni Eşleşme",
    previousSlide: "Önceki slayt",
    nextSlide: "Sonraki slayt",
    compatibilityScore: "Uyumluluk Skoru",
    parallelPill: "☯️ Paralel Evrenler",
    matchPill: "Sinefil Uyumu",
    comparingPrefix: "",
    comparingBetween: "ve",
    comparingSuffixEmpty: " Henüz ortak film bulunamadı!",
    comparingSuffixCount: (count) => ` ${count} ortak film üzerinden hesaplandı.`,
    genreFallbackNotice:
      "Ortak film bulunamadı; aşağıda birbirinizin profillerinden öne çıkan öneriler gösteriliyor.",
    ratingGenerosity: "Puan Cömertliği",
    ratingGenerosityDesc: "Ortak filmlerdeki bireysel puanlama alışkanlıkları",
    sharedRatingsPill: (count) => `${count} Ortak Puanlama`,
    overallProfileAvgPill: "Genel Profil Ortalaması",
    ratingBalance: "Puan Dengesi",
    generosityBalanced: "Dengeli (Puan standartları çok yakın)",
    generosityMore: (name, diff) => `${name} +${diff} ★ daha cömert`,
    generosityNoRatingsYet: "Henüz Puan Yok",
    generosityNeedBothRatings: "Kıyaslama için her iki profilde de puan gerekli",
    personaStarNemesisTitle: "Katı Eleştirmen",
    personaStarNemesisDesc: "Beğenmesi zor, yıldız konusunda katı",
    personaSoberTitle: "Dengeli Puanlayıcı",
    personaSoberDesc: "Ölçülü, seçici ve analitik",
    personaPeopleJuryTitle: "Cömert Puanlayıcı",
    personaPeopleJuryDesc: "Kolay beğenir, bol yıldız verir",
    personaAngelTitle: "Bol Yıldızcı",
    personaAngelDesc: "Her filmi yüksek puanla karşılar",
    cinemaSynergyTitle: "SİNEMA SİNERJİSİ: YÖNETMEN & OYUNCU",
    cinemaSynergyDesc: "Puanlarınızın birlikte zirve yaptığı yönetmenler ve oyuncular",
    synergySharedFilmsPill: (count) => `${count} Ortak Film`,
    synergyNoSharedFilms: "Ortak Film Yok",
    unifyingDirectorBadge: "BİRLEŞTİREN YÖNETMEN",
    unifyingActorBadge: "BİRLEŞTİREN OYUNCU",
    personOnLetterboxd: (name) => `Letterboxd'da ${name}`,
    avgLabel: "Ort:",
    personSharedFilmsCount: (count) => `${count} Ortak Film`,
    personTooltipSharedFilms: (count) => `Ortak Filmler (${count})`,
    noDirectorYetTitle: "Henüz Ortak Yönetmen Yok",
    noDirectorYetDesc:
      "Güvenilir sinerji tespiti için en az 2 ortak filmli bir yönetmen gereklidir.",
    noActorYetTitle: "Henüz Ortak Oyuncu Yok",
    noActorYetDesc:
      "Güvenilir sinerji tespiti için en az 2 ortak filmli bir oyuncu gereklidir.",
    bannerDot1Aria: "Slayt 1: Uyumluluk Skoru",
    bannerDot2Aria: "Slayt 2: Puan Cömertliği",
    bannerDot3Aria: "Slayt 3: Sinema Sinerjisi",
    showRouletteTitle: "İzleme Listesi Ruletini Göster",
    showTopAgreedTitle: "Zirvedeki Ortakları Göster",
    showHotTakesTitle: "Zıt Fikirleri Göster",
    previousFilmsTitle: "Önceki filmler",
    nextFilmsTitle: "Sonraki filmler",
    filmOnLetterboxdWithYear: (title, year) =>
      `${title}${year ? ` (${year})` : ""} - Letterboxd'da Aç`,
    tiedTopAgreedBadge: "Zirvedeki Ortaklar",
    singleTopAgreedBadge: "#1 Ortak Favori",
    showingRangeOfFilms: (start, end, total) => `(${total} Filmden ${start}-${end} Arası)`,
    filmsCountParen: (count) => `(${count} Film)`,
    singleFilmParen: "(1 Film)",
    hoverDeckHint: "Tek tek afişleri görmek için destenin üzerine gel.",
    tiedHotTakesBadge: "Zıt Fikirler",
    singleHotTakeBadge: "Zıt Fikir",
    noHotTakesBadge: "ZIT FİKİR YOK",
    noHotTakesTitle: "Tam Sinematik Uyum",
    noHotTakesDesc: (u1, u2) =>
      `${u1} ve ${u2} ortak filmlerine birbirine çok yakın puanlar vermiş. Büyük bir fikir ayrılığı yok!`,
    loadingWatchlist: "İzleme Listesi Letterboxd'dan yükleniyor...",
    rouletteRoundsCount: (count) => `${count} MERMİ`,
    rouletteRoundsLoaded: "HAZIR",
    rouletteBadge: "İzleme Listesi Ruleti",
    bulletsLeftParen: (remaining) => `(${remaining} mermi kaldı)`,
    allBulletsSpentParen: (total) => `(${total} merminin tamamı bitti)`,
    inBothWatchlists: "İkinizin de İzleme Listesinde",
    mutualTag: "(Ortak)",
    fromWatchlistPrefix: "Kaynak:",
    userWatchlistLink: (user) => `${user} İzleme Listesi`,
    rouletteReadyTitle: "İzleme Listesi Ruleti Hazır",
    rouletteFireHint:
      "Ateşlemek için sağdaki şarjörü çevir — her atışta bir mermi azalır.",
    rouletteEmptyHint: (total) => `${total} merminin tamamı bitti! Şarjör boş.`,
    rouletteButtonActiveTitle: "Ateşlemek ve döndürmek için tıkla",
    rouletteButtonEmptyTitle: (total) => `${total} merminin tamamı bitti`,
    rouletteButtonAria: "Altıpatlar şarjörünü çevir ve ateşle",
    rouletteBadgeUpper: "İZLEME LİSTESİ RULETİ",
    noRecommendationsFound: "Öneri bulunamadı",
    spotlightDot1Aria: "Slayt 1: Zirvedeki Ortaklar",
    spotlightDot2Aria: "Slayt 2: Zıt Fikirler",
    spotlightDot3Aria: "Slayt 3: İzleme Listesi Ruleti",
    parallelBannerBadge: "☯️ PARALEL EVRENLER — ORTAK FİLM YOK",
    parallelBannerTitle: "Birbirinizin Profillerinden Öne Çıkan Öneriler",
    parallelBannerBeforeU1: "Ortak film bulunamadı. Aşağıda",
    parallelBannerBetweenUsers: "ve",
    parallelBannerAfterU2: " profillerinden en yüksek puanlı öneriler yer alıyor.",
    tabAllShared: (count) => `Tüm Ortaklar (${count})`,
    tabRecommendedPicks: (count) => `Önerilen Filmler (${count})`,
    tabMutualFavorites: (count) => `Ortak Favoriler (${count})`,
    tabHotTakes: (count) => `Zıt Fikirler (${count})`,
    sortPrefix: "Sırala:",
    sortAverageCategory: "Ortalama Puan",
    sortCombinedHigh: "Birlikte En Yüksek",
    sortCombinedLow: "Birlikte En Düşük",
    sortYearCategory: "Yapım Yılı",
    sortYearDesc: "En Yeniler",
    sortYearDescTitle: "Yıl (En Yeni)",
    sortYearAsc: "En Eskiler",
    sortYearAscTitle: "Yıl (En Eski)",
    sortTitleCategory: "Film Adı",
    sortTitleAsc: "Film Adı (A-Z)",
    sortTitleDesc: "Film Adı (Z-A)",
    sortDirectorCategory: "Yönetmen",
    sortDirectorAsc: "Yönetmen (A-Z)",
    sortDirectorDesc: "Yönetmen (Z-A)",
    sortUserRatingCategory: (name) => `${name} Puanı`,
    sortUserHigh: "En Yüksek Puan",
    sortUserHighTitle: (name) => `${name}: En Yüksek`,
    sortUserLow: "En Düşük Puan",
    sortUserLowTitle: (name) => `${name}: En Düşük`,
    filmOnLetterboxd: (title) => `Letterboxd'da ${title}`,
    userFavoriteBadge: (name) => `${name} Favorisi`,
    showMoreFilms: (remaining) => `Daha Fazla Film Göster (${remaining} kaldı)`,
    noFilmsFound: "Film bulunamadı",
    noFilmsFoundHint: "Arama veya sıralama ölçütünü değiştirmeyi dene.",
    scrollToTop: "Yukarı çık",
  },
};



