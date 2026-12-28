import { randomUUID } from "node:crypto";
import { apart, blockBetween, refuseBlocked } from "./blocks";
import { sql } from "./db";
import { inApp } from "./in-app";
import { slugifyUsername } from "./format";
import type {
  Comment,
  CreatorRole,
  FeedbackCredit,
  FeedbackReview,
  FeedbackTrack,
  Inquiry,
  InquiryMessage,
  InquiryStatus,
  ListingKind,
  Listing,
  MissingPreview,
  PayoutMethod,
  Post,
  Profile,
} from "./types";
import { PAYOUT_METHODS, ROLES, unlocks } from "./types";

type ProfileRow = {
  id: string;
  identity_sub: string;
  stage: string;
  username: string;
  display_name: string;
  role: string;
  bio: string;
  location: string;
  genres: string[] | string;
  avatar_hue: number;
  avatar_url?: string;
  banner_url?: string;
  lat?: number | string | null;
  lng?: number | string | null;
  onboarded?: boolean | null;
  payout_method: string;
  payout_handle: string;
  instagram?: string;
  tiktok?: string;
  youtube?: string;
  soundcloud?: string;
  x_url?: string;
  created_at: Date | string;
  followers?: string | number;
  following?: string | number;
};

function genresOf(value: string[] | string): string[] {
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    const trimmed = value.replace(/^{|}$/g, "");
    if (!trimmed) return [];
    return trimmed.split(",").map((part) => part.replace(/^"|"$/g, "").trim()).filter(Boolean);
  }
  return [];
}

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function mapProfile(row: ProfileRow): Profile {
  return {
    id: row.id,
    identitySub: "",
    stage: row.stage,
    username: row.username,
    displayName: row.display_name,
    role: (ROLES as readonly string[]).includes(row.role) ? (row.role as CreatorRole) : "Artist",
    bio: row.bio,
    location: row.location,
    genres: genresOf(row.genres),
    avatarHue: Number(row.avatar_hue) || 140,
    avatarUrl: row.avatar_url ?? "",
    bannerUrl: row.banner_url ?? "",
    lat: row.lat === null || row.lat === undefined || row.lat === "" ? null : Number(row.lat),
    lng: row.lng === null || row.lng === undefined || row.lng === "" ? null : Number(row.lng),
    onboarded: row.onboarded !== false,
    payoutMethod: (PAYOUT_METHODS.some((item) => item.id === row.payout_method)
      ? row.payout_method
      : "dm") as PayoutMethod,
    payoutHandle: row.payout_handle,
    instagram: row.instagram ?? "",
    tiktok: row.tiktok ?? "",
    youtube: row.youtube ?? "",
    soundcloud: row.soundcloud ?? "",
    xUrl: row.x_url ?? "",
    createdAt: iso(row.created_at),
    followers: row.followers === undefined ? undefined : Number(row.followers),
    following: row.following === undefined ? undefined : Number(row.following),
  };
}

const PROFILE_SELECT = `id, identity_sub, stage, username, display_name, role, bio, location, genres, avatar_hue, avatar_url, banner_url, lat, lng, onboarded, payout_method, payout_handle, instagram, tiktok, youtube, soundcloud, x_url, created_at`;

function visibleProfile(profile: Profile, viewerId: string | null): Profile {
  if (viewerId && profile.id === viewerId) return profile;
  return { ...profile, payoutHandle: "", payoutMethod: "dm" };
}

export async function findProfileByIdentity(sub: string, stage: string): Promise<Profile | null> {
  const rows = await sql<ProfileRow>(
    `select ${PROFILE_SELECT} from profiles where identity_sub = $1 and stage = $2`,
    [sub, stage],
  );
  return rows[0] ? mapProfile(rows[0]) : null;
}

export async function findProfileById(id: string, viewerId: string | null): Promise<Profile | null> {
  const rows = await sql<ProfileRow>(`select ${PROFILE_SELECT} from profiles where id = $1`, [id]);
  return rows[0] ? visibleProfile(mapProfile(rows[0]), viewerId) : null;
}

export async function findProfileByUsername(username: string, stage: string): Promise<Profile | null> {
  const rows = await sql<ProfileRow>(
    `select p.*,
      (select count(*) from follows f where f.following_id = p.id) as followers,
      (select count(*) from follows f where f.follower_id = p.id) as following
     from profiles p
     where lower(p.username) = lower($1) and (p.stage = $2 or p.stage = 'seed')
     order by case when p.stage = $2 then 0 else 1 end
     limit 1`,
    [username, stage],
  );
  return rows[0] ? mapProfile(rows[0]) : null;
}

export async function listProfiles(stage: string, viewerId: string | null = null): Promise<Profile[]> {
  const rows = await sql<ProfileRow>(
    `select p.*,
      (select count(*) from follows f where f.following_id = p.id) as followers,
      (select count(*) from follows f where f.follower_id = p.id) as following
     from profiles p
     where (p.stage = $1 or p.stage = 'seed') and ${apart("p.id", "$2::text")}
     order by p.created_at desc`,
    [stage, viewerId],
  );
  return rows.map((row) => visibleProfile(mapProfile(row), null));
}

function isAdminAccount(accountId: string | null | undefined): boolean {
  const adminId = process.env.ADMIN_ACCOUNT_ID?.trim() ?? "";
  return adminId !== "" && accountId === adminId;
}

/** ADMIN_USERNAME is off limits, except to the admin account and to whoever already has it. */
async function usernameReserved(username: string, profileId?: string, accountId?: string): Promise<boolean> {
  const reserved = slugifyUsername(process.env.ADMIN_USERNAME ?? "");
  if (!reserved || slugifyUsername(username) !== reserved || isAdminAccount(accountId)) return false;
  const holder = await sql<{ id: string }>(
    `select id from accounts where id = $1 and lower(username) = $3
     union all
     select id from profiles where id = $2 and lower(username) = $3`,
    [accountId ?? null, profileId ?? null, reserved],
  );
  return holder.length === 0;
}

export async function usernameTaken(
  username: string,
  stage: string,
  exceptId?: string,
  exceptAccountId?: string,
) {
  if (await usernameReserved(username, exceptId, exceptAccountId)) return true;
  const rows = await sql<{ id: string }>(
    `select id from profiles where lower(username) = lower($1) and stage = $2 and ($3::text is null or id <> $3)`,
    [username, stage, exceptId ?? null],
  );
  if (rows.length > 0) return true;
  const accounts = await sql<{ id: string }>(
    `select id from accounts where lower(username) = lower($1) and ($2::text is null or id <> $2)`,
    [username, exceptAccountId ?? null],
  );
  return accounts.length > 0;
}

