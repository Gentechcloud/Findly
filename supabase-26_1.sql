-- Findly 26.1: запустите ТОЛЬКО этот файл, если основной SQL (до 1.7.0 включительно) уже запускали.

-- ============================================================
-- v26.1: стирание удалённых сообщений, лента (посты, сообщества, ветки), Soult за активность и задания, темы-предметы
-- ============================================================

-- 1) Удалил для всех — текст и вложения стираются из базы, прочитать нельзя никому
create or replace function public._urldecode_min(p text)
returns text language sql immutable as $$ select replace(replace(replace(p, '%20', ' '), '%28', '('), '%29', ')') $$;

create or replace function public._delete_storage_by_url(p_url text)
returns void language plpgsql security definer set search_path = public, storage as $$
declare m text[];
begin
  if p_url is null then return; end if;
  m := regexp_match(p_url, '/object/(?:public|sign|authenticated)/([^/]+)/([^?]+)');
  if m is null then return; end if;
  delete from storage.objects where bucket_id = m[1] and name = public._urldecode_min(m[2]);
exception when others then null;
end; $$;
revoke execute on function public._delete_storage_by_url(text) from public, anon, authenticated;

create or replace function public.guard_message_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.chat_id := old.chat_id;
  new.sender_id := old.sender_id;
  new.message_type := old.message_type;
  if old.deleted_for_everyone then
    new.deleted_for_everyone := true;
    new.content := ''; new.attachment_url := null; new.attachment_name := null; new.attachment_size := null;
    new.waveform_levels := null; new.sticker_sound_url := null; new.fwd_from_name := null; new.edited_at := old.edited_at;
  elsif new.deleted_for_everyone then
    perform public._delete_storage_by_url(old.attachment_url);
    perform public._delete_storage_by_url(old.sticker_sound_url);
    new.content := ''; new.attachment_url := null; new.attachment_name := null; new.attachment_size := null;
    new.waveform_levels := null; new.sticker_sound_url := null; new.fwd_from_name := null; new.edited_at := null;
  end if;
  return new;
end; $$;
drop trigger if exists trg_guard_message_update on public.messages;
create trigger trg_guard_message_update before update on public.messages
  for each row execute function public.guard_message_update();

-- уже удалённые раньше — стираем тоже
alter table public.messages disable trigger trg_guard_message_update;
update public.messages set content = '', attachment_url = null, attachment_name = null, attachment_size = null, waveform_levels = null, sticker_sound_url = null, fwd_from_name = null
  where deleted_for_everyone and (content <> '' or attachment_url is not null);
alter table public.messages enable trigger trg_guard_message_update;

-- 2) Звания в SQL (те же границы, что в приложении) и награды за активность
create or replace function public.rank_tier(r numeric)
returns integer language sql immutable as $$
  select case when r >= 10000 then 13 when r >= 5100 then 12 when r >= 4444 then 11 when r >= 4000 then 10 when r >= 3100 then 9
              when r >= 2500 then 8 when r >= 2000 then 7 when r >= 1000 then 6 when r >= 600 then 5 when r >= 451 then 4
              when r >= 301 then 3 when r >= 101 then 2 when r >= 1 then 1 else 0 end
$$;
-- Нет звания — 0; серебряные лычки (1–5) — 0.21; лейтенанты–капитан (6–8) — 0.48; майор–полковник (9–11) — 0.97; генеральские (12–13) — 1.69 Soult в сутки
create or replace function public.activity_reward(t integer)
returns numeric language sql immutable as $$
  select case when t <= 0 then 0 when t <= 5 then 0.21 when t <= 8 then 0.48 when t <= 11 then 0.97 else 1.69 end
$$;

create or replace function public._rating_of(p_user uuid)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce((select count(*) from public.profile_posts where user_id = p_user), 0) * 1.5
    + coalesce((select count(*) filter (where r.value = 1) * 10 - count(*) filter (where r.value = -1) * 12
                from public.profile_post_reactions r join public.profile_posts pp on pp.id = r.post_id where pp.user_id = p_user), 0)
    + coalesce((select rating_bonus from public.profiles where id = p_user), 0)
