"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  CheckCircle2,
  AlertCircle,
  Loader2,
  ExternalLink,
  Copy,
  Check,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { extractCleanUsername } from "@/lib/username-utils";
import { getApiUrl } from "@/lib/api-config";
import { HERO_TRANSLATIONS, translateHeroError } from "@/lib/i18n";
import { useLanguage } from "./LanguageProvider";

// İletişim bilgilerini buradan kolayca güncelleyebilirsin
const CONTACT_CONFIG = {
  email: "matchboxdapp@gmail.com",
  letterboxdHandle: "yasirkocaman",
  letterboxdUrl: "https://letterboxd.com/yasirkocaman/",
  socialHandle: "@matchboxdapp",
  socialUrl: "https://x.com/",
};

interface MatchboxdHeroProps {
  onStartMatch: (user1: string, user2: string) => void;
  isLoading: boolean;
  error?: string | null;
  initialUser1?: string;
  initialUser2?: string;
}

type ValidationStatus = "idle" | "checking" | "valid" | "invalid";

export const MatchboxdHero: React.FC<MatchboxdHeroProps> = ({
  onStartMatch,
  isLoading,
  error,
  initialUser1,
  initialUser2,
}) => {
  const [username1, setUsername1] = useState(initialUser1 || "yasirkocaman");
  const [status1, setStatus1] = useState<ValidationStatus>("idle");
  const [error1, setError1] = useState<string | null>(null);

  const [username2, setUsername2] = useState(initialUser2 || "ssudergull");
  const [status2, setStatus2] = useState<ValidationStatus>("idle");
  const [error2, setError2] = useState<string | null>(null);
  const { language, setLanguage } = useLanguage();
  const t = HERO_TRANSLATIONS[language];
  const [isContactOpen, setIsContactOpen] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const contactWrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isContactOpen) return;
    const handleOutside = (e: PointerEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (contactWrapperRef.current && target && !contactWrapperRef.current.contains(target)) {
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

  const handleCopyEmail = () => {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(CONTACT_CONFIG.email).catch(() => {});
    }
    setCopiedEmail(true);
    setTimeout(() => setCopiedEmail(false), 1800);
  };

  const timer1Ref = useRef<NodeJS.Timeout | null>(null);
  const timer2Ref = useRef<NodeJS.Timeout | null>(null);
  const reqId1Ref = useRef(0);
  const reqId2Ref = useRef(0);

  useEffect(() => {
    if (initialUser1) setUsername1(initialUser1);
    if (initialUser2) setUsername2(initialUser2);
  }, [initialUser1, initialUser2]);

  useEffect(() => {
    return () => {
      if (timer1Ref.current) clearTimeout(timer1Ref.current);
      if (timer2Ref.current) clearTimeout(timer2Ref.current);
    };
  }, []);

  const [quoteIndex, setQuoteIndex] = useState<number | null>(null);

  useEffect(() => {
    if (!isLoading) {
      setQuoteIndex(null);
      return;
    }

    setQuoteIndex(null);
    const totalQuotes = HERO_TRANSLATIONS.en.loadingQuotes.length;

    const interval = setInterval(() => {
      setQuoteIndex((prev) => {
        if (totalQuotes <= 1) return 0;
        let nextIndex = Math.floor(Math.random() * totalQuotes);
        if (prev !== null && nextIndex === prev) {
          nextIndex = (nextIndex + 1) % totalQuotes;
        }
        return nextIndex;
      });
    }, 2600);

    return () => clearInterval(interval);
  }, [isLoading]);

  const loadingQuote =
    quoteIndex === null ? t.initialLoadingQuote : t.loadingQuotes[quoteIndex] || t.initialLoadingQuote;

  const validateUser = useCallback(
    async (
      rawInput: string,
      reqIdRef: React.MutableRefObject<number>,
      setStatus: (s: ValidationStatus) => void,
      setErrorMsg: (e: string | null) => void,
      setUsernameState?: (u: string) => void
    ) => {
      const requestId = ++reqIdRef.current;
      let clean = rawInput.trim();
      if (!clean.includes("boxd.it")) {
        clean = extractCleanUsername(rawInput);
      }
      if (!clean) {
        setStatus("idle");
        setErrorMsg(null);
        return;
      }

      setStatus("checking");
      setErrorMsg(null);

      try {
        const res = await fetch(getApiUrl(`/api/validate-username?username=${encodeURIComponent(clean)}`));
        const data = await res.json();

        // Ignore stale validation response if a newer input/blur triggered another check
        if (reqIdRef.current !== requestId) return;

        if (data.valid) {
          setStatus(data.unverified ? "idle" : "valid");
          setErrorMsg(null);
          if (data.username && setUsernameState) {
            setUsernameState(data.username);
          }
        } else {
          setStatus("invalid");
          setErrorMsg(data.error || `No Letterboxd profile found for @${clean}.`);
        }
      } catch {
        if (reqIdRef.current !== requestId) return;
        // Transient network error: don't show a false green check, keep idle so user can still submit
        setStatus("idle");
        setErrorMsg(null);
      }
    },
    []
  );

  useEffect(() => {
    const startUser1 = (initialUser1 || "yasirkocaman").trim();
    const startUser2 = (initialUser2 || "ssudergull").trim();
    if (startUser1) {
      validateUser(startUser1, reqId1Ref, setStatus1, setError1, setUsername1);
    }
    if (startUser2) {
      validateUser(startUser2, reqId2Ref, setStatus2, setError2, setUsername2);
    }
  }, [initialUser1, initialUser2, validateUser]);

  // If /api/match reports a specific @username as missing/private, clear any stale green tick
  useEffect(() => {
    if (!error) return;
    const mentionMatch = error.match(/@([a-zA-Z0-9_-]+)/);
    if (!mentionMatch) return;
    const failedUser = mentionMatch[1].toLowerCase();
    if (extractCleanUsername(username1).toLowerCase() === failedUser) {
      setStatus1("invalid");
    }
    if (extractCleanUsername(username2).toLowerCase() === failedUser) {
      setStatus2("invalid");
    }
  }, [error, username1, username2]);

  // Debounced input handlers with auto URL handle extraction
  const handleUsername1Change = (val: string) => {
    let clean = val;
    if (!val.includes("boxd.it") && (val.includes("letterboxd.com/") || val.startsWith("@") || val.startsWith("http"))) {
      clean = extractCleanUsername(val);
    }
    reqId1Ref.current += 1;
    setUsername1(clean);
    setStatus1("idle");
    setError1(null);

    if (timer1Ref.current) clearTimeout(timer1Ref.current);
    if (clean.trim()) {
      timer1Ref.current = setTimeout(() => {
        validateUser(clean, reqId1Ref, setStatus1, setError1, setUsername1);
      }, 500);
    }
  };

  const handleUsername2Change = (val: string) => {
    let clean = val;
    if (!val.includes("boxd.it") && (val.includes("letterboxd.com/") || val.startsWith("@") || val.startsWith("http"))) {
      clean = extractCleanUsername(val);
    }
    reqId2Ref.current += 1;
    setUsername2(clean);
    setStatus2("idle");
    setError2(null);

    if (timer2Ref.current) clearTimeout(timer2Ref.current);
    if (clean.trim()) {
      timer2Ref.current = setTimeout(() => {
        validateUser(clean, reqId2Ref, setStatus2, setError2, setUsername2);
      }, 500);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean1 = username1.trim();
    const clean2 = username2.trim();
    if (!clean1 || !clean2) return;
    if (status1 === "invalid" || status2 === "invalid" || status1 === "checking" || status2 === "checking") {
      return;
    }
    onStartMatch(clean1, clean2);
  };

  const isFormDisabled =
    isLoading ||
    !username1.trim() ||
    !username2.trim() ||
    status1 === "invalid" ||
    status2 === "invalid" ||
    status1 === "checking" ||
    status2 === "checking";

  return (
    <div className="relative min-h-[100dvh] w-full bg-[#14181C] text-white flex flex-col justify-between items-center px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] select-none">
      {/* Top-Right 35mm Film Strip Contact Menu */}
      <div
        ref={contactWrapperRef}
        className="absolute top-[max(1rem,env(safe-area-inset-top))] right-4 sm:right-6 z-40 w-[272px] sm:w-[288px]"
      >
        <div
          className={`w-full rounded-xl bg-[#14181C]/95 backdrop-blur-md border overflow-hidden shadow-2xl transition-colors duration-200 ${
            isContactOpen
              ? "border-[#00E054]/70 shadow-[0_0_20px_rgba(0,224,84,0.22)]"
              : "border-[#2C3440] hover:border-[#00E054]/50"
          }`}
        >
          {/* Top Film Frame: Contact Us Trigger (with matching left/right sprocket holes) */}
          <button
            type="button"
            onClick={() => setIsContactOpen((prev) => !prev)}
            aria-expanded={isContactOpen}
            className={`relative w-full flex items-center justify-center px-6 py-2.5 bg-[#1B2228]/90 hover:bg-[#1B2228] text-xs font-semibold tracking-wide transition-colors duration-150 cursor-pointer focus:outline-none ${
              isContactOpen ? "text-white border-b border-[#2C3440]" : "text-[#9AB0C6] hover:text-white"
            }`}
          >
            {/* Button Left & Right Sprocket Holes */}
            <span
              aria-hidden="true"
              className="absolute inset-y-0 left-0 w-4 bg-[#1B2228] border-r border-[#2C3440]/80 flex flex-col justify-center gap-1 items-center pointer-events-none"
            >
              <span className="w-2 h-2 rounded-[2px] bg-[#14181C] border border-[#2C3440]" />
              <span className="w-2 h-2 rounded-[2px] bg-[#14181C] border border-[#2C3440]" />
            </span>
            <span
              aria-hidden="true"
              className="absolute inset-y-0 right-0 w-4 bg-[#1B2228] border-l border-[#2C3440]/80 flex flex-col justify-center gap-1 items-center pointer-events-none"
            >
              <span className="w-2 h-2 rounded-[2px] bg-[#14181C] border border-[#2C3440]" />
              <span className="w-2 h-2 rounded-[2px] bg-[#14181C] border border-[#2C3440]" />
            </span>

            <span>{t.contactButton}</span>
          </button>

          {/* Unrolling / Rewinding Film Strip Body */}
          <AnimatePresence initial={false}>
            {isContactOpen && (
              <motion.div
                initial={{ height: 0, opacity: 0.75 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0.75 }}
                transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
                className="relative w-full overflow-hidden"
              >
                {/* Continuous Left & Right 35mm Film Sprocket Tracks */}
                <div
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 w-4 bg-[#1B2228] border-r border-[#2C3440]/80 flex flex-col justify-between py-2 items-center pointer-events-none"
                >
                  {Array.from({ length: 9 }).map((_, idx) => (
                    <span
                      key={`l-${idx}`}
                      className="w-2 h-2 rounded-[2px] bg-[#14181C] border border-[#2C3440]"
                    />
                  ))}
                </div>
                <div
                  aria-hidden="true"
                  className="absolute inset-y-0 right-0 w-4 bg-[#1B2228] border-l border-[#2C3440]/80 flex flex-col justify-between py-2 items-center pointer-events-none"
                >
                  {Array.from({ length: 9 }).map((_, idx) => (
                    <span
                      key={`r-${idx}`}
                      className="w-2 h-2 rounded-[2px] bg-[#14181C] border border-[#2C3440]"
                    />
                  ))}
                </div>

                {/* Inner Reel (slides down on open, rewinds upward on close) */}
                <motion.div
                  initial={{ y: -28 }}
                  animate={{ y: 0 }}
                  exit={{ y: -28 }}
                  transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
                  className="px-4 py-1 divide-y divide-[#2C3440]"
                >
                  {/* Frame 1: Gmail */}
                  <button
                    type="button"
                    onClick={handleCopyEmail}
                    className="w-full flex items-center justify-between gap-2 px-2 py-2.5 hover:bg-[#1B2228] transition-colors cursor-pointer text-left group rounded-md"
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
                          {t.contactEmailLabel}
                        </div>
                        <div className="text-[11.5px] font-semibold text-white truncate">
                          {copiedEmail ? t.contactCopied : CONTACT_CONFIG.email}
                        </div>
                      </div>
                    </div>
                    <span className="shrink-0 text-[#9AB0C6] group-hover:text-white transition-colors">
                      {copiedEmail ? <Check className="w-3.5 h-3.5 text-[#00E054]" /> : <Copy className="w-3.5 h-3.5" />}
                    </span>
                  </button>

                  {/* Frame 2: Letterboxd */}
                  <a
                    href={CONTACT_CONFIG.letterboxdUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2.5 hover:bg-[#1B2228] transition-colors cursor-pointer text-left group rounded-md"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-7 h-7 rounded-lg overflow-hidden bg-[#14181C] border border-[#2C3440] flex items-center justify-center shrink-0">
                        <svg viewBox="0 0 24 24" className="w-6 h-6" aria-hidden="true">
                          <circle cx="6" cy="12" r="2.7" fill="#FF8000" />
                          <circle cx="12" cy="12" r="2.7" fill="#00E054" />
                          <circle cx="18" cy="12" r="2.7" fill="#40BCF4" />
                        </svg>
                      </span>
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[#9AB0C6]">
                          {t.contactLetterboxdLabel}
                        </div>
                        <div className="text-xs font-semibold text-white truncate">
                          @{CONTACT_CONFIG.letterboxdHandle}
                        </div>
                      </div>
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0 text-[#9AB0C6] group-hover:text-white transition-colors" />
                  </a>

                  {/* Frame 3: X / Twitter */}
                  <a
                    href={CONTACT_CONFIG.socialUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2.5 hover:bg-[#1B2228] transition-colors cursor-pointer text-left group rounded-md"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-7 h-7 rounded-lg overflow-hidden bg-black border border-[#2C3440] flex items-center justify-center shrink-0">
                        <svg viewBox="0 0 24 24" className="w-4 h-4 text-white" fill="currentColor" aria-hidden="true">
                          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                        </svg>
                      </span>
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[#9AB0C6]">
                          {t.contactSocialLabel}
                        </div>
                        <div className="text-xs font-semibold text-white truncate">
                          {CONTACT_CONFIG.socialHandle}
                        </div>
                      </div>
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0 text-[#9AB0C6] group-hover:text-white transition-colors" />
                  </a>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Cinematic Ambient Glow Background */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-gradient-to-tr from-[#FF8000]/10 via-[#00E054]/10 to-[#40BCF4]/10 rounded-full blur-[140px] opacity-40 animate-pulse-glow" />
      </div>

      {/* Main Container */}
      <div className="relative z-10 my-auto w-full max-w-md flex flex-col items-center">
        {/* Letterboxd 3-Dots Logo & Matchboxd Title */}
        <div className="flex items-center space-x-3 mb-3">
          <div className="flex items-center space-x-1.5">
            <span className="w-4 h-4 rounded-full bg-[#FF8000] shadow-[0_0_10px_rgba(255,128,0,0.5)]" />
            <span className="w-4 h-4 rounded-full bg-[#00E054] shadow-[0_0_10px_rgba(0,224,84,0.5)]" />
            <span className="w-4 h-4 rounded-full bg-[#40BCF4] shadow-[0_0_10px_rgba(64,188,244,0.5)]" />
          </div>
          <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight text-white font-sans">
            Matchboxd
          </h1>
        </div>

        {/* Subtitle */}
        <p className="text-[#9AB0C6] text-center text-sm md:text-base mb-6 sm:mb-8 font-medium px-2">
          {t.subtitle}
        </p>

        {/* Input Card Container */}
        <div className="w-full min-h-[300px] bg-[#1B2228]/80 backdrop-blur-md border border-[#2C3440] rounded-xl p-5 sm:p-6 shadow-2xl flex flex-col justify-center space-y-5">
          {error && (
            <div className="flex items-center space-x-2 bg-red-900/30 border border-red-500/40 text-red-200 text-xs rounded-lg p-3">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
              <span>{translateHeroError(error, language)}</span>
            </div>
          )}

          {isLoading ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-4 py-4">
              <div className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 rounded-full bg-[#00E054] animate-bounce [animation-delay:-0.3s]"></span>
                <span className="w-3.5 h-3.5 rounded-full bg-[#FF8000] animate-bounce [animation-delay:-0.15s]"></span>
                <span className="w-3.5 h-3.5 rounded-full bg-[#40BCF4] animate-bounce"></span>
              </div>
              <div className="min-h-[3.75rem] flex items-center justify-center px-4 text-center">
                <AnimatePresence mode="wait">
                  <motion.p
                    key={loadingQuote}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.35 }}
                    className="text-[#9AB0C6] text-sm font-medium tracking-wide text-center leading-relaxed max-w-sm sm:max-w-md pb-1"
                  >
                    {loadingQuote}
                  </motion.p>
                </AnimatePresence>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* First Username */}
              <div className="space-y-1.5">
                <label
                  htmlFor="first-profile-input"
                  className="block text-xs font-semibold text-[#9AB0C6] tracking-wide"
                >
                  {t.firstProfileLabel}
                </label>
                <div className="relative flex items-center">
                  <input
                    id="first-profile-input"
                    type="text"
                    value={username1}
                    placeholder={t.inputPlaceholder}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    onChange={(e) => handleUsername1Change(e.target.value)}
                    onBlur={() => {
                      if (timer1Ref.current) clearTimeout(timer1Ref.current);
                      if (username1.trim() && status1 !== "valid" && status1 !== "checking") {
                        validateUser(username1, reqId1Ref, setStatus1, setError1, setUsername1);
                      }
                    }}
                    required
                    className={`w-full bg-[#242C34] text-white text-base sm:text-sm rounded-lg pl-4 pr-10 py-3 border transition-all focus:outline-none select-text ${
                      status1 === "invalid"
                        ? "border-red-500/80 focus:border-red-500 focus:ring-1 focus:ring-red-500"
                        : status1 === "valid"
                        ? "border-[#00E054] focus:border-[#00E054] focus:ring-1 focus:ring-[#00E054]"
                        : "border-[#2C3440] focus:border-[#00E054] focus:ring-1 focus:ring-[#00E054]"
                    }`}
                  />
                  <div className="absolute right-3 flex items-center">
                    {status1 === "checking" && (
                      <Loader2 className="w-4 h-4 animate-spin text-[#9AB0C6] pointer-events-none" />
                    )}
                    {status1 === "valid" && (
                      <div
                        tabIndex={0}
                        aria-label={t.profileVerified}
                        className="relative group cursor-pointer flex items-center focus:outline-none"
                        title={t.profileVerified}
                      >
                        <CheckCircle2 className="w-4 h-4 text-[#00E054]" />
                        <div className="absolute right-0 bottom-full mb-2 hidden group-hover:flex group-focus-within:flex items-center space-x-1 bg-[#14181C] border border-[#00E054]/50 text-[#00E054] text-[11px] font-bold px-2.5 py-1 rounded-md shadow-xl whitespace-nowrap z-30 animate-fadeIn pointer-events-none">
                          <span>{t.profileVerified}</span>
                        </div>
                      </div>
                    )}
                    {status1 === "invalid" && (
                      <AlertCircle className="w-4 h-4 text-red-400 pointer-events-none" />
                    )}
                  </div>
                </div>
                {status1 === "invalid" && error1 && (
                  <p className="text-xs text-red-400 font-medium mt-1.5 flex items-center space-x-1 animate-fadeIn">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{translateHeroError(error1, language)}</span>
                  </p>
                )}
              </div>

              {/* Second Username */}
              <div className="space-y-1.5">
                <label
                  htmlFor="second-profile-input"
                  className="block text-xs font-semibold text-[#9AB0C6] tracking-wide"
                >
                  {t.secondProfileLabel}
                </label>
                <div className="relative flex items-center">
                  <input
                    id="second-profile-input"
                    type="text"
                    value={username2}
                    placeholder={t.inputPlaceholder}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    onChange={(e) => handleUsername2Change(e.target.value)}
                    onBlur={() => {
                      if (timer2Ref.current) clearTimeout(timer2Ref.current);
                      if (username2.trim() && status2 !== "valid" && status2 !== "checking") {
                        validateUser(username2, reqId2Ref, setStatus2, setError2, setUsername2);
                      }
                    }}
                    required
                    className={`w-full bg-[#242C34] text-white text-base sm:text-sm rounded-lg pl-4 pr-10 py-3 border transition-all focus:outline-none select-text ${
                      status2 === "invalid"
                        ? "border-red-500/80 focus:border-red-500 focus:ring-1 focus:ring-red-500"
                        : status2 === "valid"
                        ? "border-[#00E054] focus:border-[#00E054] focus:ring-1 focus:ring-[#00E054]"
                        : "border-[#2C3440] focus:border-[#00E054] focus:ring-1 focus:ring-[#00E054]"
                    }`}
                  />
                  <div className="absolute right-3 flex items-center">
                    {status2 === "checking" && (
                      <Loader2 className="w-4 h-4 animate-spin text-[#9AB0C6] pointer-events-none" />
                    )}
                    {status2 === "valid" && (
                      <div
                        tabIndex={0}
                        aria-label={t.profileVerified}
                        className="relative group cursor-pointer flex items-center focus:outline-none"
                        title={t.profileVerified}
                      >
                        <CheckCircle2 className="w-4 h-4 text-[#00E054]" />
                        <div className="absolute right-0 bottom-full mb-2 hidden group-hover:flex group-focus-within:flex items-center space-x-1 bg-[#14181C] border border-[#00E054]/50 text-[#00E054] text-[11px] font-bold px-2.5 py-1 rounded-md shadow-xl whitespace-nowrap z-30 animate-fadeIn pointer-events-none">
                          <span>{t.profileVerified}</span>
                        </div>
                      </div>
                    )}
                    {status2 === "invalid" && (
                      <AlertCircle className="w-4 h-4 text-red-400 pointer-events-none" />
                    )}
                  </div>
                </div>
                {status2 === "invalid" && error2 && (
                  <p className="text-xs text-red-400 font-medium mt-1.5 flex items-center space-x-1 animate-fadeIn">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{translateHeroError(error2, language)}</span>
                  </p>
                )}
              </div>

              {/* Subtext info guide */}
              <p className="text-[11px] text-[#9AB0C6]/80 font-normal text-center pt-1 italic leading-relaxed">
                {t.helperText}
              </p>

              {/* Match Button */}
              <button
                type="submit"
                disabled={isFormDisabled}
                className="w-full bg-[#2C3440] hover:bg-[#00E054] active:bg-[#00E054] hover:text-black active:text-black text-[#9AB0C6] hover:font-bold text-sm font-medium py-3.5 sm:py-3 px-4 rounded-lg transition-all duration-200 flex items-center justify-center space-x-2 disabled:opacity-50 disabled:cursor-not-allowed group shadow-md cursor-pointer"
              >
                <span>{t.compareButton}</span>
              </button>
            </form>
          )}
        </div>

        {/* Mini Language Switcher Box */}
        <div className="w-full flex justify-end mt-2.5">
          <div
            role="group"
            aria-label={t.languageSelectorLabel}
            className="inline-flex items-center p-[3px] rounded-lg bg-[#1B2228]/95 border border-[#2C3440] shadow-md"
          >
            {(["en", "tr"] as const).map((lang) => {
              const isSelected = language === lang;
              return (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setLanguage(lang)}
                  className={`relative px-2.5 py-1 rounded-md text-[10.5px] font-bold tracking-wider uppercase transition-colors duration-200 cursor-pointer focus:outline-none ${
                    isSelected ? "text-[#00E054]" : "text-[#9AB0C6] hover:text-white"
                  }`}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="hero-lang-pill"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-md bg-[#00E054]/15 border border-[#00E054]/45 shadow-sm"
                    />
                  )}
                  <span className="relative z-10">{lang.toUpperCase()}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Mandatory Footer Disclaimer */}
      <footer className="relative z-10 text-[#9AB0C6]/60 text-xs text-center mt-6">
        {t.footerDisclaimer}
      </footer>
    </div>
  );
};