export async function upsertProfile(input: {
  identitySub: string;
  stage: string;
  username: string;
  displayName: string;
  role: CreatorRole;
  bio: string;
  location: string;
  genres: string[];
  payoutMethod: PayoutMethod;
  payoutHandle: string;
  avatarUrl?: string;
  bannerUrl?: string;
  lat?: number | null;
  lng?: number | null;
  onboarded?: boolean;
  instagram?: string;
  tiktok?: string;
  youtube?: string;
  soundcloud?: string;
  xUrl?: string;
  existing?: Profile | null;
}): Promise<Profile> {
  const username = slugifyUsername(input.username);
  if (username.length < 3) throw new Error("Username needs at least 3 letters or numbers.");
  const exceptAccountId = input.identitySub.startsWith("acct:")
    ? input.identitySub.slice("acct:".length)
    : undefined;
  if (await usernameTaken(username, input.stage, input.existing?.id, exceptAccountId)) {
    throw new Error("That username is taken.");
  }
  const hue = input.existing?.avatarHue ?? 20 + Math.abs(hash(input.identitySub)) % 320;
  const avatarUrl = (input.avatarUrl ?? input.existing?.avatarUrl ?? "").slice(0, 800);
  const bannerUrl = (input.bannerUrl ?? input.existing?.bannerUrl ?? "").slice(0, 800);
  const lat = input.lat === undefined ? (input.existing?.lat ?? null) : input.lat;
  const lng = input.lng === undefined ? (input.existing?.lng ?? null) : input.lng;
  const onboarded = input.onboarded ?? input.existing?.onboarded ?? true;
  const instagram = (input.instagram ?? input.existing?.instagram ?? "").slice(0, 200);
  const tiktok = (input.tiktok ?? input.existing?.tiktok ?? "").slice(0, 200);
  const youtube = (input.youtube ?? input.existing?.youtube ?? "").slice(0, 200);
  const soundcloud = (input.soundcloud ?? input.existing?.soundcloud ?? "").slice(0, 200);
  const xUrl = (input.xUrl ?? input.existing?.xUrl ?? "").slice(0, 200);
  if (input.existing) {
    const rows = await sql<ProfileRow>(
      `update profiles set username = $1, display_name = $2, role = $3, bio = $4, location = $5,
        genres = $6, payout_method = $7, payout_handle = $8, avatar_url = $9, instagram = $10,
        tiktok = $11, youtube = $12, soundcloud = $13, x_url = $14, banner_url = $15, lat = $16, lng = $17, onboarded = $18
       where id = $19
       returning ${PROFILE_SELECT}`,
      [
        username,
        input.displayName.slice(0, 40),
        input.role,
        input.bio.slice(0, 280),
        input.location.slice(0, 80),
        input.genres.slice(0, 8),
        input.payoutMethod,
        input.payoutHandle.slice(0, 80),
        avatarUrl,
        instagram,
        tiktok,
        youtube,
        soundcloud,
        xUrl,
        bannerUrl,
        lat,
        lng,
        onboarded,
        input.existing.id,
      ],
    );
    if (input.identitySub.startsWith("acct:")) {
      await sql(`update accounts set username = $1 where id = $2`, [
        username,
        input.identitySub.slice("acct:".length),
      ]);
    }
    return mapProfile(rows[0]);
  }
  const id = randomUUID();
  const rows = await sql<ProfileRow>(
    `insert into profiles (id, identity_sub, stage, username, display_name, role, bio, location, genres, avatar_hue, payout_method, payout_handle, avatar_url, instagram, tiktok, youtube, soundcloud, x_url, banner_url, lat, lng, onboarded)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)
     returning ${PROFILE_SELECT}`,
    [
      id,
      input.identitySub,
      input.stage,
      username,
      input.displayName.slice(0, 40),
      input.role,
      input.bio.slice(0, 280),
      input.location.slice(0, 80),
      input.genres.slice(0, 8),
      hue,
      input.payoutMethod,
      input.payoutHandle.slice(0, 80),
      avatarUrl,
      instagram,
      tiktok,
      youtube,
      soundcloud,
      xUrl,
      bannerUrl,
      lat,
      lng,
      onboarded,
    ],
  );
  return mapProfile(rows[0]);
}

function hash(value: string): number {
  let n = 0;
  for (let i = 0; i < value.length; i++) n = (n * 31 + value.charCodeAt(i)) | 0;
  return n;
}

type PostRow = ProfileRow & {
  post_id: string;
  user_id: string;
  body: string;
  kind: "talk" | "triller";
  clip_url: string | null;
  start_second?: number | null;
  clip_seconds?: number | null;
  song?: string | null;
  listing_id?: string | null;
  listing_kind?: ListingKind | null;
  post_created: Date | string;
  like_count: string | number;
  comment_count: string | number;
  liked: boolean;
  saved: boolean;
  cover_url: string | null;
};

/** How many posts one page loads. */
export const POST_LIMIT = 80;

