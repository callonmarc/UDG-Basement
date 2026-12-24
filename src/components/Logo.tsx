/** The UDG letters, cut out of photos. `height` is in pixels. */
export function Wordmark({ height = 24 }: { height?: number }) {
  return <img src="/logo.webp" alt="" width={Math.round(height * (640 / 252))} height={height} className="brand-wordmark" />;
}

export function BrandLockup({ compact = false }: { compact?: boolean }) {
  return (
    <span className="brand">
      <span className="brand-text">
        <Wordmark height={compact ? 38 : 54} />
        {!compact && <span className="brand-sub">basement</span>}
      </span>
    </span>
  );
}
