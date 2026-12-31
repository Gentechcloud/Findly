import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Box, Typography, Button, TextField, MenuItem, Slider, ToggleButton, ToggleButtonGroup, Switch, FormControlLabel, Alert, IconButton, Tabs, Tab,
} from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { supabase } from '../../lib/supabaseClient';
import { useAppearance } from '../../theme/ThemeProvider';
import { defaultProSpec, PRO_FONTS, PRO_PATTERNS } from '../../theme/skins';
import { NAV_META } from '../../lib/navTabs';

const DRAFT_KEY = 'findly-pro-draft';
const loadDraft = () => { try { return { ...defaultProSpec(), ...(JSON.parse(localStorage.getItem(DRAFT_KEY)) || {}) }; } catch { return defaultProSpec(); } };

const COLOR_FIELDS = [
  ['background', 'Фон'], ['surface', 'Панели'], ['text', 'Текст'], ['muted', 'Второй текст'],
  ['primary', 'Главный цвет'], ['secondary', 'Дополнительный'], ['mine', 'Мои сообщения'], ['theirs', 'Сообщения собеседника'],
];

// Картинка-превью темы для площадки: мини-чат, нарисованный её цветами
export async function renderThemePreview(spec) {
  const c = { ...defaultProSpec().colors, ...(spec.colors || {}) };
  const cv = document.createElement('canvas'); cv.width = 480; cv.height = 300;
  const g = cv.getContext('2d');
  const rr = (x, y, w, h, r, fill) => { g.fillStyle = fill; g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); g.fill(); };
  const r = Math.min(24, Number(spec.shape?.radius ?? 16));
  g.fillStyle = c.background; g.fillRect(0, 0, 480, 300);
  rr(0, 0, 480, 46, 0, c.primary);
  g.fillStyle = '#fff'; g.font = 'bold 20px sans-serif'; g.fillText(spec.brand || 'Findly', 16, 30);
  rr(20, 66, 230, 44, r, c.theirs); rr(230, 124, 230, 44, r, c.mine); rr(20, 182, 190, 40, r, c.theirs);
  g.fillStyle = c.text; g.font = '14px sans-serif'; g.fillText('Привет! Как тебе тема?', 34, 94); g.fillText('Огонь 🔥', 246, 152); g.fillText('Беру!', 34, 207);
  rr(0, 244, 480, 56, 0, c.surface);
  ['💬', '👥', '📰', '👤', '⚙️'].forEach((e, i) => { g.font = '22px sans-serif'; g.fillText(spec.nav?.icons?.[['chats', 'friends', 'feed', 'profile', 'settings'][i]] || e, 52 + i * 90, 280); });
  return new Promise((res) => cv.toBlob(res, 'image/png'));
}

