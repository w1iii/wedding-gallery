import { connection } from "next/server";
import { wedding } from "@/config/wedding";
import { readLiveShots } from "@/lib/server/gallery";
import { LiveSlideshow } from "./slideshow";

export default async function LivePage() {
  await connection();
  const shots = await readLiveShots().catch(() => null);

  return <LiveSlideshow coupleNames={wedding.coupleNames} initialShots={shots} />;
}
