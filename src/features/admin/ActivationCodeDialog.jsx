import { useEffect, useState } from 'react';
import { Dialog, DialogTitle, DialogContent, DialogActions, Button, TextField, Typography, Alert } from '@mui/material';
import { supabase } from '../../lib/supabaseClient';
import Stack from '../../components/common/Stack';
import { useBackHandler } from '../../native';

const MESSAGES = {
  invalid: 'Неверный код. Проверьте, что вы ввели его без ошибок.',
  used: 'Этот код уже был использован — повторно он не работает.',
  too_many: 'Слишком много неверных попыток. Подождите 15 минут.',
};

// Ввод одноразового активационного кода (открывает панель разработчика)
export default function ActivationCodeDialog({ open, onClose, isAdmin, onActivated }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  useBackHandler(open, onClose);

  useEffect(() => { if (open) { setCode(''); setError(''); setDone(false); } }, [open]);

  async function submit() {
    if (!code.trim() || busy) return;
    setBusy(true); setError('');
    const { data, error: err } = await supabase.rpc('redeem_activation_code', { p_code: code });
    setBusy(false);
    if (err) { setError(err.message); return; }
    if (data === 'ok') { setDone(true); onActivated?.(); return; }
    setError(MESSAGES[data] || 'Не удалось активировать код.');
  }

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Активационный код</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 0.5 }}>
          {done ? (
            <Alert severity="success" sx={{ borderRadius: 3 }}>Код принят. В настройках появилась «Панель разработчика».</Alert>
          ) : (
            <>
              {isAdmin && <Alert severity="info" sx={{ borderRadius: 3 }}>Панель разработчика на этом аккаунте уже активна.</Alert>}
              <Typography variant="bodyMedium" color="text.secondary">
                Введите одноразовый код. После успешного ввода он перестаёт действовать.
              </Typography>
              <TextField
                label="Код" value={code} autoFocus fullWidth autoComplete="off" autoCapitalize="characters"
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                onKeyDown={(e) => { if (e.key === 'Enter') submit(); }}
                slotProps={{ htmlInput: { style: { fontFamily: 'ui-monospace, Menlo, monospace', letterSpacing: 1 } } }}
              />
              {error && <Alert severity="error" sx={{ borderRadius: 3 }}>{error}</Alert>}
            </>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose}>{done ? 'Готово' : 'Отмена'}</Button>
        {!done && <Button variant="contained" onClick={submit} disabled={!code.trim() || busy}>{busy ? 'Проверяем...' : 'Активировать'}</Button>}
      </DialogActions>
    </Dialog>
  );
}
