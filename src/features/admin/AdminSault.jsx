import { useEffect, useState } from 'react';
import { Box, Typography, TextField, CircularProgress, Alert } from '@mui/material';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import { supabase } from '../../lib/supabaseClient';
import Stack from '../../components/common/Stack';
import { TX_LABELS, formatSault } from '../wallet/walletLib';

// Контроль всех операций Sault: списания, оплаты счетов, покупки и начисления
export default function AdminSault() {
  const [rows, setRows] = useState(null);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const t = setTimeout(async () => {
      const { data, error: e } = await supabase.rpc('admin_list_sault_tx', { p_search: search || null, p_limit: 80, p_offset: 0 });
      if (e) setError(e.message); else { setRows(data || []); setError(''); }
    }, search ? 300 : 0);
    return () => clearTimeout(t);
  }, [search]);

  return (
    <Box>
      <TextField
        size="small" fullWidth placeholder="Поиск по нику" value={search} onChange={(e) => setSearch(e.target.value)} sx={{ mb: 1.5 }}
        slotProps={{ input: { startAdornment: <SearchRoundedIcon fontSize="small" sx={{ mr: 1, color: 'text.secondary' }} /> } }}
      />
      {error && <Alert severity="error" sx={{ mb: 1.5, borderRadius: 3 }}>{error}</Alert>}
      {rows === null && <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }}><CircularProgress size={22} /></Box>}
      {rows?.length === 0 && <Typography color="text.secondary" sx={{ textAlign: 'center', py: 3 }}>Операций нет.</Typography>}
      <Stack spacing={0}>
        {rows?.map((r) => (
          <Box key={r.id} sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="bodyMedium" noWrap>@{r.username}{r.counterparty_username ? ` → @${r.counterparty_username}` : ''}</Typography>
              <Typography variant="bodySmall" color="text.secondary" noWrap>
                {TX_LABELS[r.kind] || r.kind}{r.note ? ` · ${r.note}` : ''} · {new Date(r.created_at).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
              </Typography>
            </Box>
            <Typography sx={{ fontWeight: 700, color: r.amount < 0 ? 'error.main' : 'success.main', whiteSpace: 'nowrap' }}>{r.amount < 0 ? '−' : '+'}{formatSault(Math.abs(r.amount))}</Typography>
          </Box>
        ))}
      </Stack>
    </Box>
  );
}
