"use client";

import React, { useState, useEffect, useMemo } from "react";
import QRCode from "qrcode";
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

function getDirectPreviewUrl(url: string | undefined): string {
  if (!url) return DEFAULT_AVATAR;
  if (url.startsWith("/") || url.startsWith("data:")) return url;
  return url.includes("ltrbxd.com/resized/avatar/")
    ? url.replace(/-\d+-\d+-\d+-\d+-crop\./, "-0-1000-0-1000-crop.")
    : url;
}

function getCORSFriendlyUrl(url: string | undefined): string {
  if (!url) return DEFAULT_AVATAR;
  if (url.startsWith("/") || url.startsWith("data:")) return url;
  const upgraded = getDirectPreviewUrl(url);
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
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>({
    width: 1024,
    height: 768,
  });
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  useEffect(() => {
    const updateSize = () =>
      setViewportSize({ width: window.innerWidth, height: window.innerHeight });
    updateSize();
    window.addEventListener("resize", updateSize);
    return () => window.removeEventListener("resize", updateSize);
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

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(shareUrl, {
      width: 160,
      margin: 1,
      errorCorrectionLevel: "M",
      color: {
        dark: "#11161C",
        light: "#FFFFFF",
      },
    })
      .then((dataUrl) => {
        if (!cancelled) setQrDataUrl(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [shareUrl]);

  // Pre-warm CORS-friendly assets in the background before the modal opens
  // so both modal preview and PNG export feel instant
  useEffect(() => {
    if (typeof window === "undefined") return;
    const urls = [
      getCORSFriendlyUrl(result.user1.avatarUrl),
      getCORSFriendlyUrl(result.user2.avatarUrl),
      ...orderedMovies.slice(0, 5).map((m) => getCORSFriendlyUrl(m.posterUrl)),
    ];
    const seen = new Set<string>();
    urls.forEach((url) => {
      if (!url || url === DEFAULT_AVATAR || seen.has(url)) return;
      seen.add(url);
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.referrerPolicy = "no-referrer";
      img.src = url;
    });
  }, [result.user1.avatarUrl, result.user2.avatarUrl, orderedMovies]);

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

  // Lock background scroll (both html & body) while open
  useEffect(() => {
    if (!isOpen) return;
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevHtmlOverscroll = html.style.overscrollBehavior;
    const prevBodyOverscroll = body.style.overscrollBehavior;

    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    html.style.overscrollBehavior = "none";
    body.style.overscrollBehavior = "none";

    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      html.style.overscrollBehavior = prevHtmlOverscroll;
      body.style.overscrollBehavior = prevBodyOverscroll;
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
      shareUrl,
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

  const handlePostOnX = () => {
    const score = result.scoreFormatted || `${result.matchPercentage}%`;
    const text = t.nativeShareText(result.user1.username, result.user2.username, score);
    const intentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(
      text
    )}&url=${encodeURIComponent(shareUrl)}`;

    window.open(intentUrl, "_blank", "noopener,noreferrer");

    // Also copy the PNG card to clipboard on supported browsers so user can paste (Ctrl+V) into the post
    if (typeof navigator !== "undefined" && navigator.clipboard && typeof ClipboardItem !== "undefined") {
      void generateCardBlob()
        .then((blob) => {
          if (!blob) return;
          return navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        })
        .catch(() => {});
    }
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
  const isSmallMobile = viewportSize.width < 430;
  const isMobileViewport = viewportSize.width < 768;
  const mobileScale =
    isMobileViewport && viewportSize.height > 0 && viewportSize.height < 690
      ? Math.max(0.74, Number(((viewportSize.height - 20) / 640).toFixed(3)))
      : 1;
  const fanCardWidth = isSmallMobile
    ? fanCount <= 3
      ? 72
      : fanCount === 4
      ? 64
      : 58
    : fanCount <= 3
    ? 88
    : fanCount === 4
    ? 80
    : fanCount === 5
    ? 74
    : Math.max(54, Math.round(84 - (fanCount - 3) * 4));
  const fanCardHeight = Math.round(fanCardWidth * 1.46);
  const maxFanSpan = isSmallMobile ? Math.max(220, viewportSize.width - 108) : 292;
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
      <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] overflow-hidden overscroll-none">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/80 backdrop-blur-sm"
        />

        {/* Modal Wrapper: Mobile vertical, Desktop horizontal (card center + expanding circle buttons right) */}
        <div
          style={mobileScale < 1 ? { transform: `scale(${mobileScale})`, transformOrigin: "center center" } : undefined}
          className="relative z-10 flex flex-col md:flex-row items-center justify-center gap-2 md:gap-4 w-full max-w-[400px] md:max-w-[460px]"
          onClick={(e) => e.stopPropagation()}
        >
          {/* 9:16 MATCH REPORT CARD */}
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.14, ease: "easeOut" }}
            className="relative w-full md:w-[400px] shrink-0 bg-[#11161C] border border-[#26303D] rounded-[20px] sm:rounded-[22px] p-3 sm:p-4 text-white shadow-2xl overflow-hidden space-y-2 sm:space-y-3 select-none"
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

              <div className="flex items-center gap-2">
                <div className="text-right leading-tight">
                  <div className="text-[9px] font-semibold tracking-[0.14em] text-[#8FA4B8] uppercase">
                    {t.reportTitleTop}
                  </div>
                  <div className="text-[9px] font-bold tracking-[0.12em] text-[#C8D6E5] uppercase">
                    {t.reportTitleBottom}
                  </div>
                </div>

                {/* Mobile Close Button inside Top Bar (0px extra vertical height) */}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={t.closeModalAria}
                  className="md:hidden w-7 h-7 rounded-full bg-[#1B2228]/90 text-[#C8D6E5] hover:text-white border border-[#2C3440] active:bg-red-600 active:border-red-600 flex items-center justify-center transition-colors duration-150 cursor-pointer focus:outline-none shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* CARD 1: VS AVATARS & SCORE */}
            <div className="relative z-10 bg-[#171F27] border border-[#2A3542] rounded-2xl px-3 sm:px-3.5 py-2.5 sm:py-4 shadow-inner">
              {/* Avatars + VS Connector */}
              <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-1">
                {/* User 1 */}
                <div className="flex flex-col items-center text-center min-w-0">
                  <div className="w-14 h-14 sm:w-[68px] sm:h-[68px] rounded-full border-2 border-[#00E054] shadow-[0_0_20px_rgba(0,224,84,0.35)] overflow-hidden bg-[#14181C]">
                    <img
                      src={getDirectPreviewUrl(result.user1.avatarUrl || DEFAULT_AVATAR)}
                      alt={result.user1.displayName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        const img = e.currentTarget;
                        const proxyUrl = getCORSFriendlyUrl(result.user1.avatarUrl);
                        if (!img.dataset.triedProxy && proxyUrl !== img.src && proxyUrl !== DEFAULT_AVATAR) {
                          img.dataset.triedProxy = "1";
                          img.src = proxyUrl;
                        } else {
                          img.src = DEFAULT_AVATAR;
                        }
                      }}
                    />
                  </div>
                  <span className="mt-1.5 text-xs sm:text-[13px] font-bold text-white truncate max-w-[116px]">
                    {result.user1.displayName}
                  </span>
                  <span className="text-[10px] text-[#8FA4B8] font-medium truncate max-w-[116px]">
                    @{result.user1.username}
                  </span>
                </div>

                {/* Connector Line + VS */}
                <div className="flex items-center pt-4 sm:pt-6">
                  <div className="w-4 sm:w-5 h-[1.5px] bg-gradient-to-r from-[#00E054]/80 to-[#2F3C4B]" />
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#222B35] border border-[#384656] flex items-center justify-center text-[10.5px] sm:text-[11px] font-extrabold text-[#DCE6F2] shadow-md shrink-0">
                    VS
                  </div>
                  <div className="w-4 sm:w-5 h-[1.5px] bg-gradient-to-l from-[#40BCF4]/80 to-[#2F3C4B]" />
                </div>

                {/* User 2 */}
                <div className="flex flex-col items-center text-center min-w-0">
                  <div className="w-14 h-14 sm:w-[68px] sm:h-[68px] rounded-full border-2 border-[#40BCF4] shadow-[0_0_20px_rgba(64,188,244,0.35)] overflow-hidden bg-[#14181C]">
                    <img
                      src={getDirectPreviewUrl(result.user2.avatarUrl || DEFAULT_AVATAR)}
                      alt={result.user2.displayName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        const img = e.currentTarget;
                        const proxyUrl = getCORSFriendlyUrl(result.user2.avatarUrl);
                        if (!img.dataset.triedProxy && proxyUrl !== img.src && proxyUrl !== DEFAULT_AVATAR) {
                          img.dataset.triedProxy = "1";
                          img.src = proxyUrl;
                        } else {
                          img.src = DEFAULT_AVATAR;
                        }
                      }}
                    />
                  </div>
                  <span className="mt-1.5 text-xs sm:text-[13px] font-bold text-white truncate max-w-[116px]">
                    {result.user2.displayName}
                  </span>
                  <span className="text-[10px] text-[#8FA4B8] font-medium truncate max-w-[116px]">
                    @{result.user2.username}
                  </span>
                </div>
              </div>

              {/* Left: Score & Pill | Right: Match Tier */}
              <div className="mt-2.5 sm:mt-3.5 flex items-center gap-3 sm:gap-3.5">
                <div className="flex flex-col items-start shrink-0 space-y-1.5">
                  <div className="text-[34px] sm:text-[42px] leading-none font-black text-white tracking-tight">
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
            <div className="relative z-10 bg-[#171F27] border border-[#2A3542] rounded-2xl p-2.5 sm:p-3.5 shadow-inner">
              <div className="flex items-center justify-between gap-2 mb-1.5 sm:mb-2">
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
                <div className="flex items-center justify-center py-1.5 sm:py-2 min-h-[116px] sm:min-h-[144px] overflow-visible">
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
                                src={getDirectPreviewUrl(movie.posterUrl)}
                                alt={movie.filmTitle}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                                onError={(e) => {
                                  const img = e.currentTarget;
                                  const proxyUrl = getCORSFriendlyUrl(movie.posterUrl);
                                  if (!img.dataset.triedProxy && proxyUrl !== img.src) {
                                    img.dataset.triedProxy = "1";
                                    img.src = proxyUrl;
                                  }
                                }}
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
              <div className="bg-[#171F27] border border-[#2A3542] rounded-xl px-2 py-2 flex flex-col items-center justify-center text-center min-w-0">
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

              <div className="bg-[#171F27] border border-[#2A3542] rounded-xl px-2 py-2 flex flex-col items-center justify-center text-center min-w-0">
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

              <div className="bg-[#171F27] border border-[#2A3542] rounded-xl px-2 py-2 flex flex-col items-center justify-center text-center min-w-0">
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

            {/* FOOTER BAR: QR CODE + CTA */}
            <div className="relative z-10 bg-[#171F27] border border-[#2A3542] rounded-2xl px-3 py-2 flex items-center space-x-3">
              <div
                className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 overflow-hidden ${
                  qrDataUrl
                    ? "bg-white border-white p-0.5"
                    : "bg-[#1C252E] border-[#2E3B4A]"
                }`}
              >
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="QR"
                    className="w-full h-full object-contain rounded-[4px]"
                  />
                ) : (
                  <span className="text-[11px] font-extrabold tracking-wider text-[#8FA4B8]">
                    QR
                  </span>
                )}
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

          {/* EXPORT & SHARE ACTIONS (Mobile: bottom 3-col, Desktop: right circular buttons expanding rightward on hover) */}
          <motion.div
            initial={{ opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.14, delay: 0.02 }}
            className="w-full md:w-11 md:overflow-visible shrink-0 flex flex-col justify-center"
          >
            <div className="grid grid-cols-2 md:flex md:flex-col md:items-start gap-2 md:gap-3">
              {(() => {
                const isDownloadDisabled = exportingAction !== null || cooldowns.download;
                const isShareDisabled = exportingAction !== null || cooldowns.share;
                const isCopyDisabled = cooldowns.copy;

                const getBtnClass = (
                  disabled: boolean,
                  isExpanded: boolean,
                  baseBg: string,
                  activeClasses: string
                ) =>
                  `flex items-center justify-center md:justify-start space-x-1 sm:space-x-2 md:space-x-0 ${baseBg} text-black font-bold text-[10.5px] sm:text-xs py-2.5 px-1.5 sm:px-3 md:p-0 rounded-xl md:rounded-full md:h-11 ${
                    isExpanded ? "md:w-[144px]" : "md:w-11 md:hover:w-[144px] md:focus-visible:w-[144px]"
                  } md:overflow-hidden transition-[width,background-color,box-shadow,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group select-none whitespace-nowrap focus:outline-none ${
                    disabled
                      ? "opacity-60 cursor-not-allowed shadow-none"
                      : `${activeClasses} cursor-pointer active:scale-95`
                  }`;

                const getLabelClass = (isExpanded: boolean) =>
                  `md:pr-4 ${
                    isExpanded
                      ? "md:opacity-100"
                      : "md:opacity-0 md:group-hover:opacity-100 md:group-focus-visible:opacity-100"
                  } md:transition-opacity md:duration-200 md:delay-75`;

                return (
                  <>
                    <button
                      type="button"
                      onClick={handleDownloadImage}
                      disabled={isDownloadDisabled}
                      title={t.savePng}
                      aria-label={t.savePng}
                      className={getBtnClass(
                        isDownloadDisabled,
                        cooldowns.download || exportingAction === "download",
                        "bg-[#FF8000]",
                        "hover:bg-[#e67300] shadow-[0_0_16px_rgba(255,128,0,0.28)] hover:shadow-[0_0_24px_rgba(255,128,0,0.45)]"
                      )}
                    >
                      <span className="flex items-center justify-center md:w-11 md:h-11 shrink-0">
                        {exportingAction === "download" ? (
                          <Loader2 className="w-3.5 h-3.5 md:w-4 md:h-4 animate-spin shrink-0" />
                        ) : cooldowns.download ? (
                          <Check className="w-3.5 h-3.5 md:w-4 md:h-4 text-black shrink-0" />
                        ) : (
                          <Download className="w-3.5 h-3.5 md:w-4 md:h-4 transition-transform duration-200 group-hover:translate-y-0.5 shrink-0" />
                        )}
                      </span>
                      <span className={getLabelClass(cooldowns.download || exportingAction === "download")}>
                        {cooldowns.download ? t.saved : t.savePng}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleNativeOrSocialShare}
                      disabled={isShareDisabled}
                      title={t.shareCard}
                      aria-label={t.shareCard}
                      className={getBtnClass(
                        isShareDisabled,
                        cooldowns.share || exportingAction === "share",
                        "bg-[#00E054]",
                        "hover:bg-[#00c549] shadow-[0_0_16px_rgba(0,224,84,0.28)] hover:shadow-[0_0_24px_rgba(0,224,84,0.45)]"
                      )}
                    >
                      <span className="flex items-center justify-center md:w-11 md:h-11 shrink-0">
                        {exportingAction === "share" ? (
                          <Loader2 className="w-3.5 h-3.5 md:w-4 md:h-4 animate-spin shrink-0" />
                        ) : cooldowns.share ? (
                          <Check className="w-3.5 h-3.5 md:w-4 md:h-4 text-black shrink-0" />
                        ) : (
                          <Share2 className="w-3.5 h-3.5 md:w-4 md:h-4 transition-transform duration-200 group-hover:scale-110 shrink-0" />
                        )}
                      </span>
                      <span className={getLabelClass(cooldowns.share || exportingAction === "share")}>
                        {cooldowns.share ? t.shared : t.shareCard}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleCopyLink}
                      disabled={isCopyDisabled}
                      title={t.copyLink}
                      aria-label={t.copyLink}
                      className={getBtnClass(
                        isCopyDisabled,
                        cooldowns.copy,
                        "bg-[#40BCF4]",
                        "hover:bg-[#2aaae5] shadow-[0_0_16px_rgba(64,188,244,0.28)] hover:shadow-[0_0_24px_rgba(64,188,244,0.45)]"
                      )}
                    >
                      <span className="flex items-center justify-center md:w-11 md:h-11 shrink-0">
                        {cooldowns.copy ? (
                          <Check className="w-3.5 h-3.5 md:w-4 md:h-4 text-black shrink-0" />
                        ) : (
                          <Link2 className="w-3.5 h-3.5 md:w-4 md:h-4 text-black transition-transform duration-200 group-hover:-rotate-12 shrink-0" />
                        )}
                      </span>
                      <span className={getLabelClass(cooldowns.copy)}>
                        {cooldowns.copy ? t.copied : t.copyLink}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handlePostOnX}
                      title={t.postOnX}
                      aria-label={t.postOnX}
                      className={getBtnClass(
                        false,
                        false,
                        "bg-white",
                        "hover:bg-[#E2E8F0] shadow-[0_0_16px_rgba(255,255,255,0.22)] hover:shadow-[0_0_24px_rgba(255,255,255,0.38)]"
                      )}
                    >
                      <span className="flex items-center justify-center md:w-11 md:h-11 shrink-0">
                        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 md:w-4 md:h-4 text-black transition-transform duration-200 group-hover:scale-110 shrink-0" fill="currentColor" aria-hidden="true">
                          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                        </svg>
                      </span>
                      <span className={getLabelClass(false)}>
                        {t.postOnX}
                      </span>
                    </button>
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
              className="w-full max-w-[360px] bg-[#14181C] border border-[#2C3440] rounded-2xl p-4 shadow-2xl space-y-3"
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
                    className="w-full flex items-center justify-between gap-3 p-2 rounded-xl bg-[#1B2228] hover:bg-[#242C34] border border-[#2C3440] hover:border-[#00E054]/60 transition-colors cursor-pointer text-left group"
                  >
                    <div className="flex items-center space-x-2.5 min-w-0">
                      <img
                        src={getDirectPreviewUrl(candidate.posterUrl)}
                        alt={candidate.filmTitle}
                        referrerPolicy="no-referrer"
                        className="w-8 h-12 rounded-md object-cover bg-[#11161C] border border-[#2F3B49] shrink-0"
                        onError={(e) => {
                          const img = e.currentTarget;
                          const proxyUrl = getCORSFriendlyUrl(candidate.posterUrl);
                          if (!img.dataset.triedProxy && proxyUrl !== img.src) {
                            img.dataset.triedProxy = "1";
                            img.src = proxyUrl;
                          }
                        }}
                      />
                      <span className="text-xs font-semibold text-white line-clamp-2">
                        {candidate.filmTitle}
                      </span>
                    </div>
                    <ArrowLeftRight className="w-3.5 h-3.5 text-[#9AB0C6] group-hover:text-[#00E054] shrink-0 transition-colors" />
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
