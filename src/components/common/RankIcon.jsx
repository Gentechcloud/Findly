import { useId } from 'react';
import { Box } from '@mui/material';

// Звания по рейтингу (нижняя граница включительно). 0 и меньше — звания нет.
// Рисунок на погоне: f — лычка «>», b — лычка в обратную сторону «<», s — маленькая звезда в центре,
// c — маленькая звезда, G — большая золотая звезда, W — венок по бокам, E — глобус с золотыми крыльями.
export const RANKS = [
  { tier: 1, from: 1, title: 'Рядовой', art: 'f' },
  { tier: 2, from: 101, title: 'Ефрейтор', art: 'ff' },
  { tier: 3, from: 301, title: 'Младший сержант', art: 'fff' },
  { tier: 4, from: 451, title: 'Сержант', art: 'bfff' },
  { tier: 5, from: 600, title: 'Старший сержант', art: 'bsfff' },
  { tier: 6, from: 1000, title: 'Лейтенант', art: 'c' },
  { tier: 7, from: 2000, title: 'Старший лейтенант', art: 'cc' },
  { tier: 8, from: 2500, title: 'Капитан', art: 'ccc' },
  { tier: 9, from: 3100, title: 'Майор', art: 'G' },
  { tier: 10, from: 4000, title: 'Подполковник', art: 'WGGW' },
  { tier: 11, from: 4444, title: 'Полковник', art: 'WGGGW' },
  { tier: 12, from: 5100, title: 'Генерал', art: 'WGGGGW' },
  { tier: 13, from: 10000, title: 'Global', art: 'E' },
];

// Фон погона по рейтингу
function boardOf(n) {
  if (n >= 10000) return 'custom';
  if (n >= 4000) return 'gold';
  if (n >= 1000) return 'dark';
  return 'silver';
}
const BOARDS = {
  silver: ['#8A9099', '#555B63', '#2E3238'],
  dark: ['#3A3F47', '#23272D', '#101215'],
  gold: ['#9A7B22', '#6A5114', '#3A2B07'],
  custom: ['#2A2412', '#17130A', '#0A0803'],
};

export function rankFor(rating) {
  const n = Number(rating) || 0;
  if (n < 1) return { id: 'none', tier: 0, title: 'Без звания', from: 0, next: 1, art: '', board: 'silver' };
  let cur = RANKS[0];
  for (const r of RANKS) if (n >= r.from) cur = r;
  const next = RANKS.find((r) => r.from > cur.from)?.from ?? null;
  return { id: cur.tier === 13 ? 'global' : `t${cur.tier}`, tier: cur.tier, title: cur.title, from: cur.from, next, art: cur.art, board: boardOf(n) };
}

const star = (cx, cy, r, fill, stroke) => {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = (-90 + i * 36) * (Math.PI / 180); const rr = i % 2 ? r * 0.42 : r;
    return `${(cx + rr * Math.cos(a)).toFixed(2)},${(cy + rr * Math.sin(a)).toFixed(2)}`;
  }).join(' ');
  return <polygon key={`${cx}${cy}${r}`} points={pts} fill={fill} stroke={stroke} strokeWidth="0.6" strokeLinejoin="round" />;
};
const chevron = (x, dir, color) => (
  <polyline key={`c${x}${dir}`} points={dir > 0 ? `${x - 5},14 ${x + 3},24 ${x - 5},34` : `${x + 5},14 ${x - 3},24 ${x + 5},34`} fill="none" stroke={color} strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
);
// ветка венка: дуга из листьев
const wreath = (side) => {
  const sx = side === 'l' ? -1 : 1;
  return (
    <g key={`w${side}`} fill="#C9A227" stroke="#7A5F10" strokeWidth="0.4">
      {Array.from({ length: 6 }, (_, i) => {
        const y = 12 + i * 4.8; const x = sx * (3.2 + Math.sin((i / 5) * Math.PI) * 1.8);
        return <ellipse key={i} cx={x} cy={y} rx="1.2" ry="2.6" transform={`rotate(${sx * (-25 + i * 10)} ${x} ${y})`} />;
      })}
    </g>
  );
};

