"use client";

import type { Look } from "./looks";
import { bridge } from "./native";

/** The iPhone's own camera, sitting behind the page. Matches Camera.swift. Older versions of the app don't have it. */
export const hasPhoneCamera = () => Boolean(bridge() && (window as Window & { udgCamera?: number }).udgCamera);

type Still = { at: number; jpeg: string };
type Filmed = { id: string; type: string; size: number; seconds: number; stills: Still[]; last: string; mirror: boolean };

/** Has to divide by 3, so every piece ends on a whole letter. */
const PIECE = 1_500_000;

const ask = async <T>(what: Parameters<NonNullable<ReturnType<typeof bridge>>["postMessage"]>[0]) => (await bridge()?.postMessage(what)) as T;
/** For asks nobody waits on. The camera closing first isn't a problem. */
const tell = (what: Parameters<typeof ask>[0]) => void ask(what).catch(() => undefined);

function bytes(text: string): Uint8Array<ArrayBuffer> {
  const quick = (Uint8Array as unknown as { fromBase64?: (text: string) => Uint8Array<ArrayBuffer> }).fromBase64;
  if (quick) return quick(text);
  const raw = atob(text);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

async function picture(jpeg: string): Promise<HTMLImageElement | null> {
  if (!jpeg) return null;
  const image = new Image();
  image.src = `data:image/jpeg;base64,${jpeg}`;
  return image.decode().then(
    () => image,
    () => null,
  );
}

export const phoneCamera = {
  /** Turns it on, or picks it back up. `sound` is the mic. */
  open: (front: boolean, sound: boolean, box: DOMRect) => ask<{ zoom: number }>({ do: "cam-on", front, sound, box: [box.x, box.y, box.width, box.height] }),
  /** The picture stops and the mic closes, but it comes back right away. */
  rest: () => tell({ do: "cam-rest" }),
  close: () => tell({ do: "cam-off" }),
  zoom: (to: number) => ask({ do: "cam-zoom", to }).catch(() => undefined),
  light: (on: boolean) => ask<boolean>({ do: "cam-light", on }),
  look: (look: Look, amount: number) => tell({ do: "cam-look", fx: look.fx, amount, vignette: look.vignette }),
  peek: () => ask<string>({ do: "cam-peek" }).then(picture, () => null),
  /** Starts with the first picture taken at `at`, a time from Date.now(). */
  record: (at: number) => ask({ do: "cam-rec", at }),
  async stop() {
    const filmed = await ask<Filmed>({ do: "cam-stop" });
    // The last picture goes up first. The video itself takes a moment to hand over.
    const last = picture(filmed.last);
    const file = async () => {
      const spots = Array.from({ length: Math.ceil(filmed.size / PIECE) }, (_, i) => i * PIECE);
      const parts: Uint8Array<ArrayBuffer>[] = [];
      try {
        for (const from of spots) parts.push(bytes(await ask<string>({ do: "cam-read", id: filmed.id, from, count: PIECE })));
      } finally {
        tell({ do: "cam-drop", id: filmed.id });
      }
      const blob = new Blob(parts, { type: filmed.type });
      if (blob.size !== filmed.size) throw new Error("Part of that take is missing.");
      return blob;
    };
    const stills = async () => (await Promise.all(filmed.stills.map(async ({ at, jpeg }) => ({ at, image: await picture(jpeg) })))).flatMap(({ at, image }) => (image ? [{ at, image }] : []));
    const whole = file();
    // Whoever waits for it still finds out.
    whole.catch(() => undefined);
    return { seconds: filmed.seconds, mirror: filmed.mirror, last, file: whole, stills: stills() };
  },
};
