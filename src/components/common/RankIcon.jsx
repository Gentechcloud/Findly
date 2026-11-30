import { useId } from 'react';
import { Box } from '@mui/material';

// Звания по рейтингу: Silver (до 850), Gold (850–2850), Global (от 2850) — значки в духе рангов CS:GO
export function rankFor(rating) {
  const n = Number(rating) || 0;
  if (n >= 2850) return { id: 'global', title: 'Global', next: null, from: 2850 };
  if (n >= 850) return { id: 'gold', title: 'Gold', next: 2850, from: 850 };
  return { id: 'silver', title: 'Silver', next: 850, from: 0 };
}

export default function RankIcon({ rating, size = 28, rank }) {
  const r = rank || rankFor(rating);
  const gid = useId().replace(/:/g, '');
  const palette = {
    silver: ['#F4F6F8', '#9AA4AE', '#5C6670'],
    gold: ['#FFF1B8', '#F2B705', '#9A6A00'],
    global: ['#BEE3FF', '#3B8BEB', '#16408F'],
  }[r.id];
  return (
    <Box component="span" role="img" aria-label={`Ранг ${r.title}`} data-testid={`rank-${r.id}`} sx={{ display: 'inline-flex', width: size, height: size * 0.82, flexShrink: 0 }}>
      <svg viewBox="0 0 64 52" width="100%" height="100%">
        <defs>
          <linearGradient id={`g${gid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={palette[0]} /><stop offset="0.55" stopColor={palette[1]} /><stop offset="1" stopColor={palette[2]} />
          </linearGradient>
        </defs>
        {r.id === 'silver' && (
          <g fill={`url(#g${gid})`} stroke={palette[2]} strokeWidth="1.2" strokeLinejoin="round">
            <path d="M32 4 56 18v8L32 12 8 26v-8z" />
            <path d="M32 20 56 34v8L32 28 8 42v-8z" />
          </g>
        )}
        {r.id === 'gold' && (
          <g fill={`url(#g${gid})`} stroke={palette[2]} strokeWidth="1.2" strokeLinejoin="round">
            <path d="M32 3l6.2 12.6 13.9 2-10 9.8 2.4 13.8L32 34.6 19.5 41.2l2.4-13.8-10-9.8 13.9-2z" />
            <path d="M12 44l20-9 20 9v5L32 41 12 49z" />
          </g>
        )}
        {r.id === 'global' && (
          <g fill={`url(#g${gid})`} stroke={palette[2]} strokeWidth="1.2" strokeLinejoin="round">
            <circle cx="32" cy="24" r="12" />
            <path d="M32 12v24M20 24h24M23 16c6 4 12 4 18 0M23 32c6-4 12-4 18 0" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="1.4" />
            <path d="M18 20C10 16 4 18 2 22c6 0 10 2 14 6zM46 20c8-4 14-2 16 2-6 0-10 2-14 6z" />
            <path d="M22 40l10 10 10-10-10 3z" />
          </g>
        )}
      </svg>
    </Box>
  );
}
