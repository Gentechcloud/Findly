import { useEffect, useState } from 'react';
import { Box, Typography, TextField, Button, Alert, MenuItem, CircularProgress } from '@mui/material';
import { supabase } from '../../lib/supabaseClient';
import Stack from '../../components/common/Stack';
import { RarityChip } from '../market/marketLib';
import { formatSault } from '../wallet/walletLib';

// Создание предметов ограниченным тиражом (картинки-коллекционки для торговой площадки)
export default function AdminItems() {
  const [items, setItems] = useState(null);
  const [name, setName] = useState('');
  const [rarity, setRarity] = useState('rare');
  const [edition, setEdition] = useState('100');
  const [price, setPrice] = useState('');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const load = async () => {
    const { data } = await supabase.from('items').select('id, name, image_url, rarity, edition_size, minted, official_price, theme_key, theme_spec').order('created_at', { ascending: false });
    setItems(data || []);
  };
  useEffect(() => { load(); }, []);

  // Привязать к предмету тему оформления: купившие (и не продавшие) смогут включить её в настройках
  async function setTheme(it, key) {
    const { error: e } = await supabase.rpc('admin_set_item_theme', { p_item: it.id, p_key: key, p_spec: null });
    if (e) { setError(e.message); return; }
    setItems((list) => list.map((x) => (x.id === it.id ? { ...x, theme_key: key || null } : x)));
  }

  async function create() {
    setBusy(true); setError(''); setInfo('');
    try {
      if (!file) throw new Error('Выберите картинку');
      if (file.size > 3 * 1024 * 1024) throw new Error('Картинка больше 3 МБ');
      const path = `${crypto.randomUUID()}.${(file.name.split('.').pop() || 'png').toLowerCase()}`;
      const { error: upErr } = await supabase.storage.from('items').upload(path, file, { contentType: file.type });
      if (upErr) throw new Error(upErr.message);
      const url = supabase.storage.from('items').getPublicUrl(path).data.publicUrl;
      const { error: e } = await supabase.rpc('admin_create_item', {
        p_name: name, p_image_url: url, p_rarity: rarity, p_edition: parseInt(edition, 10), p_price: price === '' ? null : parseInt(price, 10),
      });
      if (e) throw new Error(e.message);
      setInfo('Предмет создан'); setName(''); setFile(null); setPrice(''); load();
    } catch (e) { setError(e.message); }
    setBusy(false);
  }

  return (
    <Box>
      <Box sx={{ borderRadius: '12px', border: '1px solid', borderColor: 'divider', p: 2, mb: 2 }}>
        <Typography sx={{ fontWeight: 600, mb: 1 }}>Новый предмет</Typography>
        {error && <Alert severity="error" sx={{ mb: 1.5, borderRadius: 3 }} onClose={() => setError('')}>{error}</Alert>}
        {info && <Alert severity="success" sx={{ mb: 1.5, borderRadius: 3 }} onClose={() => setInfo('')}>{info}</Alert>}
        <Stack spacing={1.5}>
          <TextField size="small" label="Название" value={name} onChange={(e) => setName(e.target.value.slice(0, 60))} />
          <Stack direction="row" spacing={1}>
            <TextField select size="small" label="Редкость" value={rarity} onChange={(e) => setRarity(e.target.value)} sx={{ flex: 1 }}>
              <MenuItem value="rare">Rare</MenuItem><MenuItem value="epic">Epic</MenuItem><MenuItem value="legendary">Legendary</MenuItem>
            </TextField>
            <TextField size="small" label="Тираж" value={edition} onChange={(e) => setEdition(e.target.value.replace(/\D/g, '').slice(0, 6))} sx={{ width: 110 }} slotProps={{ htmlInput: { inputMode: 'numeric' } }} />
          </Stack>
          <TextField size="small" label="Цена в магазине, Sault (пусто — не продаётся)" value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, '').slice(0, 12))} slotProps={{ htmlInput: { inputMode: 'numeric' } }} />
          <Button component="label" variant="outlined">{file ? file.name : 'Выбрать картинку'}<input type="file" accept="image/*" hidden onChange={(e) => setFile(e.target.files?.[0] || null)} /></Button>
          <Button variant="contained" onClick={create} disabled={busy || !name.trim() || !file || !parseInt(edition, 10)}>{busy ? 'Создаём…' : 'Создать'}</Button>
        </Stack>
      </Box>
      {items === null && <Box sx={{ display: 'flex', justifyContent: 'center' }}><CircularProgress size={22} /></Box>}
      <Stack spacing={1}>
        {items?.map((it) => (
          <Box key={it.id} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, p: 1, borderRadius: '14px', bgcolor: (t) => t.m3.surface1 }}>
            <Box component="img" src={it.image_url} alt="" sx={{ width: 52, height: 52, borderRadius: '10px', objectFit: 'cover' }} />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography noWrap sx={{ fontWeight: 600 }}>{it.name}</Typography>
              <Typography variant="bodySmall" color="text.secondary">{it.minted}/{it.edition_size}{it.official_price != null ? ` · ${formatSault(it.official_price)} Sault` : ' · не в магазине'}</Typography>
            </Box>
            <TextField select size="small" value={it.theme_key || ''} onChange={(e) => setTheme(it, e.target.value)} sx={{ minWidth: 118 }} disabled={!!it.theme_spec} data-testid="item-theme"
              slotProps={{ select: { displayEmpty: true }, htmlInput: { 'aria-label': 'Тема оформления' } }}>
              <MenuItem value="">Без темы</MenuItem><MenuItem value="coder">Coder</MenuItem><MenuItem value="kawaii">Kawaii</MenuItem>
              <MenuItem value="military">Military</MenuItem><MenuItem value="pda">PDA</MenuItem><MenuItem value="pro">Pro Thema (конструктор)</MenuItem>
            </TextField>
            <RarityChip rarity={it.rarity} />
          </Box>
        ))}
      </Stack>
    </Box>
  );
}
