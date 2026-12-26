-- Findly 1.7.0: запустите ТОЛЬКО этот файл, если основной SQL (1.6.x) уже запускали.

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
