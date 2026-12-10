import { useCallback, useEffect, useState } from 'react';
import {
  Dialog, Box, Typography, IconButton, Button, ButtonBase, Tabs, Tab, TextField, Chip, Alert, CircularProgress, useMediaQuery, MenuItem,
  DialogTitle, DialogContent, DialogActions,
} from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import { supabase } from '../../lib/supabaseClient';
import { useBackHandler } from '../../native';
import Stack from '../../components/common/Stack';
import { RARITIES, RarityChip, rarityOf } from './marketLib';
import { formatSault, useWallet } from '../wallet/walletLib';

// Карточка предмета: картинка, редкость, серийный номер и тираж
export function ItemCard({ it, footer, onClick }) {
  const r = rarityOf(it.rarity);
  return (
    <Box sx={{ borderRadius: '18px', overflow: 'hidden', bgcolor: (t) => t.m3.surface1, border: '1px solid', borderColor: `${r.color}55`, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
      <ButtonBase onClick={onClick} disabled={!onClick} sx={{ display: 'block', width: '100%', textAlign: 'left' }}>
        <Box sx={{ position: 'relative', aspectRatio: '1 / 1', background: `radial-gradient(circle at 50% 30%, ${r.color}33, transparent 70%)` }}>
          <Box component="img" src={it.image_url} alt={it.name} loading="lazy" sx={{ width: '100%', height: '100%', objectFit: 'contain' }} />
          <Box sx={{ position: 'absolute', top: 6, left: 6 }}><RarityChip rarity={it.rarity} /></Box>
        </Box>
        <Box sx={{ px: 1.25, pt: 1 }}>
          <Typography noWrap sx={{ fontWeight: 600, fontSize: 14.5 }}>{it.name}</Typography>
          <Typography variant="bodySmall" color="text.secondary">{it.serial != null ? `#${it.serial} из ${it.edition_size}` : `Тираж ${it.edition_size}`}</Typography>
        </Box>
      </ButtonBase>
      <Box sx={{ p: 1.25, pt: 0.75, mt: 'auto' }}>{footer}</Box>
    </Box>
  );
}
export const Grid = ({ children }) => <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 1.25 }}>{children}</Box>;

function Market({ wallet, onChanged, onMsg }) {
  const [search, setSearch] = useState('');
  const [rarity, setRarity] = useState('');
  const [sort, setSort] = useState('new');
  const [rows, setRows] = useState(null);
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('market_search', { p_search: search || null, p_rarity: rarity || null, p_sort: sort, p_limit: 60, p_offset: 0 });
    if (error) onMsg({ error: error.message }); else setRows(data || []);
  }, [search, rarity, sort]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = setTimeout(load, search ? 300 : 0); return () => clearTimeout(t); }, [load, search]);

  async function buy(l) {
    const { error } = await supabase.rpc('buy_listing', { p_listing: l.listing_id });
    if (error) { onMsg({ error: error.message }); return; }
    onMsg({ ok: `Куплено: ${l.name}` }); load(); onChanged();
  }
  return (
    <Box>
      <Typography variant="bodySmall" color="text.secondary" sx={{ display: 'block', mb: 1 }}>Рынок: с каждой продажи 3% уходит в казну (платит продавец). Официальный магазин — без наценки.</Typography>
      <TextField
        size="small" fullWidth placeholder="Поиск по предметам и продавцам" value={search} onChange={(e) => setSearch(e.target.value)} sx={{ mb: 1 }}
        slotProps={{ input: { startAdornment: <SearchRoundedIcon fontSize="small" sx={{ mr: 1, color: 'text.secondary' }} />, 'aria-label': 'Поиск по рынку' } }}
      />
      <Box sx={{ display: 'flex', gap: 0.75, alignItems: 'center', overflowX: 'auto', pb: 1, mb: 1 }}>
        <Chip label="Все" onClick={() => setRarity('')} color={rarity === '' ? 'primary' : 'default'} />
        {RARITIES.map((r) => <Chip key={r.id} label={r.label} onClick={() => setRarity(r.id)} color={rarity === r.id ? 'primary' : 'default'} />)}
        <Box sx={{ flex: 1 }} />
        <TextField select size="small" value={sort} onChange={(e) => setSort(e.target.value)} sx={{ minWidth: 150 }} aria-label="Сортировка">
          <MenuItem value="new">Новые</MenuItem><MenuItem value="price_asc">Дешевле</MenuItem><MenuItem value="price_desc">Дороже</MenuItem><MenuItem value="rarity">По редкости</MenuItem>
        </TextField>
      </Box>
      {rows === null && <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress size={24} /></Box>}
      {rows?.length === 0 && <Typography color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>На рынке пока ничего нет.</Typography>}
      <Grid>
        {rows?.map((l) => (
          <ItemCard
            key={l.listing_id} it={l}
            footer={(
              <Stack spacing={0.5}>
                <Typography variant="bodySmall" color="text.secondary" noWrap>@{l.seller_username}</Typography>
                <Button size="small" variant="contained" disabled={!wallet || wallet.balance < l.price} onClick={() => buy(l)}>{formatSault(l.price)} Sault</Button>
              </Stack>
            )}
          />
        ))}
      </Grid>
    </Box>
  );
}

