import { useCallback, useEffect, useState } from 'react';
import {
  Dialog, Box, Typography, IconButton, Button, ButtonBase, TextField, Tabs, Tab, Alert, CircularProgress, useMediaQuery,
  DialogTitle, DialogContent, DialogActions,
} from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import SendRoundedIcon from '@mui/icons-material/SendRounded';
import RequestQuoteRoundedIcon from '@mui/icons-material/RequestQuoteRounded';
import PaletteRoundedIcon from '@mui/icons-material/PaletteRounded';
import { supabase } from '../../lib/supabaseClient';
import { useBackHandler } from '../../native';
import Stack from '../../components/common/Stack';
import WalletCard from './WalletCard';
import { CARD_COLORS, formatSault, maskCard, isCardComplete, TX_LABELS, useWallet } from './walletLib';

function ColorPicker({ value, onChange }) {
  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.25, justifyContent: 'center' }}>
      {CARD_COLORS.map((c) => (
        <ButtonBase key={c} onClick={() => onChange(c)} aria-label={`Цвет ${c}`} sx={{ width: 38, height: 38, borderRadius: '50%', bgcolor: c, border: '3px solid', borderColor: value === c ? 'text.primary' : 'transparent', outline: '2px solid', outlineColor: 'divider' }} />
      ))}
      <Box component="label" sx={{ width: 38, height: 38, borderRadius: '50%', overflow: 'hidden', position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px dashed', borderColor: 'divider', cursor: 'pointer' }} aria-label="Свой цвет">
        <PaletteRoundedIcon fontSize="small" color="action" />
        <input type="color" value={value} onChange={(e) => onChange(e.target.value.toUpperCase())} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }} />
      </Box>
    </Box>
  );
}

// Форма «перевести» / «запросить»: только по номеру карты
function CardForm({ mode, onDone, onClose }) {
  const [card, setCard] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [owner, setOwner] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setOwner(null);
    if (!isCardComplete(card)) return;
    supabase.rpc('lookup_card', { p_card: card }).then(({ data }) => setOwner(data?.[0]?.display_name || ''));
  }, [card]);

  async function submit() {
    setBusy(true); setError('');
    const n = Math.floor(Number(amount));
    const { error: e } = mode === 'send'
      ? await supabase.rpc('sault_transfer', { p_card: card, p_amount: n, p_note: note || null })
      : await supabase.rpc('request_payment', { p_card: card, p_amount: n, p_note: note || null });
    setBusy(false);
    if (e) { setError(e.message); return; }
    onDone(mode === 'send' ? `Переведено ${formatSault(n)} Sault` : 'Счёт отправлен');
  }

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>{mode === 'send' ? 'Перевод' : 'Запросить оплату'}</DialogTitle>
      <DialogContent>
        <Stack spacing={1.75} sx={{ pt: 0.5 }}>
          <TextField label="Номер карты получателя" placeholder="0000-0000" value={card} onChange={(e) => setCard(maskCard(e.target.value))} slotProps={{ htmlInput: { inputMode: 'numeric', 'aria-label': 'Номер карты' } }} size="small" autoFocus />
          {isCardComplete(card) && owner !== null && (
            <Typography variant="bodySmall" color={owner ? 'text.secondary' : 'error'}>{owner ? `Получатель: ${owner}` : 'Карта не найдена'}</Typography>
          )}
          <TextField label="Сумма, Sault" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, '').slice(0, 12))} slotProps={{ htmlInput: { inputMode: 'numeric', 'aria-label': 'Сумма' } }} size="small" />
          <TextField label="Комментарий (необязательно)" value={note} onChange={(e) => setNote(e.target.value.slice(0, 80))} size="small" />
          {error && <Alert severity="error" sx={{ borderRadius: 3 }}>{error}</Alert>}
          <Typography variant="bodySmall" color="text.secondary">
            {mode === 'send' ? 'Переводить можно только по номеру карты — по нику нельзя. Комиссия 1% (идёт в казну): получатель получит на 1% меньше.' : 'Получатель увидит счёт в Mail и сможет оплатить или отказать.'}
          </Typography>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose}>Отмена</Button>
        <Button variant="contained" disabled={busy || !isCardComplete(card) || !owner || !Number(amount)} onClick={submit}>{mode === 'send' ? 'Перевести' : 'Отправить счёт'}</Button>
      </DialogActions>
    </Dialog>
  );
}

