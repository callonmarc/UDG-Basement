create table profiles (
  id text primary key,
  identity_sub text not null,
  stage text not null,
  username text not null,
  display_name text not null,
  role text not null default 'Artist',
  bio text not null default '',
  location text not null default '',
  genres text[] not null default '{}',
  avatar_hue int not null default 140,
  payout_method text not null default 'dm',
  payout_handle text not null default '',
  created_at timestamptz not null default now(),
  unique (identity_sub, stage),
  unique (username, stage)
);

create table posts (
  id text primary key,
  user_id text not null references profiles(id) on delete cascade,
  stage text not null,
  body text not null,
  kind text not null check (kind in ('talk', 'triller')),
  clip_url text,
  created_at timestamptz not null default now()
);

create table post_likes (
  post_id text not null references posts(id) on delete cascade,
  user_id text not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table post_comments (
  id text primary key,
  post_id text not null references posts(id) on delete cascade,
  user_id text not null references profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);

create table listings (
  id text primary key,
  user_id text not null references profiles(id) on delete cascade,
  stage text not null,
  kind text not null check (kind in ('feature', 'beat')),
  title text not null,
  project text not null default '',
  description text not null default '',
  genre text not null default '',
  price_cents int,
  bpm int,
  musical_key text,
  license_type text,
  preview_url text,
  availability text not null default 'Open',
  created_at timestamptz not null default now()
);

create table inquiries (
  id text primary key,
  listing_id text not null references listings(id) on delete cascade,
  buyer_id text not null references profiles(id) on delete cascade,
  note text not null default '',
  created_at timestamptz not null default now(),
  unique (listing_id, buyer_id)
);

create table feedback_tracks (
  id text primary key,
  user_id text not null references profiles(id) on delete cascade,
  stage text not null,
  title text not null,
  audio_url text not null,
  start_second int not null default 0,
  prompt text not null default '',
  created_at timestamptz not null default now()
);

create table feedback_listens (
  track_id text not null references feedback_tracks(id) on delete cascade,
  listener_id text not null references profiles(id) on delete cascade,
  started_at timestamptz not null default now(),
  primary key (track_id, listener_id)
);

create table feedback_reviews (
  id text primary key,
  track_id text not null references feedback_tracks(id) on delete cascade,
  reviewer_id text not null references profiles(id) on delete cascade,
  body text not null default '',
  reaction text,
  created_at timestamptz not null default now(),
  unique (track_id, reviewer_id)
);

create table follows (
  follower_id text not null references profiles(id) on delete cascade,
  following_id text not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id)
);

create table show_interest (
  user_id text primary key references profiles(id) on delete cascade,
  city text not null default '',
  note text not null default '',
  created_at timestamptz not null default now()
);

create index posts_stage_created_idx on posts (stage, created_at desc);
create index listings_stage_kind_idx on listings (stage, kind, created_at desc);
create index feedback_stage_created_idx on feedback_tracks (stage, created_at desc);
create index comments_post_idx on post_comments (post_id, created_at);
create index inquiries_listing_idx on inquiries (listing_id, created_at desc);

insert into profiles (id, identity_sub, stage, username, display_name, role, bio, location, genres, avatar_hue, payout_method, payout_handle) values
  ('seed-maya', 'seed:maya', 'seed', 'mayasol', 'Maya Sol', 'Artist',
   'Alt-R&B vocals. Late-night hooks. Building songs from voice notes and basslines.',
   'Atlanta, GA', array['R&B','Alt Pop','Soul'], 48, 'cashapp', '$mayasol'),
  ('seed-noah', 'seed:noah', 'seed', 'circuitnoah', 'Noah Circuit', 'Producer',
   'Dusty drums, shiny chords, and room for honest verses. Beats for sale and some free packs.',
   'Brooklyn, NY', array['Hip-Hop','Neo Soul','Trap'], 168, 'paypal', 'noah@circuit.audio'),
  ('seed-juno', 'seed:juno', 'seed', 'junovale', 'Juno Vale', 'Songwriter',
   'Topline writer. I help turn loops into choruses people remember. Free opens when I have them.',
   'Los Angeles, CA', array['Pop','Dance','Indie'], 312, 'venmo', '@juno-vale'),
  ('seed-kofi', 'seed:kofi', 'seed', 'kofiwave', 'Kofi Wave', 'DJ',
   'DJ, curator, connector. Send records that move a room. Booking when shows come online.',
   'Chicago, IL', array['Afrobeats','House','Amapiano'], 22, 'dm', ''),
  ('seed-eden', 'seed:eden', 'seed', 'edenhours', 'Eden Afterhours', 'Engineer',
   'Mix engineer for dense arrangements, strange transitions, and vocals that need a little air.',
   'London, UK', array['Electronic','R&B','Ambient'], 256, 'other', 'eden.bandcamp.com');

