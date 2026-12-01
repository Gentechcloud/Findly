import { useCallback, useEffect, useState } from 'react';
import { Box, Typography, TextField, Button, Alert, CircularProgress } from '@mui/material';
import { supabase } from '../../lib/supabaseClient';
import Stack from '../../components/common/Stack';
import { formatSault } from '../wallet/walletLib';

const KIND = { shop: 'Магазин предметов', fee_market: 'Комиссия 3% с рынка', fee_transfer: 'Комиссия 1% с перевода', payout: 'Выплата' };

// Казна: сюда идут все покупки в официальном магазине, 3% с покупок на рынке и 1% с переводов. Доступ — администратор и модераторы.
export default function AdminTreasury() {
  const [balance, setBalance] = useState(null);
  const [rows, setRows] = useState(null);
  const [nick, setNick] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const load = useCallback(async () => {
    const { data: t } = await supabase.from('treasury').select('balance').maybeSingle();
    setBalance(t?.balance ?? 0);
    const { data, error: e } = await supabase.rpc('treasury_history', { p_limit: 80 });
    if (e) setError(e.message); else setRows(data || []);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function payout() {
    setError(''); setInfo('');
    const { data: u } = await supabase.from('profiles').select('id').eq('username', nick.replace('@', '').trim()).maybeSingle();
    if (!u) { setError('Пользователь не найден'); return; }
    const { error: e } = await supabase.rpc('treasury_payout', { p_user: u.id, p_amount: parseInt(amount, 10), p_note: note || null });
    if (e) { setError(e.message); return; }
    setInfo('Выплачено'); setNick(''); setAmount(''); setNote(''); load();
  }

  return (
    <Box>
      <Box sx={{ borderRadius: '16px', p: 2, mb: 2, background: 'linear-gradient(135deg, #F7E7A6, #C9A227)', color: '#2B2100' }} data-testid="treasury-balance">
        <Typography variant="labelLarge" sx={{ opacity: 0.8 }}>Казна</Typography>
        <Typography sx={{ fontSize: 30, fontWeight: 800, lineHeight: 1.1 }}>{balance === null ? '…' : `${formatSault(balance)} Sault`}</Typography>
      </Box>
      <Typography variant="bodySmall" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
        В казну идёт вся выручка официального магазина, 3% с покупок на рынке и 1% с переводов.
      </Typography>

      <Box sx={{ borderRadius: '12px', border: '1px solid', borderColor: 'divider', p: 2, mb: 2 }}>
        <Typography sx={{ fontWeight: 600, mb: 1 }}>Выплата из казны</Typography>
        {error && <Alert severity="error" sx={{ mb: 1.5, borderRadius: 3 }} onClose={() => setError('')}>{error}</Alert>}
        {info && <Alert severity="success" sx={{ mb: 1.5, borderRadius: 3 }} onClose={() => setInfo('')}>{info}</Alert>}
        <Stack spacing={1.25}>
          <TextField size="small" label="Ник получателя" value={nick} onChange={(e) => setNick(e.target.value)} />
          <TextField size="small" label="Сумма, Sault" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, '').slice(0, 12))} slotProps={{ htmlInput: { inputMode: 'numeric' } }} />
          <TextField size="small" label="Комментарий" value={note} onChange={(e) => setNote(e.target.value.slice(0, 80))} />
          <Button variant="contained" onClick={payout} disabled={!nick.trim() || !parseInt(amount, 10)}>Выплатить</Button>
        </Stack>
      </Box>

      {rows === null && <Box sx={{ display: 'flex', justifyContent: 'center' }}><CircularProgress size={22} /></Box>}
      {rows?.length === 0 && <Typography color="text.secondary" sx={{ textAlign: 'center', py: 2 }}>Поступлений пока нет.</Typography>}
      {rows?.map((r) => (
        <Box key={r.id} sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="bodyMedium" noWrap>{KIND[r.kind] || r.kind}{r.username ? ` · @${r.username}` : ''}</Typography>
            <Typography variant="bodySmall" color="text.secondary" noWrap>{r.note ? `${r.note} · ` : ''}{new Date(r.created_at).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</Typography>
          </Box>
          <Typography sx={{ fontWeight: 700, color: r.amount < 0 ? 'error.main' : 'success.main' }}>{r.amount < 0 ? '−' : '+'}{formatSault(Math.abs(r.amount))}</Typography>
        </Box>
      ))}
    </Box>
  );
}
