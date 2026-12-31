import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Dialog, Box, Typography, IconButton, Button, ButtonBase, Tabs, Tab, TextField, Chip, Alert, CircularProgress, useMediaQuery, MenuItem,
  DialogTitle, DialogContent, DialogActions,
} from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import { supabase } from '../../lib/supabaseClient';
import { useBackHandler } from '../../native';
import Stack from '../../components/common/Stack';
import { ThemeProvider, createTheme, useTheme } from '@mui/material/styles';
import { RARITIES, RarityChip, rarityOf } from './marketLib';
import { formatSault, useWallet } from '../wallet/walletLib';
import ItemTiles from './ItemTiles';
import TryTheme from '../themes/TryTheme';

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

// Палитра «биржи» (Binance) + «торговой площадки» (Steam)
export const EX = { bg: '#0B0E11', panel: '#161A1E', panel2: '#1E2329', line: '#2B3139', text: '#EAECEF', dim: '#848E9C', yellow: '#F0B90B', up: '#0ECB81', down: '#F6465D' };

function Stat({ label, value, color }) {
  return (
    <Box sx={{ flex: 1, minWidth: 110 }}>
      <Typography sx={{ fontSize: 11.5, color: EX.dim }}>{label}</Typography>
      <Typography sx={{ fontSize: 17, fontWeight: 700, color: color || EX.text, fontVariantNumeric: 'tabular-nums' }}>{value}</Typography>
    </Box>
  );
}

