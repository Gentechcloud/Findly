-- Findly 1.5.1: запустите ТОЛЬКО этот файл, если основной supabase-setup.sql у вас уже запускался
-- (нужен блок 4 из основного файла)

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
