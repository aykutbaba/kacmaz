"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { formatAgo } from "@/lib/format";
import type { StoreStatus } from "@/lib/queries";

function describe(status: StoreStatus, now: Date): string {
  const ago = status.updatedAt ? formatAgo(new Date(status.updatedAt), now) : null;
  switch (status.state) {
    case "first-run":
      return "İlk tarama sürüyor";
    case "scanning":
      return "Fiyatlar şu an taranıyor";
    case "error":
      return ago ? `Mağazaya ulaşılamıyor, fiyatlar ${ago} alındı` : "Mağazaya ulaşılamıyor";
    case "ok":
      return `Fiyatlar ${ago} tarandı`;
  }
}

/** Shows how current prices are and reloads the page content when a new scan lands. */
export function LiveStatus({ initial, renderedAt }: { initial: StoreStatus; renderedAt: string }) {
  const router = useRouter();
  const [status, setStatus] = useState(initial);
  const [now, setNow] = useState(() => new Date(renderedAt));

  useEffect(() => {
    let shown = initial;
    let timer: ReturnType<typeof setTimeout>;

    const check = async () => {
      let next: StoreStatus | null = null;
      try {
        const response = await fetch("/api/status");
        if (response.ok) next = (await response.json()) as StoreStatus;
      } catch {
        // Offline or restarting: keep the last known state and try again.
      }
      setNow(new Date());
      if (next) {
        setStatus(next);
        if (next.updatedAt !== shown.updatedAt || next.researched - shown.researched >= 20) {
          shown = next;
          router.refresh();
        }
      }
      timer = setTimeout(check, next?.updatedAt ? 45_000 : 3_000);
    };
    timer = setTimeout(check, initial.updatedAt ? 5_000 : 2_000);
    return () => clearTimeout(timer);
  }, [initial, router]);

  const busy = status.state === "scanning" || status.state === "first-run";
  return (
    <p className="flex items-center gap-2 text-[0.9375rem]">
      <span
        aria-hidden
        className={`size-2.5 shrink-0 rounded-full ${status.state === "error" ? "bg-no ring-2 ring-white" : "bg-tag"} ${busy ? "animate-pulse" : ""}`}
      />
      {describe(status, now)}
    </p>
  );
}

/** Live counter shown while the store is being read for the very first time. */
export function FirstScanCounter({ initial }: { initial: number }) {
  const [found, setFound] = useState(initial);
  useEffect(() => {
    const timer = setInterval(async () => {
      const response = await fetch("/api/status").catch(() => null);
      if (response?.ok) setFound(((await response.json()) as StoreStatus).found);
    }, 2_000);
    return () => clearInterval(timer);
  }, []);
  return <>{found.toLocaleString("tr-TR")}</>;
}
