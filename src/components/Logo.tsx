export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden className="shrink-0">
      <rect width="36" height="36" fill="#000" />
      <path fill="#fff" d="M8 6h6v16H8zM22 6h6v16h-6zM8 22h20v8H8z" />
      <path fill="#ff3b30" d="M8 26h20v4H8z" />
    </svg>
  );
}

export function Wordmark({ height = 24 }: { height?: number }) {
  const width = Math.round(height * (120 / 36));
  return (
    <svg width={width} height={height} viewBox="0 0 120 36" aria-hidden className="brand-wordmark">
      <path fill="#fff" d="M0 2h8v21H0zm21 0h8v21h-8zM0 23h29v11H0z" />
      <path fill="#ff3b30" d="M0 30h29v4H0z" />
      <path fill="#fff" d="M37 2h8v32h-8zM45 2h18v8H45zm10 8h8v16h-8zM45 26h18v8H45z" />
      <path fill="#fff" d="M72 2h8v32h-8zM80 2h24v8H80zm16 14h8v18h-8zM88 16h16v6H88zM80 26h16v8H80z" />
    </svg>
  );
}

export function BrandLockup({ compact = false }: { compact?: boolean }) {
  return (
    <span className="brand">
      <span className="brand-text">
        <Wordmark height={compact ? 18 : 24} />
        {!compact && <span className="brand-sub">basement</span>}
      </span>
    </span>
  );
}
