"use client";

import { useMemo, useState } from "react";
import { MASK } from "@/lib/clean-text";

export type Comment = {
  id: string;
  source: "steam" | "metacritic" | "bluesky";
  author: string;
  body: string;
  lang: "tr" | "en" | "other";
  rating: "up" | "mixed" | "down" | null;
  ratingLabel: string | null;
  detail: string | null;
  likes: number;
  url: string;
  /** Formatted on the server so both sides print the same date. */
  day: string;
  time: number;
};

const SOURCES = { steam: "Steam", metacritic: "Metacritic", bluesky: "Bluesky" };
const RATING_STYLE = { up: "text-field", mixed: "text-ink", down: "text-no" };
const STEP = 10;
const LONG = 420;

type Language = "tr" | "foreign" | "all";
type Mood = "all" | "up" | "down";

/** Useful comments first: a real verdict, liked by others, long enough to say something. */
const usefulness = (c: Comment) =>
  Math.min(Math.log2(c.likes + 1), 6) +
  Math.min(c.body.length, 600) / 120 +
  (c.rating ? 4 : 0) -
  (c.body.includes(MASK) ? 5 : 0);

const translateUrl = (text: string) =>
  `https://translate.google.com/?sl=auto&tl=tr&op=translate&text=${encodeURIComponent(text.slice(0, 1200))}`;

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; count: number }[];
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex border-2 border-ink">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          disabled={option.count === 0}
          onClick={() => onChange(option.value)}
          className="px-3 py-1.5 text-[0.9375rem] font-semibold hover:bg-line disabled:cursor-default disabled:text-mute/60 disabled:hover:bg-transparent aria-pressed:bg-ink aria-pressed:text-white [&+&]:border-l-2 [&+&]:border-ink"
        >
          {option.label} <span className="font-normal tabular-nums">{option.count}</span>
        </button>
      ))}
    </div>
  );
}

function CommentRow({ comment }: { comment: Comment }) {
  const [open, setOpen] = useState(false);
  const long = comment.body.length > LONG;
  const source = SOURCES[comment.source];

  return (
    <li className="grid gap-x-8 gap-y-2 border-t border-line py-5 md:grid-cols-[11rem_1fr]">
      <div className="flex flex-wrap items-baseline gap-x-3 text-[0.9375rem] leading-snug text-mute md:block">
        {comment.rating && (
          <p className={`font-bold ${RATING_STYLE[comment.rating]}`}>{comment.ratingLabel}</p>
        )}
        <p className="font-semibold text-ink">{source}</p>
        <p>{comment.day}</p>
        {comment.detail && <p>{comment.detail}</p>}
      </div>
      <div className="min-w-0">
        <p className="max-w-[68ch] whitespace-pre-line break-words" lang={comment.lang === "other" ? undefined : comment.lang}>
          {long && !open ? `${comment.body.slice(0, LONG).trimEnd()}…` : comment.body}
        </p>
        <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[0.9375rem] text-mute">
          <span className="max-w-[16rem] truncate">{comment.author}</span>
          {long && (
            <button type="button" onClick={() => setOpen(!open)} className="font-semibold text-ink underline underline-offset-2">
              {open ? "Kısalt" : "Devamını oku"}
            </button>
          )}
          {comment.lang !== "tr" && (
            <a href={translateUrl(comment.body)} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-ink">
              Türkçeye çevir
            </a>
          )}
          <a href={comment.url} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-ink">
            {source}’{comment.source === "bluesky" ? "da" : comment.source === "metacritic" ? "te" : "de"} gör
          </a>
        </p>
      </div>
    </li>
  );
}

export function CommentList({ comments, filters }: { comments: Comment[]; filters: boolean }) {
  const turkish = comments.filter((c) => c.lang === "tr").length;
  const [language, setLanguage] = useState<Language>(filters && turkish >= 3 ? "tr" : "all");
  const [mood, setMood] = useState<Mood>("all");
  const [order, setOrder] = useState<"useful" | "new">("useful");
  const [visible, setVisible] = useState(STEP);

  const inLanguage = useMemo(
    () =>
      comments.filter((c) => language === "all" || (language === "tr") === (c.lang === "tr")),
    [comments, language],
  );
  const shown = useMemo(
    () =>
      inLanguage
        .filter((c) => mood === "all" || c.rating === mood)
        .sort((a, b) => (order === "new" ? b.time - a.time : usefulness(b) - usefulness(a))),
    [inLanguage, mood, order],
  );
  const reset = () => setVisible(STEP);

  return (
    <>
      {filters && (
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <Choice
            label="Dil"
            value={language}
            onChange={(value) => {
              setLanguage(value);
              setMood("all");
              reset();
            }}
            options={[
              { value: "tr", label: "Türkçe", count: turkish },
              { value: "foreign", label: "Yabancı", count: comments.length - turkish },
              { value: "all", label: "Hepsi", count: comments.length },
            ]}
          />
          <Choice
            label="Görüş"
            value={mood}
            onChange={(value) => {
              setMood(value);
              reset();
            }}
            options={[
              { value: "all", label: "Tümü", count: inLanguage.length },
              { value: "up", label: "Olumlu", count: inLanguage.filter((c) => c.rating === "up").length },
              { value: "down", label: "Olumsuz", count: inLanguage.filter((c) => c.rating === "down").length },
            ]}
          />
          <label className="flex items-center gap-2 text-[0.9375rem]">
            Sıra
            <select
              value={order}
              onChange={(event) => {
                setOrder(event.target.value as typeof order);
                reset();
              }}
              className="border-2 border-ink bg-white px-2 py-1.5 font-semibold"
            >
              <option value="useful">Öne çıkanlar</option>
              <option value="new">En yeni</option>
            </select>
          </label>
        </div>
      )}
      <ul className="border-b border-line">
        {shown.slice(0, visible).map((comment) => (
          <CommentRow key={comment.id} comment={comment} />
        ))}
      </ul>
      {shown.length > visible && (
        <button
          type="button"
          onClick={() => setVisible((n) => n + STEP)}
          className="mt-5 border-2 border-ink px-5 py-2 font-bold hover:bg-ink hover:text-white"
        >
          {Math.min(STEP, shown.length - visible)} yorum daha göster
        </button>
      )}
    </>
  );
}
