import { useEffect, useRef, useState } from 'react';
import { Box, Typography, Button, Dialog, IconButton, TextField, Alert, CircularProgress, ButtonBase, useMediaQuery } from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import MarkEmailUnreadRoundedIcon from '@mui/icons-material/MarkEmailUnreadRounded';
import { supabase } from '../../lib/supabaseClient';
import { useBackHandler } from '../../native';

export function daysLeft(profile) {
  if (!profile?.verify_deadline) return null;
  return Math.max(0, Math.ceil((new Date(profile.verify_deadline) - Date.now()) / 86400000));
}

// Красная плашка: аккаунт ещё не подтверждён и со временем будет удалён
export function VerifyBanner({ profile, onMore }) {
  if (!profile || profile.email_verified !== false) return null;
  const d = daysLeft(profile);
  return (
    <ButtonBase
      onClick={onMore} data-testid="verify-banner"
      sx={{ width: '100%', justifyContent: 'flex-start', gap: 1, px: 1.5, py: 0.75, bgcolor: '#C62828', color: '#fff', textAlign: 'left', flexShrink: 0, borderRadius: 0, zIndex: 3 }}
    >
      <MarkEmailUnreadRoundedIcon sx={{ fontSize: 20 }} />
      <Typography sx={{ fontSize: 13, fontWeight: 600, flex: 1 }}>
        Аккаунт не подтверждён{d != null ? ` и будет удалён через ${d} дн.` : ' и будет удалён'}. Подробнее — в Mail.
      </Typography>
    </ButtonBase>
  );
}

// «Письмо» от Findly в почте: кнопка запускает ввод 6-значного кода
export function VerifyLetter({ profile, onVerify }) {
  if (!profile || profile.email_verified !== false) return null;
  const d = daysLeft(profile);
  return (
    <Box data-testid="verify-letter" sx={{ mb: 1.5, p: 1.5, borderRadius: '12px', border: '1px solid', borderColor: 'error.main', bgcolor: (t) => (t.palette.mode === 'dark' ? 'rgba(198,40,40,0.15)' : '#FFEBEE') }}>
      <Typography sx={{ fontWeight: 700, mb: 0.5 }}>Подтвердите аккаунт</Typography>
      <Typography sx={{ fontSize: 14, mb: 1 }}>
        Мы отправим 6-значный код на вашу почту. Без подтверждения аккаунт будет удалён{d != null ? ` через ${d} дн.` : ''}.
      </Typography>
      <Button variant="contained" size="small" onClick={onVerify}>Подтвердить</Button>
    </Box>
  );
}

