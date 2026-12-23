import type { UploadKind } from "./media";

function starts(bytes: Uint8Array, sig: number[], offset = 0) {
  return sig.every((value, index) => bytes[offset + index] === value);
}

function ascii(bytes: Uint8Array, offset: number, length: number) {
  return String.fromCharCode(...bytes.slice(offset, offset + length));
}

export function sniffUpload(bytes: Uint8Array, kind: UploadKind): string | null {
  if (bytes.length < 12) return null;
  if (kind === "image") {
    if (starts(bytes, [0xff, 0xd8, 0xff])) return ".jpg";
    if (starts(bytes, [0x89, 0x50, 0x4e, 0x47])) return ".png";
    if (ascii(bytes, 0, 4) === "GIF8") return ".gif";
    if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") return ".webp";
    return null;
  }
  if (kind === "audio") {
    if (ascii(bytes, 0, 3) === "ID3" || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)) return ".mp3";
    if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WAVE") return ".wav";
    if (ascii(bytes, 0, 4) === "fLaC") return ".flac";
    if (ascii(bytes, 0, 4) === "OggS") return ".ogg";
    if (ascii(bytes, 4, 4) === "ftyp") return ".m4a";
    return null;
  }
  if (starts(bytes, [0x1a, 0x45, 0xdf, 0xa3])) return ".webm";
  if (ascii(bytes, 4, 4) === "ftyp") return ".mp4";
  return null;
}
