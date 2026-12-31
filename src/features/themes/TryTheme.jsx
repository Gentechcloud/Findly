import { useEffect, useState } from 'react';
import { Button, Box, Typography } from '@mui/material';
import ColorLensRoundedIcon from '@mui/icons-material/ColorLensRounded';
import { supabase } from '../../lib/supabaseClient';
import { useAppearance } from '../../theme/ThemeProvider';

const TRIAL_MS = 2 * 60 * 1000;

// Кнопка «Примерить на 2 минуты» у предмета-темы на площадке: тема включается временно и сама отключается
export default function TryTheme({ itemId, compact = false }) {
  const a = useAppearance();
  const [theme, setTheme] = useState(null);
  useEffect(() => {
    let dead = false;
    supabase.from('items').select('theme_key, theme_spec').eq('id', itemId).maybeSingle().then(({ data }) => { if (!dead && data?.theme_key) setTheme(data); });
    return () => { dead = true; };
  }, [itemId]);
  if (!theme) return null;
  const trial = a.customTheme?.trialUntil;
  return (
    <Button size="small" variant="outlined" startIcon={<ColorLensRoundedIcon />} data-testid="try-theme" onClick={() => a.setCustomTheme({ key: theme.theme_key, spec: theme.theme_spec || undefined, trialUntil: Date.now() + TRIAL_MS })} sx={compact ? { fontSize: 12 } : undefined}>
      {trial ? 'Примеряется…' : 'Примерить 2 мин'}
    </Button>
  );
}

// Полоска сверху, пока идёт примерка: сколько осталось и «вернуть сейчас»
export function TrialBanner() {
  const a = useAppearance();
  const until = a.customTheme?.trialUntil;
  const [, tick] = useState(0);
  useEffect(() => { if (!until) return undefined; const t = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(t); }, [until]);
  if (!until) return null;
  const left = Math.max(0, Math.ceil((until - Date.now()) / 1000));
  return (
    <Box data-testid="trial-banner" sx={{ position: 'fixed', left: 8, right: 8, bottom: 'calc(env(safe-area-inset-bottom, 0px) + 72px)', zIndex: 2000, display: 'flex', alignItems: 'center', gap: 1, px: 1.5, py: 0.75, borderRadius: '14px', bgcolor: 'rgba(20,20,24,0.92)', color: '#fff', boxShadow: '0 6px 20px rgba(0,0,0,.4)' }}>
      <Typography sx={{ flex: 1, fontSize: 13.5 }}>Примерка темы · осталось {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</Typography>
      <Button size="small" sx={{ color: '#fff' }} onClick={() => a.setCustomTheme(null)}>Вернуть</Button>
    </Box>
  );
}
