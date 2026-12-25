-- Findly 1.6.0: запустите ТОЛЬКО этот файл, если основной supabase-setup.sql уже запускали раньше.
-- (Если не запускали — запустите целиком supabase-setup.sql, этот блок уже внутри него.)

-- ============================================================
-- v1.6.0: форум (темы → треды → обсуждения), статусы, баннер профиля
-- ============================================================

-- 1) Профиль: баннер (фото/гиф) и цвет погон для звания Global (10 000+)
alter table public.profiles add column if not exists banner_url text;
alter table public.profiles add column if not exists epaulette_color text;
grant update (banner_url, epaulette_color) on public.profiles to authenticated;

create or replace function public._are_friends(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select a = b or exists (select 1 from public.friend_requests f where f.status = 'accepted'
    and ((f.from_user = a and f.to_user = b) or (f.from_user = b and f.to_user = a)))
$$;
revoke execute on function public._are_friends(uuid, uuid) from public, anon, authenticated;

-- 2) Статусы (как истории в Instagram/WhatsApp): живут 6/12/24/48/72 часа, видимость выбирает автор
create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  media_url text,
  media_type text not null check (media_type in ('image', 'video', 'text')),
  caption text,
  bg text,
  visibility text not null default 'friends' check (visibility in ('everyone', 'friends', 'nobody')),
  hours int not null default 24 check (hours in (6, 12, 24, 48, 72)),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists stories_user_idx on public.stories (user_id, expires_at);
create table if not exists public.story_views (
  story_id uuid not null references public.stories (id) on delete cascade,
  viewer_id uuid not null references public.profiles (id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (story_id, viewer_id)
);
alter table public.stories enable row level security;
alter table public.story_views enable row level security;
revoke all on public.stories, public.story_views from anon, authenticated;

create or replace function public.post_story(p_url text, p_type text, p_caption text, p_bg text, p_hours int, p_visibility text)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); sid uuid;
begin
  if me is null or not public.can_use_app(me) then raise exception 'Нужно войти'; end if;
  if p_type not in ('image', 'video', 'text') then raise exception 'Неверный тип статуса'; end if;
  if p_type = 'text' and coalesce(trim(p_caption), '') = '' then raise exception 'Введите текст статуса'; end if;
  if p_type <> 'text' and coalesce(p_url, '') = '' then raise exception 'Нет файла'; end if;
  if p_hours not in (6, 12, 24, 48, 72) then raise exception 'Неверный срок'; end if;
  insert into public.stories (user_id, media_url, media_type, caption, bg, visibility, hours, expires_at)
  values (me, nullif(p_url, ''), p_type, nullif(left(p_caption, 500), ''), p_bg, coalesce(p_visibility, 'friends'), p_hours, now() + make_interval(hours => p_hours))
  returning id into sid;
  return sid;
end; $$;
grant execute on function public.post_story(text, text, text, text, int, text) to authenticated;

create or replace function public.list_stories()
returns table (id uuid, user_id uuid, username text, first_name text, last_name text, avatar_url text, media_url text, media_type text,
               caption text, bg text, visibility text, hours int, created_at timestamptz, expires_at timestamptz, viewed boolean, view_count bigint)
language sql stable security definer set search_path = public as $$
  select s.id, s.user_id, p.username, p.first_name, p.last_name, p.avatar_url, s.media_url, s.media_type, s.caption, s.bg, s.visibility, s.hours,
         s.created_at, s.expires_at,
         (s.user_id = auth.uid() or exists (select 1 from public.story_views v where v.story_id = s.id and v.viewer_id = auth.uid())) as viewed,
         case when s.user_id = auth.uid() then (select count(*) from public.story_views v where v.story_id = s.id) else 0 end as view_count
  from public.stories s join public.profiles p on p.id = s.user_id
  where auth.uid() is not null and public.can_use_app(auth.uid()) and s.expires_at > now()
    and (s.user_id = auth.uid()
      or (s.visibility = 'everyone')
      or (s.visibility = 'friends' and public._are_friends(auth.uid(), s.user_id)))
  order by s.created_at
$$;
grant execute on function public.list_stories() to authenticated;

