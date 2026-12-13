-- =============================================================================
-- RLS check: proves the access rules from migrations 1 to 13 work.
-- =============================================================================
-- Paste this whole file into Supabase's SQL Editor and press "Run".
-- Run it after every migration, and again after any change to policies or
-- grants. It is safe to run as often as you like.
--
-- What it does:
--   1. Checks a few safety nets on the whole database (RLS on every table,
--      nothing for logged-out visitors, and so on).
--   2. Creates 8 fake logins (clients A to G, and an admin), test routes,
--      test checklist items, test news posts and test community posts, and
--      (migration 7) test checklist templates, client-layer rows, client
--      details and dudas. Everything it creates is marked "rls-test", or
--      belongs to a fake login, so it can be found and removed. The admin also uploads
--      a few test files into the "news-files" bucket (rows in
--      storage.objects, no real file content), each in a test news post's
--      folder, plus small copies of the test photos (migration 6), and
--      removes them all again at the end. In the same way (migration 8),
--      the admin uploads a few test PDFs into the "client-files" bucket,
--      in test clients' folders, and they are removed at the end too.
--      For migration 9 it adds client H (paid, Baden-Württemberg), three
--      Baden-Württemberg test posts, test comments, and a few test videos in
--      the "news-videos" bucket (again only rows, no real content).
--      For migration 10 it adds two test steps, "seen" rows and sent CVs
--      for the test clients. To make some client-layer changes and one
--      "seen" date older, it switches off their date trigger for a moment
--      (only for the test users' own rows; it is on again straight away).
--      For migration 11 the admin adds four pinned test posts (Bayern
--      paid-only, Thüringen, a hidden one and a scheduled one).
--      For migration 12 (previews of files) the admin adds a Bayern
--      paid-only test post with a PDF and a video that have previews, and
--      a few more test PDFs with previews in clients' folders of
--      client-files (again only rows, no real content).
--      Migration 13 (the notifications panel) has its own block, marked
--      "BEGIN Migration 13" / "END Migration 13", with its own fake logins
--      (clients I and J and a second admin), which it removes itself.
--   3. Pretends to be each of them in turn, the same way the website would be
--      after a login, and checks what they can and can't see or change.
--   4. Deletes everything it created.
--
-- Result:
--   - Success: the result panel shows "ALL RLS TESTS PASSED".
--   - Failure: you get an error starting with "FAIL:" that says which check
--     failed. All test data is thrown away automatically, because the error
--     undoes everything the script did.
--
-- Your real data is never touched: the checks only look at the test rows.
-- Don't give real routes, checklist codes or news titles names that start
-- with "rls-test" / "[rls-test]", or the clean-up step would delete them.
-- =============================================================================

do $test$
declare
  -- the fake users
  a      uuid := gen_random_uuid();   -- client A: free plan, no state at first, no name
  b      uuid := gen_random_uuid();   -- client B: paid, Bayern, "José" "Pérez García"
  c      uuid := gen_random_uuid();   -- client C: paid, no state, no name
  adm    uuid := gen_random_uuid();   -- an admin: "María Fernanda" "García López"
  d      uuid := gen_random_uuid();   -- client D: paid, Thüringen, "Ana" "Ruiz"
  -- migration 7 (set up in its own section near the end)
  ce     uuid := gen_random_uuid();   -- client E: paid, Bayern, the other test route
  cf     uuid := gen_random_uuid();   -- client F: paid, Thüringen, B's route
  cg     uuid := gen_random_uuid();   -- client G: paid, Bayern, B's route (exactly like B)
  -- migration 9 (set up in its own section near the end)
  ch     uuid := gen_random_uuid();   -- client H: paid, Baden-Württemberg, "Lucía" "Mora"
  -- test content
  item_active    uuid;
  item_archived  uuid;
  item_other_state  uuid;   -- for Thüringen, on client B's route
  item_other_route  uuid;   -- for Bayern, on another route
  test_items     uuid[];    -- the four test items above
  n_free         uuid;   -- published, for Bayern, free for everyone
  n_paid         uuid;   -- published, for Bayern, paid_only (by default)
  n_draft        uuid;   -- not published
  n_future       uuid;   -- published, but its date is tomorrow
  n_all          uuid;   -- published, for all states, free for everyone
  n_other        uuid;   -- published, for Thüringen, free for everyone
  p_adm          uuid;   -- community post by the admin
  p_b            uuid;   -- community post by client B
  p_c1           uuid;   -- community post by client C, before C has a name
  p_c2           uuid;   -- community post by client C, after setting a first name
  p_b_chat       uuid;   -- client B's message in Bayern's chat
  p_d_chat       uuid;   -- client D's message in Thüringen's chat
  -- test files (migration 5): "<post id>/<uuid>.<ending>" in the bucket
  -- news-files, one per test post, each with a news_attachments row...
  f_free         text;
  f_paid         text;
  f_draft        text;
  f_future       text;
  f_all          text;
  f_other        text;
  -- ...and one in the paid Bayern post's folder with NO row
  f_orphan       text;
  test_files     text[];   -- the seven test files above
  -- small copies of photos (migration 6), in the same folders: one for each
  -- test photo above (free, paid, draft, Thüringen)...
  t_free         text;
  t_paid         text;
  t_draft        text;
  t_other        text;
  -- ...a photo with a small copy in the future post (its other file is a PDF)...
  fp_future      text;
  t_future       text;
  -- ...and a photo with a small copy in the paid Bayern post whose row the
  -- admin removes, leaving both files behind
  f_removed      text;
  t_removed      text;
  thumb_files    text[];   -- the eight files of migration 6 above
  -- client documents (migration 8): "<client id>/<uuid>.pdf" in the bucket
  -- client-files. B has two with a row and one with NO row; G and A (free)
  -- one each, with a row.
  doc_b1         text;
  doc_b2         text;
  doc_b_orphan   text;
  doc_g          text;
  doc_a          text;
  doc_files      text[];   -- the five files above
  -- migration 9: Baden-Württemberg test posts...
  n_bw           uuid;   -- published, for Baden-Württemberg only, free for everyone
  n_bw_draft     uuid;   -- for Baden-Württemberg, not published
  n_bw_future    uuid;   -- for Baden-Württemberg, published, but its date is tomorrow
  -- ...test comments...
  cm_h1          uuid;   -- H's comment on the BW post
  cm_h_all       uuid;   -- H's comment on the post for all states
  cm_adm         uuid;   -- the admin's comment on the BW post
  cm_adm_draft   uuid;   -- the admin's comment on the BW draft
  -- ...and test videos in the bucket news-videos: two with a row in the BW
  -- post, one in the BW post with NO row, one with a row in the BW draft
  v_mp4          text;
  v_mov          text;
  v_orphan       text;
  v_draft        text;
  video_files    text[];   -- the four videos above
  -- Every check below looks only at the test's own rows and files, never
  -- a whole table or bucket, so real comments, videos and posts never
  -- change a result: comments only on these test posts...
  comment_posts  uuid[];   -- n_bw, n_bw_draft, n_bw_future and n_all
  names          text[];
  -- migration 10: two more test steps on B's checklist (Bayern, rls-test-route)
  item_dot       uuid;   -- block 3: B's "aplica" without a note
  item_reason    uuid;   -- block 4: B's row with only a reason (doesn't count)
  -- migration 11: pinned test posts, added by the admin
  n_pin_by       uuid;   -- pinned, for Bayern, published, paid_only
  n_pin_th       uuid;   -- pinned, for Thüringen, published, free for everyone
  n_pin_hidden   uuid;   -- pinned, for Bayern, NOT published
  n_pin_future   uuid;   -- pinned, for Bayern, published, but its date is tomorrow
  pinned_news    uuid[]; -- the four above
  -- migration 12: previews. A Bayern paid-only post with a PDF and a video
  -- that have previews, an older PDF that gets one later, and a preview
  -- with no row...
  n_pv           uuid;
  pv_pdf_file    text;
  pv_pdf         text;
  pv_vid_file    text;   -- in news-videos; its preview is in news-files
  pv_vid         text;
  pv_old_file    text;
  pv_old         text;
  pv_orphan      text;
  news_preview_files text[];  -- the files above in news-files
  -- ...and, in client-files, B's and G's PDFs with previews, B's older PDF
  -- that gets one later, and a preview in B's folder with no row
  dpv_b_doc      text;
  dpv_b          text;
  dpv_g_doc      text;
  dpv_g          text;
  dpv_old_doc    text;
  dpv_old        text;
  dpv_orphan     text;
  doc_preview_files text[];   -- the seven files above
  -- the 16 state codes (the same list as public.state_code in migration 1)
  states  text[] := array['bw', 'by', 'be', 'bb', 'hb', 'hh', 'he', 'mv',
                          'ni', 'nw', 'rp', 'sl', 'sn', 'st', 'sh', 'th'];
  s       text;          -- one state code, in loops
  -- helpers
  all_news  uuid[];      -- every test news post
  rc     bigint;         -- rows changed by the last statement
  cnt    bigint;
  txt    text;
  fn     text;
  rel    text;
  i      int;            -- loop counter
  ok     int := 0;       -- passed checks
