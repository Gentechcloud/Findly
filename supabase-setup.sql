-- ============================================================
-- Findly — Этап 2: таблица профилей + вход по логину или почте
-- Вставьте этот файл целиком в Supabase → SQL Editor → Run
-- ============================================================

-- 1. Таблица профилей пользователей.
--    Отдельно от встроенной таблицы auth.users (там email/пароль),
--    здесь храним публичные данные: ник, имя, фамилию, аватар, "о себе".
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text unique not null check (username ~ '^[a-zA-Z0-9_]{3,20}$'),
  first_name text,
  last_name text,
  bio text,
  avatar_url text,
  onboarding_completed boolean not null default false,
  created_at timestamptz not null default now()
);

-- 2. Включаем защиту на уровне строк (Row Level Security) —
--    без неё любой человек с ключом мог бы читать/менять чужие данные.
alter table public.profiles enable row level security;

drop policy if exists "Профили видны всем" on public.profiles;
create policy "Профили видны всем"
  on public.profiles for select
  using (true);

drop policy if exists "Можно менять только свой профиль" on public.profiles;
create policy "Можно менять только свой профиль"
  on public.profiles for update
  using (auth.uid() = id);

drop policy if exists "Профиль создаётся автоматически" on public.profiles;
create policy "Профиль создаётся автоматически"
  on public.profiles for insert
  with check (auth.uid() = id);

-- 3. Функция + триггер: при регистрации нового пользователя
--    (запись в auth.users) автоматически создаём для него строку в profiles,
--    забирая username из данных, переданных при регистрации.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, username)
  values (new.id, new.raw_user_meta_data ->> 'username');
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 4. Вход по логину (нику), а не только по почте.
--    Supabase Auth умеет входить только по email, поэтому эта функция
--    по нику находит привязанную почту — только если ник существует,
--    саму почту наружу не показываем нигде, кроме как для входа.
create or replace function public.email_for_username(lookup_username text)
returns text
language sql
security definer set search_path = public
as $$
  select u.email
  from auth.users u
  join public.profiles p on p.id = u.id
  where p.username = lookup_username
  limit 1;
$$;

grant execute on function public.email_for_username(text) to anon, authenticated;

-- ============================================================
-- Этап 3: хранилище аватарок
-- ============================================================

-- Бакет (папка) для аватарок, публично читаемый (чтобы фото открывались
-- в чате у всех), но загружать в него может только сам пользователь.
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

drop policy if exists "Аватарки видны всем" on storage.objects;
create policy "Аватарки видны всем"
  on storage.objects for select
  using (bucket_id = 'avatars');

drop policy if exists "Можно загружать только в свою папку" on storage.objects;
create policy "Можно загружать только в свою папку"
  on storage.objects for insert
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Можно обновлять только свои файлы" on storage.objects;
create policy "Можно обновлять только свои файлы"
  on storage.objects for update
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- ============================================================
-- Этап 4: чаты, сообщения, Findline
-- ============================================================

create table if not exists public.chats (
  id uuid primary key default gen_random_uuid(),
  type text not null default 'direct' check (type in ('direct','group','channel')),
  title text,
  avatar_url text,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);

create table if not exists public.chat_participants (
  chat_id uuid references public.chats (id) on delete cascade,
  user_id uuid references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (chat_id, user_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid references public.chats (id) on delete cascade,
  sender_id uuid references auth.users (id),
  content text not null,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_for_everyone boolean not null default false
);

alter table public.chats enable row level security;
alter table public.chat_participants enable row level security;
alter table public.messages enable row level security;

-- chats: видны только участникам
drop policy if exists "Участники видят свои чаты" on public.chats;
create policy "Участники видят свои чаты" on public.chats for select
  using (exists (select 1 from public.chat_participants cp where cp.chat_id = chats.id and cp.user_id = auth.uid()));

drop policy if exists "Любой залогиненный может создать чат" on public.chats;
create policy "Любой залогиненный может создать чат" on public.chats for insert
  with check (auth.uid() = created_by);

-- chat_participants: видны только участникам того же чата
drop policy if exists "Видны участники своих чатов" on public.chat_participants;
create policy "Видны участники своих чатов" on public.chat_participants for select
  using (exists (select 1 from public.chat_participants cp2 where cp2.chat_id = chat_participants.chat_id and cp2.user_id = auth.uid()));

drop policy if exists "Можно добавлять себя или создателю — участников" on public.chat_participants;
create policy "Можно добавлять себя или создателю — участников" on public.chat_participants for insert
  with check (
    user_id = auth.uid()
    or exists (select 1 from public.chats c where c.id = chat_id and c.created_by = auth.uid())
  );

-- messages: видны только участникам чата
drop policy if exists "Сообщения видны участникам чата" on public.messages;
create policy "Сообщения видны участникам чата" on public.messages for select
  using (exists (select 1 from public.chat_participants cp where cp.chat_id = messages.chat_id and cp.user_id = auth.uid()));

drop policy if exists "Отправлять может только участник" on public.messages;
create policy "Отправлять может только участник" on public.messages for insert
  with check (
    sender_id = auth.uid()
    and exists (select 1 from public.chat_participants cp where cp.chat_id = messages.chat_id and cp.user_id = auth.uid())
  );

drop policy if exists "Редактировать/удалять может только автор" on public.messages;
create policy "Редактировать/удалять может только автор" on public.messages for update
  using (sender_id = auth.uid());

-- Функция: найти существующий личный чат с пользователем по нику,
-- или создать новый, если его ещё нет. Возвращает id чата.
create or replace function public.start_direct_chat(other_username text)
returns uuid
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  other uuid;
  existing uuid;
  new_chat uuid;
begin
  select id into other from public.profiles where username = other_username;
  if other is null then
    raise exception 'Пользователь не найден';
  end if;
  if other = me then
    raise exception 'Нельзя создать чат с самим собой';
  end if;

  select cp1.chat_id into existing
  from public.chat_participants cp1
  join public.chat_participants cp2 on cp1.chat_id = cp2.chat_id
  join public.chats c on c.id = cp1.chat_id
  where cp1.user_id = me and cp2.user_id = other and c.type = 'direct'
  limit 1;

  if existing is not null then
    return existing;
  end if;

  insert into public.chats (type, created_by) values ('direct', me) returning id into new_chat;
  insert into public.chat_participants (chat_id, user_id) values (new_chat, me), (new_chat, other);
  return new_chat;
end;
$$;

grant execute on function public.start_direct_chat(text) to authenticated;

-- Включаем realtime (мгновенную доставку) для сообщений.
-- Обёрнуто проверкой, чтобы скрипт можно было безопасно запускать повторно.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;
end $$;

-- ============================================================
-- Этап 5: голосовые/фото/видео/файлы, ответы, редактирование, удаление
-- ============================================================

alter table public.messages add column if not exists message_type text not null default 'text'
  check (message_type in ('text','voice','image','video','file'));
alter table public.messages add column if not exists attachment_url text;
alter table public.messages add column if not exists attachment_name text;
alter table public.messages add column if not exists attachment_size bigint;
alter table public.messages add column if not exists duration_seconds integer;
alter table public.messages add column if not exists waveform_levels jsonb;
alter table public.messages add column if not exists reply_to_id uuid references public.messages (id);

-- "Удалить только у себя" — не трогает саму запись, просто прячет её
-- для конкретного пользователя.
create table if not exists public.message_hidden (
  message_id uuid references public.messages (id) on delete cascade,
  user_id uuid references auth.users (id) on delete cascade,
  hidden_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
alter table public.message_hidden enable row level security;

drop policy if exists "Каждый видит только свои скрытые сообщения" on public.message_hidden;
create policy "Каждый видит только свои скрытые сообщения" on public.message_hidden for select
  using (user_id = auth.uid());

drop policy if exists "Каждый может скрыть сообщение только себе" on public.message_hidden;
create policy "Каждый может скрыть сообщение только себе" on public.message_hidden for insert
  with check (user_id = auth.uid());

-- Хранилище для голосовых/фото/видео/файлов (до ~50 МБ на бесплатном тарифе —
-- можно увеличить в Project Settings → Storage, когда купите платный план).
insert into storage.buckets (id, name, public, file_size_limit)
values ('attachments', 'attachments', true, 52428800)
on conflict (id) do nothing;

drop policy if exists "Вложения видны всем" on storage.objects;
create policy "Вложения видны всем" on storage.objects for select
  using (bucket_id = 'attachments');

drop policy if exists "Загружать вложения может только сам пользователь" on storage.objects;
create policy "Загружать вложения может только сам пользователь" on storage.objects for insert
  with check (bucket_id = 'attachments' and (storage.foldername(name))[1] = auth.uid()::text);

-- Realtime должен видеть и изменения (редактирование/удаление), не только новые сообщения.
alter table public.messages replica identity full;

-- ============================================================
-- Этап 7: система друзей + Mail (центр уведомлений)
-- ============================================================

create table if not exists public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  from_user uuid references auth.users (id) on delete cascade,
  to_user uuid references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  seen_by_recipient boolean not null default false,
  seen_by_sender boolean not null default false,
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  unique (from_user, to_user)
);

alter table public.friend_requests enable row level security;

drop policy if exists "Видны только свои заявки" on public.friend_requests;
create policy "Видны только свои заявки" on public.friend_requests for select
  using (auth.uid() = from_user or auth.uid() = to_user);

drop policy if exists "Можно отправлять заявки от своего имени" on public.friend_requests;
create policy "Можно отправлять заявки от своего имени" on public.friend_requests for insert
  with check (auth.uid() = from_user);

drop policy if exists "Можно менять только свои заявки" on public.friend_requests;
create policy "Можно менять только свои заявки" on public.friend_requests for update
  using (auth.uid() = from_user or auth.uid() = to_user);

-- Отправить заявку в друзья по нику
create or replace function public.send_friend_request(target_username text)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  target uuid;
  reverse_status text;
begin
  select id into target from public.profiles where username = target_username;
  if target is null then raise exception 'Пользователь не найден'; end if;
  if target = me then raise exception 'Нельзя добавить себя в друзья'; end if;

  select status into reverse_status from public.friend_requests where from_user = target and to_user = me;
  if reverse_status = 'pending' then
    update public.friend_requests set status = 'accepted', responded_at = now(), seen_by_sender = false
      where from_user = target and to_user = me;
    return;
  end if;
  if reverse_status = 'accepted' then
    raise exception 'Вы уже друзья';
  end if;

  insert into public.friend_requests (from_user, to_user) values (me, target)
  on conflict (from_user, to_user) do update set status = 'pending', created_at = now(), responded_at = null, seen_by_recipient = false
    where public.friend_requests.status = 'declined';
end;
$$;
grant execute on function public.send_friend_request(text) to authenticated;

-- Принять/отклонить заявку
create or replace function public.respond_friend_request(request_id uuid, accept boolean)
returns void
language plpgsql
security definer set search_path = public
as $$
begin
  update public.friend_requests
  set status = case when accept then 'accepted' else 'declined' end,
      responded_at = now(), seen_by_sender = false
  where id = request_id and to_user = auth.uid();
end;
$$;
grant execute on function public.respond_friend_request(uuid, boolean) to authenticated;

-- Статус отношений с пользователем: 'none' | 'pending_outgoing' | 'pending_incoming' | 'friends'
create or replace function public.relationship_status(other_username text)
returns text
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  other uuid;
  r record;
begin
  select id into other from public.profiles where username = other_username;
  if other is null then return 'not_found'; end if;
  if other = me then return 'self'; end if;

  select * into r from public.friend_requests
    where (from_user = me and to_user = other) or (from_user = other and to_user = me)
    limit 1;

  if r is null then return 'none'; end if;
  if r.status = 'accepted' then return 'friends'; end if;
  if r.status = 'declined' then return 'none'; end if;
  if r.from_user = me then return 'pending_outgoing'; end if;
  return 'pending_incoming';
end;
$$;
grant execute on function public.relationship_status(text) to authenticated;

-- Теперь чат можно начать только с другом
create or replace function public.start_direct_chat(other_username text)
returns uuid
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  other uuid;
  existing uuid;
  new_chat uuid;
  are_friends boolean;
begin
  select id into other from public.profiles where username = other_username;
  if other is null then raise exception 'Пользователь не найден'; end if;
  if other = me then raise exception 'Нельзя создать чат с самим собой'; end if;

  select exists(
    select 1 from public.friend_requests
    where status = 'accepted' and ((from_user = me and to_user = other) or (from_user = other and to_user = me))
  ) into are_friends;
  if not are_friends then
    raise exception 'Сначала добавьте пользователя в друзья';
  end if;

  select cp1.chat_id into existing
  from public.chat_participants cp1
  join public.chat_participants cp2 on cp1.chat_id = cp2.chat_id
  join public.chats c on c.id = cp1.chat_id
  where cp1.user_id = me and cp2.user_id = other and c.type = 'direct'
  limit 1;

  if existing is not null then return existing; end if;

  insert into public.chats (type, created_by) values ('direct', me) returning id into new_chat;
  insert into public.chat_participants (chat_id, user_id) values (new_chat, me), (new_chat, other);
  return new_chat;
end;
$$;

-- ============================================================
-- Этап 6а: группы (создание, участники, роли — база)
-- ============================================================

alter table public.chats add column if not exists slow_mode_seconds integer not null default 0;
alter table public.chat_participants add column if not exists role text not null default 'member'
  check (role in ('owner','admin','moderator','member'));
alter table public.chat_participants add column if not exists muted_until timestamptz;

-- Создать группу: я становлюсь владельцем, добавляю участников только из друзей
create or replace function public.create_group(group_title text, group_avatar_url text, member_usernames text[])
returns uuid
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  new_chat uuid;
  uname text;
  target uuid;
  is_friend boolean;
begin
  if group_title is null or length(trim(group_title)) = 0 then
    raise exception 'Укажите название группы';
  end if;

  insert into public.chats (type, title, avatar_url, created_by) values ('group', group_title, group_avatar_url, me)
    returning id into new_chat;
  insert into public.chat_participants (chat_id, user_id, role) values (new_chat, me, 'owner');

  if member_usernames is not null then
    foreach uname in array member_usernames loop
      select id into target from public.profiles where username = uname;
      if target is not null and target <> me then
        select exists(
          select 1 from public.friend_requests
          where status = 'accepted' and ((from_user = me and to_user = target) or (from_user = target and to_user = me))
        ) into is_friend;
        if is_friend then
          insert into public.chat_participants (chat_id, user_id, role) values (new_chat, target, 'member')
            on conflict (chat_id, user_id) do nothing;
        end if;
      end if;
    end loop;
  end if;

  return new_chat;
end;
$$;
grant execute on function public.create_group(text, text, text[]) to authenticated;

-- ============================================================
-- ФИКС: связи должны указывать на profiles, а не на auth.users,
-- иначе Supabase не может автоматически "подтягивать" профиль
-- одним запросом (из-за этого Mail/список друзей были пустыми).
-- ============================================================

alter table public.chat_participants drop constraint if exists chat_participants_user_id_fkey;
alter table public.chat_participants add constraint chat_participants_user_id_fkey
  foreign key (user_id) references public.profiles (id) on delete cascade;

alter table public.messages drop constraint if exists messages_sender_id_fkey;
alter table public.messages add constraint messages_sender_id_fkey
  foreign key (sender_id) references public.profiles (id);

alter table public.chats drop constraint if exists chats_created_by_fkey;
alter table public.chats add constraint chats_created_by_fkey
  foreign key (created_by) references public.profiles (id);

alter table public.friend_requests drop constraint if exists friend_requests_from_user_fkey;
alter table public.friend_requests add constraint friend_requests_from_user_fkey
  foreign key (from_user) references public.profiles (id) on delete cascade;

alter table public.friend_requests drop constraint if exists friend_requests_to_user_fkey;
alter table public.friend_requests add constraint friend_requests_to_user_fkey
  foreign key (to_user) references public.profiles (id) on delete cascade;

alter table public.message_hidden drop constraint if exists message_hidden_user_id_fkey;
alter table public.message_hidden add constraint message_hidden_user_id_fkey
  foreign key (user_id) references public.profiles (id) on delete cascade;

-- Просим Supabase немедленно обновить "карту связей" (обычно происходит
-- само за несколько секунд, эта команда просто ускоряет процесс).
notify pgrst, 'reload schema';

-- ============================================================
-- Этап 8: настройки — безопасность чата, приватность, блокировки
-- ============================================================

alter table public.profiles add column if not exists restrict_voice boolean not null default false;
alter table public.profiles add column if not exists restrict_media boolean not null default false;
alter table public.profiles add column if not exists avatar_visibility text not null default 'all'
  check (avatar_visibility in ('all','friends','none'));
alter table public.profiles add column if not exists profile_visibility text not null default 'all'
  check (profile_visibility in ('all','friends'));

create table if not exists public.blocked_users (
  blocker_id uuid references public.profiles (id) on delete cascade,
  blocked_id uuid references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id)
);
alter table public.blocked_users enable row level security;

drop policy if exists "Вижу блокировки, где я участник" on public.blocked_users;
create policy "Вижу блокировки, где я участник" on public.blocked_users for select
  using (auth.uid() = blocker_id or auth.uid() = blocked_id);

drop policy if exists "Блокировать могу только от своего имени" on public.blocked_users;
create policy "Блокировать могу только от своего имени" on public.blocked_users for insert
  with check (auth.uid() = blocker_id);

drop policy if exists "Разблокировать могу только свои блокировки" on public.blocked_users;
create policy "Разблокировать могу только свои блокировки" on public.blocked_users for delete
  using (auth.uid() = blocker_id);

-- Блокировка теперь тоже мешает начать (новый) чат
create or replace function public.start_direct_chat(other_username text)
returns uuid
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  other uuid;
  existing uuid;
  new_chat uuid;
  are_friends boolean;
  is_blocked boolean;
