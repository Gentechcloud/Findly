import { useCallback, useEffect, useState } from 'react';
import { Box, Typography, Button, ButtonBase, Chip } from '@mui/material';
import { supabase } from '../../lib/supabaseClient';
import { useAppearance } from '../../theme/ThemeProvider';
import { SKINS } from '../../theme/skins';
import ProThemeBuilder from './ProThemeBuilder';

// «Кастомные оформления»: темы, которые у вас есть как предметы (куплены и не выставлены на продажу)
export default function CustomThemesSettings() {
  const a = useAppearance();
  const [items, setItems] = useState(null);
  const [builder, setBuilder] = useState(false);
  const load = useCallback(async () => {
    const { data } = await supabase.rpc('my_theme_items');
    const seen = new Set();
    setItems((Array.isArray(data) ? data : []).filter((r) => (seen.has(r.item_id) ? false : seen.add(r.item_id))));
  }, []);
  useEffect(() => { load(); }, [load]);

  const cur = a.customTheme && !a.customTheme.trialUntil ? a.customTheme : null;
  const license = (items || []).find((r) => r.theme_key === 'pro' && !r.theme_spec);
  const apply = (r) => a.setCustomTheme({ key: r.theme_key, spec: r.theme_spec || undefined, itemId: r.item_id, opts: cur?.itemId === r.item_id ? cur.opts : undefined });
  const setOpt = (k, v) => a.setCustomTheme({ ...cur, opts: { ...(cur.opts || {}), [k]: v } });

  if (items === null) return null;
  const ready = items.filter((r) => r.theme_key && !(r.theme_key === 'pro' && !r.theme_spec));
  return (
    <Box data-testid="custom-themes">
      {items.length === 0 && <Typography sx={{ fontSize: 13.5, color: 'text.secondary' }}>Здесь появятся темы, которые вы купите на торговой площадке (раздел «Предметы»). Применить можно, пока предмет у вас и не выставлен на продажу.</Typography>}
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mt: items.length ? 0 : 1 }}>
        {ready.map((r) => {
          const active = cur?.itemId === r.item_id;
          return (
            <Box key={r.item_id} sx={{ display: 'flex', alignItems: 'center', gap: 1.25, p: 1, borderRadius: '12px', border: '1px solid', borderColor: active ? 'primary.main' : 'divider' }} data-testid="owned-theme">
              <Box component="img" src={r.image_url} alt="" sx={{ width: 48, height: 48, objectFit: 'contain', borderRadius: '8px', bgcolor: 'action.hover' }} />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography noWrap sx={{ fontWeight: 600 }}>{r.name}</Typography>
                <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{SKINS[r.theme_key]?.hint || 'Тема из конструктора Findly Pro Thema'}</Typography>
              </Box>
              {active ? <Chip size="small" color="primary" label="Включена" /> : <Button size="small" variant="contained" onClick={() => apply(r)} data-testid="apply-theme">Применить</Button>}
            </Box>
          );
        })}
      </Box>
      {cur?.key === 'coder' && (
        <Box sx={{ mt: 1.5, p: 1.25, borderRadius: '12px', bgcolor: 'action.hover' }} data-testid="coder-options">
          <Typography sx={{ fontWeight: 600, fontSize: 14, mb: 0.75 }}>Цвета Coder</Typography>
          {[['text', 'Цвет шрифта'], ['mine', 'Мои сообщения'], ['theirs', 'Сообщения собеседника']].map(([k, label]) => (
            <Box key={k} sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 0.4 }}>
              <Typography sx={{ flex: 1, fontSize: 14 }}>{label}</Typography>
              <input type="color" aria-label={label} value={(cur.opts || {})[k] || SKINS.coder.options[k]} onChange={(e) => setOpt(k, e.target.value)} style={{ width: 44, height: 30, border: 'none', background: 'none' }} />
            </Box>
          ))}
        </Box>
      )}
      <Box sx={{ display: 'flex', gap: 1, mt: 1.5, flexWrap: 'wrap' }}>
        {cur && <Button size="small" color="warning" onClick={() => a.setCustomTheme(null)} data-testid="reset-custom">Отключить кастомную тему</Button>}
        {license && <Button size="small" variant="outlined" onClick={() => setBuilder(true)} data-testid="open-builder">Findly Pro Thema: конструктор</Button>}
        {!license && <ButtonBase disabled sx={{ fontSize: 12.5, color: 'text.secondary' }}>Конструктор Findly Pro Thema открывается предметом «Findly Pro Thema» с площадки</ButtonBase>}
      </Box>
      {builder && license && <ProThemeBuilder itemId={license.item_id} onClose={() => setBuilder(false)} />}
    </Box>
  );
}
