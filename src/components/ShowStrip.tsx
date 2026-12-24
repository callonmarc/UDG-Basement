import Link from "next/link";
import type { Show } from "@/lib/types";
import { When } from "./ui";

/** The next few shows, small enough to sit above the feed. */
export function ShowStrip({ shows }: { shows: Show[] }) {
  return (
    <section className="show-strip" aria-label="Shows">
      <div className="show-strip-top">
        <h2 className="text-sm font-semibold">shows</h2>
        <Link href="/shows">{shows.length ? "see all" : "post one"}</Link>
      </div>
      {shows.length ? (
        <div className="show-strip-row">
          {shows.map((show) => (
            <Link key={show.id} href="/shows" className="show-chip">
              {show.flyerUrl ? <img src={show.flyerUrl} alt="" loading="lazy" /> : <i aria-hidden />}
              <span>
                <b>{show.title}</b>
                <small>
                  <When at={show.startsAt} /> · {show.city}
                </small>
              </span>
            </Link>
          ))}
        </div>
      ) : (
        <p className="muted text-sm">no shows coming up.</p>
      )}
    </section>
  );
}