begin
  select id into other from public.profiles where username = other_username;
  if other is null then raise exception 'Пользователь не найден'; end if;
  if other = me then raise exception 'Нельзя создать чат с самим собой'; end if;

  select exists(
    select 1 from public.blocked_users
    where (blocker_id = me and blocked_id = other) or (blocker_id = other and blocked_id = me)
  ) into is_blocked;
  if is_blocked then raise exception 'Переписка недоступна — пользователь заблокирован'; end if;

  select exists(
    select 1 from public.friend_requests
    where status = 'accepted' and ((from_user = me and to_user = other) or (from_user = other and to_user = me))
  ) into are_friends;
  if not are_friends then raise exception 'Сначала добавьте пользователя в друзья'; end if;

  select cp1.chat_id into existing
  from public.chat_participants cp1
  join public.chat_participants cp2 on cp1.chat_id = cp2.chat_id
  join public.chats c on c.id = cp1.chat_id
  where cp1.user_id = me and cp2.user_id = other and c.type = 'direct'
  limit 1;

  if existing is not null then return existing; end if;

  insert into public.chats (type, created_by) values ('direct', me) returning id into new_chat;
  insert into public.chat_participants (chat_id, user_id) values (new_chat, me), (new_chat, other);
  return new_chat;
end;
$$;

-- Смена ника: та же проверка формата, что при регистрации
create or replace function public.change_username(new_username text)
returns void
language plpgsql
security definer set search_path = public
as $$
begin
  if new_username !~ '^[a-zA-Z0-9_]{3,20}$' then
    raise exception 'Ник: 3–20 символов, латиница/цифры/_';
  end if;
  update public.profiles set username = new_username where id = auth.uid();
exception when unique_violation then
  raise exception 'Этот ник уже занят';
end;
$$;
grant execute on function public.change_username(text) to authenticated;

-- ============================================================
-- Этап 7б: общая таблица уведомлений + удаление из друзей
-- ============================================================

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete cascade,
  kind text not null,
  body text not null,
  seen boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.notifications enable row level security;

drop policy if exists "Вижу только свои уведомления" on public.notifications;
create policy "Вижу только свои уведомления" on public.notifications for select
  using (auth.uid() = user_id);

drop policy if exists "Отмечать своё прочитанным может только владелец" on public.notifications;
create policy "Отмечать своё прочитанным может только владелец" on public.notifications for update
  using (auth.uid() = user_id);

-- Прямая вставка из клиента запрещена — уведомления создают только
-- доверенные функции (security definer), например remove_friend ниже.
drop policy if exists "Прямая вставка запрещена" on public.notifications;
create policy "Прямая вставка запрещена" on public.notifications for insert
  with check (false);

create or replace function public.remove_friend(target_username text)
returns void
language plpgsql
security definer set search_path = public
as $$
declare
  me uuid := auth.uid();
  target uuid;
  my_name text;
  target_name text;
begin
  select id, (first_name || ' ' || last_name) into target, target_name from public.profiles where username = target_username;
  if target is null then raise exception 'Пользователь не найден'; end if;

  select (first_name || ' ' || last_name) into my_name from public.profiles where id = me;

  delete from public.friend_requests
  where status = 'accepted' and ((from_user = me and to_user = target) or (from_user = target and to_user = me));

  insert into public.notifications (user_id, kind, body) values
    (me, 'friend_removed', my_name || ' и ' || target_name || ' больше не друзья.'),
    (target, 'friend_removed', coalesce(my_name, 'Пользователь') || ' удалил(а) вас из друзей.');
end;
$$;
grant execute on function public.remove_friend(text) to authenticated;

-- ============================================================
-- ИСПРАВЛЕНИЕ БЕЗОПАСНОСТИ/РЕКУРСИИ + ЭТАП 6б/6в
-- (модерация групп, каналы, приглашения, журнал действий)
-- Скрипт безопасно запускать повторно.
-- ============================================================

-- ---------- 1. Вспомогательные функции (без рекурсии в политиках) ----------
create or replace function public.role_rank(p_role text)
returns integer language sql immutable as $$
  select case p_role when 'owner' then 4 when 'admin' then 3 when 'moderator' then 2 when 'member' then 1 else 0 end
$$;

create or replace function public.chat_role(p_chat uuid, p_user uuid)
returns text language sql stable security definer set search_path = public as $$
  select role from public.chat_participants where chat_id = p_chat and user_id = p_user
$$;

create or replace function public.is_chat_member(p_chat uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.chat_participants where chat_id = p_chat and user_id = auth.uid())
$$;

create or replace function public.is_chat_staff(p_chat uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.chat_participants
                 where chat_id = p_chat and user_id = auth.uid() and role in ('owner','admin','moderator'))
$$;

grant execute on function public.role_rank(text) to authenticated;
grant execute on function public.chat_role(uuid, uuid) to authenticated;
grant execute on function public.is_chat_member(uuid) to authenticated;
grant execute on function public.is_chat_staff(uuid) to authenticated;

-- ---------- 2. Пересоздаём политики chats / chat_participants / messages ----------
-- Старые политики ссылались на chat_participants внутри самой chat_participants —
-- Postgres выдаёт "infinite recursion" на любой запрос. Удаляем ВСЕ политики
-- этих таблиц (включая созданные вручную через панель) и создаём правильные.
do $$
declare r record;
begin
  for r in select policyname, tablename from pg_policies
           where schemaname = 'public' and tablename in ('chats', 'chat_participants', 'messages')
  loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- Создавать чаты и менять состав можно только через функции (security definer) ниже,
-- поэтому INSERT-политик на chats/chat_participants нет вообще.
create policy chats_select on public.chats for select using (public.is_chat_member(id));
create policy participants_select on public.chat_participants for select using (public.is_chat_member(chat_id));
create policy messages_select on public.messages for select using (public.is_chat_member(chat_id));
create policy messages_insert on public.messages for insert
  with check (sender_id = auth.uid() and public.is_chat_member(chat_id));
create policy messages_update_own on public.messages for update
  using (sender_id = auth.uid())
  with check (sender_id = auth.uid() and public.is_chat_member(chat_id));

-- ---------- 3. Новые поля и таблицы ----------
alter table public.chats add column if not exists description text;
alter table public.chats add column if not exists comments_enabled boolean not null default true;

