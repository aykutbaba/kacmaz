import Image from "next/image";
import Link from "next/link";
import type { Mention } from "@/db/schema";
import { formatAgo, formatCount, formatDay, formatFullDate, formatSince, formatTimeLeft } from "@/lib/format";
import { maskProfanity, tidyComment } from "@/lib/clean-text";
import type { GameReport } from "@/lib/queries";
import { needsResearch } from "@/lib/research";
import { assess, type Verdict } from "@/lib/score";
import { includedIn, platformNames } from "@/lib/store-labels";
import { storeUrl } from "@/lib/xbox";
import { CommentList, type Comment } from "./comment-list";
import { PriceTag } from "./price-tag";
import { ResearchRefresher } from "./research-refresher";
import { VoteChart } from "./vote-chart";

const VERDICT_STYLE: Record<Verdict, string> = {
  kacirma: "bg-field text-white",
  alinir: "bg-field text-white",
  ucretsiz: "bg-field text-white",
  meraklisina: "bg-tag text-ink",
  bekle: "bg-tag text-ink",
  alma: "bg-no text-white",
  belirsiz: "bg-line text-ink",
  satilmiyor: "bg-line text-ink",
};

const toComment = (m: Mention): Comment => ({
  id: m.id,
  source: m.source,
  author: maskProfanity(m.author),
  body: tidyComment(m.body),
  lang: m.lang,
  rating: m.rating,
  ratingLabel: m.ratingLabel,
  detail: m.detail,
  likes: m.likes,
  url: m.url,
  day: formatDay(m.postedAt),
  time: m.postedAt.getTime(),
});

const SITE_NAMES = { steam: "Steam", metacritic: "Metacritic", bluesky: "Bluesky" } as const;

function Comments({ report, heading: Heading }: { report: GameReport; heading: "h2" | "h4" }) {
  const { game, research, since, earlier } = report;
  if (!research) return null;

  const period = game.onSale ? formatSince(research.windowStart) : "Son 30 günde";
  const unreachable = (Object.keys(SITE_NAMES) as (keyof typeof SITE_NAMES)[]).filter(
    (name) => research.sources[name] === "error",
  );
  const matched = research.steamAppId || research.metacriticSlug;

  return (
    <section aria-labelledby="yorumlar" className="mt-12">
      <Heading id="yorumlar" className="display text-5xl">
        {period} yazılanlar
      </Heading>
      <p className="mb-5 mt-2 max-w-[62ch] text-mute">
        {game.onSale && `Xbox indirimi ${formatDay(research.windowStart)} günü başladı. `}
        {since.length > 0
          ? `Diğer sitelerden ${formatCount(since.length)} yorum toplandı${(research.steamSinceTotal ?? 0) > since.length ? `, Steam’de bu sürede toplam ${formatCount(research.steamSinceTotal!)} yorum yazılmış` : ""}.`
          : matched
            ? "Bu sürede kayda değer yeni yorum yazılmamış."
            : "Steam ve Metacritic’te bu adla bir oyun yok. Paketler ve yalnızca Xbox’ta çıkan oyunlarda bu olabiliyor."}
        {unreachable.length > 0 &&
          ` ${unreachable.map((name) => SITE_NAMES[name]).join(" ve ")} şu an yanıt vermedi, eksik yorum olabilir.`}
        {research.steamAppId &&
          " Steam yorumları PC sürümünü anlatır; performans şikâyetleri Xbox’ta geçerli olmayabilir."}
      </p>
      {since.length > 0 && <CommentList key={game.productId} comments={since.map(toComment)} filters />}
      {since.length < 5 && earlier.length > 0 && (
        <div className="mt-8">
          <p className="mb-3 text-xl font-bold">Daha önce yazılanlar</p>
          <CommentList comments={earlier.map(toComment)} filters={false} />
        </div>
      )}
    </section>
  );
}

