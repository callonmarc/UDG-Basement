"use client";

import Link from "next/link";
import { Plus } from "lucide-react";
import type { Show } from "@/lib/types";
import { Rail } from "./Rail";
import { ShowDay, When } from "./ui";

/** The next few shows, small enough to sit above the feed. */
export function ShowStrip({ shows }: { shows: Show[] }) {
  if (!shows.length) {
    return (
      <Link href="/shows?new" className="home-nudge">
        <Plus size={18} aria-hidden />
        <span>
          no shows coming up. <b>post one</b>
        </span>
      </Link>
    );
  }
  return (
    <Rail title="shows" href="/shows">
      {shows.map((show) => (
        <Link key={show.id} href="/shows" className="show-tile">
          {show.flyerUrl ? <img src={show.flyerUrl} alt="" loading="lazy" /> : null}
          <ShowDay at={show.startsAt} />
          <span>
            <b>{show.title}</b>
            <small>
              <When at={show.startsAt} /> · {show.city}
            </small>
          </span>
        </Link>
      ))}
    </Rail>
  );
}
