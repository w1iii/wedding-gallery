export const FREE_STORAGE_BYTES = 1_000_000_000;
export const STORAGE_WARNING_BYTES = FREE_STORAGE_BYTES * 0.8;

const PAGE_SIZE = 100;
type StorageEntry = { id: string | null; name: string; metadata?: { size?: unknown } | null };
type ListPage = (prefix: string, offset: number, limit: number) => Promise<readonly StorageEntry[]>;

export async function measureStorage(listPage: ListPage) {
  const folders = [""];
  let bytes = 0;
  let files = 0;

  while (folders.length > 0) {
    const prefix = folders.pop()!;
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const entries = await listPage(prefix, offset, PAGE_SIZE);
      for (const entry of entries) {
        if (entry.id === null) {
          folders.push(prefix ? `${prefix}/${entry.name}` : entry.name);
          continue;
        }

        const size = entry.metadata?.size;
        if (typeof size !== "number" || !Number.isSafeInteger(size) || size < 0) {
          throw new Error("An object is missing valid size metadata. Cannot report a complete total.");
        }
        files++;
        bytes += size;
      }
      if (entries.length < PAGE_SIZE) break;
    }
  }

  return { files, bytes };
}
