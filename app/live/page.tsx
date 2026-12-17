import type { Viewport } from "next";
import { connection } from "next/server";
import { readLiveShots, readLiveWallCapacity } from "@/lib/server/gallery";
import { PolaroidWall } from "./polaroid-wall";

export const viewport: Viewport = { viewportFit: "cover" };

export default async function LivePage() {
  await connection();
  const [shots, capacity] = await Promise.all([
    readLiveShots().catch(() => null),
    readLiveWallCapacity().catch(() => null),
  ]);

  return <PolaroidWall initialShots={shots} capacity={capacity} />;
}