export async function listPosts(
  stage: string,
  viewerId: string | null,
  username?: string,
  kind?: "talk" | "triller",
  followingOnly = false,
  beatId?: string,
  only: { id?: string; savedBy?: string } = {},
): Promise<Post[]> {
  const rows = await sql<PostRow>(
    `select p.id as post_id, p.user_id, p.body, p.kind, p.clip_url, p.start_second, p.clip_seconds, p.song, p.listing_id, p.cover_url, (select b.kind from listings b where b.id = p.listing_id) as listing_kind, p.created_at as post_created,
      pr.id, pr.identity_sub, pr.stage, pr.username, pr.display_name, pr.role, pr.bio, pr.location,
      pr.genres, pr.avatar_hue, pr.avatar_url, pr.payout_method, pr.payout_handle, pr.instagram, pr.tiktok, pr.youtube, pr.soundcloud, pr.x_url, pr.created_at,
      (select count(*) from post_likes l where l.post_id = p.id) as like_count,
      (select count(*) from post_comments c where c.post_id = p.id and ${apart("c.user_id", "$2::text")}) as comment_count,
      exists(select 1 from post_likes l where l.post_id = p.id and l.user_id = $2) as liked,
      exists(select 1 from saved_posts sp where sp.post_id = p.id and sp.user_id = $2) as saved
     from posts p
     join profiles pr on pr.id = p.user_id
     where (p.stage = $1 or p.stage = 'seed')
       and ${apart("p.user_id", "$2::text")}
       and ($3::text is null or lower(pr.username) = lower($3))
       and ($4::text is null or p.kind = $4)
       and ($5::boolean is not true or exists (
         select 1 from follows f where f.follower_id = $2 and f.following_id = p.user_id
       ))
       and ($6::text is null or p.listing_id = $6)
       and ($7::text is null or p.id = $7)
       and ($8::text is null or exists (select 1 from saved_posts mine where mine.post_id = p.id and mine.user_id = $8))
     order by (select mine.created_at from saved_posts mine where mine.post_id = p.id and mine.user_id = $8) desc nulls last, p.created_at desc
     limit ${POST_LIMIT}`,
    [stage, viewerId, username ?? null, kind ?? null, followingOnly, beatId ?? null, only.id ?? null, only.savedBy ?? null],
  );
  const posts = rows.map((row) => ({
    id: row.post_id,
    userId: row.user_id,
    body: row.body,
    kind: row.kind,
    clipUrl: row.clip_url,
    startSecond: Number(row.start_second) || 0,
    clipSeconds: row.clip_seconds == null ? null : Number(row.clip_seconds),
    song: row.song ?? "",
    beatId: row.listing_id ?? null,
    beatKind: row.listing_kind ?? null,
    createdAt: iso(row.post_created),
    likeCount: Number(row.like_count),
    commentCount: Number(row.comment_count),
    liked: Boolean(row.liked),
    saved: Boolean(row.saved),
    coverUrl: row.cover_url ?? "",
    author: visibleProfile(mapProfile(row), viewerId),
    comments: [] as Comment[],
  }));
  if (posts.length === 0) return posts;
  const comments = await sql<
    ProfileRow & { comment_id: string; post_id: string; user_id: string; body: string; comment_created: Date | string }
  >(
    `select c.id as comment_id, c.post_id, c.user_id, c.body, c.created_at as comment_created,
      pr.id, pr.identity_sub, pr.stage, pr.username, pr.display_name, pr.role, pr.bio, pr.location,
      pr.genres, pr.avatar_hue, pr.avatar_url, pr.payout_method, pr.payout_handle, pr.instagram, pr.tiktok, pr.youtube, pr.soundcloud, pr.x_url, pr.created_at
     from post_comments c
     join profiles pr on pr.id = c.user_id
     where c.post_id = any($1::text[]) and ${apart("c.user_id", "$2::text")}
     order by c.created_at asc`,
    [posts.map((post) => post.id), viewerId],
  );
  const byPost = new Map<string, Comment[]>();
  for (const row of comments) {
    const list = byPost.get(row.post_id) ?? [];
    list.push({
      id: row.comment_id,
      userId: row.user_id,
      body: row.body,
      createdAt: iso(row.comment_created),
      author: visibleProfile(mapProfile(row), viewerId),
    });
    byPost.set(row.post_id, list);
  }
  return posts.map((post) => ({ ...post, comments: byPost.get(post.id) ?? [] }));
}

/** A clip's video, and what to call it once it's saved. */
export async function clipFile(id: string): Promise<{ url: string; title: string } | null> {
  const [row] = await sql<{ url: string; title: string }>(`select clip_url as url, coalesce(nullif(song, ''), 'udg clip') as title from posts where id = $1 and clip_url <> ''`, [id]);
  return row ?? null;
}

/** Gives back the files it was using. */
export async function deletePost(id: string, userId: string, admin = false): Promise<string[]> {
  const row = await sql<{ user_id: string }>(`select user_id from posts where id = $1`, [id]);
  if (!row[0]) throw new Error("That's gone.");
  if (!admin && row[0].user_id !== userId) throw new Error("That's not yours.");
  const gone = await sql<{ clip_url: string | null; cover_url: string | null }>(`delete from posts where id = $1 returning clip_url, cover_url`, [id]);
  return gone.flatMap((row) => [row.clip_url, row.cover_url]).filter((url): url is string => Boolean(url));
}

