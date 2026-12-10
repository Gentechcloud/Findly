import { useState } from 'react';
import { Box, Typography, ButtonBase } from '@mui/material';
import StorefrontRoundedIcon from '@mui/icons-material/StorefrontRounded';
import MarketDialog from '../market/MarketDialog';

// Вкладка «Сервисы»: сюда добавляются дополнительные возможности Findly. Пока — торговая площадка.
export const SERVICES = [
  { id: 'market', title: 'Торговая площадка', hint: 'Предметы, обмены, рынок за Sault', icon: <StorefrontRoundedIcon />, color: '#F59E0B' },
];

export default function ServicesTab({ compact }) {
  const [open, setOpen] = useState(null);
  return (
    <Box sx={{ width: '100%', maxWidth: 720, mx: 'auto', p: compact ? 1.5 : 0 }}>
      <Typography sx={{ fontSize: 24, fontWeight: 700, mb: 0.5, px: 0.5 }}>Сервисы</Typography>
      <Typography sx={{ fontSize: 14, color: 'text.secondary', mb: 2, px: 0.5 }}>Дополнительные возможности Findly</Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 1.5 }}>
        {SERVICES.map((s) => (
          <ButtonBase
            key={s.id} onClick={() => setOpen(s.id)} aria-label={s.title} data-testid={`service-${s.id}`}
            sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 1.25, p: 2, borderRadius: '20px', textAlign: 'left', bgcolor: (t) => t.m3.groupedItem, border: '1px solid', borderColor: 'divider', minHeight: 130 }}
          >
            <Box sx={{ width: 48, height: 48, borderRadius: '14px', bgcolor: s.color, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{s.icon}</Box>
            <Box>
              <Typography sx={{ fontWeight: 700, fontSize: 16 }}>{s.title}</Typography>
              <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{s.hint}</Typography>
            </Box>
          </ButtonBase>
        ))}
      </Box>
      <MarketDialog open={open === 'market'} onClose={() => setOpen(null)} />
    </Box>
  );
}
