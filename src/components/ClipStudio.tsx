"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bookmark,
  Camera,
  Check,
  ChevronRight,
  Copy,
  Download,
  SwitchCamera,
  Gauge,
  Music2,
  Palette,
  Pause,
  Play,
  Plus,
  Redo2,
  Scissors,
  Sparkles,
  Sticker as StickerIcon,
  SplitSquareHorizontal,
  Timer,
  Trash2,
  Type,
  Undo2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import { FileDrop } from "./FileDrop";
import { Wordmark } from "./Logo";
import { ErrorNote } from "./ui";
import { clock, timeAgo } from "@/lib/format";
import { uploadMedia } from "@/lib/client-upload";
import { guessType, LIMITS } from "@/lib/media";
import { rip, stampWord } from "@/lib/paper";
import { uploadCover } from "@/lib/cover";
import { ClipTimeline, type Layer } from "./ClipTimeline";
import { Filmstrip, seedStrip, snapPicture, snapVideo, type Snap } from "./Filmstrip";
import { bringSongsHome, deleteDraft, draftArt, draftProblem, draftShots, draftSong, listDrafts, saveDraft, type Draft } from "@/lib/drafts";
import { SaveSheet } from "./SaveSheet";
import { fxAt, fxSets, FX_KINDS, FX_LABEL, spanAmount, textAt, type ClipText, type EditFxKey, type FxClip } from "@/lib/fx";
import { LOOKS, lookById, type LookId } from "@/lib/looks";
import {
  clipTimeAt,
  cutOut,
  fitSpan,
  mixShots,
  piece,
  songHits,
  songPiece,
  spreadEffects,
  swapShot,
  tapeSpans,
  takePlay,
  takeSong,
  takeSpan,
  trimTake,
  type ClipEffect,
  type Shot,
  type Speed,
  type Take,
} from "@/lib/mix";
import {
  bakeClip,
  cameraStream,
  catchUp,
  cueSong,
  cutsShort,
  decodeSong,
  drawCover,
  keepSong,
  keptSong,
  fileForRecording,
  hearSong,
  holdSong,
  hushSongs,
  markCutsShort,
  measureDuration,
  micTrack,
  mixSong,
  playPreview,
  recorderOptions,
  releaseSong,
  rollVideo,
  RUN_IN,
  sayMusic,
  setSongLive,
  unlockAudio,
  setTrackZoom,
  startCanvasPump,
  startRecorder,
  steadyTrack,
  tapeVoice,
  wakeTime,
  zoomAt,
  zoomRange,
  type ZoomMark,
  warmStage,
} from "@/lib/record";
import {
  addOwnArt,
  isOwnArt,
  ownArtFile,
  stickerHit,
  stickersAt,
  STICKER_MAX,
  STICKER_MIN,
  STICKER_MOST,
  type Sticker,
} from "@/lib/stickers";
import { CutIcon, FxIcon } from "./FxIcon";
import { LookGrid } from "./LookGrid";
import { SongPart } from "./SongPart";
import { StickerTray } from "./StickerTray";
import { tapeOn, type TapeSpan } from "@/lib/tape";
import {
  cutLength,
  directedCut,
  joinStyle,
  TRANSITION_DIRS,
  TRANSITIONS,
  TRANSITION_MAX,
  TRANSITION_MIN,
  type TransitionDir,
  type TransitionKey,
} from "@/lib/transitions";
import type { Listing, Profile } from "@/lib/types";
import { buzz } from "@/lib/native";
import { hasPhoneCamera, phoneCamera } from "@/lib/camera";
import { readPhone } from "@/lib/phone";

type MaxLen = 15 | 30;
type Phase = "pick" | "live" | "count" | "rec" | "edit";
type Mode = "music" | "social";

type Tool = "cut" | "text" | "stickers" | "filters" | "effects" | "take" | "post";
type CutPlace = "all" | "this" | "start" | "end";
type LookSet = { id: LookId; intensity: number; from: number; to: number | null };
type Snapshot = { takes: Take[]; text: ClipText; stickers: Sticker[]; effects: ClipEffect[]; shots: Shot[]; mixed: boolean; look: LookSet };

/** Filming more starts the song this many seconds early, so there's time to get back into it. */
const LEAD = 3;
/** The camera stays open this long after filming, so filming more starts right away. */
const CAMERA_REST = 20_000;
const PLAIN_LOOK: LookSet = { id: "none", intensity: 1, from: 0, to: null };
/** How long a new effect lasts, starting from where the clip is playing. */
const FX_LENGTH = 2;
const LAYER_COLORS = ["#ff4d8d", "#bf5af2", "#64d2ff", "#ff9f0a", "#32d74b", "#ff6b4a"];


const TEXT_MIN = 0.5;
const TEXT_MAX = 3;
const PLAIN_TEXT: ClipText = { body: "", x: 0.5, y: 0.5, size: 1, color: "#ffffff", from: 0, to: null };

function fingerGap(spots: { x: number; y: number }[]) {
  // The picture is 9 by 16, so a step down is longer than the same step across.
  return Math.hypot((spots[0].x - spots[1].x) * 9, (spots[0].y - spots[1].y) * 16);
}