export async function createPost(input: {
  userId: string;
  stage: string;
  body: string;
  kind: "talk" | "triller";
  clipUrl: string | null;
  startSecond?: number;
  clipSeconds?: number | null;
  song?: string;
  beatId?: string;
  coverUrl?: string | null;
}): Promise<{ userId: string; title: string } | null> {
  const beat = input.beatId
    ? await sql<{ user_id: string; title: string }>(
        `select user_id, title from listings where id = $1 and (kind = 'beat' or (kind = 'song' and user_id = $3)) and (stage = $2 or stage = 'seed') and ${apart("listings.user_id", "$3")}`,
        [input.beatId, input.stage, input.userId],
      )
    : [];
  await sql(
    `insert into posts (id, user_id, stage, body, kind, clip_url, start_second, clip_seconds, song, listing_id, cover_url)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [
      randomUUID(),
      input.userId,
      input.stage,
      input.body,
      input.kind,
      input.clipUrl,
      Math.max(0, input.startSecond ?? 0),
      input.clipSeconds && input.clipSeconds > 0 ? Math.round(input.clipSeconds) : null,
      (input.song ?? "").trim().slice(0, 80),
      beat[0] ? input.beatId : null,
      input.coverUrl || null,
    ],
  );
  // Whoever made the beat hears about it.
  return beat[0] && beat[0].user_id !== input.userId ? { userId: beat[0].user_id, title: beat[0].title } : null;
}

/** A clip posted without a picture gets one later, from the phone of whoever posted it. */
export async function addCover(postId: string, userId: string, coverUrl: string): Promise<void> {
  const rows = await sql(`update posts set cover_url = $3 where id = $1 and user_id = $2 and cover_url is null returning id`, [postId, userId, coverUrl]);
  if (!rows[0]) throw new Error("That clip doesn't need a picture.");
}

/** Says where it should be, not "flip it", so a double tap or a slow phone can't leave it wrong. */
export async function setSaved(kind: "post" | "listing", id: string, userId: string, on: boolean): Promise<void> {
  const table = kind === "post" ? "saved_posts" : "saved_listings";
  if (!on) {
    await sql(`delete from ${table} where user_id = $1 and ${kind}_id = $2`, [userId, id]);
    return;
  }
  const there = await sql<{ user_id: string }>(`select user_id from ${kind}s where id = $1`, [id]);
  if (!there[0]) throw new Error("That's gone.");
  await refuseBlocked(there[0].user_id, userId, "That's gone.");
  await sql(`insert into ${table} (user_id, ${kind}_id) values ($1,$2) on conflict do nothing`, [userId, id]);
}

export async function toggleLike(postId: string, userId: string): Promise<boolean> {
  const post = await sql<{ user_id: string }>(`select user_id from posts where id = $1`, [postId]);
  if (!post[0]) throw new Error("That's gone.");
  const existing = await sql<{ post_id: string }>(
    `select post_id from post_likes where post_id = $1 and user_id = $2`,
    [postId, userId],
  );
  if (existing[0]) {
    await sql(`delete from post_likes where post_id = $1 and user_id = $2`, [postId, userId]);
    return false;
  }
  await refuseBlocked(post[0].user_id, userId, "That's gone.");
  await sql(`insert into post_likes (post_id, user_id) values ($1,$2)`, [postId, userId]);
  return true;
}

export async function addComment(postId: string, userId: string, body: string): Promise<void> {
  const post = await sql<{ user_id: string }>(`select user_id from posts where id = $1`, [postId]);
  if (!post[0]) throw new Error("That's gone.");
  await refuseBlocked(post[0].user_id, userId, "That's gone.");
  await sql(`insert into post_comments (id, post_id, user_id, body) values ($1,$2,$3,$4)`, [
    randomUUID(),
    postId,
    userId,
    body,
  ]);
}

export async function toggleFollow(followerId: string, username: string, stage: string): Promise<boolean> {
  const target = await findProfileByUsername(username, stage);
  if (!target || target.id === followerId) throw new Error("Can't follow that profile.");
  const existing = await sql<{ follower_id: string }>(
    `select follower_id from follows where follower_id = $1 and following_id = $2`,
    [followerId, target.id],
  );
  if (existing[0]) {
    await sql(`delete from follows where follower_id = $1 and following_id = $2`, [followerId, target.id]);
    return false;
  }
  await refuseBlocked(followerId, target.id, "Can't follow that profile.");
  await sql(`insert into follows (follower_id, following_id) values ($1,$2)`, [followerId, target.id]);
  return true;
}

export async function isFollowing(followerId: string, targetId: string): Promise<boolean> {
  const rows = await sql<{ follower_id: string }>(
    `select follower_id from follows where follower_id = $1 and following_id = $2`,
    [followerId, targetId],
  );
  return rows.length > 0;
}

type ListingRow = ProfileRow & {
  listing_id: string;
  user_id: string;
  kind: ListingKind;
  title: string;
  project: string;
  description: string;
  genre: string;
  price_cents: number | null;
  bpm: number | null;
  musical_key: string | null;
  license_type: string | null;
  mood?: string | null;
  preview_url: string | null;
  file_url: string | null;
  preview_start?: number | null;
  clip_seconds?: number | null;
  availability: string;
  listing_created: Date | string;
  request_id: string | null;
  request_status: InquiryStatus | null;
  cover_url?: string | null;
  clip_count?: string | number | null;
  downloads?: string | number | null;
  saved?: boolean | null;
};

function mapListing(row: ListingRow, viewerId: string | null): Listing {
  const author = mapProfile(row);
  const inquired = row.request_id !== null;
  // Anything returned here can be read in the page source, so a locked beat must not carry its file.
  const locked =
    row.kind === "beat" &&
    Number(row.price_cents) > 0 &&
    row.file_url !== null &&
    row.user_id !== viewerId &&
    !unlocks(row.request_status);
  return {
    id: row.listing_id,
    userId: row.user_id,
    kind: row.kind,
    title: row.title,
    project: row.project,
    description: row.description,
    genre: row.genre,
    priceCents: row.price_cents === null || row.price_cents === undefined ? null : Number(row.price_cents),
    bpm: row.bpm === null || row.bpm === undefined ? null : Number(row.bpm),
    musicalKey: row.musical_key,
    licenseType: row.license_type,
    mood: row.mood ?? "",
    previewUrl: row.preview_url,
    fileUrl: locked ? null : row.file_url,
    previewStart: Number(row.preview_start) || 0,
    clipSeconds: Number(row.clip_seconds) || 20,
    coverUrl: row.cover_url ?? "",
    canDownload: row.kind === "song" && row.license_type === "free",
    availability: row.availability,
    createdAt: iso(row.listing_created),
    author: inquired ? author : visibleProfile(author, viewerId),
    inquired,
    requestId: row.request_id,
    requestStatus: row.request_status,
    locked,
    clipCount: Number(row.clip_count) || 0,
    downloads: Number(row.downloads) || 0,
    saved: Boolean(row.saved),
    comments: [],
  };
}

export async function listListings(
  stage: string,
  kind: ListingKind,
  viewerId: string | null,
  savedOnly = false,
): Promise<Listing[]> {
  const rows = await sql<ListingRow>(
    `select l.id as listing_id, l.user_id, l.kind, l.title, l.project, l.description, l.genre,
      l.price_cents, l.bpm, l.musical_key, l.license_type, l.mood, l.preview_url, l.file_url,
      l.preview_start, l.clip_seconds, l.cover_url as cover_url, l.availability,
      l.created_at as listing_created,
      pr.id, pr.identity_sub, pr.stage, pr.username, pr.display_name, pr.role, pr.bio, pr.location,
      pr.genres, pr.avatar_hue, pr.avatar_url, pr.payout_method, pr.payout_handle, pr.instagram, pr.tiktok, pr.youtube, pr.soundcloud, pr.x_url, pr.created_at,
      rq.id as request_id, rq.status as request_status,
      (select count(*) from posts cp where cp.listing_id = l.id) as clip_count,
      (select count(*) from beat_downloads bd where bd.listing_id = l.id) as downloads,
      exists(select 1 from saved_listings sl where sl.listing_id = l.id and sl.user_id = $3) as saved
     from listings l
     join profiles pr on pr.id = l.user_id
     left join inquiries rq on rq.listing_id = l.id and rq.buyer_id = $3
     where (l.stage = $1 or l.stage = 'seed') and l.kind = $2
       and ${apart("l.user_id", "$3::text")}
       and ($5::boolean is not true or l.price_cents is null or l.user_id = $3)
       and ($4::boolean is not true or exists (select 1 from saved_listings mine where mine.listing_id = l.id and mine.user_id = $3))
     order by case when $4 then (select mine.created_at from saved_listings mine where mine.listing_id = l.id and mine.user_id = $3) end desc nulls last,
       l.created_at desc`,
    // Nothing is for sale in the iPhone app. Your own still show, so they don't look lost.
    [stage, kind, viewerId, savedOnly, await inApp()],
  );
  return rows.map((row) => mapListing(row, viewerId));
}

export async function getListing(id: string, viewerId: string | null): Promise<Listing | null> {
  const rows = await sql<ListingRow>(
    `select l.id as listing_id, l.user_id, l.kind, l.title, l.project, l.description, l.genre,
      l.price_cents, l.bpm, l.musical_key, l.license_type, l.mood, l.preview_url, l.file_url,
      l.preview_start, l.clip_seconds, l.cover_url as cover_url, l.availability,
      l.created_at as listing_created,
      pr.id, pr.identity_sub, pr.stage, pr.username, pr.display_name, pr.role, pr.bio, pr.location,
      pr.genres, pr.avatar_hue, pr.avatar_url, pr.payout_method, pr.payout_handle, pr.instagram, pr.tiktok, pr.youtube, pr.soundcloud, pr.x_url, pr.created_at,
      rq.id as request_id, rq.status as request_status,
      (select count(*) from posts cp where cp.listing_id = l.id) as clip_count,
      (select count(*) from beat_downloads bd where bd.listing_id = l.id) as downloads,
      exists(select 1 from saved_listings sl where sl.listing_id = l.id and sl.user_id = $2) as saved
     from listings l
     join profiles pr on pr.id = l.user_id
     left join inquiries rq on rq.listing_id = l.id and rq.buyer_id = $2
     where l.id = $1
       and (${apart("l.user_id", "$2::text")} or rq.status in ('paid', 'delivered'))`,
    [id, viewerId],
  );
  return rows[0] ? mapListing(rows[0], viewerId) : null;
}

export async function createListing(input: {
  userId: string;
  stage: string;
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
  clipSeconds: number;
  coverUrl?: string | null;
  availability: string;
}): Promise<string> {
  const id = randomUUID();
  await sql(
    `insert into listings (id, user_id, stage, kind, title, project, description, genre, price_cents, bpm, musical_key, license_type, mood, preview_url, availability, file_url, preview_start, clip_seconds, cover_url)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)`,
    [
      id,
      input.userId,
      input.stage,
      input.kind,
      input.title,
      input.project,
      input.description,
      input.genre,
      input.priceCents,
      input.bpm,
      input.musicalKey,
      input.licenseType,
      input.mood,
      input.previewUrl,
      input.availability,
      input.fileUrl,
      Math.max(0, input.previewStart),
      input.kind === "song" ? input.clipSeconds : input.clipSeconds === 30 ? 30 : 20,
      input.coverUrl || null,
    ],
  );
  return id;
}

/** Gives back the files it was using. */
export async function deleteListing(id: string, userId: string, admin = false): Promise<string[]> {
  const row = await sql<{ user_id: string }>(`select user_id from listings where id = $1`, [id]);
  if (!row[0]) throw new Error("That's gone.");
  if (!admin && row[0].user_id !== userId) throw new Error("That's not yours.");
  const gone = await sql<{ file_url: string | null; preview_url: string | null; cover_url: string | null }>(`delete from listings where id = $1 returning file_url, preview_url, cover_url`, [id]);
  return gone.flatMap((row) => [row.file_url, row.preview_url, row.cover_url]).filter((url): url is string => Boolean(url));
}

export async function listMissingPreviews(userId: string, admin: boolean): Promise<MissingPreview[]> {
  const rows = await sql<{ id: string; file_url: string; preview_start: number | null; clip_seconds: number | null }>(
    `select id, file_url, preview_start, clip_seconds from listings
     where kind = 'beat' and price_cents > 0 and file_url is not null and preview_url is null
       and ($2::boolean or user_id = $1)
     order by created_at desc
     limit 20`,
    [userId, admin],
  );
  return rows.map((row) => ({
    id: row.id,
    fileUrl: row.file_url,
    previewStart: Number(row.preview_start) || 0,
    clipSeconds: Number(row.clip_seconds) || 20,
  }));
}

export async function addListingPreview(id: string, userId: string, previewUrl: string, admin = false): Promise<void> {
  const rows = await sql<{ id: string }>(
    `update listings set preview_url = $2
     where id = $1 and kind = 'beat' and preview_url is null and file_url is distinct from $2
       and ($4::boolean or user_id = $3)
     returning id`,
    [id, previewUrl, userId, admin],
  );
  if (!rows[0]) throw new Error("That beat doesn't need a preview.");
}

/** True the first time this person gets this beat. */
export async function countDownload(listingId: string, userId: string): Promise<boolean> {
  const rows = await sql(`insert into beat_downloads (listing_id, user_id) values ($1, $2) on conflict do nothing returning 1`, [listingId, userId]);
  return rows.length > 0;
}

/** Who to tell about something that happened on a request. */
export type InquiryNews = { userId: string; listingTitle: string };

export async function createInquiry(listingId: string, buyerId: string, note: string): Promise<InquiryNews | null> {
  const listing = await sql<{ user_id: string; title: string }>(`select user_id, title from listings where id = $1 and kind <> 'song'`, [listingId]);
  if (!listing[0]) throw new Error("Listing is gone.");
  if (listing[0].user_id === buyerId) throw new Error("That's your own listing.");
  await refuseBlocked(listing[0].user_id, buyerId);
  const made = await sql<{ id: string }>(
    `insert into inquiries (id, listing_id, buyer_id, note, buyer_seen_at) values ($1,$2,$3,$4,now())
     on conflict (listing_id, buyer_id) do nothing
     returning id`,
    [randomUUID(), listingId, buyerId, note],
  );
  return made[0] ? { userId: listing[0].user_id, listingTitle: listing[0].title } : null;
}

/** Only the two people in a request can touch it. */
async function inquiryParties(id: string, userId: string) {
  const rows = await sql<{ buyer_id: string; seller_id: string; title: string }>(
    `select i.buyer_id, l.user_id as seller_id, l.title
     from inquiries i join listings l on l.id = i.listing_id
     where i.id = $1 and (i.buyer_id = $2 or l.user_id = $2)`,
    [id, userId],
  );
  if (!rows[0]) throw new Error("That request is gone.");
  return rows[0];
}

export async function setInquiryStatus(id: string, userId: string, status: InquiryStatus): Promise<InquiryNews | null> {
  const { seller_id, buyer_id, title } = await inquiryParties(id, userId);
  if (seller_id !== userId) throw new Error("Only the seller can change that.");
  const changed = await sql<{ id: string }>(
    `update inquiries set status = $2, status_at = now() where id = $1 and status <> $2 returning id`,
    [id, status],
  );
  if (!changed[0]) return null;
  // The deal still moves along. Nobody gets pinged by somebody they blocked.
  const quiet = await blockBetween(buyer_id, userId);
  return quiet ? null : { userId: buyer_id, listingTitle: title };
}

export async function addInquiryMessage(id: string, userId: string, body: string): Promise<InquiryNews> {
  const { seller_id, buyer_id, title } = await inquiryParties(id, userId);
  await refuseBlocked(seller_id, buyer_id);
  await sql(`insert into inquiry_messages (id, inquiry_id, user_id, body) values ($1,$2,$3,$4)`, [
    randomUUID(),
    id,
    userId,
    body,
  ]);
  return { userId: userId === seller_id ? buyer_id : seller_id, listingTitle: title };
}

/**
 * Requests on both sides: ones people sent you, and ones you sent.
 * One with somebody you blocked goes away, unless it was paid for.
 */
export async function listInquiries(userId: string): Promise<Inquiry[]> {
  const rows = await sql<
    ProfileRow & {
      inquiry_id: string;
      listing_id: string;
      listing_title: string;
      listing_kind: ListingKind;
      price_cents: number | null;
      has_file: boolean;
      buyer_id: string;
      note: string;
      status: InquiryStatus;
      inquiry_created: Date | string;
      status_at: Date | string | null;
      seen_at: Date | string | null;
    }
  >(
    `select i.id as inquiry_id, i.listing_id, i.buyer_id, i.note, i.status, i.created_at as inquiry_created, i.status_at,
      case when i.buyer_id = $1 then coalesce(i.buyer_seen_at, i.created_at) else i.seller_seen_at end as seen_at,
      l.title as listing_title, l.kind as listing_kind, l.price_cents, l.file_url is not null as has_file,
      pr.id, pr.identity_sub, pr.stage, pr.username, pr.display_name, pr.role, pr.bio, pr.location,
      pr.genres, pr.avatar_hue, pr.avatar_url, pr.payout_method, pr.payout_handle, pr.instagram, pr.tiktok, pr.youtube, pr.soundcloud, pr.x_url, pr.created_at
     from inquiries i
     join listings l on l.id = i.listing_id
     join profiles pr on pr.id = case when l.user_id = $1 then i.buyer_id else l.user_id end
     where (l.user_id = $1 or i.buyer_id = $1)
       and (i.status in ('paid', 'delivered') or not exists (select 1 from blocks b where b.blocker_id = $1 and b.blocked_id = pr.id))
     order by greatest(i.created_at, i.status_at,
       (select max(m.created_at) from inquiry_messages m where m.inquiry_id = i.id)) desc
     limit 100`,
    [userId],
  );
  if (rows.length === 0) return [];
  const messages = await sql<{ id: string; inquiry_id: string; user_id: string; body: string; created_at: Date | string }>(
    `select id, inquiry_id, user_id, body, created_at from inquiry_messages
     where inquiry_id = any($1::text[]) order by created_at asc`,
    [rows.map((row) => row.inquiry_id)],
  );
  const threads = new Map<string, InquiryMessage[]>();
  for (const row of messages) {
    const list = threads.get(row.inquiry_id) ?? [];
    list.push({ id: row.id, mine: row.user_id === userId, body: row.body, createdAt: iso(row.created_at) });
    threads.set(row.inquiry_id, list);
  }
  return rows.map((row) => {
    const buying = row.buyer_id === userId;
    const createdAt = iso(row.inquiry_created);
    const free = row.price_cents === null;
    const thread = threads.get(row.inquiry_id) ?? [];
    const seen = row.seen_at ? iso(row.seen_at) : "";
    const unread =
      thread.some((message) => !message.mine && message.createdAt > seen) ||
      (buying ? row.status_at !== null && iso(row.status_at) > seen : createdAt > seen);
    const first = row.note ? [{ id: `${row.inquiry_id}-note`, mine: buying, body: row.note, createdAt }] : [];
    return {
      id: row.inquiry_id,
      listingId: row.listing_id,
      listingTitle: row.listing_title,
      listingKind: row.listing_kind,
      free,
      status: row.status,
      createdAt,
      side: buying ? "buying" : "selling",
      // Whoever booked gets the seller's payout details. It never goes the other way.
      other: buying ? mapProfile(row) : visibleProfile(mapProfile(row), userId),
      canDownload: buying && row.has_file && row.listing_kind === "beat" && (free || unlocks(row.status)),
      unread,
      messages: [...first, ...thread],
    };
  });
}

export async function feedbackCredit(userId: string): Promise<FeedbackCredit> {
  const submitted = await sql<{ n: string | number }>(
    `select count(*) as n from feedback_tracks where user_id = $1`,
    [userId],
  );
  const reviewed = await sql<{ n: string | number }>(
    `select count(*) as n from feedback_reviews where reviewer_id = $1`,
    [userId],
  );
  const others = await sql<{ n: string | number }>(
    `select count(*) as n from feedback_tracks t where t.user_id <> $1 and ${apart("t.user_id", "$1")}`,
    [userId],
  );
  const submissions = Number(submitted[0]?.n ?? 0);
  const reviews = Number(reviewed[0]?.n ?? 0);
  const otherCount = Number(others[0]?.n ?? 0);
  return {
    submissions,
    reviews,
    canSubmit: submissions < reviews + 1 || otherCount === 0,
  };
}

type TrackRow = ProfileRow & {
  track_id: string;
  user_id: string;
  title: string;
  audio_url: string;
  second_url?: string | null;
  start_second: number;
  clip_seconds?: number | null;
  prompt: string;
  track_created: Date | string;
  response_count: string | number;
  reviewed: boolean;
  listening: boolean;
};

/** Songs this person could still react to. */
export async function countUnheard(stage: string, viewerId: string | null): Promise<number> {
  const rows = await sql<{ n: string | number }>(
    `select count(*) as n from feedback_tracks t
     where (t.stage = $1 or t.stage = 'seed') and t.user_id is distinct from $2
       and ${apart("t.user_id", "$2::text")}
       and not exists (select 1 from feedback_reviews r where r.track_id = t.id and r.reviewer_id = $2)`,
    [stage, viewerId],
  );
  return Number(rows[0]?.n ?? 0);
}

export async function listFeedback(stage: string, viewerId: string | null): Promise<FeedbackTrack[]> {
  const rows = await sql<TrackRow>(
    `select t.id as track_id, t.user_id, t.title, t.audio_url, t.second_url, t.start_second, t.clip_seconds, t.prompt,
      t.created_at as track_created,
      pr.id, pr.identity_sub, pr.stage, pr.username, pr.display_name, pr.role, pr.bio, pr.location,
      pr.genres, pr.avatar_hue, pr.avatar_url, pr.payout_method, pr.payout_handle, pr.instagram, pr.tiktok, pr.youtube, pr.soundcloud, pr.x_url, pr.created_at,
      (select count(*) from feedback_reviews r where r.track_id = t.id and ${apart("r.reviewer_id", "$2::text")}) as response_count,
      exists(select 1 from feedback_reviews r where r.track_id = t.id and r.reviewer_id = $2) as reviewed,
      exists(select 1 from feedback_listens l where l.track_id = t.id and l.listener_id = $2) as listening
     from feedback_tracks t
     join profiles pr on pr.id = t.user_id
     where (t.stage = $1 or t.stage = 'seed') and ${apart("t.user_id", "$2::text")}
     order by t.created_at desc`,
    [stage, viewerId],
  );
  const tracks = rows.map((row) => ({
    id: row.track_id,
    userId: row.user_id,
    title: row.title,
    audioUrl: row.audio_url,
    secondUrl: row.second_url ?? "",
    heard: [] as number[],
    startSecond: Number(row.start_second) || 0,
    clipSeconds: Number(row.clip_seconds) || 20,
    prompt: row.prompt,
    createdAt: iso(row.track_created),
    author: visibleProfile(mapProfile(row), viewerId),
    responseCount: Number(row.response_count),
    reviewed: Boolean(row.reviewed),
    listening: Boolean(row.listening),
    reviews: [] as FeedbackReview[],
    comments: [],
  }));
  if (tracks.length === 0) return tracks;
  const reviews = await sql<
    ProfileRow & {
      review_id: string;
      track_id: string;
      reviewer_id: string;
      body: string;
      reaction: string | null;
      pick: "first" | "second" | null;
      review_created: Date | string;
    }
  >(
    `select r.id as review_id, r.track_id, r.reviewer_id, r.body, r.reaction, r.pick, r.created_at as review_created,
      pr.id, pr.identity_sub, pr.stage, pr.username, pr.display_name, pr.role, pr.bio, pr.location,
      pr.genres, pr.avatar_hue, pr.avatar_url, pr.payout_method, pr.payout_handle, pr.instagram, pr.tiktok, pr.youtube, pr.soundcloud, pr.x_url, pr.created_at
     from feedback_reviews r
     join profiles pr on pr.id = r.reviewer_id
     where r.track_id = any($1::text[]) and ${apart("r.reviewer_id", "$2::text")}
     order by r.created_at asc`,
    [tracks.map((track) => track.id), viewerId],
  );
  const byTrack = new Map<string, FeedbackReview[]>();
  for (const row of reviews) {
    const list = byTrack.get(row.track_id) ?? [];
    list.push({
      id: row.review_id,
      reviewerId: row.reviewer_id,
      body: row.body,
      reaction: row.reaction,
      pick: row.pick ?? null,
      createdAt: iso(row.review_created),
      author: visibleProfile(mapProfile(row), viewerId),
    });
    byTrack.set(row.track_id, list);
  }
  const listens = viewerId
    ? await sql<{ track_id: string; heard: number }>(
        `select l.track_id, l.heard from feedback_listens l join feedback_tracks t on t.id = l.track_id
         where t.user_id = $1 and l.heard > 0`,
        [viewerId],
      )
    : [];
  return tracks.map((track) => ({
    ...track,
    reviews: byTrack.get(track.id) ?? [],
    heard: listens.filter((row) => row.track_id === track.id).map((row) => Number(row.heard)),
  }));
}

export async function createFeedbackTrack(input: {
  userId: string;
  stage: string;
  title: string;
  audioUrl: string;
  startSecond: number;
  clipSeconds: number;
  prompt: string;
  secondUrl: string;
}): Promise<void> {
  const credit = await feedbackCredit(input.userId);
  if (!credit.canSubmit) {
    throw new Error("Listen to someone else's clip and leave a reaction first.");
  }
  await sql(
    `insert into feedback_tracks (id, user_id, stage, title, audio_url, start_second, prompt, clip_seconds, second_url)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [
      randomUUID(),
      input.userId,
      input.stage,
      input.title,
      input.audioUrl,
      Math.max(0, input.startSecond),
      input.prompt,
      input.clipSeconds === 30 ? 30 : 20,
      input.secondUrl,
    ],
  );
}

