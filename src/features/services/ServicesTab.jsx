import { useState } from 'react';
import { Box, Typography, ButtonBase } from '@mui/material';
import StorefrontRoundedIcon from '@mui/icons-material/StorefrontRounded';
import RssFeedRoundedIcon from '@mui/icons-material/RssFeedRounded';
import MarketDialog from '../market/MarketDialog';
import RssDialog from '../rss/RssDialog';
import ForumRoundedIcon from '@mui/icons-material/ForumRounded';
import { openForum } from '../../lib/links';

// Вкладка «Сервисы»: сюда добавляются дополнительные возможности Findly. Пока — торговая площадка.
export const SERVICES = [
  { id: 'forum', title: 'Форум', hint: 'Форум: темы, треды, ссылки', icon: <ForumRoundedIcon />, color: '#3B82F6' },
  { id: 'market', title: 'Торговая площадка', hint: 'Предметы, обмены, рынок за Sault', icon: <StorefrontRoundedIcon />, color: '#F59E0B' },
  { id: 'rss', title: 'Новости (RSS)', hint: 'Ваши ленты в одном месте', icon: <RssFeedRoundedIcon />, color: '#EF6C00' },
];

export default function ServicesTab({ compact, userId, onOpen }) {
  const [open, setOpen] = useState(null);
  return (
    <Box sx={{ width: '100%', maxWidth: 720, mx: 'auto', p: compact ? 1.5 : 0 }}>
      <Typography sx={{ fontSize: 24, fontWeight: 700, mb: 0.5, px: 0.5 }}>Сервисы</Typography>
      <Typography sx={{ fontSize: 14, color: 'text.secondary', mb: 2, px: 0.5 }}>Дополнительные возможности Findly</Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 1.5 }}>
        {SERVICES.map((s) => (
          <ButtonBase
            key={s.id} onClick={() => (onOpen ? onOpen(s.id) : s.id === 'forum' ? openForum() : setOpen(s.id))} aria-label={s.title} data-testid={`service-${s.id}`}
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
      {!onOpen && <MarketDialog open={open === 'market'} onClose={() => setOpen(null)} />}
      {!onOpen && <RssDialog open={open === 'rss'} onClose={() => setOpen(null)} userId={userId} />}
    </Box>
  );
}