create table if not exists public.chat_bans (
  chat_id uuid references public.chats (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete cascade,
  banned_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (chat_id, user_id)
);

create table if not exists public.chat_audit_log (
  id bigint generated always as identity primary key,
  chat_id uuid references public.chats (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  target_id uuid references public.profiles (id) on delete set null,
  action text not null,
  details text,
  created_at timestamptz not null default now()
);

create table if not exists public.chat_invites (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid references public.chats (id) on delete cascade,
  from_user uuid references public.profiles (id) on delete cascade,
  to_user uuid references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz not null default now(),
  unique (chat_id, to_user)
);

create table if not exists public.post_reactions (
  message_id uuid references public.messages (id) on delete cascade,
  chat_id uuid references public.chats (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete cascade,
  value smallint not null check (value in (1, -1)),
  primary key (message_id, user_id)
);

create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid references public.messages (id) on delete cascade,
  chat_id uuid references public.chats (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete cascade,
  content text not null check (length(trim(content)) > 0),
  created_at timestamptz not null default now()
);

alter table public.chat_bans enable row level security;
alter table public.chat_audit_log enable row level security;
alter table public.chat_invites enable row level security;
alter table public.post_reactions enable row level security;
alter table public.post_comments enable row level security;

drop policy if exists bans_select on public.chat_bans;
create policy bans_select on public.chat_bans for select using (public.is_chat_staff(chat_id));
drop policy if exists audit_select on public.chat_audit_log;
create policy audit_select on public.chat_audit_log for select using (public.is_chat_staff(chat_id));
drop policy if exists invites_select on public.chat_invites;
create policy invites_select on public.chat_invites for select using (auth.uid() = to_user or auth.uid() = from_user);
drop policy if exists reactions_select on public.post_reactions;
create policy reactions_select on public.post_reactions for select using (public.is_chat_member(chat_id));
drop policy if exists comments_select on public.post_comments;
create policy comments_select on public.post_comments for select using (public.is_chat_member(chat_id));

alter table public.post_reactions replica identity full;
alter table public.post_comments replica identity full;

do $$
declare t text;
begin
  foreach t in array array['post_reactions', 'post_comments'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---------- 4. Журнал действий ----------
create or replace function public.log_chat_action(p_chat uuid, p_actor uuid, p_target uuid, p_action text, p_details text default null)
returns void language sql security definer set search_path = public as $$
  insert into public.chat_audit_log (chat_id, actor_id, target_id, action, details)
  values (p_chat, p_actor, p_target, p_action, p_details)
$$;
revoke execute on function public.log_chat_action(uuid, uuid, uuid, text, text) from public, anon, authenticated;

-- ---------- 5. Правила сообщений (мут, медленный режим, каналы, блокировки) ----------
create or replace function public.enforce_message_rules()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  c record;
  p record;
  other uuid;
  other_prof record;
  last_at timestamptz;
  wait_sec integer;
begin
  select type, slow_mode_seconds into c from public.chats where id = new.chat_id;
  select role, muted_until into p from public.chat_participants where chat_id = new.chat_id and user_id = new.sender_id;
  if p is null then raise exception 'Вы не участник этого чата'; end if;

  if c.type = 'direct' then
    select user_id into other from public.chat_participants where chat_id = new.chat_id and user_id <> new.sender_id limit 1;
    if other is not null then
      if exists (select 1 from public.blocked_users b
                 where (b.blocker_id = new.sender_id and b.blocked_id = other)
                    or (b.blocker_id = other and b.blocked_id = new.sender_id)) then
        raise exception 'Переписка недоступна — пользователь заблокирован';
      end if;
      select restrict_voice, restrict_media into other_prof from public.profiles where id = other;
      if new.message_type = 'voice' and other_prof.restrict_voice then
        raise exception 'Собеседник запретил присылать голосовые сообщения';
      end if;
      if new.message_type in ('image', 'video', 'file') and other_prof.restrict_media then
        raise exception 'Собеседник запретил присылать фото, видео и файлы';
      end if;
    end if;
    return new;
  end if;

  if p.muted_until is not null and p.muted_until > now() then
    raise exception 'Вы заглушены — осталось % мин.', ceil(extract(epoch from (p.muted_until - now())) / 60.0)::int;
  end if;

  if c.type = 'channel' and p.role not in ('owner', 'admin') then
    raise exception 'В канале публиковать могут только администраторы';
  end if;

  if c.type = 'group' and c.slow_mode_seconds > 0 and p.role = 'member' then
    select max(created_at) into last_at from public.messages where chat_id = new.chat_id and sender_id = new.sender_id;
    if last_at is not null and last_at + make_interval(secs => c.slow_mode_seconds) > now() then
      wait_sec := ceil(extract(epoch from (last_at + make_interval(secs => c.slow_mode_seconds) - now())))::int;
      raise exception 'Медленный режим: подождите ещё % сек.', wait_sec;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_message_rules on public.messages;
create trigger trg_enforce_message_rules before insert on public.messages
  for each row execute function public.enforce_message_rules();

create or replace function public.guard_message_update()
returns trigger language plpgsql as $$
begin
  new.chat_id := old.chat_id;
  new.sender_id := old.sender_id;
  new.message_type := old.message_type;
  if old.deleted_for_everyone then new.deleted_for_everyone := true; end if;
  return new;
end;
$$;
drop trigger if exists trg_guard_message_update on public.messages;
create trigger trg_guard_message_update before update on public.messages
  for each row execute function public.guard_message_update();

-- ---------- 6. Создание группы / канала ----------
create or replace function public.create_chat(p_kind text, p_title text, p_avatar_url text, p_description text, p_members text[])
returns uuid language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  new_chat uuid;
  uname text;
  target uuid;
  is_friend boolean;
begin
  if p_kind not in ('group', 'channel') then raise exception 'Неизвестный тип чата'; end if;
  if p_title is null or length(trim(p_title)) = 0 then raise exception 'Укажите название'; end if;

  insert into public.chats (type, title, avatar_url, description, created_by)
  values (p_kind, trim(p_title), p_avatar_url, nullif(trim(coalesce(p_description, '')), ''), me)
  returning id into new_chat;
  insert into public.chat_participants (chat_id, user_id, role) values (new_chat, me, 'owner');
  perform public.log_chat_action(new_chat, me, null, 'create', trim(p_title));

  if p_members is not null then
    foreach uname in array p_members loop
      select id into target from public.profiles where username = uname;
      if target is not null and target <> me then
        select exists (select 1 from public.friend_requests
                       where status = 'accepted' and ((from_user = me and to_user = target) or (from_user = target and to_user = me)))
          into is_friend;
        if is_friend then
          insert into public.chat_participants (chat_id, user_id, role) values (new_chat, target, 'member')
            on conflict (chat_id, user_id) do nothing;
          perform public.log_chat_action(new_chat, me, target, 'add', null);
        end if;
      end if;
    end loop;
  end if;
  return new_chat;
end;
$$;

create or replace function public.create_group(group_title text, group_avatar_url text, member_usernames text[])
returns uuid language plpgsql security definer set search_path = public as $$
begin
  return public.create_chat('group', group_title, group_avatar_url, null, member_usernames);
end;
$$;

-- ---------- 7. Участники ----------
drop function if exists public.get_chat_members(uuid);
create or replace function public.get_chat_members(p_chat uuid)
returns table (user_id uuid, username text, first_name text, last_name text, avatar_url text,
               role text, muted_until timestamptz, joined_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_chat_member(p_chat) then raise exception 'Нет доступа'; end if;
  return query
    select cp.user_id, p.username, p.first_name, p.last_name, p.avatar_url, cp.role, cp.muted_until, cp.joined_at
    from public.chat_participants cp
    join public.profiles p on p.id = cp.user_id
    where cp.chat_id = p_chat
    order by public.role_rank(cp.role) desc, cp.joined_at asc;
end;
$$;

create or replace function public.set_member_role(p_chat uuid, p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid(); my_role text; target_role text; c_type text;
begin
  select type into c_type from public.chats where id = p_chat;
  if c_type is null or c_type = 'direct' then raise exception 'Недоступно для этого чата'; end if;
  my_role := public.chat_role(p_chat, me);
  target_role := public.chat_role(p_chat, p_user);
  if my_role is null or target_role is null then raise exception 'Участник не найден'; end if;
  if p_role not in ('admin', 'moderator', 'member') then raise exception 'Недопустимая роль'; end if;
  if p_user = me then raise exception 'Нельзя менять свою роль'; end if;
  if target_role = 'owner' then raise exception 'Нельзя менять роль владельца'; end if;
  if public.role_rank(my_role) < 3 then raise exception 'Недостаточно прав'; end if;
  if my_role = 'admin' and (target_role = 'admin' or p_role = 'admin') then
    raise exception 'Назначать и снимать администраторов может только владелец';
  end if;
  update public.chat_participants set role = p_role where chat_id = p_chat and user_id = p_user;
  perform public.log_chat_action(p_chat, me, p_user, 'role', p_role);
end;
$$;

create or replace function public.mute_member(p_chat uuid, p_user uuid, p_minutes integer)
returns void language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid(); my_role text; target_role text; c_type text;
begin
  select type into c_type from public.chats where id = p_chat;
  if c_type is null or c_type = 'direct' then raise exception 'Недоступно для этого чата'; end if;
  my_role := public.chat_role(p_chat, me);
  target_role := public.chat_role(p_chat, p_user);
  if my_role is null or target_role is null then raise exception 'Участник не найден'; end if;
  if public.role_rank(my_role) < 2 then raise exception 'Недостаточно прав'; end if;
  if public.role_rank(my_role) <= public.role_rank(target_role) then
    raise exception 'Нельзя заглушить участника с равными или большими правами';
  end if;
  if p_minutes is null or p_minutes <= 0 then
    update public.chat_participants set muted_until = null where chat_id = p_chat and user_id = p_user;
    perform public.log_chat_action(p_chat, me, p_user, 'unmute', null);
  else
    update public.chat_participants set muted_until = now() + make_interval(mins => p_minutes)
      where chat_id = p_chat and user_id = p_user;
    perform public.log_chat_action(p_chat, me, p_user, 'mute', p_minutes || ' мин.');
  end if;
end;
$$;

create or replace function public.kick_member(p_chat uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid(); my_role text; target_role text; c_type text;
begin
  select type into c_type from public.chats where id = p_chat;
  if c_type is null or c_type = 'direct' then raise exception 'Недоступно для этого чата'; end if;
  my_role := public.chat_role(p_chat, me);
  target_role := public.chat_role(p_chat, p_user);
  if my_role is null or target_role is null then raise exception 'Участник не найден'; end if;
  if public.role_rank(my_role) < 2 then raise exception 'Недостаточно прав'; end if;
  if public.role_rank(my_role) <= public.role_rank(target_role) then
    raise exception 'Нельзя исключить участника с равными или большими правами';
  end if;
  delete from public.chat_participants where chat_id = p_chat and user_id = p_user;
  perform public.log_chat_action(p_chat, me, p_user, 'kick', null);
end;
$$;

create or replace function public.ban_member(p_chat uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid(); my_role text; target_role text; c_type text;
begin
  select type into c_type from public.chats where id = p_chat;
  if c_type is null or c_type = 'direct' then raise exception 'Недоступно для этого чата'; end if;
  my_role := public.chat_role(p_chat, me);
  target_role := public.chat_role(p_chat, p_user);
  if my_role is null or target_role is null then raise exception 'Участник не найден'; end if;
  if public.role_rank(my_role) < 3 then raise exception 'Банить могут только администраторы'; end if;
  if public.role_rank(my_role) <= public.role_rank(target_role) then
    raise exception 'Нельзя забанить участника с равными или большими правами';
  end if;
  insert into public.chat_bans (chat_id, user_id, banned_by) values (p_chat, p_user, me)
    on conflict (chat_id, user_id) do nothing;
  delete from public.chat_participants where chat_id = p_chat and user_id = p_user;
  perform public.log_chat_action(p_chat, me, p_user, 'ban', null);
end;
$$;

create or replace function public.unban_member(p_chat uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if public.role_rank(public.chat_role(p_chat, me)) < 3 then raise exception 'Недостаточно прав'; end if;
  delete from public.chat_bans where chat_id = p_chat and user_id = p_user;
  perform public.log_chat_action(p_chat, me, p_user, 'unban', null);
end;
$$;

-- ---------- 8. Настройки чата ----------
create or replace function public.update_chat_settings(
  p_chat uuid, p_title text default null, p_description text default null,
  p_slow_mode integer default null, p_comments boolean default null, p_avatar_url text default null)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); c_type text; changes text := '';
begin
  select type into c_type from public.chats where id = p_chat;
  if c_type is null or c_type = 'direct' then raise exception 'Недоступно для этого чата'; end if;
  if public.role_rank(public.chat_role(p_chat, me)) < 3 then raise exception 'Недостаточно прав'; end if;

  if p_title is not null then
    if length(trim(p_title)) = 0 then raise exception 'Название не может быть пустым'; end if;
    update public.chats set title = trim(p_title) where id = p_chat;
    changes := changes || 'название; ';
  end if;
  if p_description is not null then
    update public.chats set description = nullif(trim(p_description), '') where id = p_chat;
    changes := changes || 'описание; ';
  end if;
  if p_slow_mode is not null then
    if p_slow_mode < 0 or p_slow_mode > 86400 then raise exception 'Недопустимое значение медленного режима'; end if;
    update public.chats set slow_mode_seconds = p_slow_mode where id = p_chat;
    changes := changes || 'медленный режим ' || p_slow_mode || ' с; ';
  end if;
  if p_comments is not null then
    update public.chats set comments_enabled = p_comments where id = p_chat;
    changes := changes || 'комментарии ' || case when p_comments then 'вкл' else 'выкл' end || '; ';
  end if;
  if p_avatar_url is not null then
    update public.chats set avatar_url = p_avatar_url where id = p_chat;
    changes := changes || 'аватар; ';
  end if;
  perform public.log_chat_action(p_chat, me, null, 'settings', changes);
end;
$$;

-- ---------- 9. Приглашения ----------
create or replace function public.invite_to_chat(p_chat uuid, p_username text)
returns text language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid(); my_role text; c record; target uuid; is_friend boolean;
begin
  select type, title into c from public.chats where id = p_chat;
  if c.type is null or c.type = 'direct' then raise exception 'Недоступно для этого чата'; end if;
  my_role := public.chat_role(p_chat, me);
  if my_role is null then raise exception 'Вы не участник'; end if;
  if c.type = 'channel' and public.role_rank(my_role) < 3 then
    raise exception 'Приглашать в канал могут только администраторы';
  end if;

  select id into target from public.profiles where username = p_username;
  if target is null then raise exception 'Пользователь не найден'; end if;
  if exists (select 1 from public.blocked_users
             where (blocker_id = me and blocked_id = target) or (blocker_id = target and blocked_id = me)) then
    raise exception 'Пользователь недоступен';
  end if;
  if exists (select 1 from public.chat_bans where chat_id = p_chat and user_id = target) then
    raise exception 'Пользователь заблокирован в этом чате';
  end if;
  if public.chat_role(p_chat, target) is not null then raise exception 'Уже участник'; end if;

  select exists (select 1 from public.friend_requests
                 where status = 'accepted' and ((from_user = me and to_user = target) or (from_user = target and to_user = me)))
    into is_friend;

  if is_friend then
    insert into public.chat_participants (chat_id, user_id, role) values (p_chat, target, 'member');
    perform public.log_chat_action(p_chat, me, target, 'add', null);
    insert into public.notifications (user_id, kind, body)
      values (target, 'chat_added', 'Вас добавили в «' || coalesce(c.title, 'чат') || '».');
    return 'added';
  end if;

  if exists (select 1 from public.chat_invites where chat_id = p_chat and to_user = target and status = 'pending') then
    raise exception 'Приглашение уже отправлено';
  end if;
  insert into public.chat_invites (chat_id, from_user, to_user) values (p_chat, me, target)
    on conflict (chat_id, to_user) do update set status = 'pending', from_user = excluded.from_user, created_at = now();
  perform public.log_chat_action(p_chat, me, target, 'invite', null);
  return 'invited';
end;
$$;

create or replace function public.respond_chat_invite(p_invite uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); inv record;
begin
  select * into inv from public.chat_invites where id = p_invite and to_user = me and status = 'pending';
  if inv is null then raise exception 'Приглашение не найдено'; end if;
  if p_accept then
    if exists (select 1 from public.chat_bans where chat_id = inv.chat_id and user_id = me) then
      raise exception 'Вы заблокированы в этом чате';
    end if;
    insert into public.chat_participants (chat_id, user_id, role) values (inv.chat_id, me, 'member')
      on conflict (chat_id, user_id) do nothing;
    update public.chat_invites set status = 'accepted' where id = p_invite;
    perform public.log_chat_action(inv.chat_id, me, me, 'join', null);
  else
    update public.chat_invites set status = 'declined' where id = p_invite;
  end if;
end;
$$;

-- ---------- 10. Выход, удаление, модераторское удаление сообщений ----------
create or replace function public.leave_chat(p_chat uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); my_role text; c_type text; succ uuid;
begin
  select type into c_type from public.chats where id = p_chat;
  if c_type is null or c_type = 'direct' then raise exception 'Из личного чата выйти нельзя'; end if;
  my_role := public.chat_role(p_chat, me);
  if my_role is null then raise exception 'Вы не участник'; end if;

  if my_role = 'owner' then
    select user_id into succ from public.chat_participants
      where chat_id = p_chat and user_id <> me
      order by public.role_rank(role) desc, joined_at asc limit 1;
    if succ is null then
      delete from public.chats where id = p_chat;
      return;
    end if;
    update public.chat_participants set role = 'owner' where chat_id = p_chat and user_id = succ;
    perform public.log_chat_action(p_chat, me, succ, 'owner_transfer', null);
  end if;
  delete from public.chat_participants where chat_id = p_chat and user_id = me;
  perform public.log_chat_action(p_chat, me, me, 'leave', null);
end;
$$;

create or replace function public.delete_chat(p_chat uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.chat_role(p_chat, auth.uid()) is distinct from 'owner' then raise exception 'Удалить может только владелец'; end if;
  delete from public.chats where id = p_chat and type <> 'direct';
end;
$$;

create or replace function public.moderator_delete_message(p_message uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); m record; my_role text; sender_role text; c_type text;
begin
  select chat_id, sender_id into m from public.messages where id = p_message;
  if m is null then raise exception 'Сообщение не найдено'; end if;
  select type into c_type from public.chats where id = m.chat_id;
  if c_type = 'direct' then raise exception 'Недоступно для личных чатов'; end if;
  my_role := public.chat_role(m.chat_id, me);
  if public.role_rank(my_role) < 2 then raise exception 'Недостаточно прав'; end if;
  sender_role := coalesce(public.chat_role(m.chat_id, m.sender_id), 'member');
  if m.sender_id <> me and public.role_rank(my_role) <= public.role_rank(sender_role) then
    raise exception 'Нельзя удалить сообщение участника с равными или большими правами';
  end if;
  update public.messages set deleted_for_everyone = true where id = p_message;
  perform public.log_chat_action(m.chat_id, me, m.sender_id, 'delete_message', null);
end;
$$;

create or replace function public.get_chat_audit(p_chat uuid, p_limit integer default 50)
returns table (created_at timestamptz, action text, details text, actor_name text, target_name text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_chat_staff(p_chat) then raise exception 'Недостаточно прав'; end if;
  return query
    select l.created_at, l.action, l.details,
           nullif(trim(coalesce(a.first_name, '') || ' ' || coalesce(a.last_name, '')), ''),
           nullif(trim(coalesce(t.first_name, '') || ' ' || coalesce(t.last_name, '')), '')
    from public.chat_audit_log l
    left join public.profiles a on a.id = l.actor_id
    left join public.profiles t on t.id = l.target_id
    where l.chat_id = p_chat
    order by l.created_at desc, l.id desc
    limit greatest(1, least(p_limit, 200));
end;
$$;

-- ---------- 11. Каналы: реакции и комментарии ----------
create or replace function public.react_to_post(p_message uuid, p_value integer)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); m record; existing smallint; c_type text;
begin
  if p_value not in (1, -1) then raise exception 'Недопустимая реакция'; end if;
  select chat_id into m from public.messages where id = p_message and deleted_for_everyone = false;
  if m is null then raise exception 'Публикация не найдена'; end if;
  if not public.is_chat_member(m.chat_id) then raise exception 'Нет доступа'; end if;
  select type into c_type from public.chats where id = m.chat_id;
  if c_type <> 'channel' then raise exception 'Реакции доступны только в каналах'; end if;

  select value into existing from public.post_reactions where message_id = p_message and user_id = me;
  if existing is null then
    insert into public.post_reactions (message_id, chat_id, user_id, value) values (p_message, m.chat_id, me, p_value);
  elsif existing = p_value then
    delete from public.post_reactions where message_id = p_message and user_id = me;
  else
    update public.post_reactions set value = p_value where message_id = p_message and user_id = me;
  end if;
end;
$$;

create or replace function public.add_post_comment(p_post uuid, p_content text)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); m record; c record; p record; new_id uuid;
begin
  select chat_id into m from public.messages where id = p_post and deleted_for_everyone = false;
  if m is null then raise exception 'Публикация не найдена'; end if;
  select type, comments_enabled into c from public.chats where id = m.chat_id;
  if c.type <> 'channel' then raise exception 'Комментарии доступны только в каналах'; end if;
  if not c.comments_enabled then raise exception 'Комментарии отключены'; end if;
  select role, muted_until into p from public.chat_participants where chat_id = m.chat_id and user_id = me;
  if p is null then raise exception 'Нет доступа'; end if;
  if p.muted_until is not null and p.muted_until > now() then
    raise exception 'Вы заглушены — осталось % мин.', ceil(extract(epoch from (p.muted_until - now())) / 60.0)::int;
  end if;
  if p_content is null or length(trim(p_content)) = 0 then raise exception 'Пустой комментарий'; end if;
  insert into public.post_comments (post_id, chat_id, user_id, content) values (p_post, m.chat_id, me, trim(p_content))
    returning id into new_id;
  return new_id;
end;
$$;

create or replace function public.delete_post_comment(p_comment uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); k record;
begin
  select chat_id, user_id into k from public.post_comments where id = p_comment;
  if k is null then return; end if;
  if k.user_id <> me and public.role_rank(public.chat_role(k.chat_id, me)) < 2 then
    raise exception 'Недостаточно прав';
  end if;
  delete from public.post_comments where id = p_comment;
end;
$$;

-- ---------- 12. Права на вызов ----------
grant execute on function public.create_chat(text, text, text, text, text[]) to authenticated;
grant execute on function public.create_group(text, text, text[]) to authenticated;
grant execute on function public.get_chat_members(uuid) to authenticated;
grant execute on function public.set_member_role(uuid, uuid, text) to authenticated;
grant execute on function public.mute_member(uuid, uuid, integer) to authenticated;
grant execute on function public.kick_member(uuid, uuid) to authenticated;
grant execute on function public.ban_member(uuid, uuid) to authenticated;
grant execute on function public.unban_member(uuid, uuid) to authenticated;
grant execute on function public.update_chat_settings(uuid, text, text, integer, boolean, text) to authenticated;
grant execute on function public.invite_to_chat(uuid, text) to authenticated;
grant execute on function public.respond_chat_invite(uuid, boolean) to authenticated;
grant execute on function public.leave_chat(uuid) to authenticated;
grant execute on function public.delete_chat(uuid) to authenticated;
grant execute on function public.moderator_delete_message(uuid) to authenticated;
grant execute on function public.get_chat_audit(uuid, integer) to authenticated;
grant execute on function public.react_to_post(uuid, integer) to authenticated;
grant execute on function public.add_post_comment(uuid, text) to authenticated;
grant execute on function public.delete_post_comment(uuid) to authenticated;

notify pgrst, 'reload schema';

-- Мои входящие приглашения в группы/каналы (название чата недоступно приглашённому
-- напрямую из-за RLS, поэтому отдаём его через функцию).
create or replace function public.get_my_chat_invites()
returns table (invite_id uuid, chat_id uuid, chat_title text, chat_type text, from_name text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select i.id, i.chat_id, c.title, c.type,
         nullif(trim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')), ''),
         i.created_at
  from public.chat_invites i
  join public.chats c on c.id = i.chat_id
  left join public.profiles p on p.id = i.from_user
  where i.to_user = auth.uid() and i.status = 'pending'
  order by i.created_at desc
$$;
grant execute on function public.get_my_chat_invites() to authenticated;
notify pgrst, 'reload schema';

-- Живые обновления: красная точка в Mail, заявки в друзья и приглашения приходят без перезагрузки
do $$
declare t text;
begin
  foreach t in array array['friend_requests', 'chat_invites', 'notifications'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ============================================================
-- ЭТАП 9 + статусы сообщений + «был в сети» + админ-панель
-- Скрипт безопасно запускать повторно.
-- ============================================================

-- ---------- 0. Права на profiles: клиент меняет только безопасные поля ----------
-- (раньше пользователь мог бы сам себе поставить галочку «официальный аккаунт»)
alter table public.profiles add column if not exists is_verified boolean not null default false;
alter table public.profiles add column if not exists last_seen_visibility text not null default 'all'
  check (last_seen_visibility in ('all','friends','none'));

revoke update on public.profiles from authenticated;
grant update (first_name, last_name, bio, avatar_url, onboarding_completed,
              restrict_voice, restrict_media, avatar_visibility, profile_visibility, last_seen_visibility)
  on public.profiles to authenticated;

-- При удалении аккаунта связанные данные не должны блокировать удаление
alter table public.messages drop constraint if exists messages_sender_id_fkey;
alter table public.messages add constraint messages_sender_id_fkey
  foreign key (sender_id) references public.profiles (id) on delete cascade;
alter table public.messages drop constraint if exists messages_reply_to_id_fkey;
alter table public.messages add constraint messages_reply_to_id_fkey
  foreign key (reply_to_id) references public.messages (id) on delete set null;
alter table public.chats drop constraint if exists chats_created_by_fkey;
alter table public.chats add constraint chats_created_by_fkey
  foreign key (created_by) references public.profiles (id) on delete set null;

-- ---------- 1. Статусы сообщений: ✓ отправлено, ✓✓ прочитано ----------
alter table public.chat_participants add column if not exists last_read_at timestamptz not null default now();

create or replace function public.mark_chat_read(p_chat uuid)
returns void language sql security definer set search_path = public as $$
  update public.chat_participants set last_read_at = now() where chat_id = p_chat and user_id = auth.uid()
$$;
grant execute on function public.mark_chat_read(uuid) to authenticated;

-- ---------- 2. «Был в сети» (с настройкой приватности) ----------
create table if not exists public.user_presence (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  last_seen_at timestamptz not null default now()
);
alter table public.user_presence enable row level security;

create or replace function public.can_see_last_seen(p_target uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() = p_target or coalesce((
    select case p.last_seen_visibility
      when 'all' then true
      when 'friends' then exists (
        select 1 from public.friend_requests f
        where f.status = 'accepted'
          and ((f.from_user = auth.uid() and f.to_user = p_target) or (f.from_user = p_target and f.to_user = auth.uid())))
      else false end
    from public.profiles p where p.id = p_target), false)
$$;
grant execute on function public.can_see_last_seen(uuid) to authenticated;

drop policy if exists presence_select on public.user_presence;
create policy presence_select on public.user_presence for select using (public.can_see_last_seen(user_id));

create or replace function public.touch_presence()
returns void language sql security definer set search_path = public as $$
  insert into public.user_presence (user_id, last_seen_at) values (auth.uid(), now())
  on conflict (user_id) do update set last_seen_at = excluded.last_seen_at
$$;
grant execute on function public.touch_presence() to authenticated;

-- ---------- 3. Удаление личного чата у обоих ----------
create or replace function public.delete_direct_chat(p_chat uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.chats c join public.chat_participants cp on cp.chat_id = c.id
                 where c.id = p_chat and c.type = 'direct' and cp.user_id = auth.uid()) then
    raise exception 'Чат не найден';
  end if;
  delete from public.chats where id = p_chat;
end;
$$;
grant execute on function public.delete_direct_chat(uuid) to authenticated;

-- ---------- 4. Ответы на комментарии в каналах ----------
alter table public.post_comments add column if not exists reply_to_id uuid references public.post_comments (id) on delete set null;
drop function if exists public.add_post_comment(uuid, text);
create or replace function public.add_post_comment(p_post uuid, p_content text, p_reply_to uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); m record; c record; p record; new_id uuid;
begin
  select chat_id into m from public.messages where id = p_post and deleted_for_everyone = false;
  if m is null then raise exception 'Публикация не найдена'; end if;
  select type, comments_enabled into c from public.chats where id = m.chat_id;
  if c.type <> 'channel' then raise exception 'Комментарии доступны только в каналах'; end if;
  if not c.comments_enabled then raise exception 'Комментарии отключены'; end if;
  select role, muted_until into p from public.chat_participants where chat_id = m.chat_id and user_id = me;
  if p is null then raise exception 'Нет доступа'; end if;
  if p.muted_until is not null and p.muted_until > now() then
    raise exception 'Вы заглушены — осталось % мин.', ceil(extract(epoch from (p.muted_until - now())) / 60.0)::int;
  end if;
  if p_content is null or length(trim(p_content)) = 0 then raise exception 'Пустой комментарий'; end if;
  if p_reply_to is not null and not exists (select 1 from public.post_comments where id = p_reply_to and post_id = p_post) then
    raise exception 'Комментарий, на который вы отвечаете, не найден';
  end if;
  insert into public.post_comments (post_id, chat_id, user_id, content, reply_to_id)
    values (p_post, m.chat_id, me, trim(p_content), p_reply_to) returning id into new_id;
  return new_id;
end;
$$;
grant execute on function public.add_post_comment(uuid, text, uuid) to authenticated;

-- ---------- 5. Админ: коды, роли, ограничения аккаунтов ----------
create table if not exists public.activation_codes (
  code_hash text primary key,
  role text not null default 'admin',
  redeemed_by uuid references public.profiles (id) on delete set null,
  redeemed_at timestamptz
);
create table if not exists public.app_admins (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  granted_at timestamptz not null default now()
);
create table if not exists public.activation_attempts (
  id bigint generated always as identity primary key,
  user_id uuid,
  success boolean not null,
  created_at timestamptz not null default now()
);
create table if not exists public.account_restrictions (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  banned_until timestamptz,
  reason text,
  must_change_password boolean not null default false,
  password_hash_at_ban text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists public.admin_audit_log (
  id bigint generated always as identity primary key,
  admin_id uuid references public.profiles (id) on delete set null,
  action text not null,
  target_id uuid,
  details text,
  created_at timestamptz not null default now()
);
alter table public.activation_codes enable row level security;
alter table public.app_admins enable row level security;
alter table public.activation_attempts enable row level security;
alter table public.account_restrictions enable row level security;
alter table public.admin_audit_log enable row level security;

-- Клиент видит только собственные записи; всё остальное — только через функции ниже
drop policy if exists admins_select_own on public.app_admins;
create policy admins_select_own on public.app_admins for select using (user_id = auth.uid());
drop policy if exists restrictions_select_own on public.account_restrictions;
create policy restrictions_select_own on public.account_restrictions for select using (user_id = auth.uid());

-- Одноразовый активационный код хранится ТОЛЬКО в виде хэша (сам код в репозитории не лежит)
insert into public.activation_codes (code_hash, role) values ('156e74541369e8063fa7484339aea49783232c58874ba3fc90d0bb88f0e747f4', 'admin')
  on conflict (code_hash) do nothing;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.app_admins where user_id = auth.uid())
$$;
grant execute on function public.is_admin() to authenticated;

-- Заблокированный или обязанный сменить пароль аккаунт не видит чаты и не может писать
create or replace function public.can_use_app(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (
    select 1 from public.account_restrictions r
    where r.user_id = p_user and ((r.banned_until is not null and r.banned_until > now()) or r.must_change_password))
$$;
grant execute on function public.can_use_app(uuid) to authenticated;

create or replace function public.is_chat_member(p_chat uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.can_use_app(auth.uid())
     and exists (select 1 from public.chat_participants where chat_id = p_chat and user_id = auth.uid())
$$;
create or replace function public.is_chat_staff(p_chat uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.can_use_app(auth.uid())
     and exists (select 1 from public.chat_participants
                 where chat_id = p_chat and user_id = auth.uid() and role in ('owner','admin','moderator'))
$$;

create or replace function public.log_admin_action(p_admin uuid, p_action text, p_target uuid, p_details text default null)
returns void language sql security definer set search_path = public as $$
  insert into public.admin_audit_log (admin_id, action, target_id, details) values (p_admin, p_action, p_target, p_details)
$$;
revoke execute on function public.log_admin_action(uuid, text, uuid, text) from public, anon, authenticated;

-- Ввод кода. Возвращает: ok | invalid | used | too_many (не исключения — чтобы попытки записывались)
create or replace function public.redeem_activation_code(p_code text)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); norm text; h text; c record; fails integer;
begin
  if me is null then return 'invalid'; end if;
  select count(*) into fails from public.activation_attempts
    where user_id = me and success = false and created_at > now() - interval '15 minutes';
  if fails >= 5 then return 'too_many'; end if;

  norm := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  h := encode(sha256(convert_to(norm, 'UTF8')), 'hex');
  select * into c from public.activation_codes where code_hash = h for update;
  if c is null then
    insert into public.activation_attempts (user_id, success) values (me, false);
    return 'invalid';
  end if;
  if c.redeemed_at is not null then
    insert into public.activation_attempts (user_id, success) values (me, false);
    return 'used';
  end if;
  update public.activation_codes set redeemed_by = me, redeemed_at = now() where code_hash = h;
  if c.role = 'admin' then
    insert into public.app_admins (user_id) values (me) on conflict do nothing;
  end if;
  insert into public.activation_attempts (user_id, success) values (me, true);
  perform public.log_admin_action(me, 'activate', me, 'активация кода');
  return 'ok';
end;
$$;
grant execute on function public.redeem_activation_code(text) to authenticated;

create or replace function public.admin_list_users(p_search text default null, p_limit integer default 50, p_offset integer default 0)
returns table (user_id uuid, username text, first_name text, last_name text, avatar_url text, email text,
               is_verified boolean, created_at timestamptz, last_seen_at timestamptz, banned_until timestamptz,
               is_admin boolean, total_count bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Недостаточно прав'; end if;
  return query
    select p.id, p.username, p.first_name, p.last_name, p.avatar_url, u.email::text, p.is_verified, p.created_at,
           pr.last_seen_at, r.banned_until,
           exists (select 1 from public.app_admins a where a.user_id = p.id),
           count(*) over ()
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.user_presence pr on pr.user_id = p.id
    left join public.account_restrictions r on r.user_id = p.id
    where coalesce(p_search, '') = ''
       or p.username ilike '%' || p_search || '%'
       or u.email ilike '%' || p_search || '%'
       or (coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')) ilike '%' || p_search || '%'
    order by p.created_at desc
    limit greatest(1, least(p_limit, 200)) offset greatest(0, p_offset);
end;
$$;
grant execute on function public.admin_list_users(text, integer, integer) to authenticated;

create or replace function public.admin_set_verified(p_user uuid, p_value boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Недостаточно прав'; end if;
  update public.profiles set is_verified = p_value where id = p_user;
  perform public.log_admin_action(auth.uid(), case when p_value then 'verify' else 'unverify' end, p_user, null);
end;
$$;
grant execute on function public.admin_set_verified(uuid, boolean) to authenticated;

-- В каких чатах состоит аккаунт (только факт участия — переписку админ не читает)
create or replace function public.admin_get_user_chats(p_user uuid)
returns table (chat_id uuid, chat_type text, title text, role text, members_count bigint, partner_name text, partner_username text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Недостаточно прав'; end if;
  return query
    select c.id, c.type, c.title, cp.role,
           (select count(*) from public.chat_participants x where x.chat_id = c.id),
           (select nullif(trim(coalesce(pp.first_name, '') || ' ' || coalesce(pp.last_name, '')), '')
              from public.chat_participants x join public.profiles pp on pp.id = x.user_id
              where x.chat_id = c.id and x.user_id <> p_user and c.type = 'direct' limit 1),
           (select pp.username from public.chat_participants x join public.profiles pp on pp.id = x.user_id
              where x.chat_id = c.id and x.user_id <> p_user and c.type = 'direct' limit 1)
    from public.chat_participants cp
    join public.chats c on c.id = cp.chat_id
    where cp.user_id = p_user
    order by c.created_at desc;
end;
$$;
grant execute on function public.admin_get_user_chats(uuid) to authenticated;

create or replace function public.admin_ban_user(p_user uuid, p_minutes integer, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); h text; until timestamptz;
begin
  if not public.is_admin() then raise exception 'Недостаточно прав'; end if;
  if p_user = me then raise exception 'Нельзя заблокировать самого себя'; end if;
  if exists (select 1 from public.app_admins where user_id = p_user) then raise exception 'Нельзя блокировать администратора'; end if;
  if p_minutes is null or p_minutes <= 0 then raise exception 'Укажите срок блокировки'; end if;
  until := now() + make_interval(mins => p_minutes);
  select encrypted_password into h from auth.users where id = p_user;
  update auth.users set banned_until = until where id = p_user;
  insert into public.account_restrictions (user_id, banned_until, reason, must_change_password, password_hash_at_ban, created_by)
    values (p_user, until, nullif(trim(coalesce(p_reason, '')), ''), true, h, me)
    on conflict (user_id) do update set banned_until = excluded.banned_until, reason = excluded.reason,
      must_change_password = true, password_hash_at_ban = excluded.password_hash_at_ban,
      created_by = excluded.created_by, created_at = now();
  begin
    delete from auth.sessions where user_id = p_user;   -- выбросить аккаунт из всех открытых сессий
  exception when others then null;
  end;
  perform public.log_admin_action(me, 'ban', p_user, p_minutes || ' мин.' || coalesce(' — ' || nullif(trim(p_reason), ''), ''));
end;
$$;
grant execute on function public.admin_ban_user(uuid, integer, text) to authenticated;

create or replace function public.admin_unban_user(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Недостаточно прав'; end if;
  update auth.users set banned_until = null where id = p_user;
  -- блокировка снимается, но владелец всё равно должен сменить пароль
  update public.account_restrictions set banned_until = null where user_id = p_user;
  perform public.log_admin_action(auth.uid(), 'unban', p_user, null);
end;
$$;
grant execute on function public.admin_unban_user(uuid) to authenticated;

-- После окончания блокировки владелец обязан сменить пароль; сервер проверяет, что пароль реально изменился
create or replace function public.clear_must_change_password()
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r record; cur text;
begin
  select * into r from public.account_restrictions where user_id = me;
  if r is null or not r.must_change_password then return; end if;
  if r.banned_until is not null and r.banned_until > now() then raise exception 'Аккаунт заблокирован'; end if;
  select encrypted_password into cur from auth.users where id = me;
  if cur is not distinct from r.password_hash_at_ban then raise exception 'Пароль ещё не изменён'; end if;
  update public.account_restrictions set must_change_password = false, password_hash_at_ban = null where user_id = me;
end;
$$;
grant execute on function public.clear_must_change_password() to authenticated;

create or replace function public.admin_delete_user(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r record; succ uuid; info text;
begin
  if not public.is_admin() then raise exception 'Недостаточно прав'; end if;
  if p_user = me then raise exception 'Нельзя удалить самого себя'; end if;
  if exists (select 1 from public.app_admins where user_id = p_user) then raise exception 'Нельзя удалить администратора'; end if;
  select '@' || p.username || ' / ' || coalesce(u.email, '') into info
    from public.profiles p join auth.users u on u.id = p.id where p.id = p_user;
  if info is null then raise exception 'Аккаунт не найден'; end if;

  -- личные чаты удаляются целиком
  delete from public.chats where type = 'direct'
    and id in (select chat_id from public.chat_participants where user_id = p_user);
  -- группы и каналы: владение переходит дальше, а если участников не осталось — чат удаляется
  for r in select cp.chat_id from public.chat_participants cp where cp.user_id = p_user and cp.role = 'owner' loop
    select user_id into succ from public.chat_participants
      where chat_id = r.chat_id and user_id <> p_user
      order by public.role_rank(role) desc, joined_at asc limit 1;
    if succ is null then
      delete from public.chats where id = r.chat_id;
    else
      update public.chat_participants set role = 'owner' where chat_id = r.chat_id and user_id = succ;
    end if;
  end loop;

  perform public.log_admin_action(me, 'delete_user', null, info);
  delete from auth.users where id = p_user;
end;
$$;
grant execute on function public.admin_delete_user(uuid) to authenticated;

create or replace function public.admin_get_audit(p_limit integer default 50)
returns table (created_at timestamptz, action text, details text, admin_name text, target_name text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Недостаточно прав'; end if;
  return query
    select l.created_at, l.action, l.details,
           nullif(trim(coalesce(a.first_name, '') || ' ' || coalesce(a.last_name, '')), ''),
           nullif(trim(coalesce(t.first_name, '') || ' ' || coalesce(t.last_name, '')), '')
    from public.admin_audit_log l
    left join public.profiles a on a.id = l.admin_id
    left join public.profiles t on t.id = l.target_id
    order by l.created_at desc, l.id desc
    limit greatest(1, least(p_limit, 200));
end;
$$;
grant execute on function public.admin_get_audit(integer) to authenticated;

-- get_chat_members теперь отдаёт и признак «официальный аккаунт»
drop function if exists public.get_chat_members(uuid);
create or replace function public.get_chat_members(p_chat uuid)
returns table (user_id uuid, username text, first_name text, last_name text, avatar_url text, is_verified boolean,
               role text, muted_until timestamptz, joined_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_chat_member(p_chat) then raise exception 'Нет доступа'; end if;
  return query
    select cp.user_id, p.username, p.first_name, p.last_name, p.avatar_url, p.is_verified, cp.role, cp.muted_until, cp.joined_at
    from public.chat_participants cp
    join public.profiles p on p.id = cp.user_id
    where cp.chat_id = p_chat
    order by public.role_rank(cp.role) desc, cp.joined_at asc;
end;
$$;
grant execute on function public.get_chat_members(uuid) to authenticated;

-- ---------- 6. Этап 9: публикации на странице, реакции, комментарии, рейтинг ----------
create table if not exists public.profile_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  media_type text not null check (media_type in ('image', 'video')),
  media_url text not null,
  caption text,
  duration_seconds integer check (duration_seconds is null or duration_seconds <= 30),
  created_at timestamptz not null default now()
);
create table if not exists public.profile_post_reactions (
  post_id uuid references public.profile_posts (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete cascade,
  value smallint not null check (value in (1, -1)),
  primary key (post_id, user_id)
);
create table if not exists public.profile_post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.profile_posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  content text not null check (length(trim(content)) > 0),
  reply_to_id uuid references public.profile_post_comments (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists profile_posts_user_idx on public.profile_posts (user_id, created_at desc);
create index if not exists profile_post_comments_post_idx on public.profile_post_comments (post_id, created_at);
alter table public.profile_posts enable row level security;
alter table public.profile_post_reactions enable row level security;
alter table public.profile_post_comments enable row level security;
alter table public.profile_post_comments replica identity full;

create or replace function public.can_view_profile(p_target uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.can_use_app(auth.uid()) and (
    auth.uid() = p_target or coalesce((
      select case p.profile_visibility
        when 'all' then true
        when 'friends' then exists (
          select 1 from public.friend_requests f
          where f.status = 'accepted'
            and ((f.from_user = auth.uid() and f.to_user = p_target) or (f.from_user = p_target and f.to_user = auth.uid())))
        else false end
      from public.profiles p where p.id = p_target), false))
$$;
grant execute on function public.can_view_profile(uuid) to authenticated;

create or replace function public.can_view_post(p_post uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profile_posts pp where pp.id = p_post and public.can_view_profile(pp.user_id))
$$;
grant execute on function public.can_view_post(uuid) to authenticated;

drop policy if exists pposts_select on public.profile_posts;
create policy pposts_select on public.profile_posts for select using (public.can_view_profile(user_id));
drop policy if exists pposts_insert on public.profile_posts;
create policy pposts_insert on public.profile_posts for insert
  with check (user_id = auth.uid() and public.can_use_app(auth.uid()));
drop policy if exists pposts_delete on public.profile_posts;
create policy pposts_delete on public.profile_posts for delete using (user_id = auth.uid() or public.is_admin());
drop policy if exists preactions_select on public.profile_post_reactions;
create policy preactions_select on public.profile_post_reactions for select using (public.can_view_post(post_id));
drop policy if exists pcomments_select on public.profile_post_comments;
create policy pcomments_select on public.profile_post_comments for select using (public.can_view_post(post_id));

-- Публикации аккаунта с подсчётами; если профиль скрыт настройками приватности — пусто
create or replace function public.get_profile_posts(p_user uuid)
returns table (id uuid, user_id uuid, media_type text, media_url text, caption text, duration_seconds integer,
               created_at timestamptz, up_count bigint, down_count bigint, my_value integer, comment_count bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_view_profile(p_user) then return; end if;
  return query
    select pp.id, pp.user_id, pp.media_type, pp.media_url, pp.caption, pp.duration_seconds, pp.created_at,
           (select count(*) from public.profile_post_reactions r where r.post_id = pp.id and r.value = 1),
           (select count(*) from public.profile_post_reactions r where r.post_id = pp.id and r.value = -1),
           coalesce((select r.value::integer from public.profile_post_reactions r where r.post_id = pp.id and r.user_id = auth.uid()), 0),
           (select count(*) from public.profile_post_comments c where c.post_id = pp.id)
    from public.profile_posts pp
    where pp.user_id = p_user
    order by pp.created_at desc;
end;
$$;
grant execute on function public.get_profile_posts(uuid) to authenticated;

-- Рейтинг = 1,5 за каждую публикацию + 10 за каждый лайк − 12 за каждый дизлайк
create or replace function public.get_profile_summary(p_user uuid)
returns table (can_view boolean, post_count bigint, likes bigint, dislikes bigint, rating numeric)
language plpgsql stable security definer set search_path = public as $$
declare ok boolean; pc bigint; lk bigint; dl bigint;
begin
  ok := public.can_view_profile(p_user);
  if not ok then
    return query select false, 0::bigint, 0::bigint, 0::bigint, 0::numeric;
    return;
  end if;
  select count(*) into pc from public.profile_posts where user_id = p_user;
  select count(*) filter (where r.value = 1), count(*) filter (where r.value = -1) into lk, dl
    from public.profile_post_reactions r join public.profile_posts pp on pp.id = r.post_id where pp.user_id = p_user;
  return query select true, pc, lk, dl, (pc * 1.5 + lk * 10 - dl * 12)::numeric;
end;
$$;
grant execute on function public.get_profile_summary(uuid) to authenticated;

create or replace function public.react_to_profile_post(p_post uuid, p_value integer)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); owner uuid; existing smallint;
begin
  if p_value not in (1, -1) then raise exception 'Недопустимая реакция'; end if;
  select user_id into owner from public.profile_posts where id = p_post;
  if owner is null then raise exception 'Публикация не найдена'; end if;
  if not public.can_view_profile(owner) then raise exception 'Нет доступа'; end if;
  if owner = me then raise exception 'Нельзя оценивать собственные публикации'; end if;
  select value into existing from public.profile_post_reactions where post_id = p_post and user_id = me;
  if existing is null then
    insert into public.profile_post_reactions (post_id, user_id, value) values (p_post, me, p_value);
  elsif existing = p_value then
    delete from public.profile_post_reactions where post_id = p_post and user_id = me;
  else
    update public.profile_post_reactions set value = p_value where post_id = p_post and user_id = me;
  end if;
end;
$$;
grant execute on function public.react_to_profile_post(uuid, integer) to authenticated;

create or replace function public.add_profile_post_comment(p_post uuid, p_content text, p_reply_to uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); new_id uuid;
begin
  if not public.can_view_post(p_post) then raise exception 'Нет доступа'; end if;
  if p_content is null or length(trim(p_content)) = 0 then raise exception 'Пустой комментарий'; end if;
  if p_reply_to is not null and not exists (select 1 from public.profile_post_comments where id = p_reply_to and post_id = p_post) then
    raise exception 'Комментарий, на который вы отвечаете, не найден';
  end if;
  insert into public.profile_post_comments (post_id, user_id, content, reply_to_id)
    values (p_post, me, trim(p_content), p_reply_to) returning id into new_id;
  return new_id;
end;
$$;
grant execute on function public.add_profile_post_comment(uuid, text, uuid) to authenticated;

create or replace function public.delete_profile_post_comment(p_comment uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); k record; owner uuid;
begin
  select post_id, user_id into k from public.profile_post_comments where id = p_comment;
  if k is null then return; end if;
  select user_id into owner from public.profile_posts where id = k.post_id;
  if k.user_id <> me and owner is distinct from me and not public.is_admin() then raise exception 'Недостаточно прав'; end if;
  delete from public.profile_post_comments where id = p_comment;
end;
$$;
grant execute on function public.delete_profile_post_comment(uuid) to authenticated;

-- Хранилище публикаций (до 50 МБ на файл на бесплатном тарифе)
insert into storage.buckets (id, name, public, file_size_limit)
values ('posts', 'posts', true, 52428800)
on conflict (id) do nothing;
drop policy if exists posts_read on storage.objects;
create policy posts_read on storage.objects for select using (bucket_id = 'posts');
drop policy if exists posts_insert_own on storage.objects;
create policy posts_insert_own on storage.objects for insert
  with check (bucket_id = 'posts' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists posts_delete_own on storage.objects;
create policy posts_delete_own on storage.objects for delete
  using (bucket_id = 'posts' and (storage.foldername(name))[1] = auth.uid()::text);

-- Живые обновления: галочки прочтения и комментарии под публикациями
do $$
declare t text;
begin
  foreach t in array array['chat_participants', 'profile_post_comments'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ============================================================
-- ОБНОВЛЕНИЕ 1.2.1: «Публичность», вкладка «Люди», рассылка и добавление в чаты от админа
-- ============================================================

-- ---------- Публичность аккаунта (по умолчанию выключена) ----------
alter table public.profiles add column if not exists is_public boolean not null default false;
create index if not exists profiles_public_idx on public.profiles (created_at desc) where is_public;

-- Список людей с включённой публичностью. Смотреть его может только тот, кто сам включил публичность.
-- Отдаёт статус отношений, чтобы клиент сразу показал «Добавить / Запрос отправлен / В друзьях».
drop function if exists public.list_public_people(text, integer, integer);
create or replace function public.list_public_people(p_search text default null, p_limit integer default 40, p_offset integer default 0)
returns table (id uuid, username text, first_name text, last_name text, avatar_url text, bio text, is_verified boolean,
               relationship text, can_view boolean, total_count bigint, badge text)
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null or not public.can_use_app(me) then raise exception 'Недостаточно прав'; end if;
  if not coalesce((select pr.is_public from public.profiles pr where pr.id = me), false) then
    raise exception 'Включите «Публичность» в настройках приватности, чтобы смотреть других людей';
  end if;
  return query
    select p.id, p.username, p.first_name, p.last_name,
           case when p.avatar_visibility = 'none' then null
                when p.avatar_visibility = 'friends' and rel.status is distinct from 'accepted' then null
                else p.avatar_url end,
           p.bio, p.is_verified,
           case when rel.status = 'accepted' then 'friends'
                when rel.status = 'pending' and rel.from_user = me then 'pending_outgoing'
                when rel.status = 'pending' then 'pending_incoming'
                else 'none' end,
           public.can_view_profile(p.id),
           count(*) over (),
           p.badge
    from public.profiles p
    left join lateral (
      select f.status, f.from_user from public.friend_requests f
      where (f.from_user = me and f.to_user = p.id) or (f.from_user = p.id and f.to_user = me)
      order by (f.status = 'accepted') desc, f.created_at desc limit 1
    ) rel on true
    where p.is_public and p.id <> me and p.onboarding_completed
      and public.can_use_app(p.id)
      and not exists (select 1 from public.blocked_users b
                      where (b.blocker_id = me and b.blocked_id = p.id) or (b.blocker_id = p.id and b.blocked_id = me))
      and (coalesce(p_search, '') = ''
           or p.username ilike '%' || p_search || '%'
           or (coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')) ilike '%' || p_search || '%')
    order by p.created_at desc
    limit greatest(1, least(p_limit, 100)) offset greatest(0, p_offset);
end;
$$;
grant execute on function public.list_public_people(text, integer, integer) to authenticated;

-- ---------- Админ: писать без заявок в друзья и добавлять в чаты ----------
-- Личный чат «админ ↔ пользователь» (создаётся без дружбы). Только для внутреннего использования.
create or replace function public.admin__ensure_direct(p_admin uuid, p_user uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare existing uuid; new_chat uuid;
begin
  select cp1.chat_id into existing
  from public.chat_participants cp1
  join public.chat_participants cp2 on cp1.chat_id = cp2.chat_id
  join public.chats c on c.id = cp1.chat_id
  where cp1.user_id = p_admin and cp2.user_id = p_user and c.type = 'direct'
  limit 1;
  if existing is not null then return existing; end if;
  insert into public.chats (type, created_by) values ('direct', p_admin) returning id into new_chat;
  insert into public.chat_participants (chat_id, user_id) values (new_chat, p_admin), (new_chat, p_user);
  return new_chat;
end;
$$;
revoke execute on function public.admin__ensure_direct(uuid, uuid) from public, anon, authenticated;

-- Написать одному аккаунту. Возвращает id личного чата.
create or replace function public.admin_send_message(p_user uuid, p_text text)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); chat uuid; body text := trim(coalesce(p_text, ''));
begin
  if not public.is_admin() then raise exception 'Недостаточно прав'; end if;
  if body = '' then raise exception 'Введите текст сообщения'; end if;
  if length(body) > 4000 then raise exception 'Сообщение слишком длинное (максимум 4000 символов)'; end if;
  if p_user = me then raise exception 'Нельзя написать самому себе'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then raise exception 'Аккаунт не найден'; end if;
  chat := public.admin__ensure_direct(me, p_user);
  insert into public.messages (chat_id, sender_id, content, message_type) values (chat, me, body, 'text');
  perform public.log_admin_action(me, 'admin_message', p_user, null);
  return chat;
end;
$$;
grant execute on function public.admin_send_message(uuid, text) to authenticated;

-- Написать всем аккаунтам (кроме себя). Заблокированные собеседником пропускаются. Возвращает (отправлено, пропущено).
create or replace function public.admin_broadcast(p_text text)
returns table (sent integer, skipped integer) language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); body text := trim(coalesce(p_text, '')); u record; chat uuid; ok integer := 0; bad integer := 0;
begin
  if not public.is_admin() then raise exception 'Недостаточно прав'; end if;
  if body = '' then raise exception 'Введите текст сообщения'; end if;
  if length(body) > 4000 then raise exception 'Сообщение слишком длинное (максимум 4000 символов)'; end if;
  for u in select id from public.profiles where id <> me and onboarding_completed loop
    begin
      chat := public.admin__ensure_direct(me, u.id);
      insert into public.messages (chat_id, sender_id, content, message_type) values (chat, me, body, 'text');
      ok := ok + 1;
    exception when others then
      bad := bad + 1;
    end;
  end loop;
  perform public.log_admin_action(me, 'broadcast', null, ok || ' получателей');
  return query select ok, bad;
end;
$$;
grant execute on function public.admin_broadcast(text) to authenticated;

-- Группы и каналы для выбора (админ не обязан быть их участником)
create or replace function public.admin_list_chats(p_search text default null, p_limit integer default 50)
returns table (chat_id uuid, chat_type text, title text, avatar_url text, members_count bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Недостаточно прав'; end if;
  return query
    select c.id, c.type, c.title, c.avatar_url, (select count(*) from public.chat_participants x where x.chat_id = c.id)
    from public.chats c
    where c.type in ('group', 'channel')
      and (coalesce(p_search, '') = '' or c.title ilike '%' || p_search || '%')
    order by c.created_at desc
    limit greatest(1, least(p_limit, 200));
end;
$$;
grant execute on function public.admin_list_chats(text, integer) to authenticated;

-- Добавить аккаунты в группу/канал без приглашений. p_all = true — добавить всех. Возвращает (добавлено, пропущено).
create or replace function public.admin_add_to_chat(p_chat uuid, p_users uuid[] default null, p_all boolean default false)
returns table (added integer, skipped integer) language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); c record; u record; ok integer := 0; bad integer := 0;
begin
  if not public.is_admin() then raise exception 'Недостаточно прав'; end if;
  select id, type, title into c from public.chats where id = p_chat;
  if c.id is null or c.type not in ('group', 'channel') then raise exception 'Выберите группу или канал'; end if;
  if not p_all and coalesce(array_length(p_users, 1), 0) = 0 then raise exception 'Выберите аккаунты'; end if;

  for u in
    select p.id from public.profiles p
    where p.onboarding_completed
      and (p_all or p.id = any (p_users))
  loop
    if exists (select 1 from public.chat_participants where chat_id = p_chat and user_id = u.id)
       or exists (select 1 from public.chat_bans where chat_id = p_chat and user_id = u.id) then
      bad := bad + 1;
    else
      insert into public.chat_participants (chat_id, user_id, role) values (p_chat, u.id, 'member') on conflict do nothing;
      insert into public.notifications (user_id, kind, body)
        values (u.id, 'chat_added', 'Вас добавили в «' || coalesce(c.title, 'чат') || '».');
      ok := ok + 1;
    end if;
  end loop;

  perform public.log_admin_action(me, 'add_to_chat', null, coalesce(c.title, 'чат') || ' · ' || ok || ' добавлено');
  return query select ok, bad;
end;
$$;
grant execute on function public.admin_add_to_chat(uuid, uuid[], boolean) to authenticated;


-- ============================================================
-- ОБНОВЛЕНИЕ 1.3.0 (этап B): стикеры, публичные чаты и ссылки-приглашения
-- ============================================================

-- Исправление «permission denied for table profiles» при включении публичности
grant update (is_public) on public.profiles to authenticated;

-- ---------- Публичные группы/каналы и ссылка ----------
alter table public.chats add column if not exists is_public boolean not null default false;
alter table public.chats add column if not exists share_code text;
update public.chats set share_code = substr(md5(random()::text || id::text || clock_timestamp()::text), 1, 12) where share_code is null;
alter table public.chats alter column share_code set default substr(md5(random()::text || clock_timestamp()::text), 1, 12);
create unique index if not exists chats_share_code_idx on public.chats (share_code);

-- Публичность меняют владелец и администраторы чата
create or replace function public.set_chat_public(p_chat uuid, p_public boolean)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if public.role_rank(public.chat_role(p_chat, me)) < 2 then raise exception 'Недостаточно прав'; end if;
  if (select type from public.chats where id = p_chat) = 'direct' then raise exception 'Личные чаты нельзя сделать публичными'; end if;
  update public.chats set is_public = p_public where id = p_chat;
end;
$$;
grant execute on function public.set_chat_public(uuid, boolean) to authenticated;

-- Что за чат по ссылке (до вступления)
create or replace function public.peek_public_chat(p_code text)
returns table (chat_id uuid, chat_type text, title text, avatar_url text, description text, members_count bigint, already_member boolean)
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Нужно войти'; end if;
  return query
    select c.id, c.type, c.title, c.avatar_url, c.description,
           (select count(*) from public.chat_participants x where x.chat_id = c.id),
           exists (select 1 from public.chat_participants y where y.chat_id = c.id and y.user_id = me)
    from public.chats c where c.share_code = p_code and c.is_public and c.type in ('group', 'channel');
end;
$$;
grant execute on function public.peek_public_chat(text) to authenticated;

create or replace function public.join_public_chat(p_code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); c record;
begin
  if me is null or not public.can_use_app(me) then raise exception 'Недостаточно прав'; end if;
  select id, type into c from public.chats where share_code = p_code and is_public and type in ('group', 'channel');
  if c.id is null then raise exception 'Ссылка недействительна или чат больше не публичный'; end if;
  if exists (select 1 from public.chat_bans where chat_id = c.id and user_id = me) then raise exception 'Вы заблокированы в этом чате'; end if;
  insert into public.chat_participants (chat_id, user_id, role) values (c.id, me, 'member') on conflict do nothing;
  return c.id;
end;
$$;
grant execute on function public.join_public_chat(text) to authenticated;

-- ---------- Стикеры ----------
create table if not exists public.sticker_packs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 40),
  share_code text not null unique default substr(md5(random()::text || clock_timestamp()::text), 1, 10),
  created_at timestamptz not null default now()
);
create table if not exists public.stickers (
  id uuid primary key default gen_random_uuid(),
  pack_id uuid not null references public.sticker_packs (id) on delete cascade,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  image_url text not null,
  media_type text not null default 'image' check (media_type in ('image', 'video')),
  sound_url text,
  sound_start real not null default 0,
  emoji text not null default '🙂',
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists stickers_pack_idx on public.stickers (pack_id, position);
create table if not exists public.user_sticker_packs (
  user_id uuid not null references public.profiles (id) on delete cascade,
  pack_id uuid not null references public.sticker_packs (id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (user_id, pack_id)
);

alter table public.sticker_packs enable row level security;
alter table public.stickers enable row level security;
alter table public.user_sticker_packs enable row level security;

drop policy if exists sp_read on public.sticker_packs;
create policy sp_read on public.sticker_packs for select using (auth.uid() is not null);
drop policy if exists sp_write on public.sticker_packs;
create policy sp_write on public.sticker_packs for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists st_read on public.stickers;
create policy st_read on public.stickers for select using (auth.uid() is not null);
drop policy if exists st_write on public.stickers;
create policy st_write on public.stickers for all using (owner_id = auth.uid())
  with check (owner_id = auth.uid() and exists (select 1 from public.sticker_packs p where p.id = pack_id and p.owner_id = auth.uid()));
drop policy if exists usp_own on public.user_sticker_packs;
create policy usp_own on public.user_sticker_packs for all using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.sticker_packs, public.stickers, public.user_sticker_packs to authenticated;

-- Файлы стикеров (до 2 МБ)
insert into storage.buckets (id, name, public, file_size_limit)
values ('stickers', 'stickers', true, 2097152)
on conflict (id) do nothing;
drop policy if exists stickers_read on storage.objects;
create policy stickers_read on storage.objects for select using (bucket_id = 'stickers');
drop policy if exists stickers_insert_own on storage.objects;
create policy stickers_insert_own on storage.objects for insert
  with check (bucket_id = 'stickers' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists stickers_delete_own on storage.objects;
create policy stickers_delete_own on storage.objects for delete
  using (bucket_id = 'stickers' and (storage.foldername(name))[1] = auth.uid()::text);

-- Добавить чужой набор по ссылке
create or replace function public.add_sticker_pack(p_code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); pid uuid;
begin
  if me is null then raise exception 'Нужно войти'; end if;
  select id into pid from public.sticker_packs where share_code = p_code;
  if pid is null then raise exception 'Набор стикеров не найден'; end if;
  insert into public.user_sticker_packs (user_id, pack_id) values (me, pid) on conflict do nothing;
  return pid;
end;
$$;
grant execute on function public.add_sticker_pack(text) to authenticated;

-- Стикер как тип сообщения
alter table public.messages drop constraint if exists messages_message_type_check;
alter table public.messages add constraint messages_message_type_check
  check (message_type in ('text', 'voice', 'image', 'video', 'file', 'sticker', 'video_note'));
alter table public.messages add column if not exists sticker_id uuid references public.stickers (id) on delete set null;
alter table public.messages add column if not exists sticker_sound_url text;
alter table public.messages add column if not exists sticker_sound_start real;



-- ============================================================
-- ОБНОВЛЕНИЕ 1.3.0 (этапы C и D): уведомления, ранги, значки, Walt и Sault, торговая площадка
-- ============================================================

-- ---------- Уведомления ----------
alter table public.profiles add column if not exists notifications_disabled boolean not null default false;
grant update (notifications_disabled) on public.profiles to authenticated;

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
drop policy if exists push_own on public.push_subscriptions;
create policy push_own on public.push_subscriptions for all using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.push_subscriptions to authenticated;

-- Почта (колокольчик): можно удалять свои уведомления
drop policy if exists notifications_delete_own on public.notifications;
create policy notifications_delete_own on public.notifications for delete using (auth.uid() = user_id);
grant delete on public.notifications to authenticated;

-- ---------- Рейтинг, ранги и значки ----------
alter table public.profiles add column if not exists rating_bonus integer not null default 0;
alter table public.profiles add column if not exists badge text check (badge in ('blue', 'gray', 'green', 'red'));
update public.profiles set badge = 'blue' where is_verified and badge is null;

-- Рейтинг = 1,5 за публикацию + 10 за лайк − 12 за дизлайк + бонус от администратора
create or replace function public.get_profile_summary(p_user uuid)
returns table (can_view boolean, post_count bigint, likes bigint, dislikes bigint, rating numeric)
language plpgsql stable security definer set search_path = public as $$
declare ok boolean; pc bigint; lk bigint; dl bigint; bonus integer;
begin
  ok := public.can_view_profile(p_user);
  if not ok then
    return query select false, 0::bigint, 0::bigint, 0::bigint, 0::numeric;
    return;
  end if;
  select count(*) into pc from public.profile_posts where user_id = p_user;
  select count(*) filter (where r.value = 1), count(*) filter (where r.value = -1) into lk, dl
    from public.profile_post_reactions r join public.profile_posts pp on pp.id = r.post_id where pp.user_id = p_user;
  select coalesce(rating_bonus, 0) into bonus from public.profiles where id = p_user;
  return query select true, pc, lk, dl, (pc * 1.5 + lk * 10 - dl * 12 + bonus)::numeric;
end;
$$;
grant execute on function public.get_profile_summary(uuid) to authenticated;

create or replace function public.admin_adjust_rating(p_user uuid, p_delta integer)
returns integer language plpgsql security definer set search_path = public as $$
declare total integer;
begin
  if not public.is_admin() then raise exception 'Недостаточно прав'; end if;
  update public.profiles set rating_bonus = rating_bonus + p_delta where id = p_user returning rating_bonus into total;
  perform public.log_admin_action(auth.uid(), 'rating', p_user, (case when p_delta >= 0 then '+' else '' end) || p_delta);
  return total;
end;
$$;
grant execute on function public.admin_adjust_rating(uuid, integer) to authenticated;

-- Значок: blue | gray | green | red (красный крестик — подозрительный аккаунт) | null — снять
create or replace function public.admin_set_badge(p_user uuid, p_badge text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Недостаточно прав'; end if;
  if p_badge is not null and p_badge not in ('blue', 'gray', 'green', 'red') then raise exception 'Неизвестный значок'; end if;
  update public.profiles set badge = p_badge, is_verified = (p_badge is not null) where id = p_user;
  perform public.log_admin_action(auth.uid(), 'badge', p_user, coalesce(p_badge, 'снят'));
end;
$$;
grant execute on function public.admin_set_badge(uuid, text) to authenticated;

drop function if exists public.admin_get_user_stats(uuid);
create or replace function public.admin_get_user_stats(p_user uuid)
returns table (badge text, rating_bonus integer, card_number text, balance bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Недостаточно прав'; end if;
  return query
    select p.badge, p.rating_bonus, w.card_number, w.balance
    from public.profiles p left join public.wallets w on w.user_id = p.id where p.id = p_user;
end;
$$;
grant execute on function public.admin_get_user_stats(uuid) to authenticated;

-- ---------- Walt и Sault ----------
-- Walt — кошелёк (карта с уникальным номером xxxx-xxxx), Sault — валюта. Баланс виден только владельцу.
alter table public.profiles add column if not exists block_payment_requests boolean not null default false;
grant update (block_payment_requests) on public.profiles to authenticated;

create table if not exists public.wallets (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  card_number text not null unique check (card_number ~ '^[0-9]{4}-[0-9]{4}$'),
  color text not null default '#4355B9' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  balance bigint not null default 0 check (balance >= 0),
  created_at timestamptz not null default now()
);
alter table public.wallets enable row level security;
drop policy if exists wallets_own on public.wallets;
create policy wallets_own on public.wallets for select using (user_id = auth.uid());
grant select on public.wallets to authenticated;

create table if not exists public.sault_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  amount bigint not null,
  kind text not null,
  note text,
  counterparty uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists sault_tx_user_idx on public.sault_transactions (user_id, created_at desc);
alter table public.sault_transactions enable row level security;
drop policy if exists sault_tx_own on public.sault_transactions;
create policy sault_tx_own on public.sault_transactions for select using (user_id = auth.uid());
grant select on public.sault_transactions to authenticated;

create table if not exists public.payment_requests (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references public.profiles (id) on delete cascade,
  to_user uuid not null references public.profiles (id) on delete cascade,
  amount bigint not null check (amount > 0),
  note text,
  status text not null default 'pending' check (status in ('pending', 'paid', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  responded_at timestamptz
);
alter table public.payment_requests enable row level security;
drop policy if exists payreq_own on public.payment_requests;
create policy payreq_own on public.payment_requests for select using (from_user = auth.uid() or to_user = auth.uid());
grant select on public.payment_requests to authenticated;

-- Номер карты: 8 цифр, формат xxxx-xxxx, уникален
create or replace function public.create_wallet(p_color text)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); digits text; num text;
begin
  if me is null then raise exception 'Нужно войти'; end if;
  if exists (select 1 from public.wallets where user_id = me) then raise exception 'Кошелёк уже создан'; end if;
  loop
    digits := lpad(floor(random() * 100000000)::bigint::text, 8, '0');
    num := substr(digits, 1, 4) || '-' || substr(digits, 5, 4);
    begin
      insert into public.wallets (user_id, card_number, color) values (me, num, coalesce(p_color, '#4355B9'));
      exit;
    exception when unique_violation then
      if exists (select 1 from public.wallets where user_id = me) then raise exception 'Кошелёк уже создан'; end if;
    end;
  end loop;
  return num;
end;
$$;
grant execute on function public.create_wallet(text) to authenticated;

create or replace function public.set_wallet_color(p_color text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.wallets set color = p_color where user_id = auth.uid();
end;
$$;
grant execute on function public.set_wallet_color(text) to authenticated;

-- Кому принадлежит карта (для подтверждения перевода): показываем только имя
create or replace function public.lookup_card(p_card text)
returns table (display_name text)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Нужно войти'; end if;
  return query
    select coalesce(nullif(trim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')), ''), 'Пользователь')
    from public.wallets w join public.profiles p on p.id = w.user_id
    where w.card_number = trim(p_card);
end;
$$;
grant execute on function public.lookup_card(text) to authenticated;

-- Внутренняя: изменить баланс кошелька и записать операцию
create or replace function public.sault__move(p_user uuid, p_amount bigint, p_kind text, p_note text, p_other uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.wallets set balance = balance + p_amount where user_id = p_user;
  if not found then raise exception 'У пользователя нет кошелька Walt'; end if;
  insert into public.sault_transactions (user_id, amount, kind, note, counterparty) values (p_user, p_amount, p_kind, p_note, p_other);
end;
$$;
revoke execute on function public.sault__move(uuid, bigint, text, text, uuid) from public, anon, authenticated;

-- Перевод — только по номеру карты, по нику нельзя
create or replace function public.sault_transfer(p_card text, p_amount bigint, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); target uuid; my_name text; bal bigint; fee bigint;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'Введите сумму больше нуля'; end if;
  select balance into bal from public.wallets where user_id = me for update;
  if bal is null then raise exception 'Сначала откройте кошелёк Walt'; end if;
  select user_id into target from public.wallets where card_number = trim(p_card);
  if target is null then raise exception 'Карта с таким номером не найдена'; end if;
  if target = me then raise exception 'Нельзя переводить самому себе'; end if;
  if bal < p_amount then raise exception 'Недостаточно Sault'; end if;
  select username into my_name from public.profiles where id = me;
  fee := public.sault__fee(p_amount, 1);
  perform public.sault__move(me, -p_amount, 'transfer', p_note, target);
  perform public.sault__move(target, p_amount - fee, 'transfer', p_note, me);
  perform public.treasury__add(fee, 'fee_transfer', 'Комиссия 1% с перевода', me);
  insert into public.notifications (user_id, kind, body) values (target, 'sault', '@' || my_name || ' перевёл(а) вам ' || (p_amount - fee) || ' Sault');
end;
$$;
grant execute on function public.sault_transfer(text, bigint, text) to authenticated;

-- Счёт (запрос оплаты): получатель увидит его в Mail и сможет оплатить или отказать
create or replace function public.request_payment(p_card text, p_amount bigint, p_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); target uuid; blocked boolean; my_name text; new_id uuid;
begin
  if p_amount is null or p_amount <= 0 then raise exception 'Введите сумму больше нуля'; end if;
  if not exists (select 1 from public.wallets where user_id = me) then raise exception 'Сначала откройте кошелёк Walt'; end if;
  select user_id into target from public.wallets where card_number = trim(p_card);
  if target is null then raise exception 'Карта с таким номером не найдена'; end if;
  if target = me then raise exception 'Нельзя выставить счёт самому себе'; end if;
  select block_payment_requests into blocked from public.profiles where id = target;
  if blocked then raise exception 'Этот пользователь не принимает запросы на оплату'; end if;
  if (select count(*) from public.payment_requests where from_user = me and to_user = target and status = 'pending') >= 3 then
    raise exception 'Слишком много неоплаченных счетов этому пользователю';
  end if;
  select username into my_name from public.profiles where id = me;
  insert into public.payment_requests (from_user, to_user, amount, note) values (me, target, p_amount, nullif(trim(coalesce(p_note, '')), '')) returning id into new_id;
  insert into public.notifications (user_id, kind, body) values (target, 'invoice', '@' || my_name || ' выставил(а) вам счёт на ' || p_amount || ' Sault');
  return new_id;
end;
$$;
grant execute on function public.request_payment(text, bigint, text) to authenticated;

create or replace function public.my_payment_requests()
returns table (id uuid, direction text, other_username text, amount bigint, note text, status text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.id, case when r.to_user = auth.uid() then 'in' else 'out' end,
         p.username, r.amount, r.note, r.status, r.created_at
  from public.payment_requests r
  join public.profiles p on p.id = case when r.to_user = auth.uid() then r.from_user else r.to_user end
  where r.to_user = auth.uid() or r.from_user = auth.uid()
  order by r.created_at desc
  limit 50
$$;
grant execute on function public.my_payment_requests() to authenticated;

create or replace function public.pay_request(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r record; bal bigint; my_name text; fee bigint;
begin
  select * into r from public.payment_requests where id = p_id and to_user = me and status = 'pending' for update;
  if r.id is null then raise exception 'Счёт недоступен'; end if;
  select balance into bal from public.wallets where user_id = me for update;
  if bal is null then raise exception 'Сначала откройте кошелёк Walt'; end if;
  if bal < r.amount then raise exception 'Недостаточно Sault'; end if;
  select username into my_name from public.profiles where id = me;
  fee := public.sault__fee(r.amount, 1);
  perform public.sault__move(me, -r.amount, 'invoice', r.note, r.from_user);
  perform public.sault__move(r.from_user, r.amount - fee, 'invoice', r.note, me);
  perform public.treasury__add(fee, 'fee_transfer', 'Комиссия 1% со счёта', me);
  update public.payment_requests set status = 'paid', responded_at = now() where id = r.id;
  insert into public.notifications (user_id, kind, body) values (r.from_user, 'sault', '@' || my_name || ' оплатил(а) ваш счёт на ' || r.amount || ' Sault');
end;
$$;
grant execute on function public.pay_request(uuid) to authenticated;

create or replace function public.decline_request(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r record; my_name text;
begin
  select * into r from public.payment_requests where id = p_id and to_user = me and status = 'pending' for update;
  if r.id is null then raise exception 'Счёт недоступен'; end if;
  select username into my_name from public.profiles where id = me;
  update public.payment_requests set status = 'declined', responded_at = now() where id = r.id;
  insert into public.notifications (user_id, kind, body) values (r.from_user, 'sault', '@' || my_name || ' отклонил(а) ваш счёт на ' || r.amount || ' Sault');
end;
$$;
grant execute on function public.decline_request(uuid) to authenticated;

create or replace function public.cancel_request(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.payment_requests set status = 'cancelled', responded_at = now() where id = p_id and from_user = auth.uid() and status = 'pending';
end;
$$;
grant execute on function public.cancel_request(uuid) to authenticated;

-- Администрация: выдача Sault (создателю тоже нужно на что-то жить), контроль всех операций, списание при скаме
create or replace function public.admin_grant_sault(p_user uuid, p_amount bigint)
returns bigint language plpgsql security definer set search_path = public as $$
declare total bigint;
begin
  if not public.is_admin() then raise exception 'Недостаточно прав'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Введите сумму больше нуля'; end if;
  perform public.sault__move(p_user, p_amount, 'admin_grant', 'Начисление от администрации', null);
  perform public.log_admin_action(auth.uid(), 'grant_sault', p_user, p_amount || ' Sault');
  select balance into total from public.wallets where user_id = p_user;
  return total;
end;
$$;
grant execute on function public.admin_grant_sault(uuid, bigint) to authenticated;

-- Списание (скам): снимает не больше, чем есть на балансе. Красную метку ставят отдельно (admin_set_badge)
create or replace function public.admin_debit_sault(p_user uuid, p_amount bigint, p_reason text default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare bal bigint; taken bigint;
begin
  if not public.is_admin() then raise exception 'Недостаточно прав'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Введите сумму больше нуля'; end if;
  select balance into bal from public.wallets where user_id = p_user for update;
  if bal is null then raise exception 'У пользователя нет кошелька Walt'; end if;
  taken := least(bal, p_amount);
  if taken > 0 then perform public.sault__move(p_user, -taken, 'admin_debit', coalesce(nullif(trim(p_reason), ''), 'Списание администрацией'), null); end if;
  perform public.log_admin_action(auth.uid(), 'debit_sault', p_user, taken || ' Sault · ' || coalesce(p_reason, ''));
  return taken;
end;
$$;
grant execute on function public.admin_debit_sault(uuid, bigint, text) to authenticated;

-- Все операции (исходящие, оплаты, начисления) для контроля
create or replace function public.admin_list_sault_tx(p_search text default null, p_limit integer default 60, p_offset integer default 0)
returns table (id uuid, username text, counterparty_username text, amount bigint, kind text, note text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Недостаточно прав'; end if;
  return query
    select t.id, p.username, c.username, t.amount, t.kind, t.note, t.created_at
    from public.sault_transactions t
    join public.profiles p on p.id = t.user_id
    left join public.profiles c on c.id = t.counterparty
    where (t.amount < 0 or t.kind = 'admin_grant')
      and (coalesce(p_search, '') = '' or p.username ilike '%' || p_search || '%' or c.username ilike '%' || p_search || '%')
    order by t.created_at desc
    limit greatest(1, least(p_limit, 200)) offset greatest(0, p_offset);
end;
$$;
grant execute on function public.admin_list_sault_tx(text, integer, integer) to authenticated;

-- ---------- Предметы (коллекционные картинки) ----------
create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 60),
  image_url text not null,
  rarity text not null check (rarity in ('rare', 'epic', 'legendary')),
  edition_size integer not null check (edition_size > 0),
  minted integer not null default 0,
  official_price bigint check (official_price is null or official_price >= 0),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists public.item_copies (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.items (id) on delete cascade,
  serial integer not null,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (item_id, serial)
);
create index if not exists item_copies_owner_idx on public.item_copies (owner_id);
create table if not exists public.market_listings (
  id uuid primary key default gen_random_uuid(),
  copy_id uuid not null unique references public.item_copies (id) on delete cascade,
  seller_id uuid not null references public.profiles (id) on delete cascade,
  price bigint not null check (price > 0),
  created_at timestamptz not null default now()
);
create table if not exists public.trade_offers (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null references public.profiles (id) on delete cascade,
  to_user uuid not null references public.profiles (id) on delete cascade,
  give_copies uuid[] not null default '{}',
  give_sault bigint not null default 0 check (give_sault >= 0),
  want_copies uuid[] not null default '{}',
  want_sault bigint not null default 0 check (want_sault >= 0),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  responded_at timestamptz
);
alter table public.items enable row level security;
alter table public.item_copies enable row level security;
alter table public.market_listings enable row level security;
alter table public.trade_offers enable row level security;
drop policy if exists items_read on public.items;
create policy items_read on public.items for select using (auth.uid() is not null);
drop policy if exists copies_read on public.item_copies;
create policy copies_read on public.item_copies for select using (auth.uid() is not null);
drop policy if exists listings_read on public.market_listings;
create policy listings_read on public.market_listings for select using (auth.uid() is not null);
drop policy if exists trades_read on public.trade_offers;
create policy trades_read on public.trade_offers for select using (from_user = auth.uid() or to_user = auth.uid());
grant select on public.items, public.item_copies, public.market_listings, public.trade_offers to authenticated;

-- Картинки предметов загружает только администратор
insert into storage.buckets (id, name, public, file_size_limit)
values ('items', 'items', true, 3145728)
on conflict (id) do nothing;
drop policy if exists items_bucket_read on storage.objects;
create policy items_bucket_read on storage.objects for select using (bucket_id = 'items');
-- (определение здесь, чтобы первый запуск файла не падал: ниже оно повторяется)
create or replace function public.can_treasury()
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  return public.is_admin() or public.is_staff();
end $$;
grant execute on function public.can_treasury() to authenticated;
drop policy if exists items_bucket_admin_insert on storage.objects;
create policy items_bucket_admin_insert on storage.objects for insert with check (bucket_id = 'items' and public.can_treasury());

create or replace function public.admin_create_item(p_name text, p_image_url text, p_rarity text, p_edition integer, p_price bigint)
returns uuid language plpgsql security definer set search_path = public as $$
declare new_id uuid;
begin
  if not public.can_treasury() then raise exception 'Недостаточно прав'; end if;
  insert into public.items (name, image_url, rarity, edition_size, official_price, created_by)
  values (trim(p_name), p_image_url, p_rarity, p_edition, p_price, auth.uid()) returning id into new_id;
  perform public.log_admin_action(auth.uid(), 'create_item', null, trim(p_name) || ' · тираж ' || p_edition);
  return new_id;
end;
$$;
grant execute on function public.admin_create_item(text, text, text, integer, bigint) to authenticated;

-- Официальная покупка у администрации (Sault сгорают)
create or replace function public.buy_official(p_item uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); it record; bal bigint; copy_id uuid;
begin
  select * into it from public.items where id = p_item for update;
  if it.id is null or it.official_price is null then raise exception 'Предмет не продаётся в магазине'; end if;
  if it.minted >= it.edition_size then raise exception 'Тираж закончился'; end if;
  select balance into bal from public.wallets where user_id = me for update;
  if bal is null then raise exception 'Сначала откройте кошелёк Walt'; end if;
  if bal < it.official_price then raise exception 'Недостаточно Sault'; end if;
  update public.items set minted = minted + 1 where id = it.id;
  insert into public.item_copies (item_id, serial, owner_id) values (it.id, it.minted + 1, me) returning id into copy_id;
  if it.official_price > 0 then
    perform public.sault__move(me, -it.official_price, 'shop_buy', it.name, null);
    perform public.treasury__add(it.official_price, 'shop', it.name, me);
  end if;
  return copy_id;
end;
$$;
grant execute on function public.buy_official(uuid) to authenticated;

create or replace function public.list_copy(p_copy uuid, p_price bigint)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); new_id uuid;
begin
  if p_price is null or p_price <= 0 then raise exception 'Укажите цену больше нуля'; end if;
  if not exists (select 1 from public.wallets where user_id = me) then raise exception 'Сначала откройте кошелёк Walt'; end if;
  if not exists (select 1 from public.item_copies where id = p_copy and owner_id = me) then raise exception 'Это не ваш предмет'; end if;
  if exists (select 1 from public.market_listings where copy_id = p_copy) then raise exception 'Предмет уже выставлен'; end if;
  insert into public.market_listings (copy_id, seller_id, price) values (p_copy, me, p_price) returning id into new_id;
  return new_id;
end;
$$;
grant execute on function public.list_copy(uuid, bigint) to authenticated;

create or replace function public.cancel_listing(p_listing uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from public.market_listings where id = p_listing and seller_id = auth.uid();
end;
$$;
grant execute on function public.cancel_listing(uuid) to authenticated;

create or replace function public.buy_listing(p_listing uuid)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); l record; bal bigint; nm text; buyer_name text; fee bigint;
begin
  select * into l from public.market_listings where id = p_listing for update;
  if l.id is null then raise exception 'Лот уже продан или снят'; end if;
  if l.seller_id = me then raise exception 'Это ваш лот'; end if;
  select balance into bal from public.wallets where user_id = me for update;
  if bal is null then raise exception 'Сначала откройте кошелёк Walt'; end if;
  select username into buyer_name from public.profiles where id = me;
  if bal < l.price then raise exception 'Недостаточно Sault'; end if;
  select i.name into nm from public.item_copies c join public.items i on i.id = c.item_id where c.id = l.copy_id;
  fee := public.sault__fee(l.price, 3);
  perform public.sault__move(me, -l.price, 'market_buy', nm, l.seller_id);
  perform public.sault__move(l.seller_id, l.price - fee, 'market_sale', nm, me);
  perform public.treasury__add(fee, 'fee_market', 'Комиссия 3% · ' || nm, me);
  update public.item_copies set owner_id = me where id = l.copy_id;
  delete from public.market_listings where id = l.id;
  insert into public.notifications (user_id, kind, body) values (l.seller_id, 'market', '@' || buyer_name || ' купил(а) «' || nm || '» за ' || l.price || ' Sault');
end;
$$;
grant execute on function public.buy_listing(uuid) to authenticated;

create or replace function public.market_search(p_search text default null, p_rarity text default null, p_sort text default 'new', p_limit integer default 40, p_offset integer default 0)
returns table (listing_id uuid, price bigint, copy_id uuid, serial integer, item_id uuid, name text, image_url text, rarity text,
               edition_size integer, seller_id uuid, seller_username text)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Нужно войти'; end if;
  return query
    select l.id, l.price, c.id, c.serial, i.id, i.name, i.image_url, i.rarity, i.edition_size, l.seller_id, p.username
    from public.market_listings l
    join public.item_copies c on c.id = l.copy_id
    join public.items i on i.id = c.item_id
    join public.profiles p on p.id = l.seller_id
    where (coalesce(p_search, '') = '' or i.name ilike '%' || p_search || '%' or p.username ilike '%' || p_search || '%')
      and (coalesce(p_rarity, '') = '' or i.rarity = p_rarity)
    order by
      case when p_sort = 'price_asc' then l.price end asc,
      case when p_sort = 'price_desc' then l.price end desc,
      case when p_sort = 'rarity' then (case i.rarity when 'legendary' then 3 when 'epic' then 2 else 1 end) end desc,
      l.created_at desc
    limit greatest(1, least(p_limit, 100)) offset greatest(0, p_offset);
end;
$$;
grant execute on function public.market_search(text, text, text, integer, integer) to authenticated;

-- Мои предметы (+ выставлены ли на продажу)
create or replace function public.my_inventory()
returns table (copy_id uuid, serial integer, item_id uuid, name text, image_url text, rarity text, edition_size integer, listing_id uuid, listing_price bigint)
language sql stable security definer set search_path = public as $$
  select c.id, c.serial, i.id, i.name, i.image_url, i.rarity, i.edition_size, l.id, l.price
  from public.item_copies c
  join public.items i on i.id = c.item_id
  left join public.market_listings l on l.copy_id = c.id
  where c.owner_id = auth.uid()
  order by c.created_at desc
$$;
grant execute on function public.my_inventory() to authenticated;

-- Карточки предметов по id копий (для обменов) вместе с владельцем
create or replace function public.copies_info(p_ids uuid[])
returns table (copy_id uuid, serial integer, name text, image_url text, rarity text, edition_size integer, owner_id uuid)
language sql stable security definer set search_path = public as $$
  select c.id, c.serial, i.name, i.image_url, i.rarity, i.edition_size, c.owner_id
  from public.item_copies c join public.items i on i.id = c.item_id
  where c.id = any (p_ids)
$$;
grant execute on function public.copies_info(uuid[]) to authenticated;

-- Предметы любого пользователя (для составления обмена)
create or replace function public.user_inventory(p_username text)
returns table (copy_id uuid, serial integer, name text, image_url text, rarity text, edition_size integer, listed boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.serial, i.name, i.image_url, i.rarity, i.edition_size, exists (select 1 from public.market_listings l where l.copy_id = c.id)
  from public.item_copies c
  join public.items i on i.id = c.item_id
  join public.profiles p on p.id = c.owner_id
  where lower(p.username) = lower(trim(both '@' from p_username))
  order by c.created_at desc
$$;
grant execute on function public.user_inventory(text) to authenticated;

-- ---------- Обмены (предмет за предмет и/или за Sault) ----------
create or replace function public.create_trade(p_to_username text, p_give uuid[], p_give_sault bigint, p_want uuid[], p_want_sault bigint)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); target uuid; my_name text; new_id uuid; cid uuid;
begin
  select id into target from public.profiles where lower(username) = lower(trim(both '@' from p_to_username));
  if target is null then raise exception 'Пользователь не найден'; end if;
  if target = me then raise exception 'Нельзя меняться с самим собой'; end if;
  if coalesce(array_length(p_give, 1), 0) + coalesce(array_length(p_want, 1), 0) + coalesce(p_give_sault, 0) + coalesce(p_want_sault, 0) = 0 then
    raise exception 'Пустое предложение';
  end if;
  foreach cid in array coalesce(p_give, '{}') loop
    if not exists (select 1 from public.item_copies where id = cid and owner_id = me) then raise exception 'Вы предлагаете не свой предмет'; end if;
    if exists (select 1 from public.market_listings where copy_id = cid) then raise exception 'Снимите предмет с продажи, чтобы обменять его'; end if;
  end loop;
  foreach cid in array coalesce(p_want, '{}') loop
    if not exists (select 1 from public.item_copies where id = cid and owner_id = target) then raise exception 'Этого предмета нет у собеседника'; end if;
  end loop;
  select username into my_name from public.profiles where id = me;
  insert into public.trade_offers (from_user, to_user, give_copies, give_sault, want_copies, want_sault)
  values (me, target, coalesce(p_give, '{}'), coalesce(p_give_sault, 0), coalesce(p_want, '{}'), coalesce(p_want_sault, 0)) returning id into new_id;
  insert into public.notifications (user_id, kind, body) values (target, 'trade', '@' || my_name || ' предлагает вам обмен');
  return new_id;
end;
$$;
grant execute on function public.create_trade(text, uuid[], bigint, uuid[], bigint) to authenticated;

create or replace function public.respond_trade(p_trade uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); t record; cid uuid; my_name text; from_bal bigint; to_bal bigint; fee bigint;
begin
  select * into t from public.trade_offers where id = p_trade and to_user = me and status = 'pending' for update;
  if t.id is null then raise exception 'Предложение недоступно'; end if;
  select username into my_name from public.profiles where id = me;
  if not p_accept then
    update public.trade_offers set status = 'declined', responded_at = now() where id = t.id;
    insert into public.notifications (user_id, kind, body) values (t.from_user, 'trade', '@' || my_name || ' отклонил(а) обмен');
    return;
  end if;
  foreach cid in array t.give_copies loop
    if not exists (select 1 from public.item_copies where id = cid and owner_id = t.from_user) or exists (select 1 from public.market_listings where copy_id = cid) then
      raise exception 'Предложение устарело: предмет изменился';
    end if;
  end loop;
  foreach cid in array t.want_copies loop
    if not exists (select 1 from public.item_copies where id = cid and owner_id = me) or exists (select 1 from public.market_listings where copy_id = cid) then
      raise exception 'Снимите предмет с продажи или он уже не ваш';
    end if;
  end loop;
  from_bal := coalesce((select balance from public.wallets where user_id = t.from_user for update), -1);
  to_bal := coalesce((select balance from public.wallets where user_id = me for update), -1);
  if t.give_sault > 0 and from_bal < t.give_sault then raise exception 'У собеседника уже не хватает Sault'; end if;
  if t.want_sault > 0 and to_bal < t.want_sault then raise exception 'Недостаточно Sault'; end if;
  update public.item_copies set owner_id = me where id = any (t.give_copies);
  update public.item_copies set owner_id = t.from_user where id = any (t.want_copies);
  if t.give_sault > 0 then
    fee := public.sault__fee(t.give_sault, 1);
    perform public.sault__move(t.from_user, -t.give_sault, 'trade', 'Обмен', me);
    perform public.sault__move(me, t.give_sault - fee, 'trade', 'Обмен', t.from_user);
    perform public.treasury__add(fee, 'fee_transfer', 'Комиссия 1% с обмена', t.from_user);
  end if;
  if t.want_sault > 0 then
    fee := public.sault__fee(t.want_sault, 1);
    perform public.sault__move(me, -t.want_sault, 'trade', 'Обмен', t.from_user);
    perform public.sault__move(t.from_user, t.want_sault - fee, 'trade', 'Обмен', me);
    perform public.treasury__add(fee, 'fee_transfer', 'Комиссия 1% с обмена', me);
  end if;
  update public.trade_offers set status = 'accepted', responded_at = now() where id = t.id;
  insert into public.notifications (user_id, kind, body) values (t.from_user, 'trade', '@' || my_name || ' принял(а) обмен');
end;
$$;
grant execute on function public.respond_trade(uuid, boolean) to authenticated;

create or replace function public.cancel_trade(p_trade uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.trade_offers set status = 'cancelled', responded_at = now() where id = p_trade and from_user = auth.uid() and status = 'pending';
end;
$$;
grant execute on function public.cancel_trade(uuid) to authenticated;

-- Мои обмены с никами сторон
create or replace function public.my_trades()
returns table (id uuid, from_user uuid, from_username text, to_user uuid, to_username text, give_copies uuid[], give_sault bigint,
               want_copies uuid[], want_sault bigint, status text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select t.id, t.from_user, f.username, t.to_user, o.username, t.give_copies, t.give_sault, t.want_copies, t.want_sault, t.status, t.created_at
  from public.trade_offers t
  join public.profiles f on f.id = t.from_user
  join public.profiles o on o.id = t.to_user
  where t.from_user = auth.uid() or t.to_user = auth.uid()
  order by t.created_at desc
  limit 60
$$;
grant execute on function public.my_trades() to authenticated;



-- ============================================================
-- ОБНОВЛЕНИЕ 1.3.1: служебная панель, казна, карта Walt, «Моя музыка», видеосообщения, звонки
-- ============================================================

-- ---------- Служебная панель (модераторы казны) ----------
create table if not exists public.app_staff (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  granted_at timestamptz not null default now()
);
alter table public.app_staff enable row level security;
drop policy if exists staff_select_own on public.app_staff;
create policy staff_select_own on public.app_staff for select using (user_id = auth.uid());
grant select on public.app_staff to authenticated;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.app_staff where user_id = auth.uid())
$$;
grant execute on function public.is_staff() to authenticated;

-- Доступ к казне и созданию предметов: администратор или модератор (служебная панель)
create or replace function public.can_treasury()
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or public.is_staff()
$$;
grant execute on function public.can_treasury() to authenticated;

-- Одноразовый ключ служебной панели (хранится только хэш)
insert into public.activation_codes (code_hash, role) values ('f53d67e3bea5061554991b0939c93f323e6ff64258e6a9fc187fb174d9299653', 'staff')
  on conflict (code_hash) do nothing;

create or replace function public.redeem_activation_code(p_code text)
returns text language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); norm text; h text; c record; fails integer;
begin
  if me is null then return 'invalid'; end if;
  select count(*) into fails from public.activation_attempts
    where user_id = me and success = false and created_at > now() - interval '15 minutes';
  if fails >= 5 then return 'too_many'; end if;

  norm := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  h := encode(sha256(convert_to(norm, 'UTF8')), 'hex');
  select * into c from public.activation_codes where code_hash = h for update;
  if c is null then
    insert into public.activation_attempts (user_id, success) values (me, false);
    return 'invalid';
  end if;
  if c.redeemed_at is not null then
    insert into public.activation_attempts (user_id, success) values (me, false);
    return 'used';
  end if;
  update public.activation_codes set redeemed_by = me, redeemed_at = now() where code_hash = h;
  if c.role = 'admin' then
    insert into public.app_admins (user_id) values (me) on conflict do nothing;
  elsif c.role = 'staff' then
    insert into public.app_staff (user_id) values (me) on conflict do nothing;
  end if;
  insert into public.activation_attempts (user_id, success) values (me, true);
  perform public.log_admin_action(me, 'activate', me, 'активация кода');
  return 'ok';
end;
$$;
grant execute on function public.redeem_activation_code(text) to authenticated;

-- Администратор может назначать и снимать модераторов
create or replace function public.admin_set_staff(p_user uuid, p_on boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Недостаточно прав'; end if;
  if p_on then insert into public.app_staff (user_id) values (p_user) on conflict do nothing;
  else delete from public.app_staff where user_id = p_user; end if;
  perform public.log_admin_action(auth.uid(), 'staff', p_user, case when p_on then 'назначен' else 'снят' end);
end;
$$;
grant execute on function public.admin_set_staff(uuid, boolean) to authenticated;

create or replace function public.is_user_staff(p_user uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Недостаточно прав'; end if;
  return exists (select 1 from public.app_staff where user_id = p_user);
end;
$$;
grant execute on function public.is_user_staff(uuid) to authenticated;

-- ---------- Казна ----------
create table if not exists public.treasury (
  id boolean primary key default true check (id),
  balance bigint not null default 0 check (balance >= 0)
);
insert into public.treasury (id) values (true) on conflict do nothing;
create table if not exists public.treasury_transactions (
  id uuid primary key default gen_random_uuid(),
  amount bigint not null,
  kind text not null,
  note text,
  user_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists treasury_tx_idx on public.treasury_transactions (created_at desc);
alter table public.treasury enable row level security;
alter table public.treasury_transactions enable row level security;
drop policy if exists treasury_staff_read on public.treasury;
create policy treasury_staff_read on public.treasury for select using (public.can_treasury());
drop policy if exists treasury_tx_staff_read on public.treasury_transactions;
create policy treasury_tx_staff_read on public.treasury_transactions for select using (public.can_treasury());
grant select on public.treasury, public.treasury_transactions to authenticated;

-- Комиссия, округление вверх; для суммы 1 комиссии нет
create or replace function public.sault__fee(p_amount bigint, p_percent integer)
returns bigint language sql immutable as $$
  select case when p_amount < 2 then 0 else ceil(p_amount * p_percent / 100.0)::bigint end
$$;

create or replace function public.treasury__add(p_amount bigint, p_kind text, p_note text, p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_amount = 0 then return; end if;
  update public.treasury set balance = balance + p_amount where id;
  insert into public.treasury_transactions (amount, kind, note, user_id) values (p_amount, p_kind, p_note, p_user);
end;
$$;
revoke execute on function public.treasury__add(bigint, text, text, uuid) from public, anon, authenticated;
revoke execute on function public.sault__fee(bigint, integer) from public, anon;

-- Выплата из казны на кошелёк (создателю нужно на что-то жить)
create or replace function public.treasury_payout(p_user uuid, p_amount bigint, p_note text default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare bal bigint;
begin
  if not public.can_treasury() then raise exception 'Недостаточно прав'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Введите сумму больше нуля'; end if;
  select balance into bal from public.treasury where id for update;
  if bal < p_amount then raise exception 'В казне недостаточно Sault'; end if;
  perform public.sault__move(p_user, p_amount, 'treasury_payout', coalesce(nullif(trim(p_note), ''), 'Выплата из казны'), null);
  perform public.treasury__add(-p_amount, 'payout', coalesce(nullif(trim(p_note), ''), 'Выплата'), p_user);
  perform public.log_admin_action(auth.uid(), 'treasury_payout', p_user, p_amount || ' Sault');
  return bal - p_amount;
end;
$$;
grant execute on function public.treasury_payout(uuid, bigint, text) to authenticated;

-- История казны с никами
create or replace function public.treasury_history(p_limit integer default 80)
returns table (id uuid, amount bigint, kind text, note text, username text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_treasury() then raise exception 'Недостаточно прав'; end if;
  return query
    select t.id, t.amount, t.kind, t.note, p.username, t.created_at
    from public.treasury_transactions t left join public.profiles p on p.id = t.user_id
    order by t.created_at desc limit greatest(1, least(p_limit, 300));
end;
$$;
grant execute on function public.treasury_history(integer) to authenticated;

-- ---------- Карта Walt: имя на карте ----------
alter table public.wallets add column if not exists card_name text check (card_name is null or length(card_name) <= 24);
create or replace function public.update_wallet(p_color text, p_name text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.wallets set color = coalesce(p_color, color), card_name = nullif(trim(coalesce(p_name, '')), '') where user_id = auth.uid();
end;
$$;
grant execute on function public.update_wallet(text, text) to authenticated;

-- ---------- «Моя музыка» ----------
create table if not exists public.music_tracks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  artist text not null default '',
  url text not null,
  duration_seconds integer,
  created_at timestamptz not null default now()
);
create table if not exists public.playlists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 60),
  is_public boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.playlist_tracks (
  playlist_id uuid not null references public.playlists (id) on delete cascade,
  track_id uuid not null references public.music_tracks (id) on delete cascade,
  position integer not null default 0,
  primary key (playlist_id, track_id)
);
alter table public.music_tracks enable row level security;
alter table public.playlists enable row level security;
alter table public.playlist_tracks enable row level security;

drop policy if exists playlists_read on public.playlists;
create policy playlists_read on public.playlists for select using (owner_id = auth.uid() or is_public);
drop policy if exists playlists_write on public.playlists;
create policy playlists_write on public.playlists for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists pltracks_read on public.playlist_tracks;
create policy pltracks_read on public.playlist_tracks for select
  using (exists (select 1 from public.playlists p where p.id = playlist_id and (p.owner_id = auth.uid() or p.is_public)));
drop policy if exists pltracks_write on public.playlist_tracks;
create policy pltracks_write on public.playlist_tracks for all
  using (exists (select 1 from public.playlists p where p.id = playlist_id and p.owner_id = auth.uid()))
  with check (exists (select 1 from public.playlists p where p.id = playlist_id and p.owner_id = auth.uid()));
drop policy if exists tracks_read on public.music_tracks;
create policy tracks_read on public.music_tracks for select
  using (user_id = auth.uid() or exists (
    select 1 from public.playlist_tracks pt join public.playlists p on p.id = pt.playlist_id where pt.track_id = music_tracks.id and p.is_public));
drop policy if exists tracks_write on public.music_tracks;
create policy tracks_write on public.music_tracks for all using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on public.music_tracks, public.playlists, public.playlist_tracks to authenticated;

insert into storage.buckets (id, name, public, file_size_limit)
values ('music', 'music', true, 52428800)
on conflict (id) do nothing;
drop policy if exists music_read on storage.objects;
create policy music_read on storage.objects for select using (bucket_id = 'music');
drop policy if exists music_insert_own on storage.objects;
create policy music_insert_own on storage.objects for insert with check (bucket_id = 'music' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists music_delete_own on storage.objects;
create policy music_delete_own on storage.objects for delete using (bucket_id = 'music' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- Видеосообщения (кружки) ----------
alter table public.messages drop constraint if exists messages_message_type_check;
alter table public.messages add constraint messages_message_type_check
  check (message_type in ('text', 'voice', 'image', 'video', 'file', 'sticker', 'video_note'));

-- ---------- Звонки: только друзьям ----------
create or replace function public.call_allowed(p_other uuid)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null or p_other = me then return false; end if;
  if not public.can_use_app(me) or not public.can_use_app(p_other) then return false; end if;
  if exists (select 1 from public.blocked_users where (blocker_id = me and blocked_id = p_other) or (blocker_id = p_other and blocked_id = me)) then return false; end if;
  return exists (select 1 from public.friend_requests where status = 'accepted'
    and ((from_user = me and to_user = p_other) or (from_user = p_other and to_user = me)));
end;
$$;
grant execute on function public.call_allowed(uuid) to authenticated;



-- Сигнализация звонков (WebRTC). Писать может только настоящий отправитель и только другу — подделать звонок нельзя.
create table if not exists public.call_signals (
  id uuid primary key default gen_random_uuid(),
  call_id uuid not null,
  from_user uuid not null references public.profiles (id) on delete cascade,
  to_user uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('invite', 'answer', 'ice', 'hangup', 'decline', 'busy')),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists call_signals_to_idx on public.call_signals (to_user, created_at);
alter table public.call_signals enable row level security;
drop policy if exists call_signals_insert on public.call_signals;
create policy call_signals_insert on public.call_signals for insert with check (from_user = auth.uid() and public.call_allowed(to_user));
drop policy if exists call_signals_select on public.call_signals;
create policy call_signals_select on public.call_signals for select using (to_user = auth.uid() or from_user = auth.uid());
drop policy if exists call_signals_delete on public.call_signals;
create policy call_signals_delete on public.call_signals for delete using (to_user = auth.uid() or from_user = auth.uid());
grant select, insert, delete on public.call_signals to authenticated;
do $$ begin
  alter publication supabase_realtime add table public.call_signals;
exception when duplicate_object then null; when undefined_object then null;
end $$;


notify pgrst, 'reload schema';


-- ============================================================
-- v1.5: архив чатов, «Избранное», пересылка, подтверждение почты
-- ============================================================

-- 1) Архив: у каждого участника своя пометка (скрывает чат из общего списка только у него)
alter table public.chat_participants add column if not exists archived boolean not null default false;

create or replace function public.set_chat_archived(p_chat uuid, p_archived boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.chat_participants set archived = p_archived where chat_id = p_chat and user_id = auth.uid();
end; $$;
grant execute on function public.set_chat_archived(uuid, boolean) to authenticated;

-- 2) «Избранное»: личный чат, в котором только вы
alter table public.chats drop constraint if exists chats_type_check;
alter table public.chats add constraint chats_type_check check (type in ('direct', 'group', 'channel', 'saved'));

create or replace function public.get_saved_chat()
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); cid uuid;
begin
  if me is null then raise exception 'Нужно войти'; end if;
  select c.id into cid from public.chats c
    join public.chat_participants p on p.chat_id = c.id and p.user_id = me
    where c.type = 'saved' and c.created_by = me limit 1;
  if cid is null then
    insert into public.chats (type, title, created_by) values ('saved', 'Избранное', me) returning id into cid;
    insert into public.chat_participants (chat_id, user_id) values (cid, me);
  end if;
  return cid;
end; $$;
grant execute on function public.get_saved_chat() to authenticated;

-- 3) Пересылка: помним, чьё исходное сообщение
alter table public.messages add column if not exists fwd_from_id uuid;
alter table public.messages add column if not exists fwd_from_name text;

-- 4) Подтверждение почты (не мешает пользоваться аккаунтом, но неподтверждённые удаляются через 7 дней)
alter table public.profiles add column if not exists email_verified boolean not null default true;  -- у существующих аккаунтов — подтверждено
alter table public.profiles add column if not exists verify_deadline timestamptz;
alter table public.profiles alter column email_verified set default false;                            -- у новых — нет
alter table public.profiles alter column verify_deadline set default (now() + interval '7 days');

-- Подтвердилась ссылкой из письма (если в Supabase включено «Confirm email») — отмечаем сразу
create or replace function public.on_email_confirmed()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.email_confirmed_at is null and new.email_confirmed_at is not null then
    update public.profiles set email_verified = true, verify_deadline = null where id = new.id;
  end if;
  return new;
end; $$;
drop trigger if exists on_auth_email_confirmed on auth.users;
create trigger on_auth_email_confirmed after update of email_confirmed_at on auth.users
  for each row execute procedure public.on_email_confirmed();

-- Подтверждение кодом: работает только если вход только что выполнен по одноразовому коду из письма
create or replace function public.confirm_my_email()
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not exists (
    select 1 from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) a
    where (a ->> 'method') in ('otp', 'email', 'email/signup', 'magiclink')
      and coalesce((a ->> 'timestamp')::bigint, 0) > extract(epoch from now())::bigint - 900
  ) then
    raise exception 'Код из письма не подтверждён';
  end if;
  update public.profiles set email_verified = true, verify_deadline = null where id = auth.uid();
  return true;
end; $$;
grant execute on function public.confirm_my_email() to authenticated;

-- Удаление неподтверждённых аккаунтов по истечении срока
create or replace function public.purge_unverified_accounts()
returns integer language plpgsql security definer set search_path = public, auth as $$
declare n integer;
begin
  with gone as (
    delete from auth.users where id in (
      select id from public.profiles where email_verified = false and verify_deadline is not null and verify_deadline < now()
    ) returning 1
  ) select count(*) into n from gone;
  return n;
end; $$;
revoke all on function public.purge_unverified_accounts() from public, anon, authenticated;

-- Ежедневный запуск (если в проекте включено расширение pg_cron: Database → Extensions → pg_cron)
do $$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule('findly-purge-unverified') where exists (select 1 from cron.job where jobname = 'findly-purge-unverified');
  perform cron.schedule('findly-purge-unverified', '17 3 * * *', 'select public.purge_unverified_accounts()');
exception when others then
  raise notice 'pg_cron не включён — неподтверждённые аккаунты не будут удаляться автоматически (%).', sqlerrm;
end $$;

-- 5) Регистрация БЕЗ настроек в панели Supabase ---------------------------------------------
-- Аккаунт сразу считается «подтверждённым» для входа (не нужно искать «Confirm email» в панели).
-- Настоящее подтверждение почты Findly ведёт сам: profiles.email_verified (красная плашка + удаление через 7 дней).
create or replace function public.autoconfirm_new_user()
returns trigger language plpgsql security definer set search_path = public, auth as $$
begin
  if new.email_confirmed_at is null then new.email_confirmed_at := now(); end if;
  return new;
end; $$;
drop trigger if exists autoconfirm_new_user on auth.users;
create trigger autoconfirm_new_user before insert on auth.users
  for each row execute procedure public.autoconfirm_new_user();

-- Те, кто раньше зарегистрировался и не смог войти из-за подтверждения: открываем вход, но оставляем плашку «не подтверждён»
do $$
declare ids uuid[];
begin
  select array_agg(id) into ids from auth.users where email_confirmed_at is null;
  if ids is not null then
    update auth.users set email_confirmed_at = now() where id = any(ids);
    update public.profiles set email_verified = false, verify_deadline = now() + interval '7 days' where id = any(ids);
  end if;
end $$;

-- 6) Код подтверждения на почту — полностью из SQL (без настроек панели Supabase) --------------
-- Письмо с 6-значным кодом отправляет сама база через бесплатный Brevo (https://www.brevo.com, 300 писем/день).
-- Код каждый раз НОВЫЙ случайный, живёт 15 минут, 5 попыток, в базе хранится только его хэш.
-- Пока ключ Brevo не вписан (см. конец файла), приложение шлёт обычную ссылку Supabase, как раньше.
do $$ begin create extension if not exists pg_net; exception when others then raise notice 'pg_net не включён: Database → Extensions → pg_net (%)', sqlerrm; end $$;

create table if not exists public.mail_settings (
  id int primary key default 1 check (id = 1),
  brevo_api_key text,
  sender_email text,
  sender_name text not null default 'Findly'
);
create table if not exists public.email_codes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts int not null default 0,
  sent_at timestamptz not null default now()
);
alter table public.mail_settings enable row level security;   -- без политик: клиенты не видят ключ
alter table public.email_codes enable row level security;
revoke all on public.mail_settings from anon, authenticated;
revoke all on public.email_codes from anon, authenticated;

create or replace function public.request_email_code()
returns boolean language plpgsql security definer set search_path = public, extensions, net as $$
declare
  uid uuid := auth.uid(); mail text; code text; s public.mail_settings; last_sent timestamptz;
begin
  if uid is null then raise exception 'Нужно войти в аккаунт'; end if;
  if exists (select 1 from public.profiles where id = uid and email_verified) then return true; end if;
  select sent_at into last_sent from public.email_codes where user_id = uid;
  if last_sent is not null and last_sent > now() - interval '55 seconds' then
    raise exception 'Подождите минуту перед повторной отправкой';
  end if;
  select * into s from public.mail_settings where id = 1;
  if s.brevo_api_key is null or s.sender_email is null then raise exception 'MAIL_NOT_CONFIGURED'; end if;
  select email into mail from auth.users where id = uid;
  code := ((abs(('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))::bit(32)::bigint) % 900000) + 100000)::text;
  insert into public.email_codes (user_id, code_hash, expires_at, attempts, sent_at)
  values (uid, encode(sha256(convert_to(code || ':' || uid::text, 'utf8')), 'hex'), now() + interval '15 minutes', 0, now())
  on conflict (user_id) do update set code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0, sent_at = now();
  perform net.http_post(
    url := 'https://api.brevo.com/v3/smtp/email',
    headers := jsonb_build_object('api-key', s.brevo_api_key, 'content-type', 'application/json', 'accept', 'application/json'),
    body := jsonb_build_object(
      'sender', jsonb_build_object('name', s.sender_name, 'email', s.sender_email),
      'to', jsonb_build_array(jsonb_build_object('email', mail)),
      'subject', 'Код подтверждения Findly: ' || code,
      'htmlContent', '<div style="font-family:Arial,sans-serif"><p>Ваш код подтверждения Findly:</p><p style="font-size:34px;font-weight:700;letter-spacing:8px">' || code || '</p><p>Код действует 15 минут. Если это были не вы — просто проигнорируйте письмо.</p></div>'
    )
  );
  return true;
end; $$;
grant execute on function public.request_email_code() to authenticated;

create or replace function public.confirm_email_code(p_code text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
declare uid uuid := auth.uid(); r public.email_codes;
begin
  if uid is null then raise exception 'Нужно войти в аккаунт'; end if;
  select * into r from public.email_codes where user_id = uid for update;
  if not found or r.expires_at < now() then raise exception 'Код просрочен — запросите новый'; end if;
  if r.attempts >= 5 then raise exception 'Слишком много попыток — запросите новый код'; end if;
  if r.code_hash <> encode(sha256(convert_to(trim(coalesce(p_code, '')) || ':' || uid::text, 'utf8')), 'hex') then
    update public.email_codes set attempts = attempts + 1 where user_id = uid;
    raise exception 'Неверный код';
  end if;
  update public.profiles set email_verified = true, verify_deadline = null where id = uid;
  delete from public.email_codes where user_id = uid;
  return true;
end; $$;
grant execute on function public.confirm_email_code(text) to authenticated;

-- === ОДИН РАЗ: впишите ключ Brevo (уберите «--» в начале трёх строк и замените значения) ===
-- Brevo → Senders & IP → Senders → добавить и подтвердить вашу почту; SMTP & API → API Keys → создать ключ.
-- insert into public.mail_settings (id, brevo_api_key, sender_email, sender_name)
-- values (1, 'xkeysib-ВАШ_КЛЮЧ', 'ваша_подтверждённая@почта.com', 'Findly')
-- on conflict (id) do update set brevo_api_key = excluded.brevo_api_key, sender_email = excluded.sender_email, sender_name = excluded.sender_name;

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

-- ============================================================
-- v1.6.2: короткие номера для ссылок форума (/forum/thread/17)
-- ============================================================
alter table public.forum_topics  add column if not exists num bigint generated by default as identity;
alter table public.forum_threads add column if not exists num bigint generated by default as identity;
alter table public.forum_posts   add column if not exists num bigint generated by default as identity;
create unique index if not exists forum_topics_num_key  on public.forum_topics (num);
create unique index if not exists forum_threads_num_key on public.forum_threads (num);
create unique index if not exists forum_posts_num_key   on public.forum_posts (num);

drop function if exists public.forum_list_topics();
create or replace function public.forum_list_topics()
returns table (id uuid, num bigint, title text, description text, created_by uuid, author text, closed boolean, pinned boolean, created_at timestamptz, thread_count bigint, last_activity timestamptz)
language sql stable security definer set search_path = public as $$
  select t.id, t.num, t.title, t.description, t.created_by, p.username, t.closed, t.pinned, t.created_at,
         (select count(*) from public.forum_threads th where th.topic_id = t.id),
         coalesce((select max(th.last_post_at) from public.forum_threads th where th.topic_id = t.id), t.created_at)
  from public.forum_topics t join public.profiles p on p.id = t.created_by
  where auth.uid() is not null and public.can_use_app(auth.uid())
  order by t.pinned desc, 11 desc
$$;
grant execute on function public.forum_list_topics() to authenticated;

drop function if exists public.forum_list_threads(uuid);
create or replace function public.forum_list_threads(p_topic uuid)
returns table (id uuid, num bigint, topic_id uuid, title text, body text, attachments jsonb, created_by uuid, author text, author_avatar text, closed boolean, pinned boolean, created_at timestamptz, last_post_at timestamptz, post_count int)
language sql stable security definer set search_path = public as $$
  select th.id, th.num, th.topic_id, th.title, th.body, th.attachments, th.created_by, p.username, p.avatar_url, th.closed, th.pinned, th.created_at, th.last_post_at, th.post_count
  from public.forum_threads th join public.profiles p on p.id = th.created_by
  where th.topic_id = p_topic and auth.uid() is not null and public.can_use_app(auth.uid())
  order by th.pinned desc, th.last_post_at desc
$$;
grant execute on function public.forum_list_threads(uuid) to authenticated;

drop function if exists public.forum_list_posts(uuid);
create or replace function public.forum_list_posts(p_thread uuid)
returns table (id uuid, num bigint, author_id uuid, author text, author_name text, author_avatar text, author_verified boolean, content text, attachments jsonb, reply_to uuid, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select fp.id, fp.num, fp.author_id, p.username, trim(coalesce(p.first_name, '') || ' ' || coalesce(p.last_name, '')), p.avatar_url, coalesce(p.is_verified, false),
         fp.content, fp.attachments, fp.reply_to, fp.created_at
  from public.forum_posts fp join public.profiles p on p.id = fp.author_id
  where fp.thread_id = p_thread and auth.uid() is not null and public.can_use_app(auth.uid())
  order by fp.created_at
$$;
grant execute on function public.forum_list_posts(uuid) to authenticated;

-- Ссылка вида /forum/thread/17 → какую тему/тред/сообщение открыть
create or replace function public.forum_resolve(p_kind text, p_num bigint)
returns table (topic_id uuid, thread_id uuid, post_id uuid)
language sql stable security definer set search_path = public as $$
  select * from (
    select t.id, null::uuid, null::uuid from public.forum_topics t where p_kind = 'topic' and t.num = p_num
    union all
    select th.topic_id, th.id, null::uuid from public.forum_threads th where p_kind = 'thread' and th.num = p_num
    union all
    select th.topic_id, fp.thread_id, fp.id from public.forum_posts fp join public.forum_threads th on th.id = fp.thread_id where p_kind = 'post' and fp.num = p_num
  ) r
  where auth.uid() is not null and public.can_use_app(auth.uid())
  limit 1
$$;
grant execute on function public.forum_resolve(text, bigint) to authenticated;

notify pgrst, 'reload schema';

-- ============================================================
-- v1.7.0: уведомления Android (FCM) — токены устройств и вызов функции отправки
-- ============================================================
create table if not exists public.device_tokens (
  token text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  platform text not null default 'android',
  updated_at timestamptz not null default now()
);
create index if not exists device_tokens_user_idx on public.device_tokens (user_id);
alter table public.device_tokens enable row level security;
revoke all on public.device_tokens from anon, authenticated;

-- Устройство регистрирует себя; токен всегда принадлежит последнему вошедшему аккаунту
create or replace function public.register_device_token(p_token text, p_platform text default 'android')
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or coalesce(p_token, '') = '' then return; end if;
  insert into public.device_tokens (token, user_id, platform) values (p_token, auth.uid(), coalesce(p_platform, 'android'))
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
end; $$;
grant execute on function public.register_device_token(text, text) to authenticated;

create or replace function public.unregister_device_token(p_token text)
returns void language plpgsql security definer set search_path = public as $$
begin
  delete from public.device_tokens where token = p_token and user_id = auth.uid();
end; $$;
grant execute on function public.unregister_device_token(text) to authenticated;

-- Куда стучаться: адрес функции send-push и общий секрет (заполняется один раз, см. PUSH-SETUP.md)
create table if not exists public.push_settings (
  id int primary key default 1 check (id = 1),
  functions_url text,
  secret text
);
alter table public.push_settings enable row level security;
revoke all on public.push_settings from anon, authenticated;

create or replace function public._push_notify()
returns trigger language plpgsql security definer set search_path = public, extensions, net as $$
declare s public.push_settings;
begin
  select * into s from public.push_settings where id = 1;
  if s.functions_url is null or s.secret is null then return new; end if;
  perform net.http_post(
    url := s.functions_url,
    headers := jsonb_build_object('content-type', 'application/json', 'x-push-secret', s.secret),
    body := jsonb_build_object('table', tg_table_name, 'record', to_jsonb(new))
  );
  return new;
exception when others then
  return new; -- уведомление не должно мешать отправке сообщения или звонка
end; $$;
revoke execute on function public._push_notify() from public, anon, authenticated;

drop trigger if exists push_on_message on public.messages;
create trigger push_on_message after insert on public.messages for each row execute procedure public._push_notify();
drop trigger if exists push_on_call on public.call_signals;
create trigger push_on_call after insert on public.call_signals for each row when (new.kind = 'invite') execute procedure public._push_notify();

-- === ОДИН РАЗ: впишите адрес функции и секрет (уберите «--» и замените значения) ===
-- insert into public.push_settings (id, functions_url, secret)
-- values (1, 'https://ВАШ-ПРОЕКТ.supabase.co/functions/v1/send-push', 'придумайте-длинный-секрет')
-- on conflict (id) do update set functions_url = excluded.functions_url, secret = excluded.secret;

notify pgrst, 'reload schema';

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