export function RequestsList({ items, onChanged, onError }) {
  async function act(fn, id) {
    const { error } = await supabase.rpc(fn, { p_id: id });
    if (error) onError?.(error.message);
    onChanged?.();
  }
  if (!items.length) return <Typography color="text.secondary" sx={{ py: 2, textAlign: 'center' }}>Счетов пока нет.</Typography>;
  const status = { pending: 'ждёт оплаты', paid: 'оплачен', declined: 'отклонён', cancelled: 'отменён' };
  return (
    <Stack spacing={1}>
      {items.map((r) => (
        <Box key={r.id} sx={{ p: 1.5, borderRadius: '16px', bgcolor: (t) => t.m3.surface1 }}>
          <Typography sx={{ fontWeight: 600 }}>{r.direction === 'in' ? `Счёт от @${r.other_username}` : `Вы выставили @${r.other_username}`} · {formatSault(r.amount)} Sault</Typography>
          {r.note && <Typography variant="bodySmall" color="text.secondary">{r.note}</Typography>}
          <Typography variant="bodySmall" color="text.secondary">{status[r.status]}</Typography>
          {r.status === 'pending' && (
            <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
              {r.direction === 'in' ? (
                <>
                  <Button size="small" variant="contained" onClick={() => act('pay_request', r.id)}>Оплатить</Button>
                  <Button size="small" onClick={() => act('decline_request', r.id)}>Отказать</Button>
                </>
              ) : <Button size="small" onClick={() => act('cancel_request', r.id)}>Отменить</Button>}
            </Stack>
          )}
        </Box>
      ))}
    </Stack>
  );
}

