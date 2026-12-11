import { useState } from 'react';
import { Box, Typography, ButtonBase, ToggleButton, ToggleButtonGroup, TextField, Slider } from '@mui/material';
import GridViewRoundedIcon from '@mui/icons-material/GridViewRounded';
import ViewListRoundedIcon from '@mui/icons-material/ViewListRounded';
import { rarityOf, RARITIES } from './marketLib';

const MODE_KEY = 'findly-inv-mode';
const SIZE_KEY = 'findly-inv-size';
const load = (k, d) => { try { return localStorage.getItem(k) || d; } catch { return d; } };

// Инвентарь как в CS2: крупные плитки сплошной сеткой (без зазоров) или список; размер плитки регулируется
export default function ItemTiles({ items, renderFooter, onItemClick, emptyText }) {
  const [mode, setMode] = useState(() => load(MODE_KEY, 'grid'));
  const [size, setSize] = useState(() => Number(load(SIZE_KEY, '170')) || 170);
  const [q, setQ] = useState('');
  const [rar, setRar] = useState('all');

  const setModeSave = (m) => { if (!m) return; setMode(m); try { localStorage.setItem(MODE_KEY, m); } catch { /* ignore */ } };
  const setSizeSave = (v) => { setSize(v); try { localStorage.setItem(SIZE_KEY, String(v)); } catch { /* ignore */ } };

  const shown = (items || []).filter((it) => (rar === 'all' || it.rarity === rar) && (!q.trim() || (it.name || '').toLowerCase().includes(q.trim().toLowerCase())));

  return (
    <Box data-testid="item-tiles">
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', mb: 1 }}>
        <TextField size="small" placeholder="Поиск предмета" value={q} onChange={(e) => setQ(e.target.value)} sx={{ flex: 1, minWidth: 140 }} />
        <ToggleButtonGroup size="small" exclusive value={rar} onChange={(_, v) => v && setRar(v)} aria-label="Редкость">
          <ToggleButton value="all" sx={{ px: 1 }}>Все</ToggleButton>
          {RARITIES.map((r) => <ToggleButton key={r.id} value={r.id} sx={{ px: 1, color: r.color, fontWeight: 700 }}>{r.label}</ToggleButton>)}
        </ToggleButtonGroup>
        <ToggleButtonGroup size="small" exclusive value={mode} onChange={(_, v) => setModeSave(v)} aria-label="Вид">
          <ToggleButton value="grid" aria-label="Сетка" data-testid="inv-mode-grid"><GridViewRoundedIcon fontSize="small" /></ToggleButton>
          <ToggleButton value="list" aria-label="Список" data-testid="inv-mode-list"><ViewListRoundedIcon fontSize="small" /></ToggleButton>
        </ToggleButtonGroup>
        {mode === 'grid' && <Slider size="small" min={110} max={260} step={10} value={size} onChange={(_, v) => setSizeSave(v)} sx={{ width: 110 }} aria-label="Размер плиток" />}
      </Box>

      {shown.length === 0 && <Typography color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>{emptyText || 'Ничего не найдено'}</Typography>}

      {mode === 'grid' ? (
        <Box sx={{ display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(${size}px, 1fr))`, gap: '1px', bgcolor: 'divider', border: '1px solid', borderColor: 'divider', borderRadius: '6px', overflow: 'hidden' }}>
          {shown.map((it) => {
            const r = rarityOf(it.rarity);
            return (
              <Box key={it.copy_id || `${it.item_id}-${it.serial}`} sx={{ position: 'relative', bgcolor: (t) => t.m3?.surface1 || 'background.paper', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                <ButtonBase onClick={onItemClick ? () => onItemClick(it) : undefined} disabled={!onItemClick} sx={{ display: 'block', width: '100%', textAlign: 'left' }}>
                  <Box sx={{ position: 'relative', aspectRatio: '1 / 1', background: `radial-gradient(circle at 50% 38%, ${r.color}40, transparent 72%)` }}>
                    <Box component="img" src={it.image_url} alt={it.name} loading="lazy" sx={{ position: 'absolute', inset: '6%', width: '88%', height: '88%', objectFit: 'contain' }} />
                    {it.serial != null && <Typography sx={{ position: 'absolute', top: 4, left: 6, fontSize: 11, fontWeight: 700, color: 'text.secondary' }}>#{it.serial}</Typography>}
                  </Box>
                  <Box sx={{ px: 1, py: 0.5 }}>
                    <Typography noWrap sx={{ fontWeight: 600, fontSize: 13 }}>{it.name}</Typography>
                  </Box>
                  <Box sx={{ height: 4, bgcolor: r.color }} />
                </ButtonBase>
                {renderFooter && <Box sx={{ p: 0.75 }}>{renderFooter(it)}</Box>}
              </Box>
            );
          })}
        </Box>
      ) : (
        <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: '6px', overflow: 'hidden' }}>
          {shown.map((it) => {
            const r = rarityOf(it.rarity);
            return (
              <Box key={it.copy_id || `${it.item_id}-${it.serial}`} sx={{ display: 'flex', alignItems: 'center', gap: 1.25, pr: 1, borderBottom: '1px solid', borderColor: 'divider', borderLeft: `4px solid ${r.color}`, bgcolor: (t) => t.m3?.surface1 || 'background.paper', '&:last-child': { borderBottom: 0 } }}>
                <ButtonBase onClick={onItemClick ? () => onItemClick(it) : undefined} disabled={!onItemClick} sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flex: 1, minWidth: 0, textAlign: 'left', py: 0.5 }}>
                  <Box component="img" src={it.image_url} alt="" loading="lazy" sx={{ width: 64, height: 64, objectFit: 'contain', background: `radial-gradient(circle, ${r.color}33, transparent 70%)` }} />
                  <Box sx={{ minWidth: 0 }}>
                    <Typography noWrap sx={{ fontWeight: 600, fontSize: 14.5 }}>{it.name}</Typography>
                    <Typography sx={{ fontSize: 12, color: r.color, fontWeight: 700 }}>{r.label}{it.serial != null ? ` · #${it.serial} из ${it.edition_size}` : it.edition_size ? ` · тираж ${it.edition_size}` : ''}</Typography>
                  </Box>
                </ButtonBase>
                {renderFooter && <Box sx={{ flexShrink: 0 }}>{renderFooter(it)}</Box>}
              </Box>
            );
          })}
        </Box>
      )}
    </Box>
  );
}
