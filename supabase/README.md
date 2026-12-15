# Database setup (Supabase)

This folder holds the database for the client area, as plain SQL files. You
apply them by hand in Supabase's **SQL Editor**. Nothing here needs a key,
and Claude Code never connects to Supabase.

| File | What it is |
|---|---|
| `migrations/20261113120000_initial_schema.sql` | **Migration 1.** Creates the tables, switches on Row Level Security, and adds the access rules and the automatic profile. Run it **once**. Applied 14 Nov 2026. |
| `migrations/20261115120000_one_state_news_community.sql` | **Migration 2.** One state per user, news by state, first name and last names instead of one name field, and the community board. Removes `followed_states`. Run it **once**, after migration 1. |
| `migrations/20261116120000_checklist_own_state_route.sql` | **Migration 3.** Clients only read and tick the checklist for their own state and route. `is_admin` is changed only in the SQL Editor. Run it **once**, after migration 2. |
| `migrations/20261117120000_state_chat.sql` | **Migration 4.** The chat per Bundesland (a `state` field on `community_posts`), the "Equipo MNL" mark on admin posts, the posting speed limit, and no execute rights on Supabase's `rls_auto_enable()` for the website. Run it **once**, after migration 3. |
| `migrations/20261118120000_news_attachments.sql` | **Migration 5.** Photos and PDFs in Novedades posts: the table `news_attachments` and the private storage bucket `news-files`, with their rules. Run it **once**, after migration 4. |
| `migrations/20261118180000_news_thumbnails.sql` | **Migration 6.** Small copies of the photos in Novedades posts (`news_attachments.thumb_path`), readable exactly when their photo is. Run it **once**, after migration 5. |
| `migrations/20261120120000_checklist_templates.sql` | **Migration 7.** The checklist built from the owner's templates: the four routes, new step fields on `checklist_items`, and the tables `checklist_templates`, `client_item_settings` (the client layer), `client_details` and `client_dudas` ("Mis dudas"), with their rules. Run it **once**, after migration 6. |
| `migrations/20261121200000_client_documents.sql` | **Migration 8.** "Mis documentos": the table `client_documents` and the private storage bucket `client-files` (PDF only, 10 MB), with their rules. Run it **once**, after migration 7. |
| `migrations/20261130120000_news_videos_comments.sql` | **Migration 9.** Videos in Novedades posts (kind `video` in `news_attachments` and the private storage bucket `news-videos`, MP4 and MOV, 50 MB) and comments under Novedades posts (the table `news_comments`), with their rules. Comments count towards the posting speed limit. Run it **once**, after migration 8. |
| `migrations/20261130130000_expediente_seen_cv_submissions.sql` | **Migration 10.** The blue dot on "Mi expediente" (the table `expediente_seen` and the function `expediente_news()`, which takes no arguments) and the CV text a client sends to the MNL team (the table `cv_submissions`, with the form's data), with their rules. Run it **once**, after migration 9. |
| `migrations/20261213120000_news_pinned.sql` | **Migration 11.** A pinned post in Novedades: the column `news_posts.pinned` (false by default), which only admins can set. It changes only the order of Novedades, never who sees a post. Run it **once**, after migration 10. |
| `migrations/20261213180000_file_previews.sql` | **Migration 12.** Real previews of files: a small picture (first page or video frame) for PDFs and videos in Novedades (`news_attachments.thumb_path`) and for Mis documentos (`client_documents.thumb_path`, in the bucket `client-files`, which now also takes JPEG). A preview is readable exactly when its file is, and is set once, never changed. Run it **once**, after migration 11. |
| `migrations/20261213190000_admin_notifications.sql` | **Migration 13.** The notifications panel in Administración: the tables `notification_events` (what clients did, written only by the database's own triggers, read only by admins) and `notification_reads` ("read", per admin), and four functions for the panel. Run it **once**, after migration 12. |
| `content/` | **Checklist templates as SQL.** One file per Bundesland + route (e.g. `content/bw-medico_drittstaat.sql`), made by `npm run checklist-sql` from the owner's JSON in `content/checklists/`. Safe to run again (see section 16). Never edit these by hand. |
| `tests/rls_check.sql` | **The RLS test.** Proves that clients can't see or change each other's data and that admins can do their job. Run it as often as you like. |
| `templates/` | **Login emails and settings.** The Spanish invite and reset-password emails, plus the guide (`templates/README.md`) to the URL, password and email settings that logins need. |

A **migration** is one SQL file that changes the database one step forward.
They're numbered by date and time, and you apply them in that order. Once a
migration has been applied, never edit it. Any later change goes in a new
file with a newer date.

---

## 1. Apply migration 1 (once)

1. Open the Supabase dashboard and pick the project **mnl-client-area**.
2. In the left menu, open **SQL Editor**, then click **New query**.
3. In the repository, open
   `supabase/migrations/20261113120000_initial_schema.sql` and copy **all**
   of it. On GitHub, the "Copy raw file" button does this.
4. Paste it into the editor and click **Run**.
5. You should see **"Success. No rows returned"**.

If Supabase shows a warning about the query before running it, read it, and
then confirm to run it. The migration doesn't delete anything.

**If you get an error:** nothing was changed, because the whole file runs as
one unit: either everything is applied, or nothing is. Copy the error
message and send it to me. If the error says something **"already exists"**,
the migration was already applied before. Don't run it again.

**Check:** open **Table Editor**. You should see 6 tables: `checklist_items`,
`followed_states`, `news_posts`, `profiles`, `progress` and `routes`. None
of them should be marked "RLS disabled" / "Unrestricted".

## 2. Apply migration 2 (once)

Migration 2 makes these changes:
- `profiles`: `full_name` is replaced by `first_name` (nombre/s) and
  `last_names` (apellidos). A name already saved in `full_name` is moved into
  `first_name`; fix it by hand afterwards if needed (see "Handy SQL" below).
- A client may choose their state (`main_state`) **once**, while it is empty.
  After that, only an admin can change or clear it.
- News: clients only see posts for their own state, plus "all states" posts.
  A client with no state sees **no news at all**.
- `followed_states` is removed. The website never used it.
- New table `community_posts`: the community board.

Steps:
1. SQL Editor → **New query**.
2. Open `supabase/migrations/20261115120000_one_state_news_community.sql`
   and copy **all** of it ("Copy raw file" on GitHub).
3. Paste it and click **Run**. Supabase warns that the query deletes
   something (the `followed_states` table and the `full_name` column). That's
   expected, so confirm.
4. You should see **"Success. No rows returned"**.

**If you get an error:** nothing was changed (the whole file runs as one
unit). Send me the message. If it says something **"already exists"** or
**"column full_name does not exist"**, migration 2 was already applied. Don't
run it again.

**Check:** open **Table Editor**. You should see 6 tables: `checklist_items`,
`community_posts`, `news_posts`, `profiles`, `progress` and `routes`
(`followed_states` is gone). None of them should be marked "RLS disabled" /
"Unrestricted". `profiles` has the columns `first_name` and `last_names`
and no `full_name`.

Then **run the RLS test again** (section 15). It should still end with
`ALL RLS TESTS PASSED`.

## 3. Apply migration 3 (once)

Migration 3 makes these changes:
- **Checklist:** a client only reads the active items for their own state
  **and** their own route. A client with no state or no route sees no items.
  Ticking follows the same rule, because a client can only tick an item they
  can read. Admins still read every item.
- **`is_admin`:** it can no longer be changed through the website, by
  anyone, admins included. It changes only here in the SQL Editor, by user ID
  (see section 14). Admins keep changing plan, state and route from the admin
  screens.
- A new private helper, `my_route()`, gives the checklist rule the user's own
  route (like `my_state()` does for news).

Steps:
1. SQL Editor → **New query**.
2. Open `supabase/migrations/20261116120000_checklist_own_state_route.sql`
   and copy **all** of it ("Copy raw file" on GitHub).
3. Paste it and click **Run**. Supabase may warn that the query is
   destructive, because it removes the old checklist rule before adding the
   new one. No data is deleted, so confirm.
4. You should see **"Success. No rows returned"**.

**If you get an error:** nothing was changed (the whole file runs as one
unit). Send me the message. If it says something **"already exists"**,
migration 3 was already applied. Don't run it again.

Then **run the RLS test** (section 15), with the newest `tests/rls_check.sql`
from the repository. It should end with `ALL RLS TESTS PASSED`.

**Before real clients use the checklist:** every paid client needs both a
state and a route, or their checklist is empty.

## 4. Apply migration 4 (once)

Migration 4 makes these changes:
- **State chat:** `community_posts` gets a `state` field. Empty = the general
  board; a state code = that state's chat. Posts that already exist stay on
  the board.
- **Reading:** paid members read the board plus their own state's chat, and
  only if they have a state. Admins read everything. Free members read
  nothing, as before.
- **Posting:** the website may send only the text and the state. A member
  posts to the board or to their own state's chat; admins to any.
- **"Equipo MNL":** a new field, `is_staff`, set only by the database: true
  when the author is an admin at posting time. Old posts by today's admins
  are marked too.
- **Speed limit:** at most 5 posts a minute and 100 in 24 hours per member,
  board and chats together. Admins are exempt. A refused post gets the
  error code `PT429`, which the website shows in Spanish.
- **`rls_auto_enable()`:** Supabase's own function behind the "Automatic RLS"
  setting can no longer be run by the website's roles. The database still
  runs it by itself for every new table.

The site that is live before this migration keeps working with it, so apply
the migration **before** merging the website change.

Steps:
1. SQL Editor → **New query**.
2. Open `supabase/migrations/20261117120000_state_chat.sql` and copy **all**
   of it ("Copy raw file" on GitHub).
3. Paste it and click **Run**. Supabase may warn that the query is
   destructive, because it removes the two old community rules before adding
   the new ones. No data is deleted, so confirm.
4. You should see **"Success. No rows returned"**.

**If you get an error:** nothing was changed (the whole file runs as one
unit). Send me the message. If it says something **"already exists"**,
migration 4 was already applied. Don't run it again.

**Check that "Automatic RLS" still works** (after the migration). Paste this
into a new query and run it. It creates a test table, notes whether Row Level
Security was switched on for it, and undoes the table again inside the same
block, so nothing is left behind:

```sql
-- Check: does "Automatic RLS" still switch Row Level Security on for a new
-- table? Safe to run: the test table is undone inside the block, so nothing
-- is left behind. Read the one result row at the end.
do $check$
declare
  was_on boolean;
begin
  begin
    create table public.zz_rls_auto_check (id integer);
    select c.relrowsecurity into was_on
      from pg_class c
     where c.oid = 'public.zz_rls_auto_check'::regclass;
    raise exception 'undo the test table' using errcode = 'ZZ001';
  exception when sqlstate 'ZZ001' then
    null;  -- the error above undid the "create table"; was_on keeps its value
  end;
  perform set_config('mnl.rls_auto_check', coalesce(was_on::text, 'unknown'), false);
end;
$check$;

select current_setting('mnl.rls_auto_check', true)              as rls_was_on,
       to_regclass('public.zz_rls_auto_check') is not null      as left_behind,
       not has_function_privilege('anon', 'public.rls_auto_enable()', 'EXECUTE')
         and not has_function_privilege('authenticated', 'public.rls_auto_enable()', 'EXECUTE')
                                                                 as website_cannot_run_it;
```

The one result row must say `rls_was_on` = **true**, `left_behind` =
**false** and `website_cannot_run_it` = **true**. If any of the three is
different, send me the row.

Then **run the RLS test** (section 15), with the newest `tests/rls_check.sql`
from the repository. It should end with `ALL RLS TESTS PASSED`.

## 5. Apply migration 5 (once)

Migration 5 makes these changes:
- **New table `news_attachments`:** one row per photo or PDF of a news
  post: the post, the kind (`image` or `pdf`), the file's path in storage,
  its original name (plain text, shown for PDFs) and, for photos, an
  optional description (the alt text). Deleting a post deletes its rows.
- **New storage bucket `news-files`** (a bucket is a folder in Supabase
  Storage): private, at most 10 MB per file, only JPEG, PNG, WebP and PDF.
  Each file's path is `<post id>/<random uuid>.<ending>`.
- **Who sees a file:** a client reads a file only when it has a
  `news_attachments` row and they can see that row's post (same state,
  paid-only and publish-date rules as the news). A file without a row is
  invisible to clients, also when listing a folder. Admins read every file
  in the bucket.
- **Who writes:** only admins add, change or delete rows and files.

The site that is live before this migration keeps working with it, so apply
the migration **before** merging the website change.

Steps:
1. SQL Editor → **New query**.
2. Open `supabase/migrations/20261118120000_news_attachments.sql` and copy
   **all** of it ("Copy raw file" on GitHub).
3. Paste it and click **Run**. Nothing is deleted, so if Supabase warns
   about the query, read the warning and confirm.
4. You should see **"Success. No rows returned"**.

**If you get an error:** nothing was changed (the whole file runs as one
unit, the storage part included). Send me the message. If it says something
**"already exists"**, migration 5 was already applied. Don't run it again.

Then **run the RLS test** (section 15), with the newest `tests/rls_check.sql`
from the repository. It should end with `ALL RLS TESTS PASSED`.

**Check the bucket and the rules** with these three queries (each in a new
query, or all three one after another):

```sql
-- 1. The bucket: one row
select id, public, file_size_limit, allowed_mime_types
  from storage.buckets
 where id = 'news-files';
```

Expected: `news-files` | `false` | `10485760` |
`{image/jpeg,image/png,image/webp,application/pdf}`.

```sql
-- 2. The four rules on stored files
select policyname, cmd, roles
  from pg_policies
 where schemaname = 'storage' and tablename = 'objects'
   and policyname like 'news-files:%'
 order by policyname;
```

Expected, four rows, each with `roles` = `{authenticated}`:
`news-files: admins delete` (DELETE), `news-files: admins update` (UPDATE),
`news-files: admins upload` (INSERT),
`news-files: read attached files, admins read all` (SELECT).

```sql
-- 3. Row Level Security is on for storage.objects and news_attachments
select c.oid::regclass as table_name, c.relrowsecurity as rls_on
  from pg_class c
 where c.oid in ('storage.objects'::regclass, 'public.news_attachments'::regclass);
```

Expected: two rows, both with `rls_on` = `true`.

## 6. Apply migration 6 (once)

Migration 6 makes these changes:
- **New column `news_attachments.thumb_path`:** where a photo's **small
  copy** is stored (about 480 px, JPEG). The admin form makes it by itself
  when a photo is uploaded; the Novedades list shows it in each post's
  preview tiles, so the list never loads the full photos. It may be empty:
  PDFs never have one, and photos uploaded before this migration have none
  (they show a "Foto" tile).
- **Its rule:** a small copy belongs only to a photo, sits in its own
  post's folder as `<post id>/<random uuid>.jpg` (lowercase), is never the
  photo itself, and no two rows share one. It can be set when a row is
  added, never changed afterwards.
- **Who sees a small copy:** the read rule on stored files is changed (same
  name) so a client reads a file when a row they can see has it as its
  photo or PDF (`path`) **or** as its small copy (`thumb_path`). So a small
  copy is visible exactly when its photo is. Admins still read every file.
  Upload, change and delete rules stay as they are.

The site that is live before this migration keeps working with it, but the
**new** site asks for `thumb_path`, so apply the migration **before** merging
the website change.

Steps:
1. SQL Editor → **New query**.
2. Open `supabase/migrations/20261118180000_news_thumbnails.sql` and copy
   **all** of it ("Copy raw file" on GitHub).
3. Paste it and click **Run**.
4. You should see **"Success. No rows returned"**.

**If you get an error:** nothing was changed (the whole file runs as one
unit). Send me the message. If it says **"column "thumb_path" of relation
"news_attachments" already exists"**, migration 6 was already applied.
Don't run it again.

Then **run the RLS test** (section 15), with the newest `tests/rls_check.sql`
from the repository. It should end with `ALL RLS TESTS PASSED`.

**Check the change** with these four queries (each in a new query, or all
four one after another):

```sql
-- 1. The new column
select column_name, data_type, is_nullable
  from information_schema.columns
 where table_schema = 'public' and table_name = 'news_attachments'
   and column_name = 'thumb_path';
```

Expected: one row, `thumb_path` | `text` | `YES`.

```sql
-- 2. Its two rules (the format check, and "no two rows share one")
select conname
  from pg_constraint
 where conrelid = 'public.news_attachments'::regclass
   and conname like '%thumb_path%'
 order by conname;
```

Expected, two rows: `news_attachments_thumb_path_format` and
`news_attachments_thumb_path_key`.

```sql
-- 3. The website may send it when adding a row, never change it
select has_column_privilege('authenticated', 'public.news_attachments', 'thumb_path', 'INSERT') as can_add,
       has_column_privilege('authenticated', 'public.news_attachments', 'thumb_path', 'UPDATE') as can_change;
```

Expected: `can_add` = `true`, `can_change` = `false`. (After migration 12,
`can_change` is `true`: an empty small copy may be filled in once.)

```sql
-- 4. The read rule on stored files now knows the small copies
select policyname, qual like '%thumb_path%' as reads_small_copies
  from pg_policies
 where schemaname = 'storage' and tablename = 'objects'
   and policyname = 'news-files: read attached files, admins read all';
```

Expected: one row, with `reads_small_copies` = `true`.

## 7. Apply migration 7 (once)

Migration 7 makes these changes (decisions of 20 Nov 2026, see DECISIONS.md):
- **Codes may contain `_`** as well as `-`, for routes and checklist items
  (the owner's route keys, e.g. `medico_drittstaat`, and step codes, e.g.
  `bw_via`, need it). Every code allowed before is still allowed.
- **The four routes** are added, with these permanent codes:
  `medico_drittstaat`, `medico_ue`, `dentista_drittstaat`, `dentista_ue`.
- **`checklist_items` gets the template's step fields:** `block` (1–5),
  `official_number` (display text, e.g. "6", "pág. 4", "—"), `sobre_order`
  (its place in the envelope, empty when it isn't in it), `donde`,
  `plazo`, `aviso`, `caduca`, `na_default` ("no aplica" by default),
  `na_reason` and `source_code` (the owner's code, e.g. `bw8`). When
  `source_code` is filled in, the readable `code` must be
  `<state>-<route>-<source_code>`, e.g. `bw-medico_drittstaat-bw8`. Clients
  read these fields under the existing rule (paid, their own state and
  route, not archived); only admins write them.
- **New table `checklist_templates`:** one row per Bundesland + route with
  the template's name, the block titles, the cover texts and the info
  cards. Same read rule as the checklist items. Admins write; nobody
  deletes.
- **New table `client_item_settings`, the client layer:** per client and
  step, `applies` (true = "aplica", false = "no aplica", empty = the
  template's default), a `reason` (up to 500 characters) and a personal
  `note` (up to 2,000). Admins write. A paid client reads only their own
  rows, and only for steps they can read.
- **New table `client_details`:** the client's `country` (fills `{pais}`)
  and an optional `header_line`. Admins write; a paid client reads their
  own. (Not in `profiles`, because clients may change their own profile
  row.)
- **New table `client_dudas`, "Mis dudas":** one text per client, up to
  4,000 characters. A paid client reads and writes only their own (the
  website may send only `user_id`, which must be their own, and `body`).
  Admins read all and can't write a client's. Nobody deletes.
- The database trims the texts of the three client tables (spaces and line
  breaks at both ends) and sets their `updated_at` date. Deleting a login
  deletes its rows in them.

The site that is live before this migration keeps working with it.

Steps:
1. **Before you start**, check that no route exists yet with one of the
   four codes (normally the table is still empty):

   ```sql
   select code, name from public.routes order by sort_order;
   ```

   If one of the four codes is already there, stop and send me the list.
   (If you run the migration anyway, it stops with an error and changes
   nothing.)
2. SQL Editor → **New query**.
3. Open `supabase/migrations/20261120120000_checklist_templates.sql` and
   copy **all** of it ("Copy raw file" on GitHub).
4. Paste it and click **Run**. Supabase may warn that the query is
   destructive, because it replaces the two code-format rules. No data is
   deleted, so confirm.
5. You should see **"Success. No rows returned"**.

**If you get an error:** nothing was changed (the whole file runs as one
unit). Send me the message. If it says **"relation "checklist_templates"
already exists"** or **"duplicate key value … routes_pkey"**, migration 7
was already applied. Don't run it again.

Then **run the RLS test** (section 15), with the newest `tests/rls_check.sql`
from the repository. It should end with `ALL RLS TESTS PASSED`.

**Check the change** with these five queries (each in a new query, or all
five one after another):

```sql
-- 1. The four routes
select code, name, sort_order from public.routes order by sort_order;
```

Expected, four rows in this order: `medico_drittstaat` | `Médico · título
de fuera de la UE` | `1`, `medico_ue` | `Médico · título de la UE, el EEE o
Suiza` | `2`, `dentista_drittstaat` | `Dentista · título de fuera de la UE`
| `3`, `dentista_ue` | `Dentista · título de la UE, el EEE o Suiza` | `4`.

```sql
-- 2. The ten new fields on checklist_items
select count(*) as new_fields
  from information_schema.columns
 where table_schema = 'public' and table_name = 'checklist_items'
   and column_name in ('block', 'official_number', 'sobre_order', 'donde', 'plazo',
                       'aviso', 'caduca', 'na_default', 'na_reason', 'source_code');
```

Expected: `new_fields` = `10`.

```sql
-- 3. The four new tables, each with RLS on and three rules
select c.relname as table_name, c.relrowsecurity as rls_on,
       (select count(*) from pg_policies p
         where p.schemaname = 'public' and p.tablename = c.relname) as rules
  from pg_class c
 where c.relnamespace = 'public'::regnamespace
   and c.relname in ('checklist_templates', 'client_item_settings', 'client_details', 'client_dudas')
 order by c.relname;
```

Expected, four rows, each with `rls_on` = `true` and `rules` = `3`:
`checklist_templates`, `client_details`, `client_dudas`,
`client_item_settings`.

```sql
-- 4. Nobody may delete from the new tables, and a client's dudas can
--    never be moved to another user
select has_table_privilege('authenticated', 'public.checklist_templates', 'DELETE')  as templates_delete,
       has_table_privilege('authenticated', 'public.client_item_settings', 'DELETE') as layer_delete,
       has_table_privilege('authenticated', 'public.client_details', 'DELETE')       as details_delete,
       has_table_privilege('authenticated', 'public.client_dudas', 'DELETE')         as dudas_delete,
       has_column_privilege('authenticated', 'public.client_dudas', 'user_id', 'UPDATE') as dudas_move,
       has_column_privilege('authenticated', 'public.client_dudas', 'body', 'UPDATE')    as dudas_write;
```

Expected: every column `false`, except `dudas_write` = `true`.

```sql
-- 5. Logged-out visitors have no rights on the new tables
select count(*) as anon_rights
  from information_schema.role_table_grants
 where grantee = 'anon' and table_schema = 'public'
   and table_name in ('checklist_templates', 'client_item_settings', 'client_details', 'client_dudas');
```

Expected: `anon_rights` = `0`.

## 8. Apply migration 8 (once)

Migration 8 makes these changes (decision of 21 Nov 2026, night, see
DECISIONS.md), for **"Mis documentos"**: PDFs the MNL team uploads for one
client. Same pattern as the news files (migration 5).
- **New table `client_documents`:** one row per PDF: the client
  (`user_id`), where the file is stored (`path`), the uploaded file's name
  (`file_name`, plain text, 1 to 200 characters, no spaces or line breaks
  at either end) and the upload date (`created_at`, set by the database).
  - `path` is always `<client id>/<random uuid>.pdf`, in lowercase, and must
    be in that client's own folder. The uploaded file's own name is never
    part of it. No two rows share a path.
  - **Who:** a **paid** client reads only their own rows (a free client
    sees nothing); admins read, add and delete any row. **Nobody changes a
    row**, admins included (there is no update right at all).
  - Deleting a login deletes its rows.
- **New private bucket `client-files`** (a bucket is a folder in Supabase
  Storage): **PDF only**, at most **10 MB** per file, no public links.
- **Its rules on stored files:**
  - a client reads (downloads, lists, gets a signed link for) a file only
    when a `client_documents` row with exactly that path is theirs and they
    are paid. A file without a row is invisible to clients.
  - admins read every file in the bucket (also one without a row, so they
    can still delete it), upload (only to `<an existing profile's id>/<uuid>.pdf`)
    and delete.
  - clients never upload or delete; **nobody replaces or moves a file**.
- **Known limit, accepted:** deleting a login removes its rows, but its
  files stay in storage, invisible to everyone but admins.

The site that is live before this migration keeps working with it, but the
**new** site reads `client_documents`, so apply the migration **before**
merging the website change.

Steps:
1. SQL Editor → **New query**.
2. Open `supabase/migrations/20261121200000_client_documents.sql` and copy
   **all** of it ("Copy raw file" on GitHub).
3. Paste it and click **Run**.
4. You should see **"Success. No rows returned"**.

**If you get an error:** nothing was changed (the whole file runs as one
unit). Send me the message. If it says **"relation "client_documents"
already exists"**, migration 8 was already applied. Don't run it again.

Then **run the RLS test** (section 15), with the newest `tests/rls_check.sql`
from the repository. It should end with `ALL RLS TESTS PASSED`.

**Check the change** with these five queries (each in a new query, or all
five one after another):

```sql
-- 1. The new table, with RLS on and its three rules
select c.relrowsecurity as rls_on,
       (select string_agg(p.cmd, ', ' order by p.cmd) from pg_policies p
         where p.schemaname = 'public' and p.tablename = 'client_documents') as rules
  from pg_class c
 where c.oid = 'public.client_documents'::regclass;
```

Expected: one row, `rls_on` = `true`, `rules` = `DELETE, INSERT, SELECT`.

```sql
-- 2. What the website may do on it: read, delete, add only three columns,
--    never change a row
select has_table_privilege('authenticated', 'public.client_documents', 'SELECT') as can_read,
       has_table_privilege('authenticated', 'public.client_documents', 'DELETE') as can_delete,
       (select string_agg(column_name, ', ' order by column_name)
          from information_schema.column_privileges
         where grantee = 'authenticated' and table_schema = 'public'
           and table_name = 'client_documents' and privilege_type = 'INSERT') as can_add,
       has_any_column_privilege('authenticated', 'public.client_documents', 'UPDATE') as can_change;
```

Expected: `can_read` = `true`, `can_delete` = `true`, `can_add` =
`file_name, path, user_id`, `can_change` = `false`.

```sql
-- 3. The bucket: private, 10 MB, PDF only
select id, public, file_size_limit, allowed_mime_types
  from storage.buckets
 where id = 'client-files';
```

Expected: one row, `client-files` | `false` | `10485760` |
`{application/pdf}`. (After migration 12: `{application/pdf,image/jpeg}`.)

```sql
-- 4. The three rules on stored files (no rule to change a file)
select policyname, cmd
  from pg_policies
 where schemaname = 'storage' and tablename = 'objects'
   and policyname like 'client-files:%'
 order by policyname;
```

Expected, three rows: `client-files: admins delete` | `DELETE`,
`client-files: admins upload` | `INSERT`,
`client-files: read own documents, admins read all` | `SELECT`.

```sql
-- 5. Logged-out visitors have no rights on the new table
select count(*) as anon_rights
  from information_schema.role_table_grants
 where grantee = 'anon' and table_schema = 'public'
   and table_name = 'client_documents';
```

Expected: `anon_rights` = `0`.

## 9. Apply migration 9 (once)

Migration 9 makes these changes (decisions of 30 Nov 2026, see
DECISIONS.md):
- **Videos in Novedades posts:** a `news_attachments` row may now be a
  video (`kind` = `video`, path ending `.mp4` or `.mov`). The ending always
  matches the kind: a photo or PDF can't end in `.mp4` or `.mov`, and a
  video can't end in anything else.
- **New private bucket `news-videos`** (a bucket is a folder in Supabase
  Storage): **MP4 and MOV only** (`video/mp4`, `video/quicktime`), at most
  **50 MB** per file, no public links. Its rules on stored files:
  - a client reads (downloads, lists, gets a signed link for) a video only
    when a `news_attachments` row **of kind `video`** with exactly that path
    exists and they can read that row, which means they can see its post. A
    video without a row is invisible to clients.
  - admins read every video in the bucket (also one without a row, so they
    can still delete it), upload (only to `<an existing post's id>/<uuid>.mp4`
    or `.mov`) and delete.
  - clients never upload or delete; **nobody replaces or moves a video**
    (no rule for it, like `client-files`).
- **New table `news_comments`:** comments under a Novedades post.
  - **Who:** only **paid** members and admins read and write them, and only
    on posts they can read. The news rule decides that (state, published,
    date, paid-only), through RLS. Free members see no comments at all.
  - The website sends only the post and the text. The database sets the
    author, the shown name ("María G.", like Comunidad), "Equipo MNL" and
    the date, and trims spaces and line breaks at both ends. A comment is
    1 to 2,000 characters.
  - Members delete their own comments, admins delete any. **Nobody edits a
    comment.**
  - Deleting a post deletes its comments; deleting a login deletes its
    comments.
- **The posting speed limit** (5 a minute, 100 in 24 hours, admins exempt)
  now counts the board, the chats **and** the comments together. The
  limit's function (`private.limit_community_post_rate()`) is rewritten in
  place and keeps all its protections. Comments use the same name function
  as Comunidad (`private.set_community_post_author()`). **No new function**
  is added.

The site that is live before this migration keeps working with it, but the
**new** site asks for comment counts in the Novedades list, so apply the
migration **before** merging the website change, or the list stops
loading.

**Before you start:** in Supabase, open **Storage → Settings** and check
the **upload file size limit** for the whole project. It must be at least
**50 MB**, or the bucket can't take 50 MB videos. (On the free plan, 50 MB
is also the most it allows.)

Steps:
1. SQL Editor → **New query**.
2. Open `supabase/migrations/20261130120000_news_videos_comments.sql` and
   copy **all** of it ("Copy raw file" on GitHub).
3. Paste it and click **Run**.
4. You should see **"Success. No rows returned"**.

**If you get an error:** nothing was changed (the whole file runs as one
unit). Send me the message. If it says **"relation "news_comments" already
exists"**, migration 9 was already applied. Don't run it again.

Then **run the RLS test** (section 15), with the newest `tests/rls_check.sql`
from the repository. It should end with `ALL RLS TESTS PASSED`.

**Check the change** with these five queries (each in a new query, or all
five one after another):

```sql
-- 1. The new table, with RLS on and its three rules (no rule to edit)
select c.relrowsecurity as rls_on,
       (select string_agg(p.cmd, ', ' order by p.cmd) from pg_policies p
         where p.schemaname = 'public' and p.tablename = 'news_comments') as rules
  from pg_class c
 where c.oid = 'public.news_comments'::regclass;
```

Expected: one row, `rls_on` = `true`, `rules` = `DELETE, INSERT, SELECT`.

```sql
-- 2. What the website may do on it: read, delete, add only two columns,
--    never change a comment; and logged-out visitors nothing
select has_table_privilege('authenticated', 'public.news_comments', 'SELECT') as can_read,
       has_table_privilege('authenticated', 'public.news_comments', 'DELETE') as can_delete,
       (select string_agg(column_name, ', ' order by column_name)
          from information_schema.column_privileges
         where grantee = 'authenticated' and table_schema = 'public'
           and table_name = 'news_comments' and privilege_type = 'INSERT') as can_add,
       has_any_column_privilege('authenticated', 'public.news_comments', 'UPDATE') as can_change,
       has_any_column_privilege('anon', 'public.news_comments', 'SELECT, INSERT, UPDATE') as anon_rights;
```

Expected: `can_read` = `true`, `can_delete` = `true`, `can_add` =
`body, post_id`, `can_change` = `false`, `anon_rights` = `false`.

```sql
-- 3. New comments go through the same two functions as Comunidad
select tgname, tgfoid::regproc as function
  from pg_trigger
 where tgrelid = 'public.news_comments'::regclass and not tgisinternal
 order by tgname;
```

Expected, two rows: `limit_news_comment_rate` |
`private.limit_community_post_rate`, `set_news_comment_author` |
`private.set_community_post_author`.

```sql
-- 4. The bucket: private, 50 MB, MP4 and MOV only
select id, public, file_size_limit, allowed_mime_types
  from storage.buckets
 where id = 'news-videos';
```

Expected: one row, `news-videos` | `false` | `52428800` |
`{video/mp4,video/quicktime}`.

```sql
-- 5. The three rules on stored videos (no rule to change a file)
select policyname, cmd
  from pg_policies
 where schemaname = 'storage' and tablename = 'objects'
   and policyname like 'news-videos:%'
 order by policyname;
```

Expected, three rows: `news-videos: admins delete` | `DELETE`,
`news-videos: admins upload` | `INSERT`,
`news-videos: read attached videos, admins read all` | `SELECT`.

## 10. Apply migration 10 (once)

Migration 10 makes these changes (decisions of 30 Nov 2026, see
DECISIONS.md):
- **New table `expediente_seen`:** when each client last saw their
  expediente, for the blue dot ("Nueva nota del equipo") on "Mi
  expediente". One row per client (`user_id`) with `seen_at`.
  - **The database sets `seen_at` to the current time** on every add and
    change, whatever the website sends, so nobody can pick a date.
  - **Who:** a client adds and changes only their own row and reads only
    their own; admins read all rows. Nobody deletes a row (deleting the
    login deletes it).
- **New function `public.expediente_news()`:** what the dot shows. It
  returns the newest change in the client layer (a personal note, or an
  explicit "aplica" / "no aplica") of the **logged-in** client, for a step
  that isn't archived and belongs to their **current** state and route,
  made after `seen_at` (no row yet: everything counts as new). Only for
  paid clients with a state and a route. At most one row: the step, its
  block and the date.
  - It **takes no arguments**, so it can never be asked about another
    user, and it runs with the caller's own rights (`SECURITY INVOKER`):
    every RLS rule still applies. Logged-in users may run it; logged-out
    visitors may not.
- **New table `cv_submissions`:** what a client sent from "Mi currículum".
  One row per client, replaced at each send.
  - `body`: the text the CV tool produces, 1 to **100,000** characters.
    The database trims spaces and line breaks at both ends.
  - `data`: the form behind it (as JSON), so the client gets it back on
    another device. Always an object, at most **300,000 bytes**.
  - `sent_at`: **set by the database** to the current time on every add
    and every change.
  - **Who:** only **paid** clients add or change their own row, and read
    only their own (a client who stops paying no longer sees it). Admins
    read every row and delete; they never write a client's text. Clients
    can't delete. Deleting a login deletes its row.
  - The website may send only `user_id`, `body` and `data` (and change only
    `body` and `data`), never `sent_at`.

Two small trigger functions set the dates (`private.set_seen_at()`,
`private.tidy_cv_submission()`); nobody may call them directly.

The site that is live before this migration keeps working with it, but the
**new** site asks for the dot on every client page and reads
`cv_submissions` on "Mi currículum", so apply the migration **before**
merging the website change.

Steps:
1. SQL Editor → **New query**.
2. Open `supabase/migrations/20261130130000_expediente_seen_cv_submissions.sql`
   and copy **all** of it ("Copy raw file" on GitHub).
3. Paste it and click **Run**.
4. You should see **"Success. No rows returned"**.

**If you get an error:** nothing was changed (the whole file runs as one
unit). Send me the message. If it says **"relation "expediente_seen"
already exists"**, migration 10 was already applied. Don't run it again.

Then **run the RLS test** (section 15), with the newest `tests/rls_check.sql`
from the repository. It should end with `ALL RLS TESTS PASSED`.

**Check the change** with these four queries (each in a new query, or all
four one after another):

```sql
-- 1. The two new tables, with RLS on and their rules
select c.relname, c.relrowsecurity as rls_on,
       (select string_agg(p.cmd, ', ' order by p.cmd) from pg_policies p
         where p.schemaname = 'public' and p.tablename = c.relname) as rules
  from pg_class c
 where c.oid in ('public.expediente_seen'::regclass, 'public.cv_submissions'::regclass)
 order by c.relname;
```

Expected, two rows: `cv_submissions` | `true` |
`DELETE, INSERT, SELECT, UPDATE`, and `expediente_seen` | `true` |
`INSERT, SELECT, UPDATE`.

```sql
-- 2. What the website may do on them; and logged-out visitors nothing
select t.table_name,
       (select string_agg(privilege_type, ', ' order by privilege_type)
          from information_schema.role_table_grants g
         where g.grantee = 'authenticated' and g.table_schema = 'public'
           and g.table_name = t.table_name) as whole_table,
       (select string_agg(column_name, ', ' order by column_name)
          from information_schema.column_privileges cp
         where cp.grantee = 'authenticated' and cp.table_schema = 'public'
           and cp.table_name = t.table_name and cp.privilege_type = 'INSERT') as can_add,
       (select string_agg(column_name, ', ' order by column_name)
          from information_schema.column_privileges cp
         where cp.grantee = 'authenticated' and cp.table_schema = 'public'
           and cp.table_name = t.table_name and cp.privilege_type = 'UPDATE') as can_change,
       has_any_column_privilege('anon', ('public.' || t.table_name)::regclass, 'SELECT, INSERT, UPDATE') as anon_rights
  from (values ('cv_submissions'), ('expediente_seen')) as t (table_name)
 order by t.table_name;
```

Expected, two rows: `cv_submissions` | `DELETE, SELECT` |
`body, data, user_id` | `body, data` | `false`, and `expediente_seen` |
`SELECT` | `user_id` | `seen_at` | `false`.

```sql
-- 3. The database sets the dates itself
select tgrelid::regclass as table_name, tgname, tgfoid::regproc as function
  from pg_trigger
 where tgrelid in ('public.expediente_seen'::regclass, 'public.cv_submissions'::regclass)
   and not tgisinternal
 order by tgrelid::regclass::text;
```

Expected, two rows: `cv_submissions` | `tidy_cv_submission` |
`private.tidy_cv_submission`, and `expediente_seen` | `set_seen_at` |
`private.set_seen_at`.

```sql
-- 4. The dot's function: the caller's own rights, no arguments, a fixed
--    search_path; logged-in users may run it, logged-out visitors not
select p.prosecdef as security_definer, p.pronargs as arguments, p.proconfig as settings,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as logged_in_may_run,
       has_function_privilege('anon', p.oid, 'EXECUTE') as logged_out_may_run
  from pg_proc p
 where p.oid = 'public.expediente_news()'::regprocedure;
```

Expected: one row, `security_definer` = `false`, `arguments` = `0`,
`settings` = `{"search_path=\"\""}`, `logged_in_may_run` = `true`,
`logged_out_may_run` = `false`.

## 11. Apply migration 11 (once)

Migration 11 makes this change (decision of 13 Dec 2026, late night, "A
pinned post", see DECISIONS.md):
- **New column `news_posts.pinned`** (true or false, **false by default**):
  a pinned post comes first in Novedades and in "Ver como cliente", the
  newest pinned one at the top. Several posts may be pinned. Every post
  that exists today stays unpinned.
  - **Who:** the website may send `pinned` when it adds or changes a news
    post, like the news form's other columns. The existing rules still let
    **only admins** add or change news posts, so clients can't pin or
    unpin anything. Logged-out visitors get nothing.
  - **What it doesn't change:** who sees a post. The reading rule of
    migration 2 still decides it (published, date has come, the client's
    state or all states, paid-only for paid members). A pinned post of
    another state, a hidden one or a scheduled one stays invisible to
    clients.

The site that is live before this migration keeps working with it, but the
**new** site asks for `pinned` on Novedades and on every admin news page, so
apply the migration **before** merging the website change.

Steps:
1. SQL Editor → **New query**.
2. Open `supabase/migrations/20261213120000_news_pinned.sql` and copy
   **all** of it ("Copy raw file" on GitHub).
3. Paste it and click **Run**.
4. You should see **"Success. No rows returned"**.

**If you get an error:** nothing was changed (the whole file runs as one
unit). Send me the message. If it says **"column "pinned" of relation
"news_posts" already exists"**, migration 11 was already applied. Don't run
it again.

Then **run the RLS test** (section 15), with the newest `tests/rls_check.sql`
from the repository. It should end with `ALL RLS TESTS PASSED`.

**Check the change** with these two queries (each in a new query, or both
one after the other):

```sql
-- 1. The new column: true or false, never empty, false by default; and no
--    post is pinned yet
select c.data_type, c.is_nullable, c.column_default,
       (select count(*) from public.news_posts where pinned) as pinned_posts
  from information_schema.columns c
 where c.table_schema = 'public' and c.table_name = 'news_posts' and c.column_name = 'pinned';
```

Expected: one row, `boolean` | `NO` | `false` | `0`.

```sql
-- 2. What the website may send on news_posts; logged-out visitors nothing
select (select string_agg(column_name, ', ' order by column_name)
          from information_schema.column_privileges
         where grantee = 'authenticated' and table_schema = 'public'
           and table_name = 'news_posts' and privilege_type = 'INSERT') as can_add,
       (select string_agg(column_name, ', ' order by column_name)
          from information_schema.column_privileges
         where grantee = 'authenticated' and table_schema = 'public'
           and table_name = 'news_posts' and privilege_type = 'UPDATE') as can_change,
       has_any_column_privilege('anon', 'public.news_posts', 'SELECT, INSERT, UPDATE') as anon_rights;
```

Expected: one row, `can_add` and `can_change` both
`body, paid_only, pinned, published, published_at, state, title`, and
`anon_rights` = `false`.

## 12. Apply migration 12 (once)

Migration 12 makes these changes (decision of 13 Dec 2026, late night,
"Real previews of files", see DECISIONS.md). A **preview** is a small
picture (about 480 px, JPEG) that the admin's browser makes when a file is
uploaded: a photo's small copy (as since migration 6), a PDF's first page,
or a frame of a video about 1 second in.
- **Novedades (`news_attachments.thumb_path`):** until now only photos could
  have a small copy. Now PDFs and videos can have a preview too. Same place
  and name rule as in migration 6: `<post id>/<random uuid>.jpg` in the
  bucket `news-files` (also for a video, whose own file stays in
  `news-videos`). The read rule of migration 6 already lets a client read a
  row's `thumb_path` exactly when they can read the row, so no storage rule
  changes for news.
- **Mis documentos (new column `client_documents.thumb_path`):** a
  document's first page, at `<client id>/<random uuid>.jpg` in the bucket
  `client-files`. No two documents share one, and it is never the PDF
  itself.
- **Set once:** a new trigger (code the database runs by itself when a row
  changes) refuses any change to a `thumb_path` that is already set. An
  empty one may be filled in once: that's the "Crear vista previa" button
  for files uploaded before this migration. Only admins can add or change
  these rows, so clients can't set a preview at all; logged-out visitors get
  nothing.
- **Storage (bucket `client-files`):** it now also takes JPEG pictures
  (still private, still at most 10 MB). Admins may upload
  `<client id>/<uuid>.jpg` there as well as `.pdf`. A client reads a picture
  only when it is the `thumb_path` of a document row they can read (their
  own, while on the paid plan); admins read all. Delete stays admins only.

What it doesn't change: who sees a file. A preview is readable exactly when
its file is, by the same people, and a picture without a row is invisible
to clients.

The site that is live before this migration keeps working with it, but the
**new** site asks for `client_documents.thumb_path` (Mis documentos would
stop loading without it), so apply the migration **before** merging the
website change.

Steps:
1. SQL Editor → **New query**.
2. Open `supabase/migrations/20261213180000_file_previews.sql` and copy
   **all** of it ("Copy raw file" on GitHub).
3. Paste it and click **Run**.
4. You should see **"Success. No rows returned"**.

**If you get an error:** nothing was changed (the whole file runs as one
unit). Send me the message. If it says **"column "thumb_path" of relation
"client_documents" already exists"**, migration 12 was already applied.
Don't run it again.

Then **run the RLS test** (section 15), with the newest `tests/rls_check.sql`
from the repository. It should end with `ALL RLS TESTS PASSED`.

**Check the change** with these four queries (each in a new query, or all
four one after another):

```sql
-- 1. The rules on the two thumb_path columns
select conrelid::regclass::text as table_name, conname
  from pg_constraint
 where conrelid in ('public.news_attachments'::regclass, 'public.client_documents'::regclass)
   and conname like '%thumb_path%'
 order by conname;
```

Expected, four rows: `client_documents` | `client_documents_thumb_path_format`,
`client_documents` | `client_documents_thumb_path_key`, `news_attachments` |
`news_attachments_thumb_path_format` and `news_attachments` |
`news_attachments_thumb_path_key`.

```sql
-- 2. "Set once": the two triggers
select tgname
  from pg_trigger
 where tgname in ('keep_news_attachment_thumb_path', 'keep_client_document_thumb_path')
 order by tgname;
```

Expected, two rows: `keep_client_document_thumb_path` and
`keep_news_attachment_thumb_path`.

```sql
-- 3. What the website may send
select has_column_privilege('authenticated', 'public.news_attachments', 'thumb_path', 'UPDATE') as news_can_add_later,
       has_column_privilege('authenticated', 'public.client_documents', 'thumb_path', 'INSERT') as docs_can_add,
       has_column_privilege('authenticated', 'public.client_documents', 'thumb_path', 'UPDATE') as docs_can_add_later,
       has_column_privilege('authenticated', 'public.client_documents', 'path', 'UPDATE') as docs_can_change_file,
       has_any_column_privilege('anon', 'public.client_documents', 'SELECT, INSERT, UPDATE') as anon_rights;
```

Expected: one row, `true` | `true` | `true` | `false` | `false`.

```sql
-- 4. The bucket client-files and its rules
select (select allowed_mime_types from storage.buckets where id = 'client-files') as types,
       (select qual like '%thumb_path%' from pg_policies
         where schemaname = 'storage' and tablename = 'objects'
           and policyname = 'client-files: read own documents, admins read all') as reads_previews,
       (select with_check like '%(pdf|jpg)%' from pg_policies
         where schemaname = 'storage' and tablename = 'objects'
           and policyname = 'client-files: admins upload') as uploads_previews;
```

Expected: one row, `{application/pdf,image/jpeg}` | `true` | `true`.

## 13. Apply migration 13 (once)

Apply it **after migration 12** (`20261213180000_file_previews.sql`, section
12), and **before** merging the website change: the new `/admin` page asks
for the unread notifications as soon as it opens.

Migration 13 makes these changes (decision of 13 Dec 2026, late night, "A
notifications panel", see DECISIONS.md):
- **New table `notification_events`:** one row per thing a **client** did:
  a comment on a news post, a message in a state chat, Mis dudas saved with
  a different text, a step ticked, the CV sent (or sent again), a state
  chosen on the map, the name step finished (first time only).
  - **Who writes it:** only the database itself, through **triggers**
    (code the database runs by itself when a row changes). The website has
    no right to add, change or delete a row, so it can't forget or fake one.
    Admins' own actions, and your work here in the SQL Editor, create none.
  - **What a row holds:** who, what kind, when, and a link to the row it
    came from. **Never** the text the client wrote: the panel reads a
    comment or message live from its own table.
  - **Deleting:** every link is "on delete cascade" (the event goes when
    its source goes): deleting a comment, a chat message, a sent CV or the
    client's account deletes its events; unticking a step deletes that
    tick's event.
  - **Who reads it:** admins only. Clients and logged-out visitors nothing.
- **New table `notification_reads`:** which events each admin has read. An
  admin reads and adds only their own rows; nobody changes or deletes one.
  One admin's "read" never changes another admin's. (While you both use the
  shared admin login, you share its "read" marks too.)
- **Four functions** for the panel, which run with the **caller's** rights,
  so a client gets nothing from them: `admin_notifications(before_id)` (a
  page of 50), `admin_unread_notifications()` (for the number on the
  tile), `mark_notifications_read(ids)` and
  `mark_all_notifications_read(up_to)`.

Steps:
1. SQL Editor → **New query**.
2. Open `supabase/migrations/20261213190000_admin_notifications.sql` and
   copy **all** of it ("Copy raw file" on GitHub).
3. Paste it and click **Run**.
4. You should see **"Success. No rows returned"**.

**If you get an error:** nothing was changed (the whole file runs as one
unit). Send me the message. If it says **"relation "notification_events"
already exists"**, migration 13 was already applied. Don't run it again.

Then **run the RLS test** (section 15), with the newest `tests/rls_check.sql`
from the repository. It should end with `ALL RLS TESTS PASSED`.

**Check the change** with these two queries:

```sql
-- 1. Both tables have RLS on, and the website may only read events and
--    add its own read marks
select c.relname, c.relrowsecurity as rls_on,
       has_table_privilege('authenticated', c.oid, 'INSERT') as website_adds_rows,
       has_table_privilege('authenticated', c.oid, 'UPDATE') as website_changes,
       has_table_privilege('authenticated', c.oid, 'DELETE') as website_deletes,
       has_any_column_privilege('anon', c.oid, 'SELECT, INSERT, UPDATE') as anon_rights
  from pg_class c
 where c.oid in ('public.notification_events'::regclass, 'public.notification_reads'::regclass)
 order by c.relname;
```

Expected: two rows, `notification_events` | `true` | `false` | `false` |
`false` | `false` and `notification_reads` | `true` | `false` | `false` |
`false` | `false`. (`notification_reads` shows `false` for adding rows
because the website may send only one column, `event_id`.)

```sql
-- 2. The six triggers that write the events
select t.tgrelid::regclass as on_table, t.tgname
  from pg_trigger t
 where t.tgname like 'note\_%' and not t.tgisinternal
 order by 1, 2;
```

Expected: six rows: `profiles` | `note_profile`, `progress` | `note_tick`,
`community_posts` | `note_chat_message`, `client_dudas` | `note_dudas`,
`news_comments` | `note_news_comment`, `cv_submissions` | `note_cv` (in
the database's own order).

**Known:** events start from the moment the migration is applied. Nothing
that clients did before it shows in the panel.

## 14. Make yourself and your cousin admins

Accounts are only created by admins, through **Invite user**. Public sign-ups
are disabled in Supabase (**Authentication** settings, "Allow new users to
sign up" is off), so nobody can register themselves. Keep that setting off.

An admin is made **only here in the SQL Editor, by user ID, never by
email**. The ID is permanent and unique; an email can be mistyped, changed
later, or belong to the wrong account.

1. **Authentication → Users → Invite user**, with your own email. A profile
   row is created automatically.
2. In the SQL Editor, list the accounts to find the right **user ID** (the
   long code in the `id` column):

   ```sql
   select id, email, first_name, last_names, is_admin
   from public.profiles
   order by created_at;
   ```

   You can also copy the ID from **Authentication → Users** (the "User UID").
3. Run this, with that exact ID between the quotes:

   ```sql
   update public.profiles set is_admin = true
   where id = '00000000-0000-0000-0000-000000000000';
   ```

   It must say **"1 row affected"**. If it says 0 rows, the ID is wrong.
   Nothing was changed; copy the ID again.
4. Do the same for your cousin.

To take admin away from someone, run the same line with `false` instead of
`true`.

`is_admin` can't be changed through the website at all, not even by an
admin. `plan`, `route` and the state can be changed by an admin in the admin
screens, or by you here in the SQL Editor. A client can never change
`plan`, `route` or `is_admin`, not even on their own profile.

## 15. Run the RLS test

1. SQL Editor → **New query**. Paste **all** of `tests/rls_check.sql`, then
   click **Run**.
   - Supabase may warn that the query contains `DELETE`. That's the clean-up
     step, which only removes the test's own rows, so confirm.
2. Read the result:
   - **`ALL RLS TESTS PASSED`**: everything works.
   - **An error starting with `FAIL:`**: a rule isn't working. The message
     says which one. The test data has already been thrown away, so nothing
     is left behind. Send me the message.
   - **Any other error** (for example "permission denied for table users"):
     the test itself couldn't run. Send me the message.

**What the test does:**
- **Setup:** it creates nine fake logins (client A on the free plan,
  clients B to H on the paid plan, and an admin), plus test routes,
  checklist items, news and community posts, and (migration 7) test
  templates, client-layer rows, client details and dudas. Client G has the
  same state and route as client B, to prove two clients on the same
  checklist still never see each other's notes, details or dudas. The test admin also adds a few test files
  to the `news-files` bucket, small copies of photos included, and (migration 8) a few test PDFs
  to the `client-files` bucket, in test clients' folders, and (migration 9) a few test videos to the `news-videos` bucket and test comments, with client H in Baden-Württemberg (only their storage rows, no real content). For migration 10 it adds two test
  steps on client B's checklist, "seen" rows and sent CVs for the test clients. For migration 11 the test admin adds four pinned
  test posts (a paid-only one for Bayern, one for Thüringen, a hidden one
  and a scheduled one). For migration 12 it adds a test post with a PDF,
  a video and their previews, test documents with previews for clients B
  and G, and a few pictures without a row. Migration 13 has its own block
  in the file (between "BEGIN Migration 13" and "END Migration 13"), with
  three more fake logins of its own (clients I and J and a second admin),
  which it deletes itself at the end of the block. Their names all start with `rls-test` /
  `[rls-test]`, or they belong to a fake login.
  - To make some client-layer changes and one "seen" date older, it
    switches off their date trigger for a moment, only for the test
    users' own rows, and on again straight away (inside the test's single
    transaction, so if anything fails, that is undone too).
- **Safety nets:** before that, it checks the whole database: every table
  has RLS on, logged-out visitors have no rights on any table, every
  `SECURITY DEFINER` function (one that runs with its owner's rights) has a
  fixed `search_path`, there are no views in `public`, and (since
  migration 9) no function in `public` or `private` takes a user ID.
- **Checks:** it pretends to be each of them, the same way the website does
  after a login, and runs 349 checks. (Before migration 13 there were 331,
  before migration 12 there were 311,
  before migration 11 there were 302,
  before migration 10 there were 274,
  before migration 9 there were 238,
  before migration 8 there were 210,
  before migration 7 there were 158,
  before migration 6 there were 147,
  before migration 5 there were 124, before migration 4 there were 93,
  before migration 3 there were 75, and before migration 2 there were 46.
  The new version only works once migrations 12 and 13 are applied.)
- **Clean-up:** it deletes everything it created, the test files included.
  Supabase may refuse plain-SQL deletes on stored files ("use the Storage
  API instead"); the test switches that guard off for its own run only
  (`storage.allow_delete_query`).
- **Your data:** it only looks at its own test rows, so it's safe to run on
  the real project. Every check counts only the test's own users, steps,
  posts and files, never a whole table, so real rows (demo posts,
  comments, client layers, real clients' "seen" rows and CVs) can't change
  a result, and they are left exactly as they were. Just never give real data names that start with
  `rls-test`.

**Run it again** after every future migration that changes tables, grants
or policies.

## 16. Load a checklist template

Each of the owner's checklist templates is one JSON file in
`content/checklists/`, named `<state>-<route>.json`
(e.g. `bw-medico_drittstaat.json`). A script turns it into one SQL file in
`supabase/content/` that you paste here. Do this **after migration 7**.

**Making the SQL** (on your computer, in the project folder; Claude Code can
do it too):

```bash
npm run checklist-sql -- content/checklists/bw-medico_drittstaat.json
```

It checks the JSON first (blocks 1–5, every step's fields, unique codes,
only the known placeholders `{pais}`, `{genero:x|y}`, `{nota_personal}`,
`{nombre}`, `{perfil}`, every envelope entry matching one step) and stops
with a list of problems if anything is wrong. Otherwise it writes
`supabase/content/bw-medico_drittstaat.sql`. It removes the inline
`{nota_personal}` markers (personal notes are their own box on the site)
and leaves out the cards about the old device-only file.

**Loading it:**
1. SQL Editor → **New query**.
2. Open the file in `supabase/content/` (e.g.
   `supabase/content/bw-medico_drittstaat.sql`) and copy **all** of it.
3. Paste it and click **Run**.
4. The result shows two numbers. Expected, all `medico_drittstaat`:
   - Baden-Württemberg (`bw`): `pasos_activos` = `26`, `pasos_archivados` = `0`.
   - Niedersachsen (`ni`): `pasos_activos` = `23`, `pasos_archivados` = `0`.
   - Berlin (`be`): `pasos_activos` = `20`, `pasos_archivados` = `0`.

**Running it again is safe** (for example after the owner sends a new
version of the same template). It runs as one unit:
- the template's blocks, cover and cards are replaced
- a step whose code already exists is **updated in place**, so clients'
  ticks stay; a step that had been archived and is back is un-archived
- a new step is added
- a step of this Bundesland + route that came from a template but is
  missing from the new JSON gets `archived = true`. Nothing is ever
  deleted, and items without a `source_code` are never touched.

If a new version of a template uses one of the owner's codes for a step
that now **means something else**, give that step a new code in the JSON
before making the SQL (the old step is then archived by itself). Ticks
belong to the step, not to its wording.

**If you get an error:** nothing was changed. If it says **"Apply migration
7 first"**, do section 7 first. Otherwise send me the message.

**Check** what is loaded:

```sql
select code, block, official_number, sobre_order, na_default, archived, title
  from public.checklist_items
 where state = 'bw' and route = 'medico_drittstaat'
 order by sort_order;
```

Expected for Baden-Württemberg `medico_drittstaat`: 26 rows, from
`bw-medico_drittstaat-n1` to `bw-medico_drittstaat-b5`, none archived;
`bw4`, `bw5` and `bw16` have `na_default` = `true`.

---

## How the rules work, in short

There are two layers, and both must allow something before it works.

1. **Grants** say which actions the website may use on a table at all.
   - Before login (role `anon`): nothing.
   - After login (role `authenticated`): only what each table needs. For
     example, nobody can delete checklist items, and the website can't
     send the date of a tick (the database sets it).
2. **RLS policies** (Row Level Security) say *which rows* each logged-in
   person may touch.

| Table | A client can… | An admin can also… |
|---|---|---|
| `profiles` | read their own; change `first_name` and `last_names`; choose `main_state` once, while it is empty | read all; change `first_name`, `last_names`, `main_state` (also change or clear it), `route`, `plan`. **Nobody** changes `is_admin` through the website (only in the SQL Editor). |
| `routes` | read all | add and change (never delete; use `archived`) |
| `checklist_items` | read active items for **their own state and route**, **only on the paid plan** (no state or no route = no items) | read all (also archived); add and change (never delete; use `archived`) |
| `progress` | read, tick and untick their own (paid only; ticking only for active items of their own state and route) | read everyone's (but not tick for them) |
| `news_posts` | read published posts whose date has come, for their own state or for all states, **only once they have a state**; `paid_only` posts only on the paid plan | read all (drafts too); add, change, delete |
| `news_attachments` | read the rows of the posts they can see (same rules as `news_posts`) | read all; add, change the order (`sort_order` only), fill in a missing preview once (`thumb_path`, migration 12) and delete |
| files in the `news-files` bucket | read (download, signed links, listing) a file only when it has a `news_attachments` row they can read | read every file, also one without a row; upload (only to `<post id>/<uuid>.<jpg/png/webp/pdf>`), change and delete |
| `checklist_templates` | read the template of **their own state and route**, **only on the paid plan** | read all; add and change (never delete) |
| `client_item_settings` (client layer) | **paid plan only:** read their own rows, for steps they can read | read all; add and change (never delete; reset by emptying `applies`, `reason` and `note`) |
| `client_details` | **paid plan only:** read their own | read all; add and change (never delete) |
| `client_documents` ("Mis documentos") | **paid plan only:** read their own rows; never add, change or delete | read all; add (only `user_id`, `path`, `file_name`, `thumb_path`), fill in a missing preview once (`thumb_path`, migration 12) and delete. **Nobody** changes anything else in a row. |
| files in the `client-files` bucket | **paid plan only:** read (download, signed links, listing) a file only when it is the PDF or the preview (`thumb_path`) of their own `client_documents` row; never upload or delete | read every file, also one without a row; upload (only to `<an existing profile's id>/<uuid>.pdf`, or `.jpg` for a preview) and delete. **Nobody** replaces or moves a file. |
| `client_dudas` ("Mis dudas") | **paid plan only:** read, add and change their own (only `user_id`, which must be their own, and `body`); never delete | read all (but not write a client's) |
| `community_posts` | **paid plan only:** read the board (posts with an empty `state`) and **their own state's chat**; post there (only the text and the state); delete their own. At most 5 posts a minute and 100 in 24 hours. Nobody edits posts. | read all (the board and all 16 chats); post anywhere, with no speed limit; delete any post |

**Other things built in:**
- **News for all states:** a news post with an empty `state` is for all
  states.
- **`paid_only`:** it starts ticked on every new post, so remember to untick
  it for free news.
- **Profiles:** a profile is created automatically when someone is invited,
  and its `email` copy follows the login email if it changes.
- **Community posts:** the website only sends the text (and, in a chat, the
  state). The database marks posts by an admin as `is_staff` ("Equipo MNL");
  nobody can send that field. The database removes
  spaces and line breaks at the start and end, refuses empty posts and posts
  over 2,000 characters, and fills in the author, the date and the author
  name. The name is the first word of `first_name` plus the first letter of
  `last_names` ("José" + "Pérez García" → "José P."), just the first word if
  `last_names` is empty ("María"), or "Miembro" if `first_name` is empty. It
  is fixed when the post is written; changing the profile later doesn't
  change old posts. It is the only thing about another member a client can
  see.
- **Deleting an account** in **Authentication → Users** also deletes their
  profile, progress and community posts, and their client layer, details,
  dudas and `client_documents` rows. Their files in `client-files` stay in
  storage (known limit, accepted), invisible to everyone but admins.
- **State codes:** states are stored as the 16 short codes the map uses
  (`by` = Bayern, `nw` = Nordrhein-Westfalen, `th` = Thüringen…). Anything
  else is refused.

## Handy SQL until the admin screens exist

Add a route (the values below are placeholders). The code is permanent, so
choose it carefully: lowercase letters and digits, with single hyphens or
underscores between them (since migration 7).

```sql
insert into public.routes (code, name, sort_order)
values ('route-code', 'Nombre de la ruta', 1);
```

Set a client's name (nombre/s and apellidos):

```sql
update public.profiles
set first_name = 'María Fernanda', last_names = 'García López'
where email = 'client@example.com';
```

When inviting someone through the API instead of the dashboard, the same two
values can be sent as invite metadata (`first_name`, `last_names`); the
profile picks them up automatically.

Set a client's plan, main state and route (here in the SQL Editor you can
also change a state the client already chose):

```sql
update public.profiles
set plan = 'paid', main_state = 'by', route = 'route-code'
where email = 'client@example.com';
```

Retire a checklist item. Never delete it, and never reuse its ID or code:

```sql
update public.checklist_items set archived = true where code = 'by-route-code-010';
```
