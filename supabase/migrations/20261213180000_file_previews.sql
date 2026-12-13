-- =============================================================================
-- Migration 12: real previews of files (PDFs, videos, Mis documentos)
-- =============================================================================
-- Apply ONCE, after migrations 1 to 11, by pasting this whole file into
-- Supabase's SQL Editor and pressing "Run". See supabase/README.md.
--
-- Like the earlier migrations, everything runs inside one transaction
-- (BEGIN ... COMMIT): if any line fails, nothing at all is changed, the
-- storage part included.
--
-- What it changes (decision of 13 Dec 2026, late night, "Real previews of
-- files", see DECISIONS.md). A "preview" is a small picture (about 480 px,
-- JPEG) made in the admin's browser: a photo's small copy (as since
-- migration 6), a PDF's first page, or a frame of a video.
--   1. news_attachments.thumb_path may now also belong to a PDF or a video
--      (until now: photos only). Same place and name rule as migration 6:
--      "<post id>/<random uuid>.jpg" in the bucket news-files, also for a
--      video (whose own file is in news-videos). The read rule of
--      news-files (migration 6) already lets a client read the thumb_path
--      of any row they can read, so no storage rule changes for news.
--   2. client_documents.thumb_path (new): a document's first page, at
--      "<client id>/<random uuid>.jpg" in the bucket client-files.
--   3. thumb_path is "set once" on both tables: admins may fill in an
--      empty one later ("Crear vista previa" for files uploaded before this
--      migration), but nobody can change or remove it once it is set.
--      Clients can't set it at all (only admins add or change these rows).
--   4. STORAGE (last section): the bucket client-files also takes JPEG
--      pictures; admins may upload "<client id>/<uuid>.jpg" there; a client
--      reads a picture only when it is the thumb_path of a client_documents
--      row they can read (so: their own, while paid). Admins read all.
--
-- What it does NOT change: who sees a file. A preview is readable exactly
-- when its file is, by the same people. A picture without a row is
-- invisible to clients.
--
-- The site that is live before this migration keeps working with it: it
-- never asks for client_documents.thumb_path, and its news rows simply have
-- no previews for PDFs and videos. The NEW site asks for
-- client_documents.thumb_path, so apply this migration BEFORE merging the
-- website change, or Mis documentos stops loading.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. news_attachments: previews for PDFs and videos too
-- -----------------------------------------------------------------------------
-- Migration 6's rule, without "kind = 'image'": empty, or all of these
--   - "<post id>/<random uuid>.jpg", lowercase, like path
--   - in this row's own post's folder
--   - never the file itself
alter table public.news_attachments
  drop constraint news_attachments_thumb_path_format;
alter table public.news_attachments
  add constraint news_attachments_thumb_path_format check (
    thumb_path is null
    or (
      thumb_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
      and split_part(thumb_path, '/', 1) = post_id::text
      and thumb_path <> path
    )
  );

comment on column public.news_attachments.thumb_path is
  'Optional: the preview (about 480 px, JPEG) in the bucket news-files: a photo''s small copy, '
  'a PDF''s first page or a video''s frame. Readable exactly when the row is. Set once; never changed.';

-- -----------------------------------------------------------------------------
-- 2. client_documents.thumb_path
-- -----------------------------------------------------------------------------
-- "unique": two rows can never point to the same picture.
alter table public.client_documents
  add column thumb_path text unique;

-- Empty, or all of these:
--   - "<this client's id>/<random uuid>.jpg", lowercase, like path
--   - never the PDF itself (which ends in .pdf anyway)
alter table public.client_documents
  add constraint client_documents_thumb_path_format check (
    thumb_path is null
    or (
      thumb_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
      and split_part(thumb_path, '/', 1) = user_id::text
      and thumb_path <> path
    )
  );

comment on column public.client_documents.thumb_path is
  'Optional: the PDF''s first page (about 480 px, JPEG) in the bucket client-files. '
  'Readable exactly when the row is. Set once; never changed.';

-- -----------------------------------------------------------------------------
-- 3. thumb_path is set once
-- -----------------------------------------------------------------------------
-- A trigger is code the database runs by itself when a row changes. This
-- one refuses any change of a thumb_path that is already set (to another
-- picture, or back to empty). An empty one may be filled in once.
-- It uses only the column thumb_path, which both tables have.
create function private.keep_thumb_path()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.thumb_path is not null and new.thumb_path is distinct from old.thumb_path then
    raise exception 'thumb_path is set once and can''t be changed'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

-- Nobody may call it directly (the database runs it).
revoke all on function private.keep_thumb_path() from public, anon, authenticated;

create trigger keep_news_attachment_thumb_path
  before update of thumb_path on public.news_attachments
  for each row execute function private.keep_thumb_path();
create trigger keep_client_document_thumb_path
  before update of thumb_path on public.client_documents
  for each row execute function private.keep_thumb_path();

-- Grants: the website may send thumb_path when it adds a row, and change it
-- later (only from empty, see the trigger). Logged-out visitors get nothing.
--   - news_attachments: insert was granted in migration 6; update was
--     sort_order only (migration 5), now also thumb_path. The rule
--     "news_attachments: admins update" (migration 5) keeps it to admins.
--   - client_documents: no update at all until now (migration 8). Now only
--     thumb_path, with a new rule that keeps it to admins.
grant update (thumb_path) on public.news_attachments to authenticated;
grant insert (thumb_path) on public.client_documents to authenticated;
grant update (thumb_path) on public.client_documents to authenticated;

-- Change (only thumb_path can be sent, see the grants): admins only. A
-- client's update finds no row, so nothing changes.
create policy "client_documents: admins add a preview"
  on public.client_documents for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- =============================================================================
-- 4. STORAGE: the bucket client-files
-- =============================================================================
-- The bucket also takes JPEG pictures (the previews). Still private, still
-- at most 10 MB per file.
update storage.buckets
   set allowed_mime_types = array['application/pdf', 'image/jpeg']
 where id = 'client-files';

-- Read: the same rule as in migration 8, with one addition: a file may also
-- be the preview (thumb_path) of a client_documents row the reader can
-- read. That row's own rule (migration 8) checks that it is the reader's
-- own and that they are paid. Admins read every file. ALTER POLICY changes
-- only the condition; the rule's name, command (read) and role stay.
alter policy "client-files: read own documents, admins read all"
  on storage.objects
  using (
    bucket_id = 'client-files'
    and (
      (select private.is_admin())
      or exists (
        select 1 from public.client_documents d
         where d.path = objects.name
            or d.thumb_path = objects.name
      )
    )
  );

-- Upload: admins only, to "<an existing profile's id>/<uuid>.pdf" (the
-- document) or "<an existing profile's id>/<uuid>.jpg" (its preview).
alter policy "client-files: admins upload"
  on storage.objects
  with check (
    bucket_id = 'client-files'
    and (select private.is_admin())
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|jpg)$'
    and exists (
      select 1 from public.profiles p
       where p.id::text = (storage.foldername(objects.name))[1]
    )
  );

-- (Delete stays "admins only", from migration 8. Still no rule to replace
-- or move a file.)

commit;
