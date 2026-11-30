-- =============================================================================
-- Migration 10: the new-note dot in Mi expediente, and the CV sent to the
-- MNL team
-- =============================================================================
-- Apply ONCE, after migrations 1 to 9, by pasting this whole file into
-- Supabase's SQL Editor and pressing "Run". See supabase/README.md.
--
-- Like the earlier migrations, everything runs inside one transaction
-- (BEGIN ... COMMIT): if any line fails, nothing at all is changed.
--
-- What it changes (decisions of 30 Nov 2026, see DECISIONS.md):
--   1. expediente_seen: when each client last saw their expediente (one
--      row per client). The database sets seen_at to now(), whatever the
--      website sends. A client adds and changes only their own row and
--      reads only their own; admins read all. Nobody deletes.
--   2. public.expediente_news(): the newest change an admin made in this
--      client's client layer (a note, or "aplica" / "no aplica") since the
--      client last saw their expediente. It takes NO arguments: it always
--      answers about the logged-in user only, and it runs with the
--      caller's own rights (SECURITY INVOKER), so every RLS rule still
--      applies. At most one row.
--   3. cv_submissions: the CV text a client sends to the MNL team, and the
--      form's data behind it (one row per client, replaced at each send).
--      The database trims the text and sets sent_at to now() on every add
--      and every change. Only paid clients add or change their own row and
--      read their own; admins read all and delete. Admins can't write a
--      client's text.
--
-- Everything is shown by the website as plain text, never as HTML.
-- No function here takes a user ID, and none returns another user's data.
--
-- The site that is live before this migration keeps working: it doesn't
-- know the new tables or the function. The NEW site asks for them on every
-- client page, so apply this migration BEFORE merging the website change.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Trigger functions
-- -----------------------------------------------------------------------------
-- A "trigger" is code the database runs by itself on every change. These
-- run with the caller's rights (not SECURITY DEFINER): they only tidy up the
-- row being written.

-- expediente_seen: seen_at is always the moment of the write.
create function private.set_seen_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.seen_at := now();
  return new;
end;
$$;

-- cv_submissions: trims the text (spaces, tabs, line breaks at both ends)
-- and sets sent_at to now(), on every add and every change.
create function private.tidy_cv_submission()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.body    := btrim(coalesce(new.body, ''), E' \t\r\n');
  new.sent_at := now();
  return new;
end;
$$;

-- Nobody may call these directly (the database runs them).
revoke all on function private.set_seen_at()        from public, anon, authenticated;
revoke all on function private.tidy_cv_submission() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2. expediente_seen: when the client last saw their expediente
-- -----------------------------------------------------------------------------
-- The website adds the row with only user_id (its own), and later changes
-- only seen_at, which the trigger replaces with now() anyway. So nobody can
-- set a date of their choice.
create table public.expediente_seen (
  user_id  uuid primary key default auth.uid()
           references public.profiles (id) on delete cascade,
  seen_at  timestamptz not null default now()
);
comment on table public.expediente_seen is
  'When each client last saw their expediente (for the new-note dot). '
  'seen_at is always set by the database. Own row only; admins read all.';

create trigger set_seen_at
  before insert or update on public.expediente_seen
  for each row execute function private.set_seen_at();

alter table public.expediente_seen enable row level security;

revoke all on public.expediente_seen from public, anon, authenticated;
grant select              on public.expediente_seen to authenticated;
grant insert (user_id)    on public.expediente_seen to authenticated;
grant update (seen_at)    on public.expediente_seen to authenticated;
-- No update on user_id: a row can never be moved to another user.
-- No delete: deleting the login deletes the row.

create policy "expediente_seen: read own, admins read all"
  on public.expediente_seen for select to authenticated
  using ((select private.is_admin()) or user_id = (select auth.uid()));
