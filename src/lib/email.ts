/** Sends through Resend. Without a key the app works the same, it just can't email anybody. */
export function canEmail() {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

type Letter = { to: string; subject: string; lines: string[]; button?: { label: string; href: string }; foot?: string };

const safe = (text: string) => text.replace(/[&<>"']/g, (sign) => `&#${sign.charCodeAt(0)};`);

export async function sendEmail({ to, subject, lines, button, foot }: Letter): Promise<boolean> {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) return false;
  const text = [...lines, button ? `${button.label}: ${button.href}` : "", foot ?? ""].filter(Boolean).join("\n\n");
  const html = `<div style="max-width:440px;margin:0 auto;padding:24px 16px;font:16px/1.5 -apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#111">
<p style="margin:0 0 20px;font-size:22px;font-weight:800;letter-spacing:-1px">UDG</p>
${lines.map((line) => `<p style="margin:0 0 14px">${safe(line)}</p>`).join("\n")}
${button ? `<p style="margin:22px 0"><a href="${safe(button.href)}" style="display:inline-block;padding:12px 20px;border-radius:10px;background:#ffd60a;color:#000;font-weight:700;text-decoration:none">${safe(button.label)}</a></p>` : ""}
${foot ? `<p style="margin:0;color:#666;font-size:14px">${safe(foot)}</p>` : ""}
</div>`;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_FROM?.trim() || "UDG <noreply@udgbasement.com>", to: [to], subject, text, html }),
      signal: AbortSignal.timeout(10_000),
    });
    // Says why, without saying who it was for.
    if (!res.ok) console.error("email didn't send", res.status, String((await res.json().catch(() => ({}))).name ?? ""));
    return res.ok;
  } catch (error) {
    console.error("email didn't send", error instanceof Error ? error.name : "");
    return false;
  }
}
