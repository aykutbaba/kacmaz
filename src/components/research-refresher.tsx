"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

type Props = {
  productId: string;
  /** Comments are missing or old, so read the other sites right away. */
  needed: boolean;
  hasData: boolean;
  /** "12 dk önce" */
  lastRead: string | null;
};

export function ResearchRefresher({ productId, needed, hasData, lastRead }: Props) {
  const router = useRouter();
  const [attempt, setAttempt] = useState(0);
  const [phase, setPhase] = useState<"pending" | "done" | "failed">("pending");
  const [applying, startTransition] = useTransition();

  useEffect(() => {
    if (!needed) return;
    let cancelled = false;
    fetch(`/api/research/${productId}`, { method: "POST" })
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        if (cancelled) return;
        setPhase("done");
        startTransition(() => router.refresh());
      })
      .catch(() => {
        if (!cancelled) setPhase("failed");
      });
    return () => {
      cancelled = true;
    };
  }, [needed, productId, attempt, router]);

  if (phase === "failed") {
    return (
      <p role="status" className="flex flex-wrap items-center gap-x-4 gap-y-2">
        Diğer sitelere şu an ulaşılamadı.
        <button
          type="button"
          onClick={() => {
            setPhase("pending");
            setAttempt((n) => n + 1);
          }}
          className="bg-ink px-4 py-1.5 font-bold text-white hover:bg-field-dark"
        >
          Tekrar dene
        </button>
      </p>
    );
  }

  const reading = (needed && phase === "pending") || applying;
  if (reading && !hasData) {
    return (
      <div role="status" className="max-w-md">
        <p>Steam, Metacritic ve Bluesky okunuyor. Birkaç saniye sürer.</p>
        <div aria-hidden className="mt-3 h-1.5 overflow-hidden bg-line">
          <div className="-ml-[25%] h-full w-1/4 animate-sweep bg-field" />
        </div>
      </div>
    );
  }
  return (
    <p role="status" className="text-[0.9375rem] text-mute">
      {reading ? "Yeni yorumlara bakılıyor…" : lastRead && `Yorumlar ${lastRead} okundu.`}
    </p>
  );
}
