-- =============================================================================
-- Migration 9: videos in Novedades posts, and comments on Novedades posts
-- =============================================================================
-- Apply ONCE, after migrations 1 to 8, by pasting this whole file into
-- Supabase's SQL Editor and pressing "Run". See supabase/README.md.
--
-- Like the earlier migrations, everything runs inside one transaction
-- (BEGIN ... COMMIT): if any line fails, nothing at all is changed, the
-- storage part included.
--
-- What it changes (decisions of 30 Nov 2026, see DECISIONS.md):
--   1. news_attachments may also be a video (kind 'video', path ending
--      .mp4 or .mov). The ending always matches the kind.
--   2. news_comments: comments under a Novedades post. Only paid members
--      and admins read and write them, and only on posts they can read
--      (the news rule decides, through RLS). The database sets the author,
--      the shown name, "Equipo MNL" and the date. Members delete their own,
--      admins delete any, nobody edits.
--   3. The posting speed limit (migration 4: 5 a minute, 100 in 24 hours)
--      now counts the board, the chats AND the comments together. Admins
--      stay exempt.
--   4. STORAGE (last section): a private bucket "news-videos" (50 MB, MP4
--      and MOV only), with the same kind of rules as news-files:
--        - a client reads a video only when a news_attachments row of kind
--          'video' with exactly that path exists and they can read that
--          row (so: they can see its post)
--        - admins read every file in the bucket
--        - only admins upload and delete
--        - nobody replaces or moves a file (no update rule), like
--          client-files
--
-- No new function is created. Two existing trigger functions are reused
-- (a trigger is code the database runs by itself when a row is added):
--   - private.set_community_post_author() now also fills in new comments
--   - private.limit_community_post_rate() is rewritten in place to count
--     comments too
-- Neither takes a user ID, and nobody may call them directly.
--
-- The site that is live before this migration keeps working with it: it
-- never asks for videos or comments. The NEW site asks for comment counts
-- in the Novedades list, so apply this migration BEFORE merging the website
-- change, or the list stops loading.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. news_attachments: videos
-- -----------------------------------------------------------------------------
-- The three rules of migration 5 are replaced by the same rules with videos
-- added. Every row that already exists (photos and PDFs) still follows them.

-- The kind: photo, PDF or video. (Postgres named migration 5's rule
-- "news_attachments_kind_check" by itself.)
alter table public.news_attachments
  drop constraint news_attachments_kind_check;
alter table public.news_attachments
  add constraint news_attachments_kind_check
  check (kind in ('image', 'pdf', 'video'));

-- The path is "<this post's id>/<random uuid>.<ending>", nothing else.
alter table public.news_attachments
  drop constraint news_attachments_path_format;
alter table public.news_attachments
  add constraint news_attachments_path_format check (
    path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|pdf|mp4|mov)$'
    and split_part(path, '/', 1) = post_id::text
  );

-- The ending matches the kind: .pdf is a pdf, .mp4 and .mov are videos,
-- the others (.jpg, .png, .webp) are photos.
alter table public.news_attachments
  drop constraint news_attachments_kind_matches_path;
alter table public.news_attachments
  add constraint news_attachments_kind_matches_path check (
    (kind = 'pdf') = (path like '%.pdf')
    and (kind = 'video') = (path ~ '\.(mp4|mov)$')
  );

comment on table public.news_attachments is
  'Photos, PDFs and videos of news posts. Photos and PDFs are in the storage bucket news-files, '
  'videos in news-videos, at "path". Visible exactly when the post is visible; written by admins only.';

-- (thumb_path, migration 6, is for photos only, so a video never has one.
-- Grants and rules on the table stay as in migrations 5 and 6.)

-- -----------------------------------------------------------------------------
-- 2. news_comments
-- -----------------------------------------------------------------------------
-- Deleting a post deletes its comments; deleting a login deletes its profile
-- and, with it, its comments ("on delete cascade").
create table public.news_comments (
  id           uuid primary key default gen_random_uuid(),
  post_id      uuid not null references public.news_posts (id) on delete cascade,
  author_id    uuid not null references public.profiles (id) on delete cascade,
  author_name  text not null,                    -- e.g. 'María G.', fixed at posting time
  is_staff     boolean not null default false,   -- true = "Equipo MNL"
  body         text not null                     -- plain text, never shown as HTML
               check (body = btrim(body, E' \t\r\n')
                      and char_length(body) between 1 and 2000),
  created_at   timestamptz not null default now()
);
comment on table public.news_comments is
  'Comments under news posts. author_id, author_name, is_staff and created_at are set by the database. '
  'Readable and writable by paid members and admins, only on posts they can read.';
