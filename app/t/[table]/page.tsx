import { TableWall } from "./table-wall";

export default async function TablePage({ params, searchParams }: PageProps<"/t/[table]">) {
  const [{ table }, { k }] = await Promise.all([params, searchParams]);
  return <TableWall rawTable={table} tableKey={k} />;
}
