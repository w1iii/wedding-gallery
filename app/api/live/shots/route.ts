import { readLiveShots } from "@/lib/server/gallery";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    return Response.json({ shots: await readLiveShots() }, { headers });
  } catch {
    return Response.json({ error: "Could not load the live slideshow." }, { status: 503, headers });
  }
}