create or replace function public.view_story(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then return; end if;
  insert into public.story_views (story_id, viewer_id)
  select s.id, me from public.stories s
  where s.id = p_id and s.user_id <> me and s.expires_at > now()
    and (s.visibility = 'everyone' or (s.visibility = 'friends' and public._are_friends(me, s.user_id)))
  on conflict do nothing;
end; $$;
grant execute on function public.view_story(uuid) to authenticated;

create or replace function public.story_viewers(p_id uuid)
returns table (viewer_id uuid, username text, first_name text, last_name text, avatar_url text, viewed_at timestamptz)
language sql stable security definer set search_path = public as $$
  select v.viewer_id, p.username, p.first_name, p.last_name, p.avatar_url, v.viewed_at
  from public.story_views v join public.profiles p on p.id = v.viewer_id
  where v.story_id = p_id and exists (select 1 from public.stories s where s.id = p_id and s.user_id = auth.uid())
  order by v.viewed_at desc
$$;
grant execute on function public.story_viewers(uuid) to authenticated;

create or replace function public.delete_story(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from public.stories where id = p_id and (user_id = auth.uid() or public.is_admin() or public.is_staff());
end; $$;
grant execute on function public.delete_story(uuid) to authenticated;

-- 3) Форум: тема → тред → обсуждение. Автор темы/треда может закрыть её; модераторы и админы — всё.
create table if not exists public.forum_topics (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 80),
  description text check (description is null or char_length(description) <= 400),
  created_by uuid not null references public.profiles (id) on delete cascade,
  closed boolean not null default false,
  pinned boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.forum_threads (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references public.forum_topics (id) on delete cascade,
  title text not null check (char_length(title) between 3 and 120),
  body text check (body is null or char_length(body) <= 8000),
  attachments jsonb not null default '[]'::jsonb,
  created_by uuid not null references public.profiles (id) on delete cascade,
  closed boolean not null default false,
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  last_post_at timestamptz not null default now(),
  post_count int not null default 0
);
create index if not exists forum_threads_topic_idx on public.forum_threads (topic_id, pinned desc, last_post_at desc);
create table if not exists public.forum_posts (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.forum_threads (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  content text check (content is null or char_length(content) <= 8000),
  attachments jsonb not null default '[]'::jsonb,
  reply_to uuid references public.forum_posts (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists forum_posts_thread_idx on public.forum_posts (thread_id, created_at);
create table if not exists public.forum_reports (
  id uuid primary key default gen_random_uuid(),
  post_id uuid references public.forum_posts (id) on delete cascade,
  thread_id uuid references public.forum_threads (id) on delete cascade,
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reason text,
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.forum_topics enable row level security;
alter table public.forum_threads enable row level security;
alter table public.forum_posts enable row level security;
alter table public.forum_reports enable row level security;
revoke all on public.forum_topics, public.forum_threads, public.forum_posts, public.forum_reports from anon, authenticated;

create or replace function public._forum_mod()
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or public.is_staff()
$$;
revoke execute on function public._forum_mod() from public, anon, authenticated;

create or replace function public._forum_clean_att(a jsonb)
returns jsonb language sql immutable as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'url', left(e->>'url', 600), 'name', left(coalesce(e->>'name', ''), 160),
      'size', coalesce((e->>'size')::bigint, 0),
      'kind', case when e->>'kind' in ('image', 'video', 'audio', 'file', 'link') then e->>'kind' else 'file' end)), '[]'::jsonb)
  from (select e from jsonb_array_elements(case when jsonb_typeof(a) = 'array' then a else '[]'::jsonb end) e limit 10) t
  where coalesce(e->>'url', '') <> ''
$$;

create or replace function public.forum_create_topic(p_title text, p_description text)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); tid uuid;
begin
  if me is null or not public.can_use_app(me) then raise exception 'Нужно войти'; end if;
  insert into public.forum_topics (title, description, created_by) values (trim(p_title), nullif(trim(coalesce(p_description, '')), ''), me) returning id into tid;
  return tid;
end; $$;
grant execute on function public.forum_create_topic(text, text) to authenticated;

create or replace function public.forum_create_thread(p_topic uuid, p_title text, p_body text, p_att jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); tid uuid; t public.forum_topics;
begin
  if me is null or not public.can_use_app(me) then raise exception 'Нужно войти'; end if;
  select * into t from public.forum_topics where id = p_topic;
  if not found then raise exception 'Тема не найдена'; end if;
  if t.closed and not public._forum_mod() then raise exception 'Тема закрыта'; end if;
  insert into public.forum_threads (topic_id, title, body, attachments, created_by)
  values (p_topic, trim(p_title), nullif(trim(coalesce(p_body, '')), ''), public._forum_clean_att(p_att), me) returning id into tid;
  return tid;
end; $$;
grant execute on function public.forum_create_thread(uuid, text, text, jsonb) to authenticated;

create or replace function public.forum_post(p_thread uuid, p_content text, p_att jsonb, p_reply uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); pid uuid; th public.forum_threads; tp public.forum_topics; att jsonb := public._forum_clean_att(p_att);
begin
  if me is null or not public.can_use_app(me) then raise exception 'Нужно войти'; end if;
  select * into th from public.forum_threads where id = p_thread;
  if not found then raise exception 'Тред не найден'; end if;
  select * into tp from public.forum_topics where id = th.topic_id;
  if (th.closed or tp.closed) and not public._forum_mod() then raise exception 'Обсуждение закрыто'; end if;
  if coalesce(trim(p_content), '') = '' and jsonb_array_length(att) = 0 then raise exception 'Пустое сообщение'; end if;
  insert into public.forum_posts (thread_id, author_id, content, attachments, reply_to)
  values (p_thread, me, nullif(trim(coalesce(p_content, '')), ''), att, p_reply) returning id into pid;
  update public.forum_threads set post_count = post_count + 1, last_post_at = now() where id = p_thread;
  return pid;
end; $$;
grant execute on function public.forum_post(uuid, text, jsonb, uuid) to authenticated;

-- Закрыть/открыть: автор темы или треда (или модератор). kind: topic | thread
create or replace function public.forum_set_closed(p_kind text, p_id uuid, p_closed boolean)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); owner uuid;
begin
  if p_kind = 'topic' then select created_by into owner from public.forum_topics where id = p_id;
  elsif p_kind = 'thread' then select created_by into owner from public.forum_threads where id = p_id;
  else raise exception 'Неверный тип'; end if;
  if owner is null then raise exception 'Не найдено'; end if;
  if owner <> me and not public._forum_mod() then raise exception 'Недостаточно прав'; end if;
  if p_kind = 'topic' then update public.forum_topics set closed = p_closed where id = p_id;
  else update public.forum_threads set closed = p_closed where id = p_id; end if;
  if owner <> me then perform public.log_admin_action(me, case when p_closed then 'forum_close' else 'forum_open' end, owner, p_kind); end if;
