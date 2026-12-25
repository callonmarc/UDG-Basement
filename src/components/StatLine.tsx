/** The numbers for one beat, or all of them. Leaves out what never happened, except plays. */
export function StatLine({ plays, week, downloads, sold, clips }: { plays: number; week: number; downloads: number; sold: number; clips: number }) {
  const rest = [
    [downloads, downloads === 1 ? "download" : "downloads"],
    [sold, "sold"],
    [clips, clips === 1 ? "clip" : "clips"],
  ] as const;
  return (
    <div className="stat-line">
      <p>
        <b>{plays.toLocaleString("en-US")}</b> {plays === 1 ? "play" : "plays"}
        {week ? <small>{week.toLocaleString("en-US")} this week</small> : null}
      </p>
      {rest.map(([count, label]) =>
        count ? (
          <p key={label}>
            <b>{count.toLocaleString("en-US")}</b> {label}
          </p>
        ) : null,
      )}
    </div>
  );
}
