import Link from "next/link";
import { TableWall } from "./t/[table]/table-wall";

export default async function Home({ searchParams }: PageProps<"/">) {
  const { table, k } = await searchParams;
  return (
    <TableWall
      rawTable={table}
      tableKey={k}
      animateLanding
      navigation={
        <nav aria-label="Wedding photos" className="flex flex-wrap justify-center gap-3">
          <Link className="button-secondary" href="/live">View live photo wall</Link>
          <Link className="button-secondary" href="/gallery">View gallery</Link>
        </nav>
      }
    />
  );
}
