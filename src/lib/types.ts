export const ROLES = ["Artist", "Producer", "Fan", "Songwriter", "Engineer", "DJ"] as const;
export const ONBOARD_ROLES = ["Artist", "Producer", "Fan"] as const;
export const BEAT_MOODS = ["dark", "chill", "hype", "sad", "bounce", "dreamy", "hard"] as const;
export const BEAT_KEYS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B", "Cm", "C#m", "Dm", "D#m", "Em", "Fm", "F#m", "Gm", "G#m", "Am", "A#m", "Bm"] as const;
export type CreatorRole = (typeof ROLES)[number];

export const PAYOUT_METHODS = [
  { id: "cashapp", label: "Cash App" },
  { id: "paypal", label: "PayPal" },
  { id: "venmo", label: "Venmo" },
  { id: "zelle", label: "Zelle" },
  { id: "applecash", label: "Apple Cash" },
  { id: "other", label: "Other link / handle" },
  { id: "dm", label: "I'll handle it in DMs" },
] as const;
export type PayoutMethod = (typeof PAYOUT_METHODS)[number]["id"];

export const FEEDBACK_EMOJIS = ["🔥", "💯", "🧊", "🤯", "💛", "👀", "🛠️"] as const;

export const FEATURE_SIDES = [
  { id: "need", label: "I need" },
  { id: "offer", label: "I'm offering" },
] as const;
export type FeatureSide = (typeof FEATURE_SIDES)[number]["id"];

export const FEATURE_SLOTS = ["verse", "hook", "chorus", "bridge", "adlibs", "full feature"] as const;
export type FeatureSlot = (typeof FEATURE_SLOTS)[number];

export type Profile = {
  id: string;
  identitySub: string;
  stage: string;
  username: string;
  displayName: string;
  role: CreatorRole;
  bio: string;
  location: string;
  genres: string[];
  avatarHue: number;
  avatarUrl: string;
  bannerUrl: string;
  lat: number | null;
  lng: number | null;
  onboarded: boolean;
  payoutMethod: PayoutMethod;
  payoutHandle: string;
  instagram: string;
  tiktok: string;
  youtube: string;
  soundcloud: string;
  xUrl: string;
  createdAt: string;
  followers?: number;
  following?: number;
};

export type Post = {
  id: string;
  userId: string;
  body: string;
  kind: "talk" | "triller";
  clipUrl: string | null;
  startSecond: number;
  clipSeconds: number | null;
  song: string;
  /** The beat it was made on, when it was one from here. */
  beatId: string | null;
  /** What `beatId` is: somebody's beat, or the artist's own song. */
  beatKind: ListingKind | null;
  createdAt: string;
  likeCount: number;
  commentCount: number;
  liked: boolean;
  /** Saved for later by whoever is looking. */
  saved: boolean;
  /** A still picture of the clip. Older clips may not have one yet. */
  coverUrl: string;
  author: Profile;
  comments: Comment[];
};

export type Comment = {
  id: string;
  userId: string;
  body: string;
  createdAt: string;
  author: Profile;
};

export type ListingKind = "feature" | "beat" | "song";

export type Listing = {
  id: string;
  userId: string;
  kind: ListingKind;
  title: string;
  project: string;
  description: string;
  genre: string;
  priceCents: number | null;
  bpm: number | null;
  musicalKey: string | null;
  licenseType: string | null;
  mood: string;
  previewUrl: string | null;
  fileUrl: string | null;
  previewStart: number;
  /** How much of it plays. For a song that's all of it. */
  clipSeconds: number;
  /** Only songs have one. */
  coverUrl: string;
  /** The artist said people can keep a copy. Beats go by their price. */
  canDownload: boolean;
  availability: string;
  createdAt: string;
  author: Profile;
  inquired: boolean;
  requestId: string | null;
  requestStatus: InquiryStatus | null;
  /** True while this viewer only gets the short preview of a paid beat. */
  locked: boolean;
  /** Clips people made on this beat. */
  clipCount: number;
  /** People who downloaded it while it was free. */
  downloads: number;
  /** Saved for later by whoever is looking. */
  saved: boolean;
  comments: TimedComment[];
};

export const INQUIRY_STATUSES = ["new", "accepted", "paid", "delivered"] as const;
export type InquiryStatus = (typeof INQUIRY_STATUSES)[number];

/** The full beat is handed over once the seller says they've been paid. */
export function unlocks(status: InquiryStatus | null | undefined): boolean {
  return status === "paid" || status === "delivered";
}

export type MissingPreview = {
  id: string;
  fileUrl: string;
  previewStart: number;
  clipSeconds: number;
};

export type TimedComment = {
  id: string;
  userId: string;
  body: string;
  atSecond: number;
  createdAt: string;
  author: Profile;
};

