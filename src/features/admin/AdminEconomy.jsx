import { useEffect, useState } from 'react';
import { Box, Typography, TextField, Button, Alert, ToggleButton, ToggleButtonGroup, Dialog, DialogTitle, DialogContent, DialogActions } from '@mui/material';
import { supabase } from '../../lib/supabaseClient';
import VerifiedBadge from '../../components/common/VerifiedBadge';
import Stack from '../../components/common/Stack';
import { formatSault } from '../wallet/walletLib';

const card = { borderRadius: '12px', border: '1px solid', borderColor: 'divider', p: 2, mb: 2, minWidth: 0 };

// Рейтинг, значки, кошелёк Walt: начисления, списание при скаме
export default function AdminEconomy({ user, onChanged }) {
  const [stats, setStats] = useState(null);
  const [staff, setStaff] = useState(false);
  const [ratingDelta, setRatingDelta] = useState('');
  const [grant, setGrant] = useState('');
  const [debit, setDebit] = useState('');
  const [scamOpen, setScamOpen] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  async function load() {
    const { data, error: e } = await supabase.rpc('admin_get_user_stats', { p_user: user.user_id });
    if (e) { setError(e.message); return; }
    setStats(data?.[0] || {});
    const { data: st } = await supabase.rpc('is_user_staff', { p_user: user.user_id });
    setStaff(st === true);
  }
  useEffect(() => { load(); }, [user.user_id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function run(fn, ok) {
    setError(''); setInfo('');
    const { data, error: e } = await fn();
    if (e) { setError(e.message); return null; }
    setInfo(ok(data)); await load(); onChanged?.();
    return data;
  }

  const setBadge = (b) => run(() => supabase.rpc('admin_set_badge', { p_user: user.user_id, p_badge: b === 'none' ? null : b }), () => 'Значок обновлён');
  const adjust = (sign) => {
    const n = parseInt(ratingDelta, 10);
    if (!n) return;
    run(() => supabase.rpc('admin_adjust_rating', { p_user: user.user_id, p_delta: sign * Math.abs(n) }), (t) => `Бонус к рейтингу теперь ${t}`);
    setRatingDelta('');
  };
  const giveSault = () => {
    const n = parseInt(grant, 10);
    if (!n) return;
    run(() => supabase.rpc('admin_grant_sault', { p_user: user.user_id, p_amount: n }), (t) => `Начислено. Баланс: ${formatSault(t)} Sault`);
    setGrant('');
  };
  async function scam() {
    setScamOpen(false);
    const n = parseInt(debit, 10) || Number(stats?.balance) || 0;
    if (n > 0) await run(() => supabase.rpc('admin_debit_sault', { p_user: user.user_id, p_amount: n, p_reason: 'Скам' }), (t) => `Списано: ${formatSault(t)} Sault`);
    await run(() => supabase.rpc('admin_set_badge', { p_user: user.user_id, p_badge: 'red' }), () => 'Списано и поставлена красная метка');
    setDebit('');
  }

  return (
    <Box>
      {error && <Alert severity="error" sx={{ mb: 1.5, borderRadius: 3 }} onClose={() => setError('')}>{error}</Alert>}
      {info && <Alert severity="success" sx={{ mb: 1.5, borderRadius: 3 }} onClose={() => setInfo('')}>{info}</Alert>}

      <Box sx={card}>
        <Typography sx={{ fontWeight: 600, mb: 0.5 }}>Модератор (служебная панель)</Typography>
        <Typography variant="bodySmall" color="text.secondary" sx={{ display: 'block', mb: 1 }}>Доступ к казне и созданию предметов.</Typography>
        <Button variant={staff ? 'outlined' : 'contained'} color={staff ? 'error' : 'primary'} onClick={() => run(() => supabase.rpc('admin_set_staff', { p_user: user.user_id, p_on: !staff }), () => (staff ? 'Модератор снят' : 'Модератор назначен'))}>
          {staff ? 'Снять права' : 'Назначить модератором'}
        </Button>
      </Box>

      <Box sx={card}>
        <Typography sx={{ fontWeight: 600, mb: 1 }}>Значок</Typography>
        <ToggleButtonGroup exclusive size="small" value={stats?.badge || 'none'} onChange={(_, v) => v && setBadge(v)} sx={{ flexWrap: 'wrap' }}>
          <ToggleButton value="none">Нет</ToggleButton>
          {['blue', 'gray', 'green', 'red'].map((b) => <ToggleButton key={b} value={b} aria-label={`Значок ${b}`}><VerifiedBadge badge={b} size={20} sx={{ ml: 0 }} /></ToggleButton>)}
        </ToggleButtonGroup>
      </Box>

      <Box sx={card}>
        <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
          <Typography sx={{ fontWeight: 600, flex: 1 }}>Рейтинг</Typography>
        </Stack>
        <Typography variant="bodySmall" color="text.secondary" sx={{ display: 'block', mb: 1 }}>Бонус от администратора: {stats?.rating_bonus ?? 0}. Silver до 850, Gold до 2850, дальше Global.</Typography>
        <Stack direction="row" spacing={1}>
          <TextField size="small" label="Сколько" value={ratingDelta} onChange={(e) => setRatingDelta(e.target.value.replace(/\D/g, '').slice(0, 7))} sx={{ flex: 1 }} slotProps={{ htmlInput: { inputMode: 'numeric' } }} />
          <Button variant="contained" onClick={() => adjust(1)} disabled={!ratingDelta}>Добавить</Button>
          <Button color="error" onClick={() => adjust(-1)} disabled={!ratingDelta}>Убрать</Button>
        </Stack>
      </Box>

      <Box sx={card}>
        <Typography sx={{ fontWeight: 600, mb: 0.5 }}>Walt и Sault</Typography>
        {stats?.card_number ? (
          <>
            <Typography variant="bodyMedium">Карта: <b>{stats.card_number}</b> · баланс: <b>{formatSault(stats.balance)} Sault</b></Typography>
            <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
              <TextField size="small" label="Выдать Sault" value={grant} onChange={(e) => setGrant(e.target.value.replace(/\D/g, '').slice(0, 12))} sx={{ flex: 1 }} slotProps={{ htmlInput: { inputMode: 'numeric' } }} />
              <Button variant="contained" onClick={giveSault} disabled={!grant}>Выдать</Button>
            </Stack>
            <Button color="error" sx={{ mt: 1.5 }} onClick={() => setScamOpen(true)}>Скам: списать и поставить красный крестик</Button>
          </>
        ) : <Typography variant="bodyMedium" color="text.secondary">У пользователя ещё нет кошелька Walt.</Typography>}
      </Box>

      <Dialog open={scamOpen} onClose={() => setScamOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>Скам-аккаунт</DialogTitle>
        <DialogContent>
          <Typography variant="bodyMedium" sx={{ mb: 1.5 }}>Sault будут списаны (не больше, чем есть на балансе), аккаунту поставят красный крестик.</Typography>
          <TextField size="small" fullWidth label="Сколько списать (пусто — весь баланс)" value={debit} onChange={(e) => setDebit(e.target.value.replace(/\D/g, '').slice(0, 12))} slotProps={{ htmlInput: { inputMode: 'numeric' } }} />
        </DialogContent>
        <DialogActions><Button onClick={() => setScamOpen(false)}>Отмена</Button><Button color="error" variant="contained" onClick={scam}>Списать и пометить</Button></DialogActions>
      </Dialog>
    </Box>
  );
}