create policy "expediente_seen: add own"
  on public.expediente_seen for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "expediente_seen: change own"
  on public.expediente_seen for update to authenticated
  using      (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- 3. expediente_news(): what the dot shows
-- -----------------------------------------------------------------------------
-- "Something new" (DECISIONS.md, 30 Nov 2026) is a client_item_settings row
--   - of the logged-in client,
--   - for a step that isn't archived, of their CURRENT state and route,
--   - that has a note, or an explicit "aplica" / "no aplica",
--   - changed after the client last saw their expediente (no seen row:
--     everything counts as new).
-- Only for paid clients with a state and a route. Returns the newest such
-- step (its id, its block, when it changed), or nothing.
--
-- SECURITY INVOKER: it reads the tables with the caller's own rights, so
-- the RLS rules of client_item_settings, checklist_items, profiles and
-- expediente_seen all apply as usual. It takes no arguments.
create function public.expediente_news()
returns table (item_id uuid, block smallint, updated_at timestamptz)
language sql
stable
security invoker
set search_path = ''
as $$
  select s.item_id, i.block, s.updated_at
    from public.client_item_settings s
    join public.checklist_items i on i.id = s.item_id
    join public.profiles p on p.id = s.user_id
    left join public.expediente_seen v on v.user_id = s.user_id
   where s.user_id = (select auth.uid())
     and p.plan = 'paid'
     and p.main_state is not null
     and p.route is not null
     and i.state = p.main_state
     and i.route = p.route
     and not i.archived
     and (s.note is not null or s.applies is not null)
     and (v.seen_at is null or s.updated_at > v.seen_at)
   order by s.updated_at desc, s.item_id
   limit 1;
$$;
comment on function public.expediente_news() is
  'The newest client-layer change the logged-in client has not seen yet (new-note dot). '
  'No arguments; runs with the caller''s rights.';

revoke all on function public.expediente_news() from public, anon, authenticated;
grant execute on function public.expediente_news() to authenticated;

-- -----------------------------------------------------------------------------
-- 4. cv_submissions: the CV text and the form's data, sent to the MNL team
-- -----------------------------------------------------------------------------
-- body: the produced text, 1 to 100,000 characters after trimming. The
--   longest text the CV tool makes with its field limits needs about 59
--   periods with every field full to reach that.
-- data: the form behind it, as JSON (Postgres's "jsonb"): always an object,
--   at most 300,000 bytes as text. That allows the 100,000 characters with
--   accented letters (2 bytes each) and the field names around each period.
--   The website checks it like a draft saved on the device, because it
--   comes back to the browser.
-- sent_at: set by the database (the trigger), on every add and change.
create table public.cv_submissions (
  user_id  uuid primary key default auth.uid()
           references public.profiles (id) on delete cascade,
  body     text  not null check (char_length(body) between 1 and 100000),
  data     jsonb not null check (jsonb_typeof(data) = 'object'
                                 and octet_length(data::text) <= 300000),
  sent_at  timestamptz not null default now()
);
comment on table public.cv_submissions is
  'The CV text a paid client sent to the MNL team, and the form''s data behind it. '
  'One row per client. Client: own row only; admins read all and delete.';

create trigger tidy_cv_submission
  before insert or update on public.cv_submissions
  for each row execute function private.tidy_cv_submission();

alter table public.cv_submissions enable row level security;

revoke all on public.cv_submissions from public, anon, authenticated;
grant select                       on public.cv_submissions to authenticated;
grant insert (user_id, body, data) on public.cv_submissions to authenticated;
grant update (body, data)          on public.cv_submissions to authenticated;
grant delete                       on public.cv_submissions to authenticated;
-- No right on sent_at: it is always the database's own date.
-- No update on user_id: a row can never be moved to another user.

-- Read: a paid client their own; admins all.
-- (has_paid_access() includes admins, so an admin may use the tool for
-- their own row, like "Mis dudas".)
create policy "cv_submissions: paid read own, admins read all"
  on public.cv_submissions for select to authenticated
  using (
    (select private.is_admin())
    or (user_id = (select auth.uid()) and (select private.has_paid_access()))
  );
-- Write: only one's own row, with paid access. An admin can't write a
-- client's text.
create policy "cv_submissions: paid add own"
  on public.cv_submissions for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.has_paid_access()));
create policy "cv_submissions: paid change own"
  on public.cv_submissions for update to authenticated
  using      (user_id = (select auth.uid()) and (select private.has_paid_access()))
  with check (user_id = (select auth.uid()) and (select private.has_paid_access()));
-- Delete: admins only (a client can send again, never delete).
create policy "cv_submissions: admins delete"
  on public.cv_submissions for delete to authenticated
  using ((select private.is_admin()));

commit;