/** Answers "should I buy this?" and shows what the answer rests on. */
export function ResearchReport({
  report,
  now,
  heading: Heading = "h3",
}: {
  report: GameReport;
  now: Date;
  heading?: "h1" | "h3";
}) {
  const { game, research, editions } = report;
  const SubHeading = Heading === "h1" ? "h2" : "h4";
  const verdict = assess(game, research, now);
  const passes = includedIn(game.passes);
  const art = game.poster ?? game.boxArt;
  const daily = research?.steamDaily ?? [];

  const facts = [
    game.onSale && game.saleStartsAt && ["İndirim başladı", formatFullDate(game.saleStartsAt)],
    game.onSale &&
      game.saleEndsAt && [
        "İndirim bitiyor",
        `${formatDay(game.saleEndsAt)}, ${formatTimeLeft(game.saleEndsAt, now).toLocaleLowerCase("tr-TR")}`,
      ],
    ["Platform", platformNames(game.platforms).join(", ") || "Belirtilmemiş"],
    game.releaseDate && ["Çıkış", formatFullDate(game.releaseDate)],
    game.developer && ["Geliştirici", game.developer],
  ].filter((fact): fact is [string, string] => Boolean(fact));

  return (
    <div className="grid gap-x-12 gap-y-6 lg:grid-cols-[17.5rem_1fr] lg:grid-rows-[auto_1fr]">
      <div className="order-2 grid grid-cols-[7.5rem_1fr] gap-x-5 gap-y-5 self-start sm:grid-cols-[13rem_1fr] lg:sticky lg:top-6 lg:order-none lg:row-span-2 lg:block">
        {art && (
          <Image
            src={art}
            alt={`${game.title} kapağı`}
            width={560}
            height={840}
            sizes="(min-width: 1024px) 280px, (min-width: 640px) 208px, 120px"
            className="aspect-[2/3] w-full bg-line object-cover"
          />
        )}
        <div className="min-w-0 lg:mt-5">
          {game.price !== null && (
            <PriceTag
              price={game.price}
              msrp={game.msrp}
              discountPct={game.discountPct}
              size="report"
            />
          )}
          <dl className="mt-3 text-[0.9375rem] leading-snug sm:mt-5">
            {facts.map(([term, value]) => (
              <div key={term} className="border-t border-line py-2">
                <dt className="text-mute">{term}</dt>
                <dd className="font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <a
          href={storeUrl(game.productId)}
          target="_blank"
          rel="noreferrer"
          className="col-span-full block bg-ink px-5 py-3 text-center text-lg font-bold text-white hover:bg-field lg:mt-3"
        >
          Xbox mağazasında aç
        </a>
      </div>

      <div className="order-1 min-w-0 lg:order-none">
        <Heading className="text-3xl font-extrabold leading-tight sm:text-4xl">{game.title}</Heading>

        {research ? (
          <div
            key={`${game.productId}-${verdict.verdict}`}
            className={`mt-4 flex animate-stamp flex-col gap-x-8 gap-y-3 p-5 sm:flex-row sm:items-center sm:p-7 ${VERDICT_STYLE[verdict.verdict]}`}
          >
            <p className="display text-[clamp(5rem,13vw,8.5rem)] leading-[0.78]">{verdict.word}</p>
            <p className="max-w-[34ch] text-xl font-semibold leading-snug">{verdict.summary}</p>
          </div>
        ) : (
          <div className="mt-4 bg-white p-5 sm:p-7">
            <p className="display mb-4 text-6xl">Bakılıyor</p>
            <ResearchRefresher
              key={game.productId}
              productId={game.productId}
              needed
              hasData={false}
              lastRead={null}
            />
          </div>
        )}

        {passes.length > 0 && (
          <p className="mt-4 border-l-[6px] border-field bg-white px-4 py-3 text-lg">
            <b>{passes.map((p) => p.within).join(" ve ")} var.</b> Aboneysen satın almana gerek yok, oradan oyna.
          </p>
        )}

      </div>

      <div className="order-3 min-w-0 lg:order-none">
        <ul className="grid gap-x-8 sm:grid-cols-2 xl:grid-cols-3">
          {verdict.reasons.map((reason) => (
            <li key={reason.text} className="flex items-start gap-3 border-t border-line py-4">
              <span
                className={`mt-1 grid size-6 shrink-0 place-items-center text-lg font-black leading-none text-white ${reason.good ? "bg-field" : "bg-no"}`}
              >
                <span aria-hidden>{reason.good ? "+" : "−"}</span>
                <span className="sr-only">{reason.good ? "Artı:" : "Eksi:"}</span>
              </span>
              <span className="min-w-0">
                <span className="display block text-5xl">{reason.figure}</span>
                <span className="mt-1 block text-[0.9375rem] leading-snug text-mute">{reason.text}</span>
              </span>
            </li>
          ))}
        </ul>

        {research && (
          <div className="mt-4">
            <ResearchRefresher
              key={game.productId}
              productId={game.productId}
              needed={needsResearch(game, research, now)}
              hasData
              lastRead={formatAgo(research.researchedAt, now)}
            />
          </div>
        )}

        {daily.length > 6 && daily.some((d) => d.up + d.down > 0) && (
          <div className="mt-10">
            <VoteChart days={daily} saleStart={game.onSale ? game.saleStartsAt : null} />
          </div>
        )}

        <Comments report={report} heading={SubHeading} />

        {editions.length > 0 && (
          <section className="mt-12">
            <SubHeading className="mb-3 text-xl font-bold">Aynı oyunun diğer sürümleri</SubHeading>
            <ul>
              {editions.map((edition) => (
                <li key={edition.productId} className="border-t border-line last:border-b">
                  <Link
                    href={`/oyun/${edition.productId}`}
                    className="flex items-center justify-between gap-4 py-2 hover:bg-white"
                  >
                    <span className="min-w-0 font-semibold">{edition.title}</span>
                    <PriceTag
                      price={edition.price!}
                      msrp={edition.msrp}
                      discountPct={edition.discountPct}
                      size="sm"
                      className="shrink-0"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
