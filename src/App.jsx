import { useState, useEffect } from 'react';
import { Box, CircularProgress } from '@mui/material';
import { supabase } from './lib/supabaseClient';
import AuthPage from './features/auth/AuthPage';
import OnboardingPage from './features/profile/OnboardingPage';
import RestrictedScreen from './features/auth/RestrictedScreen';
import { PlayerProvider } from './features/player/PlayerContext';
import { CallProvider } from './features/calls/CallProvider';
import MainShell from './MainShell';
import { loadAccounts, upsertAccount, removeAccount } from './lib/accounts';

export default function App() {
  const [session, setSession] = useState(undefined); // undefined = ещё загружается
  const [profile, setProfile] = useState(undefined);
  const [restriction, setRestriction] = useState(undefined); // блокировка / обязательная смена пароля
  const [accounts, setAccounts] = useState(loadAccounts());
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      if (newSession) { setAccounts(upsertAccount(newSession)); setAdding(false); }
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  async function loadProfile(userId) {
    const { data } = await supabase.from('profiles').select('*').eq('id', userId).single();
    setProfile(data || null);
    if (data) {
      const name = `${data.first_name || ''} ${data.last_name || ''}`.trim();
      const { data: cur } = await supabase.auth.getSession();
      if (cur.session?.user?.id === userId) setAccounts(upsertAccount(cur.session, { username: data.username, name, avatar_url: data.avatar_url }));
    }
  }

  // Переключение аккаунта: подставляем сохранённую сессию
  async function switchAccount(id) {
    const acc = loadAccounts().find((a) => a.id === id);
    if (!acc) return;
    setProfile(undefined); setRestriction(undefined);
    const { error } = await supabase.auth.setSession({ access_token: acc.access_token, refresh_token: acc.refresh_token });
    if (error) { setAccounts(removeAccount(id)); const { data } = await supabase.auth.getSession(); setSession(data.session); }
  }

  // Выход из одного аккаунта; если остались другие — переключаемся на первый из них
  async function logoutAccount(id) {
    const wasCurrent = session?.user?.id === id;
    const rest = removeAccount(id);
    setAccounts(rest);
    if (!wasCurrent) return;
    await supabase.auth.signOut({ scope: 'local' });
    if (rest.length) await switchAccount(rest[0].id);
  }

  useEffect(() => {
    if (session === undefined) return;
    if (!session) { setProfile(undefined); return; }
    loadProfile(session.user.id);
  }, [session]);

  // Если пользователь подтвердил почту ссылкой из письма (а не кодом) — в токене есть отметка «otp»: фиксируем подтверждение
  useEffect(() => {
    if (!session || !profile || profile.email_verified !== false) return;
    try {
      const claims = JSON.parse(atob(session.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      const fresh = (claims.amr || []).some((a) => ['otp', 'email', 'email/signup', 'magiclink'].includes(a.method) && a.timestamp > Date.now() / 1000 - 900);
      if (fresh) supabase.rpc('confirm_my_email').then(() => loadProfile(session.user.id));
    } catch { /* нет токена */ }
  }, [session, profile]); // eslint-disable-line react-hooks/exhaustive-deps

  async function loadRestriction(uid) {
    const { data } = await supabase.from('account_restrictions')
      .select('banned_until, reason, must_change_password').eq('user_id', uid).maybeSingle();
    setRestriction(data || null);
  }

  useEffect(() => {
    if (!session) { setRestriction(undefined); return undefined; }
    loadRestriction(session.user.id);
    const timer = setInterval(() => loadRestriction(session.user.id), 60000);
    return () => clearInterval(timer);
  }, [session]);

  if (session === undefined || (session && (profile === undefined || restriction === undefined))) {
    return (
      <Box sx={{ height: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <CircularProgress />
      </Box>
    );
  }
  if (!session) return <AuthPage onAuthed={() => {}} />;
  if (adding) return <AuthPage onAuthed={() => {}} onCancel={() => setAdding(false)} />;
  const restricted = restriction && ((restriction.banned_until && new Date(restriction.banned_until) > new Date()) || restriction.must_change_password);
  if (restricted) {
    return (
      <RestrictedScreen
        restriction={restriction}
        onLogout={() => supabase.auth.signOut()}
        onResolved={() => loadRestriction(session.user.id)}
      />
    );
  }
  if (profile && !profile.onboarding_completed) {
    return <OnboardingPage session={session} onDone={() => loadProfile(session.user.id)} />;
  }

  return (
    <PlayerProvider>
      <CallProvider key={session.user.id} myId={session.user.id}>
      <MainShell
        key={session.user.id} session={session} profile={profile}
        onLogout={() => logoutAccount(session.user.id)}
        onProfileRefresh={() => loadProfile(session.user.id)}
        accounts={accounts} onSwitchAccount={switchAccount} onAddAccount={() => setAdding(true)} onLogoutAccount={logoutAccount}
      />
      </CallProvider>
    </PlayerProvider>
  );
}