insert into posts (id, user_id, stage, body, kind, clip_url, created_at) values
  ('post-1', 'seed-maya', 'seed',
   'new snippet trying to decide if the bridge should stay stripped or bring the drums back early. honest opinions only.',
   'talk', null, now() - interval '12 minutes'),
  ('post-2', 'seed-noah', 'seed',
   'who wants to collab? left 16 bars open after the second hook. melodic rappers + spoken word people welcome.',
   'triller', 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
   now() - interval '38 minutes'),
  ('post-3', 'seed-kofi', 'seed',
   'Building a Friday playlist for independent dance records. Drop your cleanest mix — looking for bounce, not algorithms.',
   'talk', null, now() - interval '1 hour'),
  ('post-4', 'seed-eden', 'seed',
   'spent all night tightening the low end on a song that moves from a whispered verse into a huge chorus. if a demo has a great feeling but the arrangement is crowded, what is the first thing you remove?',
   'talk', null, now() - interval '2 hours'),
  ('post-5', 'seed-juno', 'seed',
   'posted a free open on the features board. verse is written, need a voice that is not mine. no split talk until you hear it.',
   'talk', null, now() - interval '3 hours');

insert into post_likes (post_id, user_id) values
  ('post-1', 'seed-noah'), ('post-1', 'seed-kofi'), ('post-1', 'seed-juno'),
  ('post-2', 'seed-maya'), ('post-2', 'seed-kofi'),
  ('post-3', 'seed-maya'), ('post-3', 'seed-noah'), ('post-3', 'seed-juno'), ('post-3', 'seed-eden'),
  ('post-4', 'seed-juno'),
  ('post-5', 'seed-maya');

insert into post_comments (id, post_id, user_id, body, created_at) values
  ('c-1', 'post-1', 'seed-noah', 'bring the drums back one bar earlier than you think. the strip is the pre, not the bridge.', now() - interval '8 minutes'),
  ('c-2', 'post-2', 'seed-maya', 'sending a voice note. the pocket is already there.', now() - interval '20 minutes');

insert into listings (id, user_id, stage, kind, title, project, description, genre, price_cents, bpm, musical_key, license_type, preview_url, availability) values
  ('feat-1', 'seed-maya', 'seed', 'feature', 'Looking for a melodic feature', 'Velvet Exit remix',
   'Need a contrasting second verse with airy harmonies. Remote session is fine. Pay via Cash App when we lock it.',
   'Alt R&B', 20000, null, null, null, null, 'Open this week'),
  ('feat-2', 'seed-juno', 'seed', 'feature', 'Free open verse', 'Static Hearts',
   'Pop writer leaving a 24-second bridge open. Rap or sung. No fee — just send something that belongs on the record.',
   'Pop/Rap', null, null, null, null, null, '2 slots'),
  ('feat-3', 'seed-kofi', 'seed', 'feature', 'Amapiano hook wanted', 'Warehouse Fridays',
   'Need a vocal tag + 8-bar hook for a DJ tool. Paid, quick turnaround.',
   'Amapiano', 12000, null, null, null, null, '48 hours'),
  ('beat-1', 'seed-noah', 'seed', 'beat', 'Subway Bloom', 'beat pack 04',
   'Dusty drums, Rhodes chords, hook pocket already carved out. Lease or free for non-profit demos — say which in the note.',
   'Hip-Hop', 7500, 92, 'F minor', 'MP3/WAV lease',
   'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3', 'In stock'),
  ('beat-2', 'seed-noah', 'seed', 'beat', 'Night Bus (free pack)', 'free opens',
   'Free for mixtapes and demos. Tag me if it ships. Exclusive not available on this one.',
   'Trap', null, 140, 'C# minor', 'Free (non-exclusive)',
   'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3', 'Free'),
  ('beat-3', 'seed-eden', 'seed', 'beat', '4:17 AM pad loop', 'studio floor',
   'Ambient loop with a pocket if you put drums on it. Cheap on purpose.',
   'Electronic soul', 2500, 76, 'A minor', 'WAV loop',
   'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-8.mp3', 'Open');

insert into feedback_tracks (id, user_id, stage, title, audio_url, start_second, prompt, created_at) values
  ('fb-1', 'seed-juno', 'seed', 'Static Hearts (chorus)',
   'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3', 42,
   'Does the chorus lift enough after the pre? Be honest about these 20 seconds.',
   now() - interval '40 minutes'),
  ('fb-2', 'seed-maya', 'seed', 'Velvet Exit (intro vocal)',
   'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3', 12,
   'Need notes on vocal tone and whether the intro feels too long.',
   now() - interval '2 hours'),
  ('fb-3', 'seed-noah', 'seed', 'Subway Bloom (hook pocket)',
   'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-8.mp3', 8,
   'Would you rap on this or sing? Tell me if the bounce is there.',
   now() - interval '5 hours');

insert into feedback_reviews (id, track_id, reviewer_id, body, reaction, created_at) values
  ('fbr-1', 'fb-2', 'seed-eden', 'Tone is rich. Cut 4 seconds off the intro and the first line hits harder.', '🔥', now() - interval '1 hour'),
  ('fbr-2', 'fb-1', 'seed-kofi', 'Lift is there but the last bar feels crowded. Leave space for the next section.', '👀', now() - interval '20 minutes');