/** Gives back the files it was using. */
export async function deleteFeedbackTrack(id: string, userId: string, admin = false): Promise<string[]> {
  const row = await sql<{ user_id: string }>(`select user_id from feedback_tracks where id = $1`, [id]);
  if (!row[0]) throw new Error("That's gone.");
  if (!admin && row[0].user_id !== userId) throw new Error("That's not yours.");
  const gone = await sql<{ audio_url: string | null; second_url: string | null }>(`delete from feedback_tracks where id = $1 returning audio_url, second_url`, [id]);
  return gone.flatMap((row) => [row.audio_url, row.second_url]).filter((url): url is string => Boolean(url));
}

/** Starts the clock on a listen, and keeps how far into the clip it got. */
export async function startFeedbackListen(trackId: string, listenerId: string, heard = 0): Promise<void> {
  const track = await sql<{ user_id: string }>(`select user_id from feedback_tracks where id = $1`, [trackId]);
  if (!track[0]) throw new Error("Track is gone.");
  if (track[0].user_id === listenerId) throw new Error("That's your own clip.");
  await refuseBlocked(track[0].user_id, listenerId, "Track is gone.");
  await sql(
    `insert into feedback_listens (track_id, listener_id) values ($1,$2)
     on conflict (track_id, listener_id) do nothing`,
    [trackId, listenerId],
  );
  if (heard <= 0) return;
  // Nobody can have heard more than the time since they hit play.
  await sql(
    `update feedback_listens l
     set heard = greatest(l.heard, least($3::int, t.clip_seconds, ceil(extract(epoch from now() - l.started_at))::int + 1))
     from feedback_tracks t
     where t.id = l.track_id and l.track_id = $1 and l.listener_id = $2`,
    [trackId, listenerId, Math.round(heard)],
  );
}

