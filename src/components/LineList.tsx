import Link from "next/link";

/** A few rows on the home page, with the rest a tap away. */
export function LineList({ title, href, children }: { title: string; href: string; children: React.ReactNode }) {
  return (
    <section className="rail" aria-label={title}>
      <div className="rail-top">
        <h2>{title}</h2>
        <Link href={href}>see all</Link>
      </div>
      <div className="track-rows">{children}</div>
    </section>
  );
}
