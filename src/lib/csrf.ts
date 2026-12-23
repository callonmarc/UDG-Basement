function requestHost(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  if (forwarded) return forwarded.toLowerCase();
  try {
    return new URL(request.url).host.toLowerCase();
  } catch {
    return "";
  }
}

function hostOf(value: string | null): string {
  if (!value || value === "null") return "";
  try {
    return new URL(value).host.toLowerCase();
  } catch {
    return "";
  }
}

export function csrfOk(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site === "cross-site" || site === "same-site") return false;
  const expected = requestHost(request);
  if (!expected) return false;
  const originHost = hostOf(request.headers.get("origin"));
  if (originHost) return originHost === expected;
  const refererHost = hostOf(request.headers.get("referer"));
  if (refererHost) return refererHost === expected;
  return site === "same-origin" || site === "none";
}
