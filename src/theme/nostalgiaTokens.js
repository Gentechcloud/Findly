// Тема «Nostalgia»: Frutiger Aero — глянцевые «стеклянные» панели, Windows 7 Aero, Aqua и Windows XP.
// Ключи те же, что в tokens.js / iosTokens.js, поэтому тема собирается так же, как остальные.

export const NOSTALGIA_WALLPAPERS = [
  { id: 'aqua', name: 'Aqua' },
  { id: 'aero', name: 'Aero' },
  { id: 'xp', name: 'XP' },
  { id: 'wm', name: 'Mobile' },
];

// Обои нарисованы градиентами (без внешних картинок): вода с пузырями, стекло Windows 7, холм и небо XP
const WALL = {
  aqua: [
    'radial-gradient(circle at 18% 22%, rgba(255,255,255,0.75) 0 3%, transparent 3.4%)',
    'radial-gradient(circle at 26% 64%, rgba(255,255,255,0.55) 0 2%, transparent 2.4%)',
    'radial-gradient(circle at 74% 30%, rgba(255,255,255,0.6) 0 4%, transparent 4.4%)',
    'radial-gradient(circle at 86% 74%, rgba(255,255,255,0.5) 0 2.6%, transparent 3%)',
    'radial-gradient(circle at 52% 48%, rgba(255,255,255,0.4) 0 1.6%, transparent 2%)',
    'radial-gradient(ellipse 120% 60% at 50% -10%, rgba(255,255,255,0.85), transparent 60%)',
    'linear-gradient(180deg, #7fdcff 0%, #19a9e8 42%, #0a74c9 100%)',
  ].join(','),
  aero: [
    'linear-gradient(115deg, transparent 30%, rgba(255,255,255,0.35) 38%, transparent 46%)',
    'linear-gradient(115deg, transparent 52%, rgba(255,255,255,0.22) 58%, transparent 66%)',
    'radial-gradient(ellipse 70% 55% at 30% 20%, rgba(120,255,220,0.65), transparent 70%)',
    'radial-gradient(ellipse 60% 50% at 80% 80%, rgba(40,120,255,0.7), transparent 70%)',
    'linear-gradient(135deg, #0b3a73 0%, #1e82c9 38%, #4fd0c4 70%, #b9f3e9 100%)',
  ].join(','),
  xp: [
    'radial-gradient(ellipse 140% 55% at 25% 108%, #3f9d1b 0 58%, transparent 58.4%)',
    'radial-gradient(ellipse 120% 45% at 85% 112%, #5cbf2a 0 60%, transparent 60.4%)',
    'radial-gradient(ellipse 40% 14% at 22% 30%, rgba(255,255,255,0.9), transparent 70%)',
    'radial-gradient(ellipse 34% 11% at 70% 18%, rgba(255,255,255,0.8), transparent 70%)',
    'radial-gradient(ellipse 28% 9% at 52% 42%, rgba(255,255,255,0.7), transparent 70%)',
    'linear-gradient(180deg, #2a6fd6 0%, #5a9df0 45%, #a9d3fb 72%, #cfe8c0 100%)',
  ].join(','),
};
WALL.wm = [
  'radial-gradient(ellipse 60% 90% at 78% 70%, transparent 0 52%, rgba(255,255,255,0.18) 52.5% 53.5%, transparent 54%)',
  'radial-gradient(ellipse 70% 100% at 82% 78%, transparent 0 60%, rgba(255,255,255,0.12) 60.5% 61.5%, transparent 62%)',
  'radial-gradient(ellipse 80% 55% at 12% 0%, rgba(255,255,255,0.25), transparent 65%)',
  'linear-gradient(180deg, #1c8a1c 0%, #0e6a10 55%, #084d0b 100%)',
].join(',');
export const nostalgiaWallpaper = (id) => WALL[id] || WALL.aqua;

export const nostalgiaLight = {
  primary: '#1B7FD1',          // «стеклянный» синий
  onPrimary: '#FFFFFF',
  primaryContainer: '#CFE9FB',
  onPrimaryContainer: '#06365F',

  secondary: '#3FA535',        // XP-зелёный
  onSecondary: '#FFFFFF',
  secondaryContainer: '#D9F2D2',
  onSecondaryContainer: '#123D0C',

  tertiary: '#F2B01E',         // жёлтый
  onTertiary: '#3A2A00',
  tertiaryContainer: '#FFF0B8',
  onTertiaryContainer: '#4A3500',

  error: '#D9382B', onError: '#FFFFFF', errorContainer: '#FFDAD6', onErrorContainer: '#5C0A04',

  background: '#DDEEFB', onBackground: '#0F2A44',
  surface: '#F3FAFF', onSurface: '#0F2A44',
  surfaceVariant: '#E3F1FB', onSurfaceVariant: '#4C6C88',

  surface1: '#F7FCFF', surface2: '#EAF6FE', surface3: '#DCEEFB', surface4: '#CDE6F8', surface5: '#BEDDF4',

  outline: '#7FB2D9', outlineVariant: '#B5D6EE',
  inverseSurface: '#0B2B4A', inverseOnSurface: '#FFFFFF', inversePrimary: '#8CCBFF',
  shadow: '#001B33', scrim: '#001B33',
  success: '#3FA535', online: '#3FA535',

  groupedBg: 'transparent',
  groupedItem: 'rgba(255,255,255,0.72)',
  bubbleIn: 'rgba(255,255,255,0.88)',
  glass: {
    bar: 'rgba(214,238,255,0.72)',
    card: 'rgba(255,255,255,0.68)',
    strong: 'rgba(240,250,255,0.92)',
    border: 'rgba(255,255,255,0.85)',
    hairline: 'rgba(30,110,180,0.28)',
    shadow: '0 6px 22px rgba(0,70,140,0.28), inset 0 1px 0 rgba(255,255,255,0.9)',
    blur: 'blur(14px) saturate(160%)',
    backdrop: nostalgiaWallpaper('aqua'),
  },
};

export const nostalgiaDark = {
  ...nostalgiaLight,
  primary: '#4FB0F5', onPrimary: '#04223D',
  primaryContainer: '#0F4C7E', onPrimaryContainer: '#D3ECFF',
  secondaryContainer: '#1D4A17', onSecondaryContainer: '#D9F2D2',
  background: '#07192B', onBackground: '#E6F3FF',
  surface: '#0B2238', onSurface: '#E6F3FF',
  surfaceVariant: '#12324F', onSurfaceVariant: '#9CBBD6',
  surface1: '#0E2A44', surface2: '#12324F', surface3: '#173C5E', surface4: '#1D4A72', surface5: '#255985',
  outline: '#4A7BA3', outlineVariant: '#26506F',
  inverseSurface: '#E6F3FF', inverseOnSurface: '#07192B',
  groupedItem: 'rgba(14,42,68,0.7)',
  bubbleIn: 'rgba(23,60,94,0.85)',
  glass: {
    bar: 'rgba(10,40,70,0.7)', card: 'rgba(14,42,68,0.66)', strong: 'rgba(8,30,52,0.92)',
    border: 'rgba(140,200,255,0.3)', hairline: 'rgba(140,200,255,0.25)',
    shadow: '0 6px 22px rgba(0,0,0,0.5), inset 0 1px 0 rgba(160,210,255,0.25)',
    blur: 'blur(14px) saturate(150%)', backdrop: nostalgiaWallpaper('aero'),
  },
};
