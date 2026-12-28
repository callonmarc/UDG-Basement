"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Download, X } from "lucide-react";
import { canShareVideo, videoFile } from "@/lib/save-video";

/**
 * Shows a finished video with one big button that saves it. Phones only open the save menu right after a tap,
 * so the video gets ready first and the button comes after.
 */
export function SaveSheet({
  video,
  progress,
  link,
  onClose,
}: {
  video: Blob | null;
  /** How far along the video is, from 0 to 100. */
  progress?: number;
  /** Where the video lives, for when it can't be loaded here. */
  link?: string;
  /** Left out while the video can't be stopped. */
  onClose?: () => void;
}) {
  const file = useMemo(() => (video ? videoFile(video) : null), [video]);
  const src = useMemo(() => (file ? URL.createObjectURL(file) : ""), [file]);
  const [note, setNote] = useState("");
  const share = file ? canShareVideo(file) : false;

  useEffect(() => {
    if (!src) return;
    // A download can still be reading it right after this closes.
    return () => void window.setTimeout(() => URL.revokeObjectURL(src), 60_000);
  }, [src]);

  function openMenu() {
    if (!file) return;
    setNote("");
    navigator.share({ files: [file] }).then(
      () => setNote("done"),
      (error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setNote("your phone didn't open the menu. use the download button instead.");
      },
    );
  }

  return createPortal(
    <div className="save-sheet" role="dialog" aria-label="Save video">
      <div className="save-sheet-top">
        <b>save video</b>
        {onClose ? (
          <button type="button" onClick={onClose} aria-label="Close">
            <X size={22} />
          </button>
        ) : null}
      </div>
      {file && src ? (
        <>
          <video src={src} controls playsInline loop preload="auto" />
          {share ? (
            <>
              <button type="button" className="btn btn-yellow btn-wide" onClick={openMenu}>
                <Download size={18} /> save to phone
              </button>
              <p className="muted text-sm">pick &quot;save video&quot; in the menu that opens.</p>
              <a className="btn btn-ghost btn-wide" href={src} download={file.name}>
                <span>download file</span>
              </a>
            </>
          ) : (
            <a className="btn btn-yellow btn-wide" href={src} download={file.name} onClick={() => setNote("check your downloads")}>
              <Download size={18} /> download video
            </a>
          )}
          {note ? <p className="text-sm" role="status">{note}</p> : null}
        </>
      ) : link ? (
        <>
          <p className="text-sm">couldn&apos;t load the video here. you can still download it.</p>
          <a className="btn btn-yellow btn-wide" href={link} download>
            <Download size={18} /> download video
          </a>
        </>
      ) : (
        <div className="save-sheet-wait" role="status">
          {progress === undefined ? (
            <p>getting your video…</p>
          ) : (
            <>
              <p>making your video. keep this screen open.</p>
              <b>{progress}%</b>
              <div className="progress">
                <span style={{ width: `${progress}%` }} />
              </div>
            </>
          )}
        </div>
      )}
    </div>,
    document.body,
  );
}
