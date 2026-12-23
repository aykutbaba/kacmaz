import { eq } from "drizzle-orm";
import { db } from "@/db";
import { games, research } from "@/db/schema";
import { needsResearch, researchGame } from "@/lib/research";

export const dynamic = "force-dynamic";

/** Re-reads other sites for one game, unless that was done moments ago. */
export async function POST(_request: Request, { params }: RouteContext<"/api/research/[id]">) {
  const { id } = await params;
  const [row] = await db
    .select({ onSale: games.onSale, saleStartsAt: games.saleStartsAt, found: research })
    .from(games)
    .leftJoin(research, eq(research.productId, games.productId))
    .where(eq(games.productId, id));

  if (!row) return Response.json({ error: "Oyun bulunamadı" }, { status: 404 });
  if (!needsResearch(row, row.found)) {
    return Response.json({ updated: false });
  }
  try {
    await researchGame(id);
    return Response.json({ updated: true });
  } catch (error) {
    console.error("[api/research]", id, error);
    return Response.json({ error: "Araştırma tamamlanamadı" }, { status: 502 });
  }
}
