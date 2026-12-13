-- =============================================================================
-- Migration 13: the notifications panel in Administración
-- =============================================================================
-- Apply ONCE, AFTER migration 12 (20261213180000_file_previews.sql), by
-- pasting this whole file into Supabase's SQL Editor and pressing "Run".
-- See supabase/README.md, section 13.
--
-- Like the earlier migrations, everything runs inside one transaction
-- (BEGIN ... COMMIT): if any line fails, nothing at all is changed.
--
-- What it changes (decision of 13 Dec 2026, late night, "A notifications
-- panel", see DECISIONS.md):
--   1. notification_events: one row per thing a CLIENT did. Seven kinds:
--        comment  a comment on a news post
--        chat     a message in a state chat (not the hidden board)
--        dudas    "Mis dudas" saved with a different text
--        tick     a step ticked in Mi expediente
--        cv       the CV sent to the team (first time or again)
--        state    a state chosen on the map
--        name     the name step finished (first time only)
--      A row stores who, what kind, when, and a link to the row it came
--      from. It never stores what the client wrote: the panel reads the
--      comment's or message's text live from its own table.
--      Every link is "on delete cascade" (when the linked row is deleted,
--      the event goes with it): deleting a comment, a message, a sent CV or
--      the client's account removes its events, and unticking a step
--      removes that tick's event.
--   2. Triggers (code the database runs by itself when a row changes)
--      write the events, so the website can't forget or fake one. Only
--      when the logged-in person is a client acting on their own data:
--      admins' actions, and your own work in the SQL Editor, create none.
--   3. notification_reads: "read", kept per admin. One row = this admin
--      has read this event. Each admin sees and adds only their own rows;
--      nobody changes or deletes one. Clients see nothing.
--   4. Four functions for the panel, run with the CALLER's rights
--      ("SECURITY INVOKER"), so every RLS rule still applies and a client
--      calling them gets nothing and changes nothing:
--        public.admin_notifications(before_id)     a page of 50 events
--        public.admin_unread_notifications()        the unread ones (the tile)
--        public.mark_notifications_read(ids)        mark some as read
--        public.mark_all_notifications_read(up_to)  mark all up to one event
--
-- Who can do what with the new tables, through the website:
--   - notification_events: admins read all. Nobody adds, changes or
--     deletes (no grant at all except reading).
--   - notification_reads: an admin reads and adds their own; nobody else
--     anything. No change, no delete.
--   - logged-out visitors: nothing.
--
-- The site that is live before this migration keeps working: it doesn't
-- know the new tables. The NEW site asks for them on /admin, so apply this
-- migration BEFORE merging the website change.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. notification_events
-- -----------------------------------------------------------------------------
-- id: a counting number, so a newer event always has a bigger id ("generated
--   always": the database picks it, nobody can send one).
-- One link column per kind of source row; the check below makes each kind
-- fill exactly its own one:
--   comment_id    -> news_comments
--   message_id    -> community_posts (a chat message)
--   item_id       -> progress, the tick itself (with client_id: progress is
--                    keyed by user and step)
--   cv_client_id  -> cv_submissions (keyed by the client)
--   state         the state code that was chosen (not a link: the sentence
--                 "eligió …" stays true if an admin changes the state later)
-- dudas and name have no extra link: they belong to the client's own rows
-- (client_dudas, profiles), which go only with the account, like client_id.
create table public.notification_events (
  id            bigint generated always as identity primary key,
  client_id     uuid not null references public.profiles (id) on delete cascade,
  kind          text not null
                check (kind in ('comment', 'chat', 'dudas', 'tick', 'cv', 'state', 'name')),
  created_at    timestamptz not null default now(),
  comment_id    uuid references public.news_comments (id) on delete cascade,
  message_id    uuid references public.community_posts (id) on delete cascade,
  item_id       uuid,
  cv_client_id  uuid references public.cv_submissions (user_id) on delete cascade,
  state         public.state_code,
  -- The tick: when the client unticks the step (deletes the progress row),
  -- this event goes too. (A row without item_id isn't checked here.)
  constraint notification_events_tick_fkey
    foreign key (client_id, item_id) references public.progress (user_id, item_id)
    on delete cascade,
  constraint notification_events_one_link check (
        (comment_id   is not null) = (kind = 'comment')
    and (message_id   is not null) = (kind = 'chat')
    and (item_id      is not null) = (kind = 'tick')
    and (cv_client_id is not null) = (kind = 'cv')
    and (state        is not null) = (kind = 'state')
    and (cv_client_id is null or cv_client_id = client_id)
  )
);
comment on table public.notification_events is
  'Things clients did, for the admins'' notifications panel. Written only by triggers; '
  'admins read; nobody changes or deletes through the website. Never holds what the client wrote.';

-- "The name step finished" counts only once per client: a unique rule on
-- (client_id) for the rows of kind 'name' only.
create unique index notification_events_one_name
  on public.notification_events (client_id) where kind = 'name';

-- An "index" is a sorted lookup list. These let a delete (a comment, a
-- message, a tick, a CV, an account) find its events without reading the
-- whole table.
create index notification_events_client_idx  on public.notification_events (client_id, item_id);
create index notification_events_comment_idx on public.notification_events (comment_id) where comment_id is not null;
create index notification_events_message_idx on public.notification_events (message_id) where message_id is not null;
create index notification_events_cv_idx      on public.notification_events (cv_client_id) where cv_client_id is not null;

alter table public.notification_events enable row level security;

revoke all on public.notification_events from public, anon, authenticated;
grant select on public.notification_events to authenticated;
-- No insert, update or delete for the website: only the triggers write.

create policy "notification_events: admins read"
  on public.notification_events for select to authenticated
  using ((select private.is_admin()));

-- -----------------------------------------------------------------------------
-- 2. notification_reads: "read", per admin
-- -----------------------------------------------------------------------------
-- admin_id is always the logged-in admin (the default; the website can't
-- send it). read_at is set by the database.
create table public.notification_reads (
  admin_id  uuid not null default auth.uid()
            references public.profiles (id) on delete cascade,
  event_id  bigint not null
            references public.notification_events (id) on delete cascade,
  read_at   timestamptz not null default now(),
  primary key (admin_id, event_id)
);
comment on table public.notification_reads is
  'Which events each admin has read. Own rows only; nobody changes or deletes one.';

-- Serves "delete the read marks of a deleted event".
create index notification_reads_event_idx on public.notification_reads (event_id);

alter table public.notification_reads enable row level security;

revoke all on public.notification_reads from public, anon, authenticated;
grant select           on public.notification_reads to authenticated;
grant insert (event_id) on public.notification_reads to authenticated;
-- No update and no delete: a read mark stays.

create policy "notification_reads: admins read own"
  on public.notification_reads for select to authenticated
  using (admin_id = (select auth.uid()) and (select private.is_admin()));
create policy "notification_reads: admins add own"
  on public.notification_reads for insert to authenticated
  with check (admin_id = (select auth.uid()) and (select private.is_admin()));

-- -----------------------------------------------------------------------------
-- 3. The triggers that write the events
-- -----------------------------------------------------------------------------
-- They run AFTER the client's own row is saved. "SECURITY DEFINER": they run
-- with the rights of their owner (you), because the client has no right to
-- add events. As everywhere: a fixed, empty search_path (every name written
-- in full), and they take no user ID.
--
-- Each one first asks "is the logged-in person a client acting on their own
-- row?": auth.uid() must be the row's owner, and not an admin. In the SQL
-- Editor auth.uid() is empty, so nothing is recorded.

-- A comment on a news post. is_staff ("Equipo MNL") is set by the database
-- when the author is an admin; checked too, to be safe.
create function private.note_news_comment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_staff
     or new.author_id is distinct from (select auth.uid())
     or private.is_admin() then
    return null;
  end if;
  insert into public.notification_events (client_id, kind, comment_id)
  values (new.author_id, 'comment', new.id);
  return null;
end;
$$;

create trigger note_news_comment
  after insert on public.news_comments
  for each row execute function private.note_news_comment();

-- A message in a state chat (a community post WITH a state; the board,
-- without a state, is hidden and records nothing).
create function private.note_chat_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.state is null
     or new.is_staff
     or new.author_id is distinct from (select auth.uid())
     or private.is_admin() then
    return null;
  end if;
  insert into public.notification_events (client_id, kind, message_id)
  values (new.author_id, 'chat', new.id);
  return null;
end;
$$;

create trigger note_chat_message
  after insert on public.community_posts
  for each row execute function private.note_chat_message();

-- "Mis dudas" saved, only when the text is different from before (the
-- first save: when it isn't empty).
create function private.note_dudas()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.user_id is distinct from (select auth.uid()) or private.is_admin() then
    return null;
  end if;
  if tg_op = 'INSERT' and new.body = '' then
    return null;
  end if;
  if tg_op = 'UPDATE' and new.body is not distinct from old.body then
    return null;
  end if;
  insert into public.notification_events (client_id, kind)
  values (new.user_id, 'dudas');
  return null;
end;
$$;

create trigger note_dudas
  after insert or update on public.client_dudas
  for each row execute function private.note_dudas();

-- A step ticked (a new progress row; unticking deletes the row, and the
-- event with it).
create function private.note_tick()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.user_id is distinct from (select auth.uid()) or private.is_admin() then
    return null;
  end if;
  insert into public.notification_events (client_id, kind, item_id)
  values (new.user_id, 'tick', new.item_id);
  return null;
end;
$$;

create trigger note_tick
  after insert on public.progress
  for each row execute function private.note_tick();

-- The CV sent: the first send adds the row, every later send changes it.
create function private.note_cv()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.user_id is distinct from (select auth.uid()) or private.is_admin() then
    return null;
  end if;
  insert into public.notification_events (client_id, kind, cv_client_id)
  values (new.user_id, 'cv', new.user_id);
  return null;
end;
$$;

create trigger note_cv
  after insert or update on public.cv_submissions
  for each row execute function private.note_cv();

-- On the client's own profile:
--   - a state chosen on the map: main_state goes from empty to a state
--   - the name step finished: first_name goes from empty to filled, only
--     the first time (the unique rule of section 1 keeps one per client;
--     "on conflict do nothing" skips the rest without an error)
create function private.note_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.id is distinct from (select auth.uid()) or private.is_admin() then
    return null;
  end if;
  if old.main_state is null and new.main_state is not null then
    insert into public.notification_events (client_id, kind, state)
    values (new.id, 'state', new.main_state);
  end if;
  if coalesce(btrim(old.first_name, E' \t\r\n'), '') = ''
     and coalesce(btrim(new.first_name, E' \t\r\n'), '') <> '' then
    insert into public.notification_events (client_id, kind)
    values (new.id, 'name')
    on conflict (client_id) where kind = 'name' do nothing;
  end if;
  return null;
end;
$$;

create trigger note_profile
  after update on public.profiles
  for each row execute function private.note_profile();

-- Nobody may call these directly (the database runs them).
revoke all on function private.note_news_comment() from public, anon, authenticated;
revoke all on function private.note_chat_message() from public, anon, authenticated;
revoke all on function private.note_dudas()        from public, anon, authenticated;
revoke all on function private.note_tick()         from public, anon, authenticated;
revoke all on function private.note_cv()           from public, anon, authenticated;
revoke all on function private.note_profile()      from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 4. The panel's functions
-- -----------------------------------------------------------------------------
-- All four: "SECURITY INVOKER" (the caller's own rights: a client reads no
-- events and so gets nothing back and marks nothing), a fixed, empty
-- search_path, and no user ID as an argument.

-- A page of 50 events, newest first, before the event before_id (empty: the
-- newest). With each: whether the caller has read it, and the details the
-- panel shows, read LIVE from their sources (nothing is copied):
--   the client's names and email, the client's current state,
--   for a comment: the post's id, title and state, and the start of the
--     comment (300 characters),
--   for a chat message: the chat's state and the start of the message,
--   for a chosen state: the state that was chosen.
create function public.admin_notifications(before_id bigint default null)
returns table (
  id             bigint,
  kind           text,
  created_at     timestamptz,
  is_read        boolean,
  client_id      uuid,
  first_name     text,
  last_names     text,
  email          text,
  client_state   text,
  post_id        uuid,
  post_title     text,
  post_state     text,
  message_state  text,
  excerpt        text,
  chosen_state   text
)
language sql
stable
security invoker
set search_path = ''
as $$
  select e.id, e.kind, e.created_at,
         exists (select 1 from public.notification_reads r
                  where r.event_id = e.id and r.admin_id = (select auth.uid())),
         e.client_id, p.first_name, p.last_names, p.email, p.main_state::text,
         c.post_id, n.title, n.state::text, m.state::text,
         left(coalesce(c.body, m.body), 300),
         e.state::text
    from public.notification_events e
    left join public.profiles p        on p.id = e.client_id
    left join public.news_comments c   on c.id = e.comment_id
    left join public.news_posts n      on n.id = c.post_id
    left join public.community_posts m on m.id = e.message_id
   where before_id is null or e.id < before_id
   order by e.id desc
   limit 50;
$$;
comment on function public.admin_notifications(bigint) is
  'Notifications panel: 50 events before before_id (empty: the newest), with read/unread for the caller. '
  'Caller''s rights: only admins get rows.';

-- The caller's unread events, newest first (only what the tile needs to
-- count them). At most 1,000 (the website says "más de …" then).
create function public.admin_unread_notifications()
returns table (id bigint, kind text, created_at timestamptz, client_id uuid)
language sql
stable
security invoker
set search_path = ''
as $$
  select e.id, e.kind, e.created_at, e.client_id
    from public.notification_events e
   where not exists (select 1 from public.notification_reads r
                      where r.event_id = e.id and r.admin_id = (select auth.uid()))
   order by e.id desc
   limit 1000;
$$;
comment on function public.admin_unread_notifications() is
  'The caller''s unread events (at most 1,000), for the count on /admin. Caller''s rights.';

-- Marks the given events as read for the caller. Events already read, or
-- that the caller can't see, are skipped. Returns how many were marked.
create function public.mark_notifications_read(ids bigint[])
returns integer
language sql
security invoker
set search_path = ''
as $$
  with marked as (
    insert into public.notification_reads (event_id)
    select e.id from public.notification_events e
     where e.id = any (ids)
    on conflict do nothing
    returning 1
  )
  select count(*)::integer from marked;
$$;
comment on function public.mark_notifications_read(bigint[]) is
  'Marks these events as read for the caller only. Caller''s rights.';

-- "Marcar todo como leído": marks every event up to up_to (the newest one
-- the panel shows) as read for the caller. Events that arrived after the
-- panel loaded stay unread.
create function public.mark_all_notifications_read(up_to bigint)
returns integer
language sql
security invoker
set search_path = ''
as $$
  with marked as (
    insert into public.notification_reads (event_id)
    select e.id from public.notification_events e
     where e.id <= up_to
       and not exists (select 1 from public.notification_reads r
                        where r.event_id = e.id and r.admin_id = (select auth.uid()))
    on conflict do nothing
    returning 1
  )
  select count(*)::integer from marked;
$$;
comment on function public.mark_all_notifications_read(bigint) is
  'Marks every event up to up_to as read for the caller only. Caller''s rights.';

revoke all on function public.admin_notifications(bigint)          from public, anon, authenticated;
revoke all on function public.admin_unread_notifications()          from public, anon, authenticated;
revoke all on function public.mark_notifications_read(bigint[])     from public, anon, authenticated;
revoke all on function public.mark_all_notifications_read(bigint)   from public, anon, authenticated;
grant execute on function public.admin_notifications(bigint)        to authenticated;
grant execute on function public.admin_unread_notifications()        to authenticated;
grant execute on function public.mark_notifications_read(bigint[])   to authenticated;
grant execute on function public.mark_all_notifications_read(bigint) to authenticated;

commit;
