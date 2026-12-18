"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { ComparisonResult, WatchlistItem, MIN_HOT_TAKE_DIFF, PersonSynergy, MatchedMovie } from "@/lib/types";
import { computeCinemaSynergy, formatMovieYearAndDirector, getMovieCredits } from "@/lib/movie-credits";
import {
  Flame,
  Award,
  RefreshCw,
  Share2,
  Film,
  ExternalLink,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
  ArrowUp,
  Crosshair,
  Clapperboard,
  Star,
  AlertCircle,
  Mail,
  Copy,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { LetterboxdStars } from "./LetterboxdStars";
import { AvatarImage } from "./AvatarImage";
import { normalizeTitle } from "@/lib/username-utils";
import { getLetterboxdUrl, getPersonLetterboxdUrl, collectWatchedSlugs } from "@/lib/letterboxd-urls";
import { getApiUrl } from "@/lib/api-config";
import { playRevolverShotSound, playDryFireClickSound } from "@/lib/roulette-sound";
import { ShareMatchModal } from "./ShareMatchModal";
import { useLanguage } from "./LanguageProvider";
import { DASHBOARD_TRANSLATIONS, HERO_TRANSLATIONS, DashboardTranslations } from "@/lib/i18n";
import { CONTACT_CONFIG } from "@/lib/contact";

interface ComparisonDashboardProps {
  result: ComparisonResult;
  onReset: () => void;
  prefetchedWatchlist?: WatchlistItem[] | null;
  isWatchlistPrefetching?: boolean;
}

type SortOption =
  | "combined"
  | "combined_low"
  | "year_desc"
  | "year_asc"
  | "title_asc"
  | "title_desc"
  | "director_asc"
  | "director_desc"
  | "user1_high"
  | "user1_low"
  | "user2_high"
  | "user2_low";

interface SortOptionConfig {
  id: SortOption;
  label: string;
  displayTitle: string;
  category: string;
}

interface SortGroupConfig {
  category: string;
  accentColor?: "green" | "blue";
  options: SortOptionConfig[];
}

const PosterImage: React.FC<{
  src: string;
  alt: string;
  className?: string;
}> = ({ src, alt, className = "" }) => {
  const [useProxy, setUseProxy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setUseProxy(false);
    setFailed(false);
  }, [src]);

  const isPlaceholder = !src || src.includes("empty-poster") || src.includes("spacer.gif");

  if (failed || isPlaceholder) {
    return (
      <div
        className={`bg-gradient-to-br from-[#242C34] via-[#1B2228] to-[#14181C] border border-[#2C3440]/60 flex flex-col items-center justify-center p-2 text-center select-none w-full h-full relative overflow-hidden group ${className}`}
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(0,224,84,0.06)_0%,transparent_70%)] pointer-events-none" />
        <Film className="w-5 h-5 text-[#00E054]/70 mb-1 shrink-0 transition-transform group-hover:scale-110" />
        <span className="text-[9px] font-bold text-white/90 leading-tight line-clamp-2 px-0.5">
          {alt}
        </span>
      </div>
    );
  }

  const currentSrc = useProxy
    ? `https://wsrv.nl/?url=${encodeURIComponent(src)}&output=webp`
    : src;

  return (
    <img
      src={currentSrc}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => {
        if (!useProxy && src.startsWith("http")) {
          setUseProxy(true);
        } else {
          setFailed(true);
        }
      }}
      className={className}
    />
  );
};

function getSortGroups(
  user1Name: string,
  user2Name: string,
  d: DashboardTranslations
): SortGroupConfig[] {
  return [
    {
      category: d.sortAverageCategory,
      options: [
        {
          id: "combined",
          label: d.sortCombinedHigh,
          displayTitle: d.sortCombinedHigh,
          category: d.sortAverageCategory,
        },
        {
          id: "combined_low",
          label: d.sortCombinedLow,
          displayTitle: d.sortCombinedLow,
          category: d.sortAverageCategory,
        },
      ],
    },
    {
      category: d.sortYearCategory,
      options: [
        {
          id: "year_desc",
          label: d.sortYearDesc,
          displayTitle: d.sortYearDescTitle,
          category: d.sortYearCategory,
        },
        {
          id: "year_asc",
          label: d.sortYearAsc,
          displayTitle: d.sortYearAscTitle,
          category: d.sortYearCategory,
        },
      ],
    },
    {
      category: d.sortTitleCategory,
      options: [
        {
          id: "title_asc",
          label: d.sortTitleAsc,
          displayTitle: d.sortTitleAsc,
          category: d.sortTitleCategory,
        },
        {
          id: "title_desc",
          label: d.sortTitleDesc,
          displayTitle: d.sortTitleDesc,
          category: d.sortTitleCategory,
        },
      ],
    },
    {
      category: d.sortDirectorCategory,
      options: [
        {
          id: "director_asc",
          label: d.sortDirectorAsc,
          displayTitle: d.sortDirectorAsc,
          category: d.sortDirectorCategory,
        },
        {
          id: "director_desc",
          label: d.sortDirectorDesc,
          displayTitle: d.sortDirectorDesc,
          category: d.sortDirectorCategory,
        },
      ],
    },
    {
      category: d.sortUserRatingCategory(user1Name),
      accentColor: "green",
      options: [
        {
          id: "user1_high",
          label: d.sortUserHigh,
          displayTitle: d.sortUserHighTitle(user1Name),
          category: d.sortUserRatingCategory(user1Name),
        },
        {
          id: "user1_low",
          label: d.sortUserLow,
          displayTitle: d.sortUserLowTitle(user1Name),
          category: d.sortUserRatingCategory(user1Name),
        },
      ],
    },
    {
      category: d.sortUserRatingCategory(user2Name),
      accentColor: "blue",
      options: [
        {
          id: "user2_high",
          label: d.sortUserHigh,
          displayTitle: d.sortUserHighTitle(user2Name),
          category: d.sortUserRatingCategory(user2Name),
        },
        {
          id: "user2_low",
          label: d.sortUserLow,
          displayTitle: d.sortUserLowTitle(user2Name),
          category: d.sortUserRatingCategory(user2Name),
        },
      ],
    },
  ];
}

const getMovieYearAndDirector = formatMovieYearAndDirector;

