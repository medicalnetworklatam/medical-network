-- =============================================================================
-- Migration 11: a pinned post in Novedades
-- =============================================================================
-- Apply ONCE, after migrations 1 to 10, by pasting this whole file into
-- Supabase's SQL Editor and pressing "Run". See supabase/README.md.
--
-- Like the earlier migrations, everything runs inside one transaction
-- (BEGIN ... COMMIT): if any line fails, nothing at all is changed.
--
-- What it changes (decision of 13 Dec 2026, late night, "A pinned post",
-- see DECISIONS.md):
--   1. news_posts.pinned: true = the post is pinned to the top of
--      Novedades. False by default, so every post that exists today stays
--      as it is. Several posts may be pinned.
--   2. The website may send pinned when it adds or changes a news post,
--      exactly like the other columns of the news form (migration 1's
--      column grants). Who may add or change a news post doesn't change:
--      the rules "news_posts: admins add" and "news_posts: admins change"
--      (migration 1) still let only admins do it, so clients can't pin or
--      unpin anything.
--
-- What it does NOT change: who sees a post. The reading rule (migration 2)
-- still decides it: published, its date has come, the reader's state or
-- all states, paid_only for paid members only. A pinned post of another
-- state, a hidden one or a scheduled one stays invisible to clients.
--
-- The site that is live before this migration keeps working: it doesn't
-- ask for pinned. The NEW site asks for pinned on Novedades and on every
-- admin news page, so apply this migration BEFORE merging the website
-- change.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. The new column
-- -----------------------------------------------------------------------------
alter table public.news_posts
  add column pinned boolean not null default false;
comment on column public.news_posts.pinned is
  'true = pinned to the top of Novedades (newest pinned first). Only changes the order, never who sees the post.';

-- -----------------------------------------------------------------------------
-- 2. The website may send it (the RLS rules keep it to admins)
-- -----------------------------------------------------------------------------
-- Column grants, like migration 1's for title, body, state, published_at,
-- published and paid_only. Logged-out visitors (anon) get nothing.
grant insert (pinned) on public.news_posts to authenticated;
grant update (pinned) on public.news_posts to authenticated;

commit;
