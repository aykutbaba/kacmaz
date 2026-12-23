import Image from "next/image";
import Link from "next/link";
import { DealRanking, reportHref } from "@/components/deal-ranking";
import { GamePicker } from "@/components/game-picker";
import { FirstScanCounter } from "@/components/live-status";
import { ResearchReport } from "@/components/research-report";
import { SiteFrame } from "@/components/site-frame";
import { formatCount } from "@/lib/format";
import { getGameReport, getStoreCounts, getStoreStatus, getTopDeals } from "@/lib/queries";

export const dynamic = "force-dynamic";

const RANKING_LENGTH = 22;
const STRIP_LENGTH = 14;

export default async function HomePage({ searchParams }: PageProps<"/">) {
  const { oyun } = await searchParams;
  const now = new Date();
  const [status, counts, deals] = await Promise.all([
    getStoreStatus(),
    getStoreCounts(),
    getTopDeals(RANKING_LENGTH),
  ]);

  if (!status.updatedAt || deals.length === 0) {
    return (
      <SiteFrame status={status} now={now} current="/">
        <section className="grid min-h-[70vh] items-center bg-field text-white">
          <div className="page-width py-16">
            <h1 className="display text-[clamp(3.5rem,11vw,8rem)]">Xbox mağazası ilk kez taranıyor</h1>
            <p className="mt-6 max-w-[48ch] text-xl">
              Şu ana kadar <FirstScanCounter initial={status.found} /> indirim bulundu. Yaklaşık yarım dakika
              sürer, bitince liste kendiliğinden açılır.
            </p>
          </div>
        </section>
      </SiteFrame>
    );
  }

  const requested = typeof oyun === "string" ? oyun : deals[0].productId;
  const report = (await getGameReport(requested)) ?? (await getGameReport(deals[0].productId));

  return (
    <SiteFrame status={status} now={now} current="/">
      <section aria-labelledby="baslik">
        <div className="bg-field text-white">
          <div className="page-width pb-44 pt-6 lg:pt-8">
            <h1 id="baslik" className="display text-[clamp(3.5rem,8.2vw,7.25rem)]">
              Kaçırılmayacak Xbox indirimleri
            </h1>
            <p className="mt-4 max-w-[60ch] text-lg leading-snug lg:max-w-none">
              Türkiye mağazasında şu an <b>{formatCount(counts.onSale)} oyun</b> indirimde. En iyileri burada:
              oyuncu puanı, indirim oranı ve popülerliğe göre sıralı.
            </p>
          </div>
        </div>
        <div className="page-width -mt-36">
          <DealRanking deals={deals} now={now} />
          <Link
            href="/magaza?indirim=1&sirala=firsat"
            className="mt-6 inline-block border-2 border-ink px-6 py-3 text-lg font-bold hover:bg-ink hover:text-white"
          >
            {formatCount(counts.onSale)} indirimin hepsini gör
          </Link>
        </div>
      </section>

      <section id="alinir-mi" aria-labelledby="alinir-mi-baslik" className="mt-20 border-t-[6px] border-ink pb-24 pt-10">
        <div className="page-width">
          <div className="grid items-end gap-x-12 gap-y-4 lg:grid-cols-[1fr_30rem]">
            <div>
              <h2 id="alinir-mi-baslik" className="display text-[clamp(3.5rem,9vw,7rem)]">
                Alınır mı?
              </h2>
              <p className="mt-3 max-w-[50ch] text-lg leading-snug">
                Listeden bir oyun seç ya da adını yaz. Cevap, diğer sitelerde yazılanlara göre çıkar.
              </p>
            </div>
            <GamePicker target="home" />
          </div>
          <ol className="-mx-1 mb-10 mt-6 flex gap-2 overflow-x-auto px-1 py-2">
            {deals.slice(0, STRIP_LENGTH).map((deal, index) => (
              <li key={deal.productId} className="shrink-0">
                <Link
                  href={reportHref(deal.productId)}
                  scroll={false}
                  aria-label={`${index + 1}. ${deal.title}`}
                  aria-current={deal.productId === report?.game.productId ? "true" : undefined}
                  className="relative block size-[4.75rem] bg-line aria-[current]:outline-4 aria-[current]:outline-offset-2 aria-[current]:outline-field"
                >
                  {deal.boxArt && <Image src={deal.boxArt} alt="" fill sizes="76px" className="object-cover" />}
                  <span aria-hidden className="display absolute left-0 top-0 bg-ink px-1.5 pb-0.5 pt-1 text-lg text-white">
                    {index + 1}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
          {report && <ResearchReport report={report} now={now} />}
        </div>
      </section>
    </SiteFrame>
  );
}