export async function submitFeedbackReview(input: {
  trackId: string;
  reviewerId: string;
  body: string;
  reaction: string | null;
  pick: "first" | "second" | null;
}): Promise<void> {
  const track = await sql<{ user_id: string; second_url: string }>(`select user_id, second_url from feedback_tracks where id = $1`, [
    input.trackId,
  ]);
  if (!track[0]) throw new Error("Track is gone.");
  if (track[0].user_id === input.reviewerId) throw new Error("That's your own clip.");
  await refuseBlocked(track[0].user_id, input.reviewerId, "Track is gone.");
  const pick = track[0].second_url ? input.pick : null;
  if (track[0].second_url && !pick) throw new Error("Pick the version that hits.");
  if (!pick && !input.body && !input.reaction) throw new Error("Leave a comment or tap an emoji.");
  const listen = await sql<{ started_at: Date | string }>(
    `select started_at from feedback_listens where track_id = $1 and listener_id = $2`,
    [input.trackId, input.reviewerId],
  );
  if (!listen[0]) throw new Error("Hit play and listen to the clip they picked first.");
  const clip = await sql<{ clip_seconds: number | null }>(
    `select clip_seconds from feedback_tracks where id = $1`,
    [input.trackId],
  );
  const need = Math.max(8, (Number(clip[0]?.clip_seconds) || 20) - 2) * 1000;
  const started = new Date(listen[0].started_at).getTime();
  if (Date.now() - started < need) {
    throw new Error("Finish the clip they picked before you react.");
  }
  await sql(
    `insert into feedback_reviews (id, track_id, reviewer_id, body, reaction, pick) values ($1,$2,$3,$4,$5,$6)`,
    [randomUUID(), input.trackId, input.reviewerId, input.body, input.reaction, pick],
  );
}

