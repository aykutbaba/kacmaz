import type { NextRequest } from "next/server";
import { suggestGames } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get("q")?.slice(0, 80) ?? "";
  return Response.json(await suggestGames(query));
}
