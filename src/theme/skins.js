// Кастомные оформления (темы-предметы): Coder, Kawaii, Military, PDA и Findly Pro Thema.
// Тема — это не только цвета: у каждой свои шрифты, формы, рамки, пузырьки сообщений, панель и эффекты (см. skins.css).
const hex = (c) => { const h = String(c || '#000000').replace('#', ''); const f = h.length === 3 ? h.split('').map((x) => x + x).join('') : h.padEnd(6, '0'); return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16)); };
const toHex = (a) => `#${a.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
export const mixHex = (a, b, t) => { const x = hex(a); const y = hex(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); };
export const lum = (c) => { const [r, g, b] = hex(c).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const readable = (bg) => (lum(bg) > 0.5 ? '#111111' : '#FFFFFF');

const MONO = '"IBM Plex Mono", ui-monospace, Menlo, Consolas, monospace';
const PIXEL = '"Press Start 2P", "IBM Plex Mono", monospace';

// Строит полную палитру из нескольких цветов
function palette({ bg, surface, text, muted, primary, secondary, tertiary, error = '#E5484D', outline, groupedItem, bubbleIn, dark }) {
  const s = (t) => mixHex(surface, dark ? '#FFFFFF' : '#000000', t);
  return {
    primary, onPrimary: readable(primary), primaryContainer: mixHex(bg, primary, dark ? 0.3 : 0.18), onPrimaryContainer: dark ? mixHex(primary, '#FFFFFF', 0.7) : mixHex(primary, '#000000', 0.6),
    secondary, onSecondary: readable(secondary), secondaryContainer: mixHex(bg, secondary, 0.25), onSecondaryContainer: text,
    tertiary: tertiary || secondary, onTertiary: readable(tertiary || secondary), tertiaryContainer: mixHex(bg, tertiary || secondary, 0.25), onTertiaryContainer: text,
    error, onError: '#FFFFFF', errorContainer: mixHex(bg, error, 0.3), onErrorContainer: text,
    background: bg, onBackground: text, surface, onSurface: text, surfaceVariant: s(0.08), onSurfaceVariant: muted,
    surface1: s(0.03), surface2: s(0.06), surface3: s(0.1), surface4: s(0.14), surface5: s(0.18),
    outline: outline || muted, outlineVariant: mixHex(surface, outline || muted, 0.45),
    inverseSurface: text, inverseOnSurface: bg, inversePrimary: primary,
    shadow: '#000000', scrim: '#000000', success: dark ? '#4ADE80' : '#2E7D32', online: dark ? '#4ADE80' : '#2E9E4F',
    groupedBg: bg, groupedItem: groupedItem || surface, bubbleIn: bubbleIn || s(0.06),
  };
}

export const SKINS = {
  coder: {
    name: 'Coder', mode: 'dark', brand: 'findly@terminal:~$', hint: 'Чёрный терминал, пиксельный шрифт. Цвета текста и сообщений настраиваются.',
    fontBody: PIXEL, fontDisplay: PIXEL, radius: { small: 0, medium: 0, large: 0, extraLarge: 0 },
    palette: palette({ dark: true, bg: '#000000', surface: '#050805', text: '#33FF66', muted: '#1FA84A', primary: '#33FF66', secondary: '#FFB000', tertiary: '#00E5FF', error: '#FF4D4D', outline: '#1FA84A', groupedItem: '#050A05', bubbleIn: '#000000' }),
    options: { text: '#33FF66', mine: '#33FF66', theirs: '#FFB000' },
  },
  kawaii: {
    name: 'Kawaii 00-х', mode: 'light', brand: 'Findly ♥', hint: 'Розовая тема из нулевых: сердечки, стикеры, округлые формы.',
    fontBody: '"Comfortaa", "Trebuchet MS", sans-serif', fontDisplay: '"Comfortaa", "Trebuchet MS", sans-serif', radius: { small: 14, medium: 20, large: 26, extraLarge: 32 },
    palette: palette({ dark: false, bg: '#FFE3F1', surface: '#FFF5FA', text: '#5B1D3E', muted: '#B0457F', primary: '#FF4FA3', secondary: '#FF9ACD', tertiary: '#B388FF', error: '#E0245E', outline: '#FF8CC6', groupedItem: '#FFFFFF', bubbleIn: '#FFFFFF' }),
  },
  military: {
    name: 'Military', mode: 'light', brand: 'FINDLY // ШТАБ', hint: 'Хаки, строгие прямые углы, трафаретный шрифт, жёсткие рамки.',
    fontBody: '"IBM Plex Mono", ui-monospace, Menlo, Consolas, monospace', fontDisplay: '"Russo One", "IBM Plex Mono", sans-serif', radius: { small: 2, medium: 2, large: 3, extraLarge: 4 },
    palette: palette({ dark: false, bg: '#CBBF98', surface: '#D9CFAC', text: '#23261A', muted: '#55582F', primary: '#4B5320', secondary: '#7A6A3A', tertiary: '#8A3B2B', error: '#9B2C1D', outline: '#3F4420', groupedItem: '#E1D8B7', bubbleIn: '#E1D8B7' }),
  },
  pda: {
    name: 'PDA S.T.A.L.K.E.R.', mode: 'dark', brand: 'PDA // FINDLY', hint: 'КПК из «Тени Чернобыля»: янтарь на тёмно-коричневом, срезанные углы, ЭЛТ-экран.',
    fontBody: MONO, fontDisplay: MONO, radius: { small: 0, medium: 0, large: 0, extraLarge: 0 },
    palette: palette({ dark: true, bg: '#120F08', surface: '#1B160B', text: '#D9B46A', muted: '#A08440', primary: '#E08A1E', secondary: '#7FA650', tertiary: '#C8553D', error: '#E5543A', outline: '#6B5A2E', groupedItem: '#211B0E', bubbleIn: '#1B160B' }),
  },
};

// Свой дизайн (Findly Pro Thema): всё описывается обычным набором настроек
export const PRO_FONTS = [
  { id: 'system', label: 'Системный', css: '"Inter", "Segoe UI", system-ui, sans-serif' },
  { id: 'serif', label: 'С засечками', css: 'Georgia, "Times New Roman", serif' },
  { id: 'mono', label: 'Моно', css: MONO },
  { id: 'pixel', label: 'Пиксельный', css: PIXEL },
  { id: 'round', label: 'Округлый', css: '"Comfortaa", "Trebuchet MS", sans-serif' },
  { id: 'stencil', label: 'Плакатный', css: '"Russo One", "Arial Black", sans-serif' },
];
export const PRO_PATTERNS = [
  { id: 'none', label: 'Без узора' }, { id: 'dots', label: 'Точки' }, { id: 'grid', label: 'Сетка' }, { id: 'stripes', label: 'Полосы' }, { id: 'hearts', label: 'Сердечки' }, { id: 'stars', label: 'Звёзды' },
];
export const defaultProSpec = () => ({
  v: 1, name: 'Моя тема', base: 'dark',
  colors: { background: '#101420', surface: '#1A2033', text: '#EAF0FF', muted: '#8C9AC2', primary: '#6C8CFF', secondary: '#FF7AC6', mine: '#6C8CFF', theirs: '#1F2740' },
  font: 'system', fontDisplay: 'system',
  shape: { radius: 16, border: 0, shadow: 'soft' }, // shadow: none | soft | hard
  bubbles: 'round', // round | square | outline | tail
  nav: { shape: 'pill', labels: true, icons: {} }, // shape: pill | square | underline ; icons: {chats:'💬', …}
  header: 'flat', // flat | gradient | stripe
  background: { pattern: 'none' },
  brand: 'Findly',
});

const PATTERN = (id, c) => {
  const col = encodeURIComponent(c);
  switch (id) {
    case 'dots': return `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='22' height='22'%3E%3Ccircle cx='3' cy='3' r='1.6' fill='${col}' fill-opacity='.35'/%3E%3C/svg%3E")`;
    case 'grid': return `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='28'%3E%3Cpath d='M28 0H0v28' fill='none' stroke='${col}' stroke-opacity='.25'/%3E%3C/svg%3E")`;
    case 'stripes': return `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24'%3E%3Cpath d='M-6 6l12-12M0 24L24 0M18 30l12-12' stroke='${col}' stroke-opacity='.22' stroke-width='3'/%3E%3C/svg%3E")`;
    case 'hearts': return `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='44' height='44'%3E%3Ctext x='8' y='20' font-size='16' fill='${col}' fill-opacity='.35'%3E%E2%99%A5%3C/text%3E%3Ctext x='28' y='40' font-size='11' fill='${col}' fill-opacity='.28'%3E%E2%99%A5%3C/text%3E%3C/svg%3E")`;
    case 'stars': return `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='44' height='44'%3E%3Ctext x='8' y='20' font-size='14' fill='${col}' fill-opacity='.35'%3E%E2%9C%A6%3C/text%3E%3Ctext x='28' y='40' font-size='9' fill='${col}' fill-opacity='.28'%3E%E2%9C%A6%3C/text%3E%3C/svg%3E")`;
    default: return 'none';
  }
};