$$;
revoke execute on function public._rating_of(uuid) from public, anon, authenticated;

-- Soult дробные: копятся в wallets.frac, целая часть переходит на баланс
alter table public.wallets add column if not exists frac numeric(8, 2) not null default 0;
create table if not exists public.sault_rewards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null default current_date,
  kind text not null,
  amount numeric(6, 2) not null,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists sault_rewards_user_idx on public.sault_rewards (user_id, created_at desc);
alter table public.sault_rewards enable row level security;
drop policy if exists sault_rewards_own on public.sault_rewards;
create policy sault_rewards_own on public.sault_rewards for select using (user_id = auth.uid());
grant select on public.sault_rewards to authenticated;

create or replace function public._credit_frac(p_user uuid, p_amount numeric, p_kind text, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare w public.wallets; whole bigint;
begin
  if p_amount <= 0 then return; end if;
  update public.wallets set frac = frac + p_amount where user_id = p_user returning * into w;
  if not found then return; end if;
  insert into public.sault_rewards (user_id, kind, amount, note) values (p_user, p_kind, p_amount, p_note);
  whole := floor(w.frac);
  if whole >= 1 then
    update public.wallets set balance = balance + whole, frac = frac - whole where user_id = p_user;
    insert into public.sault_transactions (user_id, amount, kind, note) values (p_user, whole, p_kind, p_note);
  end if;
end; $$;
revoke execute on function public._credit_frac(uuid, numeric, text, text) from public, anon, authenticated;

-- Время активности: приложение раз в минуту сообщает, что человек в нём; 30 минут за сутки = награда по званию
create table if not exists public.daily_activity (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null default current_date,
  seconds integer not null default 0,
  last_beat timestamptz,
  paid boolean not null default false,
  primary key (user_id, day)
);
alter table public.daily_activity enable row level security;
revoke all on public.daily_activity from anon, authenticated;

create or replace function public.activity_heartbeat(p_seconds integer default 60)
returns table (seconds integer, paid boolean, reward numeric)
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); a public.daily_activity; add_s integer; tier integer; amt numeric;
begin
  if me is null or not public.can_use_app(me) then raise exception 'Нужно войти'; end if;
  insert into public.daily_activity (user_id) values (me) on conflict do nothing;
  select * into a from public.daily_activity where user_id = me and day = current_date for update;
  -- не чаще раза в 25 секунд и не больше 90 секунд за раз: накрутить время нельзя
  if a.last_beat is null or a.last_beat < now() - interval '25 seconds' then
    add_s := greatest(0, least(coalesce(p_seconds, 0), 90, extract(epoch from (now() - coalesce(a.last_beat, now() - interval '60 seconds')))::integer));
    update public.daily_activity set seconds = daily_activity.seconds + add_s, last_beat = now() where user_id = me and day = current_date returning * into a;
  end if;
  tier := public.rank_tier(public._rating_of(me));
  amt := public.activity_reward(tier);
  if a.seconds >= 1800 and not a.paid then
    update public.daily_activity set paid = true where user_id = me and day = current_date;
    a.paid := true;
    perform public._credit_frac(me, amt, 'activity', 'Активность за день');
  end if;
  return query select a.seconds, a.paid, amt;
end; $$;
grant execute on function public.activity_heartbeat(integer) to authenticated;

-- 3) Ежедневные задания (приходят в почту): без «напиши N сообщений» — только действия в приложении
create table if not exists public.user_tasks (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null default current_date,
  task_id text not null,
  title text not null,
  target integer not null,
  progress integer not null default 0,
  reward numeric(4, 2) not null,
  claimed boolean not null default false,
  primary key (user_id, day, task_id)
);
alter table public.user_tasks enable row level security;
revoke all on public.user_tasks from anon, authenticated;

