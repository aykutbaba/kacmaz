import type { DailyVotes } from "@/db/schema";
import { formatCount, formatDay } from "@/lib/format";

/** Daily Steam reviews for the last month, with the day the Xbox sale began marked. */
export function VoteChart({ days, saleStart }: { days: DailyVotes[]; saleStart: Date | null }) {
  const peak = Math.max(...days.map((d) => d.up + d.down), 1);
  const startDay = saleStart?.toISOString().slice(0, 10);
  const startIndex = startDay ? days.findIndex((d) => d.day >= startDay) : -1;
  const inSale = (index: number) => startIndex < 0 || index >= startIndex;
  const label = (day: string) => formatDay(new Date(`${day}T12:00:00Z`));
  const markerLeft = (startIndex / days.length) * 100;

  return (
    <figure>
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-6">
        <span className="font-bold">Steam’de günlük yorum sayısı</span>
        <span className="flex gap-4 text-[0.9375rem] text-mute">
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="size-3 bg-field" /> Olumlu
          </span>
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="size-3 bg-no" /> Olumsuz
          </span>
        </span>
      </figcaption>
      <div className={`relative ${startIndex > 0 ? "mt-3 pt-8" : "mt-3"}`}>
        {startIndex > 0 && (
          <div aria-hidden className="absolute bottom-0 top-0 border-l-2 border-ink" style={{ left: `${markerLeft}%` }}>
            <span
              className={`absolute top-0 whitespace-nowrap px-2 text-[0.9375rem] font-semibold leading-6 ${markerLeft > 55 ? "right-0" : "left-0"}`}
            >
              Xbox indirimi başladı
            </span>
          </div>
        )}
        <ol className="flex h-32 items-end">
          {days.map((d, index) => (
            <li
              key={d.day}
              title={`${label(d.day)}: ${formatCount(d.up)} olumlu, ${formatCount(d.down)} olumsuz`}
              className={`flex h-full flex-1 flex-col justify-end px-px hover:bg-line sm:px-0.5 ${inSale(index) ? "" : "opacity-45"}`}
            >
              <span className="sr-only">
                {label(d.day)}: {d.up} olumlu, {d.down} olumsuz
              </span>
              <span aria-hidden className="block bg-no" style={{ height: `${(d.down / peak) * 100}%` }} />
              <span aria-hidden className="block bg-field" style={{ height: `${(d.up / peak) * 100}%` }} />
            </li>
          ))}
        </ol>
      </div>
      <div aria-hidden className="flex justify-between border-t-2 border-ink pt-1 text-[0.9375rem] text-mute">
        <span>{label(days[0].day)}</span>
        <span>{label(days[days.length - 1].day)}</span>
      </div>
    </figure>
  );
}