// Превращает выбранную тему (ключ + настройки) в то, что нужно оформлению
export function resolveSkin(custom) {
  if (!custom?.key) return null;
  if (custom.key === 'pro') {
    const s = { ...defaultProSpec(), ...(custom.spec || {}) };
    const c = { ...defaultProSpec().colors, ...(s.colors || {}) };
    const dark = (s.base || 'dark') === 'dark';
    const font = (PRO_FONTS.find((f) => f.id === s.font) || PRO_FONTS[0]).css;
    const fontD = (PRO_FONTS.find((f) => f.id === s.fontDisplay) || PRO_FONTS.find((f) => f.id === s.font) || PRO_FONTS[0]).css;
    const r = Math.max(0, Math.min(36, Number(s.shape?.radius ?? 16)));
    const pal = palette({ dark, bg: c.background, surface: c.surface, text: c.text, muted: c.muted, primary: c.primary, secondary: c.secondary, bubbleIn: c.theirs });
    return {
      key: 'pro', name: s.name || 'Pro', mode: dark ? 'dark' : 'light', palette: pal, fontBody: font, fontDisplay: fontD,
      radius: { small: Math.round(r * 0.5), medium: Math.round(r * 0.75), large: r, extraLarge: Math.round(r * 1.5) }, brand: s.brand || 'Findly',
      attrs: { bubble: s.bubbles || 'round', nav: s.nav?.shape || 'pill', header: s.header || 'flat', shadow: s.shape?.shadow || 'soft', labels: s.nav?.labels === false ? 'off' : 'on' },
      vars: {
        '--sk-radius': `${r}px`, '--sk-border': `${Math.max(0, Math.min(4, Number(s.shape?.border || 0)))}px`, '--sk-mine': c.mine, '--sk-mine-text': readable(c.mine), '--sk-theirs': c.theirs, '--sk-theirs-text': readable(c.theirs),
        '--sk-primary': c.primary, '--sk-secondary': c.secondary, '--sk-pattern': PATTERN(s.background?.pattern, c.primary), '--sk-text': c.text, '--sk-bg': c.background,
      },
      navIcons: s.nav?.icons || {},
    };
  }
  const base = SKINS[custom.key];
  if (!base) return null;
  const o = { ...(base.options || {}), ...(custom.opts || {}) };
  const vars = { '--sk-pattern': custom.key === 'kawaii' ? PATTERN('hearts', '#FF4FA3') : 'none' };
  if (custom.key === 'coder') {
    vars['--c-text'] = o.text; vars['--c-mine'] = o.mine; vars['--c-theirs'] = o.theirs;
  }
  const pal = custom.key === 'coder' ? { ...base.palette, primary: o.mine, onBackground: o.text, onSurface: o.text, onSurfaceVariant: mixHex('#000000', o.text, 0.65), outline: mixHex('#000000', o.text, 0.65) } : base.palette;
  return { key: custom.key, name: base.name, mode: base.mode, palette: pal, fontBody: base.fontBody, fontDisplay: base.fontDisplay, radius: base.radius, brand: base.brand, attrs: {}, vars, navIcons: {} };
}