begin
  -- ---------------------------------------------------------------------------
  -- Setup, as you (postgres) in the SQL Editor
  -- ---------------------------------------------------------------------------
  insert into auth.users (instance_id, id, aud, role, email,
                          raw_app_meta_data, raw_user_meta_data,
                          created_at, updated_at)
  values
    ('00000000-0000-0000-0000-000000000000', a,   'authenticated', 'authenticated',
     'rls-test-a@example.invalid',     '{}', '{}', now(), now()),
    ('00000000-0000-0000-0000-000000000000', b,   'authenticated', 'authenticated',
     'rls-test-b@example.invalid',     '{}',
     '{"first_name": "José", "last_names": "Pérez García"}', now(), now()),
    ('00000000-0000-0000-0000-000000000000', c,   'authenticated', 'authenticated',
     'rls-test-c@example.invalid',     '{}', '{}', now(), now()),
    ('00000000-0000-0000-0000-000000000000', adm, 'authenticated', 'authenticated',
     'rls-test-admin@example.invalid', '{}',
     '{"first_name": "María Fernanda", "last_names": "García López"}', now(), now()),
    ('00000000-0000-0000-0000-000000000000', d,   'authenticated', 'authenticated',
     'rls-test-d@example.invalid',     '{}',
     '{"first_name": "Ana", "last_names": "Ruiz"}', now(), now());

  -- CHECK: a profile was created automatically for each new login
  select count(*) into cnt from public.profiles
   where id in (a, b, c, adm) and plan = 'free' and not is_admin
     and email like 'rls-test-%@example.invalid';
  if cnt <> 4 then raise exception 'FAIL: new logins did not get a free, non-admin profile each'; end if;
  ok := ok + 1;

  -- CHECK: first_name and last_names were copied from the invite's data
  select count(*) into cnt from public.profiles
   where id = b and first_name = 'José' and last_names = 'Pérez García';
  if cnt <> 1 then raise exception 'FAIL: a new login did not get first_name and last_names from the invite'; end if;
  select count(*) into cnt from public.profiles
   where id = a and first_name is null and last_names is null;
  if cnt <> 1 then raise exception 'FAIL: a login invited without a name did not get empty names'; end if;
  ok := ok + 1;

  -- CHECK: logged-out visitors may run no function in the private schema,
  -- and nobody may call a trigger function directly
  for fn in
    select p.oid::regprocedure::text from pg_proc p
     where p.pronamespace = 'private'::regnamespace
       and has_function_privilege('anon', p.oid, 'EXECUTE')
  loop
    raise exception 'FAIL: logged-out visitors may run the function %', fn;
  end loop;
  for fn in
    select p.oid::regprocedure::text from pg_proc p
     where p.pronamespace = 'private'::regnamespace
       and p.prorettype = 'trigger'::regtype
       and has_function_privilege('authenticated', p.oid, 'EXECUTE')
  loop
    raise exception 'FAIL: logged-in users may call the trigger function % directly', fn;
  end loop;
  if not has_function_privilege('authenticated', 'private.my_state()', 'EXECUTE') then
    raise exception 'FAIL: logged-in users may not run private.my_state(), which the news rule needs';
  end if;
  ok := ok + 1;

  -- CHECK: logged-in users may run private.my_route(), which the checklist
  -- rule needs (the loop above already proves logged-out visitors can't)
  if not has_function_privilege('authenticated', 'private.my_route()', 'EXECUTE') then
    raise exception 'FAIL: logged-in users may not run private.my_route(), which the checklist rule needs';
  end if;
  ok := ok + 1;

  -- ---------------------------------------------------------------------------
  -- Safety nets on the whole database (not only the test rows)
  -- ---------------------------------------------------------------------------
  -- CHECK: every table in public has Row Level Security switched on
  for rel in
    select c.oid::regclass::text from pg_class c
     where c.relnamespace = 'public'::regnamespace
       and c.relkind in ('r', 'p')            -- tables and partitioned tables
       and not c.relrowsecurity
  loop
    raise exception 'FAIL: the table % has Row Level Security switched off', rel;
  end loop;
  ok := ok + 1;

  -- CHECK: logged-out visitors have no rights at all on any table or view in
  -- public, not even on single columns
  for rel in
    select c.oid::regclass::text from pg_class c
     where c.relnamespace = 'public'::regnamespace
       and c.relkind in ('r', 'p', 'v', 'm', 'f')
       and (has_table_privilege('anon', c.oid,
              'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
            or has_any_column_privilege('anon', c.oid,
              'SELECT, INSERT, UPDATE, REFERENCES'))
  loop
    raise exception 'FAIL: logged-out visitors have rights on %', rel;
  end loop;
  ok := ok + 1;

  -- CHECK: every SECURITY DEFINER function in our schemas (public, private)
  -- has a fixed search_path, so nobody can trick it with a look-alike table
  for fn in
    select p.oid::regprocedure::text from pg_proc p
     where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
       and p.prosecdef
       and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) as cfg
                        where cfg like 'search_path=%')
  loop
    raise exception 'FAIL: the SECURITY DEFINER function % has no fixed search_path', fn;
  end loop;
  ok := ok + 1;

  -- CHECK: there are no views in public (a view can skip the RLS rules of the
  -- tables it reads)
  for rel in
    select c.oid::regclass::text from pg_class c
     where c.relnamespace = 'public'::regnamespace
       and c.relkind in ('v', 'm')
  loop
    raise exception 'FAIL: public has the view %', rel;
  end loop;
  ok := ok + 1;

  -- CHECK: nobody may change is_admin through the website, but admins can
  -- still change the columns the admin screens send
  if has_column_privilege('authenticated', 'public.profiles', 'is_admin', 'UPDATE')
  or has_column_privilege('anon', 'public.profiles', 'is_admin', 'UPDATE') then
    raise exception 'FAIL: the website has the right to change is_admin';
  end if;
  if not (has_column_privilege('authenticated', 'public.profiles', 'main_state', 'UPDATE')
      and has_column_privilege('authenticated', 'public.profiles', 'route', 'UPDATE')
      and has_column_privilege('authenticated', 'public.profiles', 'plan', 'UPDATE')
      and has_column_privilege('authenticated', 'public.profiles', 'first_name', 'UPDATE')
      and has_column_privilege('authenticated', 'public.profiles', 'last_names', 'UPDATE')) then
    raise exception 'FAIL: the website lost the right to change main_state, route, plan or the names';
  end if;
  ok := ok + 1;

  -- CHECK: on community posts, the website may send only the text and the
  -- state: not the "Equipo MNL" field, the author, the name, the date or the id
  if not (has_column_privilege('authenticated', 'public.community_posts', 'body', 'INSERT')
      and has_column_privilege('authenticated', 'public.community_posts', 'state', 'INSERT')) then
    raise exception 'FAIL: the website may not send the text or the state of a community post';
  end if;
  if has_column_privilege('authenticated', 'public.community_posts', 'is_staff', 'INSERT')
  or has_column_privilege('authenticated', 'public.community_posts', 'author_id', 'INSERT')
  or has_column_privilege('authenticated', 'public.community_posts', 'author_name', 'INSERT')
  or has_column_privilege('authenticated', 'public.community_posts', 'created_at', 'INSERT')
  or has_column_privilege('authenticated', 'public.community_posts', 'id', 'INSERT')
  or has_any_column_privilege('authenticated', 'public.community_posts', 'UPDATE') then
    raise exception 'FAIL: the website may send more than the text and the state of a community post, or edit posts';
  end if;
  ok := ok + 1;

  -- CHECK: the website's roles (logged out and logged in) can't run Supabase's
  -- public.rls_auto_enable(). Where that function doesn't exist (the local
  -- test database), there is nothing to run.
  if to_regprocedure('public.rls_auto_enable()') is not null
     and (has_function_privilege('anon', 'public.rls_auto_enable()', 'EXECUTE')
       or has_function_privilege('authenticated', 'public.rls_auto_enable()', 'EXECUTE')) then
    raise exception 'FAIL: the website''s roles can run public.rls_auto_enable()';
  end if;
  ok := ok + 1;

  -- CHECK: on news_attachments the website may change only sort_order, and
  -- may not send the id or the date (the database sets them)
  if not (has_column_privilege('authenticated', 'public.news_attachments', 'post_id', 'INSERT')
      and has_column_privilege('authenticated', 'public.news_attachments', 'path', 'INSERT')
      and has_column_privilege('authenticated', 'public.news_attachments', 'sort_order', 'UPDATE')) then
    raise exception 'FAIL: the website lost the right to add attachments or change their order';
  end if;
  if has_column_privilege('authenticated', 'public.news_attachments', 'id', 'INSERT')
  or has_column_privilege('authenticated', 'public.news_attachments', 'created_at', 'INSERT')
  or has_column_privilege('authenticated', 'public.news_attachments', 'post_id', 'UPDATE')
  or has_column_privilege('authenticated', 'public.news_attachments', 'kind', 'UPDATE')
  or has_column_privilege('authenticated', 'public.news_attachments', 'path', 'UPDATE')
  or has_column_privilege('authenticated', 'public.news_attachments', 'file_name', 'UPDATE')
  or has_column_privilege('authenticated', 'public.news_attachments', 'description', 'UPDATE') then
    raise exception 'FAIL: the website may send more than it should on news_attachments';
  end if;
  ok := ok + 1;

  -- CHECK (migrations 6 and 12): the website may send a preview's path when
  -- it adds a row, and (since migration 12) fill in an empty one later; the
  -- trigger keep_news_attachment_thumb_path stops any other change (checked
  -- in the migration 12 section). Logged-out visitors may do neither.
  if not (has_column_privilege('authenticated', 'public.news_attachments', 'thumb_path', 'INSERT')
      and has_column_privilege('authenticated', 'public.news_attachments', 'thumb_path', 'UPDATE')) then
    raise exception 'FAIL: the website may not send thumb_path when it adds or completes an attachment';
  end if;
  if has_column_privilege('anon', 'public.news_attachments', 'thumb_path', 'INSERT')
  or has_column_privilege('anon', 'public.news_attachments', 'thumb_path', 'UPDATE') then
    raise exception 'FAIL: thumb_path can be sent by a logged-out visitor';
  end if;
  ok := ok + 1;

  -- CHECK: the bucket news-files is private, at most 10 MB per file, and
  -- takes only JPEG, PNG, WebP and PDF
  select count(*) into cnt from storage.buckets
   where id = 'news-files'
     and public is false
     and file_size_limit = 10485760
     and cardinality(allowed_mime_types) = 4
     and allowed_mime_types @> array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
  if cnt <> 1 then
    raise exception 'FAIL: the bucket news-files is missing, public, or has the wrong size limit or file types';
  end if;
  ok := ok + 1;

  -- CHECK: storage.objects has Row Level Security on, and the four rules of
  -- migration 5 (read, upload, update, delete)
  select count(*) into cnt from pg_class
   where oid = 'storage.objects'::regclass and relrowsecurity;
  if cnt <> 1 then raise exception 'FAIL: storage.objects has Row Level Security switched off'; end if;
  select count(*) into cnt from pg_policies
   where schemaname = 'storage' and tablename = 'objects' and policyname like 'news-files:%';
  if cnt <> 4 then raise exception 'FAIL: storage.objects has % news-files rules instead of 4', cnt; end if;
  ok := ok + 1;

  -- Supabase may refuse to delete storage rows with plain SQL ("use the
  -- Storage API instead"). This lets the test remove its own test files.
  -- It lasts only until the end of this test run.
  perform set_config('storage.allow_delete_query', 'true', true);

  -- You can make someone an admin from the SQL Editor
  update public.profiles set is_admin = true where id = adm;

  -- CHECK: the SQL Editor (you, postgres) can give and take away is_admin
  select count(*) into cnt from public.profiles where id = adm and is_admin;
  if cnt <> 1 then raise exception 'FAIL: the SQL Editor could not make the admin an admin'; end if;
  update public.profiles set is_admin = true  where id = c;
  update public.profiles set is_admin = false where id = c;
  select count(*) into cnt from public.profiles where id = c and not is_admin;
  if cnt <> 1 then raise exception 'FAIL: the SQL Editor could not take away is_admin'; end if;
  ok := ok + 1;

  -- Test content (also created by you, so the checks below don't depend on it)
  insert into public.routes (code, name) values ('rls-test-route', 'Ruta de prueba');
  insert into public.checklist_items (code, state, route, title)
    values ('rls-test-001', 'by', 'rls-test-route', 'Prueba activa')
    returning id into item_active;
  insert into public.checklist_items (code, state, route, title, archived)
    values ('rls-test-002', 'by', 'rls-test-route', 'Prueba archivada', true)
    returning id into item_archived;
  insert into public.routes (code, name) values ('rls-test-route-otra', 'Otra ruta de prueba');
  insert into public.checklist_items (code, state, route, title)
    values ('rls-test-004', 'th', 'rls-test-route', 'Prueba de otro estado')
    returning id into item_other_state;
  insert into public.checklist_items (code, state, route, title)
    values ('rls-test-005', 'by', 'rls-test-route-otra', 'Prueba de otra ruta')
    returning id into item_other_route;
  test_items := array[item_active, item_archived, item_other_state, item_other_route];
  insert into public.news_posts (title, state, published, paid_only)
    values ('[rls-test] gratis', 'by', true, false) returning id into n_free;
  insert into public.news_posts (title, state, published, paid_only)
    values ('[rls-test] de pago', 'by', true, true) returning id into n_paid;
  insert into public.news_posts (title, state, published, paid_only)
    values ('[rls-test] borrador', 'by', false, false) returning id into n_draft;
  insert into public.news_posts (title, state, published, paid_only, published_at)
    values ('[rls-test] futuro', 'by', true, false, now() + interval '1 day')
    returning id into n_future;
  insert into public.news_posts (title, state, published, paid_only)
    values ('[rls-test] todos los estados', null, true, false) returning id into n_all;
  insert into public.news_posts (title, state, published, paid_only)
    values ('[rls-test] Thüringen', 'th', true, false) returning id into n_other;
  all_news := array[n_free, n_paid, n_draft, n_future, n_all, n_other];
  -- Client D: paid, Thüringen (for the state chat checks)
  update public.profiles set plan = 'paid', main_state = 'th' where id = d;

  -- ===========================================================================
  -- As the ADMIN (logged in on the website)
  -- ===========================================================================
  perform set_config('request.jwt.claims',
    json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: admin can add a route, a checklist item and a news post
  insert into public.routes (code, name) values ('rls-test-route-2', 'Ruta de prueba 2');
  insert into public.checklist_items (code, state, route, title)
    values ('rls-test-003', 'th', 'rls-test-route-2', 'Prueba del admin');
  insert into public.news_posts (title, state) values ('[rls-test] del admin', 'th');
  ok := ok + 1;

  -- CHECK: a new news post is paid_only (and not published) unless the admin changes it
  select count(*) into cnt from public.news_posts
   where title = '[rls-test] del admin' and paid_only and not published;
  if cnt <> 1 then raise exception 'FAIL: a new news post is not paid_only and unpublished by default'; end if;
  ok := ok + 1;

  -- CHECK: admin can change another user's plan, main state and route
  update public.profiles
     set plan = 'paid', main_state = 'by', route = 'rls-test-route'
   where id = b;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: admin could not change client B''s plan/state/route'; end if;
  update public.profiles set plan = 'paid' where id = c;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: admin could not change client C''s plan'; end if;
  ok := ok + 1;

  -- CHECK: admin can post on the board; the name comes from first_name and
  -- last_names ("María Fernanda" + "García López" -> "María G.")
  insert into public.community_posts (body) values ('Bienvenidos al tablón')
    returning id into p_adm;
  select author_name into txt from public.community_posts where id = p_adm;
  if txt is distinct from 'María G.' then
    raise exception 'FAIL: admin''s author name is "%" instead of "María G."', txt;
  end if;
  ok := ok + 1;

  -- CHECK: the admin's board post has an empty state and is marked as staff
  -- ("Equipo MNL") by the database
  select count(*) into cnt from public.community_posts
   where id = p_adm and state is null and is_staff;
  if cnt <> 1 then raise exception 'FAIL: the admin''s board post is not on the board, or not marked as staff'; end if;
  ok := ok + 1;

  -- CHECK: the admin (who has no state) posts in the chat of each of the 16
  -- states, and each message is marked as staff
  begin
    foreach s in array states loop
      insert into public.community_posts (body, state) values ('[rls-test] chat ' || s, s);
    end loop;
  exception when sqlstate 'PT429' then
    raise exception 'FAIL: the speed limit stopped the admin';
  end;
  select count(distinct state) into cnt from public.community_posts
   where author_id = adm and state is not null and is_staff;
  if cnt <> 16 then raise exception 'FAIL: the admin posted staff messages in % state chats instead of 16', cnt; end if;
  ok := ok + 1;

  -- CHECK: admins are exempt from the speed limit: that was 17 posts in one
  -- minute, and three more still go through
  begin
    insert into public.community_posts (body)
      select '[rls-test] aviso ' || g from generate_series(1, 3) g;
  exception when sqlstate 'PT429' then
    raise exception 'FAIL: the speed limit stopped the admin';
  end;
  select count(*) into cnt from public.community_posts
   where author_id = adm and created_at > now() - interval '1 minute';
  if cnt <> 20 then raise exception 'FAIL: the admin has % posts within a minute instead of 20', cnt; end if;
  ok := ok + 1;

  -- CHECK: even an admin cannot set the staff field themselves
  begin
    insert into public.community_posts (body, is_staff) values ('x', false);
    raise exception 'FAIL: admin set is_staff on a post';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- ---------------------------------------------------------------------------
  -- Photos and PDFs of news posts (migration 5), still as the admin
  -- ---------------------------------------------------------------------------
  -- One test file per test news post, added the way the website does it:
  -- first the file (a row in storage.objects, which is what the Storage
  -- service writes on upload), then its news_attachments row. Plus one file
  -- with NO row, in the paid Bayern post's folder: like an upload whose row
  -- was never saved, or a file whose row was removed but the file wasn't.
  f_free   := n_free::text   || '/' || gen_random_uuid()::text || '.jpg';
  f_paid   := n_paid::text   || '/' || gen_random_uuid()::text || '.png';
  f_draft  := n_draft::text  || '/' || gen_random_uuid()::text || '.webp';
  f_future := n_future::text || '/' || gen_random_uuid()::text || '.pdf';
  f_all    := n_all::text    || '/' || gen_random_uuid()::text || '.pdf';
  f_other  := n_other::text  || '/' || gen_random_uuid()::text || '.jpg';
  f_orphan := n_paid::text   || '/' || gen_random_uuid()::text || '.jpg';
  test_files := array[f_free, f_paid, f_draft, f_future, f_all, f_other, f_orphan];
  -- Small copies are always ".jpg" (migration 6)
  t_free    := n_free::text   || '/' || gen_random_uuid()::text || '.jpg';
  t_paid    := n_paid::text   || '/' || gen_random_uuid()::text || '.jpg';
  t_draft   := n_draft::text  || '/' || gen_random_uuid()::text || '.jpg';
  t_other   := n_other::text  || '/' || gen_random_uuid()::text || '.jpg';
  fp_future := n_future::text || '/' || gen_random_uuid()::text || '.jpg';
  t_future  := n_future::text || '/' || gen_random_uuid()::text || '.jpg';
  f_removed := n_paid::text   || '/' || gen_random_uuid()::text || '.jpg';
  t_removed := n_paid::text   || '/' || gen_random_uuid()::text || '.jpg';
  thumb_files := array[t_free, t_paid, t_draft, t_other, fp_future, t_future, f_removed, t_removed];

  -- CHECK: admin can upload files to the bucket and add their rows
  insert into storage.objects (bucket_id, name)
    select 'news-files', unnest(test_files);
  get diagnostics rc = row_count;
  if rc <> 7 then raise exception 'FAIL: admin uploaded % of 7 test files', rc; end if;
  -- The small copies of the photos (migration 6) are uploaded too, before
  -- the rows, the way the website does it: photo, small copy, then the row
  insert into storage.objects (bucket_id, name)
    select 'news-files', unnest(thumb_files);
  get diagnostics rc = row_count;
  if rc <> 8 then raise exception 'FAIL: admin uploaded % of 8 test files of migration 6', rc; end if;
  insert into public.news_attachments (post_id, kind, path, file_name, description, sort_order, thumb_path)
  values (n_free,   'image', f_free,   'foto.jpg',      'Una foto de prueba', 0, t_free),
         (n_paid,   'image', f_paid,   'captura.png',   null, 0, t_paid),
         (n_draft,  'image', f_draft,  'borrador.webp', null, 0, t_draft),
         (n_future, 'pdf',   f_future, 'futuro.pdf',    null, 0, null),
         (n_all,    'pdf',   f_all,    'todos.pdf',     null, 0, null),
         (n_other,  'image', f_other,  'thueringen.jpg', null, 0, t_other);
  get diagnostics rc = row_count;
  if rc <> 6 then raise exception 'FAIL: admin added % of 6 attachment rows', rc; end if;
  ok := ok + 1;

  -- CHECK (migration 6): admin adds a photo with a small copy to the future
  -- post, and one to the paid Bayern post; then removes the second one's
  -- row the way the website starts removing a photo (row first). Its two
  -- files stay behind, like when deleting the files fails.
  insert into public.news_attachments (post_id, kind, path, file_name, sort_order, thumb_path)
  values (n_future, 'image', fp_future, 'futura.jpg',  1, t_future),
         (n_paid,   'image', f_removed, 'quitada.jpg', 1, t_removed);
  get diagnostics rc = row_count;
  if rc <> 2 then raise exception 'FAIL: admin added % of 2 photo rows with a small copy', rc; end if;
  delete from public.news_attachments where path = f_removed;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: admin could not remove the row of a photo with a small copy'; end if;
  ok := ok + 1;

  -- CHECK (migrations 6 and 12): not even an admin can change or remove a
  -- small copy's path once it is set (the trigger of migration 12 refuses)
  begin
    update public.news_attachments set thumb_path = null where path = f_free;
    raise exception 'FAIL: admin changed the small copy of an attachment';
  exception when check_violation then ok := ok + 1;
  end;

  -- CHECK: admin can change the order of a post's files, but nothing else
  -- of an attachment row (not its post, path, kind or name)
  update public.news_attachments set sort_order = 1 where path = f_free;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: admin could not change the order of a file'; end if;
  begin
    update public.news_attachments set path = f_orphan where path = f_free;
    raise exception 'FAIL: admin changed the path of an attachment';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    update public.news_attachments set file_name = 'otro.jpg' where path = f_free;
    raise exception 'FAIL: admin changed the file name of an attachment';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: the bucket refuses badly named files, even from an admin: the
  -- uploaded file's own name, a folder that isn't a post, a folder that
  -- isn't a uuid at all, a sub-folder, or another ending (SVG, HTML)
  names := array[
    n_free::text || '/foto-de-maria.jpg',
    gen_random_uuid()::text || '/' || gen_random_uuid()::text || '.jpg',
    'no-es-un-uuid/' || gen_random_uuid()::text || '.jpg',
    n_free::text || '/carpeta/' || gen_random_uuid()::text || '.jpg',
    n_free::text || '/' || gen_random_uuid()::text || '.svg',
    n_free::text || '/' || gen_random_uuid()::text || '.html',
    n_free::text || '/' || upper(gen_random_uuid()::text) || '.jpg'];
  foreach txt in array names loop
    begin
      insert into storage.objects (bucket_id, name) values ('news-files', txt);
      raise exception 'FAIL: admin uploaded a file named %', txt;
    exception when insufficient_privilege then null;
    end;
  end loop;
  ok := ok + 1;

  -- CHECK: an attachment row must point into its own post's folder, with a
  -- uuid as the name and an ending that matches its kind; file_name 1 to 200
  -- characters; description empty or 1 to 200 characters
  for i in 1 .. 7 loop
    begin
      case i
        when 1 then  -- another post's folder
          insert into public.news_attachments (post_id, kind, path, file_name)
            values (n_free, 'image', n_paid::text || '/' || gen_random_uuid()::text || '.jpg', 'x.jpg');
        when 2 then  -- the uploaded file's own name in the path
          insert into public.news_attachments (post_id, kind, path, file_name)
            values (n_free, 'image', n_free::text || '/foto.jpg', 'foto.jpg');
        when 3 then  -- a photo with a .pdf ending
          insert into public.news_attachments (post_id, kind, path, file_name)
            values (n_free, 'image', n_free::text || '/' || gen_random_uuid()::text || '.pdf', 'x.pdf');
        when 4 then  -- a PDF with a .jpg ending
          insert into public.news_attachments (post_id, kind, path, file_name)
            values (n_free, 'pdf', n_free::text || '/' || gen_random_uuid()::text || '.jpg', 'x.jpg');
        when 5 then  -- file name of 201 characters
          insert into public.news_attachments (post_id, kind, path, file_name)
            values (n_free, 'pdf', n_free::text || '/' || gen_random_uuid()::text || '.pdf', repeat('a', 197) || '.pdf');
        when 6 then  -- empty file name
          insert into public.news_attachments (post_id, kind, path, file_name)
            values (n_free, 'pdf', n_free::text || '/' || gen_random_uuid()::text || '.pdf', '');
        when 7 then  -- empty description (no description is NULL)
          insert into public.news_attachments (post_id, kind, path, file_name, description)
            values (n_free, 'image', n_free::text || '/' || gen_random_uuid()::text || '.jpg', 'x.jpg', '');
      end case;
      raise exception 'FAIL: news_attachments accepted bad row number % of this check', i;
    exception when check_violation then null;
    end;
  end loop;
  ok := ok + 1;

  -- CHECK (migrations 6 and 12): a small copy (since migration 12 also a
  -- PDF's or a video's preview) is in its own post's folder, as
  -- "<uuid>.jpg" in lowercase, and is never the file itself
  for i in 1 .. 5 loop
    begin
      case i
        when 1 then  -- a PDF whose preview is the PDF itself
          txt := n_free::text || '/' || gen_random_uuid()::text || '.pdf';
          insert into public.news_attachments (post_id, kind, path, file_name, thumb_path)
            values (n_free, 'pdf', txt, 'x.pdf', txt);
        when 2 then  -- the small copy in another post's folder
          insert into public.news_attachments (post_id, kind, path, file_name, thumb_path)
            values (n_free, 'image', n_free::text || '/' || gen_random_uuid()::text || '.jpg', 'x.jpg',
                    n_paid::text || '/' || gen_random_uuid()::text || '.jpg');
        when 3 then  -- the small copy is the photo itself
          txt := n_free::text || '/' || gen_random_uuid()::text || '.jpg';
          insert into public.news_attachments (post_id, kind, path, file_name, thumb_path)
            values (n_free, 'image', txt, 'x.jpg', txt);
        when 4 then  -- a small copy that isn't a .jpg
          insert into public.news_attachments (post_id, kind, path, file_name, thumb_path)
            values (n_free, 'image', n_free::text || '/' || gen_random_uuid()::text || '.jpg', 'x.jpg',
                    n_free::text || '/' || gen_random_uuid()::text || '.png');
        when 5 then  -- a small copy in capitals
          insert into public.news_attachments (post_id, kind, path, file_name, thumb_path)
            values (n_free, 'image', n_free::text || '/' || gen_random_uuid()::text || '.jpg', 'x.jpg',
                    n_free::text || '/' || upper(gen_random_uuid()::text) || '.jpg');
      end case;
      raise exception 'FAIL: news_attachments accepted bad small copy number % of this check', i;
    exception when check_violation then null;
    end;
  end loop;
  ok := ok + 1;

  -- ===========================================================================
  -- As CLIENT A (free plan, no state yet)
  -- ===========================================================================
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: A sees exactly one profile, their own
  select count(*) into cnt from public.profiles;
  if cnt <> 1 then raise exception 'FAIL: client A sees % profiles instead of only their own', cnt; end if;
  select count(*) into cnt from public.profiles where id = a;
  if cnt <> 1 then raise exception 'FAIL: client A cannot see their own profile'; end if;
  ok := ok + 1;

  -- CHECK: A can change their own first name and last names
  update public.profiles set first_name = 'Cliente', last_names = 'A' where id = a;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: client A could not change their own name'; end if;
  ok := ok + 1;

  -- CHECK: A cannot change client B's profile
  update public.profiles set first_name = 'hacked' where id = b;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client A changed client B''s profile'; end if;
  ok := ok + 1;

  -- CHECK: A cannot make themselves paid
  begin
    update public.profiles set plan = 'paid' where id = a;
    raise exception 'FAIL: client A changed their own plan';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: A cannot make themselves admin
  begin
    update public.profiles set is_admin = true where id = a;
    raise exception 'FAIL: client A made themselves admin';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: A cannot change their own route
  begin
    update public.profiles set route = 'rls-test-route' where id = a;
    raise exception 'FAIL: client A changed their own route';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: A, with no state chosen, sees no news at all, not even the free
  -- Bayern post or the free all-states post
  select count(*) into cnt from public.news_posts where id = any (all_news);
  if cnt <> 0 then raise exception 'FAIL: client A, with no state, sees % test news posts instead of 0', cnt; end if;
  ok := ok + 1;

  -- CHECK: A cannot choose a state that doesn't exist
  begin
    update public.profiles set main_state = 'xx' where id = a;
    raise exception 'FAIL: client A chose a state that doesn''t exist';
  exception when check_violation then ok := ok + 1;
  end;

  -- CHECK: A can choose their state once, while it is empty
  update public.profiles set main_state = 'by' where id = a;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: client A could not choose their state'; end if;
  ok := ok + 1;

  -- CHECK: once chosen, A can't change it or clear it
  begin
    update public.profiles set main_state = 'nw' where id = a;
    raise exception 'FAIL: client A changed their state after choosing it';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    update public.profiles set main_state = null where id = a;
    raise exception 'FAIL: client A cleared their state after choosing it';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: A (free, Bayern) now sees only the free, published, current news
  -- for Bayern and for all states; not Thüringen's post
  select count(*) into cnt from public.news_posts where id = any (all_news);
  if cnt <> 2 then raise exception 'FAIL: free client A (Bayern) sees % test news posts instead of 2', cnt; end if;
  select count(*) into cnt from public.news_posts where id in (n_free, n_all);
  if cnt <> 2 then raise exception 'FAIL: free client A cannot see the free Bayern post and the all-states post'; end if;
  ok := ok + 1;

  -- CHECK: A (free, Bayern) reads the files (rows and stored files) of
  -- exactly those two posts: the free Bayern post and the all-states post
  select count(*) into cnt from public.news_attachments where path = any (test_files);
  if cnt <> 2 then raise exception 'FAIL: free client A reads % test attachment rows instead of 2', cnt; end if;
  select count(*) into cnt from storage.objects where bucket_id = 'news-files' and name = any (test_files);
  if cnt <> 2 then raise exception 'FAIL: free client A reads % test files instead of 2', cnt; end if;
  select count(*) into cnt from storage.objects where bucket_id = 'news-files' and name in (f_free, f_all);
  if cnt <> 2 then raise exception 'FAIL: free client A cannot read the files of the free and the all-states post'; end if;
  ok := ok + 1;

  -- CHECK: A (free) can't read the file of the paid-only Bayern post
  select count(*) into cnt from public.news_attachments where path = f_paid;
  if cnt <> 0 then raise exception 'FAIL: free client A reads the attachment row of a paid-only post'; end if;
  select count(*) into cnt from storage.objects where bucket_id = 'news-files' and name = f_paid;
  if cnt <> 0 then raise exception 'FAIL: free client A reads the file of a paid-only post'; end if;
  ok := ok + 1;

  -- CHECK (migration 6): A reads the small copy of exactly the photo A can
  -- read (the free Bayern post's), not the paid-only post's
  select count(*) into cnt from storage.objects where bucket_id = 'news-files' and name = any (thumb_files);
  if cnt <> 1 then raise exception 'FAIL: free client A reads % small copies instead of 1', cnt; end if;
  select count(*) into cnt from storage.objects where bucket_id = 'news-files' and name = t_free;
  if cnt <> 1 then raise exception 'FAIL: free client A cannot read the small copy of a photo they can see'; end if;
  select count(*) into cnt from storage.objects where bucket_id = 'news-files' and name = t_paid;
  if cnt <> 0 then raise exception 'FAIL: free client A reads the small copy of a paid-only photo'; end if;
  ok := ok + 1;

  -- CHECK: A cannot change their profile's email copy or create/delete profiles
  begin
    update public.profiles set email = 'other@example.invalid' where id = a;
    raise exception 'FAIL: client A changed the email in their profile';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    insert into public.profiles (id) values (gen_random_uuid());
    raise exception 'FAIL: client A created a profile';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    delete from public.profiles where id = a;
    raise exception 'FAIL: client A deleted a profile';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: A (free) cannot read any checklist item
  select count(*) into cnt from public.checklist_items
   where id in (item_active, item_archived);
  if cnt <> 0 then raise exception 'FAIL: free client A can read checklist items'; end if;
  ok := ok + 1;

  -- CHECK: A (free) cannot tick a checklist item
  begin
    insert into public.progress (user_id, item_id) values (a, item_active);
    raise exception 'FAIL: free client A ticked a checklist item';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: A cannot write routes, checklist items or news
  begin
    insert into public.routes (code, name) values ('rls-test-hack', 'x');
    raise exception 'FAIL: client A added a route';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    insert into public.checklist_items (state, route, title) values ('by', 'rls-test-route', 'x');
    raise exception 'FAIL: client A added a checklist item';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    insert into public.news_posts (title, state) values ('x', 'by');
    raise exception 'FAIL: client A added a news post';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  update public.news_posts set title = 'hacked' where id = n_free;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client A changed a news post'; end if;
  delete from public.news_posts where id = n_free;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client A deleted a news post'; end if;
  ok := ok + 1;

  -- CHECK: A (free) cannot read the community board...
  select count(*) into cnt from public.community_posts;
  if cnt <> 0 then raise exception 'FAIL: free client A can read % community posts', cnt; end if;
  ok := ok + 1;
  -- ...cannot post on it...
  begin
    insert into public.community_posts (body) values ('Hola');
    raise exception 'FAIL: free client A posted on the community board';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  -- ...and cannot delete someone else's post
  delete from public.community_posts where id = p_adm;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: free client A deleted the admin''s community post'; end if;
  ok := ok + 1;

  -- CHECK: A (free, Bayern) sees nothing of Bayern's chat and cannot post in it
  select count(*) into cnt from public.community_posts where state = 'by';
  if cnt <> 0 then raise exception 'FAIL: free client A can read % messages of their state''s chat', cnt; end if;
  begin
    insert into public.community_posts (body, state) values ('Hola', 'by');
    raise exception 'FAIL: free client A posted in their state''s chat';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- ===========================================================================
  -- As CLIENT B (paid plan, Bayern set by the admin)
  -- ===========================================================================
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: B cannot change the state the admin set
  begin
    update public.profiles set main_state = 'nw' where id = b;
    raise exception 'FAIL: client B changed the state the admin set';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: B (paid) reads the active checklist item but not the archived one
  select count(*) into cnt from public.checklist_items where id = item_active;
  if cnt <> 1 then raise exception 'FAIL: paid client B cannot read an active checklist item'; end if;
  select count(*) into cnt from public.checklist_items where id = item_archived;
  if cnt <> 0 then raise exception 'FAIL: paid client B can read an archived checklist item'; end if;
  ok := ok + 1;

  -- CHECK: B (paid, Bayern, rls-test-route) reads only their own item: not
  -- Thüringen's item, and not the item for another route
  select count(*) into cnt from public.checklist_items where id = any (test_items);
  if cnt <> 1 then raise exception 'FAIL: paid client B reads % test checklist items instead of only their own', cnt; end if;
  select count(*) into cnt from public.checklist_items where id = item_other_state;
  if cnt <> 0 then raise exception 'FAIL: paid client B can read another state''s checklist item'; end if;
  select count(*) into cnt from public.checklist_items where id = item_other_route;
  if cnt <> 0 then raise exception 'FAIL: paid client B can read another route''s checklist item'; end if;
  ok := ok + 1;

  -- CHECK: B cannot tick another state's item or another route's item
  begin
    insert into public.progress (user_id, item_id) values (b, item_other_state);
    raise exception 'FAIL: client B ticked another state''s checklist item';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    insert into public.progress (user_id, item_id) values (b, item_other_route);
    raise exception 'FAIL: client B ticked another route''s checklist item';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: B cannot send their own tick date
  begin
    insert into public.progress (user_id, item_id, done_at)
      values (b, item_active, '2000-01-01');
    raise exception 'FAIL: client B set done_at themselves';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: B ticks an item; the database sets the date
  insert into public.progress (user_id, item_id) values (b, item_active);
  select count(*) into cnt from public.progress
   where user_id = b and item_id = item_active and done_at > now() - interval '1 minute';
  if cnt <> 1 then raise exception 'FAIL: paid client B could not tick an item'; end if;
  ok := ok + 1;

  -- CHECK: B cannot tick for client A, nor tick an archived item
  begin
    insert into public.progress (user_id, item_id) values (a, item_active);
    raise exception 'FAIL: client B ticked an item for client A';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    insert into public.progress (user_id, item_id) values (b, item_archived);
    raise exception 'FAIL: client B ticked an archived item';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: B (paid, Bayern) sees the free and paid Bayern posts and the
  -- all-states post; not the draft, the future post or Thüringen's post
  select count(*) into cnt from public.news_posts where id = any (all_news);
  if cnt <> 3 then raise exception 'FAIL: paid client B sees % test news posts instead of 3', cnt; end if;
  select count(*) into cnt from public.news_posts where id in (n_free, n_paid, n_all);
  if cnt <> 3 then raise exception 'FAIL: paid client B cannot see Bayern''s posts and the all-states post'; end if;
  ok := ok + 1;

  -- CHECK: B (paid, Bayern) reads the files of the free and the paid Bayern
  -- post and of the all-states post; not Thüringen's
  select count(*) into cnt from public.news_attachments where path = any (test_files);
  if cnt <> 3 then raise exception 'FAIL: paid client B reads % test attachment rows instead of 3', cnt; end if;
  select count(*) into cnt from storage.objects where bucket_id = 'news-files' and name = any (test_files);
  if cnt <> 3 then raise exception 'FAIL: paid client B reads % test files instead of 3', cnt; end if;
  select count(*) into cnt from storage.objects where bucket_id = 'news-files' and name in (f_free, f_paid, f_all);
  if cnt <> 3 then raise exception 'FAIL: paid client B cannot read the files of the posts they can see'; end if;
  ok := ok + 1;

  -- CHECK: the files of a draft and of a scheduled (future) post are hidden
  -- from clients, rows and files alike
  select count(*) into cnt from public.news_attachments where path in (f_draft, f_future);
  if cnt <> 0 then raise exception 'FAIL: paid client B reads attachment rows of a draft or future post'; end if;
  select count(*) into cnt from storage.objects where bucket_id = 'news-files' and name in (f_draft, f_future);
  if cnt <> 0 then raise exception 'FAIL: paid client B reads files of a draft or future post'; end if;
  ok := ok + 1;

  -- CHECK: a file in the folder of a post B can see, but with no
  -- attachment row, is invisible to B
  select count(*) into cnt from storage.objects where bucket_id = 'news-files' and name = f_orphan;
  if cnt <> 0 then raise exception 'FAIL: paid client B reads a file that has no attachment row'; end if;
  ok := ok + 1;

  -- CHECK: listing the paid Bayern post's folder (what the Storage service
  -- does for "list") shows B only the files of a row: the photo and its
  -- small copy (migration 6); not the file with no row, and not the two
  -- files whose row was removed
  select coalesce(array_agg(name order by name), '{}') into names from storage.objects
   where bucket_id = 'news-files' and name like n_paid::text || '/%';
  if names <> (select array_agg(x order by x) from unnest(array[f_paid, t_paid]) as x) then
    raise exception 'FAIL: listing a post''s folder shows paid client B % files instead of only the 2 with a row', cardinality(names);
  end if;
  ok := ok + 1;

  -- CHECK (migration 6): B (paid, Bayern) reads the small copies of exactly
  -- the photos B can read: the free and the paid Bayern post's; not
  -- Thüringen's
  select count(*) into cnt from storage.objects where bucket_id = 'news-files' and name = any (thumb_files);
  if cnt <> 2 then raise exception 'FAIL: paid client B reads % small copies instead of 2', cnt; end if;
  select count(*) into cnt from storage.objects where bucket_id = 'news-files' and name in (t_free, t_paid);
  if cnt <> 2 then raise exception 'FAIL: paid client B cannot read the small copies of the photos they can see'; end if;
  ok := ok + 1;

  -- CHECK (migration 6): the small copies of a draft's photo and of a
  -- scheduled (future) post's photo are hidden from B, like the photos
  select count(*) into cnt from storage.objects
   where bucket_id = 'news-files' and name in (t_draft, fp_future, t_future);
  if cnt <> 0 then raise exception 'FAIL: paid client B reads % files of a draft or future photo', cnt; end if;
  ok := ok + 1;

  -- CHECK (migration 6): once a photo's row is removed, its small copy (and
  -- the photo) are invisible to B, although B can see the post
  select count(*) into cnt from storage.objects
   where bucket_id = 'news-files' and name in (f_removed, t_removed);
  if cnt <> 0 then raise exception 'FAIL: paid client B reads % files of a removed photo row', cnt; end if;
  ok := ok + 1;

  -- CHECK: B cannot upload a file or add an attachment row...
  begin
    insert into storage.objects (bucket_id, name)
      values ('news-files', n_free::text || '/' || gen_random_uuid()::text || '.jpg');
    raise exception 'FAIL: client B uploaded a file to news-files';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    insert into public.news_attachments (post_id, kind, path, file_name)
      values (n_free, 'image', n_free::text || '/' || gen_random_uuid()::text || '.jpg', 'x.jpg');
    raise exception 'FAIL: client B added an attachment row';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: ...nor change or delete them, not even the ones B can read
  update public.news_attachments set sort_order = 9 where path in (f_free, f_paid);
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client B changed the order of a file'; end if;
  delete from public.news_attachments where path in (f_free, f_paid);
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client B deleted an attachment row'; end if;
  update storage.objects set name = n_free::text || '/' || gen_random_uuid()::text || '.jpg'
   where bucket_id = 'news-files' and name = f_free;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client B renamed a file'; end if;
  update storage.objects set metadata = '{}'
   where bucket_id = 'news-files' and name = any (test_files);
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client B changed a file'; end if;
  delete from storage.objects where bucket_id = 'news-files' and name = any (test_files);
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client B deleted a file'; end if;
  ok := ok + 1;

  -- CHECK: B (paid) still cannot change or delete checklist items
  update public.checklist_items set title = 'hacked' where id = item_active;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client B changed a checklist item'; end if;
  begin
    delete from public.checklist_items where id = item_archived;
    raise exception 'FAIL: client B deleted a checklist item';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: B cannot see client A's profile
  select count(*) into cnt from public.profiles where id = a;
  if cnt <> 0 then raise exception 'FAIL: client B can see client A''s profile'; end if;
  ok := ok + 1;

  -- CHECK: B (paid) reads the board, including the admin's post
  select count(*) into cnt from public.community_posts where id = p_adm;
  if cnt <> 1 then raise exception 'FAIL: paid client B cannot read the community board'; end if;
  ok := ok + 1;

  -- CHECK: B posts; the database trims the text and sets the author, the
  -- name ("José" + "Pérez García" -> "José P.") and the date
  insert into public.community_posts (body) values (E'  Hola desde Bayern \n ')
    returning id into p_b;
  select count(*) into cnt from public.community_posts
   where id = p_b and body = 'Hola desde Bayern' and author_id = b
     and author_name = 'José P.' and created_at > now() - interval '1 minute';
  if cnt <> 1 then raise exception 'FAIL: client B''s post did not get the trimmed text, author, "José P." and date'; end if;
  ok := ok + 1;

  -- CHECK: B cannot send the author, the author name or the date
  begin
    insert into public.community_posts (author_id, body) values (a, 'x');
    raise exception 'FAIL: client B set author_id on a post';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    insert into public.community_posts (author_name, body) values ('Otra persona', 'x');
    raise exception 'FAIL: client B set author_name on a post';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    insert into public.community_posts (created_at, body) values ('2000-01-01', 'x');
    raise exception 'FAIL: client B set created_at on a post';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: B cannot post an empty post, a post of only spaces, or a post
  -- over 2,000 characters; exactly 2,000 is fine
  begin
    insert into public.community_posts (body) values ('');
    raise exception 'FAIL: client B posted an empty post';
  exception when check_violation then ok := ok + 1;
  end;
  begin
    insert into public.community_posts (body) values (E'   \n\t  ');
    raise exception 'FAIL: client B posted a post of only spaces';
  exception when check_violation then ok := ok + 1;
  end;
  begin
    insert into public.community_posts (body) values (repeat('x', 2001));
    raise exception 'FAIL: client B posted a post over 2,000 characters';
  exception when check_violation then ok := ok + 1;
  end;
  insert into public.community_posts (body) values (repeat('x', 2000));
  ok := ok + 1;

  -- CHECK: B cannot edit their own post
  begin
    update public.community_posts set body = 'editado' where id = p_b;
    raise exception 'FAIL: client B edited their own post';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: B cannot delete the admin's post
  delete from public.community_posts where id = p_adm;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client B deleted the admin''s post'; end if;
  ok := ok + 1;

  -- CHECK: B (paid, Bayern) sees the board plus only Bayern's chat: the
  -- admin's one message there, and no other state's messages
  select count(*) into cnt from public.community_posts
   where state is not null and author_id in (a, b, c, d, adm);
  if cnt <> 1 then raise exception 'FAIL: client B (Bayern) sees % test chat messages instead of 1', cnt; end if;
  select count(*) into cnt from public.community_posts where state <> 'by';
  if cnt <> 0 then raise exception 'FAIL: client B (Bayern) sees % messages of other states'' chats', cnt; end if;
  select count(*) into cnt from public.community_posts where state = 'by' and author_id = adm;
  if cnt <> 1 then raise exception 'FAIL: client B cannot see the admin''s message in Bayern''s chat'; end if;
  select count(*) into cnt from public.community_posts where state is null and id = p_adm;
  if cnt <> 1 then raise exception 'FAIL: client B lost the board'; end if;
  ok := ok + 1;

  -- CHECK: B posts in Bayern's chat; the database sets the name, and a
  -- member's posts (board and chat) are never marked as staff
  insert into public.community_posts (body, state) values ('Hola, Bayern', 'by')
    returning id into p_b_chat;
  select count(*) into cnt from public.community_posts
   where id = p_b_chat and state = 'by' and author_id = b
     and author_name = 'José P.' and not is_staff;
  if cnt <> 1 then raise exception 'FAIL: client B''s chat message did not get the state, author and name, or is marked as staff'; end if;
  select count(*) into cnt from public.community_posts where author_id = b and is_staff;
  if cnt <> 0 then raise exception 'FAIL: % of client B''s posts are marked as staff', cnt; end if;
  ok := ok + 1;

  -- CHECK: B cannot post in another state's chat
  begin
    insert into public.community_posts (body, state) values ('Hola, Thüringen', 'th');
    raise exception 'FAIL: client B posted in another state''s chat';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: B cannot post to a state that doesn't exist
  begin
    insert into public.community_posts (body, state) values ('x', 'xx');
    raise exception 'FAIL: client B posted to a state that doesn''t exist';
  exception when check_violation then ok := ok + 1;
  end;

  -- CHECK: B cannot set the staff field themselves, to true or to false
  begin
    insert into public.community_posts (body, is_staff) values ('Soy del equipo', true);
    raise exception 'FAIL: client B set is_staff on a board post';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    insert into public.community_posts (body, state, is_staff) values ('x', 'by', false);
    raise exception 'FAIL: client B set is_staff on a chat message';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: in the chat too, B cannot delete the admin's message or edit their own
  delete from public.community_posts where state = 'by' and author_id = adm;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client B deleted the admin''s chat message'; end if;
  begin
    update public.community_posts set body = 'editado' where id = p_b_chat;
    raise exception 'FAIL: client B edited their own chat message';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: speed limit. B has 3 posts so far in this minute (2 on the board,
  -- 1 in the chat). The 4th and 5th go through; the 6th is refused with the
  -- limit's own error (PT429), on the board and in the chat alike.
  select count(*) into cnt from public.community_posts
   where author_id = b and created_at > now() - interval '1 minute';
  if cnt <> 3 then raise exception 'FAIL: the test expected client B to have 3 posts so far, not %', cnt; end if;
  insert into public.community_posts (body) values ('[rls-test] cuarta');
  insert into public.community_posts (body, state) values ('[rls-test] quinta', 'by');
  begin
    insert into public.community_posts (body) values ('[rls-test] sexta');
    raise exception 'FAIL: client B''s 6th post within a minute went through (board)';
  exception when sqlstate 'PT429' then ok := ok + 1;
  end;
  begin
    insert into public.community_posts (body, state) values ('[rls-test] sexta', 'by');
    raise exception 'FAIL: client B''s 6th post within a minute went through (chat)';
  exception when sqlstate 'PT429' then ok := ok + 1;
  end;

  -- CHECK: deleting a post frees its place (the limit counts posts that
  -- still exist), and then the limit is reached again
  delete from public.community_posts where id = p_b_chat;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: client B could not delete their own chat message'; end if;
  insert into public.community_posts (body, state) values ('[rls-test] otra', 'by');
  begin
    insert into public.community_posts (body) values ('[rls-test] sexta');
    raise exception 'FAIL: client B''s 6th post within a minute went through after a delete';
  exception when sqlstate 'PT429' then ok := ok + 1;
  end;

  -- In the SQL Editor: move B's posts two minutes back in time, as if B had
  -- waited
  reset role;
  update public.community_posts set created_at = created_at - interval '2 minutes'
   where author_id = b and created_at > now() - interval '1 minute';
  set local role authenticated;

  -- CHECK: 6 posts sent in ONE request are refused too, and none of them is kept
  begin
    insert into public.community_posts (body)
      select '[rls-test] de golpe ' || g from generate_series(1, 6) g;
    raise exception 'FAIL: client B posted 6 posts in one request';
  exception when sqlstate 'PT429' then ok := ok + 1;
  end;
  select count(*) into cnt from public.community_posts
   where author_id = b and created_at > now() - interval '1 minute';
  if cnt <> 0 then raise exception 'FAIL: % posts of a refused request were kept', cnt; end if;

  -- CHECK: after the minute has passed, B can post again...
  insert into public.community_posts (body) values ('[rls-test] un minuto después');
  ok := ok + 1;

  -- CHECK: ...up to 100 posts in 24 hours. B has 6 by now. Add 94 more, five
  -- at a time, moving them back in time after each five (still inside the
  -- 24 hours). The 101st is refused although the last minute is empty.
  for i in 1 .. 19 loop
    reset role;
    update public.community_posts set created_at = created_at - interval '2 minutes'
     where author_id = b and created_at > now() - interval '1 minute';
    set local role authenticated;
    insert into public.community_posts (body)
      select '[rls-test] día ' || g from generate_series(1, case when i = 19 then 4 else 5 end) g;
  end loop;
  reset role;
  update public.community_posts set created_at = created_at - interval '2 minutes'
   where author_id = b and created_at > now() - interval '1 minute';
  select count(*) into cnt from public.community_posts
   where author_id = b and created_at > now() - interval '24 hours';
  if cnt <> 100 then raise exception 'FAIL: the test expected client B to have 100 posts in 24 hours, not %', cnt; end if;
  set local role authenticated;
  begin
    insert into public.community_posts (body) values ('[rls-test] la 101');
    raise exception 'FAIL: client B''s 101st post within 24 hours went through';
  exception when sqlstate 'PT429' then ok := ok + 1;
  end;

  -- ===========================================================================
  -- As CLIENT C (paid plan, no state, no name)
  -- ===========================================================================
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', c, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: C, paid but with no state, sees no news at all, not even the
  -- all-states post
  select count(*) into cnt from public.news_posts where id = any (all_news);
  if cnt <> 0 then raise exception 'FAIL: client C, with no state, sees % test news posts instead of 0', cnt; end if;
  ok := ok + 1;

  -- CHECK: C, with no state, still reads the board (B's and the admin's posts)
  select count(*) into cnt from public.community_posts where id in (p_adm, p_b);
  if cnt <> 2 then raise exception 'FAIL: client C, with no state, cannot read the community board'; end if;
  ok := ok + 1;

  -- CHECK: C, paid but with no state, sees only the board: no chat message
  -- of any state
  select count(*) into cnt from public.community_posts where state is not null;
  if cnt <> 0 then raise exception 'FAIL: client C, with no state, sees % chat messages', cnt; end if;
  ok := ok + 1;

  -- CHECK: C, with no state, cannot post in any state's chat
  foreach s in array states loop
    begin
      insert into public.community_posts (body, state) values ('Hola', s);
      raise exception 'FAIL: client C, with no state, posted in the chat of %', s;
    exception when insufficient_privilege then null;
    end;
  end loop;
  ok := ok + 1;

  -- CHECK: C, with no first name, posts as "Miembro"
  insert into public.community_posts (body) values ('Primera pregunta')
    returning id into p_c1;
  select author_name into txt from public.community_posts where id = p_c1;
  if txt is distinct from 'Miembro' then
    raise exception 'FAIL: author name with no first name is "%" instead of "Miembro"', txt;
  end if;
  ok := ok + 1;

  -- CHECK: with a first name but empty last names, C posts as "María", and the
  -- earlier post keeps the name it had when it was posted
  update public.profiles set first_name = 'María', last_names = '' where id = c;
  insert into public.community_posts (body) values ('Segunda pregunta')
    returning id into p_c2;
  select author_name into txt from public.community_posts where id = p_c2;
  if txt is distinct from 'María' then
    raise exception 'FAIL: author name with empty last names is "%" instead of "María"', txt;
  end if;
  select author_name into txt from public.community_posts where id = p_c1;
  if txt is distinct from 'Miembro' then
    raise exception 'FAIL: an earlier post''s author name changed to "%"', txt;
  end if;
  ok := ok + 1;

  -- CHECK: C cannot delete B's post, but can delete their own
  delete from public.community_posts where id = p_b;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client C deleted client B''s post'; end if;
  delete from public.community_posts where id = p_c1;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: client C could not delete their own post'; end if;
  ok := ok + 1;

  -- CHECK: C (paid, no state, no route) reads no checklist item and can't
  -- tick one
  select count(*) into cnt from public.checklist_items where id = any (test_items);
  if cnt <> 0 then raise exception 'FAIL: client C, with no state and no route, reads % checklist items', cnt; end if;
  begin
    insert into public.progress (user_id, item_id) values (c, item_active);
    raise exception 'FAIL: client C, with no state and no route, ticked an item';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: C chooses Bayern, but still has no route: still no items, no ticks
  update public.profiles set main_state = 'by' where id = c;
  select count(*) into cnt from public.checklist_items where id = any (test_items);
  if cnt <> 0 then raise exception 'FAIL: client C, with a state but no route, reads % checklist items', cnt; end if;
  begin
    insert into public.progress (user_id, item_id) values (c, item_active);
    raise exception 'FAIL: client C, with a state but no route, ticked an item';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- In the SQL Editor: C gets a route, and their state is cleared
  reset role;
  update public.profiles set main_state = null, route = 'rls-test-route' where id = c;
  set local role authenticated;

  -- CHECK: C, with a route but no state: still no items, no ticks
  select count(*) into cnt from public.checklist_items where id = any (test_items);
  if cnt <> 0 then raise exception 'FAIL: client C, with a route but no state, reads % checklist items', cnt; end if;
  begin
    insert into public.progress (user_id, item_id) values (c, item_active);
    raise exception 'FAIL: client C, with a route but no state, ticked an item';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- In the SQL Editor: C gets Bayern again, so now has a state and a route
  reset role;
  update public.profiles set main_state = 'by' where id = c;
  set local role authenticated;

  -- CHECK: with both, C reads and ticks exactly their own item
  select count(*) into cnt from public.checklist_items where id = any (test_items);
  if cnt <> 1 then raise exception 'FAIL: client C, with a state and a route, reads % test checklist items instead of 1', cnt; end if;
  insert into public.progress (user_id, item_id) values (c, item_active);
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: client C, with a state and a route, could not tick their own item'; end if;
  ok := ok + 1;

  -- ===========================================================================
  -- As CLIENT D (paid plan, Thüringen): the state chats
  -- ===========================================================================
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', d, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: D (paid, Thüringen) sees the board plus only Thüringen's chat;
  -- nothing of Bayern's chat, where the admin and client B wrote
  select count(*) into cnt from public.community_posts
   where state is not null and author_id in (a, b, c, d, adm);
  if cnt <> 1 then raise exception 'FAIL: client D (Thüringen) sees % test chat messages instead of 1', cnt; end if;
  select count(*) into cnt from public.community_posts where state <> 'th';
  if cnt <> 0 then raise exception 'FAIL: client D (Thüringen) sees % messages of other states'' chats', cnt; end if;
  select count(*) into cnt from public.community_posts where state = 'th' and author_id = adm;
  if cnt <> 1 then raise exception 'FAIL: client D cannot see the admin''s message in Thüringen''s chat'; end if;
  select count(*) into cnt from public.community_posts where state is null and id in (p_adm, p_b);
  if cnt <> 2 then raise exception 'FAIL: client D cannot read the board'; end if;
  ok := ok + 1;

  -- CHECK: D (paid, Thüringen) reads the files of Thüringen's post and the
  -- all-states post, but no file of a Bayern post
  select count(*) into cnt from public.news_attachments where path = any (test_files);
  if cnt <> 2 then raise exception 'FAIL: client D (Thüringen) reads % test attachment rows instead of 2', cnt; end if;
  select count(*) into cnt from storage.objects where bucket_id = 'news-files' and name in (f_other, f_all);
  if cnt <> 2 then raise exception 'FAIL: client D cannot read the files of Thüringen''s and the all-states post'; end if;
  select count(*) into cnt from storage.objects
   where bucket_id = 'news-files' and name in (f_free, f_paid, f_draft, f_future, f_orphan);
  if cnt <> 0 then raise exception 'FAIL: client D (Thüringen) reads % files of Bayern posts', cnt; end if;
  ok := ok + 1;

  -- CHECK (migration 6): D (Thüringen) reads the small copy of Thüringen's
  -- photo, and no small copy of a Bayern photo
  select count(*) into cnt from storage.objects where bucket_id = 'news-files' and name = any (thumb_files);
  if cnt <> 1 then raise exception 'FAIL: client D (Thüringen) reads % small copies instead of 1', cnt; end if;
  select count(*) into cnt from storage.objects where bucket_id = 'news-files' and name = t_other;
  if cnt <> 1 then raise exception 'FAIL: client D cannot read the small copy of Thüringen''s photo'; end if;
  ok := ok + 1;

  -- CHECK: D posts in Thüringen's chat, but not in Bayern's
  insert into public.community_posts (body, state) values ('Hola, Thüringen', 'th')
    returning id into p_d_chat;
  select count(*) into cnt from public.community_posts
   where id = p_d_chat and state = 'th' and author_name = 'Ana R.' and not is_staff;
  if cnt <> 1 then raise exception 'FAIL: client D''s chat message did not get the state and name, or is marked as staff'; end if;
  begin
    insert into public.community_posts (body, state) values ('Hola, Bayern', 'by');
    raise exception 'FAIL: client D posted in another state''s chat';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: per state. For each of the 16 states in turn, D is moved there (in
  -- the SQL Editor) and then sees the board plus only that state's chat
  foreach s in array states loop
    reset role;
    update public.profiles set main_state = s where id = d;
    set local role authenticated;
    select count(*) into cnt from public.community_posts
     where state is not null and state <> s;
    if cnt <> 0 then raise exception 'FAIL: a member of % sees % messages of other states'' chats', s, cnt; end if;
    select count(*) into cnt from public.community_posts
     where state = s and author_id = adm;
    if cnt <> 1 then raise exception 'FAIL: a member of % cannot see their own state''s chat', s; end if;
    select count(*) into cnt from public.community_posts where state is null and id = p_adm;
    if cnt <> 1 then raise exception 'FAIL: a member of % cannot read the board', s; end if;
  end loop;
  ok := ok + 1;

  -- In the SQL Editor: D ends up in Bayern
  reset role;
  update public.profiles set main_state = 'by' where id = d;
  set local role authenticated;

  -- CHECK: after the move, D no longer sees their own old message in
  -- Thüringen's chat, and can't delete it...
  select count(*) into cnt from public.community_posts where id = p_d_chat;
  if cnt <> 0 then raise exception 'FAIL: client D, moved to Bayern, still sees their message in Thüringen''s chat'; end if;
  delete from public.community_posts where id = p_d_chat;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client D, moved to Bayern, deleted a message in Thüringen''s chat'; end if;
  ok := ok + 1;

  -- CHECK: ...but the speed limit still counts it: with 4 more posts D has 5
  -- within the minute, and the next one is refused
  insert into public.community_posts (body) values ('[rls-test] D 2');
  insert into public.community_posts (body, state)
    select '[rls-test] D ' || g, 'by' from generate_series(3, 5) g;
  begin
    insert into public.community_posts (body, state) values ('[rls-test] D 6', 'by');
    raise exception 'FAIL: the speed limit did not count a post the member can no longer see';
  exception when sqlstate 'PT429' then ok := ok + 1;
  end;

  -- ===========================================================================
  -- As CLIENT A again: B's private data
  -- ===========================================================================
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: A cannot see or untick client B's progress
  select count(*) into cnt from public.progress where user_id = b;
  if cnt <> 0 then raise exception 'FAIL: client A can see client B''s progress'; end if;
  delete from public.progress where user_id = b;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client A deleted client B''s progress'; end if;
  ok := ok + 1;

  -- ===========================================================================
  -- As a LOGGED-OUT visitor (anon)
  -- ===========================================================================
  reset role;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  set local role anon;

  -- CHECK: a logged-out visitor can't read any of the tables
  begin
    perform 1 from public.profiles;
    raise exception 'FAIL: a logged-out visitor can read profiles';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    perform 1 from public.routes;
    raise exception 'FAIL: a logged-out visitor can read routes';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    perform 1 from public.checklist_items;
    raise exception 'FAIL: a logged-out visitor can read checklist_items';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    perform 1 from public.progress;
    raise exception 'FAIL: a logged-out visitor can read progress';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    perform 1 from public.news_posts;
    raise exception 'FAIL: a logged-out visitor can read news_posts';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    perform 1 from public.community_posts;
    raise exception 'FAIL: a logged-out visitor can read community_posts';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    perform 1 from public.news_attachments;
    raise exception 'FAIL: a logged-out visitor can read news_attachments';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: a logged-out visitor reads no file of news-files and can't upload
  -- one. (Supabase lets logged-out visitors query storage.objects; the
  -- rules then show them nothing.)
  begin
    select count(*) into cnt from storage.objects where bucket_id = 'news-files';
  exception when insufficient_privilege then cnt := 0;
  end;
  if cnt <> 0 then raise exception 'FAIL: a logged-out visitor reads % files of news-files', cnt; end if;
  begin
    insert into storage.objects (bucket_id, name)
      values ('news-files', n_free::text || '/' || gen_random_uuid()::text || '.jpg');
    raise exception 'FAIL: a logged-out visitor uploaded a file to news-files';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: a logged-out visitor can't post on the board or in a chat
  begin
    insert into public.community_posts (body, state) values ('Hola', 'by');
    raise exception 'FAIL: a logged-out visitor posted a community post';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: a logged-out visitor can't run private.my_state()
  begin
    perform private.my_state();
    raise exception 'FAIL: a logged-out visitor can run private.my_state()';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: a logged-out visitor can't run private.my_route()
  begin
    perform private.my_route();
    raise exception 'FAIL: a logged-out visitor can run private.my_route()';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- ===========================================================================
  -- As the ADMIN again: reads everything, still can't break the hard rules
  -- ===========================================================================
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: admin reads every test client's profile and progress
  select count(*) into cnt from public.profiles where id in (a, b, c, adm);
  if cnt <> 4 then raise exception 'FAIL: admin cannot read all profiles'; end if;
  select count(*) into cnt from public.progress where user_id = b;
  if cnt <> 1 then raise exception 'FAIL: admin cannot read client B''s progress'; end if;
  ok := ok + 1;

  -- CHECK: admin can change and clear a state a client chose
  update public.profiles set main_state = 'th' where id = a;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: admin could not change client A''s state'; end if;
  update public.profiles set main_state = null where id = a;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: admin could not clear client A''s state'; end if;
  ok := ok + 1;

  -- CHECK: admin reads archived items and unpublished or future news
  select count(*) into cnt from public.checklist_items where id in (item_active, item_archived);
  if cnt <> 2 then raise exception 'FAIL: admin cannot read all checklist items'; end if;
  select count(*) into cnt from public.news_posts where id = any (all_news);
  if cnt <> 6 then raise exception 'FAIL: admin cannot read all news posts'; end if;
  ok := ok + 1;

  -- CHECK: admin (who has no state or route) still reads every state's and
  -- every route's items
  select count(*) into cnt from public.checklist_items where id = any (test_items);
  if cnt <> 4 then raise exception 'FAIL: admin reads % test checklist items instead of 4', cnt; end if;
  ok := ok + 1;

  -- CHECK: even an admin cannot make a client an admin, or remove their own
  -- admin role, through the website
  begin
    update public.profiles set is_admin = true where id = b;
    raise exception 'FAIL: admin made client B an admin through the website';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    update public.profiles set is_admin = false where id = adm;
    raise exception 'FAIL: admin removed their own admin role through the website';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: admin can edit a checklist item and a news post
  update public.checklist_items set body = 'Texto' where id = item_active;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: admin could not change a checklist item'; end if;
  update public.news_posts set published = true where id = n_draft;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: admin could not change a news post'; end if;
  ok := ok + 1;

  -- CHECK: even an admin cannot delete a checklist item or change its id
  begin
    delete from public.checklist_items where id = item_archived;
    raise exception 'FAIL: admin deleted a checklist item';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    update public.checklist_items set id = gen_random_uuid() where id = item_archived;
    raise exception 'FAIL: admin changed a checklist item''s id';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: admin views progress but cannot tick for a client
  begin
    insert into public.progress (user_id, item_id) values (a, item_active);
    raise exception 'FAIL: admin ticked an item for client A';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: admin can delete a news post
  delete from public.news_posts where id = n_future;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: admin could not delete a news post'; end if;
  ok := ok + 1;

  -- CHECK: even an admin cannot edit a community post
  begin
    update public.community_posts set body = 'editado' where id = p_b;
    raise exception 'FAIL: admin edited a community post';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: admin can delete anyone's community post
  delete from public.community_posts where id in (p_b, p_c2);
  get diagnostics rc = row_count;
  if rc <> 2 then raise exception 'FAIL: admin could not delete other members'' posts'; end if;
  ok := ok + 1;

  -- CHECK: admin reads every state's chat: their own 16 messages, client D's
  -- message in Thüringen and client B's in Bayern
  select count(distinct state) into cnt from public.community_posts
   where state is not null and author_id = adm;
  if cnt <> 16 then raise exception 'FAIL: admin reads the chats of % states instead of 16', cnt; end if;
  select count(*) into cnt from public.community_posts
   where (id = p_d_chat and state = 'th') or (author_id = b and state = 'by');
  if cnt <> 3 then raise exception 'FAIL: admin reads % of the 3 test messages members wrote in the chats', cnt; end if;
  ok := ok + 1;

  -- CHECK: every post by the admin is marked as staff, and no member's post is
  select count(*) into cnt from public.community_posts where author_id = adm and not is_staff;
  if cnt <> 0 then raise exception 'FAIL: % of the admin''s posts are not marked as staff', cnt; end if;
  select count(*) into cnt from public.community_posts where author_id in (a, b, c, d) and is_staff;
  if cnt <> 0 then raise exception 'FAIL: % member posts are marked as staff', cnt; end if;
  ok := ok + 1;

  -- CHECK: admin can delete a member's chat message
  delete from public.community_posts where id = p_d_chat;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: admin could not delete a member''s chat message'; end if;
  ok := ok + 1;

  -- CHECK: admin reads every test file: the draft's, the one with no row,
  -- and the future post's, whose row went with the post deleted above
  select count(*) into cnt from storage.objects where bucket_id = 'news-files' and name = any (test_files);
  if cnt <> 7 then raise exception 'FAIL: admin reads % of the 7 test files', cnt; end if;
  select count(*) into cnt from public.news_attachments where path = any (test_files);
  if cnt <> 5 then raise exception 'FAIL: admin reads % test attachment rows instead of 5', cnt; end if;
  select count(*) into cnt from public.news_attachments where path = f_future;
  if cnt <> 0 then raise exception 'FAIL: deleting a news post did not delete its attachment rows'; end if;
  ok := ok + 1;

  -- CHECK (migration 6): admin reads every small copy and every photo of
  -- migration 6, also those whose row is gone (the removed photo's, and
  -- the future post's, whose rows went with the post deleted above)
  select count(*) into cnt from storage.objects where bucket_id = 'news-files' and name = any (thumb_files);
  if cnt <> 8 then raise exception 'FAIL: admin reads % of the 8 test files of migration 6', cnt; end if;
  select count(*) into cnt from storage.objects where bucket_id = 'news-files' and name in (f_removed, t_removed);
  if cnt <> 2 then raise exception 'FAIL: admin cannot read the files of a removed photo row'; end if;
  ok := ok + 1;

  -- CHECK: admin removes a photo the way the website does: first its row,
  -- then the photo and its small copy together
  delete from public.news_attachments where path = f_draft;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: admin could not delete an attachment row'; end if;
  delete from storage.objects where bucket_id = 'news-files' and name in (f_draft, t_draft);
  get diagnostics rc = row_count;
  if rc <> 2 then raise exception 'FAIL: admin deleted % of a photo''s 2 files', rc; end if;
  ok := ok + 1;

  -- CHECK (migration 6): admin can delete the files of a removed photo row
  delete from storage.objects where bucket_id = 'news-files' and name in (f_removed, t_removed);
  get diagnostics rc = row_count;
  if rc <> 2 then raise exception 'FAIL: admin deleted % of the 2 files of a removed photo row', rc; end if;
  ok := ok + 1;

  -- CHECK: admin can delete files that have no row (f_orphan, the future
  -- post's) and the other test files
  delete from storage.objects where bucket_id = 'news-files' and name = any (test_files);
  get diagnostics rc = row_count;
  if rc <> 6 then raise exception 'FAIL: admin deleted % of the 6 remaining test files', rc; end if;
  delete from storage.objects where bucket_id = 'news-files' and name = any (thumb_files);
  get diagnostics rc = row_count;
  if rc <> 5 then raise exception 'FAIL: admin deleted % of the 5 remaining test files of migration 6', rc; end if;
  ok := ok + 1;

  -- ===========================================================================
  -- Migration 7: checklist templates, client layer, client details, dudas
  -- ===========================================================================
  -- Set up as you (postgres), so these checks don't depend on what the
  -- sections above changed. Three more made-up paid clients:
  --   E: Bayern, the OTHER test route (same state as B, another route)
  --   F: Thüringen, B's route (another state, same route as B)
  --   G: Bayern, B's route (exactly like B)
  reset role;
  perform set_config('request.jwt.claims', '', true);

  insert into auth.users (instance_id, id, aud, role, email,
                          raw_app_meta_data, raw_user_meta_data,
                          created_at, updated_at)
  values
    ('00000000-0000-0000-0000-000000000000', ce, 'authenticated', 'authenticated',
     'rls-test-e@example.invalid', '{}', '{"first_name": "Eva", "last_names": "Prueba"}', now(), now()),
    ('00000000-0000-0000-0000-000000000000', cf, 'authenticated', 'authenticated',
     'rls-test-f@example.invalid', '{}', '{"first_name": "Félix", "last_names": "Prueba"}', now(), now()),
    ('00000000-0000-0000-0000-000000000000', cg, 'authenticated', 'authenticated',
     'rls-test-g@example.invalid', '{}', '{"first_name": "Gabi", "last_names": "Prueba"}', now(), now());
  update public.profiles set plan = 'paid', main_state = 'by', route = 'rls-test-route-otra' where id = ce;
  update public.profiles set plan = 'paid', main_state = 'th', route = 'rls-test-route'      where id = cf;
  update public.profiles set plan = 'paid', main_state = 'by', route = 'rls-test-route'      where id = cg;
  update public.profiles set plan = 'paid', main_state = 'by', route = 'rls-test-route'      where id = b;
  update public.profiles set plan = 'free', main_state = 'by', route = 'rls-test-route'      where id = a;
  update public.profiles set plan = 'paid', main_state = null, route = null                 where id = c;
  update public.checklist_items set archived = false where id in (item_active, item_other_state, item_other_route);
  update public.checklist_items set archived = true  where id = item_archived;

  -- CHECK (migration 7): the four routes exist with their Spanish names, in order
  select string_agg(code || '=' || name, ' | ' order by sort_order) into txt
    from public.routes
   where code in ('medico_drittstaat', 'medico_ue', 'dentista_drittstaat', 'dentista_ue');
  if txt is distinct from
     'medico_drittstaat=Médico · título de fuera de la UE | medico_ue=Médico · título de la UE, el EEE o Suiza | '
     'dentista_drittstaat=Dentista · título de fuera de la UE | dentista_ue=Dentista · título de la UE, el EEE o Suiza' then
    raise exception 'FAIL: the four routes are missing, misnamed or out of order: %', txt;
  end if;
  ok := ok + 1;

  -- CHECK (migration 7): codes may contain "_"; badly shaped codes are still refused
  insert into public.routes (code, name) values ('rls-test-ruta_b', 'Ruta de prueba con _');
  insert into public.checklist_items (code, state, route, title)
    values ('rls-test-x_7', 'by', 'rls-test-route', 'Prueba con _');
  for i in 1..4 loop
    begin
      case i
        when 1 then insert into public.routes (code, name) values ('rls-test__doble', 'x');
        when 2 then insert into public.routes (code, name) values ('rls-test-fin_', 'x');
        when 3 then insert into public.checklist_items (code, state, route, title)
                      values ('rls-test-Mayus', 'by', 'rls-test-route', 'x');
        when 4 then insert into public.checklist_items (code, state, route, title)
                      values ('rls-test-_x', 'by', 'rls-test-route', 'x');
      end case;
      raise exception 'FAIL: bad code number % of this check was accepted', i;
    exception when check_violation then null;
    end;
  end loop;
  ok := ok + 1;

  -- CHECK (migration 7): with a source_code, the readable code must be
  -- <state>-<route>-<source_code>
  insert into public.checklist_items (code, state, route, title, source_code)
    values ('by-rls-test-route-x_8', 'by', 'rls-test-route', 'Prueba de plantilla', 'x_8');
  begin
    insert into public.checklist_items (code, state, route, title, source_code)
      values ('rls-test-mal', 'by', 'rls-test-route', 'x', 'x9');
    raise exception 'FAIL: an item whose code doesn''t match its source_code was accepted';
  exception when check_violation then ok := ok + 1;
  end;

  -- CHECK (migration 7): grants on checklist_items: the new columns are
  -- readable (SELECT on the whole table) and writable only through the
  -- admin-only rules; still no delete
  if not (has_table_privilege('authenticated', 'public.checklist_items', 'SELECT')
      and has_column_privilege('authenticated', 'public.checklist_items', 'donde', 'UPDATE')
      and has_column_privilege('authenticated', 'public.checklist_items', 'source_code', 'INSERT')) then
    raise exception 'FAIL: the new checklist_items columns can''t be read or written by admins';
  end if;
  if has_table_privilege('authenticated', 'public.checklist_items', 'DELETE')
  or has_table_privilege('authenticated', 'public.checklist_items', 'TRUNCATE')
  or has_column_privilege('authenticated', 'public.checklist_items', 'id', 'UPDATE') then
    raise exception 'FAIL: checklist items can be deleted, or their id changed';
  end if;
  ok := ok + 1;

  -- CHECK (migration 7): column-level grants on the four new tables, nothing
  -- broader than needed. Nobody may delete, truncate, send updated_at, or
  -- move a row to another user, item, state or route.
  for rel in select unnest(array['public.checklist_templates', 'public.client_item_settings',
                                 'public.client_details', 'public.client_dudas']) loop
    if not has_table_privilege('authenticated', rel, 'SELECT') then
      raise exception 'FAIL: logged-in users can''t read %', rel;
    end if;
    if has_table_privilege('authenticated', rel, 'DELETE')
    or has_table_privilege('authenticated', rel, 'TRUNCATE')
    or has_table_privilege('authenticated', rel, 'INSERT')       -- whole-table insert
    or has_table_privilege('authenticated', rel, 'UPDATE')       -- whole-table update
    or has_column_privilege('authenticated', rel, 'updated_at', 'INSERT')
    or has_column_privilege('authenticated', rel, 'updated_at', 'UPDATE') then
      raise exception 'FAIL: logged-in users have more rights than needed on %', rel;
    end if;
  end loop;
  if has_column_privilege('authenticated', 'public.checklist_templates', 'state', 'UPDATE')
  or has_column_privilege('authenticated', 'public.checklist_templates', 'route', 'UPDATE')
  or has_column_privilege('authenticated', 'public.client_item_settings', 'user_id', 'UPDATE')
  or has_column_privilege('authenticated', 'public.client_item_settings', 'item_id', 'UPDATE')
  or has_column_privilege('authenticated', 'public.client_details', 'user_id', 'UPDATE')
  or has_column_privilege('authenticated', 'public.client_dudas', 'user_id', 'UPDATE') then
    raise exception 'FAIL: a row of a new table can be moved to another user, item, state or route';
  end if;
  if not (has_column_privilege('authenticated', 'public.client_dudas', 'user_id', 'INSERT')
      and has_column_privilege('authenticated', 'public.client_dudas', 'body', 'INSERT')
      and has_column_privilege('authenticated', 'public.client_dudas', 'body', 'UPDATE')) then
    raise exception 'FAIL: the website can''t send user_id and body for dudas';
  end if;
  if not (has_column_privilege('authenticated', 'public.client_item_settings', 'note', 'UPDATE')
      and has_column_privilege('authenticated', 'public.client_details', 'country', 'UPDATE')
      and has_column_privilege('authenticated', 'public.checklist_templates', 'cards', 'UPDATE')) then
    raise exception 'FAIL: the admin screens lost the right to change the new tables';
  end if;
  ok := ok + 1;

  -- ---------------------------------------------------------------------------
  -- Migration 7, as the ADMIN
  -- ---------------------------------------------------------------------------
  perform set_config('request.jwt.claims',
    json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: admin writes the new step fields on an item
  update public.checklist_items
     set block = 2, official_number = 'pág. 4', donde = 'Una oficina inventada',
         plazo = '1 semana', na_default = true, na_reason = 'Motivo inventado'
   where id = item_active;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: admin could not write the new checklist_items fields'; end if;
  ok := ok + 1;

  -- CHECK: admin adds templates (B's state + route, Thüringen + B's route,
  -- Bayern + the other route) and can change one
  insert into public.checklist_templates (state, route, title, blocks)
    values ('by', 'rls-test-route',      '[rls-test] plantilla by', '[{"bloque": 1, "titulo": "Uno"}]'),
           ('th', 'rls-test-route',      '[rls-test] plantilla th', '[]'),
           ('by', 'rls-test-route-otra', '[rls-test] plantilla by otra', '[]');
  update public.checklist_templates set cards = '{"pie": "Pie de prueba"}'
   where state = 'by' and route = 'rls-test-route';
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: admin could not change a template'; end if;
  ok := ok + 1;

  -- CHECK: templates must have the right shape (cards an object, blocks a list)
  begin
    update public.checklist_templates set cards = '[]' where state = 'th' and route = 'rls-test-route';
    raise exception 'FAIL: a template accepted cards that are not an object';
  exception when check_violation then ok := ok + 1;
  end;

  -- CHECK: not even an admin can delete a template or move it to another state
  begin
    delete from public.checklist_templates where route = 'rls-test-route';
    raise exception 'FAIL: admin deleted a template';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    update public.checklist_templates set state = 'nw' where state = 'th' and route = 'rls-test-route';
    raise exception 'FAIL: admin moved a template to another state';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: admin writes the client layer; the database trims the texts,
  -- turns text of only spaces into empty, and sets the date
  insert into public.client_item_settings (user_id, item_id, applies, reason, note) values
    (b, item_active,      false, '  Motivo de B  ', E' Nota de B \n'),
    (b, item_archived,    null,  null,              'Nota de B en un paso archivado'),
    (b, item_other_route, null,  null,              'Nota de B en otra ruta'),
    (cg, item_active,      true,  null,              'Nota de G'),
    (ce, item_other_route, null,  null,              'Nota de E'),
    (ce, item_active,      null,  null,              'Nota de E en la ruta de B'),
    (cf, item_other_state, null,  E' \t ',           'Nota de F'),
    (a, item_active,      null,  null,              'Nota de A'),
    (c, item_active,      null,  null,              'Nota de C');
  select count(*) into cnt from public.client_item_settings
   where user_id = b and item_id = item_active
     and reason = 'Motivo de B' and note = 'Nota de B' and updated_at is not null;
  if cnt <> 1 then raise exception 'FAIL: the client layer was not trimmed, or has no date'; end if;
  select count(*) into cnt from public.client_item_settings
   where user_id = cf and item_id = item_other_state and reason is null;
  if cnt <> 1 then raise exception 'FAIL: a reason of only spaces was not made empty'; end if;
  ok := ok + 1;

  -- CHECK: admin changes the client layer, but can't move a row to another
  -- client or step, can't send the date, and can't delete rows
  update public.client_item_settings set applies = true, note = 'Nota de G, cambiada'
   where user_id = cg and item_id = item_active;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: admin could not change the client layer'; end if;
  ok := ok + 1;
  begin
    update public.client_item_settings set user_id = b where user_id = cg and item_id = item_active;
    raise exception 'FAIL: admin moved a client-layer row to another client';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    update public.client_item_settings set item_id = item_archived where user_id = cg and item_id = item_active;
    raise exception 'FAIL: admin moved a client-layer row to another step';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    insert into public.client_item_settings (user_id, item_id, updated_at) values (cg, item_other_route, now());
    raise exception 'FAIL: admin sent the client layer''s date';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    delete from public.client_item_settings where user_id = cg;
    raise exception 'FAIL: admin deleted a client-layer row';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: the client layer's length limits (reason 500, note 2,000)
  for i in 1..2 loop
    begin
      case i
        when 1 then update public.client_item_settings set reason = repeat('x', 501) where user_id = cg and item_id = item_active;
        when 2 then update public.client_item_settings set note = repeat('x', 2001) where user_id = cg and item_id = item_active;
      end case;
      raise exception 'FAIL: the client layer accepted a too-long text, number % of this check', i;
    exception when check_violation then null;
    end;
  end loop;
  update public.client_item_settings set reason = repeat('x', 500), note = repeat('x', 2000)
   where user_id = cg and item_id = item_active;
  update public.client_item_settings set reason = null, note = 'Nota de G, cambiada'
   where user_id = cg and item_id = item_active;
  ok := ok + 1;

  -- CHECK: admin writes client details (trimmed), within their limits
  insert into public.client_details (user_id, country, header_line) values
    (b, ' Ecuador ', 'Médico · Título de {pais} (2015) · Vive en Quito'),
    (cg, 'Perú', null),
    (ce, 'Chile', null),
    (cf, 'Bolivia', null),
    (a, 'México', null);
  select count(*) into cnt from public.client_details where user_id = b and country = 'Ecuador';
  if cnt <> 1 then raise exception 'FAIL: client details were not saved or not trimmed'; end if;
  update public.client_details set header_line = 'Línea de prueba' where user_id = cg;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: admin could not change client details'; end if;
  begin
    update public.client_details set country = repeat('x', 101) where user_id = cg;
    raise exception 'FAIL: client details accepted a 101-character country';
  exception when check_violation then ok := ok + 1;
  end;
  begin
    update public.client_details set user_id = b where user_id = cg;
    raise exception 'FAIL: admin moved client details to another client';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    delete from public.client_details where user_id = cg;
    raise exception 'FAIL: admin deleted client details';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: admin can't write a client's dudas (only their own row)
  begin
    insert into public.client_dudas (user_id, body) values (b, 'Escrito por el admin');
    raise exception 'FAIL: admin wrote a client''s dudas';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- ---------------------------------------------------------------------------
  -- Migration 7, as CLIENT B (paid, Bayern, rls-test-route)
  -- ---------------------------------------------------------------------------
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: B reads the new step fields of their own item through the
  -- existing read rule
  select count(*) into cnt from public.checklist_items
   where id = item_active and block = 2 and donde = 'Una oficina inventada'
     and na_reason = 'Motivo inventado' and na_default and official_number = 'pág. 4';
  if cnt <> 1 then raise exception 'FAIL: client B cannot read block, donde and na_reason of their own item'; end if;
  ok := ok + 1;

  -- CHECK: B can't write the new step fields, nor add an item
  update public.checklist_items set donde = 'hackeado', block = 5 where id = item_active;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client B changed the step fields of an item'; end if;
  begin
    insert into public.checklist_items (code, state, route, title, source_code)
      values ('by-rls-test-route-hack', 'by', 'rls-test-route', 'x', 'hack');
    raise exception 'FAIL: client B added a checklist item';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: B reads exactly one template, the one for their state and route
  select string_agg(title, ',') into txt from public.checklist_templates;
  if txt is distinct from '[rls-test] plantilla by' then
    raise exception 'FAIL: client B reads the templates "%" instead of only their own', txt;
  end if;
  ok := ok + 1;

  -- CHECK: B can't add or change a template
  begin
    insert into public.checklist_templates (state, route, title) values ('by', 'rls-test-ruta_b', 'x');
    raise exception 'FAIL: client B added a template';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  update public.checklist_templates set title = 'hackeado';
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client B changed a template'; end if;
  ok := ok + 1;

  -- CHECK: B reads only their own client-layer row for the item they can
  -- read: not the archived step's, not the other route's, nobody else's
  select count(*) into cnt from public.client_item_settings;
  if cnt <> 1 then raise exception 'FAIL: client B reads % client-layer rows instead of 1', cnt; end if;
  select count(*) into cnt from public.client_item_settings
   where user_id = b and item_id = item_active and applies = false and note = 'Nota de B';
  if cnt <> 1 then raise exception 'FAIL: client B cannot read their own client-layer row'; end if;
  ok := ok + 1;

  -- CHECK: B can't write the client layer, not even their own rows
  begin
    insert into public.client_item_settings (user_id, item_id, note) values (b, item_other_state, 'x');
    raise exception 'FAIL: client B added a client-layer row';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  update public.client_item_settings set applies = true, note = 'hackeado' where user_id = b;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client B changed their own client layer'; end if;
  ok := ok + 1;
  begin
    delete from public.client_item_settings where user_id = b;
    raise exception 'FAIL: client B deleted a client-layer row';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: B reads only their own details, and can't write them
  select string_agg(country, ',') into txt from public.client_details;
  if txt is distinct from 'Ecuador' then
    raise exception 'FAIL: client B reads the details "%" instead of only their own', txt;
  end if;
  begin
    insert into public.client_details (user_id, country) values (b, 'x');
    raise exception 'FAIL: client B added client details';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  update public.client_details set country = 'hackeado';
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client B changed their own details'; end if;
  ok := ok + 1;

  -- CHECK: B writes their own dudas; the database trims the text and sets the date
  insert into public.client_dudas (user_id, body) values (b, E'  Mis dudas de B \n\n');
  select count(*) into cnt from public.client_dudas
   where user_id = b and body = 'Mis dudas de B' and updated_at is not null;
  if cnt <> 1 then raise exception 'FAIL: client B''s dudas were not saved trimmed, with a date'; end if;
  ok := ok + 1;

  -- CHECK: B changes their dudas (also with "insert ... on conflict", as the
  -- website may) and can clear them; 4,000 characters fit, 4,001 don't
  update public.client_dudas set body = repeat('d', 4000) || '   ' where user_id = b;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: client B could not change their dudas'; end if;
  begin
    update public.client_dudas set body = repeat('d', 4001) where user_id = b;
    raise exception 'FAIL: dudas accepted 4,001 characters';
  exception when check_violation then ok := ok + 1;
  end;
  insert into public.client_dudas (user_id, body) values (b, '')
    on conflict (user_id) do update set body = excluded.body;
  insert into public.client_dudas (user_id, body) values (b, 'Dudas de B')
    on conflict (user_id) do update set body = excluded.body;
  select count(*) into cnt from public.client_dudas where user_id = b and body = 'Dudas de B';
  if cnt <> 1 then raise exception 'FAIL: client B could not save their dudas with insert ... on conflict'; end if;
  ok := ok + 1;

  -- CHECK: B can't write dudas for another user, can't move their own row
  -- to another user, can't send the date and can't delete
  begin
    insert into public.client_dudas (user_id, body) values (cg, 'Escrito por B');
    raise exception 'FAIL: client B wrote dudas with another user''s user_id';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    update public.client_dudas set user_id = cg where user_id = b;
    raise exception 'FAIL: client B changed the user_id of their own dudas';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    update public.client_dudas set updated_at = now() - interval '1 year' where user_id = b;
    raise exception 'FAIL: client B changed the date of their dudas';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    delete from public.client_dudas where user_id = b;
    raise exception 'FAIL: client B deleted their dudas';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- ---------------------------------------------------------------------------
  -- Migration 7, as CLIENT G (paid, Bayern, rls-test-route: exactly like B)
  -- ---------------------------------------------------------------------------
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', cg, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: G shares B's template (same state and route)...
  select string_agg(title, ',') into txt from public.checklist_templates;
  if txt is distinct from '[rls-test] plantilla by' then
    raise exception 'FAIL: client G reads the templates "%" instead of their state + route''s', txt;
  end if;
  ok := ok + 1;

  -- CHECK: ...but reads only their own client layer and details, never B's
  select count(*) into cnt from public.client_item_settings where user_id <> cg;
  if cnt <> 0 then raise exception 'FAIL: client G reads % client-layer rows of other clients', cnt; end if;
  select count(*) into cnt from public.client_item_settings where user_id = cg and note = 'Nota de G, cambiada';
  if cnt <> 1 then raise exception 'FAIL: client G cannot read their own client-layer row'; end if;
  select count(*) into cnt from public.client_details where user_id <> cg;
  if cnt <> 0 then raise exception 'FAIL: client G reads the details of another client'; end if;
  select count(*) into cnt from public.client_details where user_id = cg and header_line = 'Línea de prueba';
  if cnt <> 1 then raise exception 'FAIL: client G cannot read their own details'; end if;
  ok := ok + 1;

  -- CHECK: G can't read or change B's dudas, and writes their own
  select count(*) into cnt from public.client_dudas;
  if cnt <> 0 then raise exception 'FAIL: client G reads % dudas of other clients', cnt; end if;
  update public.client_dudas set body = 'hackeado' where user_id = b;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client G changed client B''s dudas'; end if;
  insert into public.client_dudas (user_id, body) values (cg, 'Dudas de G');
  select count(*) into cnt from public.client_dudas;
  if cnt <> 1 then raise exception 'FAIL: client G reads % dudas instead of only their own', cnt; end if;
  ok := ok + 1;

  -- ---------------------------------------------------------------------------
  -- Migration 7, as CLIENT B again: G's private data
  -- ---------------------------------------------------------------------------
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: B reads nothing of G's: client layer, details, dudas
  select (select count(*) from public.client_item_settings where user_id = cg)
       + (select count(*) from public.client_details where user_id = cg)
       + (select count(*) from public.client_dudas where user_id = cg)
    into cnt;
  if cnt <> 0 then raise exception 'FAIL: client B reads % rows of client G''s data', cnt; end if;
  update public.client_dudas set body = 'hackeado' where user_id = cg;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client B changed client G''s dudas'; end if;
  ok := ok + 1;

  -- ---------------------------------------------------------------------------
  -- Migration 7, as CLIENT E (paid, Bayern, the OTHER route)
  -- ---------------------------------------------------------------------------
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', ce, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: E (same state, another route) reads only their own route's
  -- template, and only their client-layer row for their own route's item:
  -- not their row on B's route's item
  select string_agg(title, ',') into txt from public.checklist_templates;
  if txt is distinct from '[rls-test] plantilla by otra' then
    raise exception 'FAIL: client E reads the templates "%" instead of only their own route''s', txt;
  end if;
  select string_agg(note, ',') into txt from public.client_item_settings;
  if txt is distinct from 'Nota de E' then
    raise exception 'FAIL: client E reads the client-layer notes "%" instead of only "Nota de E"', txt;
  end if;
  ok := ok + 1;

  -- CHECK: E reads nothing of B's or G's
  select (select count(*) from public.client_item_settings where user_id <> ce)
       + (select count(*) from public.client_details where user_id <> ce)
       + (select count(*) from public.client_dudas where user_id <> ce)
    into cnt;
  if cnt <> 0 then raise exception 'FAIL: client E reads % rows of other clients'' data', cnt; end if;
  ok := ok + 1;

  -- ---------------------------------------------------------------------------
  -- Migration 7, as CLIENT F (paid, Thüringen, B's route)
  -- ---------------------------------------------------------------------------
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', cf, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: F (another state, same route) reads only Thüringen's template and
  -- their own row, nothing of B's or G's
  select string_agg(title, ',') into txt from public.checklist_templates;
  if txt is distinct from '[rls-test] plantilla th' then
    raise exception 'FAIL: client F reads the templates "%" instead of only Thüringen''s', txt;
  end if;
  select string_agg(note, ',') into txt from public.client_item_settings;
  if txt is distinct from 'Nota de F' then
    raise exception 'FAIL: client F reads the client-layer notes "%" instead of only "Nota de F"', txt;
  end if;
  select (select count(*) from public.client_item_settings where user_id <> cf)
       + (select count(*) from public.client_details where user_id <> cf)
       + (select count(*) from public.client_dudas where user_id <> cf)
    into cnt;
  if cnt <> 0 then raise exception 'FAIL: client F reads % rows of other clients'' data', cnt; end if;
  ok := ok + 1;

  -- ---------------------------------------------------------------------------
  -- Migration 7, as CLIENT A (FREE, Bayern, B's route)
  -- ---------------------------------------------------------------------------
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: a free client sees none of it, not even their own rows
  select (select count(*) from public.checklist_templates)
       + (select count(*) from public.client_item_settings)
       + (select count(*) from public.client_details)
       + (select count(*) from public.client_dudas)
    into cnt;
  if cnt <> 0 then raise exception 'FAIL: free client A reads % rows of migration 7''s tables', cnt; end if;
  ok := ok + 1;

  -- CHECK: a free client can't write dudas, not even their own
  begin
    insert into public.client_dudas (user_id, body) values (a, 'Dudas de A');
    raise exception 'FAIL: free client A wrote dudas';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- ---------------------------------------------------------------------------
  -- Migration 7, as CLIENT C (paid, no state, no route)
  -- ---------------------------------------------------------------------------
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', c, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: with no state and no route: no template and no client-layer row
  -- (C's row is on an item C can't read)
  select (select count(*) from public.checklist_templates)
       + (select count(*) from public.client_item_settings)
    into cnt;
  if cnt <> 0 then raise exception 'FAIL: client C, with no state or route, reads % template or client-layer rows', cnt; end if;
  ok := ok + 1;

  -- ---------------------------------------------------------------------------
  -- Migration 7, as a LOGGED-OUT visitor (anon)
  -- ---------------------------------------------------------------------------
  reset role;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  set local role anon;

  -- CHECK: a logged-out visitor can't read any of the four new tables
  for rel in select unnest(array['public.checklist_templates', 'public.client_item_settings',
                                 'public.client_details', 'public.client_dudas']) loop
    begin
      execute format('select 1 from %s limit 1', rel);
      raise exception 'FAIL: a logged-out visitor can read %', rel;
    exception when insufficient_privilege then null;
    end;
  end loop;
  ok := ok + 1;

  -- ---------------------------------------------------------------------------
  -- Migration 7, as the ADMIN again: reads everything
  -- ---------------------------------------------------------------------------
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: admin reads every client's dudas, client layer (also on an
  -- archived step) and details, and every template
  select count(*) into cnt from public.client_dudas where user_id in (b, cg);
  if cnt <> 2 then raise exception 'FAIL: admin reads % of the 2 clients'' dudas', cnt; end if;
  select count(*) into cnt from public.client_item_settings where user_id in (a, b, c, ce, cf, cg);
  if cnt <> 9 then raise exception 'FAIL: admin reads % of the 9 client-layer rows', cnt; end if;
  select count(*) into cnt from public.client_item_settings where item_id = item_archived;
  if cnt <> 1 then raise exception 'FAIL: admin cannot read the client layer of an archived step'; end if;
  select count(*) into cnt from public.client_details where user_id in (a, b, ce, cf, cg);
  if cnt <> 5 then raise exception 'FAIL: admin reads % of the 5 clients'' details', cnt; end if;
  select count(*) into cnt from public.checklist_templates where route like 'rls-test-%';
  if cnt <> 3 then raise exception 'FAIL: admin reads % of the 3 test templates', cnt; end if;
  ok := ok + 1;

  -- CHECK: admin can't change a client's dudas
  update public.client_dudas set body = 'Cambiado por el admin' where user_id = b;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: admin changed a client''s dudas'; end if;
  ok := ok + 1;

  -- ===========================================================================
  -- Migration 8: "Mis documentos" (client_documents and the bucket client-files)
  -- ===========================================================================
  -- Uses the clients set up above: B (paid, Bayern, rls-test-route), G
  -- (paid, exactly like B), A (FREE) and the admin. First, as you
  -- (postgres), the safety nets on the table and the bucket.
  reset role;
  perform set_config('request.jwt.claims', '', true);

  -- CHECK (migrations 8 and 12): client_documents has RLS on, and the
  -- website may read, delete, and add only user_id, path, file_name and
  -- (since migration 12) thumb_path: never the id or the date (the
  -- database sets them), never change a row except to fill in an empty
  -- thumb_path (migration 12), never empty the whole table
  select count(*) into cnt from pg_class
   where oid = 'public.client_documents'::regclass and relrowsecurity;
  if cnt <> 1 then raise exception 'FAIL: client_documents has Row Level Security switched off'; end if;
  if not (has_table_privilege('authenticated', 'public.client_documents', 'SELECT')
      and has_table_privilege('authenticated', 'public.client_documents', 'DELETE')
      and has_column_privilege('authenticated', 'public.client_documents', 'user_id', 'INSERT')
      and has_column_privilege('authenticated', 'public.client_documents', 'path', 'INSERT')
      and has_column_privilege('authenticated', 'public.client_documents', 'file_name', 'INSERT')) then
    raise exception 'FAIL: the website lost a right it needs on client_documents';
  end if;
  if has_table_privilege('authenticated', 'public.client_documents', 'INSERT')       -- whole-table insert
  or has_table_privilege('authenticated', 'public.client_documents', 'TRUNCATE')
  or has_column_privilege('authenticated', 'public.client_documents', 'id', 'INSERT')
  or has_column_privilege('authenticated', 'public.client_documents', 'created_at', 'INSERT')
  or has_column_privilege('authenticated', 'public.client_documents', 'id', 'UPDATE')
  or has_column_privilege('authenticated', 'public.client_documents', 'user_id', 'UPDATE')
  or has_column_privilege('authenticated', 'public.client_documents', 'path', 'UPDATE')
  or has_column_privilege('authenticated', 'public.client_documents', 'file_name', 'UPDATE')
  or has_column_privilege('authenticated', 'public.client_documents', 'created_at', 'UPDATE')
  or has_table_privilege('authenticated', 'public.client_documents', 'UPDATE')        -- whole-table update
  or has_any_column_privilege('anon', 'public.client_documents', 'SELECT, INSERT, UPDATE')
  or has_table_privilege('anon', 'public.client_documents', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE') then
    raise exception 'FAIL: someone has more rights than needed on client_documents';
  end if;
  ok := ok + 1;

  -- CHECK (migrations 8 and 12): the bucket client-files is private, at
  -- most 10 MB per file, and takes only PDF and (since migration 12, for
  -- the previews) JPEG: exactly these two, in migration 12's order, so an
  -- extra type fails
  select count(*) into cnt from storage.buckets
   where id = 'client-files'
     and public is false
     and file_size_limit = 10485760
     and allowed_mime_types = array['application/pdf', 'image/jpeg'];
  if cnt <> 1 then
    raise exception 'FAIL: the bucket client-files is missing, public, or has the wrong size limit or file types';
  end if;
  ok := ok + 1;

  -- CHECK (migration 8): client-files has exactly three rules on
  -- storage.objects: read, upload and delete. No rule to change (replace or
  -- move) a file.
  select string_agg(cmd, ',' order by cmd) into txt from pg_policies
   where schemaname = 'storage' and tablename = 'objects' and policyname like 'client-files:%';
  if txt is distinct from 'DELETE,INSERT,SELECT' then
    raise exception 'FAIL: client-files has the rules "%" instead of DELETE,INSERT,SELECT', txt;
  end if;
  ok := ok + 1;

  doc_b1       := b::text  || '/' || gen_random_uuid()::text || '.pdf';
  doc_b2       := b::text  || '/' || gen_random_uuid()::text || '.pdf';
  doc_b_orphan := b::text  || '/' || gen_random_uuid()::text || '.pdf';
  doc_g        := cg::text || '/' || gen_random_uuid()::text || '.pdf';
  doc_a        := a::text  || '/' || gen_random_uuid()::text || '.pdf';
  doc_files := array[doc_b1, doc_b2, doc_b_orphan, doc_g, doc_a];

  -- ---------------------------------------------------------------------------
  -- Migration 8, as the ADMIN
  -- ---------------------------------------------------------------------------
  perform set_config('request.jwt.claims',
    json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: admin uploads files into clients' folders and adds their rows,
  -- the way the website does it: first the file, then its row. B's third
  -- file gets NO row (like an upload whose row was never saved). A name of
  -- exactly 200 characters is accepted.
  insert into storage.objects (bucket_id, name)
    select 'client-files', unnest(doc_files);
  get diagnostics rc = row_count;
  if rc <> 5 then raise exception 'FAIL: admin uploaded % of 5 client documents', rc; end if;
  insert into public.client_documents (user_id, path, file_name)
  values (b,  doc_b1, 'Approbation Antrag.pdf'),
         (b,  doc_b2, repeat('x', 196) || '.pdf'),
         (cg, doc_g,  'Documento de G.pdf'),
         (a,  doc_a,  'Documento de A.pdf');
  get diagnostics rc = row_count;
  if rc <> 4 then raise exception 'FAIL: admin added % of 4 client_documents rows', rc; end if;
  ok := ok + 1;

  -- CHECK: the database sets the date of a new row
  select count(*) into cnt from public.client_documents
   where path = any (doc_files) and created_at is not null and id is not null;
  if cnt <> 4 then raise exception 'FAIL: the database did not set id and created_at on new client_documents rows'; end if;
  ok := ok + 1;

  -- CHECK: admin reads every row and every file, also the file with no row
  select count(*) into cnt from public.client_documents where path = any (doc_files);
  if cnt <> 4 then raise exception 'FAIL: admin reads % of the 4 client_documents rows', cnt; end if;
  select count(*) into cnt from storage.objects where bucket_id = 'client-files' and name = any (doc_files);
  if cnt <> 5 then raise exception 'FAIL: admin reads % of the 5 client documents', cnt; end if;
  ok := ok + 1;

  -- CHECK: the bucket refuses badly named files, even from an admin. First
  -- (asked for by Ivan): a folder that is a uuid but not an existing
  -- profile's ID. Then: the uploaded file's own name, a folder that isn't a
  -- uuid at all, a sub-folder, another ending, uppercase letters.
  names := array[
    gen_random_uuid()::text || '/' || gen_random_uuid()::text || '.pdf',
    b::text || '/Approbation Antrag.pdf',
    'no-es-un-uuid/' || gen_random_uuid()::text || '.pdf',
    b::text || '/carpeta/' || gen_random_uuid()::text || '.pdf',
    b::text || '/' || gen_random_uuid()::text || '.docx',
    b::text || '/' || gen_random_uuid()::text || '.html',
    b::text || '/' || upper(gen_random_uuid()::text) || '.pdf',
    b::text || '/' || gen_random_uuid()::text || '.PDF'];
  foreach txt in array names loop
    begin
      insert into storage.objects (bucket_id, name) values ('client-files', txt);
      raise exception 'FAIL: admin uploaded a client document named %', txt;
    exception when insufficient_privilege then null;
    end;
  end loop;
  ok := ok + 1;

  -- CHECK: a client_documents row must point into its own client's folder
  -- (never another client's), with a lowercase uuid as the name and ".pdf";
  -- file_name 1 to 200 characters with no spaces or line breaks at either end
  for i in 1 .. 8 loop
    begin
      case i
        when 1 then insert into public.client_documents (user_id, path, file_name)  -- G's folder, B's row
                      values (b, cg::text || '/' || gen_random_uuid()::text || '.pdf', 'x.pdf');
        when 2 then insert into public.client_documents (user_id, path, file_name)
                      values (b, b::text || '/' || upper(gen_random_uuid()::text) || '.pdf', 'x.pdf');
        when 3 then insert into public.client_documents (user_id, path, file_name)
                      values (b, b::text || '/' || gen_random_uuid()::text || '.jpg', 'x.pdf');
        when 4 then insert into public.client_documents (user_id, path, file_name)
                      values (b, b::text || '/x/' || gen_random_uuid()::text || '.pdf', 'x.pdf');
        when 5 then insert into public.client_documents (user_id, path, file_name)
                      values (b, b::text || '/' || gen_random_uuid()::text || '.pdf', '');
        when 6 then insert into public.client_documents (user_id, path, file_name)
                      values (b, b::text || '/' || gen_random_uuid()::text || '.pdf', repeat('x', 197) || '.pdf');
        when 7 then insert into public.client_documents (user_id, path, file_name)
                      values (b, b::text || '/' || gen_random_uuid()::text || '.pdf', ' x.pdf');
        when 8 then insert into public.client_documents (user_id, path, file_name)
                      values (b, b::text || '/' || gen_random_uuid()::text || '.pdf', E'x.pdf\n');
      end case;
      raise exception 'FAIL: bad client_documents row number % of this check was accepted', i;
    exception when check_violation then null;
    end;
  end loop;
  ok := ok + 1;

  -- CHECK: two rows can never point to the same file
  begin
    insert into public.client_documents (user_id, path, file_name) values (b, doc_b1, 'Otra vez.pdf');
    raise exception 'FAIL: a second client_documents row for the same file was accepted';
  exception when unique_violation then ok := ok + 1;
  end;

  -- CHECK: nobody changes a row, not even an admin: not its name, its
  -- client or its path
  begin
    update public.client_documents set file_name = 'Cambiado.pdf' where path = doc_b1;
    raise exception 'FAIL: admin changed the name of a client document';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.client_documents set user_id = cg where path = doc_b1;
    raise exception 'FAIL: admin moved a client document to another client';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.client_documents set path = doc_b_orphan where path = doc_b1;
    raise exception 'FAIL: admin changed the path of a client document';
  exception when insufficient_privilege then null;
  end;
  ok := ok + 1;

  -- CHECK: nobody replaces or moves a stored file, not even an admin (no
  -- rule to change files in client-files)
  update storage.objects set name = b::text || '/' || gen_random_uuid()::text || '.pdf'
   where bucket_id = 'client-files' and name = doc_b1;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: admin moved a client document in storage'; end if;
  update storage.objects set metadata = '{}'
   where bucket_id = 'client-files' and name = any (doc_files);
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: admin changed a client document in storage'; end if;
  ok := ok + 1;

  -- ---------------------------------------------------------------------------
  -- Migration 8, as CLIENT B (paid, Bayern, rls-test-route)
  -- ---------------------------------------------------------------------------
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: B reads exactly their own two rows, not G's or A's
  select coalesce(array_agg(path order by path), '{}') into names from public.client_documents;
  if names <> (select array_agg(x order by x) from unnest(array[doc_b1, doc_b2]) as x) then
    raise exception 'FAIL: paid client B reads % client_documents rows instead of only their own 2', cardinality(names);
  end if;
  ok := ok + 1;

  -- CHECK: B reads their own two files...
  select count(*) into cnt from storage.objects where bucket_id = 'client-files' and name in (doc_b1, doc_b2);
  if cnt <> 2 then raise exception 'FAIL: paid client B reads % of their own 2 documents', cnt; end if;
  ok := ok + 1;

  -- CHECK: ...but not the file in their own folder that has no row, also
  -- when listing their folder (what the Storage service does for "list")
  select count(*) into cnt from storage.objects where bucket_id = 'client-files' and name = doc_b_orphan;
  if cnt <> 0 then raise exception 'FAIL: paid client B reads a document that has no client_documents row'; end if;
  select coalesce(array_agg(name order by name), '{}') into names from storage.objects
   where bucket_id = 'client-files' and name like b::text || '/%';
  if names <> (select array_agg(x order by x) from unnest(array[doc_b1, doc_b2]) as x) then
    raise exception 'FAIL: listing their folder shows paid client B % files instead of only the 2 with a row', cardinality(names);
  end if;
  ok := ok + 1;

  -- CHECK: B reads no file of G or A, whatever is asked
  select count(*) into cnt from storage.objects where bucket_id = 'client-files' and name not like b::text || '/%';
  if cnt <> 0 then raise exception 'FAIL: paid client B reads % documents of other clients', cnt; end if;
  ok := ok + 1;

  -- CHECK: B can't add a row or upload a file, not even into their own folder
  begin
    insert into public.client_documents (user_id, path, file_name)
      values (b, b::text || '/' || gen_random_uuid()::text || '.pdf', 'Mío.pdf');
    raise exception 'FAIL: client B added a client_documents row';
  exception when insufficient_privilege then ok := ok + 1;
  end;
  begin
    insert into storage.objects (bucket_id, name)
      values ('client-files', b::text || '/' || gen_random_uuid()::text || '.pdf');
    raise exception 'FAIL: client B uploaded a file to client-files';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: B can't delete or change their own rows or files
  delete from public.client_documents where path in (doc_b1, doc_b2);
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client B deleted their own client_documents row'; end if;
  begin
    update public.client_documents set file_name = 'Cambiado.pdf' where path = doc_b1;
    raise exception 'FAIL: client B changed a client_documents row';
  exception when insufficient_privilege then null;
  end;
  delete from storage.objects where bucket_id = 'client-files' and name = any (doc_files);
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client B deleted a file in client-files'; end if;
  update storage.objects set name = b::text || '/' || gen_random_uuid()::text || '.pdf'
   where bucket_id = 'client-files' and name = doc_b1;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client B moved a file in client-files'; end if;
  ok := ok + 1;

  -- ---------------------------------------------------------------------------
  -- Migration 8, as CLIENT G (paid, same state and route as B)
  -- ---------------------------------------------------------------------------
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', cg, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: G reads only their own row, never B's (same state and route)
  select coalesce(array_agg(path), '{}') into names from public.client_documents;
  if names <> array[doc_g] then
    raise exception 'FAIL: client G reads % client_documents rows instead of only their own', cardinality(names);
  end if;
  select count(*) into cnt from public.client_documents where user_id = b;
  if cnt <> 0 then raise exception 'FAIL: client G reads client B''s client_documents rows'; end if;
  ok := ok + 1;

  -- CHECK: G reads their own file, but none of B's, also when listing
  -- B's folder
  select count(*) into cnt from storage.objects where bucket_id = 'client-files' and name = doc_g;
  if cnt <> 1 then raise exception 'FAIL: client G cannot read their own document'; end if;
  select count(*) into cnt from storage.objects where bucket_id = 'client-files' and name like b::text || '/%';
  if cnt <> 0 then raise exception 'FAIL: client G reads % of client B''s documents', cnt; end if;
  ok := ok + 1;

  -- CHECK (asked for by Ivan): G can't create a signed link for B's file.
  -- Supabase's Storage service makes a signed link only after it has read
  -- the file's row in storage.objects as the logged-in person, asking for
  -- exactly that bucket and path; when that read finds nothing, it answers
  -- "Object not found" and makes no link. This is that read, as G:
  select count(*) into cnt from storage.objects
   where bucket_id = 'client-files' and name = doc_b1;
  if cnt <> 0 then raise exception 'FAIL: client G can read client B''s document, so could get a signed link for it'; end if;
  select count(*) into cnt from storage.objects
   where bucket_id = 'client-files' and name in (doc_b1, doc_b2, doc_b_orphan);
  if cnt <> 0 then raise exception 'FAIL: client G could get signed links for % of client B''s documents', cnt; end if;
  ok := ok + 1;

  -- CHECK: G can't delete B's rows or files, nor add a row for B
  delete from public.client_documents where user_id = b;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client G deleted client B''s client_documents rows'; end if;
  delete from storage.objects where bucket_id = 'client-files' and name like b::text || '/%';
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client G deleted client B''s documents'; end if;
  begin
    insert into public.client_documents (user_id, path, file_name) values (b, doc_b_orphan, 'x.pdf');
    raise exception 'FAIL: client G added a row for client B''s file';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- ---------------------------------------------------------------------------
  -- Migration 8, as CLIENT A (FREE)
  -- ---------------------------------------------------------------------------
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: a free client sees nothing, not even their own row and file
  select count(*) into cnt from public.client_documents;
  if cnt <> 0 then raise exception 'FAIL: free client A reads % client_documents rows', cnt; end if;
  select count(*) into cnt from storage.objects where bucket_id = 'client-files';
  if cnt <> 0 then raise exception 'FAIL: free client A reads % files of client-files', cnt; end if;
  ok := ok + 1;

  -- CHECK: a free client can't add a row or upload a file either
  begin
    insert into public.client_documents (user_id, path, file_name)
      values (a, a::text || '/' || gen_random_uuid()::text || '.pdf', 'x.pdf');
    raise exception 'FAIL: free client A added a client_documents row';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into storage.objects (bucket_id, name)
      values ('client-files', a::text || '/' || gen_random_uuid()::text || '.pdf');
    raise exception 'FAIL: free client A uploaded a file to client-files';
  exception when insufficient_privilege then null;
  end;
  ok := ok + 1;

  -- ---------------------------------------------------------------------------
  -- Migration 8, as a LOGGED-OUT visitor (anon)
  -- ---------------------------------------------------------------------------
  reset role;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  set local role anon;

  -- CHECK: a logged-out visitor can't read client_documents, reads no file
  -- of client-files and can't upload one
  begin
    select count(*) into cnt from public.client_documents;
    raise exception 'FAIL: a logged-out visitor can read client_documents';
  exception when insufficient_privilege then null;
  end;
  begin
    select count(*) into cnt from storage.objects where bucket_id = 'client-files';
  exception when insufficient_privilege then cnt := 0;
  end;
  if cnt <> 0 then raise exception 'FAIL: a logged-out visitor reads % files of client-files', cnt; end if;
  begin
    insert into storage.objects (bucket_id, name)
      values ('client-files', b::text || '/' || gen_random_uuid()::text || '.pdf');
    raise exception 'FAIL: a logged-out visitor uploaded a file to client-files';
  exception when insufficient_privilege then null;
  end;
  ok := ok + 1;

  -- ---------------------------------------------------------------------------
  -- Migration 8, as the ADMIN again: deleting
  -- ---------------------------------------------------------------------------
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: admin deletes a document the way the website does it: the row
  -- first, then the file
  delete from public.client_documents where path = doc_b2;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: admin could not delete a client_documents row'; end if;
  delete from storage.objects where bucket_id = 'client-files' and name = doc_b2;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: admin could not delete a client document'; end if;
  ok := ok + 1;

  -- CHECK: admin can also delete a file that has no row
  delete from storage.objects where bucket_id = 'client-files' and name = doc_b_orphan;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: admin could not delete a document that has no row'; end if;
  ok := ok + 1;

  -- CHECK: once its row is gone, B no longer sees the deleted document;
  -- B still sees the other one
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select coalesce(array_agg(path), '{}') into names from public.client_documents;
  if names <> array[doc_b1] then
    raise exception 'FAIL: after deleting, paid client B reads % rows instead of 1', cardinality(names);
  end if;
  select coalesce(array_agg(name), '{}') into names from storage.objects where bucket_id = 'client-files';
  if names <> array[doc_b1] then
    raise exception 'FAIL: after deleting, paid client B reads % files instead of 1', cardinality(names);
  end if;
  ok := ok + 1;

  -- ===========================================================================
  -- Migration 9: videos (bucket news-videos) and comments (news_comments)
  -- ===========================================================================
  -- New: client H (paid, Baden-Württemberg) and three BW test posts. Also
  -- used: client G (paid, Bayern, who has posted nothing in this test, so
  -- the speed limit can't get in the way of G's checks), client A (FREE,
  -- moved to Baden-Württemberg here) and the admin. First, as you
  -- (postgres), the setup and the safety nets.
  reset role;
  perform set_config('request.jwt.claims', '', true);

  insert into auth.users (instance_id, id, aud, role, email,
                          raw_app_meta_data, raw_user_meta_data,
                          created_at, updated_at)
  values
    ('00000000-0000-0000-0000-000000000000', ch, 'authenticated', 'authenticated',
     'rls-test-h@example.invalid', '{}', '{"first_name": "Lucía", "last_names": "Mora"}', now(), now());
  update public.profiles set plan = 'paid', main_state = 'bw' where id = ch;
  update public.profiles set main_state = 'bw' where id = a;   -- A stays FREE
  insert into public.news_posts (title, state, published, paid_only)
    values ('[rls-test] Baden-Württemberg', 'bw', true, false) returning id into n_bw;
  insert into public.news_posts (title, state, published, paid_only)
    values ('[rls-test] BW borrador', 'bw', false, false) returning id into n_bw_draft;
  insert into public.news_posts (title, state, published, paid_only, published_at)
    values ('[rls-test] BW futuro', 'bw', true, false, now() + interval '1 day')
    returning id into n_bw_future;

  v_mp4    := n_bw::text       || '/' || gen_random_uuid()::text || '.mp4';
  v_mov    := n_bw::text       || '/' || gen_random_uuid()::text || '.mov';
  v_orphan := n_bw::text       || '/' || gen_random_uuid()::text || '.mp4';
  v_draft  := n_bw_draft::text || '/' || gen_random_uuid()::text || '.mp4';
  video_files := array[v_mp4, v_mov, v_orphan, v_draft];
  -- (...and videos only among video_files)
  comment_posts := array[n_bw, n_bw_draft, n_bw_future, n_all];

  -- CHECK (migration 9): news_comments has RLS on, and the website may
  -- read, delete, and add sending only post_id and body: never the author,
  -- the shown name, "Equipo MNL", the date or the id; never change a row;
  -- never empty the table. Logged-out visitors have no rights at all.
  select count(*) into cnt from pg_class
   where oid = 'public.news_comments'::regclass and relrowsecurity;
  if cnt <> 1 then raise exception 'FAIL: news_comments has Row Level Security switched off'; end if;
  if not (has_table_privilege('authenticated', 'public.news_comments', 'SELECT')
      and has_table_privilege('authenticated', 'public.news_comments', 'DELETE')
      and has_column_privilege('authenticated', 'public.news_comments', 'post_id', 'INSERT')
      and has_column_privilege('authenticated', 'public.news_comments', 'body', 'INSERT')) then
    raise exception 'FAIL: the website lost a right it needs on news_comments';
  end if;
  if has_table_privilege('authenticated', 'public.news_comments', 'INSERT')       -- whole-table insert
  or has_table_privilege('authenticated', 'public.news_comments', 'TRUNCATE')
  or has_column_privilege('authenticated', 'public.news_comments', 'id', 'INSERT')
  or has_column_privilege('authenticated', 'public.news_comments', 'author_id', 'INSERT')
  or has_column_privilege('authenticated', 'public.news_comments', 'author_name', 'INSERT')
  or has_column_privilege('authenticated', 'public.news_comments', 'is_staff', 'INSERT')
  or has_column_privilege('authenticated', 'public.news_comments', 'created_at', 'INSERT')
  or has_any_column_privilege('authenticated', 'public.news_comments', 'UPDATE')
  or has_any_column_privilege('anon', 'public.news_comments', 'SELECT, INSERT, UPDATE')
  or has_table_privilege('anon', 'public.news_comments', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE') then
    raise exception 'FAIL: someone has more rights than needed on news_comments';
  end if;
  ok := ok + 1;

  -- CHECK (migration 9): news_comments has exactly three rules: read, add
  -- and delete. No rule to change a comment.
  select string_agg(cmd, ',' order by cmd) into txt from pg_policies
   where schemaname = 'public' and tablename = 'news_comments';
  if txt is distinct from 'DELETE,INSERT,SELECT' then
    raise exception 'FAIL: news_comments has the rules "%" instead of DELETE,INSERT,SELECT', txt;
  end if;
  ok := ok + 1;

  -- CHECK (migration 9): new comments go through the same two trigger
  -- functions as community posts (author and name; speed limit)
  -- (Migration 13 adds a third trigger, note_news_comment, which records
  -- the comment for the admins' notifications panel.)
  select string_agg(t.tgname || '=' || t.tgfoid::regproc::text, ',' order by t.tgname) into txt
    from pg_trigger t
   where t.tgrelid = 'public.news_comments'::regclass and not t.tgisinternal;
  if txt is distinct from 'limit_news_comment_rate=private.limit_community_post_rate,'
                          'note_news_comment=private.note_news_comment,'
                          'set_news_comment_author=private.set_community_post_author' then
    raise exception 'FAIL: news_comments has the triggers "%"', txt;
  end if;
  ok := ok + 1;

  -- CHECK (migration 9): the rewritten speed-limit function keeps every
  -- protection: SECURITY DEFINER, an empty fixed search_path, and nobody
  -- (PUBLIC, logged out, logged in) may run it directly
  select count(*) into cnt from pg_proc p
   where p.oid = 'private.limit_community_post_rate()'::regprocedure
     and p.prosecdef
     and p.proconfig @> array['search_path=""'];
  if cnt <> 1 then
    raise exception 'FAIL: private.limit_community_post_rate() is not SECURITY DEFINER with an empty search_path';
  end if;
  select count(*) into cnt
    from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x
   where p.oid in ('private.limit_community_post_rate()'::regprocedure,
                   'private.set_community_post_author()'::regprocedure)
     and x.privilege_type = 'EXECUTE'
     and x.grantee in (0, 'anon'::regrole::oid, 'authenticated'::regrole::oid);   -- 0 = PUBLIC
  if cnt <> 0 then
    raise exception 'FAIL: PUBLIC, logged-out or logged-in users may run a comment trigger function';
  end if;
  ok := ok + 1;

  -- CHECK (migration 9, safety net on the whole database): no function in
  -- public or private takes a user ID (any uuid argument), so none can be
  -- asked about another user; and no function the website may run in
  -- private takes any argument at all
  for fn in
    select p.oid::regprocedure::text from pg_proc p
     where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
       and 'uuid'::regtype::oid = any (p.proargtypes::oid[])
  loop
    raise exception 'FAIL: the function % takes a uuid argument', fn;
  end loop;
  for fn in
    select p.oid::regprocedure::text from pg_proc p
     where p.pronamespace = 'private'::regnamespace
       and p.pronargs > 0
       and (has_function_privilege('authenticated', p.oid, 'EXECUTE')
         or has_function_privilege('anon', p.oid, 'EXECUTE'))
  loop
    raise exception 'FAIL: the website may run %, which takes arguments', fn;
  end loop;
  ok := ok + 1;

  -- CHECK (migration 9): the bucket news-videos is private, at most 50 MB
  -- per file, and takes only MP4 and MOV
  select count(*) into cnt from storage.buckets
   where id = 'news-videos'
     and public is false
     and file_size_limit = 52428800
     and cardinality(allowed_mime_types) = 2
     and allowed_mime_types @> array['video/mp4', 'video/quicktime'];
  if cnt <> 1 then
    raise exception 'FAIL: the bucket news-videos is missing, public, or has the wrong size limit or file types';
  end if;
  ok := ok + 1;

  -- CHECK (migration 9): news-videos has exactly three rules on
  -- storage.objects: read, upload and delete. No rule to change (replace
  -- or move) a file. The read rule asks for a row of kind 'video'. (No
  -- other row can share a video's path, because paths are unique and a
  -- photo or PDF row can't end in .mp4 or .mov, so this part of the rule
  -- is read from its text rather than tried out.)
  select string_agg(cmd, ',' order by cmd) into txt from pg_policies
   where schemaname = 'storage' and tablename = 'objects' and policyname like 'news-videos:%';
  if txt is distinct from 'DELETE,INSERT,SELECT' then
    raise exception 'FAIL: news-videos has the rules "%" instead of DELETE,INSERT,SELECT', txt;
  end if;
  select qual into txt from pg_policies
   where schemaname = 'storage' and tablename = 'objects'
     and policyname = 'news-videos: read attached videos, admins read all';
  if txt is null or position('''video''' in txt) = 0 then
    raise exception 'FAIL: the read rule of news-videos does not ask for a row of kind video';
  end if;
  ok := ok + 1;

  -- ---------------------------------------------------------------------------
  -- Migration 9, as the ADMIN
  -- ---------------------------------------------------------------------------
  perform set_config('request.jwt.claims',
    json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: admin uploads videos and adds their rows, the way the website
  -- does it: first the file, then its row. One video in the BW post gets NO
  -- row (like an upload whose row was never saved).
  insert into storage.objects (bucket_id, name)
    select 'news-videos', unnest(video_files);
  get diagnostics rc = row_count;
  if rc <> 4 then raise exception 'FAIL: admin uploaded % of 4 test videos', rc; end if;
  insert into public.news_attachments (post_id, kind, path, file_name, sort_order)
  values (n_bw,       'video', v_mp4,   'clase.mp4',    0),
         (n_bw,       'video', v_mov,   'iphone.mov',   1),
         (n_bw_draft, 'video', v_draft, 'borrador.mp4', 0);
  get diagnostics rc = row_count;
  if rc <> 3 then raise exception 'FAIL: admin added % of 3 video rows', rc; end if;
  ok := ok + 1;

  -- CHECK: admin reads every video, also the one with no row
  select count(*) into cnt from storage.objects where bucket_id = 'news-videos' and name = any (video_files);
  if cnt <> 4 then raise exception 'FAIL: admin reads % of the 4 test videos', cnt; end if;
  ok := ok + 1;

  -- CHECK: news-videos refuses badly named files, even from an admin: a
  -- folder that is a uuid but not an existing post, the uploaded file's own
  -- name, a folder that isn't a uuid, a sub-folder, a photo or PDF ending,
  -- another video ending, uppercase letters
  names := array[
    gen_random_uuid()::text || '/' || gen_random_uuid()::text || '.mp4',
    n_bw::text || '/clase.mp4',
    'no-es-un-uuid/' || gen_random_uuid()::text || '.mp4',
    n_bw::text || '/carpeta/' || gen_random_uuid()::text || '.mp4',
    n_bw::text || '/' || gen_random_uuid()::text || '.jpg',
    n_bw::text || '/' || gen_random_uuid()::text || '.pdf',
    n_bw::text || '/' || gen_random_uuid()::text || '.webm',
    n_bw::text || '/' || upper(gen_random_uuid()::text) || '.mp4',
    n_bw::text || '/' || gen_random_uuid()::text || '.MOV'];
  foreach txt in array names loop
    begin
      insert into storage.objects (bucket_id, name) values ('news-videos', txt);
      raise exception 'FAIL: admin uploaded a video named %', txt;
    exception when insufficient_privilege then null;
    end;
  end loop;
  ok := ok + 1;

  -- CHECK: and news-files still refuses video endings (videos only go to
  -- news-videos)
  begin
    insert into storage.objects (bucket_id, name)
      values ('news-files', n_bw::text || '/' || gen_random_uuid()::text || '.mp4');
    raise exception 'FAIL: admin uploaded a video to news-files';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: a video row's ending must be .mp4 or .mov, and only a video row
  -- may end that way
  for i in 1 .. 5 loop
    begin
      case i
        when 1 then  -- a video with a .jpg ending
          insert into public.news_attachments (post_id, kind, path, file_name)
            values (n_bw, 'video', n_bw::text || '/' || gen_random_uuid()::text || '.jpg', 'x.jpg');
        when 2 then  -- a video with a .pdf ending
          insert into public.news_attachments (post_id, kind, path, file_name)
            values (n_bw, 'video', n_bw::text || '/' || gen_random_uuid()::text || '.pdf', 'x.pdf');
        when 3 then  -- a photo with a .mp4 ending
          insert into public.news_attachments (post_id, kind, path, file_name)
            values (n_bw, 'image', n_bw::text || '/' || gen_random_uuid()::text || '.mp4', 'x.mp4');
        when 4 then  -- a PDF with a .mov ending
          insert into public.news_attachments (post_id, kind, path, file_name)
            values (n_bw, 'pdf', n_bw::text || '/' || gen_random_uuid()::text || '.mov', 'x.mov');
        when 5 then  -- another kind
          insert into public.news_attachments (post_id, kind, path, file_name)
            values (n_bw, 'audio', n_bw::text || '/' || gen_random_uuid()::text || '.mp4', 'x.mp4');
      end case;
      raise exception 'FAIL: news_attachments accepted bad video row number % of this check', i;
    exception when check_violation then null;
    end;
  end loop;
  ok := ok + 1;

  -- CHECK: nobody replaces or moves a stored video, not even an admin (no
  -- rule to change files in news-videos)
  update storage.objects set name = n_bw::text || '/' || gen_random_uuid()::text || '.mp4'
   where bucket_id = 'news-videos' and name = v_mp4;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: admin moved a video in storage'; end if;
  update storage.objects set metadata = '{}'
   where bucket_id = 'news-videos' and name = any (video_files);
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: admin changed a video in storage'; end if;
  ok := ok + 1;

  -- CHECK: admin comments on any post, also a draft (admins see every
  -- post). The database sets the name and "Equipo MNL". The admin already
  -- posted 20 times in this minute (see above), so this also proves that
  -- admins are exempt from the speed limit for comments.
  begin
    insert into public.news_comments (post_id, body) values (n_bw, 'Comentario del equipo')
      returning id into cm_adm;
    insert into public.news_comments (post_id, body) values (n_bw_draft, 'En el borrador')
      returning id into cm_adm_draft;
  exception when sqlstate 'PT429' then
    raise exception 'FAIL: the speed limit stopped the admin from commenting';
  end;
  select count(*) into cnt from public.news_comments
   where id in (cm_adm, cm_adm_draft) and author_id = adm and author_name = 'María G.' and is_staff;
  if cnt <> 2 then raise exception 'FAIL: the admin''s comments don''t have the admin''s name and "Equipo MNL"'; end if;
  ok := ok + 1;

  -- CHECK: even an admin can't send the author, the name, "Equipo MNL" or
  -- the date of a comment, nor change one
  for i in 1 .. 5 loop
    begin
      case i
        when 1 then insert into public.news_comments (post_id, body, author_id) values (n_bw, 'x', ch);
        when 2 then insert into public.news_comments (post_id, body, author_name) values (n_bw, 'x', 'Otro');
        when 3 then insert into public.news_comments (post_id, body, is_staff) values (n_bw, 'x', false);
        when 4 then insert into public.news_comments (post_id, body, created_at) values (n_bw, 'x', now());
        when 5 then update public.news_comments set body = 'Cambiado' where id = cm_adm;
      end case;
      raise exception 'FAIL: admin sent a field of a comment they may not send (number % of this check)', i;
    exception when insufficient_privilege then null;
    end;
  end loop;
  ok := ok + 1;

  -- ---------------------------------------------------------------------------
  -- Migration 9, as CLIENT H (paid, Baden-Württemberg)
  -- ---------------------------------------------------------------------------
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', ch, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: H reads the BW post's two video rows and their two files, but
  -- not the video with no row (also when listing the folder), nor the
  -- draft's video
  select count(*) into cnt from public.news_attachments where post_id = n_bw and kind = 'video';
  if cnt <> 2 then raise exception 'FAIL: paid client H reads % of the 2 video rows of their post', cnt; end if;
  select coalesce(array_agg(name order by name), '{}') into names from storage.objects
   where bucket_id = 'news-videos' and name like n_bw::text || '/%';
  if names <> (select array_agg(x order by x) from unnest(array[v_mp4, v_mov]) as x) then
    raise exception 'FAIL: listing the BW post''s folder shows paid client H % videos instead of only the 2 with a row', cardinality(names);
  end if;
  select count(*) into cnt from storage.objects where bucket_id = 'news-videos' and name in (v_orphan, v_draft);
  if cnt <> 0 then raise exception 'FAIL: paid client H reads a video with no row, or the draft''s video'; end if;
  ok := ok + 1;

  -- CHECK: H can't upload, change or delete a video, nor add or remove a
  -- video row
  begin
    insert into storage.objects (bucket_id, name)
      values ('news-videos', n_bw::text || '/' || gen_random_uuid()::text || '.mp4');
    raise exception 'FAIL: client H uploaded a video';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.news_attachments (post_id, kind, path, file_name)
      values (n_bw, 'video', v_orphan, 'mio.mp4');
    raise exception 'FAIL: client H added a video row';
  exception when insufficient_privilege then null;
  end;
  delete from storage.objects where bucket_id = 'news-videos' and name = any (video_files);
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client H deleted a video'; end if;
  update storage.objects set name = n_bw::text || '/' || gen_random_uuid()::text || '.mp4'
   where bucket_id = 'news-videos' and name = v_mp4;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client H moved a video'; end if;
  delete from public.news_attachments where path = v_mp4;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client H deleted a video row'; end if;
  ok := ok + 1;

  -- CHECK: H comments on the BW post. The database trims the text and sets
  -- the author (H), the name ("Lucía" + "Mora" -> "Lucía M."), no "Equipo
  -- MNL" and the date. H reads it, and the admin's comment.
  insert into public.news_comments (post_id, body) values (n_bw, E'  Hola desde Stuttgart \n')
    returning id into cm_h1;
  select count(*) into cnt from public.news_comments
   where id = cm_h1 and author_id = ch and author_name = 'Lucía M.' and not is_staff
     and body = 'Hola desde Stuttgart' and created_at is not null;
  if cnt <> 1 then raise exception 'FAIL: H''s comment did not get H''s author, name, date and trimmed text'; end if;
  select count(*) into cnt from public.news_comments where post_id = n_bw;
  if cnt <> 2 then raise exception 'FAIL: paid client H reads % of the 2 comments on their post', cnt; end if;
  ok := ok + 1;

  -- CHECK: H can't send the author, the name, "Equipo MNL", the date or the
  -- id of a comment (so can't pass as someone else, or as the team)
  for i in 1 .. 5 loop
    begin
      case i
        when 1 then insert into public.news_comments (post_id, body, author_id) values (n_bw, 'x', adm);
        when 2 then insert into public.news_comments (post_id, body, author_name) values (n_bw, 'x', 'Equipo MNL');
        when 3 then insert into public.news_comments (post_id, body, is_staff) values (n_bw, 'x', true);
        when 4 then insert into public.news_comments (post_id, body, created_at) values (n_bw, 'x', now() - interval '1 day');
        when 5 then insert into public.news_comments (id, post_id, body) values (gen_random_uuid(), n_bw, 'x');
      end case;
      raise exception 'FAIL: client H sent a field of a comment they may not send (number % of this check)', i;
    exception when insufficient_privilege then null;
    end;
  end loop;
  ok := ok + 1;

  -- CHECK: a comment is 1 to 2000 characters after trimming: only spaces
  -- and line breaks, or 2001 characters, are refused; 2000 are accepted
  for i in 1 .. 3 loop
    begin
      case i
        when 1 then insert into public.news_comments (post_id, body) values (n_bw, '');
        when 2 then insert into public.news_comments (post_id, body) values (n_bw, E'  \n\t ');
        when 3 then insert into public.news_comments (post_id, body) values (n_bw, repeat('a', 2001));
      end case;
      raise exception 'FAIL: news_comments accepted bad text number % of this check', i;
    exception when check_violation then null;
    end;
  end loop;
  insert into public.news_comments (post_id, body) values (n_bw, repeat('ñ', 2000));
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: a comment of 2000 characters was refused'; end if;
  ok := ok + 1;

  -- CHECK: H comments on the post for all states
  insert into public.news_comments (post_id, body) values (n_all, 'Para todos los estados')
    returning id into cm_h_all;
  ok := ok + 1;

  -- CHECK: H can't read or comment on posts H can't read: the BW draft, the
  -- BW post dated tomorrow, a Bayern post and a Thüringen post. (H has 3
  -- comments now, under the speed limit, so these are refused by the rule,
  -- not by the limit.)
  select count(*) into cnt from public.news_comments where post_id = n_bw_draft;
  if cnt <> 0 then raise exception 'FAIL: paid client H reads comments on an unpublished post'; end if;
  foreach rel in array array[n_bw_draft, n_bw_future, n_free, n_other]::text[] loop
    begin
      insert into public.news_comments (post_id, body) values (rel::uuid, 'No debería');
      raise exception 'FAIL: client H commented on post % that H can''t read', rel;
    exception when insufficient_privilege then null;
    end;
  end loop;
  ok := ok + 1;

  -- CHECK: nobody changes a comment, not even its author
  begin
    update public.news_comments set body = 'Cambiado' where id = cm_h1;
    raise exception 'FAIL: client H changed their own comment';
  exception when insufficient_privilege then ok := ok + 1;
  end;

  -- CHECK: comments and community posts share one speed limit (5 a minute).
  -- H has 3 comments; a board post and a 4th comment make 5. Then both a
  -- 6th comment and another board post are refused with the limit's code.
  begin
    insert into public.community_posts (body) values ('[rls-test] H en el tablón');
    insert into public.news_comments (post_id, body) values (n_bw, 'Cuarto comentario');
  exception when sqlstate 'PT429' then
    raise exception 'FAIL: the speed limit stopped client H before 5 posts and comments';
  end;
  begin
    insert into public.news_comments (post_id, body) values (n_bw, 'Sexto');
    raise exception 'FAIL: the speed limit let client H write a 6th comment or post in one minute';
  exception when sqlstate 'PT429' then ok := ok + 1;
  end;
  begin
    insert into public.community_posts (body) values ('[rls-test] H otra vez');
    raise exception 'FAIL: the speed limit did not count client H''s comments for the board';
  exception when sqlstate 'PT429' then ok := ok + 1;
  end;

  -- CHECK: H deletes their own comment, but not the admin's
  delete from public.news_comments where id = cm_adm;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client H deleted the admin''s comment'; end if;
  delete from public.news_comments where id = cm_h1;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: client H could not delete their own comment'; end if;
  ok := ok + 1;

  -- ---------------------------------------------------------------------------
  -- Migration 9, as CLIENT G (paid, Bayern: another state)
  -- ---------------------------------------------------------------------------
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', cg, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: G can't read the BW-only post, its comments, its video rows or
  -- its videos
  select count(*) into cnt from public.news_posts where id in (n_bw, n_bw_draft, n_bw_future);
  if cnt <> 0 then raise exception 'FAIL: Bayern client G reads a Baden-Württemberg post'; end if;
  select count(*) into cnt from public.news_comments where post_id in (n_bw, n_bw_draft);
  if cnt <> 0 then raise exception 'FAIL: Bayern client G reads % comments on Baden-Württemberg posts', cnt; end if;
  select count(*) into cnt from public.news_attachments where kind = 'video' and path = any (video_files);
  if cnt <> 0 then raise exception 'FAIL: Bayern client G reads video rows of a Baden-Württemberg post'; end if;
  select count(*) into cnt from storage.objects where bucket_id = 'news-videos' and name = any (video_files);
  if cnt <> 0 then raise exception 'FAIL: Bayern client G reads % videos of Baden-Württemberg posts', cnt; end if;
  ok := ok + 1;

  -- CHECK: G can't comment on the BW-only post, nor on the BW draft or the
  -- BW post dated tomorrow (G has written nothing, so it isn't the limit)
  foreach rel in array array[n_bw, n_bw_draft, n_bw_future]::text[] loop
    begin
      insert into public.news_comments (post_id, body) values (rel::uuid, 'No debería');
      raise exception 'FAIL: Bayern client G commented on the Baden-Württemberg post %', rel;
    exception when insufficient_privilege then null;
    end;
  end loop;
  ok := ok + 1;

  -- CHECK: G reads H's comment on the post for all states, with H's name
  -- only (no email, no full name), and can't delete it
  select count(*) into cnt from public.news_comments
   where id = cm_h_all and author_name = 'Lucía M.';
  if cnt <> 1 then raise exception 'FAIL: Bayern client G does not read H''s comment on the post for all states'; end if;
  delete from public.news_comments where id = cm_h_all;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client G deleted client H''s comment'; end if;
  ok := ok + 1;

  -- ---------------------------------------------------------------------------
  -- Migration 9, as CLIENT A (FREE, now in Baden-Württemberg)
  -- ---------------------------------------------------------------------------
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: a free client reads the free BW post (and so its videos, like its
  -- photos), but no comments at all, can't comment and can't delete one
  select count(*) into cnt from public.news_posts where id = n_bw;
  if cnt <> 1 then raise exception 'FAIL: free client A in Baden-Württemberg can''t read the free BW post'; end if;
  select count(*) into cnt from storage.objects where bucket_id = 'news-videos' and name in (v_mp4, v_mov);
  if cnt <> 2 then raise exception 'FAIL: free client A reads % of the 2 videos of a free post they can read', cnt; end if;
  select count(*) into cnt from public.news_comments where post_id = any (comment_posts);
  if cnt <> 0 then raise exception 'FAIL: free client A reads % comments', cnt; end if;
  begin
    insert into public.news_comments (post_id, body) values (n_bw, 'Soy gratis');
    raise exception 'FAIL: free client A commented';
  exception when insufficient_privilege then null;
  end;
  delete from public.news_comments where post_id = n_bw;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: free client A deleted comments'; end if;
  ok := ok + 1;

  -- ---------------------------------------------------------------------------
  -- Migration 9, as a LOGGED-OUT visitor (anon)
  -- ---------------------------------------------------------------------------
  reset role;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  set local role anon;

  -- CHECK: a logged-out visitor can't read or add comments, reads no video
  -- and can't upload one
  begin
    select count(*) into cnt from public.news_comments where post_id = any (comment_posts);
    raise exception 'FAIL: a logged-out visitor can read news_comments';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.news_comments (post_id, body) values (n_all, 'Anónimo');
    raise exception 'FAIL: a logged-out visitor commented';
  exception when insufficient_privilege then null;
  end;
  begin
    select count(*) into cnt from storage.objects where bucket_id = 'news-videos' and name = any (video_files);
  exception when insufficient_privilege then cnt := 0;
  end;
  if cnt <> 0 then raise exception 'FAIL: a logged-out visitor reads % videos', cnt; end if;
  begin
    insert into storage.objects (bucket_id, name)
      values ('news-videos', n_bw::text || '/' || gen_random_uuid()::text || '.mp4');
    raise exception 'FAIL: a logged-out visitor uploaded a video';
  exception when insufficient_privilege then null;
  end;
  ok := ok + 1;

  -- ---------------------------------------------------------------------------
  -- Migration 9, as the ADMIN again: deleting
  -- ---------------------------------------------------------------------------
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: admin deletes any comment (here H's), and reads every comment,
  -- also the one on the draft
  delete from public.news_comments where id = cm_h_all;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: admin could not delete client H''s comment'; end if;
  select count(*) into cnt from public.news_comments where id = cm_adm_draft;
  if cnt <> 1 then raise exception 'FAIL: admin can''t read a comment on a draft'; end if;
  ok := ok + 1;

  -- CHECK: admin deletes a video the way the website does it: the row
  -- first, then the file; and also the video that has no row
  delete from public.news_attachments where path = v_mov;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: admin could not delete a video row'; end if;
  delete from storage.objects where bucket_id = 'news-videos' and name in (v_mov, v_orphan);
  get diagnostics rc = row_count;
  if rc <> 2 then raise exception 'FAIL: admin deleted % of 2 videos', rc; end if;
  ok := ok + 1;

  -- CHECK: once its row is gone, H no longer sees the deleted video; of
  -- the test's own four videos, H now reads exactly the one left with a
  -- row. (Only the test's videos are counted: a real video H may see, e.g.
  -- on a demo post for Baden-Württemberg, must not change the result.)
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', ch, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select coalesce(array_agg(name), '{}') into names from storage.objects
   where bucket_id = 'news-videos' and name = any (video_files);
  if names <> array[v_mp4] then
    raise exception 'FAIL: after deleting, paid client H reads % videos instead of 1', cardinality(names);
  end if;
  ok := ok + 1;

  -- CHECK: a client who is no longer paid reads no comments, not even their
  -- own, and can't delete them
  reset role;
  perform set_config('request.jwt.claims', '', true);
  update public.profiles set plan = 'free' where id = ch;
  perform set_config('request.jwt.claims',
    json_build_object('sub', ch, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into cnt from public.news_comments where post_id = any (comment_posts);
  if cnt <> 0 then raise exception 'FAIL: client H, now free, reads % comments', cnt; end if;
  delete from public.news_comments where author_id = ch;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client H, now free, deleted their own comments'; end if;
  ok := ok + 1;

  -- CHECK: deleting a post deletes its comments (as you, postgres, like a
  -- post deleted by hand in the SQL Editor)
  reset role;
  perform set_config('request.jwt.claims', '', true);
  delete from public.news_posts where id = n_bw_draft;
  select count(*) into cnt from public.news_comments where id = cm_adm_draft;
  if cnt <> 0 then raise exception 'FAIL: deleting a post did not delete its comments'; end if;
  ok := ok + 1;

  -- ===========================================================================
  -- Migration 10: the new-note dot (expediente_seen, expediente_news()) and
  -- the CV sent to the team (cv_submissions)
  -- ===========================================================================
  -- Used: clients B and G (both paid, Bayern, rls-test-route), client A
  -- (FREE) and the admin, plus two new test steps on B's checklist. Every
  -- check counts only these test users' rows, never a whole table, so real
  -- clients' rows never change a result. First, as you (postgres), the
  -- setup and the safety nets.
  reset role;
  perform set_config('request.jwt.claims', '', true);

  update public.profiles set plan = 'paid', main_state = 'by', route = 'rls-test-route' where id in (b, cg);
  update public.profiles set plan = 'free', main_state = 'by', route = 'rls-test-route' where id = a;
  update public.checklist_items set archived = false, block = 2 where id = item_active;
  update public.checklist_items set archived = true where id = item_archived;
  insert into public.checklist_items (code, state, route, title, block)
    values ('rls-test-010', 'by', 'rls-test-route', 'Prueba del punto azul', 3)
    returning id into item_dot;
  insert into public.checklist_items (code, state, route, title, block)
    values ('rls-test-011', 'by', 'rls-test-route', 'Prueba solo con motivo', 4)
    returning id into item_reason;

  -- The client layer of the test users, written from scratch: B has a note
  -- (block 2, two hours ago), an explicit "aplica" without a note (block
  -- 3, one hour ago), a row with only a reason (now: doesn't count), and
  -- notes on an archived step and on another route (now: don't count). G
  -- has a note (30 minutes ago), A (FREE) one too.
  delete from public.client_item_settings where user_id in (a, b, cg);
  delete from public.expediente_seen where user_id in (a, b, c, d, ce, cf, cg, ch, adm);
  delete from public.cv_submissions  where user_id in (a, b, c, d, ce, cf, cg, ch, adm);
  insert into public.client_item_settings (user_id, item_id, applies, reason, note) values
    (b,  item_active,      null, null,           'Nota para el punto'),
    (b,  item_dot,         true, null,           null),
    (b,  item_reason,      null, 'Solo motivo',  null),
    (b,  item_archived,    null, null,           'Nota en un paso archivado'),
    (b,  item_other_route, null, null,           'Nota en otra ruta'),
    (cg, item_active,      null, null,           'Nota de G'),
    (a,  item_active,      null, null,           'Nota de A');
  -- The database always sets updated_at to now(), and inside this test
  -- "now" never moves. To have older changes, the tidy-up trigger is
  -- switched off for these few updates of the test users' own rows only,
  -- and on again straight away (if anything fails, the whole test is
  -- undone, this included).
  alter table public.client_item_settings disable trigger tidy_client_item_settings;
  update public.client_item_settings set updated_at = now() - interval '2 hours'
   where user_id = b and item_id = item_active;
  update public.client_item_settings set updated_at = now() - interval '1 hour'
   where user_id = b and item_id = item_dot;
  update public.client_item_settings set updated_at = now() - interval '30 minutes'
   where user_id in (cg, a) and item_id = item_active;
  alter table public.client_item_settings enable trigger tidy_client_item_settings;

  -- CHECK (migration 10): both tables have RLS on; on expediente_seen the
  -- website may read, add sending only user_id, and change only seen_at
  -- (which the database overwrites); no delete. Logged-out visitors have
  -- no rights at all.
  select count(*) into cnt from pg_class
   where oid in ('public.expediente_seen'::regclass, 'public.cv_submissions'::regclass) and relrowsecurity;
  if cnt <> 2 then raise exception 'FAIL: expediente_seen or cv_submissions has Row Level Security switched off'; end if;
  if not (has_table_privilege('authenticated', 'public.expediente_seen', 'SELECT')
      and has_column_privilege('authenticated', 'public.expediente_seen', 'user_id', 'INSERT')
      and has_column_privilege('authenticated', 'public.expediente_seen', 'seen_at', 'UPDATE')) then
    raise exception 'FAIL: the website lost a right it needs on expediente_seen';
  end if;
  if has_table_privilege('authenticated', 'public.expediente_seen', 'INSERT')       -- whole-table insert
  or has_table_privilege('authenticated', 'public.expediente_seen', 'DELETE')
  or has_table_privilege('authenticated', 'public.expediente_seen', 'TRUNCATE')
  or has_column_privilege('authenticated', 'public.expediente_seen', 'seen_at', 'INSERT')
  or has_column_privilege('authenticated', 'public.expediente_seen', 'user_id', 'UPDATE')
  or has_any_column_privilege('anon', 'public.expediente_seen', 'SELECT, INSERT, UPDATE')
  or has_table_privilege('anon', 'public.expediente_seen', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE') then
    raise exception 'FAIL: someone has more rights than needed on expediente_seen';
  end if;
  ok := ok + 1;

  -- CHECK (migration 10): on cv_submissions the website may read, delete
  -- (the rules allow only admins), add sending user_id, body and data, and
  -- change body and data. Never sent_at, never move a row. Logged-out
  -- visitors have no rights at all.
  if not (has_table_privilege('authenticated', 'public.cv_submissions', 'SELECT')
      and has_table_privilege('authenticated', 'public.cv_submissions', 'DELETE')
      and has_column_privilege('authenticated', 'public.cv_submissions', 'user_id', 'INSERT')
      and has_column_privilege('authenticated', 'public.cv_submissions', 'body', 'INSERT')
      and has_column_privilege('authenticated', 'public.cv_submissions', 'data', 'INSERT')
      and has_column_privilege('authenticated', 'public.cv_submissions', 'body', 'UPDATE')
      and has_column_privilege('authenticated', 'public.cv_submissions', 'data', 'UPDATE')) then
    raise exception 'FAIL: the website lost a right it needs on cv_submissions';
  end if;
  if has_table_privilege('authenticated', 'public.cv_submissions', 'INSERT')       -- whole-table insert
  or has_table_privilege('authenticated', 'public.cv_submissions', 'UPDATE')       -- whole-table update
  or has_table_privilege('authenticated', 'public.cv_submissions', 'TRUNCATE')
  or has_column_privilege('authenticated', 'public.cv_submissions', 'sent_at', 'INSERT')
  or has_column_privilege('authenticated', 'public.cv_submissions', 'sent_at', 'UPDATE')
  or has_column_privilege('authenticated', 'public.cv_submissions', 'user_id', 'UPDATE')
  or has_any_column_privilege('anon', 'public.cv_submissions', 'SELECT, INSERT, UPDATE')
  or has_table_privilege('anon', 'public.cv_submissions', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE') then
    raise exception 'FAIL: someone has more rights than needed on cv_submissions';
  end if;
  ok := ok + 1;

  -- CHECK (migration 10): the rules: expediente_seen read, add, change (no
  -- delete); cv_submissions read, add, change, delete
  select string_agg(cmd, ',' order by cmd) into txt from pg_policies
   where schemaname = 'public' and tablename = 'expediente_seen';
  if txt is distinct from 'INSERT,SELECT,UPDATE' then
    raise exception 'FAIL: expediente_seen has the rules "%" instead of INSERT,SELECT,UPDATE', txt;
  end if;
  select string_agg(cmd, ',' order by cmd) into txt from pg_policies
   where schemaname = 'public' and tablename = 'cv_submissions';
  if txt is distinct from 'DELETE,INSERT,SELECT,UPDATE' then
    raise exception 'FAIL: cv_submissions has the rules "%" instead of DELETE,INSERT,SELECT,UPDATE', txt;
  end if;
  ok := ok + 1;

  -- CHECK (migration 10): the database sets the dates itself, through
  -- these triggers, on every add and every change
  select string_agg(t.tgrelid::regclass::text || ':' || t.tgname || '=' || t.tgfoid::regproc::text, ','
                    order by t.tgrelid::regclass::text) into txt
    from pg_trigger t
   where t.tgrelid in ('public.expediente_seen'::regclass, 'public.cv_submissions'::regclass)
     and not t.tgisinternal
     and (t.tgtype & 2) <> 0       -- BEFORE
     and (t.tgtype & 4) <> 0       -- on INSERT
     and (t.tgtype & 16) <> 0;     -- on UPDATE
  if txt is distinct from 'cv_submissions:tidy_cv_submission=private.tidy_cv_submission,'
                          'expediente_seen:set_seen_at=private.set_seen_at' then
    raise exception 'FAIL: the date triggers of migration 10 are "%"', txt;
  end if;
  ok := ok + 1;

  -- CHECK (migration 10): who may run which function. expediente_news()
  -- runs with the caller's rights (not SECURITY DEFINER), has an empty
  -- fixed search_path and takes no arguments; logged-in users may run it,
  -- PUBLIC and logged-out visitors may not. Nobody may run the two new
  -- trigger functions directly.
  select count(*) into cnt from pg_proc p
   where p.oid = 'public.expediente_news()'::regprocedure
     and not p.prosecdef
     and p.pronargs = 0
     and p.proconfig @> array['search_path=""'];
  if cnt <> 1 then
    raise exception 'FAIL: public.expediente_news() is SECURITY DEFINER, takes arguments, or has no empty search_path';
  end if;
  if not has_function_privilege('authenticated', 'public.expediente_news()', 'EXECUTE') then
    raise exception 'FAIL: logged-in users may not run public.expediente_news()';
  end if;
  select count(*) into cnt
    from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x
   where p.oid = 'public.expediente_news()'::regprocedure
     and x.privilege_type = 'EXECUTE'
     and x.grantee in (0, 'anon'::regrole::oid);   -- 0 = PUBLIC
  if cnt <> 0 or has_function_privilege('anon', 'public.expediente_news()', 'EXECUTE') then
    raise exception 'FAIL: PUBLIC or logged-out visitors may run public.expediente_news()';
  end if;
  select count(*) into cnt
    from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) x
   where p.oid in ('private.set_seen_at()'::regprocedure, 'private.tidy_cv_submission()'::regprocedure)
     and x.privilege_type = 'EXECUTE'
     and x.grantee in (0, 'anon'::regrole::oid, 'authenticated'::regrole::oid);
  if cnt <> 0 then
    raise exception 'FAIL: PUBLIC, logged-out or logged-in users may run a trigger function of migration 10';
  end if;
  ok := ok + 1;

  -- ---------------------------------------------------------------------------
  -- Migration 10, as CLIENT B (paid, Bayern, rls-test-route)
  -- ---------------------------------------------------------------------------
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: with no "seen" row, everything counts: the newest change wins
  -- (the "aplica" without a note, block 3). The row with only a reason,
  -- the archived step and the other route don't count, although newer.
  select count(*), min(n.item_id::text), min(n.block) into cnt, txt, rc from public.expediente_news() n;
  if cnt <> 1 or txt <> item_dot::text or rc <> 3 then
    raise exception 'FAIL: expediente_news() for B gave % rows (%, block %) instead of the block-3 test step', cnt, txt, rc;
  end if;
  ok := ok + 1;

  -- CHECK: B can't send their own date, nor add a row for G
  begin
    insert into public.expediente_seen (user_id, seen_at) values (b, now() - interval '1 day');
    raise exception 'FAIL: client B sent their own seen_at';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.expediente_seen (user_id) values (cg);
    raise exception 'FAIL: client B added a seen row for client G';
  exception when insufficient_privilege then null;
  end;
  ok := ok + 1;

  -- CHECK: B adds their own row the way the website does (only user_id);
  -- the database sets the date to now
  insert into public.expediente_seen (user_id) values (b);
  select count(*) into cnt from public.expediente_seen where user_id = b and seen_at = now();
  if cnt <> 1 then raise exception 'FAIL: client B''s seen row has no date set by the database'; end if;
  ok := ok + 1;

  -- CHECK: once seen, nothing is new (every counted change is older)
  select count(*) into cnt from public.expediente_news();
  if cnt <> 0 then raise exception 'FAIL: after seeing, expediente_news() for B still gives % rows', cnt; end if;
  ok := ok + 1;

  -- CHECK: faking seen_at in a change: the database writes now() instead
  update public.expediente_seen set seen_at = '2099-01-01' where user_id = b;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: client B could not change their own seen row'; end if;
  select count(*) into cnt from public.expediente_seen where user_id = b and seen_at = now();
  if cnt <> 1 then raise exception 'FAIL: client B set their own seen_at'; end if;
  ok := ok + 1;

  -- CHECK: B can't move their row to G, can't delete it, and reads only
  -- their own among the test users' rows
  begin
    update public.expediente_seen set user_id = cg where user_id = b;
    raise exception 'FAIL: client B moved their seen row';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.expediente_seen where user_id = b;
    raise exception 'FAIL: client B deleted their seen row';
  exception when insufficient_privilege then null;
  end;
  ok := ok + 1;

  -- An older "seen" date, set by you (postgres) with the trigger switched
  -- off for this one row: 90 minutes ago
  reset role;
  alter table public.expediente_seen disable trigger set_seen_at;
  update public.expediente_seen set seen_at = now() - interval '90 minutes' where user_id = b;
  alter table public.expediente_seen enable trigger set_seen_at;
  -- ...and G's row, seen now
  insert into public.expediente_seen (user_id) values (cg);
  perform set_config('request.jwt.claims',
    json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: only changes AFTER the seen date count: the "aplica" (one hour
  -- ago) does, the note (two hours ago) doesn't
  select count(*), min(n.item_id::text) into cnt, txt from public.expediente_news() n;
  if cnt <> 1 or txt <> item_dot::text then
    raise exception 'FAIL: with an older seen date, expediente_news() for B gave % rows instead of the block-3 test step', cnt;
  end if;
  ok := ok + 1;

  -- CHECK: G's seen row is invisible to B, and B can't change it
  select count(*) into cnt from public.expediente_seen where user_id in (a, c, d, ce, cf, cg, ch, adm);
  if cnt <> 0 then raise exception 'FAIL: client B reads % seen rows of other test users', cnt; end if;
  update public.expediente_seen set seen_at = now() where user_id = cg;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client B changed client G''s seen row'; end if;
  ok := ok + 1;

  -- CHECK: the dot follows B's CURRENT plan, state and route: nothing when
  -- B is free, has another state, or has no route (set by you, then put back)
  for s in select unnest(array['free', 'state', 'route']) loop
    reset role;
    if s = 'free'  then update public.profiles set plan = 'free' where id = b; end if;
    if s = 'state' then update public.profiles set main_state = 'th' where id = b; end if;
    if s = 'route' then update public.profiles set route = null where id = b; end if;
    set local role authenticated;
    select count(*) into cnt from public.expediente_news();
    if cnt <> 0 then raise exception 'FAIL: expediente_news() for B gives % rows when B''s % changed', cnt, s; end if;
    reset role;
    update public.profiles set plan = 'paid', main_state = 'by', route = 'rls-test-route' where id = b;
    set local role authenticated;
  end loop;
  ok := ok + 1;

  -- CHECK (cv_submissions): B sends the way the website does (user_id,
  -- body, data). The database trims the text and sets the date.
  insert into public.cv_submissions (user_id, body, data)
    values (b, E'  === DATOS PARA MI CURRICULUM ALEMAN ===\nNombre completo: José \n\n', '{"d": {}, "per": [], "c": {}}');
  select count(*) into cnt from public.cv_submissions
   where user_id = b and sent_at = now()
     and body = E'=== DATOS PARA MI CURRICULUM ALEMAN ===\nNombre completo: José';
  if cnt <> 1 then raise exception 'FAIL: client B''s CV text was not trimmed, or has no date set by the database'; end if;
  ok := ok + 1;

  -- CHECK: B can't send the date, a second row, or a row for G
  begin
    insert into public.cv_submissions (user_id, body, data, sent_at) values (cg, 'x', '{}', '2000-01-01');
    raise exception 'FAIL: client B sent sent_at';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.cv_submissions (user_id, body, data) values (b, 'otra vez', '{}');
    raise exception 'FAIL: client B has two CV rows';
  exception when unique_violation then null;
  end;
  begin
    insert into public.cv_submissions (user_id, body, data) values (cg, 'texto de B', '{}');
    raise exception 'FAIL: client B sent a CV for client G';
  exception when insufficient_privilege then null;
  end;
  ok := ok + 1;

  -- CHECK: B replaces their text and data; sent_at is set again by the
  -- database; B can't change sent_at or move the row
  update public.cv_submissions set body = 'Texto nuevo', data = '{"d": {"nombre": "José"}}' where user_id = b;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: client B could not replace their CV'; end if;
  select count(*) into cnt from public.cv_submissions
   where user_id = b and body = 'Texto nuevo' and data ->> 'd' is not null and sent_at = now();
  if cnt <> 1 then raise exception 'FAIL: client B''s replaced CV is wrong'; end if;
  begin
    update public.cv_submissions set sent_at = '2000-01-01' where user_id = b;
    raise exception 'FAIL: client B changed sent_at';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.cv_submissions set user_id = cg where user_id = b;
    raise exception 'FAIL: client B moved their CV row';
  exception when insufficient_privilege then null;
  end;
  ok := ok + 1;

  -- CHECK: the limits: text 1 to 100,000 characters after trimming; data
  -- an object of at most 300,000 bytes as text
  for s in select unnest(array['empty', 'long', 'array', 'big']) loop
    begin
      case s
        when 'empty' then update public.cv_submissions set body = E' \n\t ' where user_id = b;
        when 'long'  then update public.cv_submissions set body = repeat('x', 100001) where user_id = b;
        when 'array' then update public.cv_submissions set data = '[]' where user_id = b;
        when 'big'   then update public.cv_submissions set data = jsonb_build_object('d', repeat('é', 150000)) where user_id = b;
      end case;
      raise exception 'FAIL: cv_submissions accepted a % value', s;
    exception when check_violation then null;
    end;
  end loop;
  update public.cv_submissions set body = repeat('x', 100000), data = jsonb_build_object('d', repeat('x', 299990))
   where user_id = b;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: cv_submissions refused a text and data within the limits'; end if;
  ok := ok + 1;

  -- CHECK: B can't delete their own CV (only admins delete)
  delete from public.cv_submissions where user_id = b;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client B deleted their own CV'; end if;
  ok := ok + 1;

  -- ---------------------------------------------------------------------------
  -- Migration 10, as CLIENT G (paid, same state and route as B)
  -- ---------------------------------------------------------------------------
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', cg, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: G's dot is about G's own client layer only: G has seen it all,
  -- so nothing, although B's change on the same checklist is newer
  select count(*) into cnt from public.expediente_news();
  if cnt <> 0 then raise exception 'FAIL: expediente_news() for G gives % rows', cnt; end if;
  ok := ok + 1;

  -- CHECK: G sends their own CV, reads only their own among the test
  -- users' rows, and can't change or delete B's
  insert into public.cv_submissions (user_id, body, data) values (cg, 'Texto de G', '{}');
  select count(*) into cnt from public.cv_submissions where user_id in (a, b, c, d, ce, cf, cg, ch, adm);
  if cnt <> 1 then raise exception 'FAIL: client G reads % CV rows of the test users instead of 1', cnt; end if;
  select count(*) into cnt from public.cv_submissions where user_id = b;
  if cnt <> 0 then raise exception 'FAIL: client G reads client B''s CV'; end if;
  update public.cv_submissions set body = 'hackeado' where user_id = b;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client G changed client B''s CV'; end if;
  delete from public.cv_submissions where user_id = b;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client G deleted client B''s CV'; end if;
  select count(*) into cnt from public.expediente_seen where user_id in (a, b, c, d, ce, cf, ch, adm);
  if cnt <> 0 then raise exception 'FAIL: client G reads % seen rows of other test users', cnt; end if;
  ok := ok + 1;

  -- ---------------------------------------------------------------------------
  -- Migration 10, as CLIENT A (FREE)
  -- ---------------------------------------------------------------------------
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: a free client gets no dot (although they have an unseen note),
  -- can't send a CV and reads none
  select count(*) into cnt from public.expediente_news();
  if cnt <> 0 then raise exception 'FAIL: expediente_news() gives free client A % rows', cnt; end if;
  begin
    insert into public.cv_submissions (user_id, body, data) values (a, 'Texto de A', '{}');
    raise exception 'FAIL: free client A sent a CV';
  exception when insufficient_privilege then null;
  end;
  select count(*) into cnt from public.cv_submissions where user_id in (a, b, c, d, ce, cf, cg, ch, adm);
  if cnt <> 0 then raise exception 'FAIL: free client A reads % CV rows', cnt; end if;
  ok := ok + 1;

  -- CHECK: a client who stops paying no longer reads or changes their CV
  reset role;
  update public.profiles set plan = 'free' where id = cg;
  perform set_config('request.jwt.claims',
    json_build_object('sub', cg, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into cnt from public.cv_submissions where user_id = cg;
  if cnt <> 0 then raise exception 'FAIL: client G, now free, still reads their CV'; end if;
  update public.cv_submissions set body = 'x' where user_id = cg;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client G, now free, changed their CV'; end if;
  reset role;
  update public.profiles set plan = 'paid' where id = cg;
  ok := ok + 1;

  -- ---------------------------------------------------------------------------
  -- Migration 10, as a LOGGED-OUT visitor (anon)
  -- ---------------------------------------------------------------------------
  reset role;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  set local role anon;

  -- CHECK: a logged-out visitor can't run expediente_news() and can't read
  -- or write either table
  begin
    perform * from public.expediente_news();
    raise exception 'FAIL: a logged-out visitor can run expediente_news()';
  exception when insufficient_privilege then null;
  end;
  begin
    select count(*) into cnt from public.expediente_seen;
    raise exception 'FAIL: a logged-out visitor can read expediente_seen';
  exception when insufficient_privilege then null;
  end;
  begin
    select count(*) into cnt from public.cv_submissions;
    raise exception 'FAIL: a logged-out visitor can read cv_submissions';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.cv_submissions (user_id, body, data) values (b, 'x', '{}');
    raise exception 'FAIL: a logged-out visitor sent a CV';
  exception when insufficient_privilege then null;
  end;
  ok := ok + 1;

  -- ---------------------------------------------------------------------------
  -- Migration 10, as the ADMIN
  -- ---------------------------------------------------------------------------
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: the admin's expediente_news() is about the admin only (nothing),
  -- never about a client
  select count(*) into cnt from public.expediente_news();
  if cnt <> 0 then raise exception 'FAIL: expediente_news() gives the admin % rows', cnt; end if;
  ok := ok + 1;

  -- CHECK: the admin reads the test clients' seen rows and CVs
  select count(*) into cnt from public.expediente_seen where user_id in (b, cg);
  if cnt <> 2 then raise exception 'FAIL: admin reads % test seen rows instead of 2', cnt; end if;
  select count(*) into cnt from public.cv_submissions where user_id in (b, cg);
  if cnt <> 2 then raise exception 'FAIL: admin reads % test CV rows instead of 2', cnt; end if;
  ok := ok + 1;

  -- CHECK: the admin can't write a client's CV or seen row
  update public.cv_submissions set body = 'del admin' where user_id = b;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: admin changed client B''s CV'; end if;
  begin
    insert into public.cv_submissions (user_id, body, data) values (a, 'del admin', '{}');
    raise exception 'FAIL: admin sent a CV for client A';
  exception when insufficient_privilege then null;
  end;
  update public.expediente_seen set seen_at = now() where user_id = b;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: admin changed client B''s seen row'; end if;
  ok := ok + 1;

  -- CHECK: the admin deletes B's CV; G's stays
  delete from public.cv_submissions where user_id = b;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: admin could not delete client B''s CV'; end if;
  select count(*) into cnt from public.cv_submissions where user_id in (b, cg);
  if cnt <> 1 then raise exception 'FAIL: after deleting, admin reads % test CV rows instead of 1', cnt; end if;
  ok := ok + 1;

  -- ===========================================================================
  -- Migration 11: a pinned post (news_posts.pinned)
  -- ===========================================================================
  reset role;
  perform set_config('request.jwt.claims', '', true);

  -- CHECK: the column exists, is false for every post that doesn't say
  -- otherwise (the test posts above never set it), and can't be empty
  select count(*) into cnt from public.news_posts where id = any (all_news) and pinned is distinct from false;
  if cnt <> 0 then raise exception 'FAIL: % test news posts are pinned without anyone pinning them', cnt; end if;
  select count(*) into cnt from information_schema.columns
   where table_schema = 'public' and table_name = 'news_posts' and column_name = 'pinned'
     and data_type = 'boolean' and is_nullable = 'NO' and column_default = 'false';
  if cnt <> 1 then raise exception 'FAIL: news_posts.pinned is not a boolean, not null, false by default'; end if;
  ok := ok + 1;

  -- CHECK: the website may send pinned when it adds or changes a post (the
  -- RLS rules keep that to admins); logged-out visitors may not
  if not (has_column_privilege('authenticated', 'public.news_posts', 'pinned', 'INSERT')
      and has_column_privilege('authenticated', 'public.news_posts', 'pinned', 'UPDATE')) then
    raise exception 'FAIL: the website may not send news_posts.pinned';
  end if;
  if has_column_privilege('anon', 'public.news_posts', 'pinned', 'SELECT')
  or has_column_privilege('anon', 'public.news_posts', 'pinned', 'INSERT')
  or has_column_privilege('anon', 'public.news_posts', 'pinned', 'UPDATE') then
    raise exception 'FAIL: logged-out visitors have rights on news_posts.pinned';
  end if;
  ok := ok + 1;

  -- ---------------------------------------------------------------------------
  -- Migration 11, as the ADMIN
  -- ---------------------------------------------------------------------------
  perform set_config('request.jwt.claims',
    json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: the admin adds pinned posts, as the new-post screen does (saved
  -- hidden first, then made visible), and pins one afterwards
  insert into public.news_posts (title, body, state, published, published_at, paid_only, pinned)
    values ('[rls-test] fijada Bayern', '', 'by', false, now(), true, true) returning id into n_pin_by;
  update public.news_posts set published = true where id = n_pin_by;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: admin could not make a pinned post visible'; end if;
  insert into public.news_posts (title, state, published, paid_only, pinned)
    values ('[rls-test] fijada Thüringen', 'th', true, false, true) returning id into n_pin_th;
  insert into public.news_posts (title, state, published, paid_only, pinned)
    values ('[rls-test] fijada oculta', 'by', false, false, true) returning id into n_pin_hidden;
  insert into public.news_posts (title, state, published, paid_only, published_at)
    values ('[rls-test] fijada programada', 'by', true, false, now() + interval '1 day') returning id into n_pin_future;
  update public.news_posts set pinned = true where id = n_pin_future;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: admin could not pin a news post'; end if;
  pinned_news := array[n_pin_by, n_pin_th, n_pin_hidden, n_pin_future];
  select count(*) into cnt from public.news_posts where id = any (pinned_news) and pinned;
  if cnt <> 4 then raise exception 'FAIL: admin sees % pinned test posts instead of 4', cnt; end if;
  ok := ok + 1;

  -- CHECK: the admin unpins and pins again
  update public.news_posts set pinned = false where id = n_pin_th;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: admin could not unpin a news post'; end if;
  update public.news_posts set pinned = true where id = n_pin_th;
  ok := ok + 1;

  -- ---------------------------------------------------------------------------
  -- Migration 11, as CLIENT B (paid, Bayern)
  -- ---------------------------------------------------------------------------
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: pinning changes no rule: B sees only the pinned Bayern post, not
  -- the pinned post of another state, the hidden one or the scheduled one
  select count(*), min(id::text) into cnt, txt from public.news_posts where id = any (pinned_news);
  if cnt <> 1 or txt <> n_pin_by::text then
    raise exception 'FAIL: client B sees % pinned test posts instead of only the Bayern one', cnt;
  end if;
  select count(*) into cnt from public.news_posts where id in (n_pin_th, n_pin_hidden, n_pin_future);
  if cnt <> 0 then raise exception 'FAIL: client B sees a pinned post of another state, a hidden one or a scheduled one'; end if;
  ok := ok + 1;

  -- CHECK: B can't pin or unpin a post (also one B can see), and can't
  -- add a pinned post
  update public.news_posts set pinned = true where id in (n_free, n_all);
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client B pinned a news post'; end if;
  update public.news_posts set pinned = false where id = n_pin_by;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client B unpinned a news post'; end if;
  begin
    insert into public.news_posts (title, state, published, pinned) values ('[rls-test] de B', 'by', true, true);
    raise exception 'FAIL: client B added a pinned news post';
  exception when insufficient_privilege then null;
  end;
  ok := ok + 1;

  -- ---------------------------------------------------------------------------
  -- Migration 11, as CLIENT A (FREE, Bayern) and CLIENT F (paid, Thüringen)
  -- ---------------------------------------------------------------------------
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: a pinned paid-only post stays hidden from a free client
  select count(*) into cnt from public.news_posts where id = any (pinned_news);
  if cnt <> 0 then raise exception 'FAIL: free client A sees % pinned test posts instead of 0', cnt; end if;
  update public.news_posts set pinned = true where id = n_free;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: free client A pinned a news post'; end if;
  ok := ok + 1;

  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', cf, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: F sees only Thüringen's pinned post, never Bayern's
  select count(*), min(id::text) into cnt, txt from public.news_posts where id = any (pinned_news);
  if cnt <> 1 or txt <> n_pin_th::text then
    raise exception 'FAIL: client F (Thüringen) sees % pinned test posts instead of only the Thüringen one', cnt;
  end if;
  ok := ok + 1;

  -- CHECK: a logged-out visitor can't read or pin any post
  reset role;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  set local role anon;
  begin
    update public.news_posts set pinned = true where id = n_free;
    raise exception 'FAIL: a logged-out visitor pinned a news post';
  exception when insufficient_privilege then null;
  end;
  ok := ok + 1;

  -- ===========================================================================
  -- Migration 12: real previews of files (thumb_path on PDFs, videos and
  -- client_documents)
  -- ===========================================================================
  -- A preview is a small JPEG picture next to its file. It must be readable
  -- exactly when its file is, by the same people. First, as you
  -- (postgres), the safety nets; then the clients this section uses are
  -- put back where it needs them: B and G paid in Bayern, A free in Bayern,
  -- F paid in Thüringen.
  reset role;
  perform set_config('request.jwt.claims', '', true);
  update public.profiles set plan = 'paid', main_state = 'by', route = 'rls-test-route' where id in (b, cg);
  update public.profiles set plan = 'free', main_state = 'by' where id = a;
  update public.profiles set plan = 'paid', main_state = 'th' where id = cf;

  -- CHECK (migration 12): thumb_path is "set once" on both tables, through
  -- one trigger function that runs before a change of thumb_path
  select string_agg(t.tgrelid::regclass::text || ':' || t.tgname || '=' || t.tgfoid::regproc::text, ','
                    order by t.tgrelid::regclass::text) into txt
    from pg_trigger t
   where t.tgrelid in ('public.news_attachments'::regclass, 'public.client_documents'::regclass)
     and not t.tgisinternal
     and t.tgfoid = 'private.keep_thumb_path()'::regprocedure;
  if txt is distinct from 'client_documents:keep_client_document_thumb_path=private.keep_thumb_path,'
                          'news_attachments:keep_news_attachment_thumb_path=private.keep_thumb_path' then
    raise exception 'FAIL: the set-once triggers of migration 12 are "%"', txt;
  end if;
  if has_function_privilege('authenticated', 'private.keep_thumb_path()', 'EXECUTE')
  or has_function_privilege('anon', 'private.keep_thumb_path()', 'EXECUTE') then
    raise exception 'FAIL: the website''s roles can run private.keep_thumb_path()';
  end if;
  ok := ok + 1;

  -- CHECK (migration 12): client_documents has a rule to change rows
  -- (admins only; only thumb_path can be sent); client-files still has
  -- exactly three rules on storage.objects
  select string_agg(cmd, ',' order by cmd) into txt from pg_policies
   where schemaname = 'public' and tablename = 'client_documents';
  if txt is distinct from 'DELETE,INSERT,SELECT,UPDATE' then
    raise exception 'FAIL: client_documents has the rules "%" instead of DELETE,INSERT,SELECT,UPDATE', txt;
  end if;
  if not (has_column_privilege('authenticated', 'public.client_documents', 'thumb_path', 'INSERT')
      and has_column_privilege('authenticated', 'public.client_documents', 'thumb_path', 'UPDATE')) then
    raise exception 'FAIL: the website may not send client_documents.thumb_path';
  end if;
  if has_column_privilege('anon', 'public.client_documents', 'thumb_path', 'INSERT')
  or has_column_privilege('anon', 'public.client_documents', 'thumb_path', 'UPDATE') then
    raise exception 'FAIL: a logged-out visitor may send client_documents.thumb_path';
  end if;
  ok := ok + 1;

  -- The test's files. News: a Bayern paid-only post with a PDF and a video
  -- that have previews, a PDF without one (filled in later, like "Crear
  -- vista previa") and a preview with NO row. Mis documentos: B and G each
  -- have a PDF with a preview, B also one without (filled in later), and
  -- a preview with NO row in B's folder.
  dpv_b       := b::text  || '/' || gen_random_uuid()::text || '.jpg';
  dpv_b_doc   := b::text  || '/' || gen_random_uuid()::text || '.pdf';
  dpv_g       := cg::text || '/' || gen_random_uuid()::text || '.jpg';
  dpv_g_doc   := cg::text || '/' || gen_random_uuid()::text || '.pdf';
  dpv_old_doc := b::text  || '/' || gen_random_uuid()::text || '.pdf';
  dpv_old     := b::text  || '/' || gen_random_uuid()::text || '.jpg';
  dpv_orphan  := b::text  || '/' || gen_random_uuid()::text || '.jpg';
  doc_preview_files := array[dpv_b_doc, dpv_b, dpv_g_doc, dpv_g, dpv_old_doc, dpv_old, dpv_orphan];

  -- ---------------------------------------------------------------------------
  -- Migration 12, as the ADMIN
  -- ---------------------------------------------------------------------------
  perform set_config('request.jwt.claims',
    json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  set local role authenticated;

  insert into public.news_posts (title, body, state, published, paid_only)
    values ('[rls-test] vistas previas', '', 'by', true, true) returning id into n_pv;
  pv_pdf_file := n_pv::text || '/' || gen_random_uuid()::text || '.pdf';
  pv_pdf      := n_pv::text || '/' || gen_random_uuid()::text || '.jpg';
  pv_vid_file := n_pv::text || '/' || gen_random_uuid()::text || '.mp4';
  pv_vid      := n_pv::text || '/' || gen_random_uuid()::text || '.jpg';
  pv_old_file := n_pv::text || '/' || gen_random_uuid()::text || '.pdf';
  pv_old      := n_pv::text || '/' || gen_random_uuid()::text || '.jpg';
  pv_orphan   := n_pv::text || '/' || gen_random_uuid()::text || '.jpg';
  news_preview_files := array[pv_pdf_file, pv_pdf, pv_vid, pv_old_file, pv_old, pv_orphan];

  -- CHECK: admin uploads a PDF and a video with their previews, the way the
  -- website does it: the file, then its preview (always in news-files,
  -- also a video's), then the row
  insert into storage.objects (bucket_id, name)
    select 'news-files', unnest(news_preview_files);
  get diagnostics rc = row_count;
  if rc <> 6 then raise exception 'FAIL: admin uploaded % of 6 news files of migration 12', rc; end if;
  insert into storage.objects (bucket_id, name) values ('news-videos', pv_vid_file);
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: admin could not upload the video of migration 12'; end if;
  insert into public.news_attachments (post_id, kind, path, file_name, sort_order, thumb_path)
  values (n_pv, 'pdf',   pv_pdf_file, 'guia.pdf',  0, pv_pdf),
         (n_pv, 'video', pv_vid_file, 'clase.mp4', 1, pv_vid),
         (n_pv, 'pdf',   pv_old_file, 'antiguo.pdf', 2, null);
  get diagnostics rc = row_count;
  if rc <> 3 then raise exception 'FAIL: admin added % of 3 rows with previews (migration 12)', rc; end if;
  ok := ok + 1;

  -- CHECK: "Crear vista previa": admin fills in the empty preview of the
  -- older PDF; after that, nobody can change it or remove it
  update public.news_attachments set thumb_path = pv_old where path = pv_old_file and thumb_path is null;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: admin could not add a preview to an older news PDF'; end if;
  begin
    update public.news_attachments set thumb_path = pv_orphan where path = pv_old_file;
    raise exception 'FAIL: admin replaced the preview of a news file';
  exception when check_violation then null;
  end;
  begin
    update public.news_attachments set thumb_path = null where path = pv_old_file;
    raise exception 'FAIL: admin removed the preview of a news file';
  exception when check_violation then null;
  end;
  ok := ok + 1;

  -- CHECK: a video's preview follows the same name rule as every preview
  -- (".jpg", in its own post's folder)
  begin
    insert into public.news_attachments (post_id, kind, path, file_name, thumb_path)
      values (n_pv, 'video', n_pv::text || '/' || gen_random_uuid()::text || '.mov', 'x.mov',
              n_pv::text || '/' || gen_random_uuid()::text || '.mov');
    raise exception 'FAIL: a video''s preview that is not a .jpg was accepted';
  exception when check_violation then null;
  end;
  begin
    insert into public.news_attachments (post_id, kind, path, file_name, thumb_path)
      values (n_pv, 'video', n_pv::text || '/' || gen_random_uuid()::text || '.mp4', 'x.mp4',
              n_free::text || '/' || gen_random_uuid()::text || '.jpg');
    raise exception 'FAIL: a video''s preview in another post''s folder was accepted';
  exception when check_violation then null;
  end;
  ok := ok + 1;

  -- CHECK: admin uploads PDFs and their previews into clients' folders of
  -- client-files (the bucket now also takes ".jpg"), then their rows
  insert into storage.objects (bucket_id, name)
    select 'client-files', unnest(doc_preview_files);
  get diagnostics rc = row_count;
  if rc <> 7 then raise exception 'FAIL: admin uploaded % of 7 client files of migration 12', rc; end if;
  insert into public.client_documents (user_id, path, file_name, thumb_path)
  values (b,  dpv_b_doc,   'Con vista previa.pdf', dpv_b),
         (cg, dpv_g_doc,   'De G con vista previa.pdf', dpv_g),
         (b,  dpv_old_doc, 'Antiguo.pdf', null);
  get diagnostics rc = row_count;
  if rc <> 3 then raise exception 'FAIL: admin added % of 3 client_documents rows with previews', rc; end if;
  ok := ok + 1;

  -- CHECK: client-files refuses badly named pictures, even from an admin:
  -- a folder that isn't a profile, another picture type, capitals, the
  -- uploaded file's own name
  names := array[
    gen_random_uuid()::text || '/' || gen_random_uuid()::text || '.jpg',
    b::text || '/' || gen_random_uuid()::text || '.png',
    b::text || '/' || gen_random_uuid()::text || '.JPG',
    b::text || '/' || upper(gen_random_uuid()::text) || '.jpg',
    b::text || '/primera-pagina.jpg'];
  foreach txt in array names loop
    begin
      insert into storage.objects (bucket_id, name) values ('client-files', txt);
      raise exception 'FAIL: admin uploaded a client picture named %', txt;
    exception when insufficient_privilege then null;
    end;
  end loop;
  ok := ok + 1;

  -- CHECK: a document's preview is "<its own client's id>/<uuid>.jpg":
  -- never in another client's folder, never another type, never in
  -- capitals, never in a sub-folder, never the PDF itself
  for i in 1 .. 5 loop
    begin
      case i
        when 1 then insert into public.client_documents (user_id, path, file_name, thumb_path)
                      values (b, b::text || '/' || gen_random_uuid()::text || '.pdf', 'x.pdf',
                              cg::text || '/' || gen_random_uuid()::text || '.jpg');
        when 2 then insert into public.client_documents (user_id, path, file_name, thumb_path)
                      values (b, b::text || '/' || gen_random_uuid()::text || '.pdf', 'x.pdf',
                              b::text || '/' || gen_random_uuid()::text || '.png');
        when 3 then insert into public.client_documents (user_id, path, file_name, thumb_path)
                      values (b, b::text || '/' || gen_random_uuid()::text || '.pdf', 'x.pdf',
                              b::text || '/' || upper(gen_random_uuid()::text) || '.jpg');
        when 4 then insert into public.client_documents (user_id, path, file_name, thumb_path)
                      values (b, b::text || '/' || gen_random_uuid()::text || '.pdf', 'x.pdf',
                              b::text || '/x/' || gen_random_uuid()::text || '.jpg');
        when 5 then
          txt := b::text || '/' || gen_random_uuid()::text || '.pdf';
          insert into public.client_documents (user_id, path, file_name, thumb_path)
            values (b, txt, 'x.pdf', txt);
      end case;
      raise exception 'FAIL: bad document preview number % of this check was accepted', i;
    exception when check_violation then null;
    end;
  end loop;
  ok := ok + 1;

  -- CHECK: two documents can never share one preview
  begin
    insert into public.client_documents (user_id, path, file_name, thumb_path)
      values (b, b::text || '/' || gen_random_uuid()::text || '.pdf', 'x.pdf', dpv_b);
    raise exception 'FAIL: a second document with the same preview was accepted';
  exception when unique_violation then ok := ok + 1;
  end;

  -- CHECK: "Crear vista previa" for an older document: admin fills in the
  -- empty preview once; then nobody changes or removes it; and nothing
  -- else of the row can be changed
  update public.client_documents set thumb_path = dpv_old where path = dpv_old_doc and thumb_path is null;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: admin could not add a preview to an older document'; end if;
  begin
    update public.client_documents set thumb_path = dpv_orphan where path = dpv_old_doc;
    raise exception 'FAIL: admin replaced the preview of a document';
  exception when check_violation then null;
  end;
  begin
    update public.client_documents set thumb_path = null where path = dpv_old_doc;
    raise exception 'FAIL: admin removed the preview of a document';
  exception when check_violation then null;
  end;
  begin
    update public.client_documents set file_name = 'Cambiado.pdf' where path = dpv_old_doc;
    raise exception 'FAIL: admin changed the name of a client document';
  exception when insufficient_privilege then null;
  end;
  ok := ok + 1;

  -- CHECK: admin reads every preview, also the ones with no row
  select count(*) into cnt from storage.objects where bucket_id = 'client-files' and name = any (doc_preview_files);
  if cnt <> 7 then raise exception 'FAIL: admin reads % of the 7 client files of migration 12', cnt; end if;
  select count(*) into cnt from storage.objects where bucket_id = 'news-files' and name = any (news_preview_files);
  if cnt <> 6 then raise exception 'FAIL: admin reads % of the 6 news files of migration 12', cnt; end if;
  ok := ok + 1;

  -- ---------------------------------------------------------------------------
  -- Migration 12, as CLIENT B (paid, Bayern)
  -- ---------------------------------------------------------------------------
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: B reads the previews of the post's PDF and video (in news-files)
  -- and of the older PDF, exactly like the files themselves; never the
  -- preview that has no row
  select count(*) into cnt from storage.objects
   where bucket_id = 'news-files' and name in (pv_pdf, pv_vid, pv_old, pv_pdf_file, pv_old_file);
  if cnt <> 5 then raise exception 'FAIL: paid client B reads % of the 5 news files and previews of migration 12', cnt; end if;
  select count(*) into cnt from storage.objects where bucket_id = 'news-files' and name = pv_orphan;
  if cnt <> 0 then raise exception 'FAIL: paid client B reads a news preview that has no row'; end if;
  ok := ok + 1;

  -- CHECK: B reads their own documents' previews, but not G's, and not the
  -- one in their own folder that has no row (also when listing the folder)
  select count(*) into cnt from storage.objects where bucket_id = 'client-files' and name in (dpv_b, dpv_old);
  if cnt <> 2 then raise exception 'FAIL: paid client B reads % of their own 2 document previews', cnt; end if;
  select count(*) into cnt from storage.objects where bucket_id = 'client-files' and name in (dpv_g, dpv_g_doc);
  if cnt <> 0 then raise exception 'FAIL: paid client B reads client G''s document or its preview'; end if;
  select count(*) into cnt from storage.objects where bucket_id = 'client-files' and name = dpv_orphan;
  if cnt <> 0 then raise exception 'FAIL: paid client B reads a document preview that has no row'; end if;
  select count(*) into cnt from storage.objects
   where bucket_id = 'client-files' and name like b::text || '/%' and name = any (doc_preview_files);
  if cnt <> 4 then raise exception 'FAIL: listing their folder shows paid client B % of migration 12''s files instead of 4', cnt; end if;
  ok := ok + 1;

  -- CHECK: B can't add a preview, neither to a row nor as a file, also not
  -- in their own folder (their change finds no row; the upload is refused)
  update public.client_documents set thumb_path = b::text || '/' || gen_random_uuid()::text || '.jpg'
   where path = dpv_b_doc;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client B changed the preview of their own document'; end if;
  update public.news_attachments set thumb_path = n_pv::text || '/' || gen_random_uuid()::text || '.jpg'
   where path = pv_pdf_file;
  get diagnostics rc = row_count;
  if rc <> 0 then raise exception 'FAIL: client B changed the preview of a news file'; end if;
  begin
    insert into storage.objects (bucket_id, name)
      values ('client-files', b::text || '/' || gen_random_uuid()::text || '.jpg');
    raise exception 'FAIL: client B uploaded a picture to client-files';
  exception when insufficient_privilege then null;
  end;
  ok := ok + 1;

  -- ---------------------------------------------------------------------------
  -- Migration 12, as CLIENT G (paid, Bayern, same route as B)
  -- ---------------------------------------------------------------------------
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', cg, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: another client can't read a preview: G reads their own, none of
  -- B's (so G can't get a signed link for them either)
  select count(*) into cnt from storage.objects where bucket_id = 'client-files' and name = dpv_g;
  if cnt <> 1 then raise exception 'FAIL: client G cannot read their own document preview'; end if;
  select count(*) into cnt from storage.objects
   where bucket_id = 'client-files' and name in (dpv_b, dpv_old, dpv_orphan);
  if cnt <> 0 then raise exception 'FAIL: client G reads % of client B''s document previews', cnt; end if;
  ok := ok + 1;

  -- ---------------------------------------------------------------------------
  -- Migration 12, as CLIENT F (paid, Thüringen) and CLIENT A (FREE, Bayern)
  -- ---------------------------------------------------------------------------
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', cf, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: a client of another state reads none of the Bayern post's
  -- previews, and no document preview of B or G
  select count(*) into cnt from storage.objects where bucket_id = 'news-files' and name = any (news_preview_files);
  if cnt <> 0 then raise exception 'FAIL: Thüringen client F reads % previews of a Bayern post', cnt; end if;
  select count(*) into cnt from storage.objects where bucket_id = 'client-files' and name = any (doc_preview_files);
  if cnt <> 0 then raise exception 'FAIL: client F reads % document previews of other clients', cnt; end if;
  ok := ok + 1;

  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: a free client reads no preview of a paid-only post and no
  -- document preview
  select count(*) into cnt from storage.objects where bucket_id = 'news-files' and name = any (news_preview_files);
  if cnt <> 0 then raise exception 'FAIL: free client A reads % previews of a paid-only post', cnt; end if;
  select count(*) into cnt from storage.objects where bucket_id = 'client-files' and name = any (doc_preview_files);
  if cnt <> 0 then raise exception 'FAIL: free client A reads % document previews', cnt; end if;
  ok := ok + 1;

  -- ---------------------------------------------------------------------------
  -- Migration 12, as a LOGGED-OUT visitor (anon)
  -- ---------------------------------------------------------------------------
  reset role;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  set local role anon;

  -- CHECK: a logged-out visitor reads no preview
  begin
    select count(*) into cnt from storage.objects
     where name = any (news_preview_files || doc_preview_files);
  exception when insufficient_privilege then cnt := 0;
  end;
  if cnt <> 0 then raise exception 'FAIL: a logged-out visitor reads % previews', cnt; end if;
  ok := ok + 1;

  -- ---------------------------------------------------------------------------
  -- Migration 12, as the ADMIN again: deleting a file removes its preview
  -- ---------------------------------------------------------------------------
  -- The database can't delete stored files by itself (Supabase keeps them
  -- outside the database). The website deletes the row, then the file AND
  -- its preview (tests/newsFiles.test.ts and tests/clientFiles.test.ts check
  -- that it always names both). Here: once the row is gone, no client can
  -- read the preview any more, and the admin can delete both files.
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  set local role authenticated;

  delete from public.client_documents where path = dpv_b_doc;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: admin could not delete a document with a preview'; end if;
  delete from public.news_attachments where path = pv_pdf_file;
  get diagnostics rc = row_count;
  if rc <> 1 then raise exception 'FAIL: admin could not remove a news PDF with a preview'; end if;

  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: B no longer reads the deleted document, its preview, the removed
  -- news PDF or its preview; the other previews are still there
  select count(*) into cnt from storage.objects where bucket_id = 'client-files' and name in (dpv_b_doc, dpv_b);
  if cnt <> 0 then raise exception 'FAIL: client B still reads a deleted document or its preview'; end if;
  select count(*) into cnt from storage.objects where bucket_id = 'news-files' and name in (pv_pdf_file, pv_pdf);
  if cnt <> 0 then raise exception 'FAIL: client B still reads a removed news PDF or its preview'; end if;
  select count(*) into cnt from storage.objects where bucket_id = 'client-files' and name = dpv_old;
  if cnt <> 1 then raise exception 'FAIL: client B lost the preview of a document that was not deleted'; end if;
  ok := ok + 1;

  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- CHECK: the admin deletes the file and its preview together, as the
  -- website does (one request per bucket)
  delete from storage.objects where bucket_id = 'client-files' and name in (dpv_b_doc, dpv_b);
  get diagnostics rc = row_count;
  if rc <> 2 then raise exception 'FAIL: admin deleted % of a document and its preview', rc; end if;
  delete from storage.objects where bucket_id = 'news-files' and name in (pv_pdf_file, pv_pdf);
  get diagnostics rc = row_count;
  if rc <> 2 then raise exception 'FAIL: admin deleted % of a news PDF and its preview', rc; end if;
  ok := ok + 1;

  -- ===========================================================================
  -- ===== BEGIN Migration 13: the notifications panel ==========================
  -- ===========================================================================
  -- (notification_events, notification_reads and their four functions.)
  -- This whole block is self-contained: it has its own variables (a block
  -- inside the script, "declare ... begin ... end"), its own fake logins
  -- (client I, client J and a second admin) and removes them itself at its
  -- end. Earlier sections already made test clients comment, write, tick,
  -- save dudas and send CVs; those events are removed with their logins in
  -- the clean-up below.
  declare
    ci     uuid := gen_random_uuid();  -- client I: paid, rls-test-route, no state and no name at first
    cj     uuid := gen_random_uuid();  -- client J: free, no state, no name (only admins change it)
    adm2   uuid := gen_random_uuid();  -- a second admin
    ev_ids    bigint[];  -- client I's events, as the admin sees them
    ev_name   bigint;    -- client I's "name" event
    ev_max    bigint;    -- client I's newest event
    cm_i      uuid;      -- client I's comment on the free Bayern post
  begin
    -- -------------------------------------------------------------------------
    -- Migration 13: setup, as you (postgres)
    -- -------------------------------------------------------------------------
    reset role;
    perform set_config('request.jwt.claims', '', true);
    insert into auth.users (instance_id, id, aud, role, email,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
    values
      ('00000000-0000-0000-0000-000000000000', ci,   'authenticated', 'authenticated',
       'rls-test-i@example.invalid',      '{}', '{}', now(), now()),
      ('00000000-0000-0000-0000-000000000000', cj,   'authenticated', 'authenticated',
       'rls-test-j@example.invalid',      '{}', '{}', now(), now()),
      ('00000000-0000-0000-0000-000000000000', adm2, 'authenticated', 'authenticated',
       'rls-test-admin2@example.invalid', '{}',
       '{"first_name": "Carla", "last_names": "Vega"}', now(), now());
    update public.profiles set plan = 'paid', route = 'rls-test-route' where id = ci;
    update public.profiles set is_admin = true where id = adm2;

    -- CHECK (migration 13): your own changes in the SQL Editor create no event
    update public.profiles set last_names = 'Prueba' where id = ci;
    select count(*) into cnt from public.notification_events where client_id in (ci, cj, adm2);
    if cnt <> 0 then raise exception 'FAIL: a change in the SQL Editor created % notification events', cnt; end if;
    ok := ok + 1;

    -- -------------------------------------------------------------------------
    -- Migration 13, as CLIENT I: the seven things that create an event
    -- -------------------------------------------------------------------------
    perform set_config('request.jwt.claims',
      json_build_object('sub', ci, 'role', 'authenticated')::text, true);
    set local role authenticated;

    -- the name step, then the name emptied and filled again (no second event)
    update public.profiles set first_name = 'Inés' where id = ci;
    update public.profiles set first_name = null where id = ci;
    update public.profiles set first_name = 'Inés María' where id = ci;
    -- a state chosen on the map
    update public.profiles set main_state = 'by' where id = ci;
    -- a step ticked
    insert into public.progress (user_id, item_id) values (ci, item_active);
    -- Mis dudas: saved, saved again unchanged (no event), changed
    insert into public.client_dudas (user_id, body) values (ci, 'Una duda');
    update public.client_dudas set body = 'Una duda' where user_id = ci;
    update public.client_dudas set body = 'Dos dudas' where user_id = ci;
    -- the CV sent, then sent again
    insert into public.cv_submissions (user_id, body, data) values (ci, 'Mi currículum', '{}');
    update public.cv_submissions set body = 'Mi currículum, otra vez' where user_id = ci;
    -- a message in Bayern's chat, and a post on the board (no event)
    insert into public.community_posts (body, state) values ('[rls-test] hola chat', 'by');
    insert into public.community_posts (body) values ('[rls-test] hola tablón');
    -- a comment on the free Bayern post
    insert into public.news_comments (post_id, body) values (n_free, '[rls-test] comentario de I')
      returning id into cm_i;

    -- CHECK (migration 13): a client reads no events and no read marks, and
    -- the panel's functions give them nothing and mark nothing
    select count(*) into cnt from public.notification_events;
    if cnt <> 0 then raise exception 'FAIL: client I reads % notification events', cnt; end if;
    select count(*) into cnt from public.notification_reads;
    if cnt <> 0 then raise exception 'FAIL: client I reads % notification read marks', cnt; end if;
    select count(*) into cnt from public.admin_notifications();
    if cnt <> 0 then raise exception 'FAIL: client I gets % rows from admin_notifications()', cnt; end if;
    select count(*) into cnt from public.admin_unread_notifications();
    if cnt <> 0 then raise exception 'FAIL: client I gets % rows from admin_unread_notifications()', cnt; end if;
    if public.mark_all_notifications_read(9223372036854775807) <> 0
       or public.mark_notifications_read(array[1, 2, 3]::bigint[]) <> 0 then
      raise exception 'FAIL: client I marked notification events as read';
    end if;
    ok := ok + 1;

    -- CHECK (migration 13): a client can't add, change or delete events (and
    -- can't add a read mark: checked further down, once an event's number
    -- is known)
    begin
      insert into public.notification_events (client_id, kind) values (ci, 'dudas');
      raise exception 'FAIL: client I added a notification event';
    exception when insufficient_privilege then null;
    end;
    begin
      update public.notification_events set kind = 'dudas' where client_id = ci;
      raise exception 'FAIL: client I may change notification events';
    exception when insufficient_privilege then null;
    end;
    begin
      delete from public.notification_events where client_id = ci;
      raise exception 'FAIL: client I may delete notification events';
    exception when insufficient_privilege then null;
    end;
    ok := ok + 1;

    -- -------------------------------------------------------------------------
    -- Migration 13, as a LOGGED-OUT visitor (anon)
    -- -------------------------------------------------------------------------
    reset role;
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    set local role anon;

    -- CHECK (migration 13): a logged-out visitor reads nothing and may run
    -- none of the panel's functions
    begin
      select count(*) into cnt from public.notification_events;
      raise exception 'FAIL: a logged-out visitor may read notification events';
    exception when insufficient_privilege then null;
    end;
    begin
      select count(*) into cnt from public.notification_reads;
      raise exception 'FAIL: a logged-out visitor may read notification read marks';
    exception when insufficient_privilege then null;
    end;
    begin
      select count(*) into cnt from public.admin_notifications();
      raise exception 'FAIL: a logged-out visitor may run admin_notifications()';
    exception when insufficient_privilege then null;
    end;
    begin
      perform public.mark_all_notifications_read(1);
      raise exception 'FAIL: a logged-out visitor may run mark_all_notifications_read()';
    exception when insufficient_privilege then null;
    end;
    ok := ok + 1;

    -- -------------------------------------------------------------------------
    -- Migration 13, as the ADMIN
    -- -------------------------------------------------------------------------
    reset role;
    perform set_config('request.jwt.claims',
      json_build_object('sub', adm, 'role', 'authenticated')::text, true);
    set local role authenticated;

    -- CHECK (migration 13): the admin sees exactly client I's nine events:
    -- name 1, state 1, tick 1, dudas 2, cv 2, chat 1, comment 1
    select string_agg(kind || '=' || n, ',' order by kind) into txt
      from (select kind, count(*) as n from public.notification_events
             where client_id = ci group by kind) x;
    if txt is distinct from 'chat=1,comment=1,cv=2,dudas=2,name=1,state=1,tick=1' then
      raise exception 'FAIL: client I''s notification events are "%" instead of chat=1,comment=1,cv=2,dudas=2,name=1,state=1,tick=1', txt;
    end if;
    select array_agg(id order by id), max(id) into ev_ids, ev_max
      from public.notification_events where client_id = ci;
    select id into ev_name from public.notification_events where client_id = ci and kind = 'name';
    ok := ok + 1;

    -- CHECK (migration 13): each event links to its own source row, and the
    -- chosen state is stored
    select count(*) into cnt from public.notification_events
     where client_id = ci
       and ((kind = 'comment' and comment_id = cm_i)
         or (kind = 'chat' and message_id = (select p.id from public.community_posts p
                                              where p.author_id = ci and p.state = 'by'))
         or (kind = 'tick' and item_id = item_active)
         or (kind = 'cv' and cv_client_id = ci)
         or (kind = 'state' and state = 'by')
         or (kind in ('dudas', 'name')));
    if cnt <> 9 then raise exception 'FAIL: only % of client I''s 9 events link to the right row', cnt; end if;
    ok := ok + 1;

    -- CHECK (migration 13): the panel's page reads the details live: the
    -- comment's post and text, the chat's state, the client's name; all
    -- unread for this admin
    select count(*) into cnt from public.admin_notifications() n
     where n.client_id = ci and not n.is_read and n.first_name = 'Inés María'
       and ((n.kind = 'comment' and n.post_id = n_free and n.post_state = 'by'
             and n.excerpt = '[rls-test] comentario de I' and n.post_title is not null)
         or (n.kind = 'chat' and n.message_state = 'by' and n.excerpt = '[rls-test] hola chat')
         or (n.kind = 'state' and n.chosen_state = 'by' and n.client_state = 'by')
         or n.kind in ('name', 'tick', 'dudas', 'cv'));
    if cnt <> 9 then raise exception 'FAIL: admin_notifications() shows % of client I''s 9 events correctly', cnt; end if;
    select count(*) into cnt from public.admin_unread_notifications() where id = any (ev_ids);
    if cnt <> 9 then raise exception 'FAIL: admin_unread_notifications() lists % of client I''s 9 events', cnt; end if;
    ok := ok + 1;

    -- CHECK (migration 13): the admin can't add, change or delete events
    begin
      insert into public.notification_events (client_id, kind) values (ci, 'dudas');
      raise exception 'FAIL: the admin added a notification event';
    exception when insufficient_privilege then null;
    end;
    begin
      update public.notification_events set created_at = now() where id = ev_name;
      raise exception 'FAIL: the admin may change notification events';
    exception when insufficient_privilege then null;
    end;
    begin
      delete from public.notification_events where id = ev_name;
      raise exception 'FAIL: the admin may delete notification events';
    exception when insufficient_privilege then null;
    end;
    ok := ok + 1;

    -- CHECK (migration 13): an admin's own actions create no event: a
    -- comment, a chat message, a client's state and name, their own tick,
    -- dudas and CV
    insert into public.news_comments (post_id, body) values (n_free, '[rls-test] comentario del equipo');
    insert into public.community_posts (body, state) values ('[rls-test] el equipo en el chat', 'by');
    update public.profiles set main_state = 'th', first_name = 'Juana' where id = cj;
    insert into public.progress (user_id, item_id) values (adm, item_active) on conflict do nothing;
    insert into public.client_dudas (user_id, body) values (adm, 'Duda del equipo')
      on conflict (user_id) do update set body = 'Duda del equipo, cambiada';
    insert into public.cv_submissions (user_id, body, data) values (adm, 'CV del equipo', '{}')
      on conflict (user_id) do update set body = 'CV del equipo, otra vez';
    select count(*) into cnt from public.notification_events where client_id in (adm, adm2, cj);
    if cnt <> 0 then raise exception 'FAIL: an admin''s own actions created % notification events', cnt; end if;
    select count(*) into cnt from public.notification_events where client_id = ci;
    if cnt <> 9 then raise exception 'FAIL: an admin''s actions changed client I''s events (% instead of 9)', cnt; end if;
    ok := ok + 1;

    -- CHECK (migration 13): the admin marks one event read; marking it again
    -- marks nothing
    if public.mark_notifications_read(array[ev_name]) <> 1 then
      raise exception 'FAIL: the admin could not mark an event as read';
    end if;
    if public.mark_notifications_read(array[ev_name]) <> 0 then
      raise exception 'FAIL: an event was marked read twice';
    end if;
    select count(*) into cnt from public.admin_notifications() n
     where n.id = any (ev_ids) and n.is_read;
    if cnt <> 1 then raise exception 'FAIL: the admin has % read events of client I instead of 1', cnt; end if;
    select count(*) into cnt from public.admin_unread_notifications() where id = any (ev_ids);
    if cnt <> 8 then raise exception 'FAIL: the admin has % unread events of client I instead of 8', cnt; end if;
    ok := ok + 1;

    -- CHECK (migration 13): an admin can't add a read mark for another
    -- admin (the website can't even send admin_id)
    begin
      insert into public.notification_reads (admin_id, event_id) values (adm2, ev_max);
      raise exception 'FAIL: an admin added a read mark for another admin';
    exception when insufficient_privilege then null;
    end;
    begin
      update public.notification_reads set read_at = now() where admin_id = adm;
      raise exception 'FAIL: an admin may change read marks';
    exception when insufficient_privilege then null;
    end;
    begin
      delete from public.notification_reads where admin_id = adm;
      raise exception 'FAIL: an admin may delete read marks';
    exception when insufficient_privilege then null;
    end;
    ok := ok + 1;

    -- -------------------------------------------------------------------------
    -- Migration 13, as the SECOND ADMIN
    -- -------------------------------------------------------------------------
    reset role;
    perform set_config('request.jwt.claims',
      json_build_object('sub', adm2, 'role', 'authenticated')::text, true);
    set local role authenticated;

    -- CHECK (migration 13): the first admin's read mark doesn't count for
    -- the second admin, who can't see it either
    select count(*) into cnt from public.admin_notifications() n
     where n.id = any (ev_ids) and n.is_read;
    if cnt <> 0 then raise exception 'FAIL: the second admin sees % of client I''s events as read', cnt; end if;
    select count(*) into cnt from public.notification_reads where admin_id = adm;
    if cnt <> 0 then raise exception 'FAIL: the second admin reads the first admin''s read marks'; end if;
    ok := ok + 1;

    -- CHECK (migration 13): "Marcar todo como leído" marks everything up to
    -- client I's newest event, for the second admin only
    perform public.mark_all_notifications_read(ev_max);
    select count(*) into cnt from public.notification_reads where event_id = any (ev_ids);
    if cnt <> 9 then raise exception 'FAIL: the second admin has % of client I''s 9 events read', cnt; end if;
    select count(*) into cnt from public.admin_unread_notifications() where id = any (ev_ids);
    if cnt <> 0 then raise exception 'FAIL: the second admin still has % unread events of client I', cnt; end if;
    ok := ok + 1;

    -- back as the FIRST ADMIN
    reset role;
    perform set_config('request.jwt.claims',
      json_build_object('sub', adm, 'role', 'authenticated')::text, true);
    set local role authenticated;

    -- CHECK (migration 13): the second admin's "todo" didn't change the
    -- first admin's marks
    select count(*) into cnt from public.admin_unread_notifications() where id = any (ev_ids);
    if cnt <> 8 then raise exception 'FAIL: the first admin has % unread events of client I instead of 8', cnt; end if;
    ok := ok + 1;

    -- CHECK (migration 13): deleting the source deletes the event: the
    -- admin deletes client I's comment and CV
    delete from public.news_comments where id = cm_i;
    delete from public.cv_submissions where user_id = ci;
    select count(*) into cnt from public.notification_events
     where client_id = ci and kind in ('comment', 'cv');
    if cnt <> 0 then raise exception 'FAIL: % events stayed after their comment or CV was deleted', cnt; end if;
    ok := ok + 1;

    -- -------------------------------------------------------------------------
    -- Migration 13, as CLIENT I again
    -- -------------------------------------------------------------------------
    reset role;
    perform set_config('request.jwt.claims',
      json_build_object('sub', ci, 'role', 'authenticated')::text, true);
    set local role authenticated;

    -- CHECK (migration 13): a client can't add a read mark, for themselves
    -- or for an admin, not even through the functions
    begin
      insert into public.notification_reads (event_id) values (ev_name);
      raise exception 'FAIL: client I added a notification read mark';
    exception when insufficient_privilege then null;
    end;
    begin
      insert into public.notification_reads (admin_id, event_id) values (adm, ev_max);
      raise exception 'FAIL: client I added a read mark for an admin';
    exception when insufficient_privilege then null;
    end;
    if public.mark_notifications_read(ev_ids) <> 0 or public.mark_all_notifications_read(ev_max) <> 0 then
      raise exception 'FAIL: client I marked notification events as read';
    end if;
    ok := ok + 1;

    -- unticks the step, and deletes their chat message
    delete from public.progress where user_id = ci and item_id = item_active;
    delete from public.community_posts where author_id = ci;

    reset role;
    perform set_config('request.jwt.claims', '', true);

    -- CHECK (migration 13): unticking removed the tick's event, deleting the
    -- message removed the chat's event; name, state and dudas stay
    select string_agg(kind || '=' || n, ',' order by kind) into txt
      from (select kind, count(*) as n from public.notification_events
             where client_id = ci group by kind) x;
    if txt is distinct from 'dudas=2,name=1,state=1' then
      raise exception 'FAIL: after the deletes, client I''s events are "%" instead of dudas=2,name=1,state=1', txt;
    end if;
    ok := ok + 1;

    -- -------------------------------------------------------------------------
    -- Migration 13: clean up this block's own logins, as you (postgres)
    -- -------------------------------------------------------------------------
    delete from public.news_comments where body = '[rls-test] comentario del equipo';
    delete from public.community_posts where body like '[rls-test]%' and author_id in (adm, ci);
    delete from public.progress where user_id = adm and item_id = item_active;
    delete from public.client_dudas where user_id = adm;
    delete from public.cv_submissions where user_id = adm;
    delete from auth.users where id in (ci, cj, adm2);

    -- CHECK (migration 13): deleting the logins removed their events and
    -- read marks
    select (select count(*) from public.notification_events where client_id in (ci, cj, adm2))
         + (select count(*) from public.notification_reads where admin_id = adm2)
         + (select count(*) from public.profiles where id in (ci, cj, adm2))
      into cnt;
    if cnt <> 0 then raise exception 'FAIL: % rows of migration 13''s test logins were left behind', cnt; end if;
    ok := ok + 1;
  end;
  -- ===========================================================================
  -- ===== END Migration 13 =====================================================
  -- ===========================================================================

  -- ---------------------------------------------------------------------------
  -- Clean up, as you (postgres) again
  -- ---------------------------------------------------------------------------
  reset role;
  perform set_config('request.jwt.claims', '', true);

  -- Deleting the logins also deletes their profiles, progress and posts.
  delete from auth.users where id in (a, b, c, d, ce, cf, cg, ch, adm);  -- and their client layer, details, dudas, comments, seen rows and CVs
  delete from public.news_posts where title like '[rls-test]%';  -- and their attachment rows and comments
  delete from storage.objects where bucket_id = 'news-videos' and name = any (video_files);
  delete from storage.objects where bucket_id = 'news-files' and name = any (test_files || thumb_files);
  -- Deleting the logins removed their client_documents rows, but not their
  -- files (known limit of migration 8): remove the test files by hand
  delete from storage.objects where bucket_id = 'client-files' and name = any (doc_files);
  -- (migration 12) its previews, news previews and the video
  delete from storage.objects where bucket_id = 'client-files' and name = any (doc_preview_files);
  delete from storage.objects where bucket_id = 'news-files' and name = any (news_preview_files);
  delete from storage.objects where bucket_id = 'news-videos' and name = pv_vid_file;
  delete from public.checklist_templates where route like 'rls-test-%';
  delete from public.checklist_items where code like 'rls-test-%' or route like 'rls-test-%';
  delete from public.routes where code like 'rls-test-%';

  -- CHECK: nothing from the test is left behind
  select (select count(*) from public.profiles where id in (a, b, c, d, ce, cf, cg, ch, adm))
       + (select count(*) from auth.users where id in (a, b, c, d, ce, cf, cg, ch, adm))
       + (select count(*) from public.progress where user_id in (a, b, c, d, ce, cf, cg, ch, adm))
       + (select count(*) from public.community_posts where author_id in (a, b, c, d, ce, cf, cg, ch, adm))
       + (select count(*) from public.checklist_items where code like 'rls-test-%' or route like 'rls-test-%')
       + (select count(*) from public.checklist_templates where route like 'rls-test-%')
       + (select count(*) from public.client_item_settings where user_id in (a, b, c, d, ce, cf, cg, ch, adm))
       + (select count(*) from public.client_details where user_id in (a, b, c, d, ce, cf, cg, ch, adm))
       + (select count(*) from public.client_dudas where user_id in (a, b, c, d, ce, cf, cg, ch, adm))
       + (select count(*) from public.news_posts where title like '[rls-test]%')
       + (select count(*) from public.news_attachments
           where path = any (test_files || thumb_files || video_files) or thumb_path = any (thumb_files))
       + (select count(*) from storage.objects
           where bucket_id = 'news-files' and name = any (test_files || thumb_files))
       + (select count(*) from public.client_documents
           where user_id in (a, b, c, d, ce, cf, cg, ch, adm) or path = any (doc_files))
       + (select count(*) from storage.objects
           where bucket_id = 'client-files' and name = any (doc_files))
       + (select count(*) from public.routes where code like 'rls-test-%')
       + (select count(*) from public.news_comments
           where author_id in (a, b, c, d, ce, cf, cg, ch, adm)
              or post_id in (n_bw, n_bw_draft, n_bw_future))
       + (select count(*) from storage.objects
           where bucket_id = 'news-videos' and name = any (video_files))
       + (select count(*) from public.expediente_seen where user_id in (a, b, c, d, ce, cf, cg, ch, adm))
       + (select count(*) from public.cv_submissions where user_id in (a, b, c, d, ce, cf, cg, ch, adm))
       + (select count(*) from storage.objects
           where (bucket_id = 'client-files' and name = any (doc_preview_files))
              or (bucket_id = 'news-files' and name = any (news_preview_files))
              or (bucket_id = 'news-videos' and name = pv_vid_file))
       -- migration 13: the test logins' notification events and read marks
       + (select count(*) from public.notification_events where client_id in (a, b, c, d, ce, cf, cg, ch, adm))
       + (select count(*) from public.notification_reads where admin_id in (a, b, c, d, ce, cf, cg, ch, adm))
    into cnt;
  if cnt <> 0 then raise exception 'FAIL: % test rows were left behind', cnt; end if;
  ok := ok + 1;

  raise notice 'All % RLS checks passed.', ok;
end;
$test$;

select 'ALL RLS TESTS PASSED' as result;