export async function saveShowInterest(userId: string, city: string, note: string): Promise<void> {
  await sql(
    `insert into show_interest (user_id, city, note) values ($1,$2,$3)
     on conflict (user_id) do update set city = excluded.city, note = excluded.note`,
    [userId, city, note],
  );
}

export async function hasShowInterest(userId: string): Promise<boolean> {
  const rows = await sql<{ user_id: string }>(`select user_id from show_interest where user_id = $1`, [
    userId,
  ]);
  return rows.length > 0;
}

export async function searchAll(stage: string, q: string, viewerId: string | null) {
  const like = `%${q.toLowerCase()}%`;
  const [people, listings, tracks] = await Promise.all([
    sql<ProfileRow>(
      `select ${PROFILE_SELECT} from profiles
       where (stage = $1 or stage = 'seed') and ${apart("profiles.id", "$3::text")}
         and (lower(username) like $2 or lower(display_name) like $2 or lower(role) like $2
              or lower(location) like $2 or lower(array_to_string(genres, ',')) like $2)
       limit 12`,
      [stage, like, viewerId],
    ),
    sql<{ id: string; title: string; kind: string; genre: string; cover: string }>(
      `select id, title, kind, genre, coalesce(cover_url, '') as cover from listings
       where (stage = $1 or stage = 'seed') and ${apart("listings.user_id", "$3::text")}
         and (lower(title) like $2 or lower(description) like $2 or lower(genre) like $2)
       limit 12`,
      [stage, like, viewerId],
    ),
    sql<{ id: string; title: string }>(
      `select id, title from feedback_tracks
       where (stage = $1 or stage = 'seed') and ${apart("feedback_tracks.user_id", "$3::text")} and lower(title) like $2
       limit 8`,
      [stage, like, viewerId],
    ),
  ]);
  return { people: people.map((row) => visibleProfile(mapProfile(row), null)), listings, tracks };
}

