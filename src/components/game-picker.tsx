"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { formatPercent, formatPrice } from "@/lib/format";

type Suggestion = {
  productId: string;
  title: string;
  boxArt: string | null;
  price: number | null;
  discountPct: number;
};

/** Search box over the whole store; picking a game opens its verdict. */
export function GamePicker({ target }: { target: "home" | "page" }) {
  const router = useRouter();
  const listId = useId();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Suggestion[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const text = query.trim();
    if (text.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(text)}`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(String(response.status));
        setResults((await response.json()) as Suggestion[]);
        setFailed(false);
        setActive(0);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }, 180);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [query]);

  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  const choose = (game: Suggestion) => {
    setOpen(false);
    setQuery("");
    setResults(null);
    router.push(target === "home" ? `/?oyun=${game.productId}#alinir-mi` : `/oyun/${game.productId}`, {
      scroll: target === "page",
    });
  };

  const showing = open && query.trim().length >= 2 && (results !== null || failed);
  const items = results ?? [];

  return (
    <div ref={box} className="relative w-full">
      <input
        type="search"
        role="combobox"
        aria-label="Oyun ara"
        aria-expanded={showing}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showing && items[active] ? `${listId}-${active}` : undefined}
        autoComplete="off"
        placeholder="Oyun adı yaz, örneğin Forza Horizon"
        value={query}
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
          if (!showing || items.length === 0) return;
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setActive((active + 1) % items.length);
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActive((active - 1 + items.length) % items.length);
          } else if (event.key === "Enter") {
            event.preventDefault();
            choose(items[active]);
          }
        }}
        className="w-full border-2 border-ink bg-white px-4 py-3 text-lg placeholder:text-mute"
      />
      {showing && (
        <div className="absolute inset-x-0 top-full z-20 -mt-0.5 border-2 border-ink bg-white">
          {failed ? (
            <p className="px-4 py-3">Arama şu an çalışmıyor, birazdan tekrar dene.</p>
          ) : items.length === 0 ? (
            <p className="px-4 py-3">Mağazada bu adla oyun yok.</p>
          ) : (
            <ul id={listId} role="listbox" aria-label="Bulunan oyunlar">
              {items.map((game, index) => (
                <li
                  key={game.productId}
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={index === active}
                  onPointerMove={() => setActive(index)}
                  onClick={() => choose(game)}
                  className="flex cursor-pointer items-center gap-3 px-3 py-2 aria-selected:bg-tag"
                >
                  <span className="relative size-11 shrink-0 bg-line">
                    {game.boxArt && <Image src={game.boxArt} alt="" fill sizes="44px" className="object-cover" />}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-semibold">{game.title}</span>
                  <span className="shrink-0 text-[0.9375rem] tabular-nums">
                    {game.discountPct > 0 && <b className="mr-2">{formatPercent(game.discountPct)}</b>}
                    {game.price !== null && formatPrice(game.price)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
