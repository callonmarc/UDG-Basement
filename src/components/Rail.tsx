import Link from "next/link";

/** A row you swipe sideways. */
export function Rail({ title, href, more = "see all", children }: { title: string; href: string; more?: string; children: React.ReactNode }) {
  return (
    <section className="rail" aria-label={title}>
      <div className="rail-top">
        <h2>{title}</h2>
        <Link href={href}>{more}</Link>
      </div>
      <div className="rail-row">{children}</div>
    </section>
  );
}