export default function ProThemeBuilder({ itemId, onClose }) {
  const a = useAppearance();
  const [spec, setSpec] = useState(loadDraft);
  const [tab, setTab] = useState(0);
  const [pub, setPub] = useState(false);
  const [pubForm, setPubForm] = useState({ edition: 5, price: 100 });
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const before = useRef(a.customTheme);
  const saved = useRef(false);

  // Живой просмотр: тема применяется ко всему приложению по мере правок
  useEffect(() => {
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(spec)); } catch { /* ignore */ }
    a.setCustomTheme({ key: 'pro', spec, itemId });
  }, [spec]); // eslint-disable-line react-hooks/exhaustive-deps
  const close = () => { if (!saved.current) a.setCustomTheme(before.current || null); onClose(); };

  const set = (path, val) => setSpec((s) => {
    const n = JSON.parse(JSON.stringify(s)); let o = n;
    const ks = path.split('.');
    ks.slice(0, -1).forEach((k) => { o[k] = o[k] || {}; o = o[k]; });
    o[ks[ks.length - 1]] = val;
    return n;
  });
  const col = (k) => spec.colors?.[k] || defaultProSpec().colors[k];
  const tabs = useMemo(() => ['Цвета', 'Шрифт и формы', 'Панель и иконки', 'Фон'], []);

  async function publish() {
    setBusy(true); setMsg(null);
    try {
      const { data: u } = await supabase.auth.getUser();
      const blob = await renderThemePreview(spec);
      const path = `${u.user.id}/theme-${Date.now()}.png`;
      const up = await supabase.storage.from('posts').upload(path, blob, { contentType: 'image/png' });
      if (up.error) throw new Error(up.error.message);
      const url = supabase.storage.from('posts').getPublicUrl(path).data.publicUrl;
      const { error } = await supabase.rpc('publish_pro_theme', { p_name: spec.name || 'Моя тема', p_spec: spec, p_image: url, p_edition: Number(pubForm.edition), p_price: Number(pubForm.price) });
      if (error) throw new Error(error.message);
      setMsg({ ok: true, text: `Тема «${spec.name}» выложена на площадку: ${pubForm.edition} шт. по ${pubForm.price} Sault.` }); setPub(false);
    } catch (e) { setMsg({ ok: false, text: e.message }); }
    setBusy(false);
  }
  function applyMine() { saved.current = true; a.setCustomTheme({ key: 'pro', spec, itemId }); setMsg({ ok: true, text: 'Тема включена. Она останется, пока у вас есть предмет «Findly Pro Thema».' }); }

  return (
    <Dialog open fullWidth maxWidth="sm" onClose={close} slotProps={{ paper: { sx: { alignSelf: { xs: 'flex-end', sm: 'center' }, m: { xs: 0, sm: 2 }, width: '100%', borderBottomLeftRadius: { xs: 0 }, borderBottomRightRadius: { xs: 0 }, maxHeight: '78vh' } }, backdrop: { sx: { backgroundColor: 'transparent' } } }}>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1, pb: 0.5 }}>
        <Box sx={{ flex: 1 }}>Findly Pro Thema</Box>
        <IconButton onClick={close} aria-label="Закрыть конструктор"><CloseRoundedIcon /></IconButton>
      </DialogTitle>
      <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons={false} sx={{ minHeight: 40 }}>
        {tabs.map((t) => <Tab key={t} label={t} sx={{ minHeight: 40 }} />)}
      </Tabs>
      <DialogContent dividers data-testid="pro-builder">
        {msg && <Alert severity={msg.ok ? 'success' : 'error'} sx={{ mb: 1.5 }} onClose={() => setMsg(null)}>{msg.text}</Alert>}
        {tab === 0 && (
          <Box>
            <TextField size="small" fullWidth label="Название темы" value={spec.name} onChange={(e) => set('name', e.target.value)} sx={{ mb: 1.5 }} slotProps={{ htmlInput: { maxLength: 40 } }} />
            <ToggleButtonGroup exclusive size="small" value={spec.base} onChange={(_, v) => v && set('base', v)} sx={{ mb: 1.5 }}>
              <ToggleButton value="dark">Тёмная основа</ToggleButton><ToggleButton value="light">Светлая основа</ToggleButton>
            </ToggleButtonGroup>
            {COLOR_FIELDS.map(([k, label]) => (
              <Box key={k} sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 0.4 }}>
                <Typography sx={{ flex: 1, fontSize: 14 }}>{label}</Typography>
                <input type="color" aria-label={label} value={col(k)} onChange={(e) => set(`colors.${k}`, e.target.value)} style={{ width: 46, height: 30, border: 'none', background: 'none' }} />
              </Box>
            ))}
          </Box>
        )}
        {tab === 1 && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            <TextField select size="small" label="Основной шрифт" value={spec.font} onChange={(e) => set('font', e.target.value)}>{PRO_FONTS.map((f) => <MenuItem key={f.id} value={f.id} sx={{ fontFamily: f.css }}>{f.label}</MenuItem>)}</TextField>
            <TextField select size="small" label="Шрифт заголовков" value={spec.fontDisplay} onChange={(e) => set('fontDisplay', e.target.value)}>{PRO_FONTS.map((f) => <MenuItem key={f.id} value={f.id} sx={{ fontFamily: f.css }}>{f.label}</MenuItem>)}</TextField>
            <Box><Typography sx={{ fontSize: 13, color: 'text.secondary' }}>Скругление: {spec.shape?.radius ?? 16}</Typography><Slider min={0} max={36} value={spec.shape?.radius ?? 16} onChange={(_, v) => set('shape.radius', v)} aria-label="Скругление" /></Box>
            <Box><Typography sx={{ fontSize: 13, color: 'text.secondary' }}>Толщина рамок: {spec.shape?.border ?? 0}</Typography><Slider min={0} max={4} step={1} value={spec.shape?.border ?? 0} onChange={(_, v) => set('shape.border', v)} aria-label="Рамки" /></Box>
            <ToggleButtonGroup exclusive size="small" value={spec.shape?.shadow || 'soft'} onChange={(_, v) => v && set('shape.shadow', v)}>
              <ToggleButton value="none">Без тени</ToggleButton><ToggleButton value="soft">Мягкая тень</ToggleButton><ToggleButton value="hard">Резкая тень</ToggleButton>
            </ToggleButtonGroup>
            <Box><Typography sx={{ fontSize: 13, color: 'text.secondary', mb: 0.5 }}>Пузырьки сообщений</Typography>
              <ToggleButtonGroup exclusive size="small" value={spec.bubbles} onChange={(_, v) => v && set('bubbles', v)}>
                <ToggleButton value="round">Круглые</ToggleButton><ToggleButton value="square">Квадратные</ToggleButton><ToggleButton value="outline">Контур</ToggleButton><ToggleButton value="tail">С уголком</ToggleButton>
              </ToggleButtonGroup></Box>
            <Box><Typography sx={{ fontSize: 13, color: 'text.secondary', mb: 0.5 }}>Шапка</Typography>
              <ToggleButtonGroup exclusive size="small" value={spec.header} onChange={(_, v) => v && set('header', v)}>
                <ToggleButton value="flat">Плоская</ToggleButton><ToggleButton value="gradient">Градиент</ToggleButton><ToggleButton value="stripe">Полоса</ToggleButton>
              </ToggleButtonGroup></Box>
          </Box>
        )}
        {tab === 2 && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
            <Box><Typography sx={{ fontSize: 13, color: 'text.secondary', mb: 0.5 }}>Форма выбранной вкладки</Typography>
              <ToggleButtonGroup exclusive size="small" value={spec.nav?.shape || 'pill'} onChange={(_, v) => v && set('nav.shape', v)}>
                <ToggleButton value="pill">Капсула</ToggleButton><ToggleButton value="square">Квадрат</ToggleButton><ToggleButton value="underline">Линия</ToggleButton>
              </ToggleButtonGroup></Box>
            <FormControlLabel control={<Switch checked={spec.nav?.labels !== false} onChange={(e) => set('nav.labels', e.target.checked)} />} label="Подписи под иконками" />
            <TextField size="small" label="Название в боковой панели" value={spec.brand || ''} onChange={(e) => set('brand', e.target.value)} slotProps={{ htmlInput: { maxLength: 24 } }} />
            <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>Иконки вкладок — любой эмодзи (оставьте пустым, чтобы была обычная иконка)</Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 1 }}>
              {['chats', 'friends', 'feed', 'profile', 'settings', 'services', 'calls'].map((id) => (
                <TextField key={id} size="small" label={NAV_META[id].label} value={spec.nav?.icons?.[id] || ''} onChange={(e) => set(`nav.icons.${id}`, Array.from(e.target.value).slice(0, 2).join(''))} slotProps={{ htmlInput: { 'aria-label': `Иконка: ${NAV_META[id].label}` } }} />
              ))}
            </Box>
          </Box>
        )}
        {tab === 3 && (
          <Box>
            <Typography sx={{ fontSize: 13, color: 'text.secondary', mb: 0.75 }}>Узор фона</Typography>
            <ToggleButtonGroup exclusive size="small" value={spec.background?.pattern || 'none'} onChange={(_, v) => v && set('background.pattern', v)} sx={{ flexWrap: 'wrap' }}>
              {PRO_PATTERNS.map((p) => <ToggleButton key={p.id} value={p.id}>{p.label}</ToggleButton>)}
            </ToggleButtonGroup>
          </Box>
        )}
      </DialogContent>
      <DialogActions sx={{ flexWrap: 'wrap', gap: 0.5 }}>
        <Button onClick={() => setSpec(defaultProSpec())}>Сбросить</Button>
        <Box sx={{ flex: 1 }} />
        <Button onClick={applyMine} data-testid="pro-apply">Оставить у себя</Button>
        <Button variant="contained" onClick={() => setPub(true)} data-testid="pro-publish-open">Выложить на площадку</Button>
      </DialogActions>

      <Dialog open={pub} onClose={() => setPub(false)} fullWidth maxWidth="xs">
        <DialogTitle>Выложить тему «{spec.name}»</DialogTitle>
        <DialogContent>
          <Typography sx={{ fontSize: 13.5, color: 'text.secondary', mb: 1.5 }}>Тема станет предметом: покупатели смогут примерить её на 2 минуты и купить. До 3 тем на человека, тираж 1–20.</Typography>
          <TextField fullWidth size="small" type="number" label="Тираж (штук)" value={pubForm.edition} onChange={(e) => setPubForm({ ...pubForm, edition: e.target.value })} sx={{ mb: 1.5 }} slotProps={{ htmlInput: { min: 1, max: 20 } }} />
          <TextField fullWidth size="small" type="number" label="Цена за штуку, Sault" value={pubForm.price} onChange={(e) => setPubForm({ ...pubForm, price: e.target.value })} slotProps={{ htmlInput: { min: 1 } }} />
        </DialogContent>
        <DialogActions><Button onClick={() => setPub(false)}>Отмена</Button><Button variant="contained" disabled={busy} onClick={publish} data-testid="pro-publish">Выложить</Button></DialogActions>
      </Dialog>
    </Dialog>
  );
}
