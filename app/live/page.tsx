import { connection } from "next/server";
import { readLiveShots } from "@/lib/server/gallery";
import { PolaroidWall } from "./polaroid-wall";

export default async function LivePage() {
  await connection();
  const shots = await readLiveShots().catch(() => null);

  return <PolaroidWall initialShots={shots} />;
}
