import { listSearchIndex } from "@/lib/content/public-queries";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  return Response.json(await listSearchIndex());
}
