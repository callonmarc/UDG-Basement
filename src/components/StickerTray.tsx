"use client";

import { useEffect, useRef } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { IMAGE_ACCEPT } from "@/lib/media";
import {
  emojiArt,
  isOwnArt,
  STICKER_EMOJIS,
  STICKER_MAX,
  STICKER_MIN,
  STICKER_WORDS,
  stickerPicture,
  wordArt,
  type Sticker,
  type StickerShape,
} from "@/lib/stickers";

const SHAPES: { id: StickerShape; label: string }[] = [
  { id: "plain", label: "as is" },
  { id: "round", label: "circle" },
  { id: "card", label: "photo card" },
];

export function StickerTray({
  picked,
  onPicture,
  onArt,
  onChange,
  onDrop,
}: {
  picked?: Sticker;
  onPicture: (file: File) => void;
  onArt: (art: string, name: string) => void;
  onChange: (partial: Partial<Sticker>, tag?: string) => void;
  onDrop: () => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  return (
    <div className="sticker-tray">
      {picked ? (
        <>
          <div className="studio-fx-row">
            <label className="studio-fx-amount">
              <span>size</span>
              <input
                type="range"
                min={STICKER_MIN}
                max={STICKER_MAX}
                step={0.05}
                value={picked.size}
                onChange={(event) => onChange({ size: Number(event.target.value) }, "sticker-size")}
                aria-label="Sticker size"
              />
            </label>
            <label className="studio-fx-amount">
              <span>spin</span>
              <input
                type="range"
                min={-180}
                max={180}
                step={2}
                value={picked.turn}
                onChange={(event) => onChange({ turn: Number(event.target.value) }, "sticker-turn")}
                aria-label="Sticker spin"
              />
            </label>
            <button type="button" aria-label="Remove sticker" onClick={onDrop}>
              <Trash2 size={16} />
            </button>
          </div>
          {isOwnArt(picked.art) ? (
            <div className="studio-dir-row" role="group" aria-label="Picture shape">
              {SHAPES.map((item) => (
                <button type="button" key={item.id} className={picked.shape === item.id ? "on" : ""} onClick={() => onChange({ shape: item.id })}>
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          ) : null}
        </>
      ) : (
        <p className="muted text-xs">drag it on the video. pinch to resize or spin it, drop it on the trash to delete it</p>
      )}
      <div className="sticker-grid">
        <button type="button" className="sticker-own" onClick={() => file.current?.click()}>
          <ImagePlus size={22} />
          <span>your picture</span>
        </button>
        {STICKER_WORDS.map((word) => (
          <button type="button" key={word} className="sticker-word" aria-label={`Add ${word} sticker`} onClick={() => onArt(wordArt(word), word)}>
            <ArtPicture art={wordArt(word)} />
          </button>
        ))}
        {STICKER_EMOJIS.map((emoji) => (
          <button type="button" key={emoji} aria-label={`Add ${emoji} sticker`} onClick={() => onArt(emojiArt(emoji), emoji)}>
            {emoji}
          </button>
        ))}
      </div>
      <input
        ref={file}
        type="file"
        accept={IMAGE_ACCEPT}
        className="hidden"
        aria-label="Add your own picture"
        onChange={(event) => {
          const chosen = event.target.files?.[0];
          if (chosen) onPicture(chosen);
          event.target.value = "";
        }}
      />
    </div>
  );
}

function ArtPicture({ art }: { art: string }) {
  const spot = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = spot.current;
    const picture = stickerPicture(art);
    if (!canvas || !picture) return;
    canvas.width = picture.width / 2;
    canvas.height = picture.height / 2;
    canvas.getContext("2d")?.drawImage(picture, 0, 0, canvas.width, canvas.height);
  }, [art]);
  return <canvas ref={spot} aria-hidden />;
}