create or replace function public._task_catalog()
returns table (id text, title text, target integer) language sql immutable as $$
  select * from (values
    ('publish_post', 'Опубликуйте пост в ленте или у себя в профиле', 1),
    ('set_story', 'Поставьте статус (историю)', 1),
    ('change_theme', 'Смените тему или цвет оформления', 1),
    ('read_threads', 'Откройте и прочитайте 3 треда на форуме или в ленте', 3),
    ('scroll_feed', 'Пролистайте 20 постов ленты', 20),
    ('vote_feed', 'Оцените 5 постов в ленте', 5),
    ('comment_feed', 'Оставьте комментарий под постом в ленте', 1),
    ('visit_market', 'Загляните на торговую площадку', 1)
  ) t(id, title, target)
$$;

create or replace function public.my_daily_tasks()
returns table (task_id text, title text, target integer, progress integer, reward numeric, claimed boolean)
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); n integer;
begin
  if me is null or not public.can_use_app(me) then raise exception 'Нужно войти'; end if;
  select count(*) into n from public.user_tasks where user_id = me and day = current_date;
  if n = 0 then
    insert into public.user_tasks (user_id, day, task_id, title, target, reward)
    select me, current_date, c.id, c.title, c.target,
           (0.31 + (abs(hashtext(me::text || current_date::text || c.id)) % 42) / 100.0)::numeric(4, 2)
    from public._task_catalog() c
    order by md5(me::text || current_date::text || c.id) limit 3;
    insert into public.notifications (user_id, kind, body)
    values (me, 'task', 'Новые задания дня: выполните и заберите Soult в разделе «Задания» этого письма.');
  end if;
  return query select t.task_id, t.title, t.target, t.progress, t.reward, t.claimed
    from public.user_tasks t where t.user_id = me and t.day = current_date order by t.task_id;
end; $$;
grant execute on function public.my_daily_tasks() to authenticated;

create or replace function public._task_inc(p_user uuid, p_task text, p_inc integer)
returns void language sql security definer set search_path = public as $$
  update public.user_tasks set progress = least(target, progress + greatest(least(p_inc, 25), 0))
  where user_id = p_user and day = current_date and task_id = p_task and not claimed
$$;
revoke execute on function public._task_inc(uuid, text, integer) from public, anon, authenticated;

create or replace function public.task_progress(p_task text, p_inc integer default 1)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  -- задания, которые считает сама база (пост, статус, оценка, комментарий), с клиента не принимаются
  if p_task in ('publish_post', 'set_story', 'vote_feed', 'comment_feed') then return; end if;
  perform public._task_inc(auth.uid(), p_task, p_inc);
end; $$;
grant execute on function public.task_progress(text, integer) to authenticated;

create or replace function public.claim_task(p_task text)
returns numeric language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); t public.user_tasks;
begin
  select * into t from public.user_tasks where user_id = me and day = current_date and task_id = p_task for update;
  if not found then raise exception 'Задание не найдено'; end if;
  if t.claimed then raise exception 'Награда уже получена'; end if;
  if t.progress < t.target then raise exception 'Задание ещё не выполнено'; end if;
  update public.user_tasks set claimed = true where user_id = me and day = current_date and task_id = p_task;
  perform public._credit_frac(me, t.reward, 'task', t.title);
  return t.reward;
end; $$;
grant execute on function public.claim_task(text) to authenticated;

create or replace function public._trg_task_story() returns trigger language plpgsql security definer set search_path = public as $$
begin perform public._task_inc(new.user_id, 'set_story', 1); return new; end; $$;
drop trigger if exists task_on_story on public.stories;
create trigger task_on_story after insert on public.stories for each row execute procedure public._trg_task_story();

