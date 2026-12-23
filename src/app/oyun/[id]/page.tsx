import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { GamePicker } from "@/components/game-picker";
import { ResearchReport } from "@/components/research-report";
import { SiteFrame } from "@/components/site-frame";
import { getGameReport, getStoreStatus } from "@/lib/queries";
import { assess } from "@/lib/score";

export const dynamic = "force-dynamic";

const loadReport = cache(getGameReport);

export async function generateMetadata({ params }: PageProps<"/oyun/[id]">): Promise<Metadata> {
  const report = await loadReport((await params).id);
  if (!report) return { title: "Oyun bulunamadı" };
  const { game, research } = report;
  return {
    title: `${game.title} alınır mı?`,
    description: assess(game, research).summary,
    openGraph: game.heroArt ? { images: [`${game.heroArt}?w=1200&q=80`] } : undefined,
  };
}

export default async function GamePage({ params }: PageProps<"/oyun/[id]">) {
  const { id } = await params;
  const now = new Date();
  const [status, report] = await Promise.all([getStoreStatus(), loadReport(id)]);
  if (!report) notFound();
  const { game } = report;

  return (
    <SiteFrame status={status} now={now}>
      <div className="page-width pb-24 pt-8">
        <div className="mb-10 max-w-xl">
          <GamePicker target="page" />
        </div>
        <ResearchReport report={report} now={now} heading="h1" />
        {game.description && (
          <section className="mt-16 border-t-[6px] border-ink pt-6 lg:pl-[20.5rem]">
            <h2 className="mb-3 text-xl font-bold">Mağaza açıklaması</h2>
            <p className="max-w-[68ch] whitespace-pre-line break-words">{game.description}</p>
          </section>
        )}
      </div>
    </SiteFrame>
  );
}