comment on column public.news_comments.author_name is
  'First word of first_name + initial of last_names, at posting time. Never email or full name.';
comment on column public.news_comments.is_staff is
  'True when the author was an admin at posting time ("Equipo MNL"). Set by the database only.';

-- An "index" is a sorted lookup list that lets the database find rows
-- without reading the whole table.
-- This one serves "the comments of this post, oldest first" and the counts
-- in the Novedades list.
create index news_comments_post_id_created_at_idx
  on public.news_comments (post_id, created_at);
-- This one serves the speed limit (section 3): "this author's posts and
-- comments in the last minute / the last 24 hours".
create index news_comments_author_created_at_idx
  on public.news_comments (author_id, created_at desc);

-- The author, the name, "Equipo MNL" and the date: the same trigger function
-- as community posts (migrations 2 and 4).
--
-- BOTH community_posts AND news_comments use
-- private.set_community_post_author(). A future change to that function must
-- work for both tables: it may only use columns both have (author_id,
-- author_name, is_staff, body, created_at).
create trigger set_news_comment_author
  before insert on public.news_comments
  for each row execute function private.set_community_post_author();

-- (The speed-limit trigger is added in section 3. Triggers on one table run
-- in alphabetical order, so "limit_news_comment_rate" runs before
-- "set_news_comment_author", like on community_posts.)

alter table public.news_comments enable row level security;

-- Grants ("Automatically expose new tables" is off in this project, so
-- nothing is reachable until it is granted here):
--   - logged-out visitors: nothing
--   - logged in: read, delete, and add sending only post_id and body. Not
--     the author, the name, "Equipo MNL", the date or the id. No update.
-- The policies below then decide which rows.
revoke all on public.news_comments from public, anon, authenticated;
grant select, delete on public.news_comments to authenticated;
grant insert (post_id, body) on public.news_comments to authenticated;

-- Read: paid members and admins (has_paid_access() includes admins), only
-- on posts they can read. The EXISTS runs with the reader's rights, so the
-- news_posts rule (migration 2) decides: published, date has come,
-- paid_only, the reader's state. Admins see every post, so they see every
-- comment. Free members see no comments at all.
create policy "news_comments: paid read on visible posts"
  on public.news_comments for select to authenticated
  using (
    (select private.has_paid_access())
    and exists (select 1 from public.news_posts p where p.id = news_comments.post_id)
  );

-- Comment: paid members and admins, always as themselves (the trigger has
-- already set author_id to the logged-in user when this is checked), and
-- only on a post they can read.
create policy "news_comments: paid comment as themselves on visible posts"
  on public.news_comments for insert to authenticated
  with check (
    (select private.has_paid_access())
    and author_id = (select auth.uid())
    and exists (select 1 from public.news_posts p where p.id = news_comments.post_id)
  );

-- Delete: a paid member their own comments; admins any comment.
create policy "news_comments: paid delete own, admins delete any"
  on public.news_comments for delete to authenticated
  using (
    (select private.is_admin())
    or (
      (select private.has_paid_access())
      and author_id = (select auth.uid())
    )
  );

-- No update rule and no update grant: nobody edits a comment.