-- 4) Лента: посты людей и сообществ (каналы и группы), ветки комментариев как на Reddit
create table if not exists public.feed_posts (
  id uuid primary key default gen_random_uuid(),
  num bigint generated by default as identity,
  author_id uuid not null references public.profiles (id) on delete cascade,
  chat_id uuid references public.chats (id) on delete set null,
  kind text not null default 'post' check (kind in ('post', 'thread')),
  title text check (title is null or char_length(title) <= 140),
  body text check (body is null or char_length(body) <= 8000),
  attachments jsonb not null default '[]'::jsonb,
  score integer not null default 0,
  comment_count integer not null default 0,
  removed boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index if not exists feed_posts_num_key on public.feed_posts (num);
create index if not exists feed_posts_new_idx on public.feed_posts (created_at desc);
create index if not exists feed_posts_chat_idx on public.feed_posts (chat_id, created_at desc);
create table if not exists public.feed_votes (
  post_id uuid not null references public.feed_posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  value smallint not null check (value in (-1, 1)),
  primary key (post_id, user_id)
);
create table if not exists public.feed_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.feed_posts (id) on delete cascade,
  parent_id uuid references public.feed_comments (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text check (body is null or char_length(body) <= 4000),
  attachments jsonb not null default '[]'::jsonb,
  score integer not null default 0,
  removed boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists feed_comments_post_idx on public.feed_comments (post_id, created_at);
create table if not exists public.feed_comment_votes (
  comment_id uuid not null references public.feed_comments (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  value smallint not null check (value in (-1, 1)),
  primary key (comment_id, user_id)
);
alter table public.chats add column if not exists feed_rating integer not null default 0;
alter table public.feed_posts enable row level security;
alter table public.feed_votes enable row level security;
alter table public.feed_comments enable row level security;
alter table public.feed_comment_votes enable row level security;
revoke all on public.feed_posts, public.feed_votes, public.feed_comments, public.feed_comment_votes from anon, authenticated;

create or replace function public._feed_mod(p_chat uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or public.is_staff()
    or (p_chat is not null and public.role_rank(coalesce(public.chat_role(p_chat, auth.uid()), '')) >= 2)
$$;
revoke execute on function public._feed_mod(uuid) from public, anon, authenticated;

create or replace function public.feed_publish(p_title text, p_body text, p_att jsonb, p_chat uuid default null, p_kind text default 'post')
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); pid uuid; ctype text;
begin
  if me is null or not public.can_use_app(me) then raise exception 'Нужно войти'; end if;
  if coalesce(trim(p_title), '') = '' and coalesce(trim(p_body), '') = '' and jsonb_array_length(coalesce(p_att, '[]'::jsonb)) = 0 then raise exception 'Пустой пост'; end if;
  if p_chat is not null then
    select type into ctype from public.chats where id = p_chat;
    if ctype not in ('group', 'channel') then raise exception 'Публиковать можно от имени канала или группы'; end if;
    if public.role_rank(coalesce(public.chat_role(p_chat, me), '')) < 2 then raise exception 'Публиковать от имени сообщества могут модераторы и админы'; end if;
  end if;
  insert into public.feed_posts (author_id, chat_id, kind, title, body, attachments)
  values (me, p_chat, case when p_kind = 'thread' then 'thread' else 'post' end, nullif(trim(coalesce(p_title, '')), ''), nullif(trim(coalesce(p_body, '')), ''), public._forum_clean_att(p_att))
  returning id into pid;
  perform public._task_inc(me, 'publish_post', 1);
  return pid;
end; $$;
grant execute on function public.feed_publish(text, text, jsonb, uuid, text) to authenticated;

create or replace function public.feed_list(p_sort text default 'hot', p_limit integer default 20, p_offset integer default 0, p_chat uuid default null, p_author uuid default null)
returns table (id uuid, num bigint, author_id uuid, author text, author_name text, author_avatar text, author_verified boolean, chat_id uuid, community text, community_avatar text,
               kind text, title text, body text, attachments jsonb, score integer, comment_count integer, my_vote integer, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select fp.id, fp.num, fp.author_id, p.username, trim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')), p.avatar_url, coalesce(p.is_verified, false),
         fp.chat_id, c.title, c.avatar_url, fp.kind, fp.title, fp.body, fp.attachments, fp.score, fp.comment_count,
         coalesce((select v.value::integer from public.feed_votes v where v.post_id = fp.id and v.user_id = auth.uid()), 0), fp.created_at
  from public.feed_posts fp
  join public.profiles p on p.id = fp.author_id
  left join public.chats c on c.id = fp.chat_id
  where auth.uid() is not null and public.can_use_app(auth.uid()) and not fp.removed
    and (p_chat is null or fp.chat_id = p_chat) and (p_author is null or fp.author_id = p_author)
  order by case when p_sort = 'top' then fp.score::double precision
                when p_sort = 'new' then extract(epoch from fp.created_at)
                else (fp.score + 2)::double precision / power(extract(epoch from (now() - fp.created_at)) / 3600.0 + 2, 1.4) end desc,
           fp.created_at desc
  limit least(greatest(p_limit, 1), 50) offset greatest(p_offset, 0)
$$;
grant execute on function public.feed_list(text, integer, integer, uuid, uuid) to authenticated;

-- Оценка: только у людей с открытым профилем. Лайк приносит рейтинг автору, создателю сообщества, его модераторам и самому сообществу.
create or replace function public.feed_vote(p_post uuid, p_value integer)
returns integer language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); fp public.feed_posts; old_v integer; new_v integer := greatest(-1, least(1, coalesce(p_value, 0))); d integer; r record;
begin
  if me is null or not public.can_use_app(me) then raise exception 'Нужно войти'; end if;
  if coalesce((select profile_visibility from public.profiles where id = me), 'nobody') <> 'all' then
    raise exception 'Оценивать посты могут только люди с открытым профилем (Настройки → Приватность)';
  end if;
  select * into fp from public.feed_posts where id = p_post and not removed;
  if not found then raise exception 'Пост не найден'; end if;
  if fp.author_id = me then raise exception 'Свой пост оценивать нельзя'; end if;
  select value into old_v from public.feed_votes where post_id = p_post and user_id = me;
  old_v := coalesce(old_v, 0);
  d := new_v - old_v;
  if d = 0 then return fp.score; end if;
  if new_v = 0 then delete from public.feed_votes where post_id = p_post and user_id = me;
  else insert into public.feed_votes (post_id, user_id, value) values (p_post, me, new_v) on conflict (post_id, user_id) do update set value = excluded.value; end if;
  update public.feed_posts set score = score + d where id = p_post returning * into fp;
  -- рейтинг: автору +10 за лайк и −12 за дизлайк, сообществу и его команде — ±3 (создателю) и ±1 (модераторам), сообществу ±1
  update public.profiles set rating_bonus = rating_bonus + ((case new_v when 1 then 10 when -1 then -12 else 0 end) - (case old_v when 1 then 10 when -1 then -12 else 0 end))
    where id = fp.author_id;
  if fp.chat_id is not null then
    update public.chats set feed_rating = feed_rating + d where id = fp.chat_id;
    for r in select user_id, role from public.chat_participants where chat_id = fp.chat_id and role in ('owner', 'admin', 'moderator') and user_id <> fp.author_id loop
      update public.profiles set rating_bonus = rating_bonus + d * (case r.role when 'owner' then 3 else 1 end) where id = r.user_id;
    end loop;
  end if;
  perform public._task_inc(me, 'vote_feed', 1);
  return fp.score;
end; $$;
grant execute on function public.feed_vote(uuid, integer) to authenticated;

create or replace function public.feed_comments_list(p_post uuid)
returns table (id uuid, parent_id uuid, author_id uuid, author text, author_name text, author_avatar text, body text, attachments jsonb, score integer, my_vote integer, removed boolean, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.id, c.parent_id, c.author_id, p.username, trim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')), p.avatar_url,
         case when c.removed then null else c.body end, case when c.removed then '[]'::jsonb else c.attachments end, c.score,
         coalesce((select v.value::integer from public.feed_comment_votes v where v.comment_id = c.id and v.user_id = auth.uid()), 0), c.removed, c.created_at
  from public.feed_comments c join public.profiles p on p.id = c.author_id
  where c.post_id = p_post and auth.uid() is not null and public.can_use_app(auth.uid())
  order by c.created_at
$$;
grant execute on function public.feed_comments_list(uuid) to authenticated;

create or replace function public.feed_comment_add(p_post uuid, p_parent uuid, p_body text, p_att jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); cid uuid; att jsonb := public._forum_clean_att(p_att);
begin
  if me is null or not public.can_use_app(me) then raise exception 'Нужно войти'; end if;
  if not exists (select 1 from public.feed_posts where id = p_post and not removed) then raise exception 'Пост не найден'; end if;
  if p_parent is not null and not exists (select 1 from public.feed_comments where id = p_parent and post_id = p_post) then raise exception 'Комментарий не найден'; end if;
  if coalesce(trim(p_body), '') = '' and jsonb_array_length(att) = 0 then raise exception 'Пустой комментарий'; end if;
  insert into public.feed_comments (post_id, parent_id, author_id, body, attachments)
  values (p_post, p_parent, me, nullif(trim(coalesce(p_body, '')), ''), att) returning id into cid;
  update public.feed_posts set comment_count = comment_count + 1 where id = p_post;
  perform public._task_inc(me, 'comment_feed', 1);
  return cid;
end; $$;
grant execute on function public.feed_comment_add(uuid, uuid, text, jsonb) to authenticated;

create or replace function public.feed_comment_vote(p_comment uuid, p_value integer)
returns integer language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); c public.feed_comments; old_v integer; new_v integer := greatest(-1, least(1, coalesce(p_value, 0)));
begin
  if me is null or not public.can_use_app(me) then raise exception 'Нужно войти'; end if;
  if coalesce((select profile_visibility from public.profiles where id = me), 'nobody') <> 'all' then
    raise exception 'Оценивать могут только люди с открытым профилем (Настройки → Приватность)';
  end if;
  select * into c from public.feed_comments where id = p_comment;
  if not found then raise exception 'Комментарий не найден'; end if;
  if c.author_id = me then raise exception 'Свой комментарий оценивать нельзя'; end if;
  select value into old_v from public.feed_comment_votes where comment_id = p_comment and user_id = me;
  old_v := coalesce(old_v, 0);
  if new_v = old_v then return c.score; end if;
  if new_v = 0 then delete from public.feed_comment_votes where comment_id = p_comment and user_id = me;
  else insert into public.feed_comment_votes (comment_id, user_id, value) values (p_comment, me, new_v) on conflict (comment_id, user_id) do update set value = excluded.value; end if;
  update public.feed_comments set score = score + (new_v - old_v) where id = p_comment returning * into c;
  return c.score;
end; $$;
grant execute on function public.feed_comment_vote(uuid, integer) to authenticated;

create or replace function public.feed_delete(p_kind text, p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); owner uuid; cid uuid;
begin
  if p_kind = 'post' then select author_id, chat_id into owner, cid from public.feed_posts where id = p_id;
  elsif p_kind = 'comment' then
    select c.author_id, fp.chat_id into owner, cid from public.feed_comments c join public.feed_posts fp on fp.id = c.post_id where c.id = p_id;
  else raise exception 'Неверный тип'; end if;
  if owner is null then raise exception 'Не найдено'; end if;
  if owner <> me and not public._feed_mod(cid) then raise exception 'Недостаточно прав'; end if;
  if p_kind = 'post' then update public.feed_posts set removed = true, title = null, body = null, attachments = '[]'::jsonb where id = p_id;
  else update public.feed_comments set removed = true, body = null, attachments = '[]'::jsonb where id = p_id; end if;
  if owner <> me then perform public.log_admin_action(me, 'forum_delete', owner, 'feed ' || p_kind); end if;
end; $$;
grant execute on function public.feed_delete(text, uuid) to authenticated;

-- Сообщества: каналы и группы, где у вас есть право публиковать, и популярные
create or replace function public.feed_communities()
returns table (chat_id uuid, title text, avatar_url text, type text, feed_rating integer, can_publish boolean, members bigint)
language sql stable security definer set search_path = public as $$
  select c.id, c.title, c.avatar_url, c.type, c.feed_rating,
         public.role_rank(coalesce(public.chat_role(c.id, auth.uid()), '')) >= 2,
         (select count(*) from public.chat_participants cp where cp.chat_id = c.id)
  from public.chats c
  where c.type in ('group', 'channel') and auth.uid() is not null and public.can_use_app(auth.uid())
    and (exists (select 1 from public.feed_posts fp where fp.chat_id = c.id) or public.role_rank(coalesce(public.chat_role(c.id, auth.uid()), '')) >= 2)
  order by c.feed_rating desc, 7 desc limit 60
$$;
grant execute on function public.feed_communities() to authenticated;

-- 5) Темы оформления как предметы: владелец (не продавший) применяет их в настройках
alter table public.items add column if not exists theme_key text check (theme_key is null or theme_key in ('coder', 'kawaii', 'military', 'pda', 'pro'));
alter table public.items add column if not exists theme_spec jsonb;

create or replace function public.admin_set_item_theme(p_item uuid, p_key text, p_spec jsonb default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_treasury() then raise exception 'Недостаточно прав'; end if;
  update public.items set theme_key = nullif(p_key, ''), theme_spec = p_spec where id = p_item;
end; $$;
grant execute on function public.admin_set_item_theme(uuid, text, jsonb) to authenticated;

create or replace function public.my_theme_items()
returns table (copy_id uuid, item_id uuid, name text, image_url text, theme_key text, theme_spec jsonb)
language sql stable security definer set search_path = public as $$
  select ic.id, i.id, i.name, i.image_url, i.theme_key, i.theme_spec
  from public.item_copies ic join public.items i on i.id = ic.item_id
  where ic.owner_id = auth.uid() and i.theme_key is not null
    and not exists (select 1 from public.market_listings ml where ml.copy_id = ic.id)
$$;
grant execute on function public.my_theme_items() to authenticated;

-- Findly Pro Thema: свою тему можно выложить на площадку (до 3 тем на человека, тираж 1–20)
create or replace function public.publish_pro_theme(p_name text, p_spec jsonb, p_image text, p_edition integer, p_price bigint)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); iid uuid; i integer; cid uuid;
begin
  if me is null or not public.can_use_app(me) then raise exception 'Нужно войти'; end if;
  if p_edition < 1 or p_edition > 20 then raise exception 'Тираж от 1 до 20'; end if;
  if p_price < 1 then raise exception 'Укажите цену'; end if;
  if jsonb_typeof(p_spec) <> 'object' or length(p_spec::text) > 60000 then raise exception 'Неверное описание темы'; end if;
  if (select count(*) from public.items where created_by = me and theme_key = 'pro') >= 3 then raise exception 'Можно выложить не более 3 своих тем'; end if;
  insert into public.items (name, image_url, rarity, edition_size, minted, created_by, theme_key, theme_spec)
  values (left(trim(p_name), 60), p_image, 'rare', p_edition, p_edition, me, 'pro', p_spec) returning id into iid;
  for i in 1..p_edition loop
    insert into public.item_copies (item_id, serial, owner_id) values (iid, i, me) returning id into cid;
    insert into public.market_listings (copy_id, seller_id, price) values (cid, me, p_price);
  end loop;
  return iid;
end; $$;
grant execute on function public.publish_pro_theme(text, jsonb, text, integer, bigint) to authenticated;

notify pgrst, 'reload schema';
