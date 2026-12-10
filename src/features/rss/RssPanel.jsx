import { useCallback, useEffect, useState } from 'react';
import { Box, Typography, TextField, Button, Chip, IconButton, CircularProgress, Link } from '@mui/material';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import { loadFeeds, saveFeeds, fetchFeed, normalizeUrl, MAX_FEEDS } from './rssLib';

const fmt = (d) => { const t = new Date(d); return Number.isNaN(+t) ? '' : t.toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); };

// Окно «Новости»: пользователь сам добавляет RSS-ленты
export default function RssPanel({ userId }) {
  const [feeds, setFeeds] = useState(() => loadFeeds(userId));
  const [url, setUrl] = useState('');
  const [sel, setSel] = useState('all');
  const [data, setData] = useState({}); // url → { title, items } | { error }
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async (list) => {
    setLoading(true);
    const out = {};
    await Promise.all(list.map(async (f) => {
      try { out[f.url] = await fetchFeed(f.url); } catch (e) { out[f.url] = { error: e.message || 'Ошибка' }; }
    }));
    setData(out); setLoading(false);
  }, []);
  useEffect(() => { if (feeds.length) load(feeds); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function add(e) {
    e?.preventDefault();
    setError('');
    const u = normalizeUrl(url);
    if (!u) { setError('Введите адрес ленты, например https://example.com/rss'); return; }
    if (feeds.some((f) => f.url === u)) { setError('Эта лента уже добавлена'); return; }
    if (feeds.length >= MAX_FEEDS) { setError(`Не больше ${MAX_FEEDS} лент`); return; }
    setLoading(true);
    try {
      const f = await fetchFeed(u);
      const next = [...feeds, { url: u, title: f.title }];
      setFeeds(next); saveFeeds(userId, next); setData((d) => ({ ...d, [u]: f })); setUrl('');
    } catch (err) { setError(err.message || 'Не удалось загрузить ленту'); }
    setLoading(false);
  }

  function remove(u) {
    const next = feeds.filter((f) => f.url !== u);
    setFeeds(next); saveFeeds(userId, next); if (sel === u) setSel('all');
  }

  const items = feeds
    .filter((f) => sel === 'all' || f.url === sel)
    .flatMap((f) => (data[f.url]?.items || []).map((i) => ({ ...i, source: data[f.url].title || f.title })))
    .sort((a, b) => (new Date(b.date) || 0) - (new Date(a.date) || 0));

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }} data-testid="rss-panel">
      <Box component="form" onSubmit={add} sx={{ display: 'flex', gap: 0.75, p: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
        <TextField size="small" fullWidth value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Адрес RSS-ленты" slotProps={{ htmlInput: { 'aria-label': 'Адрес RSS-ленты' } }} />
        <Button type="submit" variant="contained" disabled={loading} startIcon={<AddRoundedIcon />} sx={{ whiteSpace: 'nowrap' }}>Добавить</Button>
        <IconButton onClick={() => load(feeds)} aria-label="Обновить" disabled={loading || !feeds.length}><RefreshRoundedIcon /></IconButton>
      </Box>
      {error && <Typography sx={{ px: 1.5, pt: 0.75, fontSize: 13, color: 'error.main' }}>{error}</Typography>}
      {feeds.length > 0 && (
        <Box sx={{ display: 'flex', gap: 0.5, p: 1, flexWrap: 'wrap' }}>
          <Chip size="small" label="Все" color={sel === 'all' ? 'primary' : 'default'} onClick={() => setSel('all')} />
          {feeds.map((f) => (
            <Chip key={f.url} size="small" label={data[f.url]?.title || f.title || f.url} color={sel === f.url ? 'primary' : 'default'} onClick={() => setSel(f.url)} onDelete={() => remove(f.url)} />
          ))}
        </Box>
      )}
      <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', px: 1.5, pb: 1.5 }}>
        {loading && <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}><CircularProgress size={22} /></Box>}
        {!feeds.length && <Typography color="text.secondary" sx={{ py: 3, textAlign: 'center', fontSize: 14 }}>Добавьте адрес RSS-ленты любого сайта — новости появятся здесь.</Typography>}
        {feeds.map((f) => data[f.url]?.error && (sel === 'all' || sel === f.url) && (
          <Typography key={f.url} sx={{ fontSize: 12.5, color: 'error.main', py: 0.5 }}>{f.title || f.url}: {data[f.url].error}</Typography>
        ))}
        {items.map((i, k) => (
          <Box key={`${i.link}-${k}`} sx={{ py: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
            <Link href={i.link} target="_blank" rel="noopener noreferrer" underline="hover" sx={{ fontWeight: 700, fontSize: 14.5 }}>{i.title}</Link>
            <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>{i.source}{i.date ? ` · ${fmt(i.date)}` : ''}</Typography>
            {i.summary && <Typography sx={{ fontSize: 13, mt: 0.25 }}>{i.summary}</Typography>}
          </Box>
        ))}
      </Box>
    </Box>
  );
}