const UnifyingPersonCard: React.FC<{
  person: PersonSynergy;
  role: "director" | "actor";
  sharedMovies: MatchedMovie[];
}> = ({ person, role, sharedMovies }) => {
  const [isOpen, setIsOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const longPressTriggeredRef = useRef(false);
  const { language } = useLanguage();
  const d = DASHBOARD_TRANSLATIONS[language];

  const sortedFilms = useMemo(() => {
    const movieByTitle = new Map<string, MatchedMovie>();
    for (const m of sharedMovies) {
      if (m.filmTitle && !movieByTitle.has(m.filmTitle)) {
        movieByTitle.set(m.filmTitle, m);
      }
    }
    return [...person.filmTitles]
      .sort((a, b) => a.localeCompare(b, "en", { numeric: true, sensitivity: "base" }))
      .map((title) => ({
        title,
        movie: movieByTitle.get(title),
      }));
  }, [person.filmTitles, sharedMovies]);

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearLongPressTimer();
  }, []);

  // Mobilde boşluğa dokunulduğunda (kart + popup dışı) listeyi kapat
  useEffect(() => {
    if (!isOpen) return;
    const handleOutsidePointerDown = (e: PointerEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (wrapperRef.current && target && !wrapperRef.current.contains(target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("pointerdown", handleOutsidePointerDown, true);
    document.addEventListener("touchstart", handleOutsidePointerDown, true);
    return () => {
      document.removeEventListener("pointerdown", handleOutsidePointerDown, true);
      document.removeEventListener("touchstart", handleOutsidePointerDown, true);
    };
  }, [isOpen]);

  const handleMouseEnter = () => {
    setIsOpen(true);
  };

  const handleMouseLeave = () => {
    setIsOpen(false);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (person.filmTitles.length === 0) return;
    clearLongPressTimer();
    longPressTriggeredRef.current = false;
    const touch = e.touches[0];
    if (!touch) return;
    touchStartPosRef.current = { x: touch.clientX, y: touch.clientY };
    longPressTimerRef.current = setTimeout(() => {
      longPressTriggeredRef.current = true;
      setIsOpen(true);
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate(12);
      }
    }, 360);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!touchStartPosRef.current || !longPressTimerRef.current) return;
    const touch = e.touches[0];
    if (!touch) return;
    const dx = Math.abs(touch.clientX - touchStartPosRef.current.x);
    const dy = Math.abs(touch.clientY - touchStartPosRef.current.y);
    if (dx > 10 || dy > 10) {
      clearLongPressTimer();
      touchStartPosRef.current = null;
    }
  };

  const handleTouchEndOrCancel = () => {
    clearLongPressTimer();
    touchStartPosRef.current = null;
  };

  const isDirector = role === "director";
  const RoleIcon = isDirector ? Clapperboard : Star;
  const badgeTitle = isDirector ? d.unifyingDirectorBadge : d.unifyingActorBadge;

  return (
    <div
      ref={wrapperRef}
      className="relative w-full"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <a
        href={person.letterboxdUrl || getPersonLetterboxdUrl(person.name, role)}
        target="_blank"
        rel="noopener noreferrer"
        style={{ WebkitTouchCallout: "none" }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEndOrCancel}
        onTouchCancel={handleTouchEndOrCancel}
        onContextMenu={(e) => {
          if (touchStartPosRef.current || longPressTriggeredRef.current) {
            e.preventDefault();
          }
        }}
        onClick={(e) => {
          if (longPressTriggeredRef.current) {
            e.preventDefault();
            longPressTriggeredRef.current = false;
          }
        }}
        className={`relative bg-gradient-to-br from-[#40BCF4]/[0.05] via-[#14181C]/95 to-[#14181C] border rounded-xl py-2.5 px-3.5 sm:py-3 sm:px-4 flex flex-col justify-center space-y-1.5 text-center sm:text-left transition-all shadow-md group/card cursor-pointer block select-none ${
          isOpen
            ? "border-[#40BCF4] shadow-[0_0_22px_rgba(64,188,244,0.2)]"
            : "border-[#2C3440] hover:border-[#40BCF4]/55 hover:shadow-[0_0_16px_rgba(64,188,244,0.12)]"
        }`}
        title={d.personOnLetterboxd(person.name)}
      >
        <div className="flex items-center justify-between">
          <div className="inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full text-[8.5px] sm:text-[9.5px] font-bold bg-[#40BCF4]/10 border border-[#40BCF4]/25 text-[#40BCF4] tracking-wider uppercase">
            <RoleIcon className="w-3 h-3 shrink-0" />
            <span>{badgeTitle}</span>
          </div>
          <ExternalLink
            className={`w-3.5 h-3.5 transition-colors shrink-0 ${
              isOpen ? "text-[#40BCF4]" : "text-[#9AB0C6]/45 group-hover/card:text-[#40BCF4]"
            }`}
          />
        </div>

        <div
          className={`text-sm sm:text-base md:text-lg font-black leading-tight truncate transition-colors ${
            isOpen ? "text-[#40BCF4]" : "text-white group-hover/card:text-[#40BCF4]"
          }`}
        >
          {person.name}
        </div>

        <div className="flex items-center justify-center sm:justify-start space-x-1.5 text-[11px] sm:text-xs font-semibold text-[#9AB0C6]">
          <span>{d.avgLabel}</span>
          <span className="inline-flex items-center space-x-1">
            <span className="text-[#40BCF4] font-black">★</span>
            <span className="text-white font-bold">{person.averageRating.toFixed(1)}</span>
          </span>
          <span className="text-[#4A5868]">•</span>
          <span>{d.personSharedFilmsCount(person.sharedFilmsCount)}</span>
        </div>
      </a>

      {/* Hover / Mobile Long-Press Popup Box */}
      <div className="absolute bottom-[calc(100%+10px)] left-1/2 -translate-x-1/2 z-[100] w-[min(320px,calc(100vw-2.5rem))] pointer-events-none">
        <AnimatePresence>
          {isOpen && person.filmTitles.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 6, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 4, scale: 0.96 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              className="relative w-full pointer-events-auto"
              onMouseEnter={handleMouseEnter}
              onMouseLeave={handleMouseLeave}
            >
              {/* Görünmez hover köprüsü: kart ile kutucuk arasındaki boşlukta farenin kopmasını engeller */}
              <div className="absolute -bottom-3 inset-x-0 h-3" />

              {/* Tooltip Card Body */}
              <div className="relative bg-[#1B2228]/95 backdrop-blur-md border border-[#40BCF4]/70 shadow-[0_12px_32px_rgba(0,0,0,0.8),0_0_20px_rgba(64,188,244,0.3)] rounded-xl p-2.5 sm:p-3 text-left">
                <div className="flex items-center justify-between pb-1.5 mb-2 border-b border-[#2C3440]/80">
                  <span className="text-[10px] font-bold text-[#40BCF4] uppercase tracking-wider flex items-center gap-1.5">
                    <Film className="w-3 h-3 shrink-0" />
                    <span>{d.personTooltipSharedFilms(person.filmTitles.length)}</span>
                  </span>
                  <span className="text-[9px] text-[#9AB0C6]/70 font-medium">
                    Letterboxd
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-1 py-0.5">
                  {sortedFilms.map((item, idx) => (
                    <a
                      key={item.movie?.slug || `${item.title}-${idx}`}
                      href={getLetterboxdUrl(item.movie || { filmTitle: item.title })}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={d.filmOnLetterboxd(item.title)}
                      className="inline-flex items-center text-[10.5px] font-semibold text-white/90 bg-[#14181C] border border-[#3B4656] hover:border-[#40BCF4] hover:text-[#40BCF4] px-2 py-0.5 rounded-md leading-normal transition-colors"
                    >
                      {item.title}
                    </a>
                  ))}
                </div>

                {/* Arrow caret pointing down to the card */}
                <div className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3 h-3 rotate-45 bg-[#1B2228] border-b border-r border-[#40BCF4]/70 shadow-sm pointer-events-none" />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export const ComparisonDashboard = ({
  result,
  onReset,
  prefetchedWatchlist = null,
  isWatchlistPrefetching = false,
}: ComparisonDashboardProps) => {
  const { language } = useLanguage();
  const d = DASHBOARD_TRANSLATIONS[language];
  const contactT = HERO_TRANSLATIONS[language];
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [isShareUnavailableOpen, setIsShareUnavailableOpen] = useState(false);
  const shareBtnWrapperRef = useRef<HTMLDivElement>(null);
  const [isContactOpen, setIsContactOpen] = useState(false);
  const [copiedContactEmail, setCopiedContactEmail] = useState(false);
  const contactBtnWrapperRef = useRef<HTMLDivElement>(null);
  const [activeTab, setActiveTab] = useState<"all" | "favorites" | "hottakes">("all");
  const [sortBy, setSortBy] = useState<SortOption>("combined");
  const [isSortOpen, setIsSortOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(24);
  const [hasExpandedFilms, setHasExpandedFilms] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);

  // Reset pagination slicing and scroll-to-top state when tab, sort option or result changes
  useEffect(() => {
    setVisibleCount(24);
    setHasExpandedFilms(false);
    setShowScrollTop(false);
  }, [activeTab, sortBy, result]);

  useEffect(() => {
    if (!hasExpandedFilms) {
      setShowScrollTop(false);
      return;
    }

    const handleScroll = () => {
      if (window.scrollY > 200) {
        setShowScrollTop(true);
      } else {
        setShowScrollTop(false);
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [hasExpandedFilms]);

  const handleScrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  // Hot takes: minimum MIN_HOT_TAKE_DIFF star difference and both users rated
  const hotTakesFiltered = useMemo(
    () =>
      [...result.sharedMovies]
        .filter((m) => m.user1Rating !== null && m.user2Rating !== null && m.ratingDiff >= MIN_HOT_TAKE_DIFF)
        .sort((a, b) => b.ratingDiff - a.ratingDiff),
    [result.sharedMovies]
  );

  // Top Agreed Favorites (Mutual Favorites): both users rated >= 3.0★, average >= 3.5★, max 1.5★ diff
  const favoritesFiltered = useMemo(
    () =>
      [...result.sharedMovies]
        .filter(
          (m) =>
            m.user1Rating !== null &&
            m.user2Rating !== null &&
            m.ratingDiff <= 1.5 &&
            m.user1Rating >= 3.0 &&
            m.user2Rating >= 3.0 &&
            m.averageRating >= 3.5
        )
        .sort((a, b) => b.averageRating - a.averageRating),
    [result.sharedMovies]
  );

  const isShareUnavailable = favoritesFiltered.length === 0 && hotTakesFiltered.length === 0;

  useEffect(() => {
    setIsShareUnavailableOpen(false);
    setIsContactOpen(false);
  }, [result]);

  useEffect(() => {
    if (!isContactOpen) return;
    const handleOutside = (e: PointerEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (contactBtnWrapperRef.current && target && !contactBtnWrapperRef.current.contains(target)) {
        setIsContactOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsContactOpen(false);
    };
    document.addEventListener("pointerdown", handleOutside, true);
    document.addEventListener("touchstart", handleOutside, true);
    window.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("pointerdown", handleOutside, true);
      document.removeEventListener("touchstart", handleOutside, true);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [isContactOpen]);

  const handleCopyContactEmail = () => {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(CONTACT_CONFIG.email).catch(() => {});
    }
    setCopiedContactEmail(true);
    setTimeout(() => setCopiedContactEmail(false), 1800);
  };

  useEffect(() => {
    if (!isShareUnavailableOpen) return;
    const handleOutsidePointerDown = (e: PointerEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (shareBtnWrapperRef.current && target && !shareBtnWrapperRef.current.contains(target)) {
        setIsShareUnavailableOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsShareUnavailableOpen(false);
    };
    document.addEventListener("pointerdown", handleOutsidePointerDown, true);
    document.addEventListener("touchstart", handleOutsidePointerDown, true);
    window.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("pointerdown", handleOutsidePointerDown, true);
      document.removeEventListener("touchstart", handleOutsidePointerDown, true);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [isShareUnavailableOpen]);

  const [deckPageIndex, setDeckPageIndex] = useState(0);

  // Compatibility Banner Carousel Slide State (0: Score, 1: Rating Generosity, 2: Taste Synergy & DNA)
  const [bannerSlide, setBannerSlide] = useState<0 | 1 | 2>(0);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [touchEndX, setTouchEndX] = useState<number | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchEndX(null);
    setTouchStartX(e.targetTouches[0].clientX);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    setTouchEndX(e.targetTouches[0].clientX);
  };

  const handleTouchEnd = () => {
    if (touchStartX === null || touchEndX === null) return;
    const distance = touchStartX - touchEndX;
    if (distance > 45) {
      setBannerSlide((prev) => (prev === 2 ? 0 : ((prev + 1) as 0 | 1 | 2))); // Swipe left -> next slide
    } else if (distance < -45) {
      setBannerSlide((prev) => (prev === 0 ? 2 : ((prev - 1) as 0 | 1 | 2))); // Swipe right -> prev slide
    }
  };

  // Spotlight Banner Carousel Slide State (0: Top Agreed, 1: Hot Takes, 2: Watchlist Roulette)
  const [spotlightSlide, setSpotlightSlide] = useState<0 | 1 | 2>(0);
  const [hotTakesDeckPageIndex, setHotTakesDeckPageIndex] = useState(0);
  const [cylinderAngle, setCylinderAngle] = useState(0);
  const [spentBullets, setSpentBullets] = useState(0);
  const [isFiring, setIsFiring] = useState(false);
  const [watchlistMovies, setWatchlistMovies] = useState<WatchlistItem[]>(
    result.watchlistRecommendations || []
  );
  const [isLoadingWatchlist, setIsLoadingWatchlist] = useState(false);
  const [spotlightTouchStartX, setSpotlightTouchStartX] = useState<number | null>(null);
  const [spotlightTouchEndX, setSpotlightTouchEndX] = useState<number | null>(null);

  // Reset deck pages and slides when result changes
  useEffect(() => {
    setDeckPageIndex(0);
    setHotTakesDeckPageIndex(0);
    setBannerSlide(0);
    setSpotlightSlide(0);
    setCylinderAngle(0);
    setSpentBullets(0);
    setIsFiring(false);
  }, [result]);

  useEffect(() => {
    if (result.watchlistRecommendations && result.watchlistRecommendations.length > 0) {
      setWatchlistMovies(result.watchlistRecommendations);
      setIsLoadingWatchlist(false);
      return;
    }

    if (prefetchedWatchlist !== null) {
      setWatchlistMovies(prefetchedWatchlist);
      setIsLoadingWatchlist(false);
      return;
    }

    if (isWatchlistPrefetching) {
      setIsLoadingWatchlist(true);
      return;
    }

    const controller = new AbortController();
    setIsLoadingWatchlist(true);
    const watchedSlugs = collectWatchedSlugs(result);
    fetch(getApiUrl("/api/watchlist"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        user1: result.user1.username,
        user2: result.user2.username,
        watchedSlugs,
      }),
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        if (data.recommendations && data.recommendations.length > 0) {
          setWatchlistMovies(data.recommendations);
        }
      })
      .catch((err: any) => {
        if (err?.name === "AbortError" || controller.signal.aborted) return;
        console.warn("Watchlist fetch error:", err);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoadingWatchlist(false);
        }
      });

    return () => controller.abort();
  }, [result, prefetchedWatchlist, isWatchlistPrefetching]);

  const handleSpotlightTouchStart = (e: React.TouchEvent) => {
    setSpotlightTouchEndX(null);
    setSpotlightTouchStartX(e.targetTouches[0].clientX);
  };

  const handleSpotlightTouchMove = (e: React.TouchEvent) => {
    setSpotlightTouchEndX(e.targetTouches[0].clientX);
  };

  const handleSpotlightTouchEnd = () => {
    if (spotlightTouchStartX === null || spotlightTouchEndX === null) return;
    const distance = spotlightTouchStartX - spotlightTouchEndX;
    if (distance > 45) {
      setSpotlightSlide((prev) => (prev === 2 ? 0 : ((prev + 1) as 0 | 1 | 2))); // Swipe left -> next slide
    } else if (distance < -45) {
      setSpotlightSlide((prev) => (prev === 0 ? 2 : ((prev - 1) as 0 | 1 | 2))); // Swipe right -> prev slide
    }
  };

  // 2. SLAYT (RATING GENEROSITY & CRITIC PERSONA) HESAPLAMALARI
  const user1RatedShared = result.sharedMovies.filter(
    (m) => typeof m.user1Rating === "number" && !isNaN(m.user1Rating) && m.user1Rating > 0
  );
  const user2RatedShared = result.sharedMovies.filter(
    (m) => typeof m.user2Rating === "number" && !isNaN(m.user2Rating) && m.user2Rating > 0
  );

  const user1ArchiveRated = result.user1.items.filter(
    (i) => typeof i.memberRating === "number" && !isNaN(i.memberRating) && i.memberRating > 0
  );
  const user2ArchiveRated = result.user2.items.filter(
    (i) => typeof i.memberRating === "number" && !isNaN(i.memberRating) && i.memberRating > 0
  );

  const finalUser1Avg: number | null =
    user1RatedShared.length > 0
      ? user1RatedShared.reduce((acc, m) => acc + Number(m.user1Rating), 0) / user1RatedShared.length
      : user1ArchiveRated.length > 0
      ? user1ArchiveRated.reduce((acc, i) => acc + Number(i.memberRating), 0) / user1ArchiveRated.length
      : null;

  const finalUser2Avg: number | null =
    user2RatedShared.length > 0
      ? user2RatedShared.reduce((acc, m) => acc + Number(m.user2Rating), 0) / user2RatedShared.length
      : user2ArchiveRated.length > 0
      ? user2ArchiveRated.reduce((acc, i) => acc + Number(i.memberRating), 0) / user2ArchiveRated.length
      : null;

  const getCriticPersona = (avg: number | null) => {
    if (avg === null) {
      return {
        title: d.generosityNoRatingsYet,
        desc: "",
        color: "#9AB0C6",
        bgColor: "bg-[#2C3440]/40",
        borderColor: "border-[#2C3440]",
        textColor: "text-[#9AB0C6]",
        emoji: "🎬",
      };
    } else if (avg < 2.3) {
      return {
        title: d.personaStarNemesisTitle,
        desc: d.personaStarNemesisDesc,
        color: "#FF4D4D",
        bgColor: "bg-[#FF4D4D]/15",
        borderColor: "border-[#FF4D4D]/40",
        textColor: "text-[#FF4D4D]",
        emoji: "💀",
      };
    } else if (avg <= 3.2) {
      return {
        title: d.personaSoberTitle,
        desc: d.personaSoberDesc,
        color: "#FF8000",
        bgColor: "bg-[#FF8000]/15",
        borderColor: "border-[#FF8000]/40",
        textColor: "text-[#FF8000]",
        emoji: "🧐",
      };
    } else if (avg <= 4.1) {
      return {
        title: d.personaPeopleJuryTitle,
        desc: d.personaPeopleJuryDesc,
        color: "#40BCF4",
        bgColor: "bg-[#40BCF4]/15",
        borderColor: "border-[#40BCF4]/40",
        textColor: "text-[#40BCF4]",
        emoji: "🍿",
      };
    } else {
      return {
        title: d.personaAngelTitle,
        desc: d.personaAngelDesc,
        color: "#00E054",
        bgColor: "bg-[#00E054]/15",
        borderColor: "border-[#00E054]/40",
        textColor: "text-[#00E054]",
        emoji: "😇",
      };
    }
  };

  const user1DisplayAvg = finalUser1Avg !== null ? Number(finalUser1Avg.toFixed(1)) : null;
  const user2DisplayAvg = finalUser2Avg !== null ? Number(finalUser2Avg.toFixed(1)) : null;
  const hasBothGenerosityAvgs = user1DisplayAvg !== null && user2DisplayAvg !== null;
  const generosityDiff = hasBothGenerosityAvgs
    ? Number(Math.abs(user1DisplayAvg - user2DisplayAvg).toFixed(1))
    : 0;

  const persona1 = getCriticPersona(user1DisplayAvg);
  const persona2 = getCriticPersona(user2DisplayAvg);

  const totalGenerosity = hasBothGenerosityAvgs ? (user1DisplayAvg + user2DisplayAvg) || 1 : 1;
  const user1GenerosityPct = hasBothGenerosityAvgs
    ? Math.round((user1DisplayAvg / totalGenerosity) * 100)
    : 50;
  const user2GenerosityPct = hasBothGenerosityAvgs ? 100 - user1GenerosityPct : 50;

  // [o1] 3. SLAYT (CINEMA SYNERGY: CAST & CREW) HESAPLAMALARI
  const cinemaSynergy = useMemo(() => {
    if (result.isGenreMatchFallback) return computeCinemaSynergy([]);
    if (result.cinemaSynergy) return result.cinemaSynergy;
    return computeCinemaSynergy(result.sharedMovies);
  }, [result.isGenreMatchFallback, result.cinemaSynergy, result.sharedMovies]);

  // Top Agreed (Tie Detection)
  const { ratedShared, maxAvg, tiedCandidates } = useMemo(() => {
    const rated = result.sharedMovies.filter(
      (m) =>
        m.user1Rating !== null &&
        m.user2Rating !== null &&
        m.user1Rating > 0 &&
        m.user2Rating > 0
    );

    const candidatePool = rated.length > 0 ? rated : result.sharedMovies;
    const peakAvg =
      candidatePool.length > 0
        ? Math.max(...candidatePool.map((m) => m.averageRating))
        : result.topMatch?.averageRating || 0;

    // 1. Zirve ortalamaya (peakAvg) sahip filmleri bul
    const topAvgCandidates = candidatePool.filter((m) => m.averageRating === peakAvg);

    // 2. Bu zirve filmler arasındaki EN KÜÇÜK puan farkını (minDiff) tespit et
    const minDiff =
      topAvgCandidates.length > 0
        ? Math.min(...topAvgCandidates.map((m) => m.ratingDiff))
        : 0;

    // 3. YALNIZCA hem zirve ortalamaya HEM DE en düşük farka sahip filmleri berabere (deste) kabul et
    const tied = topAvgCandidates.filter((m) => m.ratingDiff === minDiff);

    tied.sort((a, b) => {
      const yearDiff = (b.filmYear || 0) - (a.filmYear || 0);
      if (yearDiff !== 0) return yearDiff;
      return a.filmTitle.localeCompare(b.filmTitle, "tr");
    });

    if (result.topMatch) {
      const matchIdx = tied.findIndex(
        (m) =>
          (m.slug && m.slug === result.topMatch?.slug) ||
          m.filmTitle === result.topMatch?.filmTitle
      );
      if (matchIdx > 0) {
        const [matched] = tied.splice(matchIdx, 1);
        tied.unshift(matched);
      }
    }

    return { ratedShared: rated, maxAvg: peakAvg, tiedCandidates: tied };
  }, [result.sharedMovies, result.topMatch]);

  const totalTied = tiedCandidates.length;
  const isTied = totalTied > 1;
  const maxDeckPage = Math.max(0, Math.ceil(totalTied / 3) - 1);
  const safePageIndex = Math.min(deckPageIndex, maxDeckPage);
  const currentDeck = isTied
    ? tiedCandidates.slice(safePageIndex * 3, (safePageIndex + 1) * 3)
    : tiedCandidates.slice(0, 1);

  const startTiedNum = safePageIndex * 3 + 1;
  const endTiedNum = Math.min((safePageIndex + 1) * 3, totalTied);

  // Hot Takes (Tie Detection - Peak Rating Difference; never use unshared fallback recommendations)
  const hotTakesTiedCandidates = useMemo(() => {
    const hotTakesCandidatesPool = result.isGenreMatchFallback ? [] : ratedShared;

    const maxHotTakeDiff =
      hotTakesCandidatesPool.length > 0
        ? Math.max(
            ...hotTakesCandidatesPool.map((m) =>
              Math.abs(Number(m.user1Rating ?? 0) - Number(m.user2Rating ?? 0))
            )
          )
        : 0;

    // 1. Zirve puan farkına (maxHotTakeDiff) sahip filmleri topla (En az MIN_HOT_TAKE_DIFF kadar fark olmalı)
    const tied =
      hotTakesCandidatesPool.length > 0 && maxHotTakeDiff >= MIN_HOT_TAKE_DIFF
        ? hotTakesCandidatesPool.filter(
            (m) =>
              Math.abs(Number(m.user1Rating ?? 0) - Number(m.user2Rating ?? 0)) === maxHotTakeDiff
          )
        : [];

    // 2. Sıralama: En yüksek ortalama puana göre, eşitse yıla ve başlığa göre
    tied.sort((a, b) => {
      const avgDiff = b.averageRating - a.averageRating;
      if (avgDiff !== 0) return avgDiff;
      const yearDiff = (b.filmYear || 0) - (a.filmYear || 0);
      if (yearDiff !== 0) return yearDiff;
      return a.filmTitle.localeCompare(b.filmTitle, "tr");
    });

    // Eğer backend'den gelen result.hotTakes[0] varsa ve listedeyse başa al
    if (result.hotTakes && result.hotTakes.length > 0) {
      const topH = result.hotTakes[0];
      const matchIdx = tied.findIndex(
        (m) => (m.slug && m.slug === topH.slug) || m.filmTitle === topH.filmTitle
      );
      if (matchIdx > 0) {
        const [matched] = tied.splice(matchIdx, 1);
        tied.unshift(matched);
      }
    }

    return tied;
  }, [result.isGenreMatchFallback, result.hotTakes, ratedShared]);

  const totalHotTakesTied = hotTakesTiedCandidates.length;
  const isHotTakesTied = totalHotTakesTied > 1;
  const maxHotTakesDeckPage = Math.max(0, Math.ceil(totalHotTakesTied / 3) - 1);
  const safeHotTakesPageIndex = Math.min(hotTakesDeckPageIndex, maxHotTakesDeckPage);
  const currentHotTakesDeck = isHotTakesTied
    ? hotTakesTiedCandidates.slice(safeHotTakesPageIndex * 3, (safeHotTakesPageIndex + 1) * 3)
    : hotTakesTiedCandidates.slice(0, 1);

  const startHotTakesTiedNum = safeHotTakesPageIndex * 3 + 1;
  const endHotTakesTiedNum = Math.min((safeHotTakesPageIndex + 1) * 3, totalHotTakesTied);

  // 3. SLAYT (SPOTLIGHT: WATCHLIST ROULETTE - KULLANICI WATCHLIST'LERİNDEN MAKSİMUM 6 FİLM)
  const rouletteRecommendations = useMemo(() => {
    // İki kullanıcının da izlediği tüm filmleri topla (User 1 veya User 2 tarafından izlenen herhangi bir film elenir)
    const watchedSlugs = new Set<string>();
    const watchedTitleYears = new Map<string, Set<number | "unknown">>();

    const recordWatched = (
      items?: { slug?: string; filmTitle?: string; title?: string; link?: string; filmYear?: number }[]
    ) => {
      if (!items) return;
      for (const item of items) {
        if (item.slug) watchedSlugs.add(item.slug.toLowerCase().trim());
        const t = item.filmTitle || item.title || "";
        if (t) {
          const norm = normalizeTitle(t);
          if (norm) {
            if (!watchedTitleYears.has(norm)) {
              watchedTitleYears.set(norm, new Set());
            }
            watchedTitleYears.get(norm)!.add(item.filmYear ?? "unknown");
          }
        }
        if (item.link) {
          const m = item.link.match(/\/film\/([^\/]+)\//i);
          if (m && m[1]) watchedSlugs.add(m[1].toLowerCase().trim());
        }
      }
    };

    recordWatched(result.user1.items);
    recordWatched(result.user2.items);
    recordWatched(result.sharedMovies);

    const isWatchedByEither = (m: WatchlistItem) => {
      const s = (m.slug || "").toLowerCase().trim();
      if (s && watchedSlugs.has(s)) return true;
      if (m.letterboxdUrl) {
        const match = m.letterboxdUrl.match(/\/film\/([^\/]+)\//i);
        if (match && match[1] && watchedSlugs.has(match[1].toLowerCase().trim())) return true;
      }
      const t = normalizeTitle(m.filmTitle || "");
      if (t && watchedTitleYears.has(t)) {
        const years = watchedTitleYears.get(t)!;
        if (!m.filmYear || years.has("unknown") || years.has(m.filmYear)) {
          return true;
        }
      }
      return false;
    };

    // 1. Doğrudan letterboxd.com/<user>/watchlist/ üzerinden çekilen filmler
    const rawCandidates =
      watchlistMovies && watchlistMovies.length > 0
        ? watchlistMovies
        : result.watchlistRecommendations && result.watchlistRecommendations.length > 0
        ? result.watchlistRecommendations
        : [];

    // İki taraftan herhangi birinin izlediği filmleri KESİNLİKLE ele
    const cleanCandidates = rawCandidates.filter((m) => !isWatchedByEither(m));

    if (cleanCandidates.length > 0) {
      return cleanCandidates.slice(0, 6);
    }

    return [];
  }, [watchlistMovies, result]);

  // 6 filmin afişlerini önceden tarayıcı belleğine yükle (pre-load / pre-cache)
  useEffect(() => {
    if (rouletteRecommendations && rouletteRecommendations.length > 0) {
      rouletteRecommendations.forEach((movie) => {
        if (movie.posterUrl && !movie.posterUrl.includes("empty-poster")) {
          const img = new Image();
          img.src = movie.posterUrl;
        }
      });
    }
  }, [rouletteRecommendations]);

  const bulletsTotal = rouletteRecommendations.length > 0 ? Math.min(6, rouletteRecommendations.length) : 6;
  const bulletsRemaining = Math.max(0, bulletsTotal - spentBullets);
  const hasFired = spentBullets > 0;
  const activeMovieIndex = Math.max(0, Math.min(spentBullets - 1, rouletteRecommendations.length - 1));
  const currentRouletteMovie = rouletteRecommendations[activeMovieIndex] || rouletteRecommendations[0];

  const firingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (firingTimerRef.current) clearTimeout(firingTimerRef.current);
    };
  }, []);

  const handleSpinCylinder = () => {
    if (rouletteRecommendations.length === 0) return;
    if (spentBullets >= bulletsTotal) {
      // 6 mermi de bittiğinde ateş edilemez; boş kovan "tık" sesi çalar
      playDryFireClickSound();
      return;
    }

    // Altıpatlar ateşleme sesi + görsel efekt (Muzzle flash & recoil burst)
    playRevolverShotSound();
    setIsFiring(true);
    if (firingTimerRef.current) clearTimeout(firingTimerRef.current);
    firingTimerRef.current = setTimeout(() => setIsFiring(false), 380);

    // Her çevirmede bir mermi harcanır ve saat yönünde 60 derece döner
    setSpentBullets((prev) => prev + 1);
    setCylinderAngle((prev) => prev + 60);
  };

  const filteredMovies = useMemo(() => {
    let list = result.sharedMovies;
    if (activeTab === "favorites") {
      list = favoritesFiltered;
    } else if (activeTab === "hottakes") {
      list = hotTakesFiltered;
    }

    const sorted = [...list];

    sorted.sort((a, b) => {
      if (sortBy === "year_desc") {
        const yA = a.filmYear || 0;
        const yB = b.filmYear || 0;
        return yB - yA;
      }
      if (sortBy === "year_asc") {
        const yA = a.filmYear || 0;
        const yB = b.filmYear || 0;
        return yA - yB;
      }

      if (sortBy === "title_asc") {
        return a.filmTitle.localeCompare(b.filmTitle, language, { numeric: true, sensitivity: "base" });
      }
      if (sortBy === "title_desc") {
        return b.filmTitle.localeCompare(a.filmTitle, language, { numeric: true, sensitivity: "base" });
      }

      const tieBreakByMeta = () => {
        if (b.averageRating !== a.averageRating) return b.averageRating - a.averageRating;
        const yDiff = (b.filmYear || 0) - (a.filmYear || 0);
        if (yDiff !== 0) return yDiff;
        return a.filmTitle.localeCompare(b.filmTitle, language, { numeric: true, sensitivity: "base" });
      };

      if (sortBy === "director_asc" || sortBy === "director_desc") {
        const dirA = (a.director || getMovieCredits(a).director || "").trim();
        const dirB = (b.director || getMovieCredits(b).director || "").trim();
        if (!dirA && !dirB) return tieBreakByMeta();
        if (!dirA) return 1;
        if (!dirB) return -1;
        const cmp =
          sortBy === "director_asc"
            ? dirA.localeCompare(dirB, language, { numeric: true, sensitivity: "base" })
            : dirB.localeCompare(dirA, language, { numeric: true, sensitivity: "base" });
        return cmp !== 0 ? cmp : tieBreakByMeta();
      }

      if (sortBy === "user1_high") {
        const rA = a.user1Rating && a.user1Rating > 0 ? a.user1Rating : null;
        const rB = b.user1Rating && b.user1Rating > 0 ? b.user1Rating : null;
        if (rA === null && rB === null) return tieBreakByMeta();
        if (rA === null) return 1;
        if (rB === null) return -1;
        return rB !== rA ? rB - rA : tieBreakByMeta();
      }

      if (sortBy === "user1_low") {
        const rA = a.user1Rating && a.user1Rating > 0 ? a.user1Rating : null;
        const rB = b.user1Rating && b.user1Rating > 0 ? b.user1Rating : null;
        if (rA === null && rB === null) return tieBreakByMeta();
        if (rA === null) return 1;
        if (rB === null) return -1;
        return rA !== rB ? rA - rB : tieBreakByMeta();
      }

      if (sortBy === "user2_high") {
        const rA = a.user2Rating && a.user2Rating > 0 ? a.user2Rating : null;
        const rB = b.user2Rating && b.user2Rating > 0 ? b.user2Rating : null;
        if (rA === null && rB === null) return tieBreakByMeta();
        if (rA === null) return 1;
        if (rB === null) return -1;
        return rB !== rA ? rB - rA : tieBreakByMeta();
      }

      if (sortBy === "user2_low") {
        const rA = a.user2Rating && a.user2Rating > 0 ? a.user2Rating : null;
        const rB = b.user2Rating && b.user2Rating > 0 ? b.user2Rating : null;
        if (rA === null && rB === null) return tieBreakByMeta();
        if (rA === null) return 1;
        if (rB === null) return -1;
        return rA !== rB ? rA - rB : tieBreakByMeta();
      }

      const hasR1A = a.user1Rating !== null && !isNaN(Number(a.user1Rating)) && Number(a.user1Rating) > 0;
      const hasR2A = a.user2Rating !== null && !isNaN(Number(a.user2Rating)) && Number(a.user2Rating) > 0;
      const hasR1B = b.user1Rating !== null && !isNaN(Number(b.user1Rating)) && Number(b.user1Rating) > 0;
      const hasR2B = b.user2Rating !== null && !isNaN(Number(b.user2Rating)) && Number(b.user2Rating) > 0;

      const bothA = hasR1A && hasR2A;
      const bothB = hasR1B && hasR2B;
      const anyA = hasR1A || hasR2A;
      const anyB = hasR1B || hasR2B;

      if (sortBy === "combined_low") {
        if (bothA !== bothB) return bothA ? -1 : 1;
        if (anyA !== anyB) return anyA ? -1 : 1;
        if (a.averageRating !== b.averageRating) return a.averageRating - b.averageRating;
        if (a.ratingDiff !== b.ratingDiff) return a.ratingDiff - b.ratingDiff;
        const yearDiff = (b.filmYear || 0) - (a.filmYear || 0);
        if (yearDiff !== 0) return yearDiff;
        return a.filmTitle.localeCompare(b.filmTitle, language, { numeric: true, sensitivity: "base" });
      }

      // Default ("combined"): Highest combined average rating with mutual-rated priority & tie-breakers
      if (bothA !== bothB) return bothA ? -1 : 1;
      if (anyA !== anyB) return anyA ? -1 : 1;
      if (b.averageRating !== a.averageRating) return b.averageRating - a.averageRating;
      if (a.ratingDiff !== b.ratingDiff) return a.ratingDiff - b.ratingDiff;
      const yearDiff = (b.filmYear || 0) - (a.filmYear || 0);
      if (yearDiff !== 0) return yearDiff;
      return a.filmTitle.localeCompare(b.filmTitle, language, { numeric: true, sensitivity: "base" });
    });

    return sorted;
  }, [result.sharedMovies, activeTab, favoritesFiltered, hotTakesFiltered, sortBy, language]);
  const displayedMovies = filteredMovies.slice(0, visibleCount);
  const hasMore = visibleCount < filteredMovies.length;

  const sortGroups = getSortGroups(result.user1.displayName, result.user2.displayName, d);
  let currentSortConfig = sortGroups[0].options[0];
  for (const group of sortGroups) {
    const found = group.options.find((opt) => opt.id === sortBy);
    if (found) {
      currentSortConfig = found;
      break;
    }
  }

  return (
    <div className="min-h-[100dvh] bg-[#14181C] text-white px-3.5 py-5 sm:p-6 md:p-8 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] select-none">
      <div className="max-w-4xl mx-auto space-y-6 sm:space-y-8">
        {/* Top Header & Navigation */}
        <div className="flex flex-col md:flex-row items-center justify-between border-b border-[#2C3440] pb-5 sm:pb-6 gap-3.5 sm:gap-4">
          <div className="flex items-center space-x-3">
            <div className="flex items-center space-x-1">
              <span className="w-3.5 h-3.5 rounded-full bg-[#FF8000]" />
              <span className="w-3.5 h-3.5 rounded-full bg-[#00E054]" />
              <span className="w-3.5 h-3.5 rounded-full bg-[#40BCF4]" />
            </div>
            <h1 className="text-2xl font-bold font-sans">Matchboxd</h1>
          </div>

          <div className="grid grid-cols-3 md:flex md:items-center gap-1.5 sm:gap-2.5 w-full md:w-auto">
            <div ref={shareBtnWrapperRef} className="relative min-w-0">
              <motion.button
                type="button"
                onClick={() => {
                  if (isShareUnavailable) {
                    setIsShareUnavailableOpen((prev) => !prev);
                  } else {
                    setIsShareModalOpen(true);
                  }
                }}
                whileHover={{ scale: 1.03, y: -1 }}
                whileTap={{ scale: 0.94, y: 1 }}
                transition={{ type: "spring", stiffness: 500, damping: 25 }}
                className={
                  isShareUnavailable
                    ? `w-full md:w-auto flex items-center justify-center space-x-1.5 sm:space-x-2 bg-[#FF8000]/15 hover:bg-[#FF8000]/25 text-[#FF8000] border ${
                        isShareUnavailableOpen
                          ? "border-[#FF8000] shadow-[0_0_20px_rgba(255,128,0,0.28)]"
                          : "border-[#FF8000]/45"
                      } font-semibold px-2 sm:px-3.5 md:px-4 py-2 rounded-lg text-[11px] min-[400px]:text-xs sm:text-sm transition-colors duration-150 cursor-pointer group select-none whitespace-nowrap`
                    : "w-full md:w-auto flex items-center justify-center space-x-1.5 sm:space-x-2 bg-[#FF8000] hover:bg-[#e67300] text-black font-semibold px-2 sm:px-3.5 md:px-4 py-2 rounded-lg text-[11px] min-[400px]:text-xs sm:text-sm shadow-[0_0_16px_rgba(255,128,0,0.28)] hover:shadow-[0_0_24px_rgba(255,128,0,0.45)] active:shadow-inner transition-colors duration-150 cursor-pointer group select-none whitespace-nowrap"
                }
              >
                <Share2
                  className={`w-3.5 h-3.5 sm:w-4 sm:h-4 transition-transform duration-200 group-hover:scale-110 shrink-0 ${
                    isShareUnavailable ? "text-[#FF8000]" : "text-black"
                  }`}
                />
                <span className="truncate">{isShareUnavailable ? d.shareMatchUnavailable : d.shareMatch}</span>
              </motion.button>

              <AnimatePresence>
                {isShareUnavailable && isShareUnavailableOpen && (
                  <div className="absolute top-[calc(100%+10px)] left-1/2 -translate-x-1/2 sm:left-auto sm:right-0 sm:translate-x-0 z-[100] w-[min(300px,calc(100vw-2rem))]">
                    <motion.div
                      initial={{ opacity: 0, y: 6, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.96 }}
                      transition={{ duration: 0.18, ease: "easeOut" }}
                      className="relative bg-[#1B2228]/95 backdrop-blur-md border border-[#FF8000]/70 shadow-[0_12px_32px_rgba(0,0,0,0.8),0_0_20px_rgba(255,128,0,0.25)] rounded-xl p-3 text-left"
                    >
                      <div className="flex items-center space-x-1.5 pb-1.5 mb-1.5 border-b border-[#2C3440]/80">
                        <AlertCircle className="w-3.5 h-3.5 text-[#FF8000] shrink-0" />
                        <span className="text-[10px] font-bold text-[#FF8000] uppercase tracking-wider">
                          {d.shareUnavailableTitle}
                        </span>
                      </div>
                      <p className="text-xs text-[#9AB0C6] leading-relaxed">
                        {d.shareUnavailableDesc}
                      </p>
                      {/* Arrow caret pointing up to the button */}
                      <div className="absolute -top-1.5 left-1/2 -translate-x-1/2 sm:left-auto sm:right-8 sm:translate-x-0 w-3 h-3 rotate-45 bg-[#1B2228] border-t border-l border-[#FF8000]/70 pointer-events-none" />
                    </motion.div>
                  </div>
                )}
              </AnimatePresence>
            </div>

            <motion.button
              type="button"
              onClick={onReset}
              whileHover={{ scale: 1.03, y: -1 }}
              whileTap={{ scale: 0.94, y: 1 }}
              transition={{ type: "spring", stiffness: 500, damping: 25 }}
              className="w-full md:w-auto min-w-0 flex items-center justify-center space-x-1.5 sm:space-x-2 bg-[#00E054] hover:bg-[#00c549] text-black font-semibold px-2 sm:px-3.5 md:px-4 py-2 rounded-lg text-[11px] min-[400px]:text-xs sm:text-sm shadow-[0_0_16px_rgba(0,224,84,0.28)] hover:shadow-[0_0_24px_rgba(0,224,84,0.45)] active:shadow-inner transition-colors duration-150 cursor-pointer group select-none whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5 sm:w-4 sm:h-4 transition-transform duration-300 group-hover:rotate-90 shrink-0" />
              <span className="truncate">{d.newMatch}</span>
            </motion.button>

            {/* 3rd Blue Button: Contact Us */}
            <div ref={contactBtnWrapperRef} className="relative min-w-0">
              <motion.button
                type="button"
                onClick={() => setIsContactOpen((prev) => !prev)}
                aria-expanded={isContactOpen}
                whileHover={{ scale: 1.03, y: -1 }}
                whileTap={{ scale: 0.94, y: 1 }}
                transition={{ type: "spring", stiffness: 500, damping: 25 }}
                className="w-full md:w-auto flex items-center justify-center space-x-1.5 sm:space-x-2 bg-[#40BCF4] hover:bg-[#2aaae5] text-black font-semibold px-2 sm:px-3.5 md:px-4 py-2 rounded-lg text-[11px] min-[400px]:text-xs sm:text-sm shadow-[0_0_16px_rgba(64,188,244,0.28)] hover:shadow-[0_0_24px_rgba(64,188,244,0.45)] active:shadow-inner transition-colors duration-150 cursor-pointer group select-none whitespace-nowrap"
              >
                <Mail className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-black transition-transform duration-200 group-hover:scale-110 shrink-0" />
                <span className="truncate">{contactT.contactButton}</span>
              </motion.button>

              <AnimatePresence>
                {isContactOpen && (
                  <div className="absolute top-[calc(100%+10px)] right-0 sm:right-auto sm:left-1/2 sm:-translate-x-1/2 z-[100] w-[248px] max-w-[calc(100vw-2rem)]">
                    <motion.div
                      initial={{ opacity: 0, y: 6, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.96 }}
                      transition={{ duration: 0.16, ease: "easeOut" }}
                      className="relative bg-[#1B2228]/95 backdrop-blur-md border border-[#40BCF4]/70 shadow-[0_12px_32px_rgba(0,0,0,0.8),0_0_20px_rgba(64,188,244,0.25)] rounded-xl p-1.5 divide-y divide-[#2C3440]"
                    >
                      {/* Gmail */}
                      <button
                        type="button"
                        onClick={handleCopyContactEmail}
                        className="w-full flex items-center justify-between gap-2 px-2.5 py-2 hover:bg-[#242C34] transition-colors cursor-pointer text-left group rounded-lg"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-7 h-7 rounded-lg overflow-hidden bg-white flex items-center justify-center shrink-0 shadow-sm">
                            <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
                              <path fill="#4285F4" d="M2 6.5V18a1.5 1.5 0 0 0 1.5 1.5H6V11l6 4.5L18 11v8.5h2.5A1.5 1.5 0 0 0 22 18V6.5a2 2 0 0 0-3.2-1.6L12 10 5.2 4.9A2 2 0 0 0 2 6.5Z" />
                              <path fill="#EA4335" d="M6 11V5.5L12 10l6-4.5V11l-6 4.5L6 11Z" />
                              <path fill="#34A853" d="M18 11v8.5h2.5A1.5 1.5 0 0 0 22 18V8l-4 3Z" />
                              <path fill="#FBBC05" d="M2 8v10a1.5 1.5 0 0 0 1.5 1.5H6V11L2 8Z" />
                              <path fill="#C5221F" d="M2 6.5V8l4 3V5.5L5.2 4.9A2 2 0 0 0 2 6.5Z" />
                            </svg>
                          </span>
                          <div className="min-w-0">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-[#9AB0C6]">
                              {contactT.contactEmailLabel}
                            </div>
                            <div className="text-[11.5px] font-semibold text-white truncate">
                              {copiedContactEmail ? contactT.contactCopied : CONTACT_CONFIG.email}
                            </div>
                          </div>
                        </div>
                        <span className="shrink-0 text-[#9AB0C6] group-hover:text-white transition-colors">
                          {copiedContactEmail ? (
                            <Check className="w-3.5 h-3.5 text-[#00E054]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </span>
                      </button>

                      {/* X / Twitter */}
                      <a
                        href={CONTACT_CONFIG.socialUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full flex items-center justify-between gap-2 px-2.5 py-2 hover:bg-[#242C34] transition-colors cursor-pointer text-left group rounded-lg"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-7 h-7 rounded-lg overflow-hidden bg-black border border-[#2C3440] flex items-center justify-center shrink-0">
                            <svg viewBox="0 0 24 24" className="w-4 h-4 text-white" fill="currentColor" aria-hidden="true">
                              <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                            </svg>
                          </span>
                          <div className="min-w-0">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-[#9AB0C6]">
                              {contactT.contactSocialLabel}
                            </div>
                            <div className="text-[11.5px] font-semibold text-white truncate">
                              {CONTACT_CONFIG.socialHandle}
                            </div>
                          </div>
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0 text-[#9AB0C6] group-hover:text-white transition-colors" />
                      </a>

                      {/* Arrow caret */}
                      <div className="absolute -top-1.5 right-10 sm:right-auto sm:left-1/2 sm:-translate-x-1/2 w-3 h-3 rotate-45 bg-[#1B2228] border-t border-l border-[#40BCF4]/70 pointer-events-none" />
                    </motion.div>
                  </div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>

        {/* Compatibility Score Banner / Carousel (Slider) */}
        <div
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          className="relative bg-gradient-to-r from-[#1B2228] via-[#242C34] to-[#1B2228] border border-[#2C3440] rounded-2xl px-4 sm:px-14 md:px-18 py-5 pb-10 shadow-2xl min-h-[380px] md:min-h-[242px] flex flex-col justify-center select-none group/banner"
        >
          {/* Subtle Ambient Background Glow */}
          <div className="absolute inset-0 rounded-2xl overflow-hidden pointer-events-none">
            <div
              className={`absolute top-0 right-0 w-80 h-80 rounded-full blur-3xl transition-colors duration-300 ${
                bannerSlide === 0
                  ? "bg-gradient-to-br from-[#00E054]/5 via-[#40BCF4]/5 to-transparent"
                  : bannerSlide === 1
                  ? "bg-gradient-to-br from-[#FF8000]/10 via-[#FF8000]/5 to-transparent"
                  : "bg-gradient-to-br from-[#40BCF4]/10 via-[#40BCF4]/5 to-transparent"
              }`}
            />
          </div>

          {/* 3. KONTROLLER: Gezinme Okları (Desktop side arrows, mobile swipe + bottom mini arrows) */}
          <button
            type="button"
            onClick={() => setBannerSlide((prev) => (prev === 0 ? 2 : ((prev - 1) as 0 | 1 | 2)))}
            className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 z-30 p-2 rounded-full bg-[#14181C]/85 hover:bg-[#2C3440] text-[#9AB0C6] hover:text-white border border-[#2C3440] transition-all shadow-lg cursor-pointer"
            title={d.previousSlide}
            aria-label={d.previousSlide}
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setBannerSlide((prev) => (prev === 2 ? 0 : ((prev + 1) as 0 | 1 | 2)))}
            className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 z-30 p-2 rounded-full bg-[#14181C]/85 hover:bg-[#2C3440] text-[#9AB0C6] hover:text-white border border-[#2C3440] transition-all shadow-lg cursor-pointer"
            title={d.nextSlide}
            aria-label={d.nextSlide}
          >
            <ChevronRight className="w-5 h-5" />
          </button>

          {/* Carousel Slides Container with AnimatePresence (Ortadaki daraltılmış alan) */}
          <div className="w-full max-w-[820px] mx-auto relative z-40 px-2 sm:px-4">
            <AnimatePresence mode="wait" initial={false}>
              {bannerSlide === 0 ? (
                /* 1. SLAYT (MEVCUT SCORE KARTI) */
                <motion.div
                  key="slide-compatibility"
                  initial={{ opacity: 0, x: -16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 16 }}
                  transition={{ duration: 0.28, ease: "easeInOut" }}
                  className="w-full flex flex-col md:flex-row items-center justify-between gap-6"
                >
                  <div className="space-y-2 text-center md:text-left">
                    <span className="text-xs font-bold tracking-widest text-[#9AB0C6] uppercase">
                      {d.compatibilityScore}
                    </span>
                    <div className="flex items-center justify-center md:justify-start space-x-3">
                      <span className="text-5xl md:text-6xl font-black text-white">
                        {result.scoreFormatted || `${result.matchPercentage}%`}
                      </span>
                      {result.matchPercentage === 0 || result.isGenreMatchFallback ? (
                        <span className="bg-[#FF8000]/20 border border-[#FF8000]/40 text-[#FF8000] text-xs font-bold px-3 py-1 rounded-full">
                          {d.parallelPill}
                        </span>
                      ) : (
                        <span className="bg-[#00E054]/20 border border-[#00E054]/40 text-[#00E054] text-xs font-bold px-3 py-1 rounded-full">
                          {d.matchPill}
                        </span>
                      )}
                    </div>
                    <p className="text-[#9AB0C6] text-sm max-w-xl">
                      {d.comparingPrefix ? `${d.comparingPrefix} ` : ""}
                      <span className="text-white font-semibold">{result.user1.displayName}</span>{" "}
                      <span className="text-[#9AB0C6] text-xs font-medium">(@{result.user1.username})</span>{" "}
                      {d.comparingBetween}{" "}
                      <span className="text-white font-semibold">{result.user2.displayName}</span>{" "}
                      <span className="text-[#9AB0C6] text-xs font-medium">(@{result.user2.username})</span>
                      {language === "tr" ? " karşılaştırılıyor." : "."}
                      {result.matchPercentage === 0
                        ? d.comparingSuffixEmpty
                        : d.comparingSuffixCount(result.sharedMovies.length)}
                    </p>
                    {result.isGenreMatchFallback && (
                      <div className="mt-2 inline-flex items-center space-x-1.5 bg-[#FF8000]/15 border border-[#FF8000]/30 text-[#FF8000] text-xs px-3.5 py-1.5 rounded-lg font-medium">
                        <Flame className="w-3.5 h-3.5 text-[#FF8000]" />
                        <span>{d.genreFallbackNotice}</span>
                      </div>
                    )}
                  </div>

                  {/* User Avatars / Icons */}
                  <div className="flex items-center space-x-4 shrink-0">
                    {/* User 1 */}
                    <div className="text-center max-w-[110px] sm:max-w-[120px]">
                      <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-[#1B2228] border-2 border-[#00E054] overflow-hidden flex items-center justify-center font-black text-xl text-[#00E054] shadow-lg mx-auto">
                        <AvatarImage
                          src={result.user1.avatarUrl}
                          alt={result.user1.displayName}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <span className="text-xs text-white font-bold mt-1.5 block truncate max-w-[110px] sm:max-w-[120px]" title={result.user1.displayName}>
                        {result.user1.displayName}
                      </span>
                      <span className="text-[10px] text-[#9AB0C6] font-medium block truncate max-w-[110px] sm:max-w-[120px]">
                        @{result.user1.username}
                      </span>
                    </div>

                    <div className="w-8 h-8 rounded-full bg-[#2C3440] flex items-center justify-center text-[#9AB0C6] font-bold text-xs border border-[#2C3440] shrink-0">
                      VS
                    </div>

                    {/* User 2 */}
                    <div className="text-center max-w-[110px] sm:max-w-[120px]">
                      <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-[#1B2228] border-2 border-[#40BCF4] overflow-hidden flex items-center justify-center font-black text-xl text-[#40BCF4] shadow-lg mx-auto">
                        <AvatarImage
                          src={result.user2.avatarUrl}
                          alt={result.user2.displayName}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <span className="text-xs text-white font-bold mt-1.5 block truncate max-w-[110px] sm:max-w-[120px]" title={result.user2.displayName}>
                        {result.user2.displayName}
                      </span>
                      <span className="text-[10px] text-[#9AB0C6] font-medium block truncate max-w-[110px] sm:max-w-[120px]">
                        @{result.user2.username}
                      </span>
                    </div>
                  </div>
                </motion.div>
              ) : bannerSlide === 1 ? (
                /* 2. SLAYT (RATING GENEROSITY & CRITIC PERSONA) */
                <motion.div
                  key="slide-generosity"
                  initial={{ opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -16 }}
                  transition={{ duration: 0.28, ease: "easeInOut" }}
                  className="w-full flex flex-col justify-between space-y-4"
                >
                  {/* Başlık: RATING GENEROSITY (küçük gri etiket) */}
                  <div className="flex flex-col sm:flex-row items-center sm:items-start justify-between gap-1.5 text-center sm:text-left">
                    <div>
                      <span className="text-xs font-bold tracking-widest text-[#9AB0C6] uppercase block">
                        {d.ratingGenerosity}
                      </span>
                      <p className="text-xs text-[#9AB0C6] mt-0.5">
                        {d.ratingGenerosityDesc}
                      </p>
                    </div>
                    <span className="text-[11px] font-semibold px-3 py-1 rounded-full bg-[#1B2228] border border-[#2C3440] text-[#9AB0C6] shrink-0">
                      {!result.isGenreMatchFallback &&
                      (user1RatedShared.length > 0 || user2RatedShared.length > 0)
                        ? d.synergySharedFilmsPill(result.sharedMovies.length)
                        : d.overallProfileAvgPill}
                    </span>
                  </div>

                  {/* Kıyaslama Alanı: User 1 - Denge Barı - User 2 */}
                  <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-4 sm:gap-6 w-full">
                    {/* User 1 Sol Kanat */}
                    <div className="flex items-center space-x-3 justify-center md:justify-start">
                      <div className="relative shrink-0">
                        <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-[#1B2228] border-2 border-[#00E054] overflow-hidden shadow-lg">
                          <AvatarImage
                            src={result.user1.avatarUrl}
                            alt={result.user1.displayName}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <span className="absolute -bottom-1 -right-1 text-sm bg-[#14181C] rounded-full p-0.5 shadow-md">
                          {persona1.emoji}
                        </span>
                      </div>
                      <div className="text-left space-y-1 min-w-0">
                        <span className="text-xs sm:text-sm font-bold text-white whitespace-nowrap block" title={result.user1.displayName}>
                          {result.user1.displayName}
                        </span>
                        <div className="whitespace-nowrap inline-flex items-center gap-1 text-sm sm:text-base font-black text-[#00E054] leading-tight">
                          {user1DisplayAvg !== null ? (
                            <>
                              <span>{user1DisplayAvg.toFixed(1)}</span>
                              <span className="text-xs sm:text-sm">★</span>
                            </>
                          ) : (
                            <span className="text-[#9AB0C6]">—</span>
                          )}
                        </div>
                        <div>
                          <div className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${persona1.bgColor} ${persona1.borderColor} ${persona1.textColor}`}>
                            <span>{persona1.title}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Orta Progress / Kıyaslama Barı */}
                    <div className="w-full md:w-48 lg:w-52 flex flex-col items-center justify-center space-y-1.5 px-2">
                      <div className="flex justify-between w-full text-[10px] font-bold text-[#9AB0C6]">
                        <span className="text-[#00E054] font-semibold">
                          {hasBothGenerosityAvgs ? `${user1GenerosityPct}%` : "—"}
                        </span>
                        <span className="text-[#9AB0C6] uppercase tracking-wider text-[9px]">{d.ratingBalance}</span>
                        <span className="text-[#40BCF4] font-semibold">
                          {hasBothGenerosityAvgs ? `${user2GenerosityPct}%` : "—"}
                        </span>
                      </div>

                      {/* İki taraflı Bar */}
                      <div className="w-full h-2.5 bg-[#14181C] border border-[#2C3440] rounded-full overflow-hidden flex p-0.5 shadow-inner">
                        {hasBothGenerosityAvgs ? (
                          <>
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${user1GenerosityPct}%` }}
                              transition={{ duration: 0.6, ease: "easeOut" }}
                              className="h-full bg-gradient-to-r from-[#00E054]/70 to-[#00E054] rounded-l-full"
                            />
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${user2GenerosityPct}%` }}
                              transition={{ duration: 0.6, ease: "easeOut" }}
                              className="h-full bg-gradient-to-l from-[#40BCF4]/70 to-[#40BCF4] rounded-r-full"
                            />
                          </>
                        ) : (
                          <div className="w-full h-full bg-[#2C3440]/60 rounded-full" />
                        )}
                      </div>

                      <span className="text-[11px] font-medium text-[#9AB0C6] text-center">
                        {!hasBothGenerosityAvgs
                          ? d.generosityNeedBothRatings
                          : generosityDiff < 0.1
                          ? d.generosityBalanced
                          : user1DisplayAvg > user2DisplayAvg
                          ? d.generosityMore(result.user1.displayName, generosityDiff.toFixed(1))
                          : d.generosityMore(result.user2.displayName, generosityDiff.toFixed(1))}
                      </span>
                    </div>

                    {/* User 2 Sağ Kanat */}
                    <div className="flex items-center space-x-3 justify-center md:justify-end">
                      <div className="text-right space-y-1 min-w-0 order-1 md:order-1">
                        <span className="text-xs sm:text-sm font-bold text-white whitespace-nowrap block" title={result.user2.displayName}>
                          {result.user2.displayName}
                        </span>
                        <div className="flex justify-end">
                          <div className="whitespace-nowrap inline-flex items-center gap-1 text-sm sm:text-base font-black text-[#40BCF4] leading-tight">
                            {user2DisplayAvg !== null ? (
                              <>
                                <span>{user2DisplayAvg.toFixed(1)}</span>
                                <span className="text-xs sm:text-sm">★</span>
                              </>
                            ) : (
                              <span className="text-[#9AB0C6]">—</span>
                            )}
                          </div>
                        </div>
                        <div className="flex justify-end">
                          <div className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${persona2.bgColor} ${persona2.borderColor} ${persona2.textColor}`}>
                            <span>{persona2.title}</span>
                          </div>
                        </div>
                      </div>
                      <div className="relative shrink-0 order-2 md:order-2">
                        <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-[#1B2228] border-2 border-[#40BCF4] overflow-hidden shadow-lg">
                          <AvatarImage
                            src={result.user2.avatarUrl}
                            alt={result.user2.displayName}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <span className="absolute -bottom-1 -right-1 text-sm bg-[#14181C] rounded-full p-0.5 shadow-md">
                          {persona2.emoji}
                        </span>
                      </div>
                    </div>
                  </div>
                </motion.div>
              ) : (
                /* [o1] 3. SLAYT (CINEMA SYNERGY: CAST & CREW) */
                <motion.div
                  key="slide-cinema-synergy"
                  initial={{ opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -16 }}
                  transition={{ duration: 0.28, ease: "easeInOut" }}
                  className="w-full flex flex-col justify-center space-y-1.5"
                >
                  {/* Başlık: CINEMA SYNERGY: CAST & CREW & Sağ Üst Rozet */}
                  <div className="flex flex-col sm:flex-row items-center sm:items-start justify-between gap-1 text-center sm:text-left">
                    <div>
                      <span className="text-[10px] sm:text-[11px] font-bold tracking-widest text-[#9AB0C6] uppercase block">
                        {d.cinemaSynergyTitle}
                      </span>
                      <p className="text-[10px] sm:text-[11px] text-[#9AB0C6] mt-0.5">
                        {d.cinemaSynergyDesc}
                      </p>
                    </div>
                    <span className="text-[10px] sm:text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#1B2228] border border-[#2C3440] text-[#9AB0C6] shrink-0">
                      {cinemaSynergy.totalSharedFilms > 0
                        ? d.synergySharedFilmsPill(cinemaSynergy.totalSharedFilms)
                        : d.synergyNoSharedFilms}
                    </span>
                  </div>

                  {/* İçerik Izgarası (2 Sütunlu Yapı: Yönetmen & Oyuncu) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-3 items-center w-full">
                    {/* Sol Blok: THE UNIFYING DIRECTOR */}
                    {cinemaSynergy.unifyingDirector ? (
                      <UnifyingPersonCard
                        person={cinemaSynergy.unifyingDirector}
                        role="director"
                        sharedMovies={result.sharedMovies}
                      />
                    ) : (
                      <div className="bg-gradient-to-br from-[#40BCF4]/[0.03] via-[#14181C]/95 to-[#14181C] border border-[#2C3440] rounded-xl py-2 px-3.5 sm:py-2.5 sm:px-4 flex flex-col justify-center space-y-1 text-center sm:text-left transition-all shadow-md">
                        <div className="flex items-center justify-center sm:justify-start">
                          <div className="inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full text-[8.5px] sm:text-[9.5px] font-bold bg-[#40BCF4]/10 border border-[#40BCF4]/25 text-[#40BCF4] tracking-wider uppercase">
                            <Clapperboard className="w-3 h-3 shrink-0" />
                            <span>{d.unifyingDirectorBadge}</span>
                          </div>
                        </div>

                        <div className="py-1">
                          <div className="text-xs sm:text-sm font-bold text-[#9AB0C6]">
                            {d.noDirectorYetTitle}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Sağ Blok: THE UNIFYING ACTOR */}
                    {cinemaSynergy.unifyingActor ? (
                      <UnifyingPersonCard
                        person={cinemaSynergy.unifyingActor}
                        role="actor"
                        sharedMovies={result.sharedMovies}
                      />
                    ) : (
                      <div className="bg-gradient-to-br from-[#40BCF4]/[0.03] via-[#14181C]/95 to-[#14181C] border border-[#2C3440] rounded-xl py-2 px-3.5 sm:py-2.5 sm:px-4 flex flex-col justify-center space-y-1 text-center sm:text-left transition-all shadow-md">
                        <div className="flex items-center justify-center sm:justify-start">
                          <div className="inline-flex items-center space-x-1.5 px-2.5 py-0.5 rounded-full text-[8.5px] sm:text-[9.5px] font-bold bg-[#40BCF4]/10 border border-[#40BCF4]/25 text-[#40BCF4] tracking-wider uppercase">
                            <Star className="w-3 h-3 shrink-0" />
                            <span>{d.unifyingActorBadge}</span>
                          </div>
                        </div>

                        <div className="py-1">
                          <div className="text-xs sm:text-sm font-bold text-[#9AB0C6]">
                            {d.noActorYetTitle}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* 3. KONTROLLER: Aktif slaytı belirten 3 adet pagination noktası + mobilde mini oklar */}
          <div className="absolute bottom-2.5 sm:bottom-3 left-1/2 -translate-x-1/2 z-30 flex items-center space-x-2">
            <button
              type="button"
              onClick={() => setBannerSlide((prev) => (prev === 0 ? 2 : ((prev - 1) as 0 | 1 | 2)))}
              aria-label={d.previousSlide}
              className="sm:hidden p-1 text-[#9AB0C6] active:text-white cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setBannerSlide(0)}
              aria-label={d.bannerDot1Aria}
              className={`h-1.5 transition-all rounded-full cursor-pointer ${
                bannerSlide === 0
                  ? "w-6 bg-[#00E054] shadow-[0_0_8px_#00E054]"
                  : "w-1.5 bg-[#9AB0C6]/40 hover:bg-[#00E054]/60"
              }`}
            />
            <button
              type="button"
              onClick={() => setBannerSlide(1)}
              aria-label={d.bannerDot2Aria}
              className={`h-1.5 transition-all rounded-full cursor-pointer ${
                bannerSlide === 1
                  ? "w-6 bg-[#FF8000] shadow-[0_0_8px_#FF8000]"
                  : "w-1.5 bg-[#9AB0C6]/40 hover:bg-[#FF8000]/60"
              }`}
            />
            <button
              type="button"
              onClick={() => setBannerSlide(2)}
              aria-label={d.bannerDot3Aria}
              className={`h-1.5 transition-all rounded-full cursor-pointer ${
                bannerSlide === 2
                  ? "w-6 bg-[#40BCF4] shadow-[0_0_10px_#40BCF4]"
                  : "w-1.5 bg-[#9AB0C6]/40 hover:bg-[#40BCF4]/60"
              }`}
            />
            <button
              type="button"
              onClick={() => setBannerSlide((prev) => (prev === 2 ? 0 : ((prev + 1) as 0 | 1 | 2)))}
              aria-label={d.nextSlide}
              className="sm:hidden p-1 text-[#9AB0C6] active:text-white cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Spotlight Carousel Hero Card (Slide 0: Top Agreed / Parallel, Slide 1: Hot Takes, Slide 2: Watchlist Roulette) */}
        <div
          onTouchStart={handleSpotlightTouchStart}
          onTouchMove={handleSpotlightTouchMove}
          onTouchEnd={handleSpotlightTouchEnd}
          className={`relative bg-gradient-to-r from-[#1B2228] via-[#242C34] to-[#1B2228] border ${
            spotlightSlide === 0
              ? "border-[#00E054]/40"
              : spotlightSlide === 1
              ? "border-[#FF8000]/40"
              : "border-[#40BCF4]/40"
          } rounded-2xl px-4 sm:px-14 md:px-16 py-5 sm:py-7 pb-10 sm:pb-9 shadow-xl overflow-hidden min-h-[416px] sm:min-h-[250px] flex flex-col justify-center select-none group/spotlight transition-colors duration-300`}
        >
          {/* Ambient Background Glow */}
          <div
            className={`absolute top-0 right-0 w-80 h-80 rounded-full blur-3xl pointer-events-none transition-colors duration-300 ${
              spotlightSlide === 0
                ? "bg-[#00E054]/5"
                : spotlightSlide === 1
                ? "bg-[#FF8000]/10"
                : "bg-[#40BCF4]/10"
            }`}
          />

            {/* Gezinme Okları (Desktop side arrows; mobile uses swipe + bottom mini arrows) */}
            <button
              type="button"
              onClick={() => setSpotlightSlide((prev) => (prev === 0 ? 2 : ((prev - 1) as 0 | 1 | 2)))}
              className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 z-30 p-2 rounded-full bg-[#14181C]/85 hover:bg-[#2C3440] text-[#9AB0C6] hover:text-white border border-[#2C3440] transition-all shadow-lg cursor-pointer"
              title={
                spotlightSlide === 0
                  ? d.showRouletteTitle
                  : spotlightSlide === 1
                  ? d.showTopAgreedTitle
                  : d.showHotTakesTitle
              }
              aria-label={d.previousSlide}
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setSpotlightSlide((prev) => (prev === 2 ? 0 : ((prev + 1) as 0 | 1 | 2)))}
              className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 z-30 p-2 rounded-full bg-[#14181C]/85 hover:bg-[#2C3440] text-[#9AB0C6] hover:text-white border border-[#2C3440] transition-all shadow-lg cursor-pointer"
              title={
                spotlightSlide === 0
                  ? d.showHotTakesTitle
                  : spotlightSlide === 1
                  ? d.showRouletteTitle
                  : d.showTopAgreedTitle
              }
              aria-label={d.nextSlide}
            >
              <ChevronRight className="w-5 h-5" />
            </button>

            {/* Carousel Slides Container with AnimatePresence */}
            <div className="w-full relative z-10">
              <AnimatePresence mode="wait" initial={false}>
                {spotlightSlide === 0 ? (
                  result.topMatch ? (
                    /* 1. SLAYT (TOP AGREED / MUTUAL FAVORITES) */
                    <motion.div
                      key="spotlight-top-agreed"
                      initial={{ opacity: 0, x: -16 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 16 }}
                      transition={{ duration: 0.28, ease: "easeInOut" }}
                      className="w-full flex flex-col sm:flex-row items-center space-y-4 sm:space-y-0 sm:space-x-8"
                    >
                    {/* Posters: Fixed arrow-spacer + deck slot so text column X never shifts */}
                    {isTied ? (
                      <div className="flex items-center shrink-0 space-x-3 sm:space-x-2">
                        {/* Left Arrow Slot (Always reserved width) */}
                        {totalTied > 3 ? (
                          <button
                            type="button"
                            onClick={() => setDeckPageIndex((prev) => Math.max(0, prev - 1))}
                            disabled={safePageIndex === 0}
                            title={d.previousFilmsTitle}
                            className="w-7 h-7 flex items-center justify-center rounded-full bg-[#2c3440]/80 hover:bg-[#445566] text-white transition-all shadow-md disabled:opacity-30 disabled:pointer-events-none cursor-pointer z-30 shrink-0"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                        ) : (
                          <div className="hidden sm:block sm:w-7 sm:h-7 shrink-0" aria-hidden="true" />
                        )}

                        {/* Stacked Cards Deck (Fixed width box so paging never shifts arrows or text) */}
                        <div className="relative flex items-center justify-center w-[208px] sm:w-[244px] h-[150px] sm:h-[176px] shrink-0 group/deck">
                          <AnimatePresence mode="wait">
                            <motion.div
                              key={safePageIndex}
                              initial={{ opacity: 0, x: 12 }}
                              animate={{ opacity: 1, x: 0 }}
                              exit={{ opacity: 0, x: -12 }}
                              transition={{ duration: 0.25 }}
                              className={`flex items-center ${currentDeck.length > 1 ? "-space-x-12 sm:-space-x-14 pr-2 sm:pr-4" : ""}`}
                            >
                              {currentDeck.map((movie, idx) => {
                                let baseStyle = currentDeck.length === 1 ? "rotate-0 z-10" : "-rotate-6 -translate-y-1 z-10";
                                let hoverStyle = currentDeck.length === 1 ? "" : "group-hover/deck:-translate-x-3 group-hover/deck:-rotate-12";
                                if (idx === 1) {
                                  baseStyle = "rotate-6 translate-x-2 sm:translate-x-3 z-20";
                                  hoverStyle = "group-hover/deck:translate-x-5 group-hover/deck:rotate-6";
                                } else if (idx === 2) {
                                  baseStyle = "rotate-12 translate-x-4 sm:translate-x-6 z-30";
                                  hoverStyle = "group-hover/deck:translate-x-12 group-hover/deck:rotate-12";
                                }

                                return (
                                  <a
                                    key={movie.slug || movie.filmTitle + idx}
                                    href={getLetterboxdUrl(movie)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title={d.filmOnLetterboxdWithYear(movie.filmTitle, movie.filmYear)}
                                    className={`w-[84px] h-[126px] sm:w-28 sm:h-40 shrink-0 rounded-xl overflow-hidden bg-[#14181C] border-2 border-[#14181c] shadow-2xl transition-all duration-300 ease-out cursor-pointer ${baseStyle} ${hoverStyle} hover:!rotate-0 hover:!scale-105 hover:!z-50 hover:border-[#00E054]`}
                                  >
                                    <PosterImage
                                      src={movie.posterUrl}
                                      alt={movie.filmTitle}
                                      className="w-full h-full object-cover"
                                    />
                                  </a>
                                );
                              })}
                            </motion.div>
                          </AnimatePresence>
                        </div>

                        {/* Right Arrow Slot (Always reserved width) */}
                        {totalTied > 3 ? (
                          <button
                            type="button"
                            onClick={() => setDeckPageIndex((prev) => Math.min(maxDeckPage, prev + 1))}
                            disabled={safePageIndex >= maxDeckPage}
                            title={d.nextFilmsTitle}
                            className="w-7 h-7 flex items-center justify-center rounded-full bg-[#2c3440]/80 hover:bg-[#445566] text-white transition-all shadow-md disabled:opacity-30 disabled:pointer-events-none cursor-pointer z-30 shrink-0"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        ) : (
                          <div className="hidden sm:block sm:w-7 sm:h-7 shrink-0" aria-hidden="true" />
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center shrink-0 space-x-1 sm:space-x-2">
                        <div className="hidden sm:block sm:w-7 sm:h-7 shrink-0" aria-hidden="true" />
                        <div className="flex items-center justify-center w-[192px] sm:w-[244px] h-[160px] sm:h-[176px] shrink-0">
                          <a
                            href={getLetterboxdUrl(result.topMatch)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-24 h-36 sm:w-28 sm:h-40 shrink-0 rounded-xl overflow-hidden bg-[#14181C] border-2 border-[#00E054]/60 shadow-2xl relative block hover:scale-105 transition-transform duration-300"
                          >
                            <PosterImage
                              src={result.topMatch.posterUrl}
                              alt={result.topMatch.filmTitle}
                              className="w-full h-full object-cover"
                            />
                          </a>
                        </div>
                        <div className="hidden sm:block sm:w-7 sm:h-7 shrink-0" aria-hidden="true" />
                      </div>
                    )}

                    {/* Hero Movie Details - Fixed vertical & horizontal structure across deck pages */}
                    <div className="flex-1 text-center sm:text-left min-w-0 w-full">
                      {isTied ? (
                        <div className="sm:min-h-[168px] flex flex-col justify-between py-1 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                            <span className="bg-[#00E054] text-black text-[10px] sm:text-xs font-black tracking-widest uppercase px-3 py-1 rounded-full flex items-center space-x-1.5 shadow-sm shrink-0">
                              <Award className="w-3.5 h-3.5 fill-black" />
                              <span>{d.tiedTopAgreedBadge}</span>
                            </span>
                            <span className="text-xs sm:text-sm text-[#9AB0C6] font-medium">
                              {totalTied > 3
                                ? d.showingRangeOfFilms(startTiedNum, endTiedNum, totalTied)
                                : d.filmsCountParen(totalTied)}
                            </span>
                          </div>

                          <div className="flex-1 flex flex-col items-center sm:items-start justify-start space-y-1.5 py-0.5">
                            {currentDeck.map((movie, idx) => (
                              <div
                                key={movie.slug || movie.filmTitle + idx}
                                className="flex items-start space-x-2.5 text-base sm:text-lg md:text-xl font-bold text-white leading-snug"
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-[#00E054] select-none mt-[0.52em] shrink-0" />
                                <a
                                  href={getLetterboxdUrl(movie)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="hover:text-[#00E054] transition-colors group/item inline leading-snug break-words"
                                >
                                  <span className="break-words">{movie.filmTitle}</span>
                                  <ExternalLink className="w-3.5 h-3.5 text-[#9AB0C6] group-hover/item:text-[#00E054] opacity-0 group-hover/item:opacity-100 transition-all inline-block ml-1 -translate-y-0.5 shrink-0" />
                                </a>
                              </div>
                            ))}
                          </div>

                          <p className="text-xs text-[#9AB0C6]/80 italic">
                            {d.hoverDeckHint}
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                            <span className="bg-[#00E054] text-black text-[10px] sm:text-xs font-black tracking-widest uppercase px-3 py-1 rounded-full flex items-center space-x-1.5 shadow-sm shrink-0">
                              <Award className="w-3.5 h-3.5 fill-black" />
                              <span>{d.singleTopAgreedBadge}</span>
                            </span>
                            <span className="text-xs sm:text-sm text-[#9AB0C6] font-medium">
                              {d.singleFilmParen}
                            </span>
                          </div>

                          <div className="flex items-start justify-center sm:justify-start space-x-2.5 text-xl sm:text-2xl font-bold text-white leading-snug">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#00E054] select-none mt-[0.5em] shrink-0" />
                            <a
                              href={getLetterboxdUrl(result.topMatch)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="hover:text-[#00E054] transition-colors group/item inline leading-snug break-words"
                            >
                              <span className="break-words">{result.topMatch.filmTitle}</span>
                              <ExternalLink className="w-4 h-4 text-[#9AB0C6] group-hover/item:text-[#00E054] opacity-0 group-hover/item:opacity-100 transition-all inline-block ml-1.5 -translate-y-0.5 shrink-0" />
                            </a>
                          </div>

                          <p className="text-xs text-[#9AB0C6]/80 italic">
                            {d.hoverDeckHint}
                          </p>
                        </div>
                      )}
                    </div>
                  </motion.div>
                  ) : (
                    <motion.div
                      key="spotlight-parallel-universes"
                      initial={{ opacity: 0, x: -16 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 16 }}
                      transition={{ duration: 0.28, ease: "easeInOut" }}
                      className="flex flex-col sm:flex-row items-center space-y-4 sm:space-y-0 sm:space-x-6 text-center sm:text-left py-2"
                    >
                      <div className="w-20 h-20 shrink-0 rounded-2xl bg-[#14181C] border border-[#00E054]/50 flex items-center justify-center text-4xl shadow-xl">
                        ☯️
                      </div>

                      <div className="flex-1 space-y-2">
                        <div className="flex items-center justify-center sm:justify-start space-x-2">
                          <span className="bg-[#00E054] text-black text-[10px] font-black tracking-widest uppercase px-2.5 py-0.5 rounded-full">
                            {d.parallelBannerBadge}
                          </span>
                        </div>

                        <h3 className="text-xl sm:text-2xl font-black text-white">
                          {d.parallelBannerTitle}
                        </h3>

                        <p className="text-xs sm:text-sm text-[#9AB0C6] max-w-xl">
                          {d.parallelBannerBeforeU1}{" "}
                          <span className="text-[#00E054] font-semibold">{result.user1.displayName}</span>{" "}
                          {d.parallelBannerBetweenUsers}{" "}
                          <span className="text-[#40BCF4] font-semibold">{result.user2.displayName}</span>
                          {d.parallelBannerAfterU2}
                        </p>
                      </div>
                    </motion.div>
                  )
                ) : spotlightSlide === 1 ? (
                  /* 2. SLAYT (HOT TAKES / BIGGEST DISAGREEMENTS) */
                  <motion.div
                    key="spotlight-hot-takes"
                    initial={{ opacity: 0, x: 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -16 }}
                    transition={{ duration: 0.28, ease: "easeInOut" }}
                    className="w-full flex flex-col sm:flex-row items-center space-y-4 sm:space-y-0 sm:space-x-8"
                  >
                    {hotTakesTiedCandidates.length > 0 ? (
                      <>
                        {/* Posters: Fixed arrow-spacer + deck slot so text column X never shifts */}
                        {isHotTakesTied ? (
                          <div className="flex items-center shrink-0 space-x-3 sm:space-x-2">
                            {/* Left Arrow Slot (Always reserved width) */}
                            {totalHotTakesTied > 3 ? (
                              <button
                                type="button"
                                onClick={() => setHotTakesDeckPageIndex((prev) => Math.max(0, prev - 1))}
                                disabled={safeHotTakesPageIndex === 0}
                                title={d.previousFilmsTitle}
                                className="w-7 h-7 flex items-center justify-center rounded-full bg-[#2c3440]/80 hover:bg-[#445566] text-white transition-all shadow-md disabled:opacity-30 disabled:pointer-events-none cursor-pointer z-30 shrink-0"
                              >
                                <ChevronLeft className="w-4 h-4" />
                              </button>
                            ) : (
                              <div className="hidden sm:block sm:w-7 sm:h-7 shrink-0" aria-hidden="true" />
                            )}

                            {/* Stacked Cards Deck (Fixed width box so paging never shifts arrows or text) */}
                            <div className="relative flex items-center justify-center w-[208px] sm:w-[244px] h-[150px] sm:h-[176px] shrink-0 group/deck">
                              <AnimatePresence mode="wait">
                                <motion.div
                                  key={safeHotTakesPageIndex}
                                  initial={{ opacity: 0, x: 12 }}
                                  animate={{ opacity: 1, x: 0 }}
                                  exit={{ opacity: 0, x: -12 }}
                                  transition={{ duration: 0.25 }}
                                  className={`flex items-center ${currentHotTakesDeck.length > 1 ? "-space-x-12 sm:-space-x-14 pr-2 sm:pr-4" : ""}`}
                                >
                                  {currentHotTakesDeck.map((movie, idx) => {
                                    let baseStyle = currentHotTakesDeck.length === 1 ? "rotate-0 z-10" : "-rotate-6 -translate-y-1 z-10";
                                    let hoverStyle = currentHotTakesDeck.length === 1 ? "" : "group-hover/deck:-translate-x-3 group-hover/deck:-rotate-12";
                                    if (idx === 1) {
                                      baseStyle = "rotate-6 translate-x-2 sm:translate-x-3 z-20";
                                      hoverStyle = "group-hover/deck:translate-x-5 group-hover/deck:rotate-6";
                                    } else if (idx === 2) {
                                      baseStyle = "rotate-12 translate-x-4 sm:translate-x-6 z-30";
                                      hoverStyle = "group-hover/deck:translate-x-12 group-hover/deck:rotate-12";
                                    }

                                    return (
                                      <a
                                        key={movie.slug || movie.filmTitle + idx}
                                        href={getLetterboxdUrl(movie)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        title={d.filmOnLetterboxdWithYear(movie.filmTitle, movie.filmYear)}
                                        className={`w-[84px] h-[126px] sm:w-28 sm:h-40 shrink-0 rounded-xl overflow-hidden bg-[#14181C] border-2 border-[#14181c] shadow-2xl transition-all duration-300 ease-out cursor-pointer ${baseStyle} ${hoverStyle} hover:!rotate-0 hover:!scale-105 hover:!z-50 hover:border-[#FF8000]`}
                                      >
                                        <PosterImage
                                          src={movie.posterUrl}
                                          alt={movie.filmTitle}
                                          className="w-full h-full object-cover"
                                        />
                                      </a>
                                    );
                                  })}
                                </motion.div>
                              </AnimatePresence>
                            </div>

                            {/* Right Arrow Slot (Always reserved width) */}
                            {totalHotTakesTied > 3 ? (
                              <button
                                type="button"
                                onClick={() => setHotTakesDeckPageIndex((prev) => Math.min(maxHotTakesDeckPage, prev + 1))}
                                disabled={safeHotTakesPageIndex >= maxHotTakesDeckPage}
                                title={d.nextFilmsTitle}
                                className="w-7 h-7 flex items-center justify-center rounded-full bg-[#2c3440]/80 hover:bg-[#445566] text-white transition-all shadow-md disabled:opacity-30 disabled:pointer-events-none cursor-pointer z-30 shrink-0"
                              >
                                <ChevronRight className="w-4 h-4" />
                              </button>
                            ) : (
                              <div className="hidden sm:block sm:w-7 sm:h-7 shrink-0" aria-hidden="true" />
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center shrink-0 space-x-1 sm:space-x-2">
                            <div className="hidden sm:block sm:w-7 sm:h-7 shrink-0" aria-hidden="true" />
                            <div className="flex items-center justify-center w-[192px] sm:w-[244px] h-[160px] sm:h-[176px] shrink-0">
                              <a
                                href={getLetterboxdUrl(currentHotTakesDeck[0])}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="w-24 h-36 sm:w-28 sm:h-40 shrink-0 rounded-xl overflow-hidden bg-[#14181C] border-2 border-[#FF8000]/60 shadow-2xl relative block hover:scale-105 transition-transform duration-300"
                              >
                                <PosterImage
                                  src={currentHotTakesDeck[0]?.posterUrl}
                                  alt={currentHotTakesDeck[0]?.filmTitle}
                                  className="w-full h-full object-cover"
                                />
                              </a>
                            </div>
                            <div className="hidden sm:block sm:w-7 sm:h-7 shrink-0" aria-hidden="true" />
                          </div>
                        )}

                        {/* Hot Takes Movie Details */}
                        <div className="flex-1 text-center sm:text-left min-w-0 w-full">
                          {isHotTakesTied ? (
                            <div className="sm:min-h-[168px] flex flex-col justify-between py-1 space-y-2.5">
                              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                                <span className="bg-[#FF8000] text-black text-[10px] sm:text-xs font-black tracking-widest uppercase px-3 py-1 rounded-full flex items-center space-x-1.5 shadow-sm shrink-0">
                                  <Flame className="w-3.5 h-3.5 fill-black" />
                                  <span>{d.tiedHotTakesBadge}</span>
                                </span>
                                <span className="text-xs sm:text-sm text-[#9AB0C6] font-medium">
                                  {totalHotTakesTied > 3
                                    ? d.showingRangeOfFilms(startHotTakesTiedNum, endHotTakesTiedNum, totalHotTakesTied)
                                    : d.filmsCountParen(totalHotTakesTied)}
                                </span>
                              </div>

                              <div className="flex-1 flex flex-col items-center sm:items-start justify-start space-y-1.5 py-0.5">
                                {currentHotTakesDeck.map((movie, idx) => (
                                  <div
                                    key={movie.slug || movie.filmTitle + idx}
                                    className="flex items-start space-x-2.5 text-base sm:text-lg md:text-xl font-bold text-white leading-snug"
                                  >
                                    <span className="w-1.5 h-1.5 rounded-full bg-[#FF8000] select-none mt-[0.52em] shrink-0" />
                                    <a
                                      href={getLetterboxdUrl(movie)}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="hover:text-[#FF8000] transition-colors group/item inline leading-snug break-words"
                                    >
                                      <span className="break-words">{movie.filmTitle}</span>
                                      <ExternalLink className="w-3.5 h-3.5 text-[#9AB0C6] group-hover/item:text-[#FF8000] opacity-0 group-hover/item:opacity-100 transition-all inline-block ml-1 -translate-y-0.5 shrink-0" />
                                    </a>
                                  </div>
                                ))}
                              </div>

                              <p className="text-xs text-[#9AB0C6]/80 italic">
                                {d.hoverDeckHint}
                              </p>
                            </div>
                          ) : (
                            <div className="space-y-3">
                              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                                <span className="bg-[#FF8000] text-black text-[10px] sm:text-xs font-black tracking-widest uppercase px-3 py-1 rounded-full flex items-center space-x-1.5 shadow-sm shrink-0">
                                  <Flame className="w-3.5 h-3.5 fill-black" />
                                  <span>{d.singleHotTakeBadge}</span>
                                </span>
                                <span className="text-xs sm:text-sm text-[#9AB0C6] font-medium">
                                  {d.singleFilmParen}
                                </span>
                              </div>

                              <div className="flex items-start justify-center sm:justify-start space-x-2.5 text-xl sm:text-2xl font-bold text-white leading-snug">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#FF8000] select-none mt-[0.5em] shrink-0" />
                                <a
                                  href={getLetterboxdUrl(currentHotTakesDeck[0])}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="hover:text-[#FF8000] transition-colors group/item inline leading-snug break-words"
                                >
                                  <span className="break-words">{currentHotTakesDeck[0]?.filmTitle}</span>
                                  <ExternalLink className="w-4 h-4 text-[#9AB0C6] group-hover/item:text-[#FF8000] opacity-0 group-hover/item:opacity-100 transition-all inline-block ml-1.5 -translate-y-0.5 shrink-0" />
                                </a>
                              </div>

                              <p className="text-xs text-[#9AB0C6]/80 italic">
                                {d.hoverDeckHint}
                              </p>
                            </div>
                          )}
                        </div>
                      </>
                    ) : (
                      /* Fallback when no rating disagreement exists */
                      <div className="flex flex-col sm:flex-row items-center space-y-4 sm:space-y-0 sm:space-x-6 text-center sm:text-left py-2">
                        <div className="w-20 h-20 shrink-0 rounded-2xl bg-[#14181C] border border-[#FF8000]/50 flex items-center justify-center text-4xl shadow-xl">
                          🤝
                        </div>
                        <div className="space-y-2">
                          <div className="flex items-center justify-center sm:justify-start space-x-2">
                            <span className="bg-[#FF8000] text-black text-[10px] font-black tracking-widest uppercase px-2.5 py-0.5 rounded-full">
                              {d.noHotTakesBadge}
                            </span>
                          </div>
                          <h3 className="text-xl sm:text-2xl font-bold text-white">
                            {d.noHotTakesTitle}
                          </h3>
                          <p className="text-xs sm:text-sm text-[#9AB0C6]">
                            {d.noHotTakesDesc(result.user1.displayName, result.user2.displayName)}
                          </p>
                        </div>
                      </div>
                    )}
                  </motion.div>
                ) : (
                  /* 3. SLAYT (WATCHLIST ROULETTE - 60° DÖNEN SADE ALTIPATLAR ŞARJÖRÜ) */
                  <motion.div
                    key="spotlight-watchlist-roulette"
                    initial={{ opacity: 0, x: 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -16 }}
                    transition={{ duration: 0.28, ease: "easeInOut" }}
                    className="w-full flex flex-row flex-wrap sm:flex-nowrap items-center justify-center sm:justify-between gap-x-6 gap-y-3 sm:gap-y-0 sm:space-x-6"
                  >
                    {isLoadingWatchlist && !currentRouletteMovie ? (
                      <div className="w-full py-8 flex flex-col items-center justify-center space-y-2">
                        <RefreshCw className="w-6 h-6 text-[#40BCF4] animate-spin" />
                        <p className="text-xs text-[#9AB0C6]">{d.loadingWatchlist}</p>
                      </div>
                    ) : currentRouletteMovie ? (
                      <>
                        {/* 6 Afişin Önceden Yüklenmesi (Preload Images) */}
                        <div className="hidden pointer-events-none" aria-hidden="true">
                          {rouletteRecommendations.map((m) => (
                            <img
                              key={`preload-${m.slug || m.filmTitle}`}
                              src={m.posterUrl}
                              alt=""
                              loading="eager"
                            />
                          ))}
                        </div>

                        {/* Sol: Film Afişi veya Başlangıç Hazır Kartı */}
                        <div className="relative shrink-0 order-1">
                          <AnimatePresence mode="wait">
                            {hasFired ? (
                              <motion.a
                                key={currentRouletteMovie.slug || currentRouletteMovie.filmTitle}
                                href={currentRouletteMovie.letterboxdUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={d.filmOnLetterboxdWithYear(
                                  currentRouletteMovie.filmTitle,
                                  currentRouletteMovie.filmYear
                                )}
                                initial={{ opacity: 0, scale: 0.94, y: 4 }}
                                animate={{ opacity: 1, scale: 1, y: 0 }}
                                exit={{ opacity: 0, scale: 0.94, y: -4 }}
                                transition={{ duration: 0.22 }}
                                className="w-24 h-36 sm:w-28 sm:h-40 shrink-0 rounded-xl overflow-hidden bg-[#14181C] border-2 border-[#40BCF4] shadow-[0_0_25px_rgba(64,188,244,0.35)] relative block hover:scale-105 transition-transform duration-300 cursor-pointer group/poster"
                              >
                                <PosterImage
                                  src={currentRouletteMovie.posterUrl}
                                  alt={currentRouletteMovie.filmTitle}
                                  className="w-full h-full object-cover group-hover/poster:brightness-110 transition-all"
                                />
                                <div className="absolute top-1.5 left-1.5 bg-[#14181C]/90 border border-[#40BCF4]/60 px-1.5 py-0.5 rounded text-[9px] font-black text-[#40BCF4] shadow">
                                  #{activeMovieIndex + 1}
                                </div>
                              </motion.a>
                            ) : (
                              <motion.div
                                key="roulette-ready-card"
                                initial={{ opacity: 0, scale: 0.94 }}
                                animate={{ opacity: 1, scale: 1 }}
                                exit={{ opacity: 0, scale: 0.94 }}
                                transition={{ duration: 0.22 }}
                                className="w-24 h-36 sm:w-28 sm:h-40 shrink-0 rounded-xl overflow-hidden bg-[#14181C] border-2 border-dashed border-[#40BCF4]/60 shadow-[0_0_20px_rgba(64,188,244,0.2)] flex flex-col items-center justify-center p-2.5 text-center relative select-none"
                              >
                                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#40BCF4]/10 border border-[#40BCF4]/40 flex items-center justify-center mb-1.5 shadow-[0_0_12px_rgba(64,188,244,0.25)]">
                                  <Crosshair className="w-5 h-5 sm:w-6 sm:h-6 text-[#40BCF4] animate-pulse" />
                                </div>
                                <span className="text-[10px] font-black text-white uppercase tracking-wider">
                                  {d.rouletteRoundsCount(bulletsTotal)}
                                </span>
                                <span className="text-[8.5px] text-[#40BCF4] font-bold tracking-widest mt-0.5 uppercase">
                                  {d.rouletteRoundsLoaded}
                                </span>
                                <div className="absolute top-1.5 left-1.5 bg-[#14181C]/90 border border-[#40BCF4]/50 px-1.5 py-0.5 rounded text-[8px] font-black text-[#40BCF4]">
                                  {bulletsTotal === 1 ? "#1" : `#1-${bulletsTotal}`}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>

                        {/* Orta: Film Bilgileri ve Öneri Nedeni veya Başlangıç Yönergesi */}
                        <div className="order-3 sm:order-2 w-full sm:w-auto sm:flex-1 text-center sm:text-left space-y-2 sm:space-y-2.5 min-w-0">
                          {/* Üst Rozet & Sadece Kurşun Sayacı */}
                          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                            <span className="bg-[#40BCF4] text-black text-[10px] sm:text-xs font-black tracking-widest uppercase px-3 py-1 rounded-full flex items-center space-x-1.5 shadow-sm shrink-0">
                              <Crosshair className="w-3.5 h-3.5 fill-black" />
                              <span>{d.rouletteBadge}</span>
                            </span>
                            <span className="text-xs sm:text-sm text-[#9AB0C6] font-medium">
                              {bulletsRemaining > 0
                                ? d.bulletsLeftParen(bulletsRemaining)
                                : d.allBulletsSpentParen(bulletsTotal)}
                            </span>
                          </div>

                          {/* Film Başlığı & Yılı veya Başlangıç Metni */}
                          <AnimatePresence mode="wait">
                            {hasFired ? (
                              <motion.div
                                key={currentRouletteMovie.slug || currentRouletteMovie.filmTitle}
                                initial={{ opacity: 0, y: 6 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -6 }}
                                transition={{ duration: 0.2 }}
                                className="space-y-1.5"
                              >
                                <div className="flex items-start justify-center sm:justify-start space-x-2 text-xl sm:text-2xl font-bold text-white leading-tight">
                                  <span className="text-[#40BCF4] text-lg leading-none select-none mt-1 shrink-0">•</span>
                                  <a
                                    href={currentRouletteMovie.letterboxdUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="hover:text-[#40BCF4] transition-colors group/item inline leading-snug break-words"
                                  >
                                    <span className="break-words">{currentRouletteMovie.filmTitle}</span>
                                    <ExternalLink className="w-4 h-4 text-[#9AB0C6] group-hover/item:text-[#40BCF4] opacity-0 group-hover/item:opacity-100 transition-all inline-block ml-1.5 -translate-y-0.5 shrink-0" />
                                  </a>
                                </div>

                                {/* Öneri Detayı: Önce Ortak Filmler (isMutual), Yoksa Bireysel Watchlist */}
                                {currentRouletteMovie.isMutual ? (
                                  <div className="inline-flex items-center space-x-2 bg-[#14181C] border border-[#00E054]/50 px-3 py-1.5 rounded-lg text-xs shadow-[0_0_15px_rgba(0,224,84,0.15)]">
                                    <div className="flex -space-x-1.5 shrink-0">
                                      {result.user1.avatarUrl && (
                                        <AvatarImage
                                          src={result.user1.avatarUrl}
                                          alt={result.user1.displayName}
                                          className="w-4 h-4 rounded-full object-cover border border-[#00E054]"
                                        />
                                      )}
                                      {result.user2.avatarUrl && (
                                        <AvatarImage
                                          src={result.user2.avatarUrl}
                                          alt={result.user2.displayName}
                                          className="w-4 h-4 rounded-full object-cover border border-[#00E054]"
                                        />
                                      )}
                                    </div>
                                    <span className="text-white font-bold">
                                      {d.inBothWatchlists}
                                    </span>
                                  </div>
                                ) : (
                                  <div className="inline-flex items-center space-x-2 bg-[#14181C] border border-[#2C3440] px-3 py-1.5 rounded-lg text-xs">
                                    {currentRouletteMovie.fromUserAvatar && (
                                      <AvatarImage
                                        src={currentRouletteMovie.fromUserAvatar}
                                        alt={currentRouletteMovie.fromUser || "User"}
                                        className="w-4 h-4 rounded-full object-cover shrink-0"
                                      />
                                    )}
                                    <span className="text-[#9AB0C6]">
                                      {d.fromWatchlistPrefix}{" "}
                                      <a
                                        href={`https://letterboxd.com/${encodeURIComponent(
                                          currentRouletteMovie.fromUser || ""
                                        )}/watchlist/`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-white font-bold hover:text-[#40BCF4] transition-colors underline decoration-[#40BCF4]/40"
                                      >
                                        {d.userWatchlistLink(
                                          currentRouletteMovie.fromUserDisplayName ||
                                            currentRouletteMovie.fromUser ||
                                            ""
                                        )}
                                      </a>
                                    </span>
                                  </div>
                                )}
                              </motion.div>
                            ) : (
                              <motion.div
                                key="roulette-instruction-intro"
                                initial={{ opacity: 0, y: 6 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -6 }}
                                transition={{ duration: 0.2 }}
                                className="space-y-1"
                              >
                                <div className="text-xl sm:text-2xl font-bold text-white leading-tight">
                                  {d.rouletteReadyTitle}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>

                          <p className="text-xs text-[#9AB0C6]/80 italic">
                            {bulletsRemaining > 0
                              ? d.rouletteFireHint
                              : d.rouletteEmptyHint(bulletsTotal)}
                          </p>
                        </div>

                        {/* Sağ: Sade Tasarımlı Altıpatlar Şarjörü (Ateş Efekti & Geri Tepme) */}
                        <div className="order-2 sm:order-3 flex flex-col items-center justify-center shrink-0 space-y-1.5 ml-0 sm:ml-2 relative">
                          {/* Tetik / Ateş Patlaması Efekti (Mavi Işık / Electric Blue Flash) */}
                          <div className="relative flex items-center justify-center">
                            <div className={`w-1.5 h-1.5 rounded-full transition-all ${
                              isFiring 
                                ? "bg-white shadow-[0_0_16px_#40BCF4,0_0_25px_#38BDF8]" 
                                : "bg-[#40BCF4] shadow-[0_0_8px_#40BCF4]"
                            }`} />
                            <AnimatePresence>
                              {isFiring && (
                                <motion.div
                                  initial={{ scale: 0.2, opacity: 1 }}
                                  animate={{ scale: [0.3, 2.5, 0], opacity: [1, 0.95, 0], y: -10 }}
                                  exit={{ opacity: 0 }}
                                  transition={{ duration: 0.32, ease: "easeOut" }}
                                  className="absolute -top-3 w-14 h-14 pointer-events-none z-30 flex items-center justify-center"
                                >
                                  {/* Mavi Parlama Çemberi (Blue Muzzle Flash) */}
                                  <div className="w-8 h-8 rounded-full bg-gradient-to-t from-[#0284C7] via-[#40BCF4] to-white blur-[2px] shadow-[0_0_32px_#40BCF4,0_0_16px_#38BDF8]" />
                                  {/* Mavi / Beyaz Ateş Kıvılcımları */}
                                  <motion.div
                                    initial={{ y: 0, opacity: 1 }}
                                    animate={{ y: -20, opacity: 0 }}
                                    transition={{ duration: 0.25 }}
                                    className="absolute w-2 h-2 rounded-full bg-white shadow-[0_0_12px_#FFFFFF,0_0_18px_#40BCF4]"
                                  />
                                  <motion.div
                                    initial={{ x: -2, y: 0, opacity: 1 }}
                                    animate={{ x: -14, y: -14, opacity: 0 }}
                                    transition={{ duration: 0.24 }}
                                    className="absolute w-1.5 h-1.5 rounded-full bg-[#38BDF8] shadow-[0_0_8px_#38BDF8]"
                                  />
                                  <motion.div
                                    initial={{ x: 2, y: 0, opacity: 1 }}
                                    animate={{ x: 14, y: -14, opacity: 0 }}
                                    transition={{ duration: 0.24 }}
                                    className="absolute w-1.5 h-1.5 rounded-full bg-[#40BCF4] shadow-[0_0_8px_#40BCF4]"
                                  />
                                  <motion.div
                                    initial={{ x: -1, y: 0, opacity: 1 }}
                                    animate={{ x: -7, y: -18, opacity: 0 }}
                                    transition={{ duration: 0.22 }}
                                    className="absolute w-1 h-1 rounded-full bg-[#9DE4FF] shadow-[0_0_6px_#9DE4FF]"
                                  />
                                  <motion.div
                                    initial={{ x: 1, y: 0, opacity: 1 }}
                                    animate={{ x: 7, y: -18, opacity: 0 }}
                                    transition={{ duration: 0.22 }}
                                    className="absolute w-1 h-1 rounded-full bg-white shadow-[0_0_6px_#FFFFFF]"
                                  />
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>

                          {/* Dönen Minimalist Şarjör Butonu (Geri Tepme ile) */}
                          <motion.button
                            type="button"
                            onClick={handleSpinCylinder}
                            disabled={bulletsRemaining === 0}
                            animate={
                              isFiring
                                ? {
                                    y: [-5, 2, -1, 0],
                                    x: [0, -1.5, 1.5, 0],
                                    scale: [1, 1.08, 0.96, 1],
                                  }
                                : { y: 0, x: 0, scale: 1 }
                            }
                            transition={{ duration: 0.32, ease: "easeOut" }}
                            whileHover={bulletsRemaining > 0 ? { scale: 1.06 } : undefined}
                            whileTap={bulletsRemaining > 0 ? { scale: 0.94 } : undefined}
                            title={bulletsRemaining > 0 ? d.rouletteButtonActiveTitle : d.rouletteButtonEmptyTitle(bulletsTotal)}
                            aria-label={d.rouletteButtonAria}
                            className={`relative p-1 rounded-full bg-[#14181C] border shadow-[0_4px_16px_rgba(0,0,0,0.6)] transition-all focus:outline-none ${
                              bulletsRemaining === 0
                                ? "border-[#2C3440] opacity-50 cursor-default"
                                : isFiring
                                ? "border-[#40BCF4] shadow-[0_0_26px_rgba(64,188,244,0.7)] cursor-pointer"
                                : "border-[#2C3440] hover:border-[#40BCF4]/60 cursor-pointer"
                            }`}
                          >
                            <motion.svg
                              animate={{ rotate: cylinderAngle }}
                              transition={{ type: "spring", stiffness: 220, damping: 20 }}
                              width="82"
                              height="82"
                              viewBox="-40 -40 80 80"
                              className="block"
                            >
                              {/* Sade Dış Silindir */}
                              <circle cx="0" cy="0" r="38" fill="#12161A" stroke="#252D37" strokeWidth="1.5" />
                              <circle cx="0" cy="0" r="33" fill="none" stroke="#1A2027" strokeWidth="1" strokeDasharray="2 3" />

                              {/* 6 Daire Kovan / Yuva */}
                              {[0, 1, 2, 3, 4, 5].map((k) => {
                                const angleDeg = -90 - k * 60;
                                const rad = (angleDeg * Math.PI) / 180;
                                const cx = 22 * Math.cos(rad);
                                const cy = 22 * Math.sin(rad);

                                // Her çevirmede bir tane mermi kaybolsun
                                const isLoadedChamber = k < bulletsTotal;
                                const isSpent = !isLoadedChamber || k < spentBullets;
                                const isActive = isLoadedChamber && k === spentBullets && bulletsRemaining > 0;

                                return (
                                  <g key={`chamber-${k}`}>
                                    {/* Boş Hazne Yuvası (Sade Daire) */}
                                    <circle
                                      cx={cx}
                                      cy={cy}
                                      r="5"
                                      fill="#0A0D10"
                                      stroke={isActive ? "#40BCF4" : "#222B35"}
                                      strokeWidth="1"
                                    />

                                    {/* Mermi Kovanı: Daire şeklinde, daha küçük ve her çevirmede bir tane kaybolur */}
                                    <motion.circle
                                      cx={cx}
                                      cy={cy}
                                      r="3"
                                      initial={false}
                                      animate={{
                                        scale: isSpent ? 0 : 1,
                                        opacity: isSpent ? 0 : 1,
                                      }}
                                      transition={{ duration: 0.22, ease: "easeOut" }}
                                      fill={isActive ? (isFiring ? "#FFFFFF" : "#40BCF4") : "#8A99A8"}
                                      stroke={isActive ? (isFiring ? "#40BCF4" : "#FFFFFF") : "#566879"}
                                      strokeWidth="0.75"
                                    />

                                    {/* Aktif Mermi İçi Parlaması */}
                                    {isActive && (
                                      <circle cx={cx} cy={cy} r="1" fill={isFiring ? "#40BCF4" : "#FFFFFF"} />
                                    )}
                                  </g>
                                );
                              })}

                              {/* Sade Merkez Mili */}
                              <circle cx="0" cy="0" r="7" fill="#1A2129" stroke="#2C3440" strokeWidth="1" />
                              <circle cx="0" cy="0" r="2.5" fill="#40BCF4" />
                            </motion.svg>
                          </motion.button>
                        </div>
                      </>
                    ) : (
                      <div className="flex flex-col sm:flex-row items-center space-y-4 sm:space-y-0 sm:space-x-6 text-center sm:text-left py-2">
                        <div className="w-20 h-20 shrink-0 rounded-2xl bg-[#14181C] border border-[#40BCF4]/50 flex items-center justify-center text-4xl shadow-xl">
                          🎯
                        </div>
                        <div className="space-y-2">
                          <span className="bg-[#40BCF4] text-black text-[10px] font-black tracking-widest uppercase px-2.5 py-0.5 rounded-full">
                            {d.rouletteBadgeUpper}
                          </span>
                          <h3 className="text-xl sm:text-2xl font-bold text-white">
                            {d.noRecommendationsFound}
                          </h3>
                        </div>
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Pagination Dots (● ● ●) + mobile mini arrows */}
            <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-30 flex items-center space-x-2">
              <button
                type="button"
                onClick={() => setSpotlightSlide((prev) => (prev === 0 ? 2 : ((prev - 1) as 0 | 1 | 2)))}
                aria-label={d.previousSlide}
                className="sm:hidden p-1 text-[#9AB0C6] active:text-white cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setSpotlightSlide(0)}
                aria-label={d.spotlightDot1Aria}
                className={`h-1.5 transition-all rounded-full cursor-pointer ${
                  spotlightSlide === 0
                    ? "w-6 bg-[#00E054] shadow-[0_0_8px_#00E054]"
                    : "w-1.5 bg-[#9AB0C6]/40 hover:bg-[#9AB0C6]"
                }`}
              />
              <button
                type="button"
                onClick={() => setSpotlightSlide(1)}
                aria-label={d.spotlightDot2Aria}
                className={`h-1.5 transition-all rounded-full cursor-pointer ${
                  spotlightSlide === 1
                    ? "w-6 bg-[#FF8000] shadow-[0_0_8px_#FF8000]"
                    : "w-1.5 bg-[#9AB0C6]/40 hover:bg-[#9AB0C6]"
                }`}
              />
              <button
                type="button"
                onClick={() => setSpotlightSlide(2)}
                aria-label={d.spotlightDot3Aria}
                className={`h-1.5 transition-all rounded-full cursor-pointer ${
                  spotlightSlide === 2
                    ? "w-6 bg-[#40BCF4] shadow-[0_0_8px_#40BCF4]"
                    : "w-1.5 bg-[#9AB0C6]/40 hover:bg-[#9AB0C6]"
                }`}
              />
              <button
                type="button"
                onClick={() => setSpotlightSlide((prev) => (prev === 2 ? 0 : ((prev + 1) as 0 | 1 | 2)))}
                aria-label={d.nextSlide}
                className="sm:hidden p-1 text-[#9AB0C6] active:text-white cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

        {/* Filter Tabs & Search / Sort Controls Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-[#2C3440] pb-3 gap-2.5 sm:gap-3">
          {/* Left: 3 Tabs (tam sığan kompakt mobil dizilim) */}
          <div className="flex items-center justify-between sm:justify-start gap-1 sm:gap-2 w-full md:w-auto overflow-x-auto no-scrollbar py-1 shrink-0">
            {[
              {
                id: "all" as const,
                icon: Film,
                label: result.isGenreMatchFallback
                  ? d.tabRecommendedPicks(result.sharedMovies.length)
                  : d.tabAllShared(result.sharedMovies.length),
                activeTextClass: "text-white",
              },
              {
                id: "favorites" as const,
                icon: Award,
                label: d.tabMutualFavorites(favoritesFiltered.length),
                activeTextClass: "text-[#00E054]",
              },
              {
                id: "hottakes" as const,
                icon: Flame,
                label: d.tabHotTakes(hotTakesFiltered.length),
                activeTextClass: "text-[#FF8000]",
              },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative flex items-center justify-center px-2.5 py-2 sm:px-4 sm:py-2 text-[11px] min-[420px]:text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    isActive
                      ? tab.activeTextClass
                      : "text-[#9AB0C6] hover:text-white hover:bg-[#1B2228]"
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="dashboard-filter-tab"
                      transition={{ type: "spring", stiffness: 450, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-[#2C3440]"
                    />
                  )}
                  <span className="relative z-10 flex items-center justify-center space-x-1 sm:space-x-2">
                    <Icon className="hidden min-[420px]:block w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                    <span>{tab.label}</span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* Right Controls: Sort Dropdown (Available on all tabs) */}
          <div className="flex items-center space-x-2.5 w-full md:w-auto justify-end">
            {/* Sort Dropdown */}
            <div className="relative shrink-0 w-60 sm:w-64 max-w-[calc(100vw-2rem)]">
              <button
                type="button"
                onClick={() => setIsSortOpen(!isSortOpen)}
                className="w-full flex items-center justify-between gap-2 text-xs font-semibold text-[#9AB0C6] hover:text-white transition-colors cursor-pointer px-3 py-1.5 rounded-lg bg-[#1B2228] border border-[#2C3440] hover:border-[#9AB0C6]/40 shadow-sm"
              >
                <span className="flex items-center space-x-1.5 min-w-0">
                  <span className="text-[#9AB0C6] font-normal uppercase tracking-wider text-[11px] shrink-0">
                    {d.sortPrefix}
                  </span>
                  <span className="text-white font-bold truncate">
                    {currentSortConfig.displayTitle}
                  </span>
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-[#9AB0C6] shrink-0 transition-transform duration-200 ${
                    isSortOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {isSortOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setIsSortOpen(false)}
                  />
                  <div className="absolute left-0 right-0 top-full mt-2 z-50 w-full bg-[#1B2228] border border-[#2C3440] rounded-xl shadow-2xl py-2 text-xs text-white max-h-[70dvh] sm:max-h-96 overflow-y-auto">
                    {sortGroups.map((group, gIdx) => {
                      const headerColorClass =
                        group.accentColor === "green"
                          ? "text-[#00E054]"
                          : group.accentColor === "blue"
                          ? "text-[#40BCF4]"
                          : "text-[#9AB0C6]";
                      const checkColorClass =
                        group.accentColor === "blue" ? "text-[#40BCF4]" : "text-[#00E054]";

                      return (
                        <div key={gIdx} className="mb-2 last:mb-0">
                          <div
                            className={`px-4 py-1 text-[11px] font-bold ${headerColorClass} tracking-wider uppercase border-b border-[#2C3440]/60 mb-1`}
                          >
                            {group.category}
                          </div>
                          {group.options.map((opt) => {
                            const isSelected = opt.id === sortBy;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  setSortBy(opt.id);
                                  setIsSortOpen(false);
                                }}
                                className={`w-full text-left px-4 py-1.5 flex items-center space-x-2 transition-colors cursor-pointer ${
                                  isSelected
                                    ? "bg-[#2C3440] text-white font-bold"
                                    : "text-[#9AB0C6] hover:bg-[#1B2228] hover:text-white"
                                }`}
                              >
                                <span className="w-4 flex items-center justify-center shrink-0">
                                  {isSelected && <Check className={`w-3.5 h-3.5 ${checkColorClass}`} />}
                                </span>
                                <span>{opt.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Film Cards Grid */}
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6, transition: { duration: 0.1 } }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="grid grid-cols-1 md:grid-cols-2 gap-4"
          >
            <AnimatePresence mode="popLayout">
              {displayedMovies.map((movie, idx) => {
                const letterboxdLink = getLetterboxdUrl(movie);

                return (
                  <motion.a
                    key={movie.slug || `${movie.filmTitle}-${movie.filmYear ?? ""}-${idx}`}
                    layout
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ duration: 0.2 }}
                    href={letterboxdLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={d.filmOnLetterboxd(movie.filmTitle)}
                    className="bg-[#1B2228] border border-[#2C3440] rounded-xl p-3 sm:p-4 flex space-x-3 sm:space-x-4 hover:border-[#00E054]/60 hover:bg-[#242C34]/90 transition-all duration-200 group cursor-pointer shadow-md"
                  >
                    {/* Poster Image */}
                    <div className="w-16 h-24 sm:w-20 sm:h-28 shrink-0 rounded-lg overflow-hidden bg-[#242C34] border border-[#2C3440] shadow-md relative">
                      <PosterImage
                        src={movie.posterUrl}
                        alt={movie.filmTitle}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>

                    {/* Movie Info & Side-by-side Star Ratings */}
                    <div className="flex-1 flex flex-col justify-between min-w-0">
                      <div>
                        {movie.isRecommendation && (
                          <div className="mb-1">
                            {movie.user1Rating !== null ? (
                              <span className="bg-[#00E054]/15 border border-[#00E054]/30 text-[#00E054] text-[9px] font-bold px-2 py-0.5 rounded-full inline-block truncate max-w-[160px]" title={result.user1.displayName}>
                                {d.userFavoriteBadge(result.user1.displayName)}
                              </span>
                            ) : (
                              <span className="bg-[#40BCF4]/15 border border-[#40BCF4]/30 text-[#40BCF4] text-[9px] font-bold px-2 py-0.5 rounded-full inline-block truncate max-w-[160px]" title={result.user2.displayName}>
                                {d.userFavoriteBadge(result.user2.displayName)}
                              </span>
                            )}
                          </div>
                        )}
                        <div className="flex items-start justify-between">
                          <h3 className="font-bold text-white text-base leading-snug group-hover:text-[#00E054] transition-colors line-clamp-2 break-words">
                            <span>{movie.filmTitle}</span>
                            <ExternalLink className="w-3.5 h-3.5 text-[#9AB0C6] group-hover:text-[#00E054] opacity-0 group-hover:opacity-100 transition-opacity inline-block ml-1 shrink-0 -translate-y-0.5" />
                          </h3>
                        </div>
                        {(() => {
                          const subtitle = getMovieYearAndDirector(movie);
                          return subtitle ? (
                            <span
                              className="text-xs text-[#9AB0C6] font-normal truncate block max-w-full"
                              title={subtitle}
                            >
                              {subtitle}
                            </span>
                          ) : null;
                        })()}
                      </div>

                      {/* Rating Comparison */}
                      <div className="bg-[#242C34]/80 rounded-lg p-2 sm:p-2.5 border border-[#2C3440] grid grid-cols-2 gap-1.5 sm:gap-2 mt-2">
                        <div className="space-y-0.5 min-w-0">
                          <span className="text-[10.5px] sm:text-[11px] text-white block font-bold truncate max-w-[120px]" title={result.user1.displayName}>
                            {result.user1.displayName}
                          </span>
                          <span className="text-[9px] text-[#9AB0C6] block font-medium truncate max-w-[120px] mb-0.5">
                            @{result.user1.username}
                          </span>
                          <LetterboxdStars rating={movie.user1Rating} color="#00E054" size="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5" showScoreText />
                        </div>

                        <div className="space-y-0.5 border-l border-[#2C3440] pl-2 sm:pl-2.5 min-w-0">
                          <span className="text-[10.5px] sm:text-[11px] text-white block font-bold truncate max-w-[120px]" title={result.user2.displayName}>
                            {result.user2.displayName}
                          </span>
                          <span className="text-[9px] text-[#9AB0C6] block font-medium truncate max-w-[120px] mb-0.5">
                            @{result.user2.username}
                          </span>
                          <LetterboxdStars rating={movie.user2Rating} color="#40BCF4" size="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5" showScoreText />
                        </div>
                      </div>
                    </div>
                  </motion.a>
                );
              })}
            </AnimatePresence>
          </motion.div>
        </AnimatePresence>

        {/* Load More Pagination Optimization */}
        {hasMore && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={() => {
                setHasExpandedFilms(true);
                setShowScrollTop(true);
                setVisibleCount((prev) => prev + 24);
              }}
              className="bg-[#1B2228] hover:bg-[#242C34] text-[#9AB0C6] hover:text-white font-semibold text-xs px-6 py-2.5 rounded-lg border border-[#2C3440] hover:border-[#00E054]/50 transition-all shadow-md cursor-pointer flex items-center space-x-2"
            >
              <span>{d.showMoreFilms(filteredMovies.length - visibleCount)}</span>
            </button>
          </div>
        )}

        {filteredMovies.length === 0 && (
          <div className="bg-[#1B2228] border border-[#2C3440] rounded-xl p-8 text-center text-[#9AB0C6]">
            <Film className="w-8 h-8 text-[#9AB0C6]/50 mx-auto mb-2" />
            <p className="text-sm font-semibold text-white">{d.noFilmsFound}</p>
            <p className="text-xs text-[#9AB0C6] mt-1">{d.noFilmsFoundHint}</p>
          </div>
        )}
      </div>

      {/* Scroll to Top Floating Button (Visible once Show More Films is clicked) */}
      <AnimatePresence>
        {showScrollTop && (
          <motion.button
            type="button"
            initial={{ opacity: 0, scale: 0.7, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.7, y: 16 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            onClick={handleScrollToTop}
            aria-label={d.scrollToTop}
            title={d.scrollToTop}
            className="fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-4 sm:bottom-8 sm:right-8 z-50 p-3 sm:p-3.5 rounded-full bg-[#1B2228]/95 hover:bg-[#00E054] text-[#9AB0C6] hover:text-black border border-[#2C3440] hover:border-[#00E054] backdrop-blur-md shadow-2xl transition-all duration-200 cursor-pointer group hover:scale-110 active:scale-95 hover:shadow-[0_0_20px_rgba(0,224,84,0.4)]"
          >
            <ArrowUp className="w-5 h-5 transition-transform duration-200 group-hover:-translate-y-0.5 stroke-[2.5]" />
          </motion.button>
        )}
      </AnimatePresence>

      <ShareMatchModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        result={result}
        topAgreedMovies={tiedCandidates}
        topAgreedRating={maxAvg}
        isTopAgreedTied={isTied}
        favoritesCount={favoritesFiltered.length}
        hotTakesCount={hotTakesFiltered.length}
      />
    </div>
  );
};

