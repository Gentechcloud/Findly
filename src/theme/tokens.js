// Findly — Material 3 design tokens
// Seed hue: electric indigo (~245°) for primary, paired with a warm amber
// tertiary that becomes the "waveform" signature accent used across voice
// messages, loading states and empty states.

export const light = {
  primary: '#4355B9',
  onPrimary: '#FFFFFF',
  primaryContainer: '#DEE0FF',
  onPrimaryContainer: '#00105C',

  secondary: '#5A5D72',
  onSecondary: '#FFFFFF',
  secondaryContainer: '#DFE1F9',
  onSecondaryContainer: '#171B2C',

  tertiary: '#76546E',
  onTertiary: '#FFFFFF',
  tertiaryContainer: '#FFD7F1',
  onTertiaryContainer: '#2D1228',

  error: '#BA1A1A',
  onError: '#FFFFFF',
  errorContainer: '#FFDAD6',
  onErrorContainer: '#410002',

  background: '#FBF8FD',
  onBackground: '#1B1B1F',
  surface: '#FBF8FD',
  onSurface: '#1B1B1F',
  surfaceVariant: '#E3E1EC',
  onSurfaceVariant: '#46464F',

  // surface container (нейтральные, без цветной «заливки»)
  surface1: '#F5F2F7',
  surface2: '#EFEDF1',
  surface3: '#E9E7EC',
  surface4: '#E4E1E6',
  surface5: '#DEDCE0',

  outline: '#777680',
  outlineVariant: '#C7C5D0',
  inverseSurface: '#303034',
  inverseOnSurface: '#F2F0F4',
  inversePrimary: '#BAC3FF',
  shadow: '#000000',
  scrim: '#000000',
  success: '#2E7D32',
  online: '#3DDC84',
};

export const dark = {
  primary: '#BAC3FF',
  onPrimary: '#08218A',
  primaryContainer: '#293CA0',
  onPrimaryContainer: '#DEE0FF',

  secondary: '#C3C5DD',
  onSecondary: '#2C2F42',
  secondaryContainer: '#424659',
  onSecondaryContainer: '#DFE1F9',

  tertiary: '#E5BAD8',
  onTertiary: '#44273F',
  tertiaryContainer: '#5D3D56',
  onTertiaryContainer: '#FFD7F1',

  error: '#FFB4AB',
  onError: '#690005',
  errorContainer: '#93000A',
  onErrorContainer: '#FFDAD6',

  background: '#121316',
  onBackground: '#E4E1E6',
  surface: '#121316',
  onSurface: '#E4E1E6',
  surfaceVariant: '#46464F',
  onSurfaceVariant: '#C7C5D0',

  surface1: '#1A1B1F',
  surface2: '#1E1F23',
  surface3: '#292A2D',
  surface4: '#2B2C30',
  surface5: '#303135',

  outline: '#91909A',
  outlineVariant: '#46464F',
  inverseSurface: '#E4E1E6',
  inverseOnSurface: '#303034',
  inversePrimary: '#4355B9',
  shadow: '#000000',
  scrim: '#000000',
  success: '#8BD48F',
  online: '#3DDC84',
};

// M3 shape scale
export const shape = {
  none: 0,
  extraSmall: 4,
  small: 8,
  medium: 12,
  large: 16,
  extraLarge: 28,
  full: 999,
};

// M3 type scale (role -> css-ish spec). Display/Headline/Title use "Sora"
// (geometric, a little unusual — avoids the generic Inter-everywhere look),
// Body/Label use "Inter" for maximum legibility in dense chat UI.
export const typeScale = {
  fontDisplay: '"Roboto", system-ui, sans-serif',
  fontBody: '"Roboto", system-ui, sans-serif',
  displayLarge: { fontFamily: 'display', fontWeight: 400, fontSize: '3.5625rem', lineHeight: 1.12, letterSpacing: '-0.016em' },
  displayMedium: { fontFamily: 'display', fontWeight: 400, fontSize: '2.8125rem', lineHeight: 1.16 },
  displaySmall: { fontFamily: 'display', fontWeight: 400, fontSize: '2.25rem', lineHeight: 1.22 },
  headlineLarge: { fontFamily: 'display', fontWeight: 400, fontSize: '2rem', lineHeight: 1.25 },
  headlineMedium: { fontFamily: 'display', fontWeight: 400, fontSize: '1.75rem', lineHeight: 1.29 },
  headlineSmall: { fontFamily: 'display', fontWeight: 400, fontSize: '1.5rem', lineHeight: 1.33 },
  titleLarge: { fontFamily: 'display', fontWeight: 400, fontSize: '1.375rem', lineHeight: 1.27 },
  titleMedium: { fontFamily: 'body', fontWeight: 500, fontSize: '1rem', lineHeight: 1.5, letterSpacing: '0.009em' },
  titleSmall: { fontFamily: 'body', fontWeight: 500, fontSize: '0.875rem', lineHeight: 1.43, letterSpacing: '0.007em' },
  bodyLarge: { fontFamily: 'body', fontWeight: 400, fontSize: '1rem', lineHeight: 1.5, letterSpacing: '0.03em' },
  bodyMedium: { fontFamily: 'body', fontWeight: 400, fontSize: '0.875rem', lineHeight: 1.43, letterSpacing: '0.016em' },
  bodySmall: { fontFamily: 'body', fontWeight: 400, fontSize: '0.75rem', lineHeight: 1.33, letterSpacing: '0.033em' },
  labelLarge: { fontFamily: 'body', fontWeight: 500, fontSize: '0.875rem', lineHeight: 1.43, letterSpacing: '0.007em' },
  labelMedium: { fontFamily: 'body', fontWeight: 500, fontSize: '0.75rem', lineHeight: 1.33, letterSpacing: '0.042em' },
  labelSmall: { fontFamily: 'body', fontWeight: 500, fontSize: '0.6875rem', lineHeight: 1.45, letterSpacing: '0.045em' },
};

// Palette used to derive a deterministic "random" avatar color from a
// user's id/username when no photo is set (feature #2).
export const avatarPalette = [
  '#4355B9', '#8A5D00', '#2E7D32', '#B23A48', '#0B7285',
  '#7048E8', '#C2410C', '#0F766E', '#A21CAF', '#1D4ED8',
  '#B45309', '#15803D', '#BE185D', '#4338CA', '#B91C1C', '#0369A1',
];

export function colorFromString(str = '') {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  return avatarPalette[Math.abs(hash) % avatarPalette.length];
}