function fingerTurn(spots: { x: number; y: number }[]) {
  return (Math.atan2((spots[1].y - spots[0].y) * 16, (spots[1].x - spots[0].x) * 9) * 180) / Math.PI;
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

/** Seconds into the song that a piece of the clip starts, counted from where the song was set to start. */
function songSpot(takes: Take[], index: number, tied: boolean) {
  const lead = tied && takes[0] ? takeSong(takes[0]) : 0;
  return lead + clipTimeAt(takes, index);
}

export function ClipStudio({ me, beats, songs, hopOn }: { me: Profile; beats: Listing[]; /** Your own. */ songs: Listing[]; /** The song or beat someone came here to record on. */ hopOn?: Listing }) {
  const router = useRouter();
  const liveRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragFrame = useRef(0);
  const rollRef = useRef<HTMLInputElement>(null);
  const takeRef = useRef<HTMLVideoElement>(null);
  const nextRef = useRef<HTMLVideoElement>(null);
  /** The videos a tap has started. See `bothSpeak`. */
  const tapped = useRef(new WeakSet<HTMLVideoElement>());
  const songRef = useRef<HTMLAudioElement>(null);
  const recRef = useRef<{ on: () => boolean; stop: () => void; /** Stop, but keep nothing. */ toss: () => void } | null>(null);
  const camRef = useRef<MediaStream | null>(null);
  const camFacing = useRef("");
  /** True while the iPhone app's own camera is open. It never touches `camRef`, which is the website's camera. */
  const phoneOn = useRef(false);
  /** Goes up every time the camera is asked for or closed, so one that opens too late is thrown away. */
  const camTurn = useRef(0);
  const camOpening = useRef<{ key: string; done: Promise<void> } | null>(null);
  const camRest = useRef(0);
  const veilRef = useRef<HTMLCanvasElement>(null);
  const veilTurn = useRef(0);
  const snaps = useRef<Snap[]>([]);
  const recEnded = useRef(0);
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
  const mixPrep = useRef<Awaited<ReturnType<typeof mixSong>> | null>(null);
  const mixArm = useRef<Promise<Awaited<ReturnType<typeof mixSong>>> | null>(null);
  const pumpStop = useRef<() => void>(() => undefined);
  const timer = useRef<number>(0);
  const timerLabel = useRef<HTMLParagraphElement>(null);
  const recBtn = useRef<HTMLButtonElement>(null);
  const songMeter = useRef<HTMLElement>(null);
  const trimFrom = useRef<Take[]>([]);
  const labelTimer = useRef(0);
  const previewPaused = useRef(false);
  const pinch = useRef<{ dist: number; zoom: number } | null>(null);
  const lookRef = useRef({ ...PLAIN_LOOK, zoom: 1, digital: true, mirror: true });
  const baked = useRef<{ key: string; file: File } | null>(null);
  const fxRef = useRef<FxClip[]>([]);
  const takesRef = useRef<Take[]>([]);
  const shotsRef = useRef<Shot[]>([]);
  const mixedRef = useRef(true);
  const joinRef = useRef<{ style: TransitionKey; progress: number; mode: "in" | "out" | "join"; dir?: TransitionDir } | null>(null);
  const compareRef = useRef(false);
  const freezeRef = useRef(false);
  const reverseRef = useRef(false);
  const rampRef = useRef(false);
  const phaseRef = useRef<Phase>("pick");
  const textRef = useRef<ClipText>(PLAIN_TEXT);
  const clipTime = useRef<HTMLSpanElement>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  /** What a finger is holding: the words, or a sticker by its id. */
  const grip = useRef<{
    what: string;
    mode: "move" | "size";
    gap: number;
    angle: number;
    size: number;
    turn: number;
    dx: number;
    dy: number;
    moved: boolean;
  } | null>(null);
  const stickersRef = useRef<Sticker[]>([]);
  const pickedRef = useRef<string | undefined>(undefined);
  const tapesRef = useRef<TapeSpan[]>([]);
  const tapeSound = useRef<ReturnType<typeof tapeVoice> | null>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);

  const [mode, setMode] = useState<Mode | null>(hopOn ? "music" : null);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [max, setMax] = useState<MaxLen>(15);
  const [phase, setPhase] = useState<Phase>("pick");
  const [count, setCount] = useState(3);
  const [cuts, setTakes] = useState<Take[]>([]);
  const [shots, setShots] = useState<Shot[]>([]);
  /** Film the same part of the song over, instead of carrying on from where the clip stops. */
  const [again, setAgain] = useState(false);
  /** The app is choosing the cuts. It stops as soon as someone moves one by hand. */
  const [mixed, setMixed] = useState(true);
  const [effects, setEffects] = useState<ClipEffect[]>([]);
  const [shotPick, setShotPick] = useState("");
  const [activeTake, setActiveTake] = useState(0);
  const [caption, setCaption] = useState("");
  const [songUrl, setSongUrl] = useState(hopOn?.fileUrl || hopOn?.previewUrl || "");
  const [songName, setSongName] = useState(hopOn?.title ?? "");
  // A preview is already just the part they picked.
  const [songStart, setSongStart] = useState(hopOn?.fileUrl ? hopOn.previewStart : 0);
  const [songDur, setSongDur] = useState(0);
  const [songBpm, setSongBpm] = useState(hopOn?.bpm ?? 0);
  const [songsOpen, setSongsOpen] = useState(Boolean(hopOn));
  const [songOn, setSongOn] = useState(true);
  const songOnRef = useRef(true);
  const [looksOpen, setLooksOpen] = useState(false);
  const [error, setError] = useState("");
  const [job, setJob] = useState<"" | "post" | "save">("");
  const [ready, setReady] = useState<File | null>(null);
  const [note, setNote] = useState("");
  const [leaving, setLeaving] = useState(false);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [draftId, setDraftId] = useState("");
  const keeping = useRef(false);
  const noteTimer = useRef(0);
  const [progress, setProgress] = useState(0);
  const [camError, setCamError] = useState("");
  const [phoneBroke, setPhoneBroke] = useState(false);
  const [timerOn, setTimerOn] = useState(true);
  const [flash, setFlash] = useState(false);
  const [speed, setSpeed] = useState<Speed>(1);
  const [zoom, setZoom] = useState(1);
  const [zoomMax, setZoomMax] = useState(3);
  const [hardwareZoom, setHardwareZoom] = useState(false);
  const [lookSet, setLookSet] = useState<LookSet>(PLAIN_LOOK);
  const [text, setText] = useState<ClipText>(PLAIN_TEXT);
  const [stickers, setStickers] = useState<Sticker[]>([]);
  const [stickerPick, setStickerPick] = useState<string | null>(null);
  const [tool, setTool] = useState<Tool | null>(null);
  const [fxTab, setFxTab] = useState<"effects" | "transitions">("effects");
  const [fxKind, setFxKind] = useState("all");
  const [fxPick, setFxPick] = useState<string | null>(null);
  const [holding, setHolding] = useState<"" | "text" | "trash">("");
  const [lookLabel, setLookLabel] = useState("");
  const [previewOn, setPreviewOn] = useState(true);
  const [place, setPlace] = useState<CutPlace>("all");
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
  const busy = job !== "";
  const lookId = lookSet.id;
  const intensity = lookSet.intensity;
  const look = lookById(lookId);
  // In a music video every take plays the same part of the song, so cuts stay tied to it.
  const tied = mode === "music";
  /** A music video only ever plays the song, so the mic isn't needed. Taking the song off brings it back. */
  const songOnly = Boolean(tied && songUrl && songOn);
  // Talking over a song needs both in one recording, and only the website's camera can mix them.
  const phoneCam = phase !== "pick" && !phoneBroke && (songOnly || !(songUrl && songOn)) && hasPhoneCamera();
  /** Seconds of the song part that still have nothing filmed. */
  const room = tied && cuts.length ? max - songSpot(cuts, cuts.length, true) : max;
  const takes = spreadEffects(cuts, effects);
  const picking = takes.length > 0 && phase === "edit";
  const clipLength = Math.max(0.3, clipTimeAt(takes, takes.length));
  const textSpan = fitSpan(text.from, text.to, clipLength);
  const lookSpan = fitSpan(lookSet.from, lookSet.to, clipLength);
  const placedStickers = stickers.map((item) => ({ ...item, ...fitSpan(item.from, item.to, clipLength) }));
  const tapes = tapeSpans(effects, clipLength);

  lookRef.current = {
    ...lookSet,
    ...lookSpan,
    zoom: hardwareZoom ? 1 : zoom,
    digital: !hardwareZoom,
    mirror: facing === "user",
  };
  fxRef.current = takes[playingTake]?.fx ?? takes[activeTake]?.fx ?? [];
  takesRef.current = takes;
  stickersRef.current = placedStickers;
  pickedRef.current = tool === "stickers" ? (stickerPick ?? undefined) : undefined;
  tapesRef.current = tapes;
  shotsRef.current = shots;
  mixedRef.current = mixed;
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
      if (document.visibilityState === "hidden") {
        hush();
        // Nobody wants the camera on after they've left.
        if (phaseRef.current === "edit") stopCam();
      }
      else if (songOnRef.current && phaseRef.current === "rec") mixHear.current(true);
      else if (songOnRef.current && songRef.current && (phaseRef.current === "live" || phaseRef.current === "edit")) {
        void hearSong(songRef.current);
      }
    };
    // A call or another app took the camera. What's filmed so far is kept.
    window.addEventListener("udg-camera-cut", stopRec);
    window.addEventListener("pagehide", hush);
    window.addEventListener("freeze", hush);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("udg-camera-cut", stopRec);
      window.removeEventListener("pagehide", hush);
      window.removeEventListener("freeze", hush);
      document.removeEventListener("visibilitychange", onHide);
      // Leaving in the middle of a recording throws it away.
      recRef.current?.toss();
      stopRec();
      stopCam();
      releaseSong(song);
      hushSongs();
      setSongLive(false);
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (phase !== "pick") return;
    let gone = false;
    listDrafts(me.id)
      .then((list) => {
        if (!gone) setDrafts(list);
        return bringSongsHome(list, new Set([...songs, ...beats].flatMap((item) => [item.fileUrl, item.previewUrl]).filter((url): url is string => Boolean(url))));
      })
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, [phase, me.id, songs, beats]);

  useEffect(() => {
    if (phase === "pick" || phase === "edit") return;
    void startCam();
    return () => restCam();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facing, songOnly, phoneCam, phase === "pick" || phase === "edit"]);

  // The phone's camera sits behind the page, so the page has to be see-through.
  const seeThrough = phoneCam && phase !== "edit";
  useLayoutEffect(() => {
    if (!seeThrough) return;
    const page = document.documentElement;
    page.classList.add("filming");
    return () => page.classList.remove("filming");
  }, [seeThrough]);

  useEffect(() => {
    if (seeThrough) phoneCamera.look(lookById(lookId), intensity);
  }, [seeThrough, lookId, intensity]);

  useEffect(() => {
    if (phase !== "edit") return;
    const video = takeRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    // The preview is shown small, so a smaller canvas looks the same and runs smoother.
    canvas.width = 540;
    canvas.height = 960;
    pumpStop.current();
    const shown = () => takesRef.current[playIndexRef.current];
    const after = () => takesRef.current[playIndexRef.current + 1] ?? takesRef.current[0];
    const clipNow = () => {
      const part = shown();
      if (!part) return 0;
      const before = takesRef.current.slice(0, playIndexRef.current).reduce((sum, item) => sum + takePlay(item), 0);
      return before + Math.max(0, (takeRef.current?.currentTime ?? 0) - part.start) / (part.speed || 1);
    };
    pumpStop.current = startCanvasPump(video, canvas, () => ({
      mirror: Boolean(shown()?.mirror),
      zoom: zoomAt(shown()?.zooms, takeRef.current?.currentTime ?? 0),
      nextMirror: Boolean(after()?.mirror),
      nextZoom: zoomAt(after()?.zooms, nextRef.current?.currentTime ?? 0),
      look: lookById(lookRef.current.id),
      intensity: lookRef.current.intensity * spanAmount(lookRef.current.from, lookRef.current.to, clipNow()),
      edit: compareRef.current ? undefined : fxAt(fxRef.current, takeRef.current?.currentTime ?? 0),
      next: joinRef.current?.mode === "join" ? nextRef.current : undefined,
      nextEdit: nextRef.current ? fxAt(after()?.fx, nextRef.current.currentTime) : undefined,
      transition: joinRef.current ?? undefined,
      // Always show it while it's being moved, even outside its time.
      text: grip.current?.what === "text" ? textRef.current : textAt(textRef.current, clipNow()),
      stickers: stickersAt(stickersRef.current, clipNow(), grip.current?.what ?? pickedRef.current),
      picked: pickedRef.current,
      tape: compareRef.current ? undefined : { spans: tapesRef.current, at: clipNow() },
      mark: `@${me.username}`,
      time: smoothMarkTime(0, !previewPaused.current),
    }), "screen", () => takeRef.current, () => Boolean(grip.current || joinRef.current));
    return () => {
      pumpStop.current();
      pumpStop.current = () => undefined;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, previewEpoch]);

  const plainLook = lookId === "none";
  useEffect(() => {
    if (phase === "pick" || phase === "edit" || !camRef.current || liveRef.current?.paused) return;
    pumpLive();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plainLook]);

  // Builds what this clip needs while nothing is waiting for it, so adding an effect never stops the picture.
  const cutKinds = [...new Set(takes.flatMap((item) => [item.inStyle, item.outStyle]))].join(" ");
  const choosing = looksOpen || tool === "filters";
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || phase === "pick" || (phase !== "edit" && !choosing)) return;
    const look = choosing || !plainLook;
    const sets = phase === "edit" ? fxSets(effects.map((item) => ({ key: item.key, start: item.from, end: item.to ?? Infinity })), look) : [["look"]];
    void warmStage(canvas, sets, phase === "edit" ? (cutKinds.split(" ").filter(Boolean) as TransitionKey[]) : []);
  }, [phase, effects, choosing, plainLook, cutKinds, previewEpoch]);

  // Starting both videos once on a tap is what lets them make sound later without one.
  useEffect(() => {
    if (phase !== "edit") return;
    const onTap = () => {
      for (const node of [takeRef.current, nextRef.current]) {
        if (!node || tapped.current.has(node)) continue;
        tapped.current.add(node);
        const still = node.paused;
        void node.play().catch(() => undefined);
        if (still) node.pause();
      }
    };
    window.addEventListener("click", onTap, true);
    return () => window.removeEventListener("click", onTap, true);
  }, [phase]);

  useEffect(() => {
    if (phase !== "edit") return;
    if (!takeRef.current) return;
    let dead = false;
    void seqJump;
    const voice = (tapeSound.current ??= tapeVoice());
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
    const bothSpeak = () => Boolean(takeRef.current && nextRef.current && tapped.current.has(takeRef.current) && tapped.current.has(nextRef.current));
    const playFrom = async (takeIndex: number, from?: number | null) => {
      const list = takesRef.current;
      const current = list[takeIndex];
      let video = takeRef.current;
      let incoming = nextRef.current;
      if (!current || !video || dead) return;
      const covered = Boolean(songUrl && songOnRef.current);
      // The clip that was tapped is often already loaded in the other video. Loading it again is a pause you can see.
      if (incoming && video.src !== current.url && incoming.src === current.url && incoming.readyState >= 1 && (covered || bothSpeak())) {
        video.pause();
        [video, incoming] = [incoming, video];
        takeRef.current = video;
        nextRef.current = incoming;
      }
      const entry = Math.max(current.start, Math.min(from ?? current.start, current.start + takeSpan(current) - 0.05));
      const sameFile = video.src === current.url;
      playIndexRef.current = takeIndex;
      setPlayingTake(takeIndex);
      fxRef.current = current.fx;
      if (!sameFile) video.src = current.url;
      video.playbackRate = current.speed || 1;
      video.muted = covered;
      if (!sameFile) await video.play().catch(() => undefined);
      if (video.readyState < 1) {
        await new Promise<void>((resolve) => {
          video.onloadedmetadata = () => resolve();
        });
      }
      if (dead) return;
      // Two halves of one split already run on from each other, so leave the video rolling.
      if (!sameFile || Math.abs(video.currentTime - entry) > (video.paused ? 0.12 : 0.2)) {
        const seeked = landed(video);
        video.currentTime = entry;
        await seeked;
        if (dead) return;
      }
      joinRef.current = null;
      liftVeil();
      const song = songRef.current;
      if (song && songUrl && songOnRef.current) {
        const spot = songStart + songSpot(takesRef.current, takeIndex, tied) + Math.max(0, entry - current.start) / current.speed;
        // A cut must not be heard, so a song that's already in the right place is left alone.
        if (song.paused || Math.abs(song.currentTime - spot) > 0.35) void cueSong(song, spot, 1);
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
      const upNext = following ?? list[0];
      const onward =
        upNext.url === current.url && Math.abs(upNext.start - current.start - takeSpan(current)) < 0.12 && outStyle === "cut";
      // The next piece waits in the second video and is on screen the moment the cut comes. Phones only let a
      // video make sound once a tap has started it, so until both have been, a clip with its own sound reloads.
      const relay = Boolean(incoming && !onward && (covered || bothSpeak()));
      // Filmed with a run-in, so it can already be moving when its cut comes. A blend waits on its first frame instead.
      const early = relay && outStyle === "cut" ? Math.min(RUN_IN, upNext.start / (upNext.speed || 1)) : 0;
      const waitsAt = upNext.start - early * (upNext.speed || 1);
      let rolling = false;
      if (incoming && (relay || (following && outStyle !== "cut"))) {
        const loaded = incoming.src === upNext.url;
        if (!loaded) incoming.src = upNext.url;
        incoming.playbackRate = upNext.speed || 1;
        incoming.muted = true;
        incoming.currentTime = waitsAt;
        // iPhones load nothing until a video has been played once.
        if (!loaded) {
          void incoming
            .play()
            .then(() => {
              if (nextRef.current !== incoming || rolling) return;
              incoming.pause();
              incoming.currentTime = waitsAt;
            })
            .catch(() => undefined);
        }
      }
      if (incoming && following && outStyle !== "cut") {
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
      const chase = catchUp();
      await new Promise<void>((resolve) => {
        const step = () => {
          if (dead) {
            resolve();
            return;
          }
          if (freezeRef.current || previewPaused.current || scrubbing.current || reverseRef.current) {
            if (!video.paused) video.pause();
            if (rolling && incoming) {
              rolling = false;
              incoming.pause();
              incoming.currentTime = waitsAt;
            }
            if (scrubbing.current) joinRef.current = null;
            voice.quiet();
            holdSong(song);
            window.requestAnimationFrame(step);
            return;
          }
          if (video.paused) void video.play().catch(() => undefined);
          const liveTake = takesRef.current[takeIndex] ?? current;
          const withSong = Boolean(song && songUrl && songOnRef.current);
          const want =
            songStart + songSpot(takesRef.current, takeIndex, tied) + Math.max(0, video.currentTime - liveTake.start) / liveTake.speed;
          // The picture catches up to the song by an amount nobody can see. The song never skips.
          const late = withSong && song && !song.paused ? song.currentTime - want : 0;
          const rate = (liveTake.speed || 1) * (1 + (Math.abs(late) < 0.55 ? chase(late) : 0));
          if (!rampRef.current && Math.abs(video.playbackRate - rate) > 0.01) video.playbackRate = rate;
          const liveEnd = liveTake.start + takeSpan(liveTake);
          // A take that was already rolling can come in a hair early. Jumping it into place would show.
          if (video.currentTime < liveTake.start - 0.2) video.currentTime = liveTake.start;
          const played = Math.max(0, video.currentTime - liveTake.start) / (liveTake.speed || 1);
          const span = takePlay(liveTake);
          const before = clipTimeAt(takesRef.current, takeIndex);
          const songFrom = songStart + songSpot(takesRef.current, 0, tied);
          const wound = voice.follow(
            tapeOn(tapesRef.current, before + played),
            before + played,
            withSong ? songUrl : liveTake.url,
            (time) => (withSong ? songFrom + time : liveTake.start + (time - before) * liveTake.speed),
            withSong ? 1 : liveTake.speed,
          );
          const heard = withSong ? song : video;
          if (heard && heard.muted !== wound) heard.muted = wound;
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
            if (song.playbackRate !== 1) song.playbackRate = 1;
            const seqEnd = songStart + songSpot(takesRef.current, takesRef.current.length, tied);
            if (want >= seqEnd - 0.03) holdSong(song, seqEnd);
            else {
              if (song.paused) void hearSong(song);
              if (Math.abs(song.currentTime - want) > 0.55) song.currentTime = want;
            }
          }
          if (incoming && !rolling && relay && incoming.readyState >= 2 && !incoming.seeking && span - played - 0.04 <= early + wakeTime()) {
            rolling = true;
            rollVideo(incoming);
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
      const ready = takesRef.current[nextIndex];
      let swap = Boolean(relay && incoming && ready && incoming.src === ready.url && incoming.readyState >= 2 && !incoming.seeking);
      if (swap && incoming && !(songUrl && songOnRef.current)) {
        // A phone that says no pauses it on the spot.
        incoming.muted = false;
        swap = rolling && !incoming.paused;
        if (!swap) {
          incoming.muted = true;
          incoming.pause();
        }
      }
      if (swap && incoming) {
        video.pause();
        takeRef.current = incoming;
        nextRef.current = video;
        joinRef.current = null;
      }
      void playFrom(nextIndex);
    };
    const from = startAt.current;
    startAt.current = null;
    void playFrom(activeTake, from);
    return () => {
      dead = true;
      voice.quiet();
      joinRef.current = null;
      takeRef.current?.pause();
      nextRef.current?.pause();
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
      if (takeRef.current) takeRef.current.playbackRate = p < 0.5 ? 1.8 - p * 2.2 : 0.7 + (p - 0.5) * 2.2;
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
      void cueSong(song, recordFrom(), 1);
      return;
    }
    if (phase === "count") {
      holdSong(song, recordFrom());
      return;
    }
    if (phase === "rec") {
      mixHear.current(songOn);
      if (!songOn) holdSong(song);
      return;
    }
    if (phase === "edit") {
      if (!previewOn || freeze) {
        holdSong(song);
        return;
      }
      const index = playIndexRef.current;
      const current = takesRef.current[index];
      const video = takeRef.current;
      const heard = current && video ? Math.max(0, video.currentTime - current.start) / current.speed : 0;
      void cueSong(song, songStart + songSpot(takesRef.current, index, tied) + heard, 1);
      return;
    }
    song.pause();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, songUrl, songStart, songsOpen, songOn, previewOn, freeze, again, speed]);

  useEffect(() => {
    if (phase !== "live" && phase !== "count" && phase !== "rec") return;
    let raf = 0;
    const tick = () => {
      const song = songRef.current;
      const meter = songMeter.current;
      const { from, lead, before, length } = nextShot();
      const played =
        phase === "rec"
          ? Math.max(0, (performance.now() - recStarted.current) / 1000 / speed)
          : song && songUrl && songOn
            ? Math.max(0, song.currentTime - from)
            : 0;
      const done = tied ? before : 0;
      if (meter) meter.style.transform = `scaleX(${Math.min(1, (done + Math.max(0, played - lead)) / max)})`;
      const end = from + lead + length;
      if (phase !== "count" && song && songOn && song.currentTime >= end - 0.03) holdSong(song, end);
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, songUrl, songOn, songStart, max, speed, again]);

  useEffect(() => {
    if (phase !== "edit") return;
    const song = songRef.current;
    if (!song || !songUrl || !songOn) return;
    const end = songStart + songSpot(takesRef.current, takesRef.current.length, tied);
    const onTime = () => {
      if (song.currentTime >= end - 0.03) holdSong(song, end);
    };
    song.addEventListener("timeupdate", onTime);
    return () => song.removeEventListener("timeupdate", onTime);
  }, [phase, songUrl, songOn, songStart, cuts, tied]);

  useEffect(() => {
    if (songUrl) void decodeSong(songUrl);
  }, [songUrl]);

  // A tape stop bends the sound of the take itself when there's no song.
  const bent = tapes.length > 0 && !(songUrl && songOn) ? shots.map((shot) => shot.url).join(" ") : "";
  useEffect(() => {
    if (bent) shotsRef.current.forEach((shot) => void decodeSong(shot.url, shot.file));
  }, [bent]);

  useEffect(() => {
    if (takeRef.current) takeRef.current.muted = Boolean(songUrl && songOn);
  }, [songUrl, songOn, phase]);

  /**
   * What the next recording covers. `from` is where the song starts playing, `lead` is how long it plays before
   * the clip carries on, `before` is how much is already filmed and `length` is how much more fits.
   */
  function nextShot() {
    const filmed = takesRef.current.length ? songSpot(takesRef.current, takesRef.current.length, tied) : 0;
    const carryOn = filmed > 0 && !(tied && (again || max - filmed < 1));
    const before = carryOn ? filmed : 0;
    const lead = carryOn && songUrl && songOn ? Math.min(LEAD / speed, songStart + before) : 0;
    return { from: songStart + before - lead, lead, before, length: tied ? max - before : max };
  }

  const recordFrom = () => nextShot().from;

  const camOn = () => phoneOn.current || Boolean(camRef.current);

  /** Holds the picture that's on screen over the top, until `liftVeil`. With no picture yet, it's black. */
  function dropVeil(soft = false) {
    const veil = veilRef.current;
    if (!veil) return;
    const turn = (veilTurn.current += 1);
    // A resting camera has nothing new to show, and the still from when it stopped is already in here.
    const video = liveRef.current?.paused ? null : liveRef.current;
    const drawn = !video ? null : lookRef.current.id !== "none" ? canvasRef.current : null;
    const wide = drawn?.width ?? video?.videoWidth ?? 0;
    const tall = drawn?.height ?? video?.videoHeight ?? 0;
    if (wide && tall && (drawn || (video && video.readyState >= 2))) {
      const size = Math.min(1, 960 / Math.max(wide, tall));
      veil.width = Math.round(wide * size);
      veil.height = Math.round(tall * size);
      const ctx = veil.getContext("2d");
      if (ctx && drawn) ctx.drawImage(drawn, 0, 0, veil.width, veil.height);
      else if (ctx && video) {
        const { zoom: by, mirror } = lookRef.current;
        ctx.translate(veil.width / 2, veil.height / 2);
        ctx.scale(mirror ? -by : by, by);
        ctx.drawImage(video, -veil.width / 2, -veil.height / 2, veil.width, veil.height);
      }
    }
    showVeil(turn, soft);
  }

  function showVeil(turn: number, soft: boolean) {
    const veil = veilRef.current;
    if (!veil) return;
    veil.toggleAttribute("data-soft", soft);
    veil.toggleAttribute("data-on", true);
    // Whatever goes wrong underneath, nobody gets stuck looking at a still.
    window.setTimeout(() => {
      if (veilTurn.current === turn) veil.toggleAttribute("data-on", false);
    }, 4000);
  }

  /** Fades the still away once what's under it has had `after` milliseconds to settle. */
  function liftVeil(after = 0) {
    const turn = veilTurn.current;
    const veil = veilRef.current;
    if (!veil?.hasAttribute("data-on")) return;
    window.setTimeout(() => {
      window.requestAnimationFrame(() =>
        window.requestAnimationFrame(() => {
          if (veilTurn.current === turn) veil.toggleAttribute("data-on", false);
        }),
      );
    }, after);
  }

  /** Opens the camera, or picks it back up if it's still open from the last take. */
  function startCam(): Promise<void> {
    window.clearTimeout(camRest.current);
    const key = `${facing}:${songOnly}:${phoneCam}`;
    if (camOpening.current?.key === key) return camOpening.current.done;
    const done = (phoneCam ? openPhone() : openCam()).finally(() => {
      if (camOpening.current?.done === done) camOpening.current = null;
    });
    camOpening.current = { key, done };
    return done;
  }

  async function openPhone() {
    setCamError("");
    setError("");
    const turn = (camTurn.current += 1);
    if (camRef.current) closeCam();
    closeMix();
    const shell = veilRef.current?.parentElement;
    if (!shell) return;
    const warm = phoneOn.current;
    // Set before it's open, so leaving in the meantime still closes it.
    phoneOn.current = true;
    sayMusic(songOnly);
    try {
      const { zoom: most } = await phoneCamera.open(facing === "user", !songOnly, shell.getBoundingClientRect());
      if (camTurn.current !== turn) {
        // It opened after everyone left.
        if (!phoneOn.current) phoneCamera.close();
        else if (phaseRef.current === "edit") phoneCamera.rest();
        return;
      }
      if (!warm || camFacing.current !== facing) {
        setFlash(false);
        setHardwareZoom(true);
        setZoom(1);
        setZoomMax(most);
      }
      camFacing.current = facing;
      phoneCamera.look(lookById(lookRef.current.id), lookRef.current.intensity);
      if (songUrl && songOnRef.current) void armMix();
      liftVeil(60);
    } catch (reason) {
      if (camTurn.current !== turn) return;
      phoneOn.current = false;
      phoneCamera.close();
      liftVeil();
      if (String(reason).includes("blocked")) setCamError("UDG can't use your camera or mic. Turn them on for UDG in your phone's settings, then tap retry.");
      // The website's camera takes over.
      else setPhoneBroke(true);
    }
  }

  async function openCam() {
    setCamError("");
    setError("");
    const turn = (camTurn.current += 1);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamError("This browser can't open the camera. Import a clip instead.");
      return;
    }
    const held = camRef.current?.getVideoTracks()[0];
    const warm = Boolean(held && held.readyState === "live" && !held.muted && camFacing.current === facing);
    // iPhones can bring a resting camera back squeezed into a small box, and it stays that way. Handing it over again fixes the size.
    const refit = readPhone(navigator.userAgent, navigator.maxTouchPoints > 1).os === "ios";
    dropVeil(!warm || refit);
    try {
      sayMusic(songOnly);
      if (warm) {
        closeMix();
        const cam = camRef.current;
        if (songOnly) dropMic();
        else if (cam && !cam.getAudioTracks().some((track) => track.readyState === "live")) {
          const mic = await micTrack();
          if (camTurn.current !== turn) {
            mic.stop();
            return;
          }
          cam.addTrack(mic);
        }
        if (refit && liveRef.current) {
          liveRef.current.srcObject = null;
          liveRef.current.srcObject = cam;
        }
      } else {
        closeCam();
        const stream = await cameraStream(facing, !songOnly);
        if (camTurn.current !== turn) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        camRef.current = stream;
        camFacing.current = facing;
        setFlash(false);
        const range = zoomRange(stream);
        setHardwareZoom(range.hardware);
        setZoom(range.min);
        setZoomMax(range.max);
        if (liveRef.current) liveRef.current.srcObject = stream;
      }
      await liveRef.current?.play().catch(() => undefined);
      if (camTurn.current !== turn) return;
      pumpLive();
      if (songUrl && songOnRef.current) void armMix();
      // A camera that just opened is still finding its size and its light.
      liftVeil(refit ? 480 : warm ? 60 : 280);
    } catch {
      if (camTurn.current !== turn) return;
      liftVeil();
      setCamError("Allow the camera and mic, then tap retry.");
    }
  }

  /** Draws the camera with its filter. With none on, the camera itself is on screen and the phone gets to rest. */
  function pumpLive() {
    const canvas = canvasRef.current;
    const video = liveRef.current;
    pumpStop.current();
    pumpStop.current = () => undefined;
    if (!canvas || !video || phoneOn.current || lookRef.current.id === "none") return;
    canvas.width = 720;
    canvas.height = 1280;
    pumpStop.current = startCanvasPump(
      video,
      canvas,
      () => ({
        mirror: lookRef.current.mirror,
        zoom: lookRef.current.digital ? lookRef.current.zoom : 1,
        look: lookById(lookRef.current.id),
        intensity: lookRef.current.intensity,
      }),
      "camera",
    );
  }

  function dropMic() {
    camRef.current?.getAudioTracks().forEach((track) => {
      track.stop();
      camRef.current?.removeTrack(track);
    });
  }

  function closeMix() {
    pumpStop.current();
    pumpStop.current = () => undefined;
    mixClose.current();
    mixClose.current = () => undefined;
    mixHear.current = () => undefined;
    mixPrep.current?.close();
    mixPrep.current = null;
    mixArm.current = null;
  }

  /** Off the filming screen but maybe coming right back. The mic closes now, since it makes phones turn music down. */
  function restCam() {
    camTurn.current += 1;
    camOpening.current = null;
    closeMix();
    dropMic();
    liveRef.current?.pause();
    if (phoneOn.current) {
      phoneCamera.rest();
      setFlash(false);
    }
    sayMusic(false);
    window.clearTimeout(camRest.current);
    camRest.current = window.setTimeout(stopCam, CAMERA_REST);
  }

  function closeCam() {
    window.clearTimeout(camRest.current);
    closeMix();
    camRef.current?.getTracks().forEach((track) => track.stop());
    camRef.current = null;
    if (liveRef.current) liveRef.current.srcObject = null;
    if (phoneOn.current) phoneCamera.close();
    phoneOn.current = false;
  }

  function stopCam() {
    camTurn.current += 1;
    camOpening.current = null;
    // Only the filming screen owns these. The editor has its own running by the time a resting camera closes.
    const pump = pumpStop.current;
    if (phaseRef.current === "edit") pumpStop.current = () => undefined;
    closeCam();
    if (phaseRef.current === "edit") pumpStop.current = pump;
    sayMusic(false);
  }

  async function armMix() {
    const cam = camRef.current;
    mixPrep.current?.close();
    mixPrep.current = null;
    if (!camOn()) {
      mixArm.current = null;
      return;
    }
    // For slow motion the song plays fast while filming, so it is back to normal in the clip.
    const pending = mixSong(cam, songUrl && songOn ? songUrl : "", recordFrom(), 1 / speed);
    mixArm.current = pending;
    const mixed = await pending;
    if (mixArm.current === pending) mixPrep.current = mixed;
    else mixed.close();
  }

  function stopRec() {
    if (recRef.current) {
      buzz("thud");
      recEnded.current = performance.now();
    }
    window.clearInterval(timer.current);
    if (recRef.current?.on()) {
      // The picture holds still until the editor opens. The phone's own camera does that by itself.
      if (!phoneOn.current) dropVeil();
      recRef.current.stop();
    }
    recRef.current = null;
    mixHear.current(false);
    holdSong(songRef.current);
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
      if (phoneOn.current) await phoneCamera.zoom(value);
      else await setTrackZoom(camRef.current, value);
    }
    zoomBusy.current = false;
  }

  async function tapRecord() {
    unlockAudio();
    if (phase === "rec") {
      stopRec();
      return;
    }
    // Carrying on, the song's lead-in is the countdown.
    if (timerOn && nextShot().lead === 0) {
      await beginCount();
      return;
    }
    if (!camOn()) await startCam();
    holdSong(songRef.current, recordFrom());
    await armMix();
    void beginRec();
  }

  async function toggleFlash() {
    if (phoneOn.current) {
      setFlash(await phoneCamera.light(!flash).catch(() => false));
      return;
    }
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
    if (phase !== "live" || !camOn()) {
      setPhase("live");
      await startCam();
      if (!camOn()) return;
    }
    setError("");
    setCount(3);
    setPhase("count");
    holdSong(songRef.current, recordFrom());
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
    if (!camOn()) {
      setPhase("live");
      return;
    }
    const song = songUrl && songOn ? songRef.current : null;
    const next = nextShot();
    const songAt = next.from;
    const mixed = mixPrep.current ?? (mixArm.current ? await mixArm.current : await mixSong(cam, song ? songUrl : "", songAt, 1 / speed));
    mixPrep.current = null;
    mixArm.current = null;
    mixClose.current = mixed.close;
    mixHear.current = mixed.hear;
    if (!cam) {
      filmPhone(next, mixed, song);
      return;
    }
    // Record the camera itself. Going through a canvas first is what made takes choppy.
    const steady = cutsShort() && liveRef.current ? steadyTrack(liveRef.current) : null;
    const recordStream = new MediaStream([...(steady ? [steady.track] : cam.getVideoTracks()), ...mixed.stream.getAudioTracks()]);
    const mirror = facing === "user";
    zoomLog.current = [{ at: 0, zoom: hardwareZoom ? 1 : zoom }];
    const chunks: Blob[] = [];
    let rec: MediaRecorder;
    try {
      rec = new MediaRecorder(recordStream, recorderOptions(8_000_000));
    } catch {
      setError("Couldn't start a recording on this phone.");
      setPhase("live");
      steady?.close();
      mixed.close();
      return;
    }
    rec.ondataavailable = (event) => {
      if (event.data.size) chunks.push(event.data);
    };
    rec.onstop = async () => {
      const elapsed = (recEnded.current - recStarted.current) / 1000;
      const zooms = zoomLog.current;
      steady?.close();
      if (elapsed / speed < next.lead + 0.3) {
        // Stopped before the song got back to where the clip ends, so there's nothing to keep.
        setPhase("live");
        void startCam();
        return;
      }
      const blob = new Blob(chunks, { type: rec.mimeType || "video/webm" });
      const file = fileForRecording(blob);
      const url = URL.createObjectURL(file);
      takeUrls.current.add(url);
      const duration = await measureDuration(url, elapsed);
      if (duration < elapsed - 0.8) {
        markCutsShort();
        const kept = duration / speed - next.lead;
        if (kept < 0.3) {
          setPhase("live");
          void startCam();
          setError("Your phone stopped saving that take. Film it again, it should work now.");
          return;
        }
        say(`your phone only saved ${kept.toFixed(1)} seconds of that. film more to carry on`);
      }
      seedStrip(url, duration, mirror, snaps.current);
      snaps.current = [];
      addShot({ id: crypto.randomUUID(), file, url, duration, speed, mirror, zooms, from: tied ? next.before - next.lead : 0, lead: next.lead });
    };
    recRef.current = { on: () => rec.state !== "inactive", stop: () => rec.stop(), toss: () => (rec.onstop = null) };
    snaps.current = [];
    startRecorder(rec);
    mixed.start();
    mixed.hear(Boolean(song));
    if (song && !mixed.monitored) void cueSong(song, songAt, 1 / speed);
    else holdSong(songRef.current);
    startClock(next, performance.now());
  }

  /** The same, with the iPhone app's own camera. It films by itself, so nothing on the page can slow it down. */
  function filmPhone(next: ReturnType<typeof nextShot>, mixed: Awaited<ReturnType<typeof mixSong>>, song: HTMLAudioElement | null) {
    // The song and the video are both told when to start, so they line up. It's a little later, so there's time to tell them.
    const heard = mixed.start(0.12);
    const at = song && mixed.monitored ? heard : Date.now() + 60;
    mixed.hear(Boolean(song));
    if (song && !mixed.monitored) void cueSong(song, next.from, 1 / speed);
    else holdSong(songRef.current);
    const failed = (words: string) => {
      window.clearInterval(timer.current);
      recRef.current = null;
      closeMix();
      liftVeil();
      setPhase("live");
      void startCam();
      setError(words);
    };
    const rolling = phoneCamera.record(at);
    rolling.catch(() => undefined);
    let on = true;
    const reel = {
      on: () => on,
      stop: () => {
        on = false;
        void finish().catch(() => failed("That take didn't save. Film it again."));
      },
      // The camera closes next and throws it away.
      toss: () => {
        on = false;
      },
    };
    const finish = async () => {
      await rolling;
      const turn = (veilTurn.current += 1);
      const filmed = await phoneCamera.stop();
      const length = filmed.seconds;
      if (length / speed < next.lead + 0.3) {
        setPhase("live");
        void startCam();
        return;
      }
      const last = await filmed.last;
      if (last && veilTurn.current === turn) {
        drawVeil(last, filmed.mirror);
        showVeil(turn, false);
      }
      const [blob, stills] = await Promise.all([filmed.file, filmed.stills]);
      const file = fileForRecording(blob);
      const url = URL.createObjectURL(file);
      takeUrls.current.add(url);
      seedStrip(url, length, filmed.mirror, stills.map(({ at, image }) => snapPicture(image, image.naturalWidth, image.naturalHeight, at)));
      await addShot({
        id: crypto.randomUUID(),
        file,
        url,
        duration: length,
        speed,
        mirror: filmed.mirror,
        zooms: [{ at: 0, zoom: 1 }],
        from: tied ? next.before - next.lead : 0,
        lead: next.lead,
      });
    };
    recRef.current = reel;
    startClock(next, performance.now() + (at - Date.now()));
    rolling.catch(() => {
      if (recRef.current === reel) failed("The camera didn't start. Try again.");
    });
  }

  /** Puts the last picture of a take on the veil, with the filter it was filmed with. */
  function drawVeil(picture: HTMLImageElement, mirror: boolean) {
    const veil = veilRef.current;
    const canvas = canvasRef.current;
    const ctx = veil?.getContext("2d");
    if (!veil || !ctx || !canvas) return;
    veil.width = picture.naturalWidth;
    veil.height = picture.naturalHeight;
    ctx.translate(mirror ? veil.width : 0, 0);
    ctx.scale(mirror ? -1 : 1, 1);
    ctx.drawImage(picture, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const { id, intensity: amount } = lookRef.current;
    if (id === "none") return;
    canvas.width = veil.width;
    canvas.height = veil.height;
    drawCover(canvas, veil, { mirror: false, zoom: 1, look: lookById(id), intensity: amount, instant: true, time: 1 });
    ctx.drawImage(canvas, 0, 0);
  }

  /** Counts the take on screen and stops it when it's full. */
  function startClock(next: ReturnType<typeof nextShot>, started: number) {
    recStarted.current = started;
    buzz("thud");
    setPhase("rec");
    const done = tied ? next.before : 0;
    setCount(Math.ceil(next.lead * speed));
    timer.current = window.setInterval(() => {
      const sec = Math.max(0, performance.now() - started) / 1000;
      const part = done + Math.max(0, sec / speed - next.lead);
      const shown = snaps.current.at(-1);
      if (liveRef.current && (!shown || sec - shown.at > 0.8)) {
        const snap = snapVideo(liveRef.current, sec);
        if (snap) snaps.current.push(snap);
      }
      const label = `${clock(part)} / ${clock(max)}`;
      if (timerLabel.current && timerLabel.current.textContent !== label) timerLabel.current.textContent = label;
      if (recBtn.current) recBtn.current.style.setProperty("--p", String(Math.min(100, (part / max) * 100)));
      if (next.lead) setCount(Math.max(0, Math.ceil(next.lead * speed - sec)));
      if (sec >= (next.lead + next.length) * speed) stopRec();
    }, 80);
  }

  /** Finds the song's hits, so cuts land on them. */
  async function hits() {
    const buffer = songUrl ? await decodeSong(songUrl) : null;
    return buffer ? songHits(buffer, songStart, max) : [];
  }

  async function addShot(shot: Shot) {
    const all = [...shotsRef.current, shot];
    if (shotsRef.current.length > 0) rememberTakes();
    setShots(all);
    setPreviewOn(true);
    setTool(null);
    setAgain(false);
    if (tied) {
      const carriedOn = (shot.from ?? 0) + (shot.lead ?? 0);
      if (mixedRef.current) {
        setTakes(mixShots(all, max, await hits(), songBpm, takesRef.current));
        setActiveTake(0);
      } else if (carriedOn > 0) {
        setTakes([...takesRef.current, songPiece(shot, carriedOn, Math.min(max, (shot.from ?? 0) + shot.duration / shot.speed))]);
        setActiveTake(takesRef.current.length);
      } else {
        setShotPick(shot.id);
        setTool("take");
      }
    } else {
      const lead = shot.lead ?? 0;
      setTakes([...takesRef.current, piece(shot, lead, lead + Math.min(max, shot.duration / shot.speed - lead))]);
      setActiveTake(takesRef.current.length);
    }
    startAt.current = null;
    setSeqJump((n) => n + 1);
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
    if (!mode) setMode("social");
    void addShot({ id: crypto.randomUUID(), file, url, duration, speed: 1, mirror: false, zooms: [] });
  }

  function anotherTake() {
    setTool(null);
    setPhase("live");
  }

  function snapshotTakes(): Snapshot {
    return {
      text: textRef.current,
      stickers,
      effects,
      shots: shotsRef.current,
      mixed: mixedRef.current,
      look: lookSet,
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

  function restore(from: Snapshot) {
    setTakes(from.takes);
    setText(from.text);
    setStickers(from.stickers);
    setEffects(from.effects);
    setShots(from.shots);
    setMixed(from.mixed);
    setLookSet(from.look);
    setActiveTake((index) => Math.min(index, Math.max(0, from.takes.length - 1)));
  }

  function undoEdit() {
    const previous = undoRef.current.pop();
    if (!previous) return;
    lastEdit.current.tag = "";
    redoRef.current.push(snapshotTakes());
    restore(previous);
    setCanUndo(undoRef.current.length > 0);
    setCanRedo(true);
  }

  function redoEdit() {
    const next = redoRef.current.pop();
    if (!next) return;
    undoRef.current.push(snapshotTakes());
    restore(next);
    setCanUndo(true);
    setCanRedo(redoRef.current.length > 0);
  }

  /** Changes the cuts by hand, which stops the app from redoing them on the next take. */
  function setCuts(next: Take[], active = activeTake) {
    setMixed(false);
    setTakes(next);
    setActiveTake(Math.max(0, Math.min(active, next.length - 1)));
  }

  function dropPart() {
    if (takes.length < 2) return;
    rememberTakes();
    const left = cutOut(takes, activeTake, tied);
    setCuts(left);
    if (tied && left.length < takes.length - 1) {
      // The rest was filmed to a later part of the song. Filming this part again brings it back.
      setMixed(true);
      setShots(shots.filter((shot) => shot.id !== takes[activeTake].shotId || left.some((item) => item.shotId === shot.id)));
      say("film that part again and the rest comes back");
      return;
    }
    if (!tied) setShots(shots.filter((shot) => left.some((item) => item.shotId === shot.id)));
  }

  async function dropShot(id: string) {
    const left = shots.filter((shot) => shot.id !== id);
    setTool(null);
    if (left.length === 0) {
      if (!window.confirm("Delete your only take and start over?")) return;
      startOver();
      return;
    }
    rememberTakes();
    // The file stays open until the editor closes, so undo can bring the take back.
    setShots(left);
    if (!tied) setTakes(takes.filter((take) => take.shotId !== id));
    else if (takes.some((take) => take.shotId === id)) {
      setMixed(true);
      setTakes(mixShots(left, max, await hits(), songBpm, takes));
    }
    setActiveTake(0);
  }

  function keepOnly(shot: Shot) {
    rememberTakes();
    const lead = shot.lead ?? 0;
    setCuts([piece(shot, lead, Math.min(max - (tied ? (shot.from ?? 0) : -lead), shot.duration / shot.speed))], 0);
    setTool(null);
  }

  async function mixAgain() {
    rememberTakes();
    setMixed(true);
    setTakes(mixShots(shots, max, await hits(), songBpm, takes));
    setActiveTake(0);
    setTool(null);
  }

  function showShot(shot: Shot) {
    const next = take && swapShot(take, shot);
    if (!next) {
      setError("That take stops before this part of the song.");
      return;
    }
    setError("");
    rememberTakes();
    setCuts(takes.map((item, i) => (i === activeTake ? next : item)));
    startAt.current = null;
    setPreviewOn(true);
  }

  function onTrim(edge: "start" | "end", by: number, step: "begin" | "drag" | "end") {
    if (step === "begin") {
      rememberTakes();
      trimFrom.current = takesRef.current;
      scrubStart();
    }
    const next = trimTake(trimFrom.current, activeTake, edge, by, tied);
    const part = next[activeTake];
    const at = edge === "start" ? part.start : part.start + takeSpan(part) - 0.05;
    if (by !== 0) setCuts(next);
    if (step === "end") {
      scrubEnd(edge === "start" ? at : Math.max(part.start, at - part.speed));
      return;
    }
    seekTake(at);
  }

  function moveTake(from: number, to: number) {
    rememberTakes();
    const next = [...takes];
    const [held] = next.splice(from, 1);
    next.splice(to, 0, held);
    setCuts(next, to);
  }

  function copyTake() {
    const current = takes[activeTake];
    if (!current) return;
    rememberTakes();
    const copy: Take = { ...current, id: crypto.randomUUID(), fx: [] };
    setCuts([...takes.slice(0, activeTake + 1), copy, ...takes.slice(activeTake + 1)], activeTake + 1);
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
    const head: Take = { ...current, id: crypto.randomUUID(), length: at - start, outStyle: "cut" };
    const tail: Take = {
      ...current,
      id: crypto.randomUUID(),
      start: at,
      length: end - at,
      inStyle: "cut",
    };
    setCuts(takes.flatMap((item, i) => (i === index ? [head, tail] : [item])), index + 1);
    startAt.current = at;
  }

  function startOver() {
    undoRef.current = [];
    redoRef.current = [];
    setCanUndo(false);
    setCanRedo(false);
    setTakes([]);
    setShots([]);
    setMixed(true);
    setEffects([]);
    setText(PLAIN_TEXT);
    setStickers([]);
    setStickerPick(null);
    setTool(null);
    setActiveTake(0);
    setPhase("live");
  }

  function setPartSpeed(value: Speed) {
    rememberTakes();
    setCuts(takes.map((item, i) => (i === activeTake ? { ...item, speed: value } : item)));
  }

  /** Drops the effect in where the clip is playing, so it lands on the moment being watched. */
  function tapEffect(key: EditFxKey) {
    const now = playhead();
    const here = effects.find((item) => {
      const at = fitSpan(item.from, item.to, clipLength);
      return item.key === key && now >= at.from && now <= (at.to ?? clipLength);
    });
    if (here) {
      setFxPick(here.id);
      return;
    }
    rememberTakes();
    const spot = fitSpan(now, now + FX_LENGTH, clipLength);
    // Every bar gets its own color until they run out.
    const uses = (color: string) => effects.filter((item) => item.color === color).length;
    const color = LAYER_COLORS.reduce((best, item) => (uses(item) < uses(best) ? item : best));
    const added = { id: crypto.randomUUID(), key, amount: 0.8, color, ...spot };
    setEffects([...effects, added]);
    setFxPick(added.id);
  }

  function dropEffect() {
    rememberTakes();
    setEffects(effects.filter((item) => item.id !== fxPick));
    setFxPick(null);
  }

  function patchEffect(partial: Partial<ClipEffect>, tag: string) {
    rememberTakes(`${tag}:${fxPick}`);
    setEffects((list) => list.map((item) => (item.id === fxPick ? { ...item, ...partial } : item)));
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
    if (busy) return;
    if (takesRef.current.length) {
      if (phase === "rec") stopRec();
      setPreviewOn(false);
      setLeaving(true);
      return;
    }
    hushSongs();
    mixHear.current(false);
    router.push("/clips");
  }

  /** The part whose ending (or opening, for the start) a transition belongs to. */
  function cutAt(where: CutPlace) {
    if (where === "start") return 0;
    if (where === "end") return takes.length - 1;
    return Math.max(0, Math.min(activeTake, takes.length - 2));
  }

  function setTransition(partial: { style?: TransitionKey; len?: number; dir?: TransitionDir }, tag = "") {
    rememberTakes(tag);
    const at = cutAt(where);
    const into = (item: Take): Take => ({
      ...item,
      inStyle: partial.style ?? item.inStyle,
      inLen: partial.len ?? item.inLen,
      inDir: partial.dir ?? item.inDir,
    });
    const outOf = (item: Take): Take => ({
      ...item,
      outStyle: partial.style ?? item.outStyle,
      outLen: partial.len ?? item.outLen,
      outDir: partial.dir ?? item.outDir,
    });
    setTakes(
      takes.map((item, i) => {
        if (where === "start") return i === 0 ? into(item) : item;
        if (where === "end") return i === at ? outOf(item) : item;
        const every = where === "all";
        let next = item;
        if (i < takes.length - 1 && (every || i === at)) next = outOf(next);
        if (i > 0 && (every || i === at + 1)) next = into(next);
        return next;
      }),
    );
    if (partial.len === undefined) previewCut();
  }

  /** Starts a moment early so the cut can be seen coming. */
  function previewCut() {
    const index = cutAt(where);
    const current = takes[index];
    const len = cutLength(current.outLen, takePlay(current)) * current.speed;
    setPreviewOn(true);
    jumpTake(index, where === "start" ? current.start : Math.max(current.start, current.start + takeSpan(current) - len - 0.6));
  }

  function jumpClip(time: number) {
    let index = 0;
    while (index < takes.length - 1 && clipTimeAt(takes, index + 1) <= time) index += 1;
    const part = takes[index];
    if (!part) return;
    jumpTake(index, part.start + Math.max(0, time - clipTimeAt(takes, index)) * part.speed);
  }

  function openLayer(id: string) {
    if (id === "song") {
      setSongsOpen(true);
      return;
    }
    if (id === "text") setTool("text");
    else if (stickers.some((item) => item.id === id)) {
      setStickerPick(id);
      setTool("stickers");
    } else if (id === "look") setTool("filters");
    else {
      setFxPick(id);
      setFxTab("effects");
      setTool("effects");
    }
  }

  function moveLayer(id: string, from: number, to: number, step: "begin" | "drag" | "end") {
    if (step === "begin") {
      rememberTakes();
      if (tool) openLayer(id);
      return;
    }
    const span = { from, to: to >= clipLength - 0.05 ? null : to };
    if (id === "text") setText((current) => ({ ...current, ...span }));
    else if (id === "look") setLookSet((current) => ({ ...current, ...span }));
    else if (stickers.some((item) => item.id === id)) setStickers((list) => list.map((item) => (item.id === id ? { ...item, ...span } : item)));
    else setEffects((list) => list.map((item) => (item.id === id ? { ...item, ...span } : item)));
    // Plays from just before it, so it can be seen coming in.
    if (step === "end") jumpClip(Math.max(0, from - 0.4));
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

  function patchSticker(id: string, partial: Partial<Sticker>, tag = "") {
    rememberTakes(tag && `${tag}:${id}`);
    setStickers((list) => list.map((item) => (item.id === id ? { ...item, ...partial } : item)));
  }

  function addSticker(art: string, name: string) {
    if (stickers.length >= STICKER_MOST) {
      setError(`That's the most stickers a clip can hold (${STICKER_MOST}).`);
      return;
    }
    setError("");
    rememberTakes();
    // Each new one lands a little off the last, so they don't hide each other.
    const step = stickers.length % 4;
    const uses = (color: string) => stickers.filter((item) => item.color === color).length;
    const added: Sticker = {
      id: crypto.randomUUID(),
      art,
      name,
      x: 0.5 + (step % 2 ? 0.16 : -0.02) * (step > 1 ? -1 : 1),
      y: 0.36 + step * 0.07,
      size: 1,
      turn: isOwnArt(art) ? 0 : -6,
      shape: "plain",
      color: LAYER_COLORS.reduce((best, item) => (uses(item) < uses(best) ? item : best)),
      from: 0,
      to: null,
    };
    setStickers([...stickers, added]);
    setStickerPick(added.id);
  }

  async function addPicture(file: File) {
    try {
      addSticker(await addOwnArt(file), "picture");
    } catch {
      setError("That picture won't open. Try a jpg or png.");
    }
  }

  function dropSticker(id: string) {
    rememberTakes();
    setStickers((list) => list.filter((item) => item.id !== id));
    setStickerPick(null);
  }

  function canvasSpot(event: React.PointerEvent<HTMLCanvasElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
  }

  function setLookId(id: LookId) {
    if (phase === "edit") rememberTakes();
    // With no filter there's nothing left in the tray, so the next one starts over on the whole clip.
    setLookSet((current) => (id === "none" ? { ...PLAIN_LOOK, intensity: current.intensity } : { ...current, id }));
  }

  function setIntensity(value: number) {
    if (phase === "edit") rememberTakes("look-amount");
    setLookSet((current) => ({ ...current, intensity: value }));
  }

  function pickLook(id: LookId) {
    setLookId(id);
    setLookLabel(lookById(id).label);
    window.clearTimeout(labelTimer.current);
    labelTimer.current = window.setTimeout(() => setLookLabel(""), 900);
  }

  /** Everything happens on the video: drag or pinch the words, swipe for a filter, tap to pause. */
  function pressCanvas(event: React.PointerEvent<HTMLCanvasElement>) {
    if (phase !== "edit" || busy) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const spot = canvasSpot(event);
    fingers.current.set(event.pointerId, spot);
    if (tool !== "post") {
      const pair = [...fingers.current.values()];
      const two = pair.length === 2;
      const what = grip.current?.what ?? (two ? pinched(pair) : under(spot));
      const thing = what === "text" ? { ...text, turn: 0 } : stickers.find((item) => item.id === what);
      if (two || thing) {
        window.clearTimeout(press.current);
        press.current = 0;
        swipe.current = null;
      }
      if (what && thing) {
        const { size, turn } = thing;
        grip.current = two
          ? { what, mode: "size", gap: fingerGap(pair), angle: fingerTurn(pair), size, turn, dx: 0, dy: 0, moved: true }
          : { what, mode: "move", gap: 0, angle: 0, size, turn, dx: thing.x - spot.x, dy: thing.y - spot.y, moved: false };
        return;
      }
      if (two) return;
    }
    swipe.current = spot;
    window.clearTimeout(press.current);
    press.current = window.setTimeout(() => {
      press.current = 0;
      compareRef.current = true;
    }, 220);
  }

  function shownStickers() {
    return stickersAt(stickersRef.current, playhead(), pickedRef.current);
  }

  /** The words or sticker under a finger. */
  function under(spot: { x: number; y: number }) {
    if (textShown() && Math.abs(spot.y - text.y) < 0.03 + 0.03 * text.size && Math.abs(spot.x - text.x) < 0.45) return "text";
    return stickerHit(shownStickers(), spot)?.id;
  }

  /** Two fingers rarely land right on it, so go by the middle, then by what's being worked on. */
  function pinched(pair: { x: number; y: number }[]) {
    const middle = under({ x: (pair[0].x + pair[1].x) / 2, y: (pair[0].y + pair[1].y) / 2 });
    return middle ?? pickedRef.current ?? (textShown() ? "text" : shownStickers().at(-1)?.id);
  }

  function textShown() {
    return Boolean(text.body.trim()) && (tool === "text" || Boolean(textAt(textRef.current, playhead())));
  }

  function playhead() {
    const index = playIndexRef.current;
    const part = takes[index];
    if (!part) return 0;
    return clipTimeAt(takes, index) + Math.max(0, (takeRef.current?.currentTime ?? 0) - part.start) / part.speed;
  }

  function dragCanvas(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!fingers.current.has(event.pointerId)) return;
    const spot = canvasSpot(event);
    const from = fingers.current.get(event.pointerId);
    const held = grip.current;
    if (!held) return;
    if (held.mode === "move" && !held.moved && from && Math.hypot(spot.x - from.x, spot.y - from.y) < 0.012) return;
    held.moved = true;
    fingers.current.set(event.pointerId, spot);
    dragFrame.current ||= window.requestAnimationFrame(moveGrip);
  }

  const overTrash = (spot: { x: number; y: number }) => spot.y > 0.88 && Math.abs(spot.x - 0.5) < 0.2;

  /** Once per picture on screen, always to where the fingers are now. */
  function moveGrip() {
    dragFrame.current = 0;
    const held = grip.current;
    const spot = [...fingers.current.values()].at(-1);
    if (!held || !spot) return;
    if (held.mode === "size") {
      const pair = [...fingers.current.values()];
      if (pair.length < 2 || !held.gap) return;
      const size = (held.size * fingerGap(pair)) / held.gap;
      if (held.what === "text") patchText({ size: Math.min(TEXT_MAX, Math.max(TEXT_MIN, size)) }, "text-size");
      else {
        let turn = (((held.turn + fingerTurn(pair) - held.angle) % 360) + 540) % 360 - 180;
        if (Math.abs(turn) < 4) turn = 0;
        patchSticker(held.what, { size: Math.min(STICKER_MAX, Math.max(STICKER_MIN, size)), turn }, "sticker-size");
      }
      return;
    }
    // Clicks into the middle, so centered text is easy.
    const snap = (value: number) => (Math.abs(value - 0.5) < 0.02 ? 0.5 : value);
    const keep = (value: number) => Math.min(0.96, Math.max(0.04, value));
    const next = { x: snap(keep(spot.x + held.dx)), y: snap(keep(spot.y + held.dy)) };
    if (held.what === "text") patchText(next, "text-drag");
    else patchSticker(held.what, next, "sticker-drag");
    setHolding(overTrash(spot) ? "trash" : "text");
  }

  function releaseCanvas(event: React.PointerEvent<HTMLCanvasElement>, tapped: boolean) {
    if (dragFrame.current) {
      window.cancelAnimationFrame(dragFrame.current);
      moveGrip();
    }
    fingers.current.delete(event.pointerId);
    compareRef.current = false;
    setHolding("");
    const held = grip.current;
    if (held) {
      if (fingers.current.size === 0) grip.current = null;
      if (tapped && held.mode === "move" && held.moved && overTrash(canvasSpot(event))) {
        if (held.what === "text") setText(PLAIN_TEXT);
        else dropSticker(held.what);
      } else if (!held.moved && tapped) openLayer(held.what);
      return;
    }
    const from = swipe.current;
    swipe.current = null;
    const spot = canvasSpot(event);
    if (from && tapped && phase === "edit" && !busy && tool !== "post") {
      const across = spot.x - from.x;
      if (Math.abs(across) > 0.15 && Math.abs(across) > Math.abs(spot.y - from.y) * 1.2) {
        const at = LOOKS.findIndex((item) => item.id === lookId);
        pickLook(LOOKS[(at + (across < 0 ? 1 : -1) + LOOKS.length) % LOOKS.length].id);
        window.clearTimeout(press.current);
        press.current = 0;
        return;
      }
    }
    if (tapped && press.current && phase === "edit" && !busy) setPreviewOn((on) => !on);
    window.clearTimeout(press.current);
    press.current = 0;
  }

  /** Makes the finished video. Saving and then posting the same edit only makes it once. */
  async function makeClip() {
    const parts = takes.map((take) => ({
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
    }));
    const recipe = {
      takes: parts,
      look,
      intensity,
      lookSpan,
      text: { ...text, ...textSpan },
      stickers: placedStickers,
      tapes,
      reverse,
      freeze,
      ramp,
      songUrl: songUrl && songOn ? songUrl : undefined,
      songStart: songStart + songSpot(takes, 0, tied),
      mute: songOnly,
      mark: `@${me.username}`,
    };
    const key = JSON.stringify(recipe);
    if (baked.current?.key === key) return baked.current.file;
    setPreviewOn(false);
    // Making the clip needs everything the phone has.
    stopCam();
    pumpStop.current();
    pumpStop.current = () => undefined;
    takeRef.current?.pause();
    nextRef.current?.pause();
    songRef.current?.pause();
    try {
      const file = await bakeClip({ ...recipe, onProgress: (ratio) => setProgress(Math.round(ratio * 100)) });
      baked.current = { key, file };
      return file;
    } finally {
      setPreviewEpoch((n) => n + 1);
    }
  }

  function begin(next: "post" | "save") {
    unlockAudio();
    setJob(next);
    setProgress(0);
    setError("");
  }

  async function save() {
    if (!takes.length || busy) return;
    begin("save");
    try {
      setReady(await makeClip());
    } catch {
      setError("Couldn't make the video. Try again.");
    }
    setJob("");
  }

  async function post() {
    if (!takes.length || busy) return;
    begin("post");
    let file: File;
    try {
      file = await makeClip();
    } catch {
      setError("Couldn't make the video. Try posting again.");
      setJob("");
      return;
    }
    try {
      const [clipUrl, coverUrl] = await Promise.all([uploadMedia(file, "video"), uploadCover(file, Math.min(1, clipLength / 3))]);
      const res = await fetch("/api/posts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          body: caption.trim() || "clip",
          kind: "triller",
          clipUrl,
          coverUrl,
          startSecond: 0,
          clipSeconds: Math.max(1, Math.ceil(clipLength)),
          song: songName,
          beatId: songUrl && songOn ? ([...songs, ...beats].find((item) => (item.fileUrl || item.previewUrl) === songUrl)?.id ?? "") : "",
        }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error ?? "Could not post.");
      if (draftId) await deleteDraft(draftId).catch(() => undefined);
      stampWord("posted");
      router.push("/clips");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not post.");
      setJob("");
    }
  }

  function coverPicture() {
    const from = canvasRef.current;
    const to = document.createElement("canvas");
    to.width = 135;
    to.height = 240;
    if (from && phase === "edit") to.getContext("2d")?.drawImage(from, 0, 0, to.width, to.height);
    return to.toDataURL("image/jpeg", 0.7);
  }

  async function keepDraft(leave: boolean) {
    if (busy || keeping.current || !takes.length) return;
    keeping.current = true;
    const draft = {
      id: draftId || crypto.randomUUID(),
      userId: me.id,
      savedAt: Date.now(),
      cover: phase === "edit" ? coverPicture() : (drafts.find((item) => item.id === draftId)?.cover ?? ""),
      seconds: clipLength,
      mode: mode ?? ("social" as const),
      max,
      shots: shots.map(({ id, file, duration, speed: pace, mirror, zooms, from, lead }) => ({ id, file, duration, speed: pace, mirror, zooms, from, lead })),
      cuts: takes.map((item) => {
        const { file: _file, url: _url, fx: _fx, ...rest } = item;
        return rest;
      }),
      mixed,
      effects,
      text,
      stickers,
      look: lookSet,
      song: { url: songUrl, name: songName, start: songStart, bpm: songBpm, on: songOn },
      reverse,
      freeze,
      ramp,
      caption,
    };
    try {
      const art = new Map<string, Blob>();
      for (const item of stickers) {
        const file = await ownArtFile(item.art);
        if (file) art.set(item.art, file);
      }
      await saveDraft(draft, art, keptSong(songUrl));
    } catch (problem) {
      setLeaving(false);
      setError(draftProblem(problem));
      return;
    } finally {
      keeping.current = false;
    }
    setError("");
    if (leave) leaveClip();
    else setDraftId(draft.id);
    say(leave ? "draft saved" : "draft saved. it's under + then drafts");
  }

  function say(words: string) {
    setNote(words);
    window.clearTimeout(noteTimer.current);
    noteTimer.current = window.setTimeout(() => setNote(""), 3000);
  }

  async function openDraft(draft: Draft) {
    const footage = await draftShots(draft).catch(() => []);
    const opened = footage.map((shot) => {
      const url = URL.createObjectURL(shot.file);
      takeUrls.current.add(url);
      return { ...shot, url };
    });
    const parts = draft.cuts.flatMap((cut): Take[] => {
      const shot = opened.find((item) => item.id === cut.shotId);
      return shot ? [{ ...cut, file: shot.file, url: shot.url, fx: [] }] : [];
    });
    if (!parts.length) {
      setError("That draft can't be opened.");
      return;
    }
    const kept: Sticker[] = [];
    for (const item of draft.stickers ?? []) {
      if (isOwnArt(item.art) && !ownArtFile(item.art)) {
        const file = await draftArt(draft.id, item.art).catch(() => null);
        if (!file || !(await addOwnArt(file, item.art).catch(() => null))) continue;
      }
      kept.push(item);
    }
    // A song off this phone is kept with the draft. Its old link doesn't work anymore.
    const own = await draftSong(draft.id).catch(() => null);
    const songLink = own ? keepSong(own) : draft.song.url.startsWith("blob:") ? "" : draft.song.url;
    setStickers(kept);
    setMode(draft.mode);
    setMax(draft.max);
    setShots(opened);
    setTakes(parts);
    setMixed(draft.mixed);
    setEffects(draft.effects);
    setText(draft.text);
    setLookSet(draft.look);
    setSongUrl(songLink);
    setSongName(draft.song.name);
    setSongStart(draft.song.start);
    setSongBpm(draft.song.bpm);
    setSongOn(draft.song.on);
    setReverse(draft.reverse);
    setFreeze(draft.freeze);
    setRamp(draft.ramp);
    setCaption(draft.caption);
    setDraftId(draft.id);
    setActiveTake(0);
    setPreviewOn(true);
    setPhase("edit");
  }

  async function dropDraft(id: string, card: HTMLElement | null) {
    if (!window.confirm("Delete this draft?")) return;
    rip(card, false);
    await deleteDraft(id).catch(() => undefined);
    setDrafts((list) => list.filter((item) => item.id !== id));
  }

  /** Back to the first screen with nothing left over from this clip. */
  function leaveClip() {
    stopRec();
    stopCam();
    startOver();
    holdSong(songRef.current);
    hushSongs();
    setMode(null);
    setSongUrl("");
    setSongName("");
    setSongStart(0);
    setSongBpm(0);
    setSongOn(true);
    setLookSet(PLAIN_LOOK);
    setReverse(false);
    setFreeze(false);
    setRamp(false);
    setSpeed(1);
    setCaption("");
    setDraftId("");
    setError("");
    setLeaving(false);
    baked.current = null;
    setPhase("pick");
  }

  textRef.current = { ...text, ...textSpan };
  const timelineParts = takes.map((item) => ({
    id: item.id,
    url: item.url,
    mirror: item.mirror,
    duration: item.duration,
    start: item.start,
    span: takeSpan(item),
    speed: item.speed,
    label: shots.length > 1 ? String(shots.findIndex((shot) => shot.id === item.shotId) + 1) : "",
  }));
  const live = phase === "live" || phase === "count" || phase === "rec";
  const take = takes[activeTake];
  const where: CutPlace = takes.length > 1 ? place : place === "end" ? "end" : "start";
  const cutTake = takes[cutAt(where)];
  const cutStyle = where === "start" ? cutTake?.inStyle : cutTake?.outStyle;
  const cutLen = (where === "start" ? cutTake?.inLen : cutTake?.outLen) ?? 0;
  const cutDir = where === "start" ? cutTake?.inDir : cutTake?.outDir;
  const effect = effects.find((item) => item.id === fxPick);
  const shown = shots.find((shot) => shot.id === shotPick);
  const layers: Layer[] = [
    ...(text.body.trim() ? [{ id: "text", name: text.body.trim(), color: "#ffd60a", from: textSpan.from, to: textSpan.to ?? clipLength }] : []),
    ...stickers.map((item) => {
      const at = fitSpan(item.from, item.to, clipLength);
      return { id: item.id, name: item.name, color: item.color, from: at.from, to: at.to ?? clipLength };
    }),
    ...effects.map((item) => {
      const at = fitSpan(item.from, item.to, clipLength);
      return { id: item.id, name: FX_LABEL[item.key], color: item.color, from: at.from, to: at.to ?? clipLength };
    }),
    ...(lookId !== "none" ? [{ id: "look", name: `${look.label} filter`, color: "#0a84ff", from: lookSpan.from, to: lookSpan.to ?? clipLength }] : []),
    ...(songUrl && songOn ? [{ id: "song", name: `♪ ${songName || "song"}`, color: "#8a8a8a", from: 0, to: clipLength, still: true }] : []),
  ];
  const picked = tool === "text" ? "text" : tool === "filters" ? "look" : tool === "stickers" ? (stickerPick ?? "") : tool === "effects" && fxTab === "effects" ? (fxPick ?? "") : "";
  const cutting = tool === "effects" && fxTab === "transitions";
  const tray = (
    <ClipTimeline
      parts={timelineParts}
      active={activeTake}
      playing={playingTake}
      videoRef={takeRef}
      timeRef={tool ? clipTime : undefined}
      onJump={jumpTake}
      onMove={tied || tool !== "cut" ? undefined : moveTake}
      onTrim={tool === "cut" ? onTrim : undefined}
      layers={layers}
      picked={picked}
      onLayer={openLayer}
      onSpan={moveLayer}
      onSeek={jumpClip}
      cuts={
        tool === "cut"
          ? []
          : takes.slice(1).flatMap((item, index) => {
              const on = joinStyle(takes[index].outStyle, item.inStyle) !== "cut";
              return on || cutting ? [{ index, on, active: cutting && (where === "all" || (where === "this" && cutAt("this") === index)) }] : [];
            })
      }
      onCut={(index) => {
        setTool("effects");
        setFxTab("transitions");
        setPlace("this");
        jumpTake(index, Math.max(takes[index].start, takes[index].start + takeSpan(takes[index]) - 1));
      }}
    />
  );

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

  const toast = note ? (
    <p className="studio-note" role="status">
      {note}
    </p>
  ) : null;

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
          <Wordmark height={32} />
          <span className="studio-icon ghost" aria-hidden />
        </div>
        <div className="studio-pick-body">
          <h1>make a clip</h1>
          <p className="studio-pick-lead">film a take, or bring one in from your camera roll.</p>
          <h2 className="studio-drafts-title">drafts</h2>
          {drafts.length > 0 ? (
            <div className="studio-drafts">
              {drafts.map((draft) => (
                <div key={draft.id} className="studio-draft">
                  <button type="button" onClick={() => void openDraft(draft)} aria-label={`Open draft, ${clock(draft.seconds)}`}>
                    {draft.cover ? <img src={draft.cover} alt="" /> : null}
                    <b>{clock(draft.seconds)}</b>
                  </button>
                  <button type="button" className="studio-draft-x" onClick={(event) => void dropDraft(draft.id, event.currentTarget.closest("div"))} aria-label="Delete draft">
                    <X size={14} />
                  </button>
                  <span>{timeAgo(new Date(draft.savedAt).toISOString())}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="studio-no-drafts">nothing saved yet. hit draft while you&apos;re editing and it waits here.</p>
          )}
          <h2 className="studio-drafts-title">start new</h2>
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
              pick a song and film a few takes. they get cut together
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
        {toast}
        {songsOpen && (
          <SongSheet
            songs={songs}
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
            onPick={(url, name, bpm, start = 0) => {
              if (url !== songUrl) setSongStart(start);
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
              // Without a song there's nothing to line takes up with, so they play one after another.
              if (!songUrl) setMode("social");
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
      className={`studio-shell ${phase === "edit" ? "editing" : ""} ${tool ? "tooling" : ""}`}
      style={{ ["--lanes" as string]: layers.length }}
      onPointerDown={() => {
        unlockAudio();
        const song = songRef.current;
        const next = nextShot();
        const end = phase === "live" ? next.from + next.lead + next.length : songStart + songSpot(takesRef.current, takesRef.current.length, tied);
        const shouldHear =
          Boolean(songUrl && songOnRef.current && song?.paused && song.currentTime < end - 0.05) &&
          (phase === "live" || ((phase === "edit") && previewOn && !freeze));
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
        className={live && lookId === "none" && !phoneCam ? "studio-video" : "studio-camera-off"}
        style={{ transform: `scale(${(facing === "user" ? -1 : 1) * (hardwareZoom ? 1 : zoom)}, ${hardwareZoom ? 1 : zoom})` }}
        playsInline
        muted
        autoPlay
      />
      {take && !live ? (
        <>
          <video ref={takeRef} className="studio-video-src" playsInline muted />
          <video ref={nextRef} className="studio-video-src" playsInline muted />
        </>
      ) : null}
      {live || take ? (
        <canvas
          ref={canvasRef}
          className="studio-video"
          style={live && (phoneCam || lookId === "none") ? { visibility: "hidden" } : undefined}
          onPointerDown={pressCanvas}
          onPointerMove={dragCanvas}
          onPointerUp={(event) => releaseCanvas(event, true)}
          onPointerCancel={(event) => releaseCanvas(event, false)}
        />
      ) : null}
      <canvas ref={veilRef} className="studio-veil" aria-hidden />
      <div className="studio-top">
        <button type="button" className="studio-icon" onClick={closeStudio} aria-label="Close">
          <X size={22} />
        </button>
        {picking && tool !== "post" && (canUndo || canRedo) ? (
          <>
            <button type="button" className="studio-icon" disabled={!canUndo} onClick={undoEdit} aria-label="undo">
              <Undo2 size={20} />
            </button>
            <button type="button" className="studio-icon" disabled={!canRedo} onClick={redoEdit} aria-label="redo">
              <Redo2 size={20} />
            </button>
          </>
        ) : null}
        <span className="studio-gap" />
        {live && phase !== "rec" && shots.length === 0 ? (
          <div className="seg clip-len" role="tablist" aria-label="Clip length">
            <button type="button" className={max === 15 ? "on on-yellow" : ""} onClick={() => setMax(15)}>
              <span>15s</span>
            </button>
            <button type="button" className={max === 30 ? "on on-yellow" : ""} onClick={() => setMax(30)}>
              <span>30s</span>
            </button>
          </div>
        ) : null}
        {phase === "live" && shots.length > 0 ? (
          <button type="button" className="btn btn-ghost studio-next" onClick={() => setPhase("edit")}>
            <span>done filming</span>
          </button>
        ) : null}
        {picking && tool !== "post" ? (
          <button type="button" className="btn btn-ghost studio-next" onClick={() => void keepDraft(false)}>
            <span>draft</span>
          </button>
        ) : null}
        {picking && tool !== "post" ? (
          <button type="button" className="btn btn-yellow studio-next" onClick={() => setTool("post")}>
            next
          </button>
        ) : null}
      </div>
      {live && phase !== "rec" && (
        <div className="studio-tools studio-rail">
          <button type="button" className="studio-tool" onClick={() => setFacing((v) => (v === "user" ? "environment" : "user"))}>
            <SwitchCamera size={24} />
            <span>flip</span>
          </button>
          <button
            type="button"
            className={`studio-tool ${speed !== 1 ? "on" : ""}`}
            onClick={() => setSpeed(speed === 1 ? 2 : speed === 2 ? 0.5 : 1)}
          >
            <Gauge size={24} />
            <span>{speed === 1 ? "normal" : speed === 2 ? "fast" : "slow-mo"}</span>
          </button>
          <button type="button" className={`studio-tool ${lookId !== "none" ? "on" : ""}`} onClick={() => setLooksOpen((v) => !v)}>
            <Palette size={24} />
            <span>filters</span>
          </button>
          <button type="button" className={`studio-tool ${timerOn ? "on" : ""}`} onClick={() => setTimerOn((v) => !v)}>
            <Timer size={24} />
            <span>{timerOn ? "3s" : "off"}</span>
          </button>
          {facing === "environment" ? (
            <button type="button" className={`studio-tool ${flash ? "on" : ""}`} onClick={() => void toggleFlash()}>
              <Zap size={24} />
              <span>flash</span>
            </button>
          ) : null}
        </div>
      )}
      {live && !looksOpen && (
        <button
          type="button"
          className="studio-zoom-chip"
          aria-label="Zoom"
          onClick={() => {
            const least = hardwareZoom ? zoomRange(camRef.current).min : 1;
            void applyZoom(zoom > least * 1.5 ? least : least * 2);
          }}
        >
          {zoom.toFixed(1).replace(".0", "")}x
        </button>
      )}
      {live && songUrl ? (
        <div className="studio-song-meter" aria-hidden>
          <i ref={songMeter} />
        </div>
      ) : null}
      {live ? <p className="studio-take-count">take {shots.length + 1}</p> : null}
      {phase === "live" && tied && cuts.length > 0 && room >= 1 ? (
        <div className="seg studio-from" role="tablist" aria-label="Where to film from">
          <button type="button" className={again ? "" : "on on-yellow"} onClick={() => setAgain(false)}>
            <span>keep going</span>
          </button>
          <button type="button" className={again ? "on on-yellow" : ""} onClick={() => setAgain(true)}>
            <span>from the top</span>
          </button>
        </div>
      ) : null}
      {phase === "count" || (phase === "rec" && count > 0) ? <p className="studio-count">{count}</p> : null}
      {phase === "rec" && (
        <p ref={timerLabel} className="studio-timer">
          {clock(tied ? max - room : 0)} / {clock(max)}
        </p>
      )}
      {picking && !tool ? (
        <>
          {!previewOn && !holding ? (
            <span className="studio-big-play" aria-hidden>
              <Play size={64} fill="currentColor" />
            </span>
          ) : null}
          {holding ? null : (
            <div className="studio-tools studio-rail">
              <button type="button" className="studio-tool" onClick={() => setTool("cut")}>
                <Scissors size={24} />
                <span>trim</span>
              </button>
              <button type="button" className={`studio-tool ${text.body.trim() ? "on" : ""}`} onClick={() => setTool("text")}>
                <Type size={24} />
                <span>text</span>
              </button>
              <button type="button" className={`studio-tool ${stickers.length ? "on" : ""}`} onClick={() => setTool("stickers")}>
                <StickerIcon size={24} />
                <span>stickers</span>
              </button>
              <button type="button" className={`studio-tool ${lookId !== "none" ? "on" : ""}`} onClick={() => setTool("filters")}>
                <Palette size={24} />
                <span>filters</span>
              </button>
              <button type="button" className={`studio-tool ${effects.length ? "on" : ""}`} onClick={() => setTool("effects")}>
                <Sparkles size={24} />
                <span>effects</span>
              </button>
              <button type="button" className={`studio-tool ${songUrl && songOn ? "on" : ""}`} onClick={() => setSongsOpen(true)}>
                <Music2 size={24} />
                <span>song</span>
              </button>
            </div>
          )}
          <div className="studio-dock">{tray}</div>
          <div className="studio-takes-bar">
            {shots.map((shot, index) => (
              <button
                type="button"
                key={shot.id}
                className={`studio-shot ${takes[playingTake]?.shotId === shot.id ? "on" : ""}`}
                aria-label={`Take ${index + 1}`}
                onClick={() => {
                  setShotPick(shot.id);
                  setTool("take");
                }}
              >
                <Filmstrip url={shot.url} duration={shot.duration} mirror={shot.mirror} />
                <b>{index + 1}</b>
              </button>
            ))}
            <button type="button" className="studio-shot add" onClick={anotherTake}>
              <Plus size={20} />
              <span>film more</span>
            </button>
            {shots.length === 1 ? (
              <p className="studio-shot-hint">
                {tied && room < 1 ? "film another take and they get cut together to the song" : songUrl ? "film more and the song picks up where you stopped" : "film more and it gets added on the end"}
              </p>
            ) : null}
          </div>
        </>
      ) : null}
      {picking && lookLabel ? <span className="studio-look-label">{lookLabel}</span> : null}
      {holding ? (
        <span className={`studio-trash ${holding === "trash" ? "hot" : ""}`} aria-hidden>
          <Trash2 size={22} />
        </span>
      ) : null}
      {picking && take && tool ? (
        <div className={`studio-edit ${tool === "post" ? "studio-finish" : ""}`}>
          <div className="studio-sheet-title">
            <b>{tool === "post" ? "post it" : tool === "cut" ? "trim" : tool === "take" ? `take ${shots.findIndex((shot) => shot === shown) + 1}` : tool}</b>
            {tool === "post" || tool === "take" ? null : (
              <span className="studio-play">
                <button
                  type="button"
                  className="studio-icon"
                  onClick={() => setPreviewOn((on) => !on)}
                  aria-label={previewOn ? "Pause preview" : "Play preview"}
                >
                  {previewOn ? <Pause size={18} /> : <Play size={18} />}
                </button>
                <span ref={clipTime} className="studio-clip-time" />
              </span>
            )}
            {tool === "post" ? null : (
              <button type="button" className="studio-done" onClick={() => setTool(null)}>
                <span>done</span>
              </button>
            )}
          </div>
          {tool === "post" || tool === "take" ? null : <div className="studio-tray-hold">{tray}</div>}
          {tool === "cut" ? (
            <>
              {tied && shots.length > 1 ? (
                <>
                  <p className="muted text-xs">pick the take this part shows</p>
                  <div className="studio-swap">
                    {shots.map((shot, index) => (
                      <button
                        type="button"
                        key={shot.id}
                        className={`studio-shot small ${take.shotId === shot.id ? "on" : ""}`}
                        aria-label={`Show take ${index + 1}`}
                        onClick={() => showShot(shot)}
                      >
                        <Filmstrip url={shot.url} duration={shot.duration} mirror={shot.mirror} />
                        <b>{index + 1}</b>
                      </button>
                    ))}
                  </div>
                </>
              ) : null}
              <div className="studio-actions">
                <button type="button" onClick={splitTake}>
                  <SplitSquareHorizontal size={20} />
                  <span>split</span>
                </button>
                {tied ? null : (
                  <button type="button" onClick={copyTake}>
                    <Copy size={20} />
                    <span>copy</span>
                  </button>
                )}
                <button type="button" disabled={takes.length < 2} onClick={dropPart}>
                  <Trash2 size={20} />
                  <span>delete</span>
                </button>
              </div>
              {tied ? null : (
                <div className="studio-speed" role="group" aria-label="Part speed">
                  {([0.5, 0.75, 1, 1.5, 2] as Speed[]).map((value) => (
                    <button type="button" key={value} className={take.speed === value ? "on" : ""} onClick={() => setPartSpeed(value)}>
                      <span>{value}x</span>
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : null}
          {tool === "take" && shown ? (
            <>
              <p className="muted text-sm">
                {tied && !mixed ? "you changed the cuts yourself, so new takes don't get mixed in on their own." : "what do you want to do with this take?"}
              </p>
              <div className="studio-actions">
                {tied && shots.length > 1 ? (
                  <button type="button" onClick={() => keepOnly(shown)}>
                    <Check size={20} />
                    <span>use only this</span>
                  </button>
                ) : null}
                {tied && shots.length > 1 && !mixed ? (
                  <button type="button" onClick={() => void mixAgain()}>
                    <Scissors size={20} />
                    <span>cut all together</span>
                  </button>
                ) : null}
                <button type="button" onClick={() => void dropShot(shown.id)}>
                  <Trash2 size={20} />
                  <span>delete take</span>
                </button>
              </div>
            </>
          ) : null}
          {tool === "filters" ? (
            <div className="studio-tray studio-looks">
              <EffectTray grid video={takeRef} mirror={take.mirror} lookId={lookId} intensity={intensity} onLook={setLookId} onIntensity={setIntensity} />
            </div>
          ) : null}
          {tool === "effects" ? (
            <>
              <div className="seg">
                {(["effects", "transitions"] as const).map((tab) => (
                  <button type="button" key={tab} className={fxTab === tab ? "on on-yellow" : ""} onClick={() => setFxTab(tab)}>
                    <span>{tab}</span>
                  </button>
                ))}
              </div>
              {fxTab === "effects" ? (
                <>
                  {effect ? (
                    <div className="studio-fx-row">
                      <label className="studio-fx-amount">
                        <span>{FX_LABEL[effect.key]}</span>
                        <input
                          type="range"
                          min={0.15}
                          max={1}
                          step={0.05}
                          value={effect.amount}
                          onChange={(event) => patchEffect({ amount: Number(event.target.value) }, "amount")}
                          aria-label="Effect strength"
                        />
                      </label>
                      <button
                        type="button"
                        className={effect.from === 0 && effect.to === null ? "on" : ""}
                        onClick={() => patchEffect({ from: 0, to: null }, "")}
                      >
                        <span>whole clip</span>
                      </button>
                      <button type="button" aria-label="Remove effect" onClick={dropEffect}>
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ) : (
                    <p className="muted text-xs">tap an effect and it goes in where the white line is</p>
                  )}
                  <div className="fx-kinds" role="group" aria-label="Kinds of effects">
                    {["all", ...FX_KINDS.map((kind) => kind.name), ...(tied ? [] : ["speed"])].map((name) => (
                      <button type="button" key={name} aria-pressed={fxKind === name} className={fxKind === name ? "on" : ""} onClick={() => setFxKind(name)}>
                        <span>{name}</span>
                      </button>
                    ))}
                  </div>
                  <div className="studio-fx-grid">
                    {FX_KINDS.filter((kind) => fxKind === "all" || kind.name === fxKind)
                      .flatMap((kind) => kind.keys)
                      .map((key) => (
                        <button
                          type="button"
                          key={key}
                          className={`fx-pad fx-${key} ${effects.some((item) => item.key === key) ? "on" : ""}`}
                          onClick={() => tapEffect(key)}
                        >
                          <FxIcon of={key} />
                          <span>{FX_LABEL[key]}</span>
                        </button>
                      ))}
                    {tied || (fxKind !== "all" && fxKind !== "speed") ? null : (
                      <>
                        <button type="button" className={`fx-pad fx-ramp ${ramp ? "on" : ""}`} onClick={() => setRamp((v) => !v)}>
                          <FxIcon of="ramp" />
                          <span>speed ramp</span>
                        </button>
                        <button type="button" className={`fx-pad fx-reverse ${reverse ? "on" : ""}`} onClick={() => setReverse((v) => !v)}>
                          <FxIcon of="reverse" />
                          <span>reverse</span>
                        </button>
                        <button type="button" className={`fx-pad fx-freeze ${freeze ? "on" : ""}`} onClick={() => setFreeze((v) => !v)}>
                          <FxIcon of="freeze" />
                          <span>freeze frame</span>
                        </button>
                      </>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className="studio-dir-row" role="group" aria-label="Which cut">
                    {(
                      [
                        ["all", "every cut"],
                        ["this", "one cut"],
                        ["start", "start"],
                        ["end", "end"],
                      ] as const
                    )
                      .filter(([id]) => takes.length > 1 || id === "start" || id === "end")
                      .map(([id, label]) => (
                        <button type="button" key={id} className={where === id ? "on" : ""} onClick={() => setPlace(id)}>
                          <span>{label}</span>
                        </button>
                      ))}
                  </div>
                  <div className="studio-trans-grid">
                    {TRANSITIONS.map((item) => (
                      <button
                        type="button"
                        key={item.id}
                        className={`trans-pad trans-${item.id} ${cutStyle === item.id ? "on" : ""}`}
                        onClick={() => setTransition({ style: item.id })}
                      >
                        <CutIcon of={item.id} />
                        <span>{where === "start" || where === "end" ? (item.id === "cut" ? "none" : item.label) : item.label}</span>
                      </button>
                    ))}
                  </div>
                  {cutStyle && cutStyle !== "cut" ? (
                    <label className="studio-fx-amount">
                      <span>length</span>
                      <input
                        type="range"
                        min={TRANSITION_MIN}
                        max={TRANSITION_MAX}
                        step={0.05}
                        value={cutLen}
                        onChange={(event) => setTransition({ len: Number(event.target.value) }, "cut-length")}
                        aria-label="Cut length"
                      />
                    </label>
                  ) : null}
                  {cutStyle && directedCut(cutStyle) ? (
                    <div className="studio-dir-row" role="group" aria-label="Cut direction">
                      {TRANSITION_DIRS.map((item) => (
                        <button type="button" key={item.id} className={cutDir === item.id ? "on" : ""} onClick={() => setTransition({ dir: item.id })}>
                          <span>{item.label}</span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </>
              )}
            </>
          ) : null}
          {tool === "text" ? (
            <div className="studio-text-edit">
              <input
                value={text.body}
                maxLength={40}
                autoFocus={!text.body}
                onChange={(event) => patchText({ body: event.target.value }, "text-body")}
                placeholder="type here, then drag it on the video"
                aria-label="Text on the clip"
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
              {text.body.trim() ? (
                <>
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
                </>
              ) : null}
            </div>
          ) : null}
          {tool === "stickers" ? (
            <StickerTray
              picked={stickers.find((item) => item.id === stickerPick)}
              onPicture={(file) => void addPicture(file)}
              onArt={addSticker}
              onChange={(partial, tag) => stickerPick && patchSticker(stickerPick, partial, tag)}
              onDrop={() => stickerPick && dropSticker(stickerPick)}
            />
          ) : null}
          {tool === "post" ? (
            <>
              <textarea
                value={caption}
                maxLength={200}
                rows={3}
                placeholder="caption this"
                aria-label="Caption"
                disabled={busy}
                onChange={(event) => setCaption(event.target.value)}
              />
              {songName && songUrl && songOn ? (
                <p className="muted text-sm">
                  <Music2 size={13} className="inline" /> {songName}
                </p>
              ) : null}
              <div className="studio-actions">
                <button type="button" disabled={busy} onClick={() => void save()}>
                  <Download size={20} />
                  <span>save video</span>
                </button>
                <button type="button" disabled={busy} onClick={() => void keepDraft(false)}>
                  <Bookmark size={20} />
                  <span>save draft</span>
                </button>
              </div>
              <ErrorNote>{error}</ErrorNote>
              <div className="studio-take-actions">
                <button type="button" disabled={busy} className="btn btn-ghost" onClick={() => setTool(null)}>
                  <span>back to editing</span>
                </button>
                <button type="button" disabled={busy} className="btn btn-yellow" onClick={() => void post()}>
                  {job !== "post" ? "post clip" : progress < 100 ? `making clip ${progress}%` : "posting…"}
                </button>
              </div>
            </>
          ) : null}
        </div>
      ) : null}
      {live && phase !== "rec" && looksOpen && (
        <div className="studio-looks live">
          <EffectTray video={liveRef} peek={phoneCam ? phoneCamera.peek : undefined} mirror={facing === "user"} lookId={lookId} intensity={intensity} onLook={setLookId} onIntensity={setIntensity} />
        </div>
      )}
      {live && (
        <div className="studio-bottom">
          <div className="studio-song-stack">
            {phase === "rec" ? null : (
              <button
                type="button"
                className={`studio-song ${songUrl && songOn ? "on" : ""}`}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={() => setSongsOpen(true)}
              >
                {songUrl && !songOn ? <VolumeX size={18} /> : <Music2 size={18} />}
                <span className="truncate">{songUrl ? songName || "song" : "add song"}</span>
              </button>
            )}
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
          <label className="studio-roll" style={phase === "rec" ? { visibility: "hidden" } : undefined}>
            <Camera size={18} />
            <span>roll</span>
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
      {songsOpen && (live || phase === "edit") && (
        <SongSheet
          songs={songs}
          beats={withSong}
          songUrl={songUrl}
          songName={songName}
          songStart={songStart}
          songDur={songDur}
          max={max}
          onClose={() => setSongsOpen(false)}
          onPick={(url, name, bpm, start = 0) => {
            if (url !== songUrl) setSongStart(start);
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
          onMax={shots.length ? undefined : setMax}
        />
      )}
      {job === "save" || ready ? (
        <SaveSheet video={ready} progress={progress} onClose={ready ? () => setReady(null) : undefined} />
      ) : null}
      {toast}
      {leaving ? (
        <div className="studio-sheet studio-leave" role="dialog" aria-label="Leave this clip">
          <p>
            <b>save this for later?</b>
          </p>
          <p className="muted text-sm">drafts stay on this phone until you post or delete them.</p>
          <button type="button" className="btn btn-yellow btn-wide" onClick={() => void keepDraft(true)}>
            save draft
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-wide"
            onClick={() => {
              leaveClip();
              router.push("/clips");
            }}
          >
            <span>{draftId ? "leave without saving changes" : "delete it"}</span>
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-wide"
            onClick={() => {
              setLeaving(false);
              setPreviewOn(true);
            }}
          >
            <span>keep editing</span>
          </button>
        </div>
      ) : null}
      {camError && phase === "live" && (
        <div className="studio-msg">
          <p>{camError}</p>
          <button type="button" className="btn btn-yellow mt-3" onClick={() => void startCam()}>
            retry
          </button>
        </div>
      )}
      {!(tool === "post" && phase === "edit") && (
        <div className="studio-err">
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}
    </div>
  );
}

function SongSheet({
  songs,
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
  songs: Listing[];
  beats: Listing[];
  songUrl: string;
  songName: string;
  songStart: number;
  songDur: number;
  max: MaxLen;
  onClose: () => void;
  onPick: (url: string, name: string, bpm?: number | null, start?: number) => void;
  onClear: () => void;
  onSongMeta: (n: number) => void;
  onSongStart: (n: number) => void;
  /** Left out once something is filmed, because the takes already have a length. */
  onMax?: (n: MaxLen) => void;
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
    const unlock = (event: Event) => {
      if (audio.paused && !(event.target as Element).closest?.(".song-part")) void playPreview(audio);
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
          <span>done</span>
        </button>
      </div>
      <SongPicks name="your songs" items={songs} songUrl={songUrl} onPick={onPick} />
      <FileDrop
        kind="audio"
        label="use a file"
        hint="it only goes in this clip. the song doesn't get posted"
        keep={async (file) => {
          if (file.size > LIMITS.audio) throw new Error(`That's over ${LIMITS.audio / 1024 / 1024}mb.`);
          const typed = file.type ? file : new File([file], file.name, { type: guessType(file.name), lastModified: file.lastModified });
          const url = keepSong(typed);
          if (!(await decodeSong(url, typed))) throw new Error("That song won't play here. Try an mp3, wav or m4a.");
          return url;
        }}
        value={[...songs, ...beats].some((item) => (item.fileUrl || item.previewUrl) === songUrl) ? "" : songUrl}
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
          <SongPart url={songUrl} start={songStart} length={max} duration={songDur} audio={previewRef} onStart={onSongStart} />
          {onMax ? (
            <div className="seg clip-len mt-3">
              <button type="button" className={max === 15 ? "on on-yellow" : ""} onClick={() => onMax(15)}>
                <span>15s</span>
              </button>
              <button type="button" className={max === 30 ? "on on-yellow" : ""} onClick={() => onMax(30)}>
                <span>30s</span>
              </button>
            </div>
          ) : null}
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
            <span>no song</span>
          </button>
        </>
      ) : film ? (
        <button type="button" className="btn btn-ghost btn-wide mt-3" onClick={film}>
          <span>film without a song</span>
        </button>
      ) : null}
      <SongPicks name="beats" items={beats.slice(0, 16)} songUrl={songUrl} onPick={onPick} />
    </div>
  );
}

function SongPicks({ name, items, songUrl, onPick }: { name: string; items: Listing[]; songUrl: string; onPick: (url: string, name: string, bpm?: number | null, start?: number) => void }) {
  if (!items.length) return null;
  return (
    <div className="studio-picks">
      <p className="muted">{name}</p>
      <div className="studio-songs">
        {items.map((item) => {
          const url = item.fileUrl || item.previewUrl || "";
          return (
            <button type="button" key={item.id} className={songUrl === url ? "on" : ""} onClick={() => onPick(url, item.title, item.bpm, item.fileUrl ? item.previewStart : 0)}>
              <span>{item.title}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function EffectTray({
  lookId,
  intensity,
  onLook,
  onIntensity,
  video,
  mirror,
  peek,
  grid = false,
}: {
  video: React.RefObject<HTMLVideoElement | null>;
  mirror: boolean;
  lookId: LookId;
  intensity: number;
  onLook: (id: LookId) => void;
  onIntensity: (value: number) => void;
  peek?: () => Promise<HTMLImageElement | null>;
  grid?: boolean;
}) {
  return (
    <>
      <LookGrid className={grid ? "studio-looks-grid" : "studio-looks-row"} video={video} mirror={mirror} peek={peek}>
        {LOOKS.map((item) => (
          <button
            type="button"
            key={item.id}
            className={`fx-pad ${lookId === item.id ? "on" : ""}`}
            onClick={() => onLook(item.id)}
          >
            <canvas className="look-dot" data-look={item.id} aria-hidden />
            <span>{item.label}</span>
          </button>
        ))}
      </LookGrid>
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