function Shop({ wallet, onChanged, onMsg }) {
  const [items, setItems] = useState(null);
  const load = useCallback(async () => {
    const { data } = await supabase.from('items').select('id, name, image_url, rarity, edition_size, minted, official_price').not('official_price', 'is', null).order('created_at', { ascending: false });
    setItems(data || []);
  }, []);
  useEffect(() => { load(); }, [load]);
  async function buy(it) {
    const { error } = await supabase.rpc('buy_official', { p_item: it.id });
    if (error) { onMsg({ error: error.message }); return; }
    onMsg({ ok: `Куплено: ${it.name}` }); load(); onChanged();
  }
  return (
    <Box>
      <Typography variant="bodySmall" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>Официальные выпуски: тираж ограничен, оплата сразу.</Typography>
      {items === null && <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress size={24} /></Box>}
      {items?.length === 0 && <Typography color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>В магазине пока пусто.</Typography>}
      <Grid>
        {items?.map((it) => {
          const left = it.edition_size - it.minted;
          return (
            <ItemCard
              key={it.id} it={it}
              footer={(
                <Stack spacing={0.5}>
                  <Typography variant="bodySmall" color="text.secondary">Осталось {left} из {it.edition_size}</Typography>
                  <Button size="small" variant="contained" disabled={left <= 0 || !wallet || wallet.balance < it.official_price} onClick={() => buy(it)}>
                    {left <= 0 ? 'Распродано' : `${formatSault(it.official_price)} Sault`}
                  </Button>
                </Stack>
              )}
            />
          );
        })}
      </Grid>
    </Box>
  );
}

function Inventory({ onMsg, onChanged }) {
  const [items, setItems] = useState(null);
  const [selling, setSelling] = useState(null);
  const [price, setPrice] = useState('');
  const load = useCallback(async () => { const { data } = await supabase.rpc('my_inventory'); setItems(data || []); }, []);
  useEffect(() => { load(); }, [load]);

  async function list() {
    const { error } = await supabase.rpc('list_copy', { p_copy: selling.copy_id, p_price: parseInt(price, 10) });
    if (error) { onMsg({ error: error.message }); return; }
    setSelling(null); setPrice(''); onMsg({ ok: 'Выставлено на рынок' }); load();
  }
  async function cancel(it) { await supabase.rpc('cancel_listing', { p_listing: it.listing_id }); load(); onChanged(); }

  return (
    <Box>
      {items === null && <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress size={24} /></Box>}
      {items?.length === 0 && <Typography color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>У вас пока нет предметов. Загляните в магазин или на рынок.</Typography>}
      <Grid>
        {items?.map((it) => (
          <ItemCard
            key={it.copy_id} it={it}
            footer={it.listing_id
              ? <Button size="small" color="warning" onClick={() => cancel(it)}>Снять · {formatSault(it.listing_price)}</Button>
              : <Button size="small" variant="outlined" onClick={() => setSelling(it)}>Продать</Button>}
          />
        ))}
      </Grid>
      <Dialog open={!!selling} onClose={() => setSelling(null)} fullWidth maxWidth="xs">
        <DialogTitle>Продать «{selling?.name}»</DialogTitle>
        <DialogContent>
          <TextField autoFocus fullWidth size="small" label="Цена, Sault" value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, '').slice(0, 12))} sx={{ mt: 1 }} slotProps={{ htmlInput: { inputMode: 'numeric' } }} />
        </DialogContent>
        <DialogActions><Button onClick={() => setSelling(null)}>Отмена</Button><Button variant="contained" disabled={!parseInt(price, 10)} onClick={list}>Выставить</Button></DialogActions>
      </Dialog>
    </Box>
  );
}

