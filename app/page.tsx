import Link from "next/link";
import styles from "./home-intro.module.css";
import { TableWall } from "./t/[table]/table-wall";

const photoLinks = [
  { href: "/live", label: "Live photo wall", description: "See new shots as they arrive", icon: "M4 4h16v16H4z M4 16l5-5 4 4 2-2 5 5 M15 8h.01" },
  { href: "/gallery", label: "Wedding gallery", description: "Browse shots by table", icon: "M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z" },
] as const;

export default async function Home({ searchParams }: PageProps<"/">) {
  const { table, k } = await searchParams;
  return (
    <TableWall
      rawTable={table}
      tableKey={k}
      animateLanding
      navigation={
        <nav aria-label="Wedding photos" className="grid w-full max-w-xl gap-3 sm:grid-cols-2">
          {photoLinks.map(({ href, label, description, icon }) => (
            <Link
              key={href}
              className={`${styles.photoLink} group flex items-center gap-3 rounded-xl border border-line bg-ivory p-3 text-left text-navy shadow-md hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ivory`}
              href={href}
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-full border border-line bg-white">
                <svg aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" viewBox="0 0 24 24">
                  <path d={icon} />
                </svg>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-serif text-xl leading-tight font-semibold">{label}</span>
                <span className="block text-sm leading-snug text-muted">{description}</span>
              </span>
              <svg aria-hidden="true" className={`${styles.photoArrow} size-4 shrink-0`} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" viewBox="0 0 24 24">
                <path d="M4 12h15m-6-6 6 6-6 6" />
              </svg>
            </Link>
          ))}
        </nav>
      }
    />
  );
}