// Окно с 6-значным кодом
export function VerifyEmailDialog({ open, onClose, email, onVerified }) {
  const isDesktop = useMediaQuery('(min-width:900px)');
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [linkSent, setLinkSent] = useState(false);
  const [error, setError] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const timer = useRef(null);
  useBackHandler(open, onClose);

  useEffect(() => { if (open) { setSent(false); setCode(''); setError(''); } }, [open]);
  useEffect(() => () => clearInterval(timer.current), []);

  // Только ссылка, без кода: письмо Supabase с активационной ссылкой
  async function sendLink() {
    setError(''); setBusy(true);
    const { error: err } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}${import.meta.env.BASE_URL || '/'}` } });
    setBusy(false);
    if (err) { setError(/rate|seconds|too many/i.test(err.message) ? 'Слишком часто. Подождите минуту и попробуйте снова.' : err.message); return; }
    setSent(true); setLinkSent(true); setCooldown(60);
    clearInterval(timer.current);
    timer.current = setInterval(() => setCooldown((c) => { if (c <= 1) { clearInterval(timer.current); return 0; } return c - 1; }), 1000);
  }

  async function sendCode() {
    setError(''); setBusy(true);
    // 1) код отправляет сама база (Brevo); 2) если почта в базе не настроена — обычное письмо Supabase со ссылкой
    let { error: err } = await supabase.rpc('request_email_code');
    if (err && /MAIL_NOT_CONFIGURED/.test(err.message)) {
      ({ error: err } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}${import.meta.env.BASE_URL || '/'}` } }));
    }
    setBusy(false);
    if (err) { setError(/rate|seconds|too many/i.test(err.message) ? 'Слишком часто. Подождите минуту и попробуйте снова.' : err.message); return; }
    setSent(true); setCooldown(60);
    clearInterval(timer.current);
    timer.current = setInterval(() => setCooldown((c) => { if (c <= 1) { clearInterval(timer.current); return 0; } return c - 1; }), 1000);
  }

  async function confirm() {
    setError(''); setBusy(true);
    const token = code.trim();
    let { error: err } = await supabase.rpc('confirm_email_code', { p_code: token });
    if (err && !/код|попыт|вой/i.test(err.message)) {
      // кода от базы нет — пробуем одноразовый код Supabase
      const r = await supabase.auth.verifyOtp({ email, token, type: 'email' });
      if (r.error) { setBusy(false); setError('Неверный или просроченный код.'); return; }
      ({ error: err } = await supabase.rpc('confirm_my_email'));
    }
    setBusy(false);
    if (err) { setError(err.message); return; }
    onVerified?.();
    onClose();
  }

  // Если подтвердили ссылкой из письма — проверяем и показываем настоящую причину, если не вышло
  async function checkLink() {
    setError(''); setBusy(true);
    await supabase.auth.refreshSession();
    const { error: rpcErr } = await supabase.rpc('confirm_my_email');
    setBusy(false);
    if (rpcErr) { setError('Пока не подтверждено. Откройте ссылку из письма на этом же устройстве и в этом же браузере, не позже чем через 15 минут после отправки, затем нажмите снова. (' + rpcErr.message + ')'); return; }
    onVerified?.();
    onClose();
  }

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" fullScreen={!isDesktop}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.5, pt: 'calc(env(safe-area-inset-top, 0px) + 8px)' }}>
        <IconButton onClick={onClose} aria-label="Закрыть"><CloseRoundedIcon /></IconButton>
        <Typography variant="titleLarge" sx={{ flex: 1 }}>Подтверждение почты</Typography>
      </Box>
      <Box sx={{ p: 2.5, display: 'flex', flexDirection: 'column', gap: 2 }}>
        {!sent ? (
          <>
            <Typography>Отправим 6-значный код на <b>{email}</b>.</Typography>
            <Button variant="contained" size="large" onClick={sendCode} disabled={busy}>{busy ? <CircularProgress size={22} color="inherit" /> : 'Отправить код'}</Button>
            <Typography sx={{ textAlign: 'center', fontSize: 13, color: 'text.secondary' }}>или без кода — одной ссылкой</Typography>
            <Button variant="outlined" size="large" onClick={sendLink} disabled={busy} data-testid="send-link">Отправить ссылку для активации</Button>
          </>
        ) : linkSent ? (
          <>
            <Typography>Мы отправили письмо со ссылкой на <b>{email}</b>. Откройте его на этом устройстве и нажмите ссылку — аккаунт активируется. Вернувшись сюда, нажмите кнопку ниже.</Typography>
            <Button variant="contained" size="large" onClick={checkLink} disabled={busy}>{busy ? <CircularProgress size={22} color="inherit" /> : 'Я нажал(а) ссылку из письма'}</Button>
            <Button onClick={sendLink} disabled={busy || cooldown > 0}>{cooldown > 0 ? `Отправить ссылку ещё раз через ${cooldown} с` : 'Отправить ссылку ещё раз'}</Button>
          </>
        ) : (
          <>
            <Typography>Введите код из письма, отправленного на <b>{email}</b>. Если в письме вместо кода только ссылка — нажмите её.</Typography>
            <TextField
              autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000" slotProps={{ htmlInput: { inputMode: 'numeric', autoComplete: 'one-time-code', 'aria-label': 'Код из письма', style: { letterSpacing: 10, fontSize: 28, textAlign: 'center' } } }}
            />
            <Button variant="contained" size="large" onClick={confirm} disabled={busy || code.length !== 6}>{busy ? <CircularProgress size={22} color="inherit" /> : 'Подтвердить'}</Button>
            <Button variant="outlined" onClick={checkLink} disabled={busy}>Я нажал(а) ссылку из письма</Button>
            <Button onClick={sendCode} disabled={busy || cooldown > 0}>{cooldown > 0 ? `Отправить ещё раз через ${cooldown} с` : 'Отправить ещё раз'}</Button>
          </>
        )}
        {error && <Alert severity="error" sx={{ borderRadius: 3 }}>{error}</Alert>}
      </Box>
    </Dialog>
  );
}
