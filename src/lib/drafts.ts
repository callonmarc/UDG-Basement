import type { ClipText } from "./fx";
import type { LookId } from "./looks";
import type { ClipEffect, Shot, Take } from "./mix";

/** An unfinished clip. It stays on the phone it was filmed on, with the raw takes inside. */
export type Draft = {
  id: string;
  userId: string;
  savedAt: number;
  cover: string;
  seconds: number;
  mode: "music" | "social";
  max: 15 | 30;
  shots: Omit<Shot, "url">[];
  cuts: Omit<Take, "file" | "url" | "fx">[];
  mixed: boolean;
  effects: ClipEffect[];
  text: ClipText;
  look: { id: LookId; intensity: number; from: number; to: number | null };
  song: { url: string; name: string; start: number; bpm: number; on: boolean };
  reverse: boolean;
  freeze: boolean;
  ramp: boolean;
  caption: string;
};

const STORE = "drafts";

function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("udg-studio", 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = work(tx.objectStore(STORE));
      // A full phone fails when the transaction ends, not when the request does.
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function saveDraft(draft: Draft) {
  // Asks the browser not to clear drafts when the phone runs low on space.
  void navigator.storage?.persist?.().catch(() => undefined);
  await run("readwrite", (store) => store.put(draft));
}

export async function listDrafts(userId: string): Promise<Draft[]> {
  const all = await run<Draft[]>("readonly", (store) => store.getAll());
  return all.filter((draft) => draft.userId === userId).sort((a, b) => b.savedAt - a.savedAt);
}

export async function deleteDraft(id: string) {
  await run("readwrite", (store) => store.delete(id));
}
