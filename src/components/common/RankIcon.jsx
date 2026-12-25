import { useId } from 'react';
import { Box } from '@mui/material';

// Звания по рейтингу (нижняя граница включительно). 0 и меньше — звания нет.
// Рисунок на погоне: f — лычка «>», b — лычка в обратную сторону «<», s — маленькая звезда в центре,
// c — маленькая звезда, G — большая золотая звезда, E — глобус с золотыми крыльями.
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
  { tier: 10, from: 4000, title: 'Подполковник', art: 'GG' },
  { tier: 11, from: 4444, title: 'Полковник', art: 'GGG' },
  { tier: 12, from: 5100, title: 'Генерал', art: 'GGGG' },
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

const CY = 20; // вертикальный центр рисунка на погоне

const star = (cx, r, fill, stroke, key) => {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = (-90 + i * 36) * (Math.PI / 180); const rr = i % 2 ? r * 0.42 : r;
    return `${(cx + rr * Math.cos(a)).toFixed(2)},${(CY + 0.6 + rr * Math.sin(a)).toFixed(2)}`;
  }).join(' ');
  return <polygon key={key} points={pts} fill={fill} stroke={stroke} strokeWidth="0.6" strokeLinejoin="round" />;
};
const chevron = (cx, dir, key) => (
  <polyline key={key} points={dir > 0 ? `${cx - 3.5},${CY - 8.5} ${cx + 3},${CY} ${cx - 3.5},${CY + 8.5}` : `${cx + 3.5},${CY - 8.5} ${cx - 3},${CY} ${cx + 3.5},${CY + 8.5}`}
    fill="none" stroke="#E8ECF1" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
);

export function Epaulette({ rating, rank: rankProp, width = 120, customColor, withTitle = false }) {
  const rank = rankProp || rankFor(rating);
  const gid = useId().replace(/:/g, '');
  const colors = rank.board === 'custom' && customColor
    ? [customColor, `color-mix(in srgb, ${customColor} 55%, #000)`, `color-mix(in srgb, ${customColor} 25%, #000)`]
    : BOARDS[rank.board];
  const trim = rank.board === 'gold' || rank.board === 'custom' ? '#D4AF37' : '#C7CCD3';
  const art = rank.art || '';
  // Ширина «слота» символа; рисунок собирается по центру прямой части погона
  const gap = (ch) => (ch === 'G' ? 17 : ch === 'c' ? 13 : ch === 's' ? 12 : 10);
  const total = art.split('').reduce((acc, ch) => acc + gap(ch), 0);
  let x = 52 - total / 2;
  const items = [];
  if (art === 'E') {
    items.push(
      <g key="earth" transform={`translate(52 ${CY}) scale(0.62)`}>
        <path d="M-9 -4C-19 -14 -34 -14 -43 -7c9 1 16 5 23 9-7 0-14 1-18 6 9 0 16-1 23-3zM9 -4c10-10 25-10 34-3-9 1-16 5-23 9 7 0 14 1 18 6-9 0-16-1-23-3z" fill="#E0B93B" stroke="#7A5F10" strokeWidth="0.8" />
        <circle r="12.5" fill="#1AA39A" stroke="#E0B93B" strokeWidth="1.4" />
        <path d="M-7 -6c4-3 8-2 9 1s-4 5-3 8-6 1-7-2 0-5 1-7zM4 3c4-1 7 0 7 3s-4 5-7 2z" fill="#2E7D32" />
        <path d="M-12 0h24M0 -12v24" stroke="#BFEFFF" strokeOpacity=".55" strokeWidth=".9" fill="none" />
      </g>
    );
  } else {
    art.split('').forEach((ch, i) => {
      const g = gap(ch); const cx = x + g / 2; x += g;
      if (ch === 'f') items.push(chevron(cx, 1, i));
      else if (ch === 'b') items.push(chevron(cx, -1, i));
      else if (ch === 's') items.push(star(cx, 5, '#E8ECF1', '#6B7380', i));
      else if (ch === 'c') items.push(star(cx, 5.6, '#F3F5F8', '#6B7380', i));
      else if (ch === 'G') items.push(star(cx, 7.6, '#F2C53D', '#7A5F10', i));
    });
  }
  return (
    <Box component="span" role="img" aria-label={`Звание: ${rank.title}`} data-testid={`rank-${rank.id}`} sx={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', width, flexShrink: 0 }}>
      <svg viewBox="0 0 120 40" width="100%" style={{ display: 'block' }}>
        <defs>
          <linearGradient id={`b${gid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={colors[0]} /><stop offset="0.6" stopColor={colors[1]} /><stop offset="1" stopColor={colors[2]} />
          </linearGradient>
        </defs>
        {/* прямоугольный погон с заострённым правым краем */}
        <path d="M2 3h100l16 17-16 17H2z" fill={`url(#b${gid})`} stroke={trim} strokeWidth="1.6" strokeLinejoin="miter" />
        <path d="M5.5 6.5h95.5l12 13.5-12 13.5H5.5z" fill="none" stroke={trim} strokeOpacity=".4" strokeWidth=".8" />
        <circle cx="104" cy="20" r="2.6" fill={trim} stroke="#00000066" strokeWidth=".5" />
        {rank.tier === 0 ? <path d="M34 20h36" stroke="#9AA0A8" strokeWidth="2" strokeDasharray="3 4" strokeLinecap="round" /> : items}
      </svg>
      {withTitle && <Box component="span" sx={{ fontSize: Math.max(10, width / 9), fontWeight: 700, mt: 0.25, color: 'text.secondary' }}>{rank.title}</Box>}
    </Box>
  );
}

export default function RankIcon({ rating, size = 28, rank, customColor }) {
  return <Epaulette rating={rating} rank={rank} customColor={customColor} width={Math.round(size * 2.4)} />;
}
