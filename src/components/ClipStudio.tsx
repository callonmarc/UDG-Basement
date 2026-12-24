"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Camera,
  ChevronRight,
  FlipHorizontal2,
  Music2,
  Pause,
  Redo2,
  Play,
  Plus,
  RefreshCcw,
  Sparkles,
  Undo2,
  Timer,
  Type,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import { FileDrop } from "./FileDrop";
import { Wordmark } from "./Logo";
import { ErrorNote } from "./ui";
import { clock } from "@/lib/format";
import { uploadMedia } from "@/lib/client-upload";
import { ClipTimeline, TextRange } from "./ClipTimeline";
import { Filmstrip } from "./Filmstrip";
import { FxTimeline } from "./FxTimeline";
import { clampFxClip, fxAt, FX_FADE, FX_LABEL, nearestBeat, type EditFxKey, type FxClip, textAt, type ClipText } from "@/lib/fx";
import { LOOKS, lookById, type LookId } from "@/lib/looks";
import {
  bakeClip,
  cameraStream,
  cueSong,
  decodeSong,
  fileForRecording,
  hearSong,
  holdSong,
  hushSongs,
  measureDuration,
  mixSong,
  playPreview,
  recorderOptions,
  releaseSong,
  setSongLive,
  unlockAudio,
  setTrackZoom,
  startCanvasPump,
  zoomAt,
  zoomRange,
  type ZoomMark,
} from "@/lib/record";
import {
  cutLength,
  directedCut,
  joinStyle,
  TRANSITION_DIRS,
  TRANSITIONS,
  TRANSITION_MAX,
  TRANSITION_MIN,
  TRANSITION_SEC,
  type TransitionDir,
  type TransitionKey,
} from "@/lib/transitions";
import type { Listing, Profile } from "@/lib/types";

type MaxLen = 15 | 30;
type Speed = 0.5 | 0.75 | 1 | 1.5 | 2;
type Phase = "pick" | "live" | "count" | "rec" | "takes" | "edit";
type Mode = "music" | "social";

type Take = {
  id: string;
  file: File;
  url: string;
  duration: number;
  start: number;
  length: number;
  speed: Speed;
  fx: FxClip[];
  inStyle: TransitionKey;
  outStyle: TransitionKey;
  inLen: number;
  outLen: number;
  inDir: TransitionDir;
  outDir: TransitionDir;
  mirror: boolean;
  zooms: ZoomMark[];
};

const CUT_DEFAULTS = {
  inStyle: "cut" as TransitionKey,
  outStyle: "cut" as TransitionKey,
  inLen: TRANSITION_SEC,
  outLen: TRANSITION_SEC,
  inDir: "left" as TransitionDir,
  outDir: "left" as TransitionDir,
};

type Snapshot = { takes: Take[]; text: ClipText };

function takeSpan(take: Take) {
  if (!take.duration) return Math.max(0.2, take.length);
  return Math.min(take.length, Math.max(0.2, take.duration - take.start));
}

function takePlay(take: Take) {
  return takeSpan(take) / (take.speed || 1);
}

const TEXT_MIN = 0.5;
const TEXT_MAX = 3;
const PLAIN_TEXT: ClipText = { body: "", x: 0.5, y: 0.5, size: 1, color: "#ffffff", from: 0, to: null };

function fingerGap(spots: { x: number; y: number }[]) {
  // The picture is 9 by 16, so a step down is longer than the same step across.
  return Math.hypot((spots[0].x - spots[1].x) * 9, (spots[0].y - spots[1].y) * 16);
}

const markClock = { shown: 0, at: 0 };

function smoothMarkTime(_target: number, playing: boolean) {
  const now = performance.now();
  if (!markClock.at) markClock.at = now;
  const dt = Math.min(0.08, Math.max(0, (now - markClock.at) / 1000));
  markClock.at = now;
  if (playing) markClock.shown += dt;
  return markClock.shown;
}

function songOffset(takes: Take[], index: number) {
  return takes.slice(0, index).reduce((sum, take) => sum + takeSpan(take) * (take.speed || 1), 0);
}