// Страница предмета: стакан продаж (по ценовым уровням) и список лотов
function ItemMarket({ group, wallet, onBack, onChanged, onMsg }) {
  const [lots, setLots] = useState(null);
  const [level, setLevel] = useState(null);
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('market_search', { p_search: group.name, p_rarity: null, p_sort: 'price_asc', p_limit: 100, p_offset: 0 });
    if (error) { onMsg({ error: error.message }); return; }
    setLots((data || []).filter((l) => l.item_id === group.item_id));
  }, [group.item_id, group.name]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);

  async function buy(l) {
    const { error } = await supabase.rpc('buy_listing', { p_listing: l.listing_id });
    if (error) { onMsg({ error: error.message }); return; }
    onMsg({ ok: `Куплено: ${l.name} #${l.serial}` }); load(); onChanged();
  }

  const r = rarityOf(group.rarity);
  const levels = [];
  (lots || []).forEach((l) => { const x = levels.find((v) => v.price === Number(l.price)); if (x) x.qty += 1; else levels.push({ price: Number(l.price), qty: 1 }); });
  let cum = 0; levels.forEach((v) => { cum += v.qty; v.cum = cum; });
  const maxCum = cum || 1;
  const best = lots?.[0];
  const shown = (lots || []).filter((l) => level == null || Number(l.price) === level);
  const prices = (lots || []).map((l) => Number(l.price));
  const avg = prices.length ? Math.round(prices.reduce((a, b) => a + b, 0) / prices.length) : 0;

  return (
    <Box data-testid="item-market">
      <Button onClick={onBack} size="small" sx={{ color: EX.dim, mb: 1 }}>← К списку</Button>
      <Box sx={{ display: 'flex', gap: 2, alignItems: 'center', p: 1.5, borderRadius: '8px', bgcolor: EX.panel2, border: `1px solid ${EX.line}`, mb: 1.5, flexWrap: 'wrap' }}>
        <Box component="img" src={group.image_url} alt="" sx={{ width: 84, height: 84, objectFit: 'contain', borderRadius: '8px', bgcolor: EX.bg, border: `1px solid ${r.color}88` }} />
        <Box sx={{ flex: 1, minWidth: 160 }}>
          <Typography sx={{ fontSize: 20, fontWeight: 700, color: r.color }}>{group.name}</Typography>
          <Box sx={{ mt: 0.5, display: 'flex', gap: 1, alignItems: 'center' }}><RarityChip rarity={group.rarity} /><Typography sx={{ fontSize: 12.5, color: EX.dim }}>Тираж {group.edition_size}</Typography></Box>
        </Box>
        <TryTheme itemId={group.item_id} />
        <Stat label="Лучшая цена" value={best ? `${formatSault(best.price)} Sault` : '—'} color={EX.up} />
        <Stat label="Средняя" value={avg ? `${formatSault(avg)}` : '—'} />
        <Stat label="Лотов" value={lots?.length ?? '…'} />
        <Button variant="contained" disabled={!best || !wallet || wallet.balance < best.price} onClick={() => buy(best)} sx={{ bgcolor: EX.up, color: '#0B0E11', fontWeight: 700, '&:hover': { bgcolor: EX.up, filter: 'brightness(1.1)' }, '&.Mui-disabled': { bgcolor: EX.line, color: EX.dim } }}>
          Купить дешевле всех
        </Button>
      </Box>

      {lots === null && <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress size={24} /></Box>}
      {lots && (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '340px 1fr' }, gap: 1.5 }}>
          <Box sx={{ borderRadius: '8px', bgcolor: EX.panel2, border: `1px solid ${EX.line}`, overflow: 'hidden' }}>
            <Typography sx={{ px: 1.5, py: 1, fontWeight: 700, fontSize: 13.5, borderBottom: `1px solid ${EX.line}` }}>Стакан продаж</Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 60px 70px', px: 1.5, py: 0.5, fontSize: 11.5, color: EX.dim }}><span>Цена (Sault)</span><Box component="span" sx={{ textAlign: 'right' }}>Шт.</Box><Box component="span" sx={{ textAlign: 'right' }}>Всего</Box></Box>
            {[...levels].reverse().map((v) => (
              <ButtonBase key={v.price} onClick={() => setLevel(level === v.price ? null : v.price)} aria-label={`Цена ${v.price}`}
                sx={{ position: 'relative', display: 'grid', gridTemplateColumns: '1fr 60px 70px', width: '100%', px: 1.5, py: 0.4, fontSize: 13, fontVariantNumeric: 'tabular-nums', textAlign: 'left', outline: level === v.price ? `1px solid ${EX.yellow}` : 'none' }}>
                <Box sx={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: `${(v.cum / maxCum) * 100}%`, bgcolor: 'rgba(246,70,93,0.14)' }} />
                <Box component="span" sx={{ position: 'relative', color: EX.down, fontWeight: 600 }}>{formatSault(v.price)}</Box>
                <Box component="span" sx={{ position: 'relative', textAlign: 'right' }}>{v.qty}</Box>
                <Box component="span" sx={{ position: 'relative', textAlign: 'right', color: EX.dim }}>{v.cum}</Box>
              </ButtonBase>
            ))}
            {best && <Box sx={{ px: 1.5, py: 1, borderTop: `1px solid ${EX.line}`, borderBottom: `1px solid ${EX.line}`, my: 0.5 }}><Typography sx={{ fontSize: 20, fontWeight: 700, color: EX.up, fontVariantNumeric: 'tabular-nums' }}>{formatSault(best.price)} <Box component="span" sx={{ fontSize: 12, color: EX.dim, fontWeight: 400 }}>лучшая цена</Box></Typography></Box>}
            {lots.length === 0 && <Typography sx={{ p: 2, color: EX.dim, fontSize: 13 }}>Сейчас этот предмет никто не продаёт.</Typography>}
          </Box>

          <Box sx={{ borderRadius: '8px', bgcolor: EX.panel2, border: `1px solid ${EX.line}`, overflow: 'hidden' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', px: 1.5, py: 1, borderBottom: `1px solid ${EX.line}` }}>
              <Typography sx={{ fontWeight: 700, fontSize: 13.5, flex: 1 }}>Лоты{level != null ? ` по ${formatSault(level)}` : ''}</Typography>
              {level != null && <Button size="small" onClick={() => setLevel(null)} sx={{ color: EX.yellow }}>Сбросить</Button>}
            </Box>
            {shown.map((l) => (
              <Box key={l.listing_id} sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.5, py: 0.75, borderBottom: `1px solid ${EX.line}` }}>
                <Typography sx={{ fontSize: 13.5, fontWeight: 600, width: 70 }}>#{l.serial}</Typography>
                <Typography noWrap sx={{ flex: 1, fontSize: 13, color: EX.dim }}>@{l.seller_username}</Typography>
                <Typography sx={{ fontSize: 14, fontWeight: 700, color: EX.text, fontVariantNumeric: 'tabular-nums' }}>{formatSault(l.price)}</Typography>
                <Button size="small" variant="contained" disabled={!wallet || wallet.balance < l.price} onClick={() => buy(l)} sx={{ bgcolor: EX.up, color: '#0B0E11', fontWeight: 700, minWidth: 74, '&:hover': { bgcolor: EX.up }, '&.Mui-disabled': { bgcolor: EX.line, color: EX.dim } }}>Купить</Button>
              </Box>
            ))}
          </Box>
        </Box>
      )}
    </Box>
  );
}