export function Epaulette({ rating, rank: rankProp, width = 120, customColor, withTitle = false }) {
  const rank = rankProp || rankFor(rating);
  const gid = useId().replace(/:/g, '');
  const colors = rank.board === 'custom' && customColor
    ? [customColor, `color-mix(in srgb, ${customColor} 55%, #000)`, `color-mix(in srgb, ${customColor} 25%, #000)`]
    : BOARDS[rank.board];
  const trim = rank.board === 'gold' || rank.board === 'custom' ? '#D4AF37' : '#C7CCD3';
  const art = rank.art || '';
  // Раскладываем символы по центру погона
  const gap = (ch) => (ch === 'G' ? 15 : ch === 'W' ? 9 : ch === 'c' ? 11 : ch === 's' ? 11 : 9);
  const total = art.split('').reduce((a, ch) => a + gap(ch), 0);
  let x = 60 - total / 2;
  const items = [];
  if (art === 'E') {
    items.push(
      <g key="earth" transform="translate(60 24)">
        <path d="M-6 -3C-16 -12 -30 -12 -38 -6c8 1 14 4 20 8-6 0-12 1-16 5 8 0 14-1 20-2zM6 -3c10-9 24-9 32-3-8 1-14 4-20 8 6 0 12 1 16 5-8 0-14-1-20-2z" fill="#E0B93B" stroke="#7A5F10" strokeWidth="0.5" />
        <circle r="10.5" fill="#1AA39A" stroke="#E0B93B" strokeWidth="1" />
        <path d="M-6 -5c3-3 7-2 8 1s-4 4-3 7-5 1-6-2 0-4 1-6zM3 2c3-1 6 0 6 3s-3 4-6 2z" fill="#2E7D32" />
        <path d="M-10 0h20M0 -10v20" stroke="#BFEFFF" strokeOpacity=".55" strokeWidth=".6" fill="none" />
      </g>
    );
  } else {
    art.split('').forEach((ch, i) => {
      const g = gap(ch); const cx = x + g / 2; x += g;
      if (ch === 'f') items.push(chevron(cx, 1, '#E8ECF1'));
      else if (ch === 'b') items.push(chevron(cx, -1, '#E8ECF1'));
      else if (ch === 's') items.push(star(cx, 24, 5, '#E8ECF1', '#6B7380'));
      else if (ch === 'c') items.push(star(cx, 24, 5.2, '#F3F5F8', '#6B7380'));
      else if (ch === 'G') items.push(star(cx, 24, 7.2, '#F2C53D', '#7A5F10'));
      else if (ch === 'W') items.push(<g key={`wr${i}`} transform={`translate(${cx} 24)`}>{wreath(i === 0 ? 'l' : 'r')}</g>);
    });
  }
  return (
    <Box component="span" role="img" aria-label={`Звание: ${rank.title}`} data-testid={`rank-${rank.id}`} sx={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', width, flexShrink: 0 }}>
      <svg viewBox="0 0 120 48" width="100%" style={{ display: 'block' }}>
        <defs>
          <linearGradient id={`b${gid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={colors[0]} /><stop offset="0.55" stopColor={colors[1]} /><stop offset="1" stopColor={colors[2]} />
          </linearGradient>
        </defs>
        {/* погон: прямоугольник со скошенным краем и пуговицей */}
        <path d="M4 6h96l16 9v18l-16 9H4a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3z" fill={`url(#b${gid})`} stroke={trim} strokeWidth="1.4" strokeLinejoin="round" />
        <path d="M6 9h92l12 7" fill="none" stroke="#fff" strokeOpacity=".16" strokeWidth="1" />
        <path d="M10 6v36M110 18v12" stroke="#000" strokeOpacity=".22" strokeWidth=".8" />
        <circle cx="106" cy="24" r="3.4" fill={trim} stroke="#00000066" strokeWidth=".6" />
        {rank.tier === 0 ? <path d="M42 24h36" stroke="#9AA0A8" strokeWidth="2" strokeDasharray="3 4" strokeLinecap="round" /> : items}
      </svg>
      {withTitle && <Box component="span" sx={{ fontSize: Math.max(10, width / 9), fontWeight: 700, mt: 0.25, color: 'text.secondary' }}>{rank.title}</Box>}
    </Box>
  );
}

export default function RankIcon({ rating, size = 28, rank, customColor }) {
  return <Epaulette rating={rating} rank={rank} customColor={customColor} width={Math.round(size * 2.2)} />;
}
