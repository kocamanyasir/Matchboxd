"use client";

import React, { useState, useEffect, useMemo } from "react";
import { Award, Film, Heart, Flame, Download, Link2, Check, Loader2, X, Share2, ArrowLeftRight } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { ComparisonResult, MatchedMovie } from "@/lib/types";
import { renderShareCardToBlob } from "@/lib/share-card-canvas";
import { getMatchTier } from "@/lib/match-tier";
import { useLanguage } from "./LanguageProvider";
import { SHARE_TRANSLATIONS } from "@/lib/i18n";

interface ShareMatchModalProps {
  isOpen: boolean;
  onClose: () => void;
  result: ComparisonResult;
  topAgreedMovies: MatchedMovie[];
  topAgreedRating: number;
  isTopAgreedTied: boolean;
  favoritesCount: number;
  hotTakesCount: number;
}

const DEFAULT_AVATAR = "/empty-avatar.webp";

function getCORSFriendlyUrl(url: string | undefined): string {
  if (!url) return DEFAULT_AVATAR;
  if (url.startsWith("/") || url.startsWith("data:")) return url;
  const upgraded = url.includes("ltrbxd.com/resized/avatar/")
    ? url.replace(/-\d+-\d+-\d+-\d+-crop\./, "-0-1000-0-1000-crop.")
    : url;
  if (upgraded.includes("ltrbxd.com") || upgraded.includes("tmdb.org")) {
    return `https://wsrv.nl/?url=${encodeURIComponent(upgraded)}&output=png`;
  }
  return upgraded;
}

