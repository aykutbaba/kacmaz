import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { CatalogFilters } from "@/components/catalog-filters";
import { PriceTag } from "@/components/price-tag";
import { SiteFrame } from "@/components/site-frame";
import { PAGE_LENGTH, browseHref, parseFilters } from "@/lib/browse-options";
import { formatCount, formatPrice } from "@/lib/format";
import { browseGames, getGenres, getStoreCounts, getStoreStatus, type GameCard } from "@/lib/queries";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Tüm mağaza" };

function GameTile({ game }: { game: GameCard }) {
  return (
    <Link href={`/oyun/${game.productId}`} className="group flex h-full flex-col bg-white">
      <span className="relative block aspect-square overflow-hidden bg-line">
        {(game.boxArt ?? game.poster) && (
          <Image
            src={(game.boxArt ?? game.poster)!}
            alt=""
            fill
            sizes="(min-width: 1024px) 200px, (min-width: 640px) 25vw, 50vw"
            className="object-cover transition-transform duration-300 group-hover:scale-105"
          />
        )}
      </span>
      <span className="flex flex-1 flex-col gap-2 p-3">
        <span className="line-clamp-2 font-bold leading-tight group-hover:underline">{game.title}</span>
        <span className="mt-auto">
          {game.price === null ? (
            <span className="text-[0.9375rem] text-mute">Tek başına satılmıyor</span>
          ) : game.discountPct > 0 ? (
            <PriceTag price={game.price} msrp={game.msrp} discountPct={game.discountPct} size="sm" />
          ) : (
            <span className="font-semibold">{formatPrice(game.price)}</span>
          )}
        </span>
      </span>
    </Link>
  );
}

const PAGE_LINK = "border-2 border-ink px-5 py-2 font-bold hover:bg-ink hover:text-white";

export default async function StorePage({ searchParams }: PageProps<"/magaza">) {
  const filters = parseFilters(await searchParams);
  const now = new Date();
  const [status, counts, genres, { total, items }] = await Promise.all([
    getStoreStatus(),
    getStoreCounts(),
    getGenres(),
    browseGames(filters),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_LENGTH));

  return (
    <SiteFrame status={status} now={now} current="/magaza">
      <div className="bg-field text-white">
        <div className="page-width flex flex-wrap items-end justify-between gap-x-12 gap-y-3 pb-8 pt-6">
          <h1 className="display text-[clamp(3.5rem,9vw,7rem)]">Tüm mağaza</h1>
          <p className="max-w-[40ch] text-lg leading-snug">
            Xbox Türkiye mağazasındaki {formatCount(counts.total)} oyunun hepsi, {formatCount(counts.onSale)} tanesi
            indirimde.
          </p>
        </div>
      </div>
      <div className="page-width pb-24 pt-6">
        <CatalogFilters key={browseHref(filters, 1)} filters={filters} genres={genres} />
        <p role="status" className="mb-4 mt-6 text-mute">
          {total === 0 ? "Bu filtrelerle oyun bulunamadı." : `${formatCount(total)} oyun`}
          {pages > 1 && `, sayfa ${formatCount(filters.page)} / ${formatCount(pages)}`}
        </p>
        {total === 0 && (
          <Link href="/magaza" className={`inline-block ${PAGE_LINK}`}>
            Filtreleri temizle
          </Link>
        )}
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6 lg:gap-4">
          {items.map((game) => (
            <li key={game.productId}>
              <GameTile game={game} />
            </li>
          ))}
        </ul>
        {pages > 1 && (
          <nav aria-label="Sayfalar" className="mt-8 flex items-center justify-between gap-4">
            {filters.page > 1 ? (
              <Link href={browseHref(filters, filters.page - 1)} className={PAGE_LINK}>
                Önceki
              </Link>
            ) : (
              <span />
            )}
            {filters.page < pages && (
              <Link href={browseHref(filters, filters.page + 1)} className={PAGE_LINK}>
                Sonraki
              </Link>
            )}
          </nav>
        )}
      </div>
    </SiteFrame>
  );
}
