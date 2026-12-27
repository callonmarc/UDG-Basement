"use client";

import { upload } from "@vercel/blob/client";
import { guessType, type UploadKind } from "./media";

function withType(file: File): File {
  if (file.type) return file;
  const type = guessType(file.name);
  return type ? new File([file], file.name, { type }) : file;
}

/** We said no to this file, so there's no use trying it somewhere else. */
class Refused extends Error {}

/** The file goes straight to Cloudflare. Ours only signs for it. */
export async function sendToCloudflare(file: File, kind: UploadKind): Promise<string> {
  file = withType(file);
  const res = await fetch("/api/upload/ticket", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ kind, type: file.type, size: file.size }),
  });
  const ticket = await res.json();
  if (!res.ok) throw new Refused(ticket.error ?? "Upload failed.");
  const sent = await fetch(ticket.put, { method: "PUT", headers: ticket.headers, body: file }).catch(() => null);
  if (!sent?.ok) throw new Error("Upload failed. Check your signal and try again.");
  return ticket.url;
}

export async function uploadMedia(file: File, kind: UploadKind): Promise<string> {
  file = withType(file);
  const config = await fetch("/api/upload").then((res) => res.json());
  if (config.mode === "none") {
    throw new Error(typeof config.error === "string" ? config.error : "Uploads are not configured.");
  }
  if (config.mode === "r2") {
    const url = await sendToCloudflare(file, kind).catch((problem) => {
      // Until everything's moved, Vercel can still take it.
      if (config.spare && !(problem instanceof Refused)) return null;
      throw problem;
    });
    if (url) return url;
  }
  if (config.mode === "blob" || config.spare) {
    const blob = await upload(`${kind}-${file.name}`, file, {
      access: "public",
      handleUploadUrl: "/api/blob",
      clientPayload: kind,
    });
    return blob.url;
  }
  const data = new FormData();
  data.set("file", file);
  data.set("kind", kind);
  const res = await fetch("/api/upload", { method: "POST", body: data });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? "Upload failed.");
  if (typeof json.url !== "string") throw new Error("Upload failed.");
  return json.url;
}