-- -----------------------------------------------------------------------------
-- 3. Speed limit: posts, chat messages and comments together
-- -----------------------------------------------------------------------------
-- The same function as migration 4, rewritten in place ("create or
-- replace" keeps its owner and its rights), with one change: it counts the
-- author's community posts (board and chats) AND news comments together.
-- At most 5 in a minute and 100 in 24 hours. Admins are exempt.
--
-- Everything else stays as it was:
--   - "SECURITY DEFINER": the count must include ALL of the author's own
--     posts and comments, also ones the reading rules no longer show them
--     (their old state's chat, comments on a post that is now hidden)
--   - a fixed, empty search_path, so every name is written in full
--   - it takes no user ID: it only ever counts the person who is posting
--   - the same lock name as before, so a post and a comment sent at the
--     same instant by the same person also wait for each other
--   - the same error code, 'PT429' ("429 Too Many Requests"), which the
--     website turns into Spanish
--
-- BOTH community_posts AND news_comments use this function as a trigger. A
-- future change must work for both tables.
create or replace function private.limit_community_post_rate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  me         uuid := (select auth.uid());
  in_minute  bigint;
  in_day     bigint;
begin
  -- Nobody logged in (you in the SQL Editor) or an admin: no limit.
  if me is null or private.is_admin() then
    return new;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('community_posts:' || me::text, 0));

  select count(*) filter (where x.created_at > now() - interval '1 minute'),
         count(*)
    into in_minute, in_day
    from (
      select p.created_at from public.community_posts p
       where p.author_id = me
         and p.created_at > now() - interval '24 hours'
      union all
      select c.created_at from public.news_comments c
       where c.author_id = me
         and c.created_at > now() - interval '24 hours'
    ) x;

  if in_minute >= 5 or in_day >= 100 then
    raise exception 'Too many posts: at most 5 a minute and 100 in 24 hours.'
      using errcode = 'PT429';
  end if;
  return new;
end;
$$;

-- BOTH community_posts AND news_comments use
-- private.limit_community_post_rate() (see above).
create trigger limit_news_comment_rate
  before insert on public.news_comments
  for each row execute function private.limit_community_post_rate();

-- Nobody may call the trigger functions directly. (They already couldn't;
-- said again here so this file alone shows it.)
revoke all on function private.limit_community_post_rate() from public, anon, authenticated;
revoke all on function private.set_community_post_author() from public, anon, authenticated;

-- The same warning, kept on the functions themselves in the database (it
-- shows up wherever Supabase lists them):
comment on function private.set_community_post_author() is
  'Trigger for community_posts AND news_comments: sets author_id, author_name, is_staff, created_at '
  'and trims body. A change must work for both tables.';
comment on function private.limit_community_post_rate() is
  'Trigger for community_posts AND news_comments: at most 5 posts and comments a minute and 100 in '
  '24 hours, together; admins exempt. A change must work for both tables.';

-- =============================================================================
-- 4. STORAGE: the bucket "news-videos" and its rules on storage.objects
-- =============================================================================
-- Supabase keeps every stored file as one row of storage.objects (bucket_id
-- = the bucket, name = the path). The Storage service reads and writes that
-- table with the logged-in person's own role, so these RLS rules decide who
-- may download, list, make a signed link for, upload or delete a file.
--
-- On purpose, this section does NOT:
--   - switch RLS on for storage.objects: Supabase already has it on, and
--     only the table's owner (Supabase's storage role, not you) could
--     change that
--   - grant or revoke anything on storage.objects: Supabase manages those
--     grants itself; the rules below are what limit access
--   - add a rule to change ("update") files: with no such rule, nobody can
--     replace a video or move it to another path, admins included
--
-- Supabase also has one upload limit for the whole project (Storage →
-- Settings). A bucket can't take bigger files than that, so it must be at
-- least 50 MB too.

-- The bucket: private (no public links; every download needs a login or a
-- signed link), at most 50 MB per file, MP4 and MOV only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'news-videos',
  'news-videos',
  false,
  52428800,  -- 50 MB = 50 × 1024 × 1024 bytes
  array['video/mp4', 'video/quicktime']
);

-- Read (download, signed links, listing a folder):
--   - admins: every file in the bucket, also one whose row is gone, so
--     they can still find and delete it
--   - everyone else: only a file with a news_attachments row of kind
--     'video' and exactly that path. That row's own rule (migration 5)
--     checks that the reader can see the post. A file without a row is
--     invisible to clients, also when listing the post's folder.
-- Comparing two texts (path = name) can never fail, whatever the name.
create policy "news-videos: read attached videos, admins read all"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'news-videos'
    and (
      (select private.is_admin())
      or exists (
        select 1 from public.news_attachments a
         where a.path = objects.name
           and a.kind = 'video'
      )
    )
  );

-- Upload: admins only, and only to "<an existing post's id>/<uuid>.mp4|mov".
-- The folder is compared as text (p.id::text = ...), so a name that isn't a
-- uuid is simply refused, never an error.
create policy "news-videos: admins upload"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'news-videos'
    and (select private.is_admin())
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(mp4|mov)$'
    and exists (
      select 1 from public.news_posts p
       where p.id::text = (storage.foldername(objects.name))[1]
    )
  );

-- Delete: admins only.
create policy "news-videos: admins delete"
  on storage.objects for delete to authenticated
  using (bucket_id = 'news-videos' and (select private.is_admin()));

commit;