export type FeedbackTrack = {
  id: string;
  userId: string;
  title: string;
  audioUrl: string;
  /** Another version of the same song, to vote between. Empty when there is only one. */
  secondUrl: string;
  /** Seconds each listener got through. Only the owner gets these. */
  heard: number[];
  startSecond: number;
  clipSeconds: number;
  prompt: string;
  createdAt: string;
  author: Profile;
  responseCount: number;
  reviewed: boolean;
  listening: boolean;
  reviews: FeedbackReview[];
  comments: TimedComment[];
};

export type FeedbackReview = {
  id: string;
  reviewerId: string;
  body: string;
  reaction: string | null;
  pick: "first" | "second" | null;
  createdAt: string;
  author: Profile;
};

export type Inquiry = {
  id: string;
  listingId: string;
  listingTitle: string;
  listingKind: ListingKind;
  free: boolean;
  status: InquiryStatus;
  createdAt: string;
  /** Which side of the deal the viewer is on. */
  side: "selling" | "buying";
  other: Profile;
  canDownload: boolean;
  unread: boolean;
  messages: InquiryMessage[];
};

export type Conversation = {
  id: string;
  person: Pick<Profile, "id" | "username" | "displayName" | "avatarHue" | "avatarUrl">;
  last: string;
  mine: boolean;
  createdAt: string;
  unread: number;
  muted: boolean;
};

export type ChatPerson = Conversation["person"];

export const CHAT_EMOJIS = ["❤️", "🔥", "💯", "😂", "💀", "👀"] as const;

export type MessageKind = "text" | "image" | "video" | "audio" | "voice" | "beat" | "clip";

/** A beat or clip somebody passed along. Only what the card in the chat needs. */
export type SharedItem = {
  kind: ListingKind | "clip";
  title: string;
  by: string;
  href: string;
  url: string | null;
  /** Second of the file to start from. */
  start: number;
  length: number;
  price: number | null;
};

export type DirectMessage = {
  id: string;
  mine: boolean;
  kind: MessageKind;
  body: string;
  createdAt: string;
  mediaUrl: string | null;
  seconds: number;
  /** How loud a voice note is along the way, one digit per bar. */
  peaks: string;
  reply: { mine: boolean; kind: MessageKind; body: string } | null;
  reactions: { emoji: string; mine: boolean }[];
  shared: SharedItem | null;
};

export type ChatView = {
  messages: DirectMessage[];
  /** There are older ones. */
  more: boolean;
  /** The last of my messages they have read. */
  seenId: string;
  typing: boolean;
};

export type InquiryMessage = {
  id: string;
  mine: boolean;
  body: string;
  createdAt: string;
};

export type Show = {
  id: string;
  userId: string;
  title: string;
  flyerUrl: string;
  city: string;
  venue: string;
  startsAt: string;
  lat: number | null;
  lng: number | null;
  createdAt: string;
  author: Profile;
  rsvpCount: number;
  going: boolean;
  miles: number | null;
};

export type ActivityItem = {
  id: string;
  kind: "follow" | "like" | "comment" | "collab" | "beat" | "rsvp" | "request" | "hop";
  text: string;
  href: string;
  createdAt: string;
  actor: Profile;
};

export type Viewer = {
  signedIn: boolean;
  simulated: boolean;
  name: string;
  needsSetup: boolean;
  isAdmin: boolean;
  /** Whether they can be emailed a way back in. */
  hasEmail: boolean;
  profile: Profile | null;
};

export type FeedbackCredit = {
  submissions: number;
  reviews: number;
  canSubmit: boolean;
};

/** The notifications you can turn off one by one. Messages and bookings always come through. */
export const NEWS_KINDS = [
  { id: "likes", label: "likes" },
  { id: "comments", label: "comments" },
  { id: "follows", label: "new followers" },
  { id: "feedback", label: "feedback on your song" },
  { id: "hops", label: "somebody hops on your beat" },
  { id: "downloads", label: "somebody downloads your beat" },
] as const;
export type NewsKind = (typeof NEWS_KINDS)[number]["id"];

export const REPORT_KINDS = ["post", "comment", "listing", "beat_note", "feedback", "track_note", "message", "person", "show"] as const;
export type ReportKind = (typeof REPORT_KINDS)[number];

export const REPORT_REASONS = ["stolen song or beat", "scam", "bullying or threats", "hate", "nudity", "spam", "something else"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export const CONTACT_TOPICS = ["that's my song, take it down", "something's broken", "my account or my info", "something else"] as const;
export type ContactTopic = (typeof CONTACT_TOPICS)[number];

export type AdminReport = {
  id: string;
  kind: ReportKind | "contact";
  owner: string | null;
  ownerDisabled: boolean;
  canDisable: boolean;
  /** What it said when it was reported. */
  snapshot: string;
  mediaUrl: string | null;
  link: string;
  contact: string;
  createdAt: string;
  said: { reason: string; note: string; by: string | null }[];
};