end; $$;
grant execute on function public.forum_set_closed(text, uuid, boolean) to authenticated;

create or replace function public.forum_set_pinned(p_kind text, p_id uuid, p_pinned boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public._forum_mod() then raise exception 'Недостаточно прав'; end if;
  if p_kind = 'topic' then update public.forum_topics set pinned = p_pinned where id = p_id;
  elsif p_kind = 'thread' then update public.forum_threads set pinned = p_pinned where id = p_id;
  else raise exception 'Неверный тип'; end if;
end; $$;
grant execute on function public.forum_set_pinned(text, uuid, boolean) to authenticated;

-- Удалить: своё — автор; чужое — модератор (с записью в журнал). kind: topic | thread | post
create or replace function public.forum_delete(p_kind text, p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); owner uuid; tid uuid;
begin
  if p_kind = 'topic' then select created_by into owner from public.forum_topics where id = p_id;
  elsif p_kind = 'thread' then select created_by into owner from public.forum_threads where id = p_id;
  elsif p_kind = 'post' then select author_id, thread_id into owner, tid from public.forum_posts where id = p_id;
  else raise exception 'Неверный тип'; end if;
  if owner is null then raise exception 'Не найдено'; end if;
  if owner <> me and not public._forum_mod() then raise exception 'Недостаточно прав'; end if;
  if p_kind = 'topic' then delete from public.forum_topics where id = p_id;
  elsif p_kind = 'thread' then delete from public.forum_threads where id = p_id;
  else
    delete from public.forum_posts where id = p_id;
    update public.forum_threads set post_count = greatest(post_count - 1, 0) where id = tid;
  end if;
  if owner <> me then perform public.log_admin_action(me, 'forum_delete', owner, p_kind); end if;
end; $$;
grant execute on function public.forum_delete(text, uuid) to authenticated;

create or replace function public.forum_report(p_post uuid, p_thread uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Нужно войти'; end if;
  insert into public.forum_reports (post_id, thread_id, reporter_id, reason) values (p_post, p_thread, auth.uid(), left(p_reason, 300));
end; $$;
grant execute on function public.forum_report(uuid, uuid, text) to authenticated;

create or replace function public.forum_reports_list()
returns table (id uuid, created_at timestamptz, reason text, reporter text, post_id uuid, thread_id uuid, topic_id uuid, snippet text, author_name text)
language sql stable security definer set search_path = public as $$
  select r.id, r.created_at, r.reason, rp.username, r.post_id, coalesce(fp.thread_id, r.thread_id), ft.topic_id,
         left(coalesce(fp.content, th.title, ''), 200), coalesce(ap.username, tp.username)
  from public.forum_reports r
  join public.profiles rp on rp.id = r.reporter_id
  left join public.forum_posts fp on fp.id = r.post_id
  left join public.profiles ap on ap.id = fp.author_id
  left join public.forum_threads th on th.id = r.thread_id
  left join public.profiles tp on tp.id = th.created_by
  left join public.forum_threads ft on ft.id = coalesce(fp.thread_id, r.thread_id)
  where public._forum_mod() and not r.resolved
  order by r.created_at desc limit 100
$$;
grant execute on function public.forum_reports_list() to authenticated;

create or replace function public.forum_resolve_report(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public._forum_mod() then raise exception 'Недостаточно прав'; end if;
  update public.forum_reports set resolved = true where id = p_id;
end; $$;
grant execute on function public.forum_resolve_report(uuid) to authenticated;

-- Списки
drop function if exists public.forum_list_topics();
create or replace function public.forum_list_topics()
returns table (id uuid, title text, description text, created_by uuid, author text, closed boolean, pinned boolean, created_at timestamptz, thread_count bigint, last_activity timestamptz)
language sql stable security definer set search_path = public as $$
  select t.id, t.title, t.description, t.created_by, p.username, t.closed, t.pinned, t.created_at,
         (select count(*) from public.forum_threads th where th.topic_id = t.id),
         coalesce((select max(th.last_post_at) from public.forum_threads th where th.topic_id = t.id), t.created_at)
  from public.forum_topics t join public.profiles p on p.id = t.created_by
  where auth.uid() is not null and public.can_use_app(auth.uid())
  order by t.pinned desc, 10 desc
$$;
grant execute on function public.forum_list_topics() to authenticated;

drop function if exists public.forum_list_threads(uuid);
create or replace function public.forum_list_threads(p_topic uuid)
returns table (id uuid, topic_id uuid, title text, body text, attachments jsonb, created_by uuid, author text, author_avatar text, closed boolean, pinned boolean, created_at timestamptz, last_post_at timestamptz, post_count int)
language sql stable security definer set search_path = public as $$
  select th.id, th.topic_id, th.title, th.body, th.attachments, th.created_by, p.username, p.avatar_url, th.closed, th.pinned, th.created_at, th.last_post_at, th.post_count
  from public.forum_threads th join public.profiles p on p.id = th.created_by
  where th.topic_id = p_topic and auth.uid() is not null and public.can_use_app(auth.uid())
  order by th.pinned desc, th.last_post_at desc
$$;
grant execute on function public.forum_list_threads(uuid) to authenticated;

drop function if exists public.forum_list_posts(uuid);
create or replace function public.forum_list_posts(p_thread uuid)
returns table (id uuid, author_id uuid, author text, author_name text, author_avatar text, author_verified boolean, content text, attachments jsonb, reply_to uuid, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select fp.id, fp.author_id, p.username, trim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')), p.avatar_url, coalesce(p.is_verified, false),
         fp.content, fp.attachments, fp.reply_to, fp.created_at
  from public.forum_posts fp join public.profiles p on p.id = fp.author_id
  where fp.thread_id = p_thread and auth.uid() is not null and public.can_use_app(auth.uid())
  order by fp.created_at
$$;
grant execute on function public.forum_list_posts(uuid) to authenticated;

-- Поиск по форуму (для Findline)
create or replace function public.forum_search(p_q text)
returns table (kind text, topic_id uuid, thread_id uuid, title text, snippet text, author text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  with q as (select '%' || replace(replace(trim(p_q), '%', ''), '_', '') || '%' as pat)
  select * from (
    select 'topic'::text, t.id, null::uuid, t.title, coalesce(t.description, ''), p.username, t.created_at
      from public.forum_topics t join public.profiles p on p.id = t.created_by, q
      where t.title ilike q.pat or t.description ilike q.pat
    union all
    select 'thread', th.topic_id, th.id, th.title, left(coalesce(th.body, ''), 140), p.username, th.created_at
      from public.forum_threads th join public.profiles p on p.id = th.created_by, q
      where th.title ilike q.pat or th.body ilike q.pat
    union all
    select 'post', th.topic_id, fp.thread_id, th.title, left(coalesce(fp.content, ''), 140), p.username, fp.created_at
      from public.forum_posts fp join public.forum_threads th on th.id = fp.thread_id join public.profiles p on p.id = fp.author_id, q
      where fp.content ilike q.pat
  ) s
  where auth.uid() is not null and public.can_use_app(auth.uid()) and length(trim(p_q)) >= 2
  order by 7 desc limit 30
$$;
grant execute on function public.forum_search(text) to authenticated;

-- Хранилище вложений форума
insert into storage.buckets (id, name, public, file_size_limit)
values ('forum', 'forum', true, 52428800)
on conflict (id) do nothing;
drop policy if exists forum_read on storage.objects;
create policy forum_read on storage.objects for select using (bucket_id = 'forum');
drop policy if exists forum_insert_own on storage.objects;
create policy forum_insert_own on storage.objects for insert
  with check (bucket_id = 'forum' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists forum_delete_own on storage.objects;
create policy forum_delete_own on storage.objects for delete
  using (bucket_id = 'forum' and (storage.foldername(name))[1] = auth.uid()::text);

notify pgrst, 'reload schema';
