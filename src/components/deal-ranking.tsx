import Image from "next/image";
import Link from "next/link";
import { formatCount, formatDecimal, formatPercent, formatTimeLeft, isEndingSoon } from "@/lib/format";
import type { RankedDeal } from "@/lib/queries";
import { assess } from "@/lib/score";
import { includedIn } from "@/lib/store-labels";
import { PriceTag } from "./price-tag";

export const reportHref = (productId: string) => `/?oyun=${productId}#alinir-mi`;

/** The strongest ratings we have, short enough for a tile. */
function evidence(deal: RankedDeal): string {
  const parts: string[] = [];
  const r = deal.research;
  if (r?.steamTotal) parts.push(`Steam ${formatPercent(((r.steamPositive ?? 0) / r.steamTotal) * 100)}`);
  if (r?.metascore) parts.push(`Metacritic ${r.metascore}`);
  if (parts.length === 0 && deal.xboxRating) {
    parts.push(`Xbox ${formatDecimal(deal.xboxRating)} (${formatCount(deal.xboxRatingCount)} oy)`);
  }
  return parts.join(", ");
}

function Deadline({ deal, now, className = "" }: { deal: RankedDeal; now: Date; className?: string }) {
  if (!deal.saleEndsAt) return null;
  return (
    <span className={isEndingSoon(deal.saleEndsAt, now) ? `font-bold ${className}` : ""}>
      {formatTimeLeft(deal.saleEndsAt, now)}
    </span>
  );
}

function LeadTile({ deal, now }: { deal: RankedDeal; now: Date }) {
  const art = deal.poster ?? deal.boxArt;
  const passes = includedIn(deal.passes);
  return (
    <Link
      href={reportHref(deal.productId)}
      className="group relative flex aspect-[4/5] h-full w-full flex-col justify-end overflow-hidden bg-ink text-white sm:aspect-auto"
    >
      {art && (
        <Image
          src={art}
          alt=""
          fill
          preload
          sizes="(min-width: 1024px) 520px, (min-width: 640px) 66vw, 100vw"
          className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
      )}
      <span aria-hidden className="absolute inset-0 bg-linear-to-t from-ink from-15% via-ink/75 via-40% to-transparent to-70%" />
      <span className="display absolute left-0 top-0 bg-tag grid h-24 min-w-16 place-items-center px-4 pt-1 text-7xl text-ink">
        <span className="sr-only">Sıra </span>1
      </span>
      <PriceTag
        price={deal.price!}
        msrp={deal.msrp}
        discountPct={deal.discountPct}
        size="lg"
        className="absolute right-0 top-0"
      />
      <span className="relative flex flex-col items-start gap-3 p-5 sm:p-6">
        <span className="display text-5xl">
          {deal.title}
        </span>
        <span className="max-w-[40ch]">{assess(deal, deal.research, now).summary}</span>
        <span className="flex flex-wrap gap-x-4 text-[0.9375rem] text-white/85">
          <span>{evidence(deal)}</span>
          <Deadline deal={deal} now={now} className="text-tag" />
          {passes[0] && <span>{passes[0].within} var</span>}
        </span>
      </span>
    </Link>
  );
}

function RankTile({ deal, rank, now }: { deal: RankedDeal; rank: number; now: Date }) {
  const art = deal.boxArt ?? deal.poster;
  const passes = includedIn(deal.passes);
  return (
    <Link
      href={reportHref(deal.productId)}
      className="group grid h-full grid-cols-[7.5rem_1fr] bg-white sm:flex sm:flex-col"
    >
      <span className="relative block aspect-square self-start overflow-hidden bg-line sm:w-full">
        {art && (
          <Image
            src={art}
            alt=""
            fill
            sizes="(min-width: 1024px) 240px, (min-width: 640px) 33vw, 120px"
            className="object-cover transition-transform duration-300 group-hover:scale-105"
          />
        )}
        <span className="display absolute left-0 top-0 min-w-9 bg-ink px-2 pb-1 pt-1.5 text-center text-3xl text-white">
          <span className="sr-only">Sıra </span>
          {rank}
        </span>
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1.5 p-3 sm:pt-0">
        <PriceTag
          price={deal.price!}
          msrp={deal.msrp}
          discountPct={deal.discountPct}
          className="relative order-2 sm:order-none sm:-ml-3 sm:-mt-7 sm:mb-1"
        />
        <span className="line-clamp-2 text-lg font-bold leading-tight group-hover:underline">
          {deal.title}
        </span>
        <span className="order-3 mt-auto flex flex-wrap gap-x-3 text-[0.9375rem] leading-snug text-mute">
          <span>{evidence(deal)}</span>
          <Deadline deal={deal} now={now} className="text-no" />
          {passes[0] && <span className="text-field-dark">{passes[0].within} var</span>}
        </span>
      </span>
    </Link>
  );
}

/** One lead tile spanning two rows, then the rest in rank order. */
export function DealRanking({ deals, now }: { deals: RankedDeal[]; now: Date }) {
  return (
    <ol className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5 lg:gap-4">
      {deals.map((deal, index) => (
        <li
          key={deal.productId}
          className={
            index === 0
              ? "sm:col-span-2 sm:row-span-2"
              : // 21 tiles fill five columns evenly but leave one over in three.
                index === 21
                ? "sm:max-lg:hidden"
                : ""
          }
        >
          {index === 0 ? (
            <LeadTile deal={deal} now={now} />
          ) : (
            <RankTile deal={deal} rank={index + 1} now={now} />
          )}
        </li>
      ))}
    </ol>
  );
}