export function ClipStudio({ me, beats }: { me: Profile; beats: Listing[] }) {
  const router = useRouter();
  const liveRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rollRef = useRef<HTMLInputElement>(null);
  const takeRef = useRef<HTMLVideoElement>(null);
  const nextRef = useRef<HTMLVideoElement>(null);
  const songRef = useRef<HTMLAudioElement>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const camRef = useRef<MediaStream | null>(null);
  const mixClose = useRef<() => void>(() => undefined);
  const mixHear = useRef<(on: boolean) => void>(() => undefined);
  const zoomLog = useRef<ZoomMark[]>([]);
  const zoomBusy = useRef(false);
  const zoomNext = useRef<number | null>(null);
  const scrubbing = useRef(false);
  const seekNext = useRef<number | null>(null);
  const seekWait = useRef(false);
  const startAt = useRef<number | null>(null);
  const press = useRef(0);
  const takeUrls = useRef(new Set<string>());
  const lastEdit = useRef({ tag: "", at: 0 });
  const recStarted = useRef(0);
  const sheetRef = useRef<HTMLDivElement>(null);
  const mixPrep = useRef<Awaited<ReturnType<typeof mixSong>> | null>(null);
  const mixArm = useRef<Promise<Awaited<ReturnType<typeof mixSong>>> | null>(null);
  const pumpStop = useRef<() => void>(() => undefined);
  const timer = useRef<number>(0);
  const timerLabel = useRef<HTMLParagraphElement>(null);
  const recBtn = useRef<HTMLButtonElement>(null);
  const songMeter = useRef<HTMLElement>(null);
  const previewPaused = useRef(false);
  const pinch = useRef<{ dist: number; zoom: number } | null>(null);
  const lookRef = useRef({ id: "none" as LookId, intensity: 1, zoom: 1, digital: true, mirror: true });
  const fxRef = useRef<FxClip[]>([]);
  const takesRef = useRef<Take[]>([]);
  const joinRef = useRef<{ style: TransitionKey; progress: number; mode: "in" | "out" | "join"; dir?: TransitionDir } | null>(null);
  const compareRef = useRef(false);
  const freezeRef = useRef(false);
  const reverseRef = useRef(false);
  const rampRef = useRef(false);
  const phaseRef = useRef<Phase>("pick");
  const textRef = useRef<ClipText>(PLAIN_TEXT);
  const clipTime = useRef<HTMLSpanElement>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const grip = useRef<{ mode: "move" | "size"; gap: number; size: number; dx: number; dy: number } | null>(null);

  const [mode, setMode] = useState<Mode | null>(null);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [max, setMax] = useState<MaxLen>(15);
  const [phase, setPhase] = useState<Phase>("pick");
  const [count, setCount] = useState(3);
  const [takes, setTakes] = useState<Take[]>([]);
  const [activeTake, setActiveTake] = useState(0);
  const [caption, setCaption] = useState("");
  const [songUrl, setSongUrl] = useState("");
  const [songName, setSongName] = useState("");
  const [songStart, setSongStart] = useState(0);
  const [songDur, setSongDur] = useState(0);
  const [songBpm, setSongBpm] = useState(0);
  const [songsOpen, setSongsOpen] = useState(false);
  const [songOn, setSongOn] = useState(true);
  const songOnRef = useRef(true);
  const [looksOpen, setLooksOpen] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [camError, setCamError] = useState("");
  const [timerOn, setTimerOn] = useState(true);
  const [flash, setFlash] = useState(false);
  const [speed, setSpeed] = useState<Speed>(1);
  const [zoom, setZoom] = useState(1);
  const [zoomMax, setZoomMax] = useState(3);
  const [hardwareZoom, setHardwareZoom] = useState(false);
  const [lookId, setLookId] = useState<LookId>("none");
  const [intensity, setIntensity] = useState(1);
  const [text, setText] = useState<ClipText>(PLAIN_TEXT);
  const [finishing, setFinishing] = useState(false);
  const [fxOpen, setFxOpen] = useState(false);
  const [fxPick, setFxPick] = useState<string | null>(null);
  const [previewOn, setPreviewOn] = useState(true);
  const [sheetSnap, setSheetSnap] = useState<"peek" | "mid" | "full">("mid");
  const [transOpen, setTransOpen] = useState(false);
  const [editTool, setEditTool] = useState<"trim" | "speed" | "filters" | "fx" | "cuts" | "text">("trim");
  const [cutSide, setCutSide] = useState<"in" | "join" | "out">("in");
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const undoRef = useRef<Snapshot[]>([]);
  const redoRef = useRef<Snapshot[]>([]);
  const [seqJump, setSeqJump] = useState(0);
  const [previewEpoch, setPreviewEpoch] = useState(0);
  const [playingTake, setPlayingTake] = useState(0);
  const playIndexRef = useRef(0);
  const [reverse, setReverse] = useState(false);
  const [freeze, setFreeze] = useState(false);
  const [ramp, setRamp] = useState(false);
  const withSong = beats.filter((item) => item.fileUrl || item.previewUrl);
  const look = lookById(lookId);
  void me;

  lookRef.current = {
    id: lookId,
    intensity,
    zoom: hardwareZoom ? 1 : zoom,
    digital: !hardwareZoom,
    mirror: facing === "user",
  };
  fxRef.current = takes[playingTake]?.fx ?? takes[activeTake]?.fx ?? [];
  takesRef.current = takes;
  freezeRef.current = freeze;
  reverseRef.current = reverse;
  rampRef.current = ramp;
  songOnRef.current = songOn;
  previewPaused.current = !previewOn;
  phaseRef.current = phase;

  useEffect(() => {
    setSongLive(true);
    const urls = takeUrls.current;
    const song = songRef.current;
    const hush = () => {
      hushSongs();
      mixHear.current(false);
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") hush();
      else if (songOnRef.current && phaseRef.current === "rec") mixHear.current(true);
      else if (songOnRef.current && songRef.current && (phaseRef.current === "live" || phaseRef.current === "takes" || phaseRef.current === "edit")) {
        void hearSong(songRef.current);
      }
    };
    window.addEventListener("pagehide", hush);
    window.addEventListener("freeze", hush);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("pagehide", hush);
      window.removeEventListener("freeze", hush);
      document.removeEventListener("visibilitychange", onHide);
      stopRec();
      stopCam();
      releaseSong(song);
      hushSongs();
      setSongLive(false);
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  useEffect(() => {
    if (phase === "pick" || phase === "takes" || phase === "edit") return;
    void startCam();
    return () => stopCam();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facing, phase === "pick" || phase === "takes" || phase === "edit"]);

  useEffect(() => {
    if (phase !== "takes" && phase !== "edit") return;
    const video = takeRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    // The preview is shown small, so a smaller canvas looks the same and runs smoother.
    canvas.width = 540;
    canvas.height = 960;
    video.playbackRate = takes[activeTake]?.speed || 1;
    pumpStop.current();
    const shown = () => takesRef.current[playIndexRef.current];
    const after = () => takesRef.current[playIndexRef.current + 1] ?? takesRef.current[0];
    const clipNow = () => {
      const part = shown();
      if (!part) return 0;
      const before = takesRef.current.slice(0, playIndexRef.current).reduce((sum, item) => sum + takePlay(item), 0);
      return before + Math.max(0, video.currentTime - part.start) / (part.speed || 1);
    };
    pumpStop.current = startCanvasPump(video, canvas, () => ({
      mirror: Boolean(shown()?.mirror),
      zoom: zoomAt(shown()?.zooms, video.currentTime),
      nextMirror: Boolean(after()?.mirror),
      nextZoom: zoomAt(after()?.zooms, nextRef.current?.currentTime ?? 0),
      look: lookById(lookRef.current.id),
      intensity: lookRef.current.intensity,
      edit: compareRef.current
        ? undefined
        : phase === "edit" || phase === "takes"
          ? fxAt(fxRef.current, takeRef.current?.currentTime ?? 0)
          : undefined,
      next: joinRef.current?.mode === "join" ? nextRef.current : undefined,
      nextEdit: nextRef.current ? fxAt(after()?.fx, nextRef.current.currentTime) : undefined,
      transition: joinRef.current ?? undefined,
      // Always show it while it's being moved, even outside its time.
      text: grip.current ? textRef.current : textAt(textRef.current, clipNow()),
      mark: `UDG  @${me.username}`,
      time: smoothMarkTime(0, !previewPaused.current),
    }));
    return () => {
      pumpStop.current();
      pumpStop.current = () => undefined;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, activeTake, takes[activeTake]?.url, takes[activeTake]?.speed, previewEpoch]);

  useEffect(() => {
    if (phase !== "edit" && phase !== "takes") return;
    const video = takeRef.current;
    const incoming = nextRef.current;
    if (!video) return;
    let dead = false;
    void seqJump;
    const landed = (node: HTMLVideoElement) =>
      new Promise<void>((resolve) => {
        const done = () => {
          window.clearTimeout(id);
          node.removeEventListener("seeked", done);
          resolve();
        };
        const id = window.setTimeout(done, 400);
        node.addEventListener("seeked", done);
      });
    const playFrom = async (takeIndex: number, from?: number | null) => {
      const list = takesRef.current;
      const current = list[takeIndex];
      if (!current || dead) return;
      const entry = Math.max(current.start, Math.min(from ?? current.start, current.start + takeSpan(current) - 0.05));
      const sameFile = video.src === current.url;
      playIndexRef.current = takeIndex;
      setPlayingTake(takeIndex);
      fxRef.current = current.fx;
      if (!sameFile) video.src = current.url;
      video.playbackRate = current.speed || 1;
      video.muted = Boolean(songUrl && songOnRef.current);
      if (!sameFile) await video.play().catch(() => undefined);
      if (video.readyState < 1) {
        await new Promise<void>((resolve) => {
          video.onloadedmetadata = () => resolve();
        });
      }
      if (dead) return;
      // Two halves of one split already run on from each other, so leave the video rolling.
      if (!sameFile || Math.abs(video.currentTime - entry) > 0.12) {
        const seeked = landed(video);
        video.currentTime = entry;
        await seeked;
        if (dead) return;
      }
      joinRef.current = null;
      const song = songRef.current;
      if (song && songUrl && songOnRef.current) {
        void cueSong(song, songStart + songOffset(takesRef.current, takeIndex) + Math.max(0, entry - current.start), current.speed || 1);
      } else {
        holdSong(song);
      }
      const inLen = cutLength(current.inLen, takePlay(current));
      const outLen = cutLength(current.outLen, takePlay(current));
      const following = list[takeIndex + 1] as Take | undefined;
      const looping = takeIndex === list.length - 1;
      const openIn = takeIndex === 0;
      const outStyle = following
        ? joinStyle(current.outStyle, following.inStyle)
        : current.outStyle;
      const outDir = current.outDir || following?.inDir || "left";
      if (incoming && following && outStyle !== "cut") {
        if (incoming.src !== following.url) incoming.src = following.url;
        incoming.playbackRate = following.speed || 1;
        incoming.muted = true;
        incoming.currentTime = following.start;
        await new Promise<void>((resolve) => {
          if (incoming.readyState >= 2) {
            resolve();
            return;
          }
          incoming.onloadeddata = () => resolve();
          window.setTimeout(resolve, 400);
        });
        // It waits on its first frame. Playing it early would show footage twice.
        incoming.pause();
        if (dead) return;
      }
      await new Promise<void>((resolve) => {
        const step = () => {
          if (dead) {
            resolve();
            return;
          }
          if (freezeRef.current || previewPaused.current || scrubbing.current || reverseRef.current) {
            if (!video.paused) video.pause();
            if (scrubbing.current) joinRef.current = null;
            holdSong(song);
            window.requestAnimationFrame(step);
            return;
          }
          if (video.paused) void video.play().catch(() => undefined);
          const liveTake = takesRef.current[takeIndex] ?? current;
          const tape = fxAt(liveTake.fx, video.currentTime).tape;
          const rate = (liveTake.speed || 1) * (songUrl && songOnRef.current ? 1 : 1 - tape * 0.55);
          if (!rampRef.current && Math.abs(video.playbackRate - rate) > 0.01) video.playbackRate = rate;
          const liveEnd = liveTake.start + takeSpan(liveTake);
          if (video.currentTime < liveTake.start) video.currentTime = liveTake.start;
          const played = (video.currentTime - liveTake.start) / (liveTake.speed || 1);
          const heard = Math.max(0, video.currentTime - liveTake.start);
          const span = takePlay(liveTake);
          if (openIn && current.inStyle !== "cut" && played < inLen) {
            joinRef.current = { style: current.inStyle, progress: played / inLen, mode: "in", dir: current.inDir };
          } else if (following && outStyle !== "cut" && played > span - outLen && incoming && incoming.readyState >= 2) {
            joinRef.current = {
              style: outStyle,
              progress: Math.min(1, (played - (span - outLen)) / outLen),
              mode: "join",
              dir: outDir,
            };
          } else if (looping && current.outStyle !== "cut" && played > span - outLen) {
            joinRef.current = {
              style: current.outStyle,
              progress: Math.min(1, (played - (span - outLen)) / outLen),
              mode: "out",
              dir: current.outDir,
            };
          } else {
            joinRef.current = null;
          }
          if (song && songUrl && songOnRef.current) {
            if (song.playbackRate !== (liveTake.speed || 1)) song.playbackRate = liveTake.speed || 1;
            const want = songStart + songOffset(takesRef.current, takeIndex) + heard;
            const seqEnd = songStart + takesRef.current.reduce((sum, item) => sum + takeSpan(item) * (item.speed || 1), 0);
            if (want >= seqEnd - 0.03) holdSong(song, seqEnd);
            else {
              if (song.paused) void hearSong(song);
              if (Math.abs(song.currentTime - want) > 0.55) song.currentTime = want;
            }
          }
          if (video.ended || video.currentTime >= liveEnd - 0.04) {
            // Hold the last frame of the cut until the next part is ready to draw.
            if (joinRef.current?.mode === "join") joinRef.current.progress = 1;
            else joinRef.current = null;
            resolve();
            return;
          }
          window.requestAnimationFrame(step);
        };
        step();
      });
      if (dead) return;
      const nextIndex = takeIndex + 1 < list.length ? takeIndex + 1 : 0;
      void playFrom(nextIndex);
    };
    const from = startAt.current;
    startAt.current = null;
    void playFrom(activeTake, from);
    return () => {
      dead = true;
      joinRef.current = null;
      video.pause();
      incoming?.pause();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, seqJump, takes.map((take) => `${take.id}:${take.url}:${take.inStyle}:${take.outStyle}:${take.inLen}:${take.outLen}:${take.inDir}:${take.outDir}`).join("|"), songUrl, songStart]);

  useEffect(() => {
    if (phase !== "edit") return;
    const video = takeRef.current;
    const current = takes[activeTake];
    if (!video || !current) return;
    if (freeze) {
      video.pause();
      return;
    }
    if (reverse) {
      video.pause();
      let raf = 0;
      let last = performance.now();
      const end = current.start + (current.duration ? Math.min(current.length, current.duration) : current.length);
      const step = (now: number) => {
        const dt = (now - last) / 1000;
        if (!video.seeking) last = now;
        let next = video.currentTime - dt * (current.speed || 1);
        if (next <= current.start) next = end;
        if (!video.seeking && !scrubbing.current && !previewPaused.current) video.currentTime = next;
        raf = window.requestAnimationFrame(step);
      };
      raf = window.requestAnimationFrame(step);
      return () => window.cancelAnimationFrame(raf);
    }
    if (!ramp) return;
    const started = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const p = ((now - started) / 3200) % 1;
      video.playbackRate = p < 0.5 ? 1.8 - p * 2.2 : 0.7 + (p - 0.5) * 2.2;
      raf = window.requestAnimationFrame(step);
    };
    raf = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(raf);
      video.playbackRate = current.speed || 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, reverse, freeze, ramp, activeTake]);

  useEffect(() => {
    const song = songRef.current;
    if (!songUrl || !song) return;
    if (songsOpen || !songOn) {
      setSongLive(false);
      song.pause();
      return;
    }
    setSongLive(true);
    if (phase === "live") {
      void cueSong(song, songStart + songOffset(takesRef.current, takesRef.current.length), 1);
      return;
    }
    if (phase === "count") {
      holdSong(song, songStart + songOffset(takesRef.current, takesRef.current.length));
      return;
    }
    if (phase === "rec") {
      mixHear.current(songOn);
      if (!songOn) holdSong(song);
      return;
    }
    if (phase === "takes" || phase === "edit") {
      if (!previewOn || freeze) {
        holdSong(song);
        return;
      }
      const index = playIndexRef.current;
      const current = takesRef.current[index];
      const video = takeRef.current;
      const heard = current && video ? Math.max(0, video.currentTime - current.start) : 0;
      void cueSong(song, songStart + songOffset(takesRef.current, index) + heard, current?.speed || 1);
      return;
    }
    song.pause();
  }, [phase, songUrl, songStart, songsOpen, songOn, previewOn, freeze]);

  useEffect(() => {
    if (phase !== "live" && phase !== "count" && phase !== "rec") return;
    let raf = 0;
    const tick = () => {
      const song = songRef.current;
      const meter = songMeter.current;
      const offset = songOffset(takesRef.current, takesRef.current.length);
      const rate = phase === "rec" ? speed : 1;
      const windowLen = max * rate;
      const played =
        phase === "rec"
          ? Math.max(0, ((performance.now() - recStarted.current) / 1000) * rate)
          : song && songUrl && songOn
            ? Math.max(0, song.currentTime - songStart - offset)
            : 0;
      if (meter) meter.style.transform = `scaleX(${Math.min(1, played / Math.max(0.2, windowLen))})`;
      if (phase === "live" && song && songOn && song.currentTime >= songStart + offset + max - 0.03) {
        holdSong(song, songStart + offset + max);
      }
      if (phase === "rec" && song && song.currentTime >= songStart + offset + max * rate - 0.03) {
        holdSong(song, songStart + offset + max * rate);
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [phase, songUrl, songOn, songStart, max, speed]);

  useEffect(() => {
    if (phase !== "takes" && phase !== "edit") return;
    const song = songRef.current;
    if (!song || !songUrl || !songOn) return;
    const end = songStart + takesRef.current.reduce((sum, take) => sum + takeSpan(take) * (take.speed || 1), 0);
    const onTime = () => {
      if (song.currentTime >= end - 0.03) holdSong(song, end);
    };
    song.addEventListener("timeupdate", onTime);
    return () => song.removeEventListener("timeupdate", onTime);
  }, [phase, songUrl, songOn, songStart, takes]);

  useEffect(() => {
    if (songUrl) void decodeSong(songUrl);
  }, [songUrl]);

  useEffect(() => {
    if (takeRef.current) takeRef.current.muted = Boolean(songUrl && songOn);
  }, [songUrl, songOn, phase]);

  async function startCam() {
    setCamError("");
    setError("");
    stopCam();
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamError("This browser can't open the camera. Import a clip instead.");
      return;
    }
    try {
      const stream = await cameraStream(facing);
      camRef.current = stream;
      setFlash(false);
      const range = zoomRange(stream);
      setHardwareZoom(range.hardware);
      setZoom(range.min);
      setZoomMax(range.max);
      if (liveRef.current) {
        liveRef.current.srcObject = stream;
        await liveRef.current.play().catch(() => undefined);
      }
      const canvas = canvasRef.current;
      const video = liveRef.current;
      if (canvas && video) {
        canvas.width = 720;
        canvas.height = 1280;
        pumpStop.current();
        pumpStop.current = startCanvasPump(
          video,
          canvas,
          // With no look on, the camera video itself is on screen and nothing needs drawing.
          () =>
            lookRef.current.id === "none"
              ? null
              : {
                  mirror: lookRef.current.mirror,
                  zoom: lookRef.current.digital ? lookRef.current.zoom : 1,
                  look: lookById(lookRef.current.id),
                  intensity: lookRef.current.intensity,
                },
          "camera",
        );
      }
      if (songUrl && songOnRef.current) void armMix();
    } catch {
      setCamError("Allow the camera and mic, then tap retry.");
    }
  }

  function stopCam() {
    pumpStop.current();
    pumpStop.current = () => undefined;
    camRef.current?.getTracks().forEach((track) => track.stop());
    camRef.current = null;
    mixClose.current();
    mixClose.current = () => undefined;
    mixHear.current = () => undefined;
    mixPrep.current?.close();
    mixPrep.current = null;
    mixArm.current = null;
    if (liveRef.current) liveRef.current.srcObject = null;
  }

  async function armMix() {
    const cam = camRef.current;
    mixPrep.current?.close();
    mixPrep.current = null;
    if (!cam) {
      mixArm.current = null;
      return;
    }
    const songAt = songStart + songOffset(takesRef.current, takesRef.current.length);
    const pending = mixSong(cam, songUrl && songOn ? songUrl : "", songAt, speed);
    mixArm.current = pending;
    const mixed = await pending;
    if (mixArm.current === pending) mixPrep.current = mixed;
    else mixed.close();
  }

  function stopRec() {
    window.clearInterval(timer.current);
    if (recRef.current && recRef.current.state !== "inactive") recRef.current.stop();
    recRef.current = null;
    mixHear.current(false);
    holdSong(songRef.current);
  }

  function toggleSong() {
    if (!songUrl) {
      setSongsOpen(true);
      return;
    }
    const next = !songOnRef.current;
    songOnRef.current = next;
    setSongOn(next);
    setSongLive(next);
    if (!next) {
      holdSong(songRef.current);
      mixHear.current(false);
      return;
    }
    mixHear.current(phaseRef.current === "rec");
    if (phaseRef.current !== "rec" && songRef.current) void hearSong(songRef.current);
  }

  async function applyZoom(next: number) {
    const rangeMin = hardwareZoom ? zoomRange(camRef.current).min : 1;
    const clamped = Math.min(zoomMax, Math.max(rangeMin, next));
    setZoom(clamped);
    if (!hardwareZoom) {
      if (phaseRef.current === "rec") zoomLog.current.push({ at: (performance.now() - recStarted.current) / 1000, zoom: clamped });
      return;
    }
    // The camera can't take a new zoom for every pixel of a pinch, so only the latest one is sent.
    zoomNext.current = clamped;
    if (zoomBusy.current) return;
    zoomBusy.current = true;
    while (zoomNext.current != null) {
      const value: number = zoomNext.current;
      zoomNext.current = null;
      await setTrackZoom(camRef.current, value);
    }
    zoomBusy.current = false;
  }

  async function tapRecord() {
    unlockAudio();
    if (phase === "rec") {
      stopRec();
      return;
    }
    if (timerOn) {
      await beginCount();
      return;
    }
    if (!camRef.current) await startCam();
    holdSong(songRef.current, songStart + songOffset(takesRef.current, takesRef.current.length));
    await armMix();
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
    if ((phase !== "live" && phase !== "takes") || !camRef.current) {
      setPhase("live");
      await startCam();
      if (!camRef.current) return;
    }
    setError("");
    setCount(3);
    setPhase("count");
    holdSong(songRef.current, songStart + songOffset(takesRef.current, takesRef.current.length));
    void armMix();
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
    const song = songUrl && songOn ? songRef.current : null;
    const songAt = songStart + songOffset(takes, takes.length);
    const mixed = mixPrep.current ?? (mixArm.current ? await mixArm.current : await mixSong(cam, song ? songUrl : "", songAt, speed));
    mixPrep.current = null;
    mixArm.current = null;
    mixClose.current = mixed.close;
    mixHear.current = mixed.hear;
    // Record the camera itself. Going through a canvas first is what made takes choppy.
    const recordStream = new MediaStream([...cam.getVideoTracks(), ...mixed.stream.getAudioTracks()]);
    const mirror = facing === "user";
    zoomLog.current = [{ at: 0, zoom: hardwareZoom ? 1 : zoom }];
    const chunks: Blob[] = [];
    let rec: MediaRecorder;
    try {
      rec = new MediaRecorder(recordStream, recorderOptions(8_000_000));
    } catch {
      setError("Couldn't start a recording on this phone.");
      setPhase("live");
      mixed.close();
      return;
    }
    rec.ondataavailable = (event) => {
      if (event.data.size) chunks.push(event.data);
    };
    rec.onstop = async () => {
      const elapsed = (performance.now() - recStarted.current) / 1000;
      const zooms = zoomLog.current;
      stopCam();
      const blob = new Blob(chunks, { type: rec.mimeType || "video/webm" });
      const file = fileForRecording(blob);
      const url = URL.createObjectURL(file);
      takeUrls.current.add(url);
      const duration = await measureDuration(url, elapsed);
      addTake({
        id: crypto.randomUUID(),
        file,
        url,
        duration,
        start: 0,
        length: Math.min(max, duration),
        speed,
        fx: [],
        ...CUT_DEFAULTS,
        mirror,
        zooms,
      });
    };
    recRef.current = rec;
    rec.start(200);
    mixed.start();
    mixed.hear(Boolean(song));
    if (song && !mixed.monitored) void cueSong(song, songAt, speed);
    else holdSong(songRef.current);
    recStarted.current = performance.now();
    setPhase("rec");
    const started = recStarted.current;
    timer.current = window.setInterval(() => {
      const sec = (performance.now() - started) / 1000;
      if (timerLabel.current) timerLabel.current.textContent = `${clock(sec)} / ${clock(max)}`;
      if (recBtn.current) recBtn.current.style.setProperty("--p", String(Math.min(100, (sec / max) * 100)));
      if (sec >= max) stopRec();
    }, 80);
  }

  function addTake(take: Take) {
    const next = [...takesRef.current, take];
    setTakes(next);
    setActiveTake(next.length - 1);
    setEditTool("trim");
    setPreviewOn(true);
    setPhase("edit");
  }

  async function onImport(file: File) {
    stopRec();
    stopCam();
    setError("");
    const url = URL.createObjectURL(file);
    takeUrls.current.add(url);
    const duration = await measureDuration(url);
    if (!duration) {
      if (phaseRef.current !== "pick") void startCam();
      setError("This phone can't open that video. Try an mp4 or mov.");
      return;
    }
    addTake({
      id: crypto.randomUUID(),
      file,
      url,
      duration,
      start: 0,
      length: Math.min(max, duration),
      speed: 1,
      fx: [],
      ...CUT_DEFAULTS,
      mirror: false,
      zooms: [],
    });
  }

  function anotherTake() {
    setPhase("live");
  }

  function snapshotTakes(): Snapshot {
    return {
      text: textRef.current,
      takes: takesRef.current.map((take) => ({ ...take, fx: take.fx.map((clip) => ({ ...clip })) })),
    };
  }

  /** Pass a tag for sliders, so one drag is one undo instead of dozens. */
  function rememberTakes(tag = "") {
    const now = performance.now();
    const same = tag !== "" && lastEdit.current.tag === tag && now - lastEdit.current.at < 900;
    lastEdit.current = { tag, at: now };
    if (same) return;
    undoRef.current.push(snapshotTakes());
    if (undoRef.current.length > 24) undoRef.current.shift();
    redoRef.current = [];
    setCanUndo(true);
    setCanRedo(false);
  }

  function undoEdit() {
    const previous = undoRef.current.pop();
    if (!previous) return;
    lastEdit.current.tag = "";
    redoRef.current.push(snapshotTakes());
    setTakes(previous.takes);
    setText(previous.text);
    setActiveTake((index) => Math.min(index, Math.max(0, previous.takes.length - 1)));
    setCanUndo(undoRef.current.length > 0);
    setCanRedo(true);
  }

  function redoEdit() {
    const next = redoRef.current.pop();
    if (!next) return;
    undoRef.current.push(snapshotTakes());
    setTakes(next.takes);
    setText(next.text);
    setActiveTake((index) => Math.min(index, Math.max(0, next.takes.length - 1)));
    setCanUndo(true);
    setCanRedo(redoRef.current.length > 0);
  }

  function dropTake(id: string) {
    rememberTakes();
    const next = takes.filter((take) => take.id !== id);
    // The file stays open until the editor closes, so undo can bring the part back.
    setTakes(next);
    setActiveTake(Math.max(0, Math.min(activeTake, next.length - 1)));
    if (next.length === 0) setPhase(mode ? "live" : "pick");
  }

  function moveTake(from: number, to: number) {
    rememberTakes();
    const next = [...takes];
    const [held] = next.splice(from, 1);
    next.splice(to, 0, held);
    setTakes(next);
    setActiveTake(to);
  }

  function copyTake() {
    const current = takes[activeTake];
    if (!current) return;
    rememberTakes();
    const copy: Take = { ...current, id: crypto.randomUUID(), fx: current.fx.map((clip) => ({ ...clip, id: crypto.randomUUID() })) };
    setTakes([...takes.slice(0, activeTake + 1), copy, ...takes.slice(activeTake + 1)]);
    setActiveTake(activeTake + 1);
  }

  function splitTake() {
    // Split the part that's on screen, which can be a later one while the clip plays through.
    const index = playIndexRef.current < takes.length ? playIndexRef.current : activeTake;
    const current = takes[index];
    const video = takeRef.current;
    if (!current || !video) return;
    const start = current.start;
    const end = current.start + takeSpan(current);
    const playhead = video.currentTime;
    const at = playhead > start + 0.35 && playhead < end - 0.35 ? playhead : start + (end - start) / 2;
    if (end - start < 0.8) return;
    rememberTakes();
    const head: Take = { ...current, id: crypto.randomUUID(), length: at - start, outStyle: "cut", fx: current.fx.map((clip) => ({ ...clip })) };
    const tail: Take = {
      ...current,
      id: crypto.randomUUID(),
      start: at,
      length: end - at,
      inStyle: "cut",
      fx: current.fx.map((clip) => ({ ...clip })),
    };
    setTakes((list) => list.flatMap((take, i) => (i === index ? [head, tail] : [take])));
    setActiveTake(index + 1);
  }

  function retakeAll() {
    if (!window.confirm("Start over? This deletes every part you filmed.")) return;
    undoRef.current = [];
    redoRef.current = [];
    setCanUndo(false);
    setCanRedo(false);
    setTakes([]);
    setText(PLAIN_TEXT);
    setFinishing(false);
    setActiveTake(0);
    setPhase("live");
  }

  function patchTake(partial: Partial<Take>, tag = "") {
    rememberTakes(tag);
    setTakes((list) => list.map((take, i) => (i === activeTake ? { ...take, ...partial } : take)));
  }

  function addFx(key: EditFxKey) {
    const current = takes[activeTake];
    if (!current) return;
    const duration = current.duration || current.length || max;
    const start = Math.min(takeRef.current?.currentTime ?? current.start, Math.max(0, duration - 0.4));
    const clip = clampFxClip(
      {
        id: crypto.randomUUID(),
        key,
        amount: 0.8,
        fade: FX_FADE,
        start,
        end: Math.min(duration, start + Math.max(1.2, duration * 0.4)),
      },
      duration,
    );
    patchTake({ fx: [...current.fx, clip] });
    setFxPick(clip.id);
  }

  function patchFx(id: string, next: FxClip, tag = "") {
    const current = takes[activeTake];
    if (!current) return;
    const duration = current.duration || current.length || max;
    patchTake({ fx: current.fx.map((clip) => (clip.id === id ? clampFxClip(next, duration) : clip)) }, tag);
  }

  function dropFx(id: string) {
    const current = takes[activeTake];
    if (!current) return;
    patchTake({ fx: current.fx.filter((clip) => clip.id !== id) });
    setFxPick((picked) => (picked === id ? null : picked));
  }

  /** Seeks one at a time and always lands on the latest spot, so a fast drag never falls behind. */
  function seekTake(time: number) {
    const video = takeRef.current;
    if (!video) return;
    seekNext.current = time;
    if (seekWait.current) return;
    const go = () => {
      const next = seekNext.current;
      seekNext.current = null;
      seekWait.current = false;
      if (next == null || !scrubbing.current) return;
      seekWait.current = true;
      const landed = () => {
        window.clearTimeout(id);
        video.removeEventListener("seeked", landed);
        go();
      };
      const id = window.setTimeout(landed, 400);
      video.addEventListener("seeked", landed);
      video.currentTime = next;
    };
    go();
  }

  function scrubStart() {
    const video = takeRef.current;
    const current = takes[activeTake];
    if (!video || !current) return;
    scrubbing.current = true;
    seekNext.current = null;
    video.pause();
    holdSong(songRef.current);
    if (video.src !== current.url) video.src = current.url;
    playIndexRef.current = activeTake;
    fxRef.current = current.fx;
    setPlayingTake(activeTake);
  }

  function scrubEnd(time: number) {
    if (!scrubbing.current) return;
    scrubbing.current = false;
    startAt.current = time;
    setSeqJump((n) => n + 1);
  }

  function closeStudio() {
    if (takesRef.current.length && !window.confirm("Leave without posting? Your clip will be lost.")) return;
    hushSongs();
    mixHear.current(false);
    router.push("/clips");
  }

  function songTimeAt(takeIndex: number, videoTime: number) {
    const current = takes[takeIndex];
    if (!current) return songStart;
    return songStart + songOffset(takes, takeIndex) + Math.max(0, videoTime - current.start);
  }

  function snapFxToBeat() {
    const current = takes[activeTake];
    const clip = current?.fx.find((item) => item.id === fxPick);
    if (!current || !clip || songBpm <= 0) return;
    const length = clip.end - clip.start;
    const beat = nearestBeat(songTimeAt(activeTake, clip.start), songStart, songBpm);
    const start = current.start + (beat - songStart - songOffset(takes, activeTake));
    patchFx(clip.id, { ...clip, start, end: start + length });
  }

  function snapCutToBeat() {
    const current = takes[activeTake];
    if (!current || songBpm <= 0 || !current.duration) return;
    const end = current.start + takeSpan(current);
    const beat = nearestBeat(songTimeAt(activeTake, end), songStart, songBpm);
    const nextEnd = current.start + (beat - songStart - songOffset(takes, activeTake));
    const length = Math.min(current.duration - current.start, Math.max(0.4, nextEnd - current.start));
    patchTake({ length });
    startAt.current = Math.max(current.start, current.start + length - 1);
    setSeqJump((n) => n + 1);
  }

  function previewCut(which: "in" | "join" | "out") {
    const current = takes[activeTake];
    if (!current) return;
    const span = takePlay(current);
    const len = cutLength(which === "in" ? current.inLen : current.outLen, span);
    const at = which === "in" ? current.start : current.start + takeSpan(current) - len * (current.speed || 1);
    // Start a moment early so the cut can be seen coming.
    startAt.current = Math.max(current.start, which === "in" ? at : at - 0.6);
    setPreviewOn(true);
    setSeqJump((n) => n + 1);
  }

  function setJoin(style: TransitionKey) {
    const current = takes[activeTake];
    const next = takes[activeTake + 1];
    if (!current) return;
    rememberTakes();
    setTakes((list) =>
      list.map((take, index) => {
        if (index === activeTake) return { ...take, outStyle: style };
        if (next && index === activeTake + 1) return { ...take, inStyle: style };
        return take;
      }),
    );
    previewCut("join");
  }

  function jumpTake(index: number, time?: number) {
    startAt.current = time ?? null;
    setActiveTake(index);
    setPlayingTake(index);
    setSeqJump((n) => n + 1);
  }

  /** Text changes share the undo buttons with the parts. */
  function patchText(partial: Partial<ClipText>, tag = "") {
    rememberTakes(tag);
    setText((current) => ({ ...current, ...partial }));
  }

  function canvasSpot(event: React.PointerEvent<HTMLCanvasElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
  }

  /** With the text tool open, the words can be dragged around, or pinched bigger and smaller. */
  function pressCanvas(event: React.PointerEvent<HTMLCanvasElement>) {
    if (phase !== "edit" || busy) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const spot = canvasSpot(event);
    fingers.current.set(event.pointerId, spot);
    if (editTool === "text" && !finishing && text.body.trim()) {
      const pair = [...fingers.current.values()];
      const near = Math.abs(spot.y - text.y) < 0.05 + 0.03 * text.size;
      if (pair.length === 2) {
        window.clearTimeout(press.current);
        press.current = 0;
        grip.current = { mode: "size", gap: fingerGap(pair), size: text.size, dx: 0, dy: 0 };
        return;
      }
      if (near) {
        grip.current = { mode: "move", gap: 0, size: text.size, dx: text.x - spot.x, dy: text.y - spot.y };
        return;
      }
    }
    window.clearTimeout(press.current);
    press.current = window.setTimeout(() => {
      press.current = 0;
      compareRef.current = true;
    }, 220);
  }

  function dragCanvas(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!fingers.current.has(event.pointerId)) return;
    const spot = canvasSpot(event);
    fingers.current.set(event.pointerId, spot);
    const held = grip.current;
    if (!held) return;
    if (held.mode === "size") {
      const pair = [...fingers.current.values()];
      if (pair.length < 2 || !held.gap) return;
      patchText({ size: Math.min(TEXT_MAX, Math.max(TEXT_MIN, (held.size * fingerGap(pair)) / held.gap)) }, "text-size");
      return;
    }
    // Clicks into the middle, so centered text is easy.
    const snap = (value: number) => (Math.abs(value - 0.5) < 0.02 ? 0.5 : value);
    const keep = (value: number) => Math.min(0.96, Math.max(0.04, value));
    patchText({ x: snap(keep(spot.x + held.dx)), y: snap(keep(spot.y + held.dy)) }, "text-drag");
  }

  function releaseCanvas(event: React.PointerEvent<HTMLCanvasElement>, tapped: boolean) {
    fingers.current.delete(event.pointerId);
    compareRef.current = false;
    if (grip.current) {
      if (fingers.current.size === 0) grip.current = null;
      return;
    }
    if (tapped && press.current && phase === "edit" && !busy) setPreviewOn((on) => !on);
    window.clearTimeout(press.current);
    press.current = 0;
  }

  async function post() {
    if (!takes.length || busy) return;
    unlockAudio();
    setBusy(true);
    setProgress(0);
    setError("");
    setPreviewOn(false);
    pumpStop.current();
    pumpStop.current = () => undefined;
    takeRef.current?.pause();
    nextRef.current?.pause();
    songRef.current?.pause();
    try {
      let file = takes[0].file;
      try {
        file = await bakeClip({
          takes: takes.map((take) => ({
            url: take.url,
            start: take.start,
            length: take.duration ? Math.min(take.length, take.duration - take.start) : take.length,
            speed: take.speed,
            fx: take.fx,
            inStyle: take.inStyle,
            outStyle: take.outStyle,
            inLen: take.inLen,
            outLen: take.outLen,
            inDir: take.inDir,
            outDir: take.outDir,
            mirror: take.mirror,
            zooms: take.zooms,
          })),
          look,
          intensity,
          text: { ...text, ...textSpan },
          reverse,
          freeze,
          ramp,
          songUrl: songUrl && songOn ? songUrl : undefined,
          songStart,
          mark: `UDG  @${me.username}`,
          onProgress: (ratio) => setProgress(Math.round(ratio * 100)),
        });
      } catch {
        setError("Couldn't apply the effect. Try posting again.");
        setBusy(false);
        setPreviewEpoch((n) => n + 1);
        return;
      }
      const clipUrl = await uploadMedia(file, "video");
      const first = takes[0];
      const windowLen = first.duration ? Math.min(first.length, first.duration) : first.length;
      const baked = file !== takes[0].file;
      const res = await fetch("/api/posts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          body: caption.trim() || "clip",
          kind: "triller",
          clipUrl,
          startSecond: baked ? 0 : Math.floor(first.start),
          clipSeconds: baked ? Math.max(1, Math.ceil(takes.reduce((n, take) => n + takePlay(take), 0))) : Math.max(1, Math.round(windowLen)),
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
      setPreviewEpoch((n) => n + 1);
    }
  }

  const clipLength = Math.max(0.3, takes.reduce((sum, item) => sum + takePlay(item), 0));
  // Trimming can leave the clip shorter than the text's own times.
  const textFrom = Math.min(text.from, Math.max(0, clipLength - 0.3));
  const textSpan = { from: textFrom, to: text.to === null || text.to >= clipLength ? null : Math.max(textFrom + 0.3, text.to) };
  textRef.current = { ...text, ...textSpan };
  const timelineParts = takes.map((item) => ({
    id: item.id,
    url: item.url,
    mirror: item.mirror,
    duration: item.duration,
    start: item.start,
    span: takeSpan(item),
    speed: item.speed,
  }));
  const live = phase === "live" || phase === "count" || phase === "rec";
  const take = takes[activeTake];
  const cutSideNow =
    activeTake === 0 && takes.length === 1
      ? cutSide === "out"
        ? "out"
        : "in"
      : activeTake === 0
        ? "in"
        : activeTake < takes.length - 1
          ? "join"
          : "out";
  const windowLen = take?.duration ? Math.min(take.length, take.duration) : take?.length ?? max;

  function onPinchStart(event: React.TouchEvent) {
    if (event.touches.length !== 2) return;
    const dx = event.touches[0].clientX - event.touches[1].clientX;
    const dy = event.touches[0].clientY - event.touches[1].clientY;
    pinch.current = { dist: Math.hypot(dx, dy), zoom };
  }

  function onPinchMove(event: React.TouchEvent) {
    if (!pinch.current || event.touches.length !== 2) return;
    const dx = event.touches[0].clientX - event.touches[1].clientX;
    const dy = event.touches[0].clientY - event.touches[1].clientY;
    const dist = Math.hypot(dx, dy);
    void applyZoom(pinch.current.zoom * (dist / pinch.current.dist));
  }

  function dragSheet(event: React.PointerEvent) {
    if ((event.target as HTMLElement).closest("button") && !(event.target as HTMLElement).closest(".studio-sheet-handle")) return;
    event.preventDefault();
    event.stopPropagation();
    const sheet = sheetRef.current;
    if (!sheet) return;
    const startY = event.clientY;
    const startH = sheet.getBoundingClientRect().height;
    sheet.classList.add("dragging");
    const move = (next: PointerEvent) => {
      const height = Math.min(window.innerHeight * 0.8, Math.max(window.innerHeight * 0.28, startH - (next.clientY - startY)));
      sheet.style.height = `${height}px`;
      sheet.style.maxHeight = `${height}px`;
      sheet.style.overflow = "hidden";
    };
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      const ratio = sheet.getBoundingClientRect().height / window.innerHeight;
      sheet.classList.remove("dragging");
      sheet.style.height = "";
      sheet.style.maxHeight = "";
      sheet.style.overflow = "";
      setSheetSnap(ratio < 0.4 ? "peek" : ratio > 0.62 ? "full" : "mid");
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  }

  if (phase === "pick") {
    return (
      <div className="studio-shell studio-pick">
        <div className="studio-top">
          <button
            type="button"
            className="studio-icon"
            onClick={() => {
              hushSongs();
              router.push("/clips");
            }}
            aria-label="Close"
          >
            <X size={22} />
          </button>
          <Wordmark height={16} />
          <span className="studio-icon ghost" aria-hidden />
        </div>
        <div className="studio-pick-body">
          <h1>make a clip</h1>
          <p className="studio-pick-lead">film a take, or bring one in from your camera roll.</p>
          <button
            type="button"
            className="studio-pick-card"
            onClick={() => {
              setMode("music");
              setSongsOpen(true);
            }}
          >
            <i className="studio-pick-icon music" aria-hidden>
              <Music2 size={20} />
            </i>
            <span>
              <b>music video</b>
              pick a song, then film takes
            </span>
            <ChevronRight size={18} aria-hidden />
          </button>
          <button
            type="button"
            className="studio-pick-card"
            onClick={() => {
              setMode("social");
              setPhase("live");
            }}
          >
            <i className="studio-pick-icon social" aria-hidden>
              <Camera size={20} />
            </i>
            <span>
              <b>social video</b>
              film now, add a song later
            </span>
            <ChevronRight size={18} aria-hidden />
          </button>
          <button type="button" className="studio-pick-card" onClick={() => rollRef.current?.click()}>
            <i className="studio-pick-icon roll" aria-hidden>
              <Plus size={20} />
            </i>
            <span>
              <b>camera roll</b>
              import a clip and edit it
            </span>
            <ChevronRight size={18} aria-hidden />
          </button>
          <input
            ref={rollRef}
            type="file"
            accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void onImport(file);
              event.target.value = "";
            }}
          />
          <ErrorNote>{error}</ErrorNote>
        </div>
        {songsOpen && (
          <SongSheet
            beats={withSong}
            songUrl={songUrl}
            songName={songName}
            songStart={songStart}
            songDur={songDur}
            max={max}
            onClose={() => {
              setSongsOpen(false);
              if (songUrl) setPhase("live");
            }}
            onPick={(url, name, bpm) => {
              setSongUrl(url);
              setSongName(name);
              setSongBpm(bpm && bpm > 0 ? bpm : 0);
              setSongOn(true);
            }}
            onClear={() => {
              setSongUrl("");
              setSongName("");
              setSongBpm(0);
              setSongLive(false);
              setSongOn(false);
            }}
            onSongMeta={setSongDur}
            onSongStart={setSongStart}
            onMax={setMax}
            film={() => {
              unlockAudio();
              setSongLive(true);
              setSongOn(true);
              setSongsOpen(false);
              setPhase("live");
              window.requestAnimationFrame(() => {
                if (songRef.current) void cueSong(songRef.current, songStart, 1);
              });
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div
      className={`studio-shell ${phase === "edit" || phase === "takes" ? "editing" : ""}`}
      onPointerDown={() => {
        unlockAudio();
        const song = songRef.current;
        const end =
          phase === "live"
            ? songStart + songOffset(takesRef.current, takesRef.current.length) + max
            : songStart + takesRef.current.reduce((sum, item) => sum + takeSpan(item) * (item.speed || 1), 0);
        const shouldHear =
          Boolean(songUrl && songOnRef.current && song?.paused && song.currentTime < end - 0.05) &&
          (phase === "live" || ((phase === "takes" || phase === "edit") && previewOn && !freeze));
        if (shouldHear) void hearSong(song);
      }}
      onTouchStart={live ? onPinchStart : undefined}
      onTouchMove={live ? onPinchMove : undefined}
      onTouchEnd={() => {
        pinch.current = null;
      }}
    >
      <audio
        key={songUrl}
        ref={songRef}
        src={songUrl || undefined}
        preload="auto"
        playsInline
        onLoadedMetadata={(event) => setSongDur(event.currentTarget.duration || 0)}
      />
      <video
        ref={liveRef}
        className={live && lookId === "none" ? "studio-video" : "studio-video-src"}
        style={{ transform: `scale(${(facing === "user" ? -1 : 1) * (hardwareZoom ? 1 : zoom)}, ${hardwareZoom ? 1 : zoom})` }}
        playsInline
        muted
        autoPlay
      />
      {take && !live ? (
        <>
          <video ref={takeRef} className="studio-video-src" playsInline muted={Boolean(songUrl && songOn)} />
          <video ref={nextRef} className="studio-video-src" playsInline muted />
        </>
      ) : null}
      {live || take ? (
        <canvas
          ref={canvasRef}
          className="studio-video"
          style={live && lookId === "none" ? { visibility: "hidden" } : undefined}
          onPointerDown={pressCanvas}
          onPointerMove={dragCanvas}
          onPointerUp={(event) => releaseCanvas(event, true)}
          onPointerCancel={(event) => releaseCanvas(event, false)}
        />
      ) : null}
      <div className="studio-top">
        <button
          type="button"
          className="studio-icon"
          onClick={closeStudio}
          aria-label="Close"
        >
          <X size={22} />
        </button>
        {phase === "edit" && !finishing ? (
          <>
            <button type="button" className="studio-icon" disabled={!canUndo} onClick={undoEdit} aria-label="undo">
              <Undo2 size={20} />
            </button>
            <button type="button" className="studio-icon" disabled={!canRedo} onClick={redoEdit} aria-label="redo">
              <Redo2 size={20} />
            </button>
          </>
        ) : null}
        <Wordmark height={16} />
        {live ? (
        <div className="seg clip-len" role="tablist" aria-label="Clip length">
          <button type="button" className={max === 15 ? "on on-yellow" : ""} onClick={() => setMax(15)}>
            15s
          </button>
          <button type="button" className={max === 30 ? "on on-yellow" : ""} onClick={() => setMax(30)}>
            30s
          </button>
        </div>
        ) : null}
        {live || finishing ? (
          <span className="studio-icon ghost" aria-hidden />
        ) : (
          <button type="button" className="studio-icon" onClick={retakeAll} aria-label="Retake">
            <RefreshCcw size={20} />
          </button>
        )}
        {phase === "edit" && !finishing ? (
          <button type="button" className="btn btn-yellow studio-next" onClick={() => setFinishing(true)}>
            next
          </button>
        ) : null}
      </div>
      {live && (
        <div className="studio-tools">
          <button type="button" className="studio-tool" disabled={phase === "rec"} onClick={() => setFacing((v) => (v === "user" ? "environment" : "user"))}>
            <FlipHorizontal2 size={20} />
            flip
          </button>
          <button type="button" className={`studio-tool ${timerOn ? "on" : ""}`} onClick={() => setTimerOn((v) => !v)}>
            <Timer size={20} />
            {timerOn ? "3s" : "off"}
          </button>
          <div className="studio-speed live" role="group" aria-label="Record speed">
            {([0.5, 1, 2] as Speed[]).map((value) => (
              <button
                type="button"
                key={value}
                className={speed === value ? "on" : ""}
                onClick={() => setSpeed(value)}
              >
                {value}x
              </button>
            ))}
          </div>
          <button type="button" className={`studio-tool ${lookId !== "none" ? "on" : ""}`} onClick={() => setLooksOpen((v) => !v)}>
            <Sparkles size={20} />
            effects
          </button>
          {facing === "environment" ? (
            <button type="button" className={`studio-tool ${flash ? "on" : ""}`} onClick={() => void toggleFlash()}>
              <Zap size={20} />
              flash
            </button>
          ) : null}
        </div>
      )}
      {live && !looksOpen && (
        <div className="studio-zoom">
          <button type="button" onClick={() => void applyZoom(hardwareZoom ? zoomRange(camRef.current).min : 1)}>
            1x
          </button>
          <input
            type="range"
            min={hardwareZoom ? zoomRange(camRef.current).min : 1}
            max={zoomMax}
            step={0.05}
            value={zoom}
            onChange={(event) => void applyZoom(Number(event.target.value))}
            aria-label="Zoom"
          />
          <span>{zoom.toFixed(1)}x</span>
        </div>
      )}
      {live && songUrl ? (
        <div className="studio-song-meter" aria-hidden>
          <i ref={songMeter} />
        </div>
      ) : null}
      {phase === "count" && <p className="studio-count">{count}</p>}
      {phase === "rec" && (
        <p ref={timerLabel} className="studio-timer">
          {clock(0)} / {clock(max)}
        </p>
      )}
      {phase === "takes" && (
        <div ref={sheetRef} className={`studio-edit ${sheetSnap}`}>
          <button type="button" className="studio-sheet-handle" aria-label="Drag editor" onPointerDown={dragSheet} />
          <div className="studio-edit-head" onPointerDown={dragSheet}>
            <div>
              <b>takes</b>
              <span>
                {takes.length} take{takes.length === 1 ? "" : "s"} · playing {playingTake + 1}
              </span>
            </div>
            <div className="studio-edit-song">
              <button
                type="button"
                className={`studio-song-chip ${songUrl && songOn ? "on" : ""}`}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={() => toggleSong()}
              >
                {songUrl && songOn ? <Volume2 size={15} /> : <VolumeX size={15} />}
                {!songUrl ? "add song" : songOn ? "song on" : "song off"}
              </button>
              <button
                type="button"
                className="studio-icon"
                onClick={() => setPreviewOn((on) => !on)}
                aria-label={previewOn ? "Pause preview" : "Play preview"}
              >
                {previewOn ? <Pause size={18} /> : <Play size={18} />}
              </button>
            </div>
          </div>
          <div className="studio-takes">
            {takes.map((item, i) => (
              <button
                type="button"
                key={item.id}
                className={`${i === activeTake ? "on" : ""} ${i === playingTake ? "playing" : ""}`}
                onClick={() => jumpTake(i)}
              >
                take {i + 1}
              </button>
            ))}
          </div>
          <p className="muted text-center text-xs">
            trim this take, edit it, or record more first
          </p>
          {take ? (
            <TakeTrim
              take={take}
              videoRef={takeRef}
              onTrim={(start, length) => patchTake({ start, length })}
            />
          ) : null}
          <div className="studio-take-actions">
            <button type="button" className="btn btn-ghost" onClick={anotherTake}>
              record more
            </button>
            <button
              type="button"
              className="btn btn-yellow"
              onClick={() => {
                setSheetSnap("mid");
                setPhase("edit");
              }}
            >
              edit this take
            </button>
          </div>
          {take ? (
            <button type="button" className="muted text-sm" onClick={() => dropTake(take.id)}>
              drop this take
            </button>
          ) : null}
        </div>
      )}
      {phase === "edit" && take && finishing ? (
        <div className="studio-edit studio-finish">
          <b>post it</b>
          <textarea
            value={caption}
            maxLength={200}
            rows={3}
            placeholder="caption this"
            aria-label="Caption"
            disabled={busy}
            onChange={(event) => setCaption(event.target.value)}
          />
          {songName ? (
            <p className="muted text-sm">
              <Music2 size={13} className="inline" /> {songName}
            </p>
          ) : null}
          <ErrorNote>{error}</ErrorNote>
          <div className="studio-take-actions">
            <button type="button" disabled={busy} className="btn btn-ghost" onClick={() => setFinishing(false)}>
              back to editing
            </button>
            <button type="button" disabled={busy} className="btn btn-yellow" onClick={() => void post()}>
              {!busy ? "post clip" : progress < 100 ? `making clip ${progress}%` : "posting…"}
            </button>
          </div>
        </div>
      ) : null}
      {phase === "edit" && take && !finishing && (
        <div ref={sheetRef} className={`studio-edit ${sheetSnap} ${fxOpen || transOpen || looksOpen ? "tall" : ""}`}>
          <button type="button" className="studio-sheet-handle" aria-label="Drag editor" onPointerDown={dragSheet} />
          <div className="studio-edit-bar">
            <button
              type="button"
              className="studio-icon"
              onClick={() => setPreviewOn((on) => !on)}
              aria-label={previewOn ? "Pause preview" : "Play preview"}
            >
              {previewOn ? <Pause size={18} /> : <Play size={18} />}
            </button>
            <span ref={clipTime} className="studio-clip-time" />
            <button type="button" className={`studio-song-chip ${songUrl && songOn ? "on" : ""}`} onClick={() => toggleSong()}>
              {songUrl && songOn ? <Volume2 size={15} /> : <VolumeX size={15} />}
              <span className="truncate">{!songUrl ? "add song" : songOn ? songName || "song on" : "song off"}</span>
            </button>
            {songUrl ? (
              <button type="button" className="studio-song-chip" onClick={() => setSongsOpen(true)}>
                change
              </button>
            ) : null}
          </div>
          <ClipTimeline
            parts={timelineParts}
            active={activeTake}
            playing={playingTake}
            videoRef={takeRef}
            timeRef={clipTime}
            onJump={jumpTake}
            onMove={moveTake}
            onAdd={anotherTake}
          />
          <div className="studio-edit-tools" role="tablist" aria-label="Edit tools">
            {(
              [
                ["trim", "trim"],
                ["speed", "speed"],
                ["filters", "filters"],
                ["fx", "fx"],
                ["cuts", "cuts"],
                ["text", "text"],
              ] as const
            ).map(([id, label]) => (
              <button
                type="button"
                key={id}
                role="tab"
                aria-selected={editTool === id}
                className={editTool === id ? "on" : ""}
                onClick={() => setEditTool(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="studio-panel-head">
            <span>
              {editTool === "trim"
                ? "drag the ends to trim. drag parts above to move them"
                : editTool === "speed"
                  ? "slow the part down or speed it up"
                  : editTool === "filters"
                    ? "pick a look for the whole clip"
                      : editTool === "fx"
                      ? "tap an effect, drag it, hold the preview to compare"
                      : editTool === "cuts"
                        ? "pick the cut, set its length, then play it"
                        : "drag the words on the video. pinch to resize"}
            </span>
          </div>
          {editTool === "filters" && (
            <div className="studio-tray studio-looks">
              <EffectTray grid lookId={lookId} intensity={intensity} onLook={setLookId} onIntensity={setIntensity} />
            </div>
          )}
          {editTool === "speed" && (
            <div className="studio-tray">
              <div className="studio-speed" role="group" aria-label="Take speed">
                {([0.5, 0.75, 1, 1.5, 2] as Speed[]).map((value) => (
                  <button
                    type="button"
                    key={value}
                    className={take.speed === value ? "on" : ""}
                    onClick={() => patchTake({ speed: value })}
                  >
                    {value}x
                  </button>
                ))}
              </div>
              <div className="studio-fx-grid">
                <button type="button" className={`fx-pad fx-ramp ${ramp ? "on" : ""}`} onClick={() => setRamp((v) => !v)}>
                  <i aria-hidden />
                  speed ramp
                </button>
                <button type="button" className={`fx-pad fx-reverse ${reverse ? "on" : ""}`} onClick={() => setReverse((v) => !v)}>
                  <i aria-hidden />
                  reverse
                </button>
                <button type="button" className={`fx-pad fx-freeze ${freeze ? "on" : ""}`} onClick={() => setFreeze((v) => !v)}>
                  <i aria-hidden />
                  freeze frame
                </button>
              </div>
            </div>
          )}
          {editTool === "fx" && (
            <div className="studio-tray">
              <div className="studio-fx-grid">
              {(Object.keys(FX_LABEL) as EditFxKey[]).map((key) => (
                <button
                  type="button"
                  key={key}
                  className={`fx-pad fx-${key} ${take.fx.some((clip) => clip.key === key) ? "on" : ""}`}
                  onClick={() => addFx(key)}
                >
                  <i aria-hidden />
                  {FX_LABEL[key]}
                </button>
              ))}
              </div>
              <FxTimeline
                duration={take.duration || take.length || max}
                videoRef={takeRef}
                clips={take.fx}
                selectedId={fxPick}
                onSelect={setFxPick}
                onChange={patchFx}
                onSeek={seekTake}
                onScrubStart={scrubStart}
                onScrubEnd={scrubEnd}
              />
              {take.fx.find((clip) => clip.id === fxPick) ? (
                <div className="studio-fx-edit">
                  <label className="studio-fx-amount">
                    <span>
                      {FX_LABEL[take.fx.find((clip) => clip.id === fxPick)!.key]}{" "}
                      {Math.round(take.fx.find((clip) => clip.id === fxPick)!.amount * 100)}
                    </span>
                    <input
                      type="range"
                      min={0.15}
                      max={1}
                      step={0.05}
                      value={take.fx.find((clip) => clip.id === fxPick)!.amount}
                      onChange={(event) => {
                        const clip = take.fx.find((item) => item.id === fxPick);
                        if (clip) patchFx(clip.id, { ...clip, amount: Number(event.target.value) }, `amount:${clip.id}`);
                      }}
                      aria-label="Effect strength"
                    />
                  </label>
                  <label className="studio-fx-amount">
                    <span>fade {Math.round((take.fx.find((clip) => clip.id === fxPick)!.fade ?? FX_FADE) * 100) / 100}s</span>
                    <input
                      type="range"
                      min={0}
                      max={0.8}
                      step={0.02}
                      value={take.fx.find((clip) => clip.id === fxPick)!.fade ?? FX_FADE}
                      onChange={(event) => {
                        const clip = take.fx.find((item) => item.id === fxPick);
                        if (clip) patchFx(clip.id, { ...clip, fade: Number(event.target.value) }, `fade:${clip.id}`);
                      }}
                      aria-label="Effect fade"
                    />
                  </label>
                  <div className="studio-beat-row">
                    {songUrl && songBpm <= 0 ? (
                      <label>
                        tempo
                        <input
                          type="number"
                          min={40}
                          max={220}
                          value={songBpm || ""}
                          placeholder="bpm"
                          onChange={(event) => setSongBpm(Number(event.target.value) || 0)}
                          aria-label="Song tempo"
                        />
                      </label>
                    ) : null}
                    <button type="button" className="studio-undo" disabled={!songUrl || songBpm <= 0} onClick={snapFxToBeat}>
                      snap to beat
                    </button>
                  </div>
                  <button type="button" className="muted text-sm" onClick={() => fxPick && dropFx(fxPick)}>
                    remove effect
                  </button>
                </div>
              ) : (
                <p className="studio-compare-hint">hold the preview to see the clip without effects</p>
              )}
            </div>
          )}
          {editTool === "cuts" && (
            <div className="studio-tray">
              <div className="cut-strip">
                {activeTake === 0 ? <span>in {take.inStyle} {take.inLen.toFixed(2)}s</span> : null}
                {activeTake < takes.length - 1 ? <span>join {take.outStyle} {take.outLen.toFixed(2)}s</span> : null}
                {activeTake === takes.length - 1 ? <span>out {take.outStyle} {take.outLen.toFixed(2)}s</span> : null}
              </div>
              {activeTake === 0 ? (
                <>
                  <p className="studio-trans-label">in</p>
                  <div className="studio-trans-grid">
                    {TRANSITIONS.map((item) => (
                      <button
                        type="button"
                        key={`in-${item.id}`}
                        className={`trans-pad trans-${item.id} ${take.inStyle === item.id ? "on" : ""}`}
                        onClick={() => {
                          setCutSide("in");
                          patchTake({ inStyle: item.id });
                          previewCut("in");
                        }}
                      >
                        <i aria-hidden />
                        {item.label}
                      </button>
                    ))}
                  </div>
                </>
              ) : null}
              {activeTake < takes.length - 1 ? (
                <>
                  <p className="studio-trans-label">to next part</p>
                  <div className="studio-trans-grid">
                    {TRANSITIONS.map((item) => (
                      <button
                        type="button"
                        key={`join-${item.id}`}
                        className={`trans-pad trans-${item.id} ${take.outStyle === item.id ? "on" : ""}`}
                        onClick={() => {
                          setCutSide("join");
                          setJoin(item.id);
                        }}
                      >
                        <i aria-hidden />
                        {item.label}
                      </button>
                    ))}
                  </div>
                </>
              ) : null}
              {activeTake === takes.length - 1 ? (
                <>
                  <p className="studio-trans-label">out</p>
                  <div className="studio-trans-grid">
                    {TRANSITIONS.map((item) => (
                      <button
                        type="button"
                        key={`out-${item.id}`}
                        className={`trans-pad trans-${item.id} ${take.outStyle === item.id ? "on" : ""}`}
                        onClick={() => {
                          setCutSide("out");
                          patchTake({ outStyle: item.id });
                          previewCut("out");
                        }}
                      >
                        <i aria-hidden />
                        {item.label}
                      </button>
                    ))}
                  </div>
                </>
              ) : null}
              <label className="studio-fx-amount">
                <span>length {(cutSideNow === "in" ? take.inLen : take.outLen).toFixed(2)}s</span>
                <input
                  type="range"
                  min={TRANSITION_MIN}
                  max={TRANSITION_MAX}
                  step={0.05}
                  value={cutSideNow === "in" ? take.inLen : take.outLen}
                  onChange={(event) => {
                    const len = Number(event.target.value);
                    if (cutSideNow === "in") patchTake({ inLen: len }, "cut-length");
                    else {
                      rememberTakes("cut-length");
                      setTakes((list) =>
                        list.map((item, index) => {
                          if (index === activeTake) return { ...item, outLen: len };
                          if (cutSideNow === "join" && index === activeTake + 1) return { ...item, inLen: len };
                          return item;
                        }),
                      );
                    }
                  }}
                  aria-label="Cut length"
                />
              </label>
              {directedCut(cutSideNow === "in" ? take.inStyle : take.outStyle) ? (
                <div className="studio-dir-row" role="group" aria-label="Cut direction">
                  {TRANSITION_DIRS.map((item) => (
                    <button
                      type="button"
                      key={item.id}
                      className={(cutSideNow === "in" ? take.inDir : take.outDir) === item.id ? "on" : ""}
                      onClick={() => {
                        if (cutSideNow === "in") patchTake({ inDir: item.id });
                        else {
                          rememberTakes();
                          setTakes((list) =>
                            list.map((entry, index) => {
                              if (index === activeTake) return { ...entry, outDir: item.id };
                              if (cutSideNow === "join" && index === activeTake + 1) return { ...entry, inDir: item.id };
                              return entry;
                            }),
                          );
                        }
                      }}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              ) : null}
              <div className="studio-beat-row">
                <button type="button" className="studio-undo" onClick={() => previewCut(cutSideNow === "join" ? "join" : cutSideNow)}>
                  play this cut
                </button>
                {songUrl && songBpm <= 0 ? (
                  <label>
                    tempo
                    <input
                      type="number"
                      min={40}
                      max={220}
                      value={songBpm || ""}
                      placeholder="bpm"
                      onChange={(event) => setSongBpm(Number(event.target.value) || 0)}
                      aria-label="Song tempo"
                    />
                  </label>
                ) : null}
                <button type="button" className="studio-undo" disabled={!songUrl || songBpm <= 0} onClick={snapCutToBeat}>
                  snap cut to beat
                </button>
              </div>
            </div>
          )}
          {editTool === "text" && (
            <div className="studio-text-edit">
              <input
                value={text.body}
                maxLength={40}
                onChange={(event) => patchText({ body: event.target.value }, "text-body")}
                placeholder="text on the clip"
              />
              <div className="studio-text-colors">
                {["#ffffff", "#ffd60a", "#ff4d8d", "#bf5af2", "#64d2ff"].map((color) => (
                  <button
                    type="button"
                    key={color}
                    className={text.color === color ? "on" : ""}
                    aria-label={`Text color ${color}`}
                    style={{ color }}
                    onClick={() => patchText({ color })}
                  >
                    Aa
                  </button>
                ))}
              </div>
              <label className="studio-fx-amount">
                <span>size</span>
                <input
                  type="range"
                  min={TEXT_MIN}
                  max={TEXT_MAX}
                  step={0.05}
                  value={text.size}
                  onChange={(event) => patchText({ size: Number(event.target.value) }, "text-size")}
                  aria-label="Text size"
                />
              </label>
              <TextRange
                total={clipLength}
                from={textSpan.from}
                to={textSpan.to ?? clipLength}
                onChange={(from, to) => patchText({ from, to: to >= clipLength - 0.05 ? null : to }, "text-time")}
              />
            </div>
          )}
          {editTool === "trim" ? (
            <>
              <TakeTrim
                take={take}
                videoRef={takeRef}
                onTrim={(start, length) => patchTake({ start, length })}
                onSeek={seekTake}
                onScrubStart={scrubStart}
                onScrubEnd={scrubEnd}
                showHead={playingTake === activeTake}
              />
              <div className="studio-trim-actions">
                <button type="button" className="btn btn-ghost" onClick={splitTake}>
                  split here
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => patchTake({ start: 0, length: take.duration || take.length })}
                >
                  reset trim
                </button>
                <button type="button" className="btn btn-ghost" onClick={copyTake}>
                  copy part
                </button>
                {takes.length > 1 ? (
                  <button type="button" className="btn btn-ghost" onClick={() => dropTake(take.id)}>
                    drop part
                  </button>
                ) : null}
              </div>
            </>
          ) : null}
        </div>
      )}
      {live && looksOpen && (
        <div className="studio-looks live">
          <EffectTray lookId={lookId} intensity={intensity} onLook={setLookId} onIntensity={setIntensity} />
        </div>
      )}
      {live && (
        <div className="studio-bottom">
          <div className="studio-song-stack">
            <button
              type="button"
              className={`studio-song ${songUrl && songOn ? "on" : ""}`}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={() => toggleSong()}
            >
              {songUrl && !songOn ? <VolumeX size={18} /> : <Music2 size={18} />}
              <span className="truncate">{!songUrl ? "song" : songOn ? songName || "song on" : "song off"}</span>
            </button>
            {songUrl ? (
              <button type="button" className="studio-song-change" onClick={() => setSongsOpen(true)}>
                change
              </button>
            ) : null}
          </div>
          <button
            ref={recBtn}
            type="button"
            className={`studio-rec ${phase === "rec" ? "hot" : ""}`}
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
                if (file) void onImport(file);
                event.target.value = "";
              }}
            />
          </label>
        </div>
      )}
      {songsOpen && (live || phase === "edit" || phase === "takes") && (
        <SongSheet
          beats={withSong}
          songUrl={songUrl}
          songName={songName}
          songStart={songStart}
          songDur={songDur}
          max={max}
          onClose={() => setSongsOpen(false)}
          onPick={(url, name, bpm) => {
            setSongUrl(url);
            setSongName(name);
            setSongBpm(bpm && bpm > 0 ? bpm : 0);
            setSongOn(true);
          }}
          onClear={() => {
            setSongUrl("");
            setSongName("");
            setSongBpm(0);
            setSongLive(false);
            setSongOn(false);
          }}
          onSongMeta={setSongDur}
          onSongStart={setSongStart}
          onMax={setMax}
        />
      )}
      {camError && phase === "live" && (
        <div className="studio-msg">
          <p>{camError}</p>
          <button type="button" className="btn btn-yellow mt-3" onClick={() => void startCam()}>
            retry
          </button>
        </div>
      )}
      {phase !== "edit" && (
        <div className="studio-err">
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}
    </div>
  );
}

function TakeTrim({
  take,
  videoRef,
  onTrim,
  onSeek,
  onScrubStart,
  onScrubEnd,
  showHead = true,
}: {
  take: Take;
  videoRef: { current: HTMLVideoElement | null };
  onTrim: (start: number, length: number) => void;
  onSeek?: (time: number) => void;
  onScrubStart?: () => void;
  onScrubEnd?: (time: number) => void;
  showHead?: boolean;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLElement>(null);
  const duration = take.duration || take.length || 1;
  const start = take.start;
  const end = Math.min(duration, take.start + takeSpan(take));

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const next = videoRef.current?.currentTime ?? 0;
      if (headRef.current) headRef.current.style.left = `${(next / duration) * 100}%`;
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [duration, videoRef]);

  function timeAt(clientX: number) {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect?.width) return 0;
    return Math.min(duration, Math.max(0, ((clientX - rect.left) / rect.width) * duration));
  }

  function drag(event: React.PointerEvent, mode: "start" | "end" | "move") {
    event.preventDefault();
    event.stopPropagation();
    const origin = timeAt(event.clientX);
    const from = start;
    const to = end;
    const target = event.currentTarget as HTMLElement;
    target.setPointerCapture(event.pointerId);
    onScrubStart?.();
    let latest = { start: from, length: to - from };
    const paint = (nextStart: number, nextLen: number) => {
      latest = { start: nextStart, length: nextLen };
      const win = trackRef.current?.querySelector(".take-trim-window") as HTMLElement | null;
      if (!win) return;
      win.style.left = `${(nextStart / duration) * 100}%`;
      win.style.width = `${(nextLen / duration) * 100}%`;
    };
    const move = (next: PointerEvent) => {
      const now = timeAt(next.clientX);
      if (mode === "start") {
        const nextStart = Math.min(now, to - 0.25);
        const startAt = Math.max(0, nextStart);
        paint(startAt, to - startAt);
        onSeek?.(startAt);
        return;
      }
      if (mode === "end") {
        const nextEnd = Math.max(now, from + 0.25);
        const endAt = Math.min(duration, nextEnd);
        paint(from, endAt - from);
        onSeek?.(endAt);
        return;
      }
      const length = to - from;
      const delta = now - origin;
      const nextStart = Math.min(Math.max(0, from + delta), Math.max(0, duration - length));
      paint(nextStart, length);
      onSeek?.(nextStart);
    };
    const stop = () => {
      if (latest.start !== from || latest.length !== to - from) onTrim(latest.start, latest.length);
      // After moving the end, play the last second so the new cut can be heard.
      const still = latest.start === from && latest.length === to - from;
      if (mode === "move" && still) onScrubEnd?.(origin);
      else onScrubEnd?.(mode === "end" ? Math.max(latest.start, latest.start + latest.length - 1) : latest.start);
      target.releasePointerCapture(event.pointerId);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  }

  return (
    <div className="take-trim">
        <div
        ref={trackRef}
        className="take-trim-track"
        onPointerDown={(event) => {
          if ((event.target as HTMLElement).closest(".take-trim-window")) {
            drag(event, "move");
            return;
          }
          onScrubStart?.();
          onSeek?.(timeAt(event.clientX));
          onScrubEnd?.(Math.min(end - 0.05, Math.max(start, timeAt(event.clientX))));
        }}
      >
        <Filmstrip url={take.url} duration={take.duration} mirror={take.mirror} />
        <i className="take-trim-window" style={{ left: `${(start / duration) * 100}%`, width: `${((end - start) / duration) * 100}%` }}>
          <button type="button" className="take-trim-handle start" aria-label="Trim take start" onPointerDown={(event) => drag(event, "start")} />
          <button type="button" className="take-trim-handle end" aria-label="Trim take end" onPointerDown={(event) => drag(event, "end")} />
        </i>
        <b
          ref={headRef}
          style={{ left: "0%", visibility: showHead ? "visible" : "hidden" }}
          onPointerDown={(event) => {
            // The line sweeps over the trim handles as it plays. A handle under the finger wins.
            const x = event.clientX;
            const held = [...(trackRef.current?.querySelectorAll(".take-trim-handle") ?? [])].find((handle) => {
              const box = handle.getBoundingClientRect();
              return x >= box.left && x <= box.right;
            });
            if (held) {
              drag(event, held.classList.contains("start") ? "start" : "end");
              return;
            }
            event.preventDefault();
            event.stopPropagation();
            const target = event.currentTarget;
            target.setPointerCapture(event.pointerId);
            onScrubStart?.();
            let at = timeAt(event.clientX);
            const scrub = (next: PointerEvent) => {
              at = timeAt(next.clientX);
              onSeek?.(at);
            };
            const stop = () => {
              onScrubEnd?.(Math.min(end - 0.05, Math.max(start, at)));
              target.releasePointerCapture(event.pointerId);
              window.removeEventListener("pointermove", scrub);
              window.removeEventListener("pointerup", stop);
              window.removeEventListener("pointercancel", stop);
            };
            window.addEventListener("pointermove", scrub);
            window.addEventListener("pointerup", stop);
            window.addEventListener("pointercancel", stop);
            onSeek?.(timeAt(event.clientX));
          }}
        />
      </div>
      <p className="muted text-center text-xs">
        {take.duration ? `${clock(start)} – ${clock(end)} · drag the line to scrub` : "reading the take…"}
      </p>
    </div>
  );
}

function SongSheet({
  beats,
  songUrl,
  songName,
  songStart,
  songDur,
  max,
  onClose,
  onPick,
  onClear,
  onSongMeta,
  onSongStart,
  onMax,
  film,
}: {
  beats: Listing[];
  songUrl: string;
  songName: string;
  songStart: number;
  songDur: number;
  max: MaxLen;
  onClose: () => void;
  onPick: (url: string, name: string, bpm?: number | null) => void;
  onClear: () => void;
  onSongMeta: (n: number) => void;
  onSongStart: (n: number) => void;
  onMax: (n: MaxLen) => void;
  film?: () => void;
}) {
  const previewRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    const audio = previewRef.current;
    if (!audio || !songUrl) return;
    audio.muted = false;
    audio.volume = 1;
    if (Math.abs(audio.currentTime - songStart) > 0.05) audio.currentTime = songStart;
    void playPreview(audio);
    const unlock = () => {
      if (audio.paused) void playPreview(audio);
    };
    window.addEventListener("pointerdown", unlock);
    const stopAt = songStart + max;
    const onTime = () => {
      if (audio.currentTime >= stopAt || audio.currentTime < songStart - 0.05) audio.currentTime = songStart;
    };
    audio.addEventListener("timeupdate", onTime);
    return () => {
      holdSong(audio);
      audio.removeEventListener("timeupdate", onTime);
      window.removeEventListener("pointerdown", unlock);
    };
  }, [songUrl, songStart, max]);

  return (
    <div className="studio-sheet">
      <div className="studio-sheet-head">
        <p>{songName || "pick a song"}</p>
        <button type="button" onClick={onClose}>
          done
        </button>
      </div>
      {beats.length > 0 && (
        <div className="studio-songs">
          {beats.slice(0, 16).map((item) => {
            const url = item.fileUrl || item.previewUrl || "";
            return (
              <button
                type="button"
                key={item.id}
                className={songUrl === url ? "on" : ""}
                onClick={() => onPick(url, item.title, item.bpm)}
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
        onChange={(url, name) => {
          if (url) onPick(url, (name || "song").replace(/\.[^.]+$/, ""));
        }}
      />
      {songUrl ? (
        <>
          <audio
            ref={previewRef}
            src={songUrl}
            className="hidden"
            preload="auto"
            playsInline
            onLoadedMetadata={(event) => onSongMeta(event.currentTarget.duration || 0)}
          />
          <p className="muted mt-3 text-xs">
            song window {clock(songStart)} – {clock(songStart + max)}
          </p>
          <input
            type="range"
            min={0}
            max={Math.max(0, songDur - max)}
            step={0.1}
            value={Math.min(songStart, Math.max(0, songDur - max))}
            onChange={(event) => onSongStart(Number(event.target.value))}
            aria-label="Song start"
          />
          <div className="seg clip-len mt-3">
            <button type="button" className={max === 15 ? "on on-yellow" : ""} onClick={() => onMax(15)}>
              15s
            </button>
            <button type="button" className={max === 30 ? "on on-yellow" : ""} onClick={() => onMax(30)}>
              30s
            </button>
          </div>
          {film ? (
            <button
              type="button"
              className="btn btn-yellow btn-wide mt-3"
              onClick={() => {
                previewRef.current?.pause();
                film();
              }}
            >
              film
            </button>
          ) : null}
          <button type="button" className="muted mt-3 text-sm" onClick={onClear}>
            no song
          </button>
        </>
      ) : film ? (
        <button type="button" className="btn btn-ghost btn-wide mt-3" onClick={film}>
          film without a song
        </button>
      ) : null}
    </div>
  );
}

const SWATCH: Record<LookId, string> = {
  none: "#f4f4f4",
  night: "#1c2838",
  warm: "#c9843a",
  cold: "#4d7ea8",
  mono: "#8a8a8a",
  fade: "#d8d0c4",
  punch: "#e23b2f",
  basement: "#3d5a3a",
  glow: "#f0e2a8",
  noir: "#4a4a4a",
  dream: "#c9b7d8",
  vhs: "#2f6f62",
};

function EffectTray({
  lookId,
  intensity,
  onLook,
  onIntensity,
  grid = false,
}: {
  lookId: LookId;
  intensity: number;
  onLook: (id: LookId) => void;
  onIntensity: (value: number) => void;
  grid?: boolean;
}) {
  return (
    <>
      <div className={grid ? "studio-looks-grid" : "studio-looks-row"}>
        {LOOKS.map((item) => (
          <button
            type="button"
            key={item.id}
            className={lookId === item.id ? "on" : ""}
            onClick={() => onLook(item.id)}
          >
            <span className={`studio-shape ${lookId === item.id ? "on" : ""}`}>
              <span className={`studio-swatch shape-${item.id}`} style={{ background: SWATCH[item.id] }} />
            </span>
            {item.label}
          </button>
        ))}
      </div>
      {lookId !== "none" ? (
        <input
          type="range"
          min={0.2}
          max={1}
          step={0.05}
          value={intensity}
          onChange={(event) => onIntensity(Number(event.target.value))}
          aria-label="Effect strength"
        />
      ) : null}
    </>
  );
}