export const ShareMatchModal: React.FC<ShareMatchModalProps> = ({
  isOpen,
  onClose,
  result,
  topAgreedMovies,
  topAgreedRating,
  isTopAgreedTied,
  favoritesCount,
  hotTakesCount,
}) => {
  const { language } = useLanguage();
  const t = SHARE_TRANSLATIONS[language];
  const [exportingAction, setExportingAction] = useState<"download" | "share" | null>(null);
  const [orderedMovies, setOrderedMovies] = useState<MatchedMovie[]>(topAgreedMovies);
  const [hoveredSlotIdx, setHoveredSlotIdx] = useState<number | null>(null);
  const [swappingSlotIndex, setSwappingSlotIndex] = useState<number | null>(null);
  const [viewportWidth, setViewportWidth] = useState<number>(1024);

  useEffect(() => {
    const updateWidth = () => setViewportWidth(window.innerWidth);
    updateWidth();
    window.addEventListener("resize", updateWidth);
    return () => window.removeEventListener("resize", updateWidth);
  }, []);
  const [cooldowns, setCooldowns] = useState<{
    download: boolean;
    share: boolean;
    copy: boolean;
  }>({
    download: false,
    share: false,
    copy: false,
  });

  useEffect(() => {
    setOrderedMovies(topAgreedMovies);
    setHoveredSlotIdx(null);
    setSwappingSlotIndex(null);
  }, [topAgreedMovies, isOpen]);

  const startCooldown = (key: "download" | "share" | "copy") => {
    setCooldowns((prev) => ({ ...prev, [key]: true }));
    setTimeout(() => {
      setCooldowns((prev) => ({ ...prev, [key]: false }));
    }, 2000);
  };

  const shareUrl = useMemo(() => {
    if (
      typeof window !== "undefined" &&
      !window.location.hostname.includes("localhost") &&
      !window.location.hostname.includes("127.0.0.1")
    ) {
      const url = new URL(window.location.origin);
      url.searchParams.set("user1", result.user1.username);
      url.searchParams.set("user2", result.user2.username);
      return url.toString();
    }
    return `https://matchboxd.app/?user1=${encodeURIComponent(
      result.user1.username
    )}&user2=${encodeURIComponent(result.user2.username)}`;
  }, [result.user1.username, result.user2.username]);

  // Close swap picker or modal on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (swappingSlotIndex !== null) {
          setSwappingSlotIndex(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose, swappingSlotIndex]);

  // Lock background scroll while open
  useEffect(() => {
    if (!isOpen) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, [isOpen]);

  const generateCardBlob = async (): Promise<Blob | null> => {
    return renderShareCardToBlob({
      result,
      topAgreedMovies: orderedMovies,
      topAgreedRating,
      isTopAgreedTied,
      favoritesCount,
      hotTakesCount,
      language,
    });
  };

  const handleDownloadImage = async () => {
    if (exportingAction !== null || cooldowns.download) return;
    setExportingAction("download");
    try {
      const blob = await generateCardBlob();
      if (!blob) return;

      const fileName = `matchboxd-${result.user1.username}-vs-${result.user2.username}.png`;
      const downloadUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = downloadUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(downloadUrl);
      startCooldown("download");
    } catch (err) {
      console.error("Download error:", err);
    } finally {
      setExportingAction(null);
    }
  };

  const handleNativeOrSocialShare = async () => {
    if (exportingAction !== null || cooldowns.share) return;
    setExportingAction("share");
    try {
      const blob = await generateCardBlob();
      if (!blob) return;

      const fileName = `matchboxd-${result.user1.username}-vs-${result.user2.username}.png`;
      const file = new File([blob], fileName, { type: "image/png" });
      const score = result.scoreFormatted || `${result.matchPercentage}%`;

      if (
        typeof navigator !== "undefined" &&
        navigator.canShare &&
        navigator.canShare({ files: [file] })
      ) {
        try {
          await navigator.share({
            files: [file],
            title: t.nativeShareTitle,
            text: t.nativeShareText(result.user1.username, result.user2.username, score),
          });
          startCooldown("share");
          return;
        } catch (err: any) {
          if (err?.name === "AbortError") return;
        }
      }

      // Desktop fallback: copy PNG to clipboard if permitted + download
      if (navigator.clipboard && typeof ClipboardItem !== "undefined") {
        try {
          await navigator.clipboard.write([
            new ClipboardItem({ "image/png": blob }),
          ]);
          startCooldown("share");
          return;
        } catch {
          // Fallback to download
        }
      }

      const downloadUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = downloadUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(downloadUrl);
      startCooldown("share");
    } finally {
      setExportingAction(null);
    }
  };

  const handleCopyLink = () => {
    if (cooldowns.copy) return;
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(shareUrl);
    } else {
      const textArea = document.createElement("textarea");
      textArea.value = shareUrl;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand("copy");
      document.body.removeChild(textArea);
    }
    startCooldown("copy");
  };

  if (!isOpen) return null;

  const isParallel = result.matchPercentage === 0 || Boolean(result.isGenreMatchFallback);
  const matchTier = getMatchTier(result.matchPercentage, isParallel, language);
  const sharedCount = result.isGenreMatchFallback ? 0 : result.sharedMovies.length;
  const fanPosters = orderedMovies.slice(0, 5);
  const remainingMovies = orderedMovies.slice(5);
  const extraCount = remainingMovies.length;
  const canSwap = extraCount > 0;
  const fanCount = fanPosters.length;

  const handleSwapPoster = (slotIdx: number, replacementOffsetInRemaining: number) => {
    const replacementIdx = 5 + replacementOffsetInRemaining;
    setOrderedMovies((prev) => {
      if (
        slotIdx < 0 ||
        slotIdx >= 5 ||
        replacementIdx < 5 ||
        replacementIdx >= prev.length
      ) {
        return prev;
      }
      const next = [...prev];
      const temp = next[slotIdx];
      next[slotIdx] = next[replacementIdx];
      next[replacementIdx] = temp;
      return next;
    });
    setSwappingSlotIndex(null);
  };
  const isSmallMobile = viewportWidth < 430;
  const fanCardWidth = isSmallMobile
    ? fanCount <= 3
      ? 84
      : fanCount === 4
      ? 74
      : 68
    : fanCount <= 3
    ? 100
    : fanCount === 4
    ? 90
    : fanCount === 5
    ? 82
    : Math.max(58, Math.round(92 - (fanCount - 3) * 4));
  const fanCardHeight = Math.round(fanCardWidth * 1.48);
  const maxFanSpan = isSmallMobile ? Math.max(242, viewportWidth - 108) : 312;
  const fanOverlap =
    fanCount <= 1
      ? 0
      : fanCount <= 3
      ? isSmallMobile
        ? 16
        : 20
      : Math.max(
          Math.round(fanCardWidth * 0.26),
          fanCardWidth - Math.floor((maxFanSpan - fanCardWidth) / (fanCount - 1))
        );
  const fanMaxAngle = fanCount <= 1 ? 0 : fanCount === 2 ? 6 : Math.min(12, 4 + fanCount * 1.5);
  const agreedHeaderText = isParallel
    ? t.recommendedPicksHeader
    : isTopAgreedTied
    ? t.tiedTopAgreedHeader
    : t.singleTopAgreedHeader;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2.5 sm:p-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] overflow-y-auto overscroll-contain">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/80 backdrop-blur-md"
        />

        {/* Modal Wrapper */}
        <div
          className="relative z-10 flex flex-col items-center w-full max-w-[430px] my-auto py-1 sm:py-2"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Close Button */}
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeModalAria}
            className="self-end mb-2 p-2 rounded-full bg-[#1B2228]/90 text-white border border-[#2C3440] hover:bg-red-600 hover:border-red-600 transition-colors duration-150 cursor-pointer focus:outline-none"
          >
            <X className="w-4 h-4 text-white" />
          </button>

          {/* 9:16 MATCH REPORT CARD */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="relative w-full bg-[#11161C] border border-[#26303D] rounded-[20px] sm:rounded-[24px] p-4 sm:p-5 text-white shadow-2xl overflow-hidden space-y-3 sm:space-y-3.5 select-none"
          >
            {/* Subtle Radial Ambient Glows */}
            <div
              className="absolute -top-24 -left-24 w-64 h-64 rounded-full pointer-events-none"
              style={{
                background:
                  "radial-gradient(circle, rgba(0,224,84,0.12) 0%, rgba(0,224,84,0) 70%)",
              }}
            />
            <div
              className="absolute -top-24 -right-24 w-64 h-64 rounded-full pointer-events-none"
              style={{
                background:
                  "radial-gradient(circle, rgba(64,188,244,0.12) 0%, rgba(64,188,244,0) 70%)",
              }}
            />

            {/* TOP BAR */}
            <div className="relative z-10 flex items-center justify-between px-0.5">
              <div className="flex items-center space-x-2.5">
                <div className="flex items-center space-x-0.5">
                  <span className="w-3.5 h-3.5 rounded-full bg-[#FF8000]" />
                  <span className="w-3.5 h-3.5 rounded-full bg-[#00E054]" />
                  <span className="w-3.5 h-3.5 rounded-full bg-[#40BCF4]" />
                </div>
                <span className="text-lg font-extrabold tracking-tight text-white">
                  Matchboxd
                </span>
              </div>

              <div className="text-right leading-tight">
                <div className="text-[9px] font-semibold tracking-[0.14em] text-[#8FA4B8] uppercase">
                  {t.reportTitleTop}
                </div>
                <div className="text-[9px] font-bold tracking-[0.12em] text-[#C8D6E5] uppercase">
                  {t.reportTitleBottom}
                </div>
              </div>
            </div>

            {/* CARD 1: VS AVATARS & SCORE */}
            <div className="relative z-10 bg-[#171F27] border border-[#2A3542] rounded-2xl px-4 py-5 shadow-inner">
              {/* Avatars + VS Connector */}
              <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-1">
                {/* User 1 */}
                <div className="flex flex-col items-center text-center min-w-0">
                  <div className="w-[74px] h-[74px] sm:w-20 sm:h-20 rounded-full border-2 border-[#00E054] shadow-[0_0_22px_rgba(0,224,84,0.35)] overflow-hidden bg-[#14181C]">
                    <img
                      src={getCORSFriendlyUrl(result.user1.avatarUrl || DEFAULT_AVATAR)}
                      alt={result.user1.displayName}
                      crossOrigin="anonymous"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        e.currentTarget.src = DEFAULT_AVATAR;
                      }}
                    />
                  </div>
                  <span className="mt-2 text-xs sm:text-sm font-bold text-white truncate max-w-[116px]">
                    {result.user1.displayName}
                  </span>
                  <span className="text-[10.5px] text-[#8FA4B8] font-medium truncate max-w-[116px]">
                    @{result.user1.username}
                  </span>
                </div>

                {/* Connector Line + VS */}
                <div className="flex items-center pt-7 sm:pt-8">
                  <div className="w-4 sm:w-6 h-[1.5px] bg-gradient-to-r from-[#00E054]/80 to-[#2F3C4B]" />
                  <div className="w-8 h-8 rounded-full bg-[#222B35] border border-[#384656] flex items-center justify-center text-[11px] font-extrabold text-[#DCE6F2] shadow-md shrink-0">
                    VS
                  </div>
                  <div className="w-4 sm:w-6 h-[1.5px] bg-gradient-to-l from-[#40BCF4]/80 to-[#2F3C4B]" />
                </div>

                {/* User 2 */}
                <div className="flex flex-col items-center text-center min-w-0">
                  <div className="w-[74px] h-[74px] sm:w-20 sm:h-20 rounded-full border-2 border-[#40BCF4] shadow-[0_0_22px_rgba(64,188,244,0.35)] overflow-hidden bg-[#14181C]">
                    <img
                      src={getCORSFriendlyUrl(result.user2.avatarUrl || DEFAULT_AVATAR)}
                      alt={result.user2.displayName}
                      crossOrigin="anonymous"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        e.currentTarget.src = DEFAULT_AVATAR;
                      }}
                    />
                  </div>
                  <span className="mt-2 text-xs sm:text-sm font-bold text-white truncate max-w-[116px]">
                    {result.user2.displayName}
                  </span>
                  <span className="text-[10.5px] text-[#8FA4B8] font-medium truncate max-w-[116px]">
                    @{result.user2.username}
                  </span>
                </div>
              </div>

              {/* Left: Score & Pill | Right: Match Tier */}
              <div className="mt-4 sm:mt-5 flex items-center gap-3 sm:gap-4">
                <div className="flex flex-col items-start shrink-0 space-y-2">
                  <div className="text-[38px] sm:text-[50px] leading-none font-black text-white tracking-tight">
                    {result.scoreFormatted || `${result.matchPercentage}%`}
                  </div>

                  {isParallel ? (
                    <span className="inline-block px-3.5 py-1 rounded-full text-[11px] font-semibold border border-[#FF8000]/45 bg-[#FF8000]/15 text-[#FF8000] whitespace-nowrap">
                      {t.parallelPill}
                    </span>
                  ) : (
                    <span className="inline-block px-3.5 py-1 rounded-full text-[11px] font-semibold border border-[#00E054]/45 bg-[#00E054]/15 text-[#00E054] whitespace-nowrap">
                      {t.matchPill}
                    </span>
                  )}
                </div>

                <div className="w-px self-stretch bg-[#2A3542] shrink-0" />

                <div className="flex-1 min-w-0 text-left space-y-1">
                  <span
                    style={{ color: matchTier.accentColor }}
                    className="block text-[9.5px] font-bold tracking-[0.14em] uppercase"
                  >
                    {matchTier.label}
                  </span>
                  <div className="text-[15.5px] sm:text-[17px] font-extrabold text-white leading-tight">
                    {matchTier.title}
                  </div>
                  <p className="text-[11px] sm:text-[11.5px] text-[#9AB0C6] leading-snug">
                    {matchTier.desc}
                  </p>
                </div>
              </div>
            </div>

            {/* CARD 2: TIED FOR TOP AGREED + FANNED POSTERS */}
            <div className="relative z-10 bg-[#171F27] border border-[#2A3542] rounded-2xl p-3.5 sm:p-4 shadow-inner">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center space-x-1.5 min-w-0">
                  <Award className="w-3.5 h-3.5 text-[#00E054] shrink-0" />
                  <span className="text-[11px] font-extrabold tracking-wider text-white uppercase truncate">
                    {agreedHeaderText}
                  </span>
                </div>

                {canSwap && (
                  <span className="inline-flex items-center space-x-1 text-[10px] font-medium text-[#8FA4B8] shrink-0 whitespace-nowrap">
                    <ArrowLeftRight className="w-3 h-3 text-[#00E054]/85" />
                    <span>{t.swapHint}</span>
                  </span>
                )}
              </div>

              {fanPosters.length > 0 ? (
                <div className="flex items-center justify-center py-3 min-h-[164px] overflow-visible">
                  <div className="flex items-center justify-center">
                    {fanPosters.map((movie, idx) => {
                      const fanRatio = fanCount <= 1 ? 0 : (idx / (fanCount - 1)) * 2 - 1;
                      const rotateDeg = Number((fanRatio * fanMaxAngle).toFixed(2));
                      const arcY = fanCount <= 2 ? 0 : Math.round(fanRatio * fanRatio * 8);
                      const isHovered = hoveredSlotIdx === idx;
                      const isSwappingThis = swappingSlotIndex === idx;

                      return (
                        <div
                          key={movie.slug || `${movie.filmTitle}-${idx}`}
                          style={{
                            width: `${fanCardWidth}px`,
                            height: `${fanCardHeight}px`,
                            marginLeft: idx === 0 ? "0px" : `-${fanOverlap}px`,
                            transform: `translateY(${arcY}px) rotate(${rotateDeg}deg)`,
                            zIndex: isHovered || isSwappingThis ? 40 : 10 + idx,
                          }}
                          onMouseEnter={() => canSwap && setHoveredSlotIdx(idx)}
                          onMouseLeave={() =>
                            setHoveredSlotIdx((prev) => (prev === idx ? null : prev))
                          }
                          className="relative shrink-0"
                        >
                          <div
                            role={canSwap ? "button" : undefined}
                            tabIndex={canSwap ? 0 : undefined}
                            aria-label={canSwap ? t.swapAria(movie.filmTitle) : undefined}
                            onClick={() => canSwap && setSwappingSlotIndex(idx)}
                            onKeyDown={(e) => {
                              if (canSwap && (e.key === "Enter" || e.key === " ")) {
                                e.preventDefault();
                                setSwappingSlotIndex(idx);
                              }
                            }}
                            className={`group/poster relative w-full h-full transition-transform duration-200 ease-out focus:outline-none ${
                              canSwap
                                ? `cursor-pointer ${
                                    isSwappingThis
                                      ? "scale-[1.07] -translate-y-2"
                                      : "hover:scale-[1.07] hover:-translate-y-2"
                                  }`
                                : ""
                            }`}
                          >
                            <div
                              className={`relative w-full h-full rounded-xl overflow-hidden bg-[#11161C] border transition-colors duration-200 shadow-[0_12px_26px_rgba(0,0,0,0.65)] ${
                                canSwap
                                  ? isSwappingThis
                                    ? "border-[#00E054]/80 shadow-[0_16px_32px_rgba(0,0,0,0.85)]"
                                    : "border-[#2F3B49] group-hover/poster:border-[#00E054]/75 group-hover/poster:shadow-[0_16px_32px_rgba(0,0,0,0.85)]"
                                  : "border-[#2F3B49]"
                              }`}
                            >
                              <img
                                src={getCORSFriendlyUrl(movie.posterUrl)}
                                alt={movie.filmTitle}
                                crossOrigin="anonymous"
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />

                              {canSwap && (
                                <div
                                  className={`absolute inset-0 bg-black/55 backdrop-blur-[1px] flex items-center justify-center transition-opacity duration-150 ${
                                    isSwappingThis
                                      ? "opacity-100"
                                      : "opacity-0 group-hover/poster:opacity-100"
                                  }`}
                                >
                                  <div className="w-8 h-8 rounded-full bg-[#11161C]/90 border border-[#00E054]/75 flex items-center justify-center shadow-lg">
                                    <ArrowLeftRight className="w-4 h-4 text-[#00E054]" />
                                  </div>
                                </div>
                              )}
                            </div>

                            {idx === fanCount - 1 && extraCount > 0 && (
                              <span
                                style={{ transform: `rotate(${-rotateDeg}deg)` }}
                                className="absolute -top-2.5 -right-2.5 z-20 inline-flex items-center justify-center min-w-[26px] h-[22px] px-1.5 rounded-full bg-[#0F1419] border border-[#00E054]/85 text-[#00E054] text-[10.5px] font-extrabold tracking-tight shadow-[0_4px_12px_rgba(0,0,0,0.85)] pointer-events-none"
                              >
                                +{extraCount}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="py-8 text-center text-xs text-[#8FA4B8]">
                  {t.emptySharedModal}
                </div>
              )}

            </div>

            {/* ROW 3: 3 COMPACT STAT PILLS (Label on top, number centered below) */}
            <div className="relative z-10 grid grid-cols-3 gap-2">
              <div className="bg-[#171F27] border border-[#2A3542] rounded-xl px-2 py-2.5 flex flex-col items-center justify-center text-center min-w-0">
                <div className="flex items-center justify-center space-x-1 min-w-0">
                  <Film className="w-3 h-3 text-[#40BCF4] shrink-0" />
                  <span className="text-[9.5px] sm:text-[10px] font-medium text-[#B8C7D6] whitespace-nowrap truncate">
                    {t.sharedFilmsStat}
                  </span>
                </div>
                <span className="text-sm sm:text-base font-extrabold text-white leading-tight mt-0.5">
                  {sharedCount}
                </span>
              </div>

              <div className="bg-[#171F27] border border-[#2A3542] rounded-xl px-2 py-2.5 flex flex-col items-center justify-center text-center min-w-0">
                <div className="flex items-center justify-center space-x-1 min-w-0">
                  <Heart className="w-3 h-3 text-[#00E054] fill-[#00E054] shrink-0" />
                  <span className="text-[9.5px] sm:text-[10px] font-medium text-[#B8C7D6] whitespace-nowrap truncate">
                    {t.mutualFavoritesStat}
                  </span>
                </div>
                <span className="text-sm sm:text-base font-extrabold text-white leading-tight mt-0.5">
                  {favoritesCount}
                </span>
              </div>

              <div className="bg-[#171F27] border border-[#2A3542] rounded-xl px-2 py-2.5 flex flex-col items-center justify-center text-center min-w-0">
                <div className="flex items-center justify-center space-x-1 min-w-0">
                  <Flame className="w-3 h-3 text-[#FF8000] fill-[#FF8000] shrink-0" />
                  <span className="text-[9.5px] sm:text-[10px] font-medium text-[#B8C7D6] whitespace-nowrap truncate">
                    {t.hotTakesStat}
                  </span>
                </div>
                <span className="text-sm sm:text-base font-extrabold text-white leading-tight mt-0.5">
                  {hotTakesCount}
                </span>
              </div>
            </div>

            {/* FOOTER BAR: QR PLACEHOLDER + CTA */}
            <div className="relative z-10 bg-[#171F27] border border-[#2A3542] rounded-2xl px-3.5 py-2.5 flex items-center space-x-3">
              <div className="w-10 h-10 rounded-lg bg-[#1C252E] border border-[#2E3B4A] flex items-center justify-center shrink-0">
                <span className="text-[11px] font-extrabold tracking-wider text-[#8FA4B8]">
                  QR
                </span>
              </div>
              <div className="min-w-0 leading-tight">
                <div className="text-[11px] font-semibold text-white truncate">
                  {t.footerTitle}
                </div>
                <div className="text-[10px] text-[#8FA4B8] truncate mt-0.5">
                  {t.footerSubtitle}
                </div>
              </div>
            </div>
          </motion.div>

          {/* EXPORT & SHARE ACTIONS */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, delay: 0.04 }}
            className="w-full mt-3"
          >
            <div className="grid grid-cols-3 gap-2">
              {(() => {
                const isDownloadDisabled = exportingAction !== null || cooldowns.download;
                const isShareDisabled = exportingAction !== null || cooldowns.share;
                const isCopyDisabled = cooldowns.copy;

                const getBtnClass = (disabled: boolean, baseBg: string, activeClasses: string) =>
                  `flex items-center justify-center space-x-1 sm:space-x-1.5 ${baseBg} text-black font-bold text-[10.5px] sm:text-xs py-2.5 px-1.5 sm:px-3 rounded-xl transition-all duration-200 group select-none whitespace-nowrap ${
                    disabled
                      ? "opacity-45 cursor-not-allowed shadow-none"
                      : `${activeClasses} cursor-pointer active:shadow-inner`
                  }`;

                return (
                  <>
                    <motion.button
                      type="button"
                      onClick={handleDownloadImage}
                      disabled={isDownloadDisabled}
                      whileHover={isDownloadDisabled ? undefined : { scale: 1.03, y: -1 }}
                      whileTap={isDownloadDisabled ? undefined : { scale: 0.94, y: 1 }}
                      transition={{ type: "spring", stiffness: 500, damping: 25 }}
                      className={getBtnClass(
                        isDownloadDisabled,
                        "bg-[#FF8000]",
                        "hover:bg-[#e67300] shadow-[0_0_16px_rgba(255,128,0,0.28)] hover:shadow-[0_0_24px_rgba(255,128,0,0.45)]"
                      )}
                    >
                      {exportingAction === "download" ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : cooldowns.download ? (
                        <Check className="w-3.5 h-3.5 text-black shrink-0" />
                      ) : (
                        <Download className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-y-0.5 shrink-0" />
                      )}
                      <span>{cooldowns.download ? t.saved : t.savePng}</span>
                    </motion.button>

                    <motion.button
                      type="button"
                      onClick={handleNativeOrSocialShare}
                      disabled={isShareDisabled}
                      whileHover={isShareDisabled ? undefined : { scale: 1.03, y: -1 }}
                      whileTap={isShareDisabled ? undefined : { scale: 0.94, y: 1 }}
                      transition={{ type: "spring", stiffness: 500, damping: 25 }}
                      className={getBtnClass(
                        isShareDisabled,
                        "bg-[#00E054]",
                        "hover:bg-[#00c549] shadow-[0_0_16px_rgba(0,224,84,0.28)] hover:shadow-[0_0_24px_rgba(0,224,84,0.45)]"
                      )}
                    >
                      {exportingAction === "share" ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : cooldowns.share ? (
                        <Check className="w-3.5 h-3.5 text-black shrink-0" />
                      ) : (
                        <Share2 className="w-3.5 h-3.5 transition-transform duration-200 group-hover:scale-110 shrink-0" />
                      )}
                      <span>{cooldowns.share ? t.shared : t.shareCard}</span>
                    </motion.button>

                    <motion.button
                      type="button"
                      onClick={handleCopyLink}
                      disabled={isCopyDisabled}
                      whileHover={isCopyDisabled ? undefined : { scale: 1.03, y: -1 }}
                      whileTap={isCopyDisabled ? undefined : { scale: 0.94, y: 1 }}
                      transition={{ type: "spring", stiffness: 500, damping: 25 }}
                      className={getBtnClass(
                        isCopyDisabled,
                        "bg-[#40BCF4]",
                        "hover:bg-[#2aaae5] shadow-[0_0_16px_rgba(64,188,244,0.28)] hover:shadow-[0_0_24px_rgba(64,188,244,0.45)]"
                      )}
                    >
                      {cooldowns.copy ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-black shrink-0" />
                          <span>{t.copied}</span>
                        </>
                      ) : (
                        <>
                          <Link2 className="w-3.5 h-3.5 text-black transition-transform duration-200 group-hover:-rotate-12 shrink-0" />
                          <span>{t.copyLink}</span>
                        </>
                      )}
                    </motion.button>
                  </>
                );
              })()}
            </div>
          </motion.div>
        </div>

        {/* Slot Swap Picker Overlay (outside transformed card so fixed viewport works cleanly) */}
        {swappingSlotIndex !== null && remainingMovies.length > 0 && (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
            onClick={() => setSwappingSlotIndex(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.16, ease: "easeOut" }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[360px] bg-[#141A21] border border-[#2C3643] rounded-2xl p-4 shadow-2xl space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold tracking-[0.14em] text-[#00E054] uppercase">
                    {t.swapPickerHeader(swappingSlotIndex + 1)}
                  </div>
                  <div className="text-xs font-semibold text-white truncate mt-0.5">
                    {t.swapPickerReplacing(fanPosters[swappingSlotIndex]?.filmTitle || "")}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSwappingSlotIndex(null)}
                  aria-label={t.swapPickerCloseAria}
                  className="p-1.5 rounded-full bg-[#1B2228] text-white border border-[#2C3440] hover:bg-red-600 hover:border-red-600 transition-colors duration-150 cursor-pointer focus:outline-none shrink-0"
                >
                  <X className="w-3.5 h-3.5 text-white" />
                </button>
              </div>

              <div className="max-h-[290px] overflow-y-auto space-y-1.5 pr-1">
                {remainingMovies.map((candidate, offsetIdx) => (
                  <button
                    key={candidate.slug || `${candidate.filmTitle}-${offsetIdx}`}
                    type="button"
                    onClick={() => handleSwapPoster(swappingSlotIndex, offsetIdx)}
                    className="w-full flex items-center justify-between gap-3 p-2 rounded-xl bg-[#1B222A] hover:bg-[#222B35] border border-[#2A3542] hover:border-[#00E054]/60 transition-colors cursor-pointer text-left group"
                  >
                    <div className="flex items-center space-x-2.5 min-w-0">
                      <img
                        src={getCORSFriendlyUrl(candidate.posterUrl)}
                        alt={candidate.filmTitle}
                        crossOrigin="anonymous"
                        referrerPolicy="no-referrer"
                        className="w-8 h-12 rounded-md object-cover bg-[#11161C] border border-[#2F3B49] shrink-0"
                      />
                      <span className="text-xs font-semibold text-white line-clamp-2">
                        {candidate.filmTitle}
                      </span>
                    </div>
                    <ArrowLeftRight className="w-3.5 h-3.5 text-[#8FA4B8] group-hover:text-[#00E054] shrink-0 transition-colors" />
                  </button>
                ))}
              </div>
            </motion.div>
          </div>
        )}
      </div>
    </AnimatePresence>
  );
};