// Walt: карточка, баланс Sault, переводы по номеру карты, счета и история операций
export default function WalletDialog({ open, onClose, name, onChanged }) {
  const isDesktop = useMediaQuery('(min-width:900px)');
  const { wallet, reload } = useWallet(open);
  const [color, setColor] = useState(CARD_COLORS[0]);
  const [cardName, setCardName] = useState('');
  const [tab, setTab] = useState(0);
  const [history, setHistory] = useState([]);
  const [requests, setRequests] = useState([]);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  useBackHandler(open, onClose);

  const loadLists = useCallback(async () => {
    const [{ data: tx }, { data: rq }] = await Promise.all([
      supabase.from('sault_transactions').select('id, amount, kind, note, created_at').order('created_at', { ascending: false }).limit(60),
      supabase.rpc('my_payment_requests'),
    ]);
    setHistory(tx || []); setRequests(rq || []);
  }, []);
  useEffect(() => { if (open && wallet) loadLists(); }, [open, wallet, loadLists]);
  useEffect(() => { if (wallet) { setColor(wallet.color); setCardName(wallet.card_name || ''); } }, [wallet]);

  async function create() {
    setBusy(true); setError('');
    const { error: e } = await supabase.rpc('create_wallet', { p_color: color });
    setBusy(false);
    if (e) { setError(e.message); return; }
    await reload(); onChanged?.();
  }
  async function saveColor() {
    await supabase.rpc('update_wallet', { p_color: color, p_name: cardName });
    setPaletteOpen(false); reload(); onChanged?.();
  }
  const refresh = () => { reload(); loadLists(); onChanged?.(); };

  return (
    <Dialog open={open} onClose={onClose} fullScreen={!isDesktop} fullWidth maxWidth="sm">
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.5, pt: 'calc(env(safe-area-inset-top, 0px) + 8px)', pb: 1 }}>
        <IconButton onClick={onClose} aria-label="Закрыть"><CloseRoundedIcon /></IconButton>
        <Typography variant="titleLarge" sx={{ flex: 1 }}>Walt</Typography>
      </Box>

      <Box sx={{ px: 2, pb: 3, overflowY: 'auto', flex: 1 }}>
        {error && <Alert severity="error" sx={{ mb: 1.5, borderRadius: 3 }} onClose={() => setError('')}>{error}</Alert>}
        {info && <Alert severity="success" sx={{ mb: 1.5, borderRadius: 3 }} onClose={() => setInfo('')}>{info}</Alert>}

        {wallet === undefined && <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}><CircularProgress size={26} /></Box>}

        {wallet === null && (
          <Stack spacing={2.5} alignItems="center" sx={{ pt: 1 }}>
            <Typography variant="titleMedium" sx={{ textAlign: 'center' }}>Создайте свой Walt</Typography>
            <WalletCard color={color} number="0000-0000" name={name} holder={name} />
            <Typography variant="bodyMedium" color="text.secondary" sx={{ textAlign: 'center' }}>Выберите цвет карты (имя и цвет потом можно поменять). После создания вам выдадут уникальный номер — по нему вам смогут переводить Sault.</Typography>
            <ColorPicker value={color} onChange={setColor} />
            <Button variant="contained" size="large" onClick={create} disabled={busy} sx={{ minWidth: 220 }}>{busy ? 'Создаём…' : 'Создать Walt'}</Button>
          </Stack>
        )}

        {wallet && (
          <>
            <WalletCard color={wallet.color} number={wallet.card_number} balance={wallet.balance} name={wallet.card_name || name} holder={name} />
            {Number(wallet.frac) > 0 && <Typography data-testid="wallet-frac" sx={{ textAlign: 'center', fontSize: 13, color: 'text.secondary', mt: -0.5 }}>Копится: +{formatSault(wallet.frac)} Soult — при накоплении 1 зачислится на карту</Typography>}
            <Stack direction="row" spacing={1} justifyContent="center" sx={{ my: 2, flexWrap: 'wrap', rowGap: 1 }}>
              <Button variant="contained" startIcon={<SendRoundedIcon />} onClick={() => setForm('send')}>Перевести</Button>
              <Button variant="outlined" startIcon={<RequestQuoteRoundedIcon />} onClick={() => setForm('request')}>Запросить</Button>
              <Button startIcon={<PaletteRoundedIcon />} onClick={() => setPaletteOpen(true)}>Карта</Button>
            </Stack>
            <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="fullWidth" sx={{ mb: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}>
              <Tab label="История" /><Tab label={`Счета${requests.some((r) => r.direction === 'in' && r.status === 'pending') ? ' •' : ''}`} />
            </Tabs>
            {tab === 0 && (
              history.length === 0 ? <Typography color="text.secondary" sx={{ py: 2, textAlign: 'center' }}>Операций пока нет.</Typography> : (
                <Stack spacing={0.5}>
                  {history.map((t) => (
                    <Box key={t.id} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 1 }}>
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography noWrap sx={{ fontSize: 15 }}>{TX_LABELS[t.kind] || t.kind}{t.note ? ` · ${t.note}` : ''}</Typography>
                        <Typography variant="bodySmall" color="text.secondary">{new Date(t.created_at).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</Typography>
                      </Box>
                      <Typography data-testid={t.amount < 0 ? 'tx-loss' : 'tx-gain'} sx={{ fontWeight: 700, color: t.amount < 0 ? 'error.main' : 'success.main', whiteSpace: 'nowrap' }}>
                        {t.amount < 0 ? '−' : '+'}{formatSault(Math.abs(t.amount))}
                      </Typography>
                    </Box>
                  ))}
                </Stack>
              )
            )}
            {tab === 1 && <RequestsList items={requests} onChanged={refresh} onError={setError} />}
          </>
        )}
      </Box>

      {form && <CardForm mode={form} onClose={() => setForm(null)} onDone={(m) => { setForm(null); setInfo(m); refresh(); }} />}
      <Dialog open={paletteOpen} onClose={() => setPaletteOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>Настройки карты</DialogTitle>
        <DialogContent><Stack spacing={2} sx={{ pt: 0.5 }}><WalletCard color={color} number={wallet?.card_number} balance={wallet?.balance} name={cardName || name} holder={name} compact /><TextField size="small" label="Имя на карте" value={cardName} onChange={(e) => setCardName(e.target.value.slice(0, 24))} placeholder={name} /><ColorPicker value={color} onChange={setColor} /></Stack></DialogContent>
        <DialogActions><Button onClick={() => setPaletteOpen(false)}>Отмена</Button><Button variant="contained" onClick={saveColor}>Сохранить</Button></DialogActions>
      </Dialog>
    </Dialog>
  );
}
