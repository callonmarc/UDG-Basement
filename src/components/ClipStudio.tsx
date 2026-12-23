"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, FlipHorizontal2, Music2, RefreshCcw, Timer, X, Zap } from "lucide-react";
import { FileDrop } from "./FileDrop";
import { Wordmark } from "./Logo";
import { ErrorNote } from "./ui";
import { clock } from "@/lib/format";
import { uploadMedia } from "@/lib/client-upload";
import { cameraStream, fileForRecording, mixSong, recorderMime } from "@/lib/record";
import type { Listing, Profile } from "@/lib/types";

type MaxLen = 15 | 30;

function clampStart(start: number, length: number, duration: number) {
  if (!duration) return 0;
  return Math.min(Math.max(0, start), Math.max(0, duration - Math.min(length, duration)));
}

export function ClipStudio({ me, beats }: { me: Profile; beats: Listing[] }) {
  const router = useRouter();
  const liveRef = useRef<HTMLVideoElement>(null);
  const takeRef = useRef<HTMLVideoElement>(null);
  const songRef = useRef<HTMLAudioElement>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const camRef = useRef<MediaStream | null>(null);
  const mixClose = useRef<() => void>(() => undefined);
  const timer = useRef<number>(0);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [max, setMax] = useState<MaxLen>(15);
  const [phase, setPhase] = useState<"live" | "count" | "rec" | "edit">("live");
  const [count, setCount] = useState(3);
  const [elapsed, setElapsed] = useState(0);
  const [takeUrl, setTakeUrl] = useState("");
  const [takeFile, setTakeFile] = useState<File | null>(null);
  const [duration, setDuration] = useState(0);
  const [start, setStart] = useState(0);
  const [length, setLength] = useState<MaxLen>(15);
  const [caption, setCaption] = useState("");
  const [songUrl, setSongUrl] = useState("");
  const [songName, setSongName] = useState("");
  const [songsOpen, setSongsOpen] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [camError, setCamError] = useState("");
  const [timerOn, setTimerOn] = useState(true);
  const [flash, setFlash] = useState(false);
  const withSong = beats.filter((item) => item.fileUrl || item.previewUrl);
  void me;

  useEffect(() => {
    return () => {
      stopRec();
      stopCam();
      if (takeUrl.startsWith("blob:")) URL.revokeObjectURL(takeUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (phase === "edit") return;
    void startCam();
    return () => stopCam();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facing, phase === "edit"]);

  async function startCam() {
    setCamError("");
    stopCam();
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamError("This browser can't open the camera. Import a clip instead.");
      return;
    }
    try {
      const stream = await cameraStream(facing);
      camRef.current = stream;
      setFlash(false);
      if (liveRef.current) {
        liveRef.current.srcObject = stream;
        await liveRef.current.play().catch(() => undefined);
      }
    } catch {
      setCamError("Allow the camera and mic, then tap retry.");
    }
  }

  function stopCam() {
    camRef.current?.getTracks().forEach((track) => track.stop());
    camRef.current = null;
    mixClose.current();
    mixClose.current = () => undefined;
    if (liveRef.current) liveRef.current.srcObject = null;
  }

  function stopRec() {
    window.clearInterval(timer.current);
    if (recRef.current && recRef.current.state !== "inactive") recRef.current.stop();
    recRef.current = null;
    songRef.current?.pause();
  }

  async function tapRecord() {
    if (phase === "rec") {
      stopRec();
      return;
    }
    if (timerOn) {
      await beginCount();
      return;
    }
    if (!camRef.current) await startCam();
    void beginRec();
  }

  async function toggleFlash() {
    const track = camRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !flash;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next }] as unknown as MediaTrackConstraintSet[],
      });
      setFlash(next);
    } catch {
      setFlash(false);
    }
  }

  async function beginCount() {
    if (phase !== "live" || !camRef.current) {
      await startCam();
      if (!camRef.current) return;
    }
    setError("");
    setCount(3);
    setPhase("count");
    let n = 3;
    const id = window.setInterval(() => {
      n -= 1;
      if (n <= 0) {
        window.clearInterval(id);
        void beginRec();
        return;
      }
      setCount(n);
    }, 700);
  }

  async function beginRec() {
    const cam = camRef.current;
    if (!cam) {
      setPhase("live");
      return;
    }
    const song = songUrl ? songRef.current : null;
    if (song) {
      song.currentTime = 0;
      await song.play().catch(() => undefined);
    }
    const mixed = await mixSong(cam, song);
    mixClose.current = mixed.close;
    const mime = recorderMime();
    const chunks: Blob[] = [];
    let rec: MediaRecorder;
    try {
      rec = mime ? new MediaRecorder(mixed.stream, { mimeType: mime }) : new MediaRecorder(mixed.stream);
    } catch {
      setError("Couldn't start a recording on this phone.");
      setPhase("live");
      mixed.close();
      return;
    }
    rec.ondataavailable = (event) => {
      if (event.data.size) chunks.push(event.data);
    };
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: rec.mimeType || "video/webm" });
      const file = fileForRecording(blob);
      if (takeUrl.startsWith("blob:")) URL.revokeObjectURL(takeUrl);
      const url = URL.createObjectURL(file);
      setTakeFile(file);
      setTakeUrl(url);
      setStart(0);
      setLength(max);
      setPhase("edit");
      stopCam();
    };
    recRef.current = rec;
    rec.start(200);
    setElapsed(0);
    setPhase("rec");
    const started = Date.now();
    timer.current = window.setInterval(() => {
      const sec = (Date.now() - started) / 1000;
      setElapsed(sec);
      if (sec >= max) stopRec();
    }, 80);
  }

  function onImport(file: File) {
    stopRec();
    stopCam();
    if (takeUrl.startsWith("blob:")) URL.revokeObjectURL(takeUrl);
    const url = URL.createObjectURL(file);
    setTakeFile(file);
    setTakeUrl(url);
    setStart(0);
    setPhase("edit");
    setError("");
  }

  function retake() {
    if (takeUrl.startsWith("blob:")) URL.revokeObjectURL(takeUrl);
    setTakeUrl("");
    setTakeFile(null);
    setDuration(0);
    setStart(0);
    setElapsed(0);
    setPhase("live");
  }

  function setFromClientX(clientX: number) {
    const track = document.querySelector(".studio-trim-track") as HTMLElement | null;
    if (!track || !duration) return;
    const rect = track.getBoundingClientRect();
    const x = Math.min(Math.max(0, clientX - rect.left), rect.width);
    const window = Math.min(length, duration);
    const frac = duration <= window ? 0 : x / rect.width;
    setStart(clampStart(frac * duration - window / 2, length, duration));
  }

  async function post() {
    if (!takeFile || busy) return;
    setBusy(true);
    setError("");
    try {
      const clipUrl = await uploadMedia(takeFile, "video");
      const window = duration ? Math.min(length, duration) : length;
      const res = await fetch("/api/posts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          body: caption.trim() || "clip",
          kind: "triller",
          clipUrl,
          startSecond: Math.floor(start),
          clipSeconds: Math.max(1, Math.round(window)),
          song: songName,
        }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error ?? "Could not post.");
      router.push("/clips");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not post.");
      setBusy(false);
    }
  }

  const windowLen = duration ? Math.min(length, duration) : length;
  const left = duration ? (start / duration) * 100 : 0;
  const width = duration ? (windowLen / duration) * 100 : 100;
  const live = phase === "live" || phase === "count" || phase === "rec";

  return (
    <div className="studio-shell">
      <audio key={songUrl} ref={songRef} src={songUrl || undefined} preload="auto" />
      {live ? (
        <video
          ref={liveRef}
          className={`studio-video ${facing === "user" ? "mirror" : ""}`}
          playsInline
          muted
          autoPlay
        />
      ) : (
        <video
          ref={takeRef}
          className="studio-video"
          src={takeUrl}
          playsInline
          loop
          muted
          autoPlay
          onLoadedMetadata={(event) => {
            const d = event.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) {
              setDuration(d);
              setStart(0);
            }
          }}
          onTimeUpdate={(event) => {
            const video = event.currentTarget;
            const end = start + windowLen;
            if (video.currentTime < start) video.currentTime = start;
            if (video.currentTime > end) video.currentTime = start;
          }}
        />
      )}
      <div className="studio-top">
        <button type="button" className="studio-icon" onClick={() => router.push("/clips")} aria-label="Close">
          <X size={22} />
        </button>
        <Wordmark height={16} />
        <div className="seg clip-len" role="tablist" aria-label="Clip length">
          <button type="button" className={max === 15 && live ? "on on-yellow" : !live && length === 15 ? "on on-yellow" : ""} onClick={() => (live ? setMax(15) : setLength(15))}>
            15s
          </button>
          <button type="button" className={max === 30 && live ? "on on-yellow" : !live && length === 30 ? "on on-yellow" : ""} onClick={() => (live ? setMax(30) : setLength(30))}>
            30s
          </button>
        </div>
        {live ? <span className="studio-icon ghost" aria-hidden /> : (
          <button type="button" className="studio-icon" onClick={retake} aria-label="Retake">
            <RefreshCcw size={20} />
          </button>
        )}
      </div>
      {live && (
        <div className="studio-tools">
          <button type="button" className="studio-tool" onClick={() => setFacing((v) => (v === "user" ? "environment" : "user"))}>
            <FlipHorizontal2 size={20} />
            flip
          </button>
          <button type="button" className={`studio-tool ${timerOn ? "on" : ""}`} onClick={() => setTimerOn((v) => !v)}>
            <Timer size={20} />
            {timerOn ? "3s" : "off"}
          </button>
          {facing === "environment" ? (
            <button type="button" className={`studio-tool ${flash ? "on" : ""}`} onClick={() => void toggleFlash()}>
              <Zap size={20} />
              flash
            </button>
          ) : null}
        </div>
      )}
      {phase === "count" && <p className="studio-count">{count}</p>}
      {phase === "rec" && (
        <p className="studio-timer">
          {clock(elapsed)} / {clock(max)}
        </p>
      )}
      {phase === "edit" && (
        <div className="studio-edit">
          <div
            className="studio-trim-track clip-track"
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              setFromClientX(event.clientX);
            }}
            onPointerMove={(event) => {
              if (event.buttons) setFromClientX(event.clientX);
            }}
          >
            <div className="clip-window" style={{ left: `${left}%`, width: `${Math.max(width, 8)}%` }} />
          </div>
          <p className="muted text-center text-xs">
            {duration ? `${clock(start)} – ${clock(start + windowLen)}` : "reading the take…"}
          </p>
          <input
            value={caption}
            maxLength={200}
            placeholder="caption this"
            onChange={(event) => setCaption(event.target.value)}
          />
          <button type="button" disabled={busy || !takeFile} className="btn btn-yellow btn-wide" onClick={() => void post()}>
            {busy ? "posting…" : "post clip"}
          </button>
        </div>
      )}
      {live && (
        <div className="studio-bottom">
          <button type="button" className={`studio-song ${songUrl ? "on" : ""}`} onClick={() => setSongsOpen((v) => !v)}>
            <Music2 size={18} />
            <span className="truncate">{songName || "song"}</span>
          </button>
          <button
            type="button"
            className={`studio-rec ${phase === "rec" ? "hot" : ""}`}
            style={{ ["--p" as string]: phase === "rec" ? Math.min(100, (elapsed / max) * 100) : 0 }}
            onClick={() => void tapRecord()}
            aria-label={phase === "rec" ? "Stop" : "Record"}
          >
            <span />
          </button>
          <label className="studio-roll">
            <Camera size={18} />
            roll
            <input
              type="file"
              accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) onImport(file);
                event.target.value = "";
              }}
            />
          </label>
        </div>
      )}
      {songsOpen && (
        <div className="studio-sheet">
          <div className="studio-sheet-head">
            <p>play a song while you record</p>
            <button type="button" onClick={() => setSongsOpen(false)}>
              done
            </button>
          </div>
          {withSong.length > 0 && (
            <div className="studio-songs">
              {withSong.slice(0, 12).map((item) => {
                const url = item.fileUrl || item.previewUrl || "";
                return (
                  <button
                    type="button"
                    key={item.id}
                    className={songUrl === url ? "on" : ""}
                    onClick={() => {
                      setSongUrl(url);
                      setSongName(item.title);
                      setSongsOpen(false);
                    }}
                  >
                    {item.title}
                  </button>
                );
              })}
            </div>
          )}
          <FileDrop
            kind="audio"
            label="your song"
            hint="mp3 / wav / m4a"
            value={songUrl}
            preview={false}
            onPick={(file) => setSongName(file.name.replace(/\.[^.]+$/, ""))}
            onChange={(url, name) => {
              setSongUrl(url);
              if (name) setSongName(name.replace(/\.[^.]+$/, ""));
            }}
          />
          {songUrl ? (
            <button
              type="button"
              className="muted mt-3 text-sm"
              onClick={() => {
                setSongUrl("");
                setSongName("");
              }}
            >
              no song
            </button>
          ) : null}
        </div>
      )}
      {camError && phase === "live" && (
        <div className="studio-msg">
          <p>{camError}</p>
          <button type="button" className="btn btn-yellow mt-3" onClick={() => void startCam()}>
            retry
          </button>
        </div>
      )}
      <div className="studio-err">
        <ErrorNote>{error}</ErrorNote>
      </div>
    </div>
  );
}
