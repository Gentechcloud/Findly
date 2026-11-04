import { useState } from 'react';
import { Box, Paper, Typography, Button, TextField, Alert, CircularProgress } from '@mui/material';
import GavelRoundedIcon from '@mui/icons-material/GavelRounded';
import LockResetRoundedIcon from '@mui/icons-material/LockResetRounded';
import { supabase } from '../../lib/supabaseClient';
import Stack from '../../components/common/Stack';

// Экран для аккаунта с ограничением: действующая блокировка или обязательная смена пароля после неё
export default function RestrictedScreen({ restriction, onLogout, onResolved }) {
  const banned = restriction.banned_until && new Date(restriction.banned_until) > new Date();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function changePassword(e) {
    e.preventDefault();
    setError('');
    if (password.length < 6) { setError('Пароль должен быть не короче 6 символов.'); return; }
    if (password !== confirm) { setError('Пароли не совпадают.'); return; }
    setBusy(true);
    const { error: updErr } = await supabase.auth.updateUser({ password });
    if (updErr) { setBusy(false); setError(updErr.message); return; }
    const { error: clearErr } = await supabase.rpc('clear_must_change_password');
    setBusy(false);
    if (clearErr) { setError(clearErr.message); return; }
    onResolved?.();
  }

  return (
    <Box sx={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', p: 3, bgcolor: 'background.default' }}>
      <Paper elevation={0} sx={{ width: '100%', maxWidth: 420, p: { xs: 3, sm: 4 }, borderRadius: '20px', border: '1px solid', borderColor: 'divider' }}>
        {banned ? (
          <Stack spacing={2} alignItems="center" sx={{ textAlign: 'center' }}>
            <GavelRoundedIcon sx={{ fontSize: 44, color: 'error.main' }} />
            <Typography variant="headlineSmall">Аккаунт заблокирован</Typography>
            <Typography variant="bodyMedium">
              Блокировка действует до {new Date(restriction.banned_until).toLocaleString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}.
            </Typography>
            {restriction.reason && <Alert severity="warning" sx={{ borderRadius: 3, textAlign: 'left', width: '100%' }}>Причина: {restriction.reason}</Alert>}
            <Typography variant="bodySmall" color="text.secondary">
              Если вы считаете, что это ошибка, напишите в поддержку и приложите подтверждающие материалы.
              После окончания срока вам нужно будет самостоятельно сменить пароль.
            </Typography>
            <Button variant="outlined" onClick={onLogout}>Выйти</Button>
          </Stack>
        ) : (
          <Stack component="form" onSubmit={changePassword} spacing={2}>
            <Stack alignItems="center" spacing={1} sx={{ textAlign: 'center' }}>
              <LockResetRoundedIcon sx={{ fontSize: 44, color: 'primary.main' }} />
              <Typography variant="headlineSmall">Смените пароль</Typography>
              <Typography variant="bodyMedium" color="text.secondary">
                Блокировка закончилась. Чтобы продолжить пользоваться аккаунтом, задайте новый пароль.
              </Typography>
            </Stack>
            {error && <Alert severity="error" sx={{ borderRadius: 3 }}>{error}</Alert>}
            <TextField label="Новый пароль" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" fullWidth />
            <TextField label="Повторите пароль" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" fullWidth />
            <Button type="submit" variant="contained" size="large" disabled={busy}>
              {busy ? <CircularProgress size={22} color="inherit" /> : 'Сохранить пароль'}
            </Button>
            <Button onClick={onLogout} color="inherit" sx={{ color: 'text.secondary' }}>Выйти</Button>
          </Stack>
        )}
      </Paper>
    </Box>
  );
}
