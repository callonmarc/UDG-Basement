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
  createdAt: string;
  likeCount: number;
  commentCount: number;
  liked: boolean;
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

export type Listing = {
  id: string;
  userId: string;
  kind: "feature" | "beat";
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
  clipSeconds: number;
  availability: string;
  createdAt: string;
  author: Profile;
  inquired: boolean;
  comments: TimedComment[];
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
  createdAt: string;
  author: Profile;
};

export type Inquiry = {
  id: string;
  listingId: string;
  listingTitle: string;
  listingKind: "feature" | "beat";
  note: string;
  createdAt: string;
  buyer: Profile;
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
  kind: "follow" | "like" | "comment" | "collab" | "beat" | "rsvp" | "request";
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
  profile: Profile | null;
};

export type FeedbackCredit = {
  submissions: number;
  reviews: number;
  canSubmit: boolean;
};
