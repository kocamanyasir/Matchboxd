"use client";

import React, { useState, useEffect, Suspense, useRef } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { MatchboxdHero } from "@/components/MatchboxdHero";
import { ComparisonResult, WatchlistItem } from "@/lib/types";
import { logComparisonToFirestore } from "@/lib/firebase-logger";
import { getApiUrl } from "@/lib/api-config";
import { collectWatchedSlugs } from "@/lib/letterboxd-urls";

const ShowreelMatch = dynamic(
  () => import("@/components/ShowreelMatch").then((m) => m.ShowreelMatch),
  { ssr: false }
);

const ComparisonDashboard = dynamic(
  () => import("@/components/ComparisonDashboard").then((m) => m.ComparisonDashboard),
  { ssr: false }
);

function MatchboxdApp() {
  const searchParams = useSearchParams();
  const [viewState, setViewState] = useState<"hero" | "showreel" | "dashboard">("hero");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [matchData, setMatchData] = useState<ComparisonResult | null>(null);
  const [prefetchedWatchlist, setPrefetchedWatchlist] = useState<WatchlistItem[] | null>(null);
  const [isWatchlistPrefetching, setIsWatchlistPrefetching] = useState(false);
  const hasAutoStartedRef = useRef(false);
  const matchAbortRef = useRef<AbortController | null>(null);
  const watchlistAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      matchAbortRef.current?.abort();
      watchlistAbortRef.current?.abort();
    };
  }, []);

  const handleStartMatch = async (u1: string, u2: string) => {
    hasAutoStartedRef.current = true;
    matchAbortRef.current?.abort();
    watchlistAbortRef.current?.abort();
    const matchController = new AbortController();
    matchAbortRef.current = matchController;

    setIsLoading(true);
    setError(null);
    setPrefetchedWatchlist(null);
    setIsWatchlistPrefetching(false);

    // Update query params in the browser URL so it can be copied/shared easily
    if (typeof window !== "undefined") {
      const newUrl = `/?user1=${encodeURIComponent(u1)}&user2=${encodeURIComponent(u2)}`;
      window.history.replaceState({ ...window.history.state }, "", newUrl);
    }

    try {
      const res = await fetch(getApiUrl("/api/match"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username1: u1, username2: u2 }),
        signal: matchController.signal,
      });

      const contentType = res.headers.get("content-type") || "";
      let data: (ComparisonResult & { error?: string }) | null = null;
      if (contentType.includes("application/json")) {
        data = await res.json();
      } else {
        const text = await res.text();
        try {
          data = JSON.parse(text);
        } catch {
          if (!res.ok) {
            throw new Error(`Sunucu geçici olarak yanıt veremiyor (HTTP ${res.status}). Lütfen tekrar deneyin.`);
          }
          throw new Error("Sunucudan geçersiz yanıt alındı.");
        }
      }

      if (!res.ok || !data) {
        throw new Error(data?.error || "Failed to compare profiles.");
      }

      if (matchController.signal.aborted) return;

      setMatchData(data);
      setViewState("showreel");

      void logComparisonToFirestore({
        user1: data.user1.username || u1,
        user2: data.user2.username || u2,
        matchScore: data.matchPercentage,
        sharedFilmCount: data.isGenreMatchFallback ? 0 : data.sharedMovies.length,
        status: "success",
      });

      // Prefetch watchlist recommendations in the background while Showreel plays
      if (!data.watchlistRecommendations || data.watchlistRecommendations.length === 0) {
        const watchlistController = new AbortController();
        watchlistAbortRef.current = watchlistController;
        setIsWatchlistPrefetching(true);
        const watchedSlugs = collectWatchedSlugs(data);
        fetch(getApiUrl("/api/watchlist"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            user1: data.user1.username,
            user2: data.user2.username,
            watchedSlugs,
          }),
          signal: watchlistController.signal,
        })
          .then((wRes) => (wRes.ok ? wRes.json() : null))
          .then((wData) => {
            if (watchlistController.signal.aborted) return;
            setPrefetchedWatchlist(Array.isArray(wData?.recommendations) ? wData.recommendations : []);
          })
          .catch((wErr: any) => {
            if (wErr?.name === "AbortError" || watchlistController.signal.aborted) return;
            setPrefetchedWatchlist([]);
          })
          .finally(() => {
            if (!watchlistController.signal.aborted) {
              setIsWatchlistPrefetching(false);
            }
          });
      }
    } catch (err: any) {
      if (err?.name === "AbortError" || matchController.signal.aborted) return;
      setError(err.message || "Something went wrong. Please check the usernames and try again.");
      void logComparisonToFirestore({
        user1: u1,
        user2: u2,
        matchScore: 0,
        sharedFilmCount: 0,
        status: "error",
      });
    } finally {
      if (matchAbortRef.current === matchController) {
        setIsLoading(false);
      }
    }
  };

  // URL Query Parameters Auto-load (?user1=...&user2=... or ?u1=...&u2=...)
  useEffect(() => {
    if (hasAutoStartedRef.current) return;
    const q1 = searchParams.get("user1") || searchParams.get("u1");
    const q2 = searchParams.get("user2") || searchParams.get("u2");

    if (q1 && q2) {
      hasAutoStartedRef.current = true;
      handleStartMatch(q1.trim(), q2.trim());
    }
  }, [searchParams]);

  const handleShowreelComplete = () => {
    setViewState("dashboard");
  };

  const handleReset = () => {
    matchAbortRef.current?.abort();
    watchlistAbortRef.current?.abort();
    setIsLoading(false);
    setIsWatchlistPrefetching(false);
    setPrefetchedWatchlist(null);
    setMatchData(null);
    setViewState("hero");
    setError(null);
    if (typeof window !== "undefined") {
      window.history.replaceState({ ...window.history.state }, "", "/");
    }
  };

  const paramUser1 = searchParams.get("user1") || searchParams.get("u1") || undefined;
  const paramUser2 = searchParams.get("user2") || searchParams.get("u2") || undefined;

  return (
    <main className="min-h-[100dvh] bg-[#14181C]">
      {viewState === "hero" && (
        <MatchboxdHero
          onStartMatch={handleStartMatch}
          isLoading={isLoading}
          error={error}
          initialUser1={paramUser1}
          initialUser2={paramUser2}
        />
      )}

      {viewState === "showreel" && matchData && (
        <ShowreelMatch
          posters={matchData.posters}
          sharedMovies={matchData.sharedMovies}
          topMatch={matchData.topMatch}
          hotTakes={matchData.hotTakes}
          user1Name={matchData.user1.username}
          user2Name={matchData.user2.username}
          user1DisplayName={matchData.user1.displayName}
          user2DisplayName={matchData.user2.displayName}
          user1AvatarUrl={matchData.user1.avatarUrl}
          user2AvatarUrl={matchData.user2.avatarUrl}
          onComplete={handleShowreelComplete}
          isGenreMatchFallback={matchData.isGenreMatchFallback}
        />
      )}

      {viewState === "dashboard" && matchData && (
        <ComparisonDashboard
          result={matchData}
          onReset={handleReset}
          prefetchedWatchlist={prefetchedWatchlist}
          isWatchlistPrefetching={isWatchlistPrefetching}
        />
      )}
    </main>
  );
}

export default function Home() {
  return (
    <Suspense
      fallback={
        <main className="min-h-[100dvh] bg-[#14181C] flex items-center justify-center">
          <div className="w-8 h-8 border-2 border-[#00E054] border-t-transparent rounded-full animate-spin" />
        </main>
      }
    >
      <MatchboxdApp />
    </Suspense>
  );
}