export type AccountRow = {
  id: string;
  username: string;
  password_hash: string;
  created_at: Date | string;
  is_admin?: boolean;
  disabled_at?: Date | string | null;
};

export async function findAccountByUsername(username: string): Promise<AccountRow | null> {
  const rows = await sql<AccountRow>(
    `select id, username, password_hash, created_at, is_admin, disabled_at from accounts where lower(username) = lower($1)`,
    [username],
  );
  return rows[0] ?? null;
}

export async function createAccount(username: string, passwordHash: string): Promise<AccountRow> {
  const id = randomUUID();
  const rows = await sql<AccountRow>(
    `insert into accounts (id, username, password_hash) values ($1, $2, $3)
     returning id, username, password_hash, created_at`,
    [id, username, passwordHash],
  );
  return rows[0];
}

export async function createSession(accountId: string, days = 30): Promise<string> {
  const id = randomUUID().replaceAll("-", "") + randomUUID().replaceAll("-", "");
  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
  await sql(`insert into sessions (id, account_id, expires_at) values ($1, $2, $3)`, [
    id,
    accountId,
    expiresAt,
  ]);
  return id;
}

export async function findSession(
  id: string,
): Promise<{ accountId: string; username: string; isAdmin: boolean; hasEmail: boolean } | null> {
  const rows = await sql<{ account_id: string; username: string; disabled_at: Date | string | null; has_email: boolean }>(
    `select s.account_id, a.username, a.disabled_at, a.email is not null as has_email
     from sessions s
     join accounts a on a.id = s.account_id
     where s.id = $1 and s.expires_at > now()`,
    [id],
  );
  const row = rows[0];
  if (!row || row.disabled_at) return null;
  return { accountId: row.account_id, username: row.username, isAdmin: isAdminAccount(row.account_id), hasEmail: row.has_email };
}

export async function accountPassword(accountId: string): Promise<string | null> {
  const rows = await sql<{ password_hash: string }>(`select password_hash from accounts where id = $1`, [accountId]);
  return rows[0]?.password_hash ?? null;
}

export async function deleteSession(id: string) {
  await sql(`delete from sessions where id = $1`, [id]);
}

export async function deleteAccountSessions(accountId: string) {
  await sql(`delete from sessions where account_id = $1`, [accountId]);
}

export type AdminAccount = {
  id: string;
  username: string;
  isAdmin: boolean;
  disabled: boolean;
  hasEmail: boolean;
  createdAt: string;
};

export async function listAdminAccounts(): Promise<AdminAccount[]> {
  const rows = await sql<{
    id: string;
    username: string;
    disabled_at: Date | string | null;
    created_at: Date | string;
    has_email: boolean;
  }>(
    `select id, username, disabled_at, created_at, email is not null as has_email
     from accounts
     order by created_at desc
     limit 80`,
  );
  return rows.map((row) => ({
    id: row.id,
    username: row.username,
    isAdmin: isAdminAccount(row.id),
    disabled: Boolean(row.disabled_at),
    hasEmail: row.has_email,
    createdAt: iso(row.created_at),
  }));
}

export async function setAccountDisabled(accountId: string, disabled: boolean, actorAccountId: string) {
  if (accountId === actorAccountId) throw new Error("You can't disable your own account.");
  const rows = await sql<{ id: string }>(
    `select id from accounts where id = $1`,
    [accountId],
  );
  if (!rows[0]) throw new Error("That account is gone.");
  if (isAdminAccount(accountId)) throw new Error("Can't disable an admin.");
  await sql(`update accounts set disabled_at = $2 where id = $1`, [
    accountId,
    disabled ? new Date().toISOString() : null,
  ]);
  if (disabled) await deleteAccountSessions(accountId);
}

export async function recentAdminPosts() {
  const rows = await sql<{ id: string; body: string; kind: string; username: string; created_at: Date | string }>(
    `select p.id, p.body, p.kind, pr.username, p.created_at
     from posts p
     join profiles pr on pr.id = p.user_id
     order by p.created_at desc
     limit 40`,
  );
  return rows.map((row) => ({
    id: row.id,
    body: row.body,
    kind: row.kind,
    username: row.username,
    createdAt: iso(row.created_at),
  }));
}

export async function recentAdminListings() {
  const rows = await sql<{ id: string; title: string; kind: string; username: string; created_at: Date | string }>(
    `select l.id, l.title, l.kind, pr.username, l.created_at
     from listings l
     join profiles pr on pr.id = l.user_id
     order by l.created_at desc
     limit 40`,
  );
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    kind: row.kind,
    username: row.username,
    createdAt: iso(row.created_at),
  }));
}

export async function recentAdminFeedback() {
  const rows = await sql<{ id: string; title: string; username: string; created_at: Date | string }>(
    `select t.id, t.title, pr.username, t.created_at
     from feedback_tracks t
     join profiles pr on pr.id = t.user_id
     order by t.created_at desc
     limit 40`,
  );
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    username: row.username,
    createdAt: iso(row.created_at),
  }));
}
