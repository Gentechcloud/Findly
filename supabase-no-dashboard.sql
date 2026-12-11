-- Findly 1.5.1: запустите ТОЛЬКО этот файл, если основной supabase-setup.sql у вас уже запускался
-- (нужен блок 4 из основного файла: функции on_email_confirmed / confirm_my_email / purge_unverified_accounts)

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
