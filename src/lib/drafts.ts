import type { ClipText } from "./fx";
import type { LookId } from "./looks";
import type { ClipEffect, Shot, Take } from "./mix";
import type { Sticker } from "./stickers";

/** An unfinished clip. It stays on the phone it was filmed on. */
export type Draft = {
  id: string;
  userId: string;
  savedAt: number;
  cover: string;
  seconds: number;
  mode: "music" | "social";
  max: 15 | 30;
  /** The takes themselves are kept apart, so listing drafts doesn't load every video. */
  shots: (Omit<Shot, "url" | "file"> & { file?: File })[];
  cuts: Omit<Take, "file" | "url" | "fx">[];
  mixed: boolean;
  effects: ClipEffect[];
  text: ClipText;
  /** Drafts from before stickers don't have any. */
  stickers?: Sticker[];
  look: { id: LookId; intensity: number; from: number; to: number | null };
  song: { url: string; name: string; start: number; bpm: number; on: boolean };
  reverse: boolean;
  freeze: boolean;
  ramp: boolean;
  caption: string;
};

type Footage = { name: string; type: string; bytes: ArrayBuffer };

function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("udg-studio", 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("drafts")) db.createObjectStore("drafts", { keyPath: "id" });
      if (!db.objectStoreNames.contains("footage")) db.createObjectStore("footage");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, work: (drafts: IDBObjectStore, footage: IDBObjectStore) => IDBRequest<T>) {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(["drafts", "footage"], mode);
      const req = work(tx.objectStore("drafts"), tx.objectStore("footage"));
      // A full phone fails when the transaction ends, not when the request does.
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error ?? req.error);
      tx.onabort = () => reject(tx.error ?? req.error);
    });
  } finally {
    db.close();
  }
}

const footageOf = (id: string) => IDBKeyRange.bound(`${id}/`, `${id}/\uffff`);

const artKey = (draftId: string, art: string) => `${draftId}/art-${art}`;

export async function saveDraft(draft: Omit<Draft, "shots"> & { shots: Omit<Shot, "url">[] }, art: Map<string, Blob>) {
  // Asks the browser not to clear drafts when the phone runs low on space.
  void navigator.storage?.persist?.().catch(() => undefined);
  // Safari can refuse to store video files as files, but it always takes their bytes.
  const takes = await Promise.all(
    draft.shots.map(async ({ id, file }) => ({
      key: `${draft.id}/${id}`,
      footage: { name: file.name, type: file.type, bytes: await file.arrayBuffer() } satisfies Footage,
    })),
  );
  const pictures = await Promise.all(
    [...art].map(async ([id, blob]) => ({
      key: artKey(draft.id, id),
      footage: { name: id, type: blob.type, bytes: await blob.arrayBuffer() } satisfies Footage,
    })),
  );
  const light: Draft = {
    ...draft,
    shots: draft.shots.map((shot) => {
      const { file: _file, ...rest } = shot;
      return rest;
    }),
  };
  await run("readwrite", (drafts, footage) => {
    footage.delete(footageOf(draft.id));
    [...takes, ...pictures].forEach((item) => footage.put(item.footage, item.key));
    return drafts.put(light);
  });
}

/** The takes of a draft, ready to play. */
export async function draftShots(draft: Draft): Promise<Omit<Shot, "url">[]> {
  const found: Omit<Shot, "url">[] = [];
  for (const shot of draft.shots) {
    if (shot.file) {
      found.push({ ...shot, file: shot.file });
      continue;
    }
    const kept = await run<Footage | undefined>("readonly", (_drafts, footage) => footage.get(`${draft.id}/${shot.id}`));
    if (kept) found.push({ ...shot, file: new File([kept.bytes], kept.name, { type: kept.type }) });
  }
  return found;
}

/** A picture someone put on the clip. */
export async function draftArt(draftId: string, art: string): Promise<Blob | null> {
  const kept = await run<Footage | undefined>("readonly", (_drafts, footage) => footage.get(artKey(draftId, art)));
  return kept ? new Blob([kept.bytes], { type: kept.type }) : null;
}

export async function listDrafts(userId: string): Promise<Draft[]> {
  const all = await run<Draft[]>("readonly", (drafts) => drafts.getAll());
  return all.filter((draft) => draft.userId === userId).sort((a, b) => b.savedAt - a.savedAt);
}

export async function deleteDraft(id: string) {
  await run("readwrite", (drafts, footage) => {
    footage.delete(footageOf(id));
    return drafts.delete(id);
  });
}

export function draftProblem(error: unknown) {
  return error instanceof DOMException && error.name === "QuotaExceededError"
    ? "There isn't enough room on this phone to save a draft."
    : "This browser won't keep drafts. If you're in a private tab, open UDG in a normal one.";
}
