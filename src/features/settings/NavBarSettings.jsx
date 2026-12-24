import { Box, Typography, Switch, IconButton, Button } from '@mui/material';
import ArrowUpwardRoundedIcon from '@mui/icons-material/ArrowUpwardRounded';
import ArrowDownwardRoundedIcon from '@mui/icons-material/ArrowDownwardRounded';
import { useAppearance } from '../../theme/ThemeProvider';
import { NAV_META, NAV_LOCKED, DEFAULT_NAV_ORDER, DEFAULT_NAV_HIDDEN, visibleTabs } from '../../lib/navTabs';

// Нижняя панель на телефоне: что показывать и в каком порядке
export function NavBarEditor() {
  const a = useAppearance();
  const order = [...visibleTabs(a.navOrder, []), ...[]];
  const full = (a.navOrder || DEFAULT_NAV_ORDER).filter((id) => NAV_META[id]);
  Object.keys(NAV_META).forEach((id) => { if (!full.includes(id)) full.push(id); });
  const hidden = a.navHidden || [];
  const move = (id, d) => {
    const i = full.indexOf(id); const j = i + d;
    if (j < 0 || j >= full.length) return;
    const next = [...full]; [next[i], next[j]] = [next[j], next[i]];
    a.setNavOrder(next);
  };
  const toggle = (id) => a.setNavHidden(hidden.includes(id) ? hidden.filter((x) => x !== id) : [...hidden, id]);
  void order;
  return (
    <Box data-testid="navbar-editor">
      {full.map((id, i) => (
        <Box key={id} sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 0.5 }}>
          <Box sx={{ color: 'primary.main', display: 'flex' }}>{NAV_META[id].icon}</Box>
          <Typography sx={{ flex: 1, fontSize: 15 }}>{NAV_META[id].label}</Typography>
          <IconButton size="small" aria-label={`${NAV_META[id].label}: выше`} disabled={i === 0} onClick={() => move(id, -1)}><ArrowUpwardRoundedIcon fontSize="small" /></IconButton>
          <IconButton size="small" aria-label={`${NAV_META[id].label}: ниже`} disabled={i === full.length - 1} onClick={() => move(id, 1)}><ArrowDownwardRoundedIcon fontSize="small" /></IconButton>
          <Switch size="small" checked={NAV_LOCKED.includes(id) || !hidden.includes(id)} disabled={NAV_LOCKED.includes(id)} onChange={() => toggle(id)} slotProps={{ input: { 'aria-label': `Показывать «${NAV_META[id].label}»` } }} />
        </Box>
      ))}
      <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: 0.5 }}>«Чаты» и «Настройки» всегда остаются на панели.</Typography>
      <Button size="small" sx={{ mt: 0.5 }} onClick={() => { a.setNavOrder(DEFAULT_NAV_ORDER); a.setNavHidden(DEFAULT_NAV_HIDDEN); }}>Сбросить панель</Button>
    </Box>
  );
}

// Раздел настроек «Звонки»
export default function CallsSettings() {
  const a = useAppearance();
  const hidden = a.navHidden || [];
  const shown = !hidden.includes('calls');
  return (
    <Box sx={{ borderRadius: '12px', bgcolor: (t) => t.m3.groupedItem, p: 2, border: '1px solid', borderColor: 'divider' }} data-testid="calls-settings">
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Box sx={{ flex: 1 }}>
          <Typography sx={{ fontWeight: 600 }}>Вкладка «Звонки» в нижней панели</Typography>
          <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>Список друзей с кнопками голосового и видеозвонка. Звонить можно только друзьям.</Typography>
        </Box>
        <Switch checked={shown} onChange={() => a.setNavHidden(shown ? [...hidden, 'calls'] : hidden.filter((x) => x !== 'calls'))} slotProps={{ input: { 'aria-label': 'Показывать звонки в панели' } }} data-testid="calls-toggle" />
      </Box>
    </Box>
  );
}
