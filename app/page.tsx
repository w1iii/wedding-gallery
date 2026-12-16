import { TableWall } from "./t/[table]/table-wall";

export default async function Home({ searchParams }: PageProps<"/">) {
  const { table, k } = await searchParams;
  return <TableWall rawTable={table} tableKey={k} animateLanding />;
}