// Предмет за предмет и/или за Sault
function Trades({ onMsg, onChanged }) {
  const [trades, setTrades] = useState([]);
  const [info, setInfo] = useState({});
  const [composing, setComposing] = useState(false);
  const [uid, setUid] = useState(null);

  const load = useCallback(async () => {
    const { data: u } = await supabase.auth.getUser();
    setUid(u?.user?.id || null);
    const { data } = await supabase.rpc('my_trades');
    setTrades(data || []);
    const ids = [...new Set((data || []).flatMap((t) => [...t.give_copies, ...t.want_copies]))];
    if (ids.length) {
      const { data: c } = await supabase.rpc('copies_info', { p_ids: ids });
      setInfo(Object.fromEntries((c || []).map((x) => [x.copy_id, x])));
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function respond(t, accept) {
    const { error } = await supabase.rpc('respond_trade', { p_trade: t.id, p_accept: accept });
    if (error) onMsg({ error: error.message }); else onMsg({ ok: accept ? 'Обмен выполнен' : 'Обмен отклонён' });
    load(); onChanged();
  }
  async function cancel(t) { await supabase.rpc('cancel_trade', { p_trade: t.id }); load(); }

  const names = (ids) => ids.map((id) => info[id] ? `${info[id].name} #${info[id].serial}` : 'предмет').join(', ');
  const side = (ids, sault) => [ids.length ? names(ids) : null, sault > 0 ? `${formatSault(sault)} Sault` : null].filter(Boolean).join(' + ') || '—';
  const status = { pending: 'ждёт ответа', accepted: 'принят', declined: 'отклонён', cancelled: 'отменён' };

  return (
    <Box>
      <Button variant="contained" onClick={() => setComposing(true)} sx={{ mb: 2 }}>Предложить обмен</Button>
      {trades.length === 0 && <Typography color="text.secondary" sx={{ textAlign: 'center', py: 3 }}>Обменов пока нет.</Typography>}
      <Stack spacing={1}>
        {trades.map((t) => {
          return (
            <Box key={t.id} sx={{ p: 1.5, borderRadius: '16px', bgcolor: (tt) => tt.m3.surface1 }}>
              <Typography sx={{ fontWeight: 600 }}>@{t.from_username} → @{t.to_username}</Typography>
              <Typography variant="bodyMedium">Отдаёт: {side(t.give_copies, t.give_sault)}</Typography>
              <Typography variant="bodyMedium">Хочет: {side(t.want_copies, t.want_sault)}</Typography>
              <Typography variant="bodySmall" color="text.secondary">{status[t.status]}</Typography>
              {t.status === 'pending' && (
                <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                  {t.to_user === uid && <Button size="small" variant="contained" onClick={() => respond(t, true)}>Принять</Button>}
                  {t.to_user === uid && <Button size="small" onClick={() => respond(t, false)}>Отклонить</Button>}
                  {t.from_user === uid && <Button size="small" color="warning" onClick={() => cancel(t)}>Отменить</Button>}
                </Stack>
              )}
            </Box>
          );
        })}
      </Stack>
      {composing && <TradeComposer onClose={() => setComposing(false)} onDone={() => { setComposing(false); onMsg({ ok: 'Предложение отправлено' }); load(); }} onMsg={onMsg} />}
    </Box>
  );
}

function TradeComposer({ onClose, onDone, onMsg }) {
  const [username, setUsername] = useState('');
  const [mine, setMine] = useState([]);
  const [theirs, setTheirs] = useState(null);
  const [give, setGive] = useState([]);
  const [want, setWant] = useState([]);
  const [giveSault, setGiveSault] = useState('');
  const [wantSault, setWantSault] = useState('');

  useEffect(() => { supabase.rpc('my_inventory').then(({ data }) => setMine((data || []).filter((x) => !x.listing_id))); }, []);
  async function findUser() {
    const { data, error } = await supabase.rpc('user_inventory', { p_username: username });
    if (error) { onMsg({ error: error.message }); return; }
    setTheirs((data || []).filter((x) => !x.listed)); setWant([]);
  }
  const toggle = (list, setList, id) => setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  async function send() {
    const { error } = await supabase.rpc('create_trade', {
      p_to_username: username, p_give: give, p_give_sault: parseInt(giveSault, 10) || 0, p_want: want, p_want_sault: parseInt(wantSault, 10) || 0,
    });
    if (error) onMsg({ error: error.message }); else onDone();
  }
  const pick = (items, sel, setSel) => (
    <Box sx={{ display: 'flex', gap: 0.75, overflowX: 'auto', pb: 0.5 }}>
      {items.length === 0 && <Typography variant="bodySmall" color="text.secondary">Нет предметов</Typography>}
      {items.map((it) => (
        <ButtonBase key={it.copy_id} onClick={() => toggle(sel, setSel, it.copy_id)} aria-pressed={sel.includes(it.copy_id)} aria-label={`${it.name} #${it.serial}`}
          sx={{ flexShrink: 0, width: 76, borderRadius: '12px', p: 0.5, border: '2px solid', borderColor: sel.includes(it.copy_id) ? 'primary.main' : 'divider' }}>
          <Box component="img" src={it.image_url} alt="" sx={{ width: '100%', aspectRatio: '1 / 1', objectFit: 'contain' }} />
        </ButtonBase>
      ))}
    </Box>
  );
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Предложить обмен</DialogTitle>
      <DialogContent>
        <Stack spacing={1.5} sx={{ pt: 0.5 }}>
          <Stack direction="row" spacing={1}>
            <TextField size="small" fullWidth label="Ник собеседника" value={username} onChange={(e) => setUsername(e.target.value.replace('@', ''))} />
            <Button onClick={findUser} disabled={!username}>Найти</Button>
          </Stack>
          <Typography variant="labelLarge">Вы отдаёте</Typography>
          {pick(mine, give, setGive)}
          <TextField size="small" label="+ Sault от вас" value={giveSault} onChange={(e) => setGiveSault(e.target.value.replace(/\D/g, '').slice(0, 12))} slotProps={{ htmlInput: { inputMode: 'numeric' } }} />
          {theirs && (
            <>
              <Typography variant="labelLarge">Вы хотите</Typography>
              {pick(theirs, want, setWant)}
              <TextField size="small" label="+ Sault от собеседника" value={wantSault} onChange={(e) => setWantSault(e.target.value.replace(/\D/g, '').slice(0, 12))} slotProps={{ htmlInput: { inputMode: 'numeric' } }} />
            </>
          )}
        </Stack>
      </DialogContent>
      <DialogActions><Button onClick={onClose}>Отмена</Button><Button variant="contained" disabled={!theirs || (!give.length && !want.length && !giveSault && !wantSault)} onClick={send}>Отправить</Button></DialogActions>
    </Dialog>
  );
}

// Торговая площадка: рынок игроков, магазин администрации, инвентарь и обмены. Оплата — Sault из кошелька Walt.
export default function MarketDialog({ open, onClose }) {
  const isDesktop = useMediaQuery('(min-width:900px)');
  const [tab, setTab] = useState(0);
  const [msg, setMsg] = useState(null);
  const { wallet, reload } = useWallet(open);
  useBackHandler(open, onClose);

  return (
    <Dialog open={open} onClose={onClose} fullScreen={!isDesktop} fullWidth maxWidth="md">
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.5, pt: 'calc(env(safe-area-inset-top, 0px) + 8px)', pb: 0.5 }}>
        <IconButton onClick={onClose} aria-label="Закрыть"><CloseRoundedIcon /></IconButton>
        <Typography variant="titleLarge" sx={{ flex: 1 }}>Торговая площадка</Typography>
        {wallet && <Chip size="small" label={`${formatSault(wallet.balance)} Sault`} />}
      </Box>
      <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons="auto" sx={{ borderBottom: '1px solid', borderColor: 'divider' }}>
        <Tab label="Рынок" /><Tab label="Магазин" /><Tab label="Инвентарь" /><Tab label="Обмены" />
      </Tabs>
      <Box sx={{ flex: 1, overflowY: 'auto', p: 2 }}>
        {wallet === null && <Alert severity="info" sx={{ mb: 1.5, borderRadius: 3 }}>Для покупок и продаж откройте кошелёк Walt: Профиль → Walt.</Alert>}
        {msg?.error && <Alert severity="error" sx={{ mb: 1.5, borderRadius: 3 }} onClose={() => setMsg(null)}>{msg.error}</Alert>}
        {msg?.ok && <Alert severity="success" sx={{ mb: 1.5, borderRadius: 3 }} onClose={() => setMsg(null)}>{msg.ok}</Alert>}
        {tab === 0 && <Market wallet={wallet} onChanged={reload} onMsg={setMsg} />}
        {tab === 1 && <Shop wallet={wallet} onChanged={reload} onMsg={setMsg} />}
        {tab === 2 && <Inventory onMsg={setMsg} onChanged={reload} />}
        {tab === 3 && <Trades onMsg={setMsg} onChanged={reload} />}
      </Box>
    </Dialog>
  );
}
