import { useState, useEffect } from 'react';
import { Box, CircularProgress } from '@mui/material';
import { supabase } from './lib/supabaseClient';
import AuthPage from './features/auth/AuthPage';
import OnboardingPage from './features/profile/OnboardingPage';
import RestrictedScreen from './features/auth/RestrictedScreen';
import { PlayerProvider } from './features/player/PlayerContext';
import { CallProvider } from './features/calls/CallProvider';
import MainShell from './MainShell';

export default function App() {
  const [session, setSession] = useState(undefined); // undefined = ещё загружается
  const [profile, setProfile] = useState(undefined);
  const [restriction, setRestriction] = useState(undefined); // блокировка / обязательная смена пароля

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, newSession) => setSession(newSession));
    return () => sub.subscription.unsubscribe();
  }, []);

  async function loadProfile(userId) {
    const { data } = await supabase.from('profiles').select('*').eq('id', userId).single();
    setProfile(data || null);
  }

  useEffect(() => {
    if (session === undefined) return;
    if (!session) { setProfile(undefined); return; }
    loadProfile(session.user.id);
  }, [session]);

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
      <CallProvider myId={session.user.id}>
      <MainShell
        session={session} profile={profile}
        onLogout={() => supabase.auth.signOut()}
        onProfileRefresh={() => loadProfile(session.user.id)}
      />
      </CallProvider>
    </PlayerProvider>
  );
}
