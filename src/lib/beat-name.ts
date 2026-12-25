import { BEAT_KEYS } from "./types";

export function stem(fileName: string) {
  return fileName.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();
}

const FLATS: Record<string, string> = { Db: "C#", Eb: "D#", Gb: "F#", Ab: "G#", Bb: "A#" };

/** Producers put the speed and key in the file name, like "late night 140bpm F#min". */
export function readName(fileName: string): { title: string; bpm: string; musicalKey: string } {
  const plain = stem(fileName).replace(/[([{}\])]+/g, " ").replace(/\s+/g, " ").trim();
  let title = plain;
  const said = title.match(/\b(\d{2,3})\s*bpm\b/i);
  if (said) title = title.replace(said[0], " ");
  const loose = title.match(/(?<=\s)(\d{2,3})(?=\s|$)/);
  const speed = Number(said?.[1] ?? 0);
  // "I Am Here" isn't in A minor, so a bare "Am" needs a speed next to it.
  const key = title.match(/(?:^|\s)([A-G])([#b]?)\s?([Mm]inor|[Mm]in|MIN|[Mm]ajor|[Mm]aj|MAJ)(?=\s|$)/) ?? (said || loose ? title.match(/(?<=\s)([A-G])([#b]?)(m)(?=\s|$)/) : null);
  let musicalKey = "";
  if (key) {
    const note = key[1].toUpperCase() + key[2].toLowerCase();
    const name = `${FLATS[note] ?? note}${/^maj/i.test(key[3]) ? "" : "m"}`;
    if ((BEAT_KEYS as readonly string[]).includes(name)) {
      musicalKey = name;
      title = title.replace(key[0], " ");
    }
  }
  let bpm = speed >= 40 && speed <= 240 ? String(speed) : "";
  if (!bpm && musicalKey && loose && Number(loose[1]) >= 60 && Number(loose[1]) <= 200) {
    bpm = loose[1];
    title = title.replace(loose[0], " ");
  }
  return { title: (title.replace(/\s+/g, " ").trim() || plain).slice(0, 80), bpm, musicalKey };
}
