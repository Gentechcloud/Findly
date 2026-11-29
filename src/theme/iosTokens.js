// Цвета «iOS-стиля» (по мотивам системных цветов iOS / Telegram iOS).
// Ключи те же, что в tokens.js, поэтому тема собирается одинаково для обоих стилей.

export const iosLight = {
  primary: '#007AFF',
  onPrimary: '#FFFFFF',
  primaryContainer: '#D6E8FF',
  onPrimaryContainer: '#00305F',

  secondary: '#8E8E93',
  onSecondary: '#FFFFFF',
  secondaryContainer: '#E5E5EA',
  onSecondaryContainer: '#1C1C1E',

  tertiary: '#FF9500',
  onTertiary: '#FFFFFF',
  tertiaryContainer: '#FFE8C2',
  onTertiaryContainer: '#4A2B00',

  error: '#FF3B30',
  onError: '#FFFFFF',
  errorContainer: '#FFDAD6',
  onErrorContainer: '#5C0A04',

  background: '#FFFFFF',
  onBackground: '#000000',
  surface: '#FFFFFF',
  onSurface: '#000000',
  surfaceVariant: '#EEEEF0',
  onSurfaceVariant: '#8A8A8E',

  surface1: '#FFFFFF',
  surface2: '#F7F7F9',
  surface3: '#F2F2F7',
  surface4: '#EDEDF2',
  surface5: '#E5E5EA',

  outline: '#C6C6C8',
  outlineVariant: '#DADADF',
  inverseSurface: '#1C1C1E',
  inverseOnSurface: '#FFFFFF',
  inversePrimary: '#0A84FF',
  shadow: '#000000',
  scrim: '#000000',
  success: '#34C759',
  online: '#34C759',

  // «Сгруппированные» списки (настройки): серый фон страницы + белые плитки
  // iOS 27: матовое стекло. Страница прозрачная — под ней цветной «подсвеченный» фон, который размывается панелями.
  groupedBg: 'transparent',
  groupedItem: 'rgba(255,255,255,0.66)',
  bubbleIn: 'rgba(255,255,255,0.78)',
  glass: {
    bar: 'rgba(255,255,255,0.58)',
    card: 'rgba(255,255,255,0.62)',
    strong: 'rgba(250,250,254,0.86)',
    border: 'rgba(255,255,255,0.7)',
    hairline: 'rgba(60,60,67,0.14)',
    shadow: '0 8px 30px rgba(40,50,110,0.12)',
    blur: 'blur(30px) saturate(190%)',
    backdrop: 'radial-gradient(820px 520px at 8% -8%, rgba(10,132,255,0.26), transparent 62%), radial-gradient(700px 520px at 105% 6%, rgba(191,90,242,0.18), transparent 62%), radial-gradient(820px 620px at 50% 112%, rgba(52,199,89,0.16), transparent 62%), #EDF0F8',
  },
};

export const iosDark = {
  primary: '#0A84FF',
  onPrimary: '#FFFFFF',
  primaryContainer: '#0A3A6B',
  onPrimaryContainer: '#D6E8FF',

  secondary: '#8E8E93',
  onSecondary: '#000000',
  secondaryContainer: '#2C2C2E',
  onSecondaryContainer: '#E5E5EA',

  tertiary: '#FF9F0A',
  onTertiary: '#000000',
  tertiaryContainer: '#4A2B00',
  onTertiaryContainer: '#FFE8C2',

  error: '#FF453A',
  onError: '#000000',
  errorContainer: '#5C0A04',
  onErrorContainer: '#FFDAD6',

  background: '#000000',
  onBackground: '#FFFFFF',
  surface: '#000000',
  onSurface: '#FFFFFF',
  surfaceVariant: '#1C1C1E',
  onSurfaceVariant: '#8E8E93',

  surface1: '#1C1C1E',
  surface2: '#242426',
  surface3: '#2C2C2E',
  surface4: '#3A3A3C',
  surface5: '#48484A',

  outline: '#545458',
  outlineVariant: '#38383A',
  inverseSurface: '#FFFFFF',
  inverseOnSurface: '#000000',
  inversePrimary: '#007AFF',
  shadow: '#000000',
  scrim: '#000000',
  success: '#30D158',
  online: '#30D158',

  groupedBg: 'transparent',
  groupedItem: 'rgba(46,46,52,0.55)',
  bubbleIn: 'rgba(72,72,80,0.6)',
  glass: {
    bar: 'rgba(30,30,36,0.55)',
    card: 'rgba(48,48,56,0.5)',
    strong: 'rgba(28,28,34,0.88)',
    border: 'rgba(255,255,255,0.13)',
    hairline: 'rgba(255,255,255,0.12)',
    shadow: '0 10px 34px rgba(0,0,0,0.5)',
    blur: 'blur(30px) saturate(190%)',
    backdrop: 'radial-gradient(820px 520px at 8% -8%, rgba(10,132,255,0.30), transparent 62%), radial-gradient(700px 520px at 105% 6%, rgba(191,90,242,0.22), transparent 62%), radial-gradient(820px 620px at 50% 112%, rgba(48,209,88,0.14), transparent 62%), #07080D',
  },
};