function Market({ wallet, onChanged, onMsg }) {
  const [search, setSearch] = useState('');
  const [rarity, setRarity] = useState('');
  const [sort, setSort] = useState('price_asc');
  const [rows, setRows] = useState(null);
  const [open, setOpen] = useState(null);
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('market_search', { p_search: search || null, p_rarity: rarity || null, p_sort: sort, p_limit: 100, p_offset: 0 });
    if (error) onMsg({ error: error.message }); else setRows(data || []);
  }, [search, rarity, sort]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = setTimeout(load, search ? 300 : 0); return () => clearTimeout(t); }, [load, search]);

  // Лоты одного предмета собираем в одну строку: «от цены» и количество (как на торговой площадке Steam)
  const groups = [];
  (rows || []).forEach((l) => {
    let g = groups.find((x) => x.item_id === l.item_id);
    if (!g) { g = { item_id: l.item_id, name: l.name, image_url: l.image_url, rarity: l.rarity, edition_size: l.edition_size, count: 0, min: Number(l.price), sum: 0 }; groups.push(g); }
    g.count += 1; g.sum += Number(l.price); g.min = Math.min(g.min, Number(l.price));
  });
  if (sort === 'price_desc') groups.sort((a, b) => b.min - a.min); else if (sort === 'price_asc') groups.sort((a, b) => a.min - b.min);
  const totalLots = rows?.length || 0;
  const volume = (rows || []).reduce((a, l) => a + Number(l.price), 0);
  const cheapest = groups.length ? Math.min(...groups.map((g) => g.min)) : 0;

  if (open) return <ItemMarket group={open} wallet={wallet} onBack={() => { setOpen(null); load(); }} onChanged={onChanged} onMsg={onMsg} />;

  return (
    <Box>
      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', p: 1.5, borderRadius: '8px', bgcolor: EX.panel2, border: `1px solid ${EX.line}`, mb: 1.5 }}>
        <Stat label="Лотов на рынке" value={totalLots} />
        <Stat label="Видов предметов" value={groups.length} />
        <Stat label="Минимальная цена" value={cheapest ? `${formatSault(cheapest)}` : '—'} color={EX.up} />
        <Stat label="Объём предложений" value={`${formatSault(volume)}`} color={EX.yellow} />
      </Box>
      <Typography sx={{ fontSize: 12, color: EX.dim, display: 'block', mb: 1 }}>С каждой продажи 3% уходит в казну (платит продавец). Нажмите на предмет, чтобы увидеть стакан и лоты.</Typography>
      <TextField
        size="small" fullWidth placeholder="Поиск по предметам и продавцам" value={search} onChange={(e) => setSearch(e.target.value)} sx={{ mb: 1 }}
        slotProps={{ input: { startAdornment: <SearchRoundedIcon fontSize="small" sx={{ mr: 1, color: EX.dim }} />, 'aria-label': 'Поиск по рынку' } }}
      />
      <Box sx={{ display: 'flex', gap: 0.75, alignItems: 'center', overflowX: 'auto', pb: 1, mb: 0.5 }}>
        <Chip label="Все" onClick={() => setRarity('')} color={rarity === '' ? 'primary' : 'default'} />
        {RARITIES.map((r) => <Chip key={r.id} label={r.label} onClick={() => setRarity(r.id)} color={rarity === r.id ? 'primary' : 'default'} />)}
        <Box sx={{ flex: 1 }} />
        <TextField select size="small" value={sort} onChange={(e) => setSort(e.target.value)} sx={{ minWidth: 150 }} aria-label="Сортировка">
          <MenuItem value="price_asc">Дешевле</MenuItem><MenuItem value="price_desc">Дороже</MenuItem><MenuItem value="new">Новые</MenuItem><MenuItem value="rarity">По редкости</MenuItem>
        </TextField>
      </Box>
      {rows === null && <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress size={24} /></Box>}
      {rows?.length === 0 && <Typography sx={{ textAlign: 'center', py: 4, color: EX.dim }}>На рынке пока ничего нет.</Typography>}
      {groups.length > 0 && (
        <Box sx={{ borderRadius: '8px', overflow: 'hidden', border: `1px solid ${EX.line}` }}>
          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 70px 120px', px: 1.5, py: 0.75, bgcolor: EX.panel2, fontSize: 11.5, color: EX.dim, textTransform: 'uppercase', letterSpacing: 0.4 }}>
            <span>Предмет</span><Box component="span" sx={{ textAlign: 'right' }}>Лотов</Box><Box component="span" sx={{ textAlign: 'right' }}>Цена от</Box>
          </Box>
          {groups.map((g) => {
            const r = rarityOf(g.rarity);
            return (
              <ButtonBase key={g.item_id} onClick={() => setOpen(g)} aria-label={g.name} data-testid="market-row"
                sx={{ display: 'grid', gridTemplateColumns: '1fr 70px 120px', width: '100%', alignItems: 'center', px: 1.5, py: 0.75, textAlign: 'left', borderTop: `1px solid ${EX.line}`, bgcolor: EX.panel, '&:hover': { bgcolor: EX.panel2 } }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
                  <Box component="img" src={g.image_url} alt="" sx={{ width: 46, height: 46, objectFit: 'contain', borderRadius: '6px', bgcolor: EX.bg, border: `1px solid ${r.color}66`, flexShrink: 0 }} />
                  <Box sx={{ minWidth: 0 }}>
                    <Typography noWrap sx={{ fontWeight: 600, fontSize: 14.5, color: r.color }}>{g.name}</Typography>
                    <Typography sx={{ fontSize: 11.5, color: EX.dim }}>{r.label} · тираж {g.edition_size}</Typography>
                  </Box>
                </Box>
                <Typography sx={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{g.count}</Typography>
                <Typography sx={{ textAlign: 'right', fontWeight: 700, color: EX.up, fontVariantNumeric: 'tabular-nums' }}>{formatSault(g.min)}</Typography>
              </ButtonBase>
            );
          })}
        </Box>
      )}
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
                  <TryTheme itemId={it.id} compact />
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
      {items?.length > 0 && (
        <ItemTiles
          items={items}
          renderFooter={(it) => (it.listing_id
            ? <Button size="small" color="warning" onClick={() => cancel(it)}>Снять · {formatSault(it.listing_price)}</Button>
            : <Button size="small" variant="outlined" onClick={() => setSelling(it)}>Продать</Button>)}
        />
      )}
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
function MarketDialogInner({ open, onClose }) {
  const isDesktop = useMediaQuery('(min-width:900px)');
  const [tab, setTab] = useState(0);
  const [msg, setMsg] = useState(null);
  const { wallet, reload } = useWallet(open);
  useBackHandler(open, onClose);

  return (
    <Dialog open={open} onClose={onClose} fullScreen={!isDesktop} fullWidth maxWidth="md">
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.5, pt: 'calc(env(safe-area-inset-top, 0px) + 8px)', pb: 0.5 }}>
        <IconButton onClick={onClose} aria-label="Закрыть"><CloseRoundedIcon /></IconButton>
        <Typography variant="titleLarge" sx={{ flex: 1, fontWeight: 800, letterSpacing: 0.3 }}><Box component="span" sx={{ color: EX.yellow }}>Findly</Box> Market</Typography>
        {wallet && <Chip size="small" label={`Баланс: ${formatSault(wallet.balance)} Sault`} sx={{ bgcolor: EX.panel2, color: EX.up, fontWeight: 700, border: `1px solid ${EX.line}` }} />}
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

// Тёмная «биржевая» тема только внутри торговой площадки
export default function MarketDialog(props) {
  const outer = useTheme();
  const theme = useMemo(() => createTheme(outer, {
    palette: {
      mode: 'dark', primary: { main: EX.yellow, contrastText: '#0B0E11' }, background: { default: EX.bg, paper: EX.panel }, text: { primary: EX.text, secondary: EX.dim }, divider: EX.line,
    },
    m3: { ...outer.m3, surface1: EX.panel2, surface2: EX.panel2, surface3: EX.line, groupedItem: EX.panel2 },
    components: {
      MuiDialog: { styleOverrides: { paper: { backgroundImage: 'none', backgroundColor: EX.bg, color: EX.text } } },
      MuiTab: { styleOverrides: { root: { textTransform: 'none', fontWeight: 600, '&.Mui-selected': { color: EX.yellow } } } },
      MuiTabs: { styleOverrides: { indicator: { backgroundColor: EX.yellow } } },
      MuiButton: { styleOverrides: { root: { borderRadius: 4 } } },
      MuiChip: { styleOverrides: { root: { borderRadius: 4 } } },
    },
  }), [outer]);
  return <ThemeProvider theme={theme}><MarketDialogInner {...props} /></ThemeProvider>;
}
