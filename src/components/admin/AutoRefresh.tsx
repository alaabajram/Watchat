"use client";

// Refreshes the page's server data every few seconds while something runs in the background (e.g. Claude writing).

import { useRouter } from "next/navigation";
import { useEffect } from "react";

export function AutoRefresh({ every = 6000 }: { every?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => router.refresh(), every);
    return () => clearInterval(t);
  }, [router, every]);
  return null;
}
