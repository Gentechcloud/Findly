import { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import { ThemeProvider as MuiThemeProvider, createTheme } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import { light, dark, typeScale } from './tokens';
import { iosLight, iosDark } from './iosTokens';
import { nostalgiaLight, nostalgiaDark, nostalgiaWallpaper } from './nostalgiaTokens';
import { mix, readableOn, luminance } from './colorUtils';
import { wallpaperCss, getCustomWallpaper, setCustomWallpaper as persistCustomWallpaper } from './wallpapers';
import { supabase } from '../lib/supabaseClient';
import { DEFAULT_NAV_ORDER, DEFAULT_NAV_HIDDEN } from '../lib/navTabs';
import './skinFonts';
import { resolveSkin } from './skins';
import { antLight, antDark, ANT_FONT_BODY, ANT_FONT_DISPLAY } from './antTokens';
import { isNative, setSystemBarsStyle } from '../native';

const STORAGE_KEY = 'findly-appearance';
const IOS_FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", system-ui, sans-serif';

const DEFAULTS = {
  mode: 'system',            // 'light' | 'dark' | 'system'
  accent: null,              // '#RRGGBB' или null (= цвет по умолчанию для выбранного стиля)
  uiStyle: isNative ? 'ios' : 'material',
  bubbleRadius: 18,          // скругление сообщений, px
  textSize: 15,              // размер текста в чате, px
  wallpaper: 'none',         // id обоев чата
  nostalgiaWallpaper: 'aqua', // обои темы Nostalgia: aqua | aero | xp | wm
  customTheme: null,  // кастомное оформление: { key, spec?, opts?, copyId?, trialUntil? }
  navOrder: DEFAULT_NAV_ORDER,  // порядок вкладок нижней панели (телефон)
  navHidden: DEFAULT_NAV_HIDDEN, // скрытые вкладки
  toolsPosition: 'bottom',    // панель инструментов ввода (+, стикеры, кружок, голос): bottom | top
};

function loadSaved() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const saved = { ...DEFAULTS, ...JSON.parse(raw) };
      // 26.1: вкладка «Лента» появилась — старый порядок панели обновляем один раз
      if (!(saved.navOrder || []).includes('feed')) { saved.navOrder = DEFAULT_NAV_ORDER; saved.navHidden = DEFAULT_NAV_HIDDEN; }
      return saved;
    }
    // Миграция со старых ключей (до появления настроек оформления)
    const legacy = { ...DEFAULTS };
    const oldMode = localStorage.getItem('findly-theme-mode');
    if (oldMode) legacy.mode = oldMode;
    const oldAccent = localStorage.getItem('findly-accent');
    if (oldAccent) legacy.accent = JSON.parse(oldAccent)?.primary || null;
    return legacy;
  } catch {
    return { ...DEFAULTS };
  }
}

const AppearanceContext = createContext(null);
export const useAppearance = () => useContext(AppearanceContext);
export const useColorMode = useAppearance; // старое имя оставлено для совместимости

const NOST_FONT = '"Segoe UI", "Frutiger", "Frutiger Linotype", Tahoma, Verdana, "Trebuchet MS", system-ui, sans-serif';

function buildTheme({ mode, uiStyle, accent, bubbleRadius, textSize, wallpaper, customWallpaper, nostalgiaWallpaper: nostWall, toolsPosition, navOrder, navHidden, customTheme }) {
  const skin = resolveSkin(customTheme);
  const nost = !skin && uiStyle === 'nostalgia';
  const ant = !skin && uiStyle === 'ant';
  const ios = !skin && (uiStyle === 'ios' || nost); // раскладка с нижней панелью вкладок на телефоне — общая для iOS и Nostalgia
  const base = skin ? skin.palette : ant ? (mode === 'dark' ? antDark : antLight) : nost ? (mode === 'dark' ? nostalgiaDark : nostalgiaLight) : ios ? (mode === 'dark' ? iosDark : iosLight) : (mode === 'dark' ? dark : light);
  const t = { ...base };
  if (nost && t.glass) t.glass = { ...t.glass, backdrop: nostalgiaWallpaper(nostWall) };

  if (accent && !skin) {
    // В тёмной теме слишком тёмный акцент подсветляем, чтобы текст оставался читаемым
    const visible = mode === 'dark' && luminance(accent) < 0.12 ? mix(accent, '#FFFFFF', 0.4) : accent;
    t.primary = visible;
    t.onPrimary = readableOn(visible);
    t.primaryContainer = mix(base.surface, visible, mode === 'dark' ? 0.34 : 0.16);
    t.onPrimaryContainer = mode === 'dark' ? mix(visible, '#FFFFFF', 0.75) : mix(visible, '#000000', 0.6);
  }

  const radius = skin ? skin.radius : ant
    ? { small: 8, medium: 12, large: 14, extraLarge: 20 }
    : nost
    ? { small: 4, medium: 6, large: 8, extraLarge: 10 }
    : ios
    ? { small: 10, medium: 14, large: 18, extraLarge: 24 }
    : { small: 8, medium: 12, large: 16, extraLarge: 28 };
  const glass = ios ? t.glass : null;
  const glassSurface = (strong) => (glass ? {
    backgroundColor: strong ? glass.strong : glass.card,
    backdropFilter: glass.blur, WebkitBackdropFilter: glass.blur,
    border: `1px solid ${glass.border}`, boxShadow: glass.shadow,
  } : {});
  const fontBody = skin ? skin.fontBody : ant ? ANT_FONT_BODY : nost ? NOST_FONT : ios ? IOS_FONT : typeScale.fontBody;
  const fontDisplay = skin ? skin.fontDisplay : ant ? ANT_FONT_DISPLAY : nost ? NOST_FONT : ios ? IOS_FONT : typeScale.fontDisplay;

  const bubbleIn = t.bubbleIn || t.surface3;
  const bubbleOut = t.primary;

  return createTheme({
    palette: {
      mode,
      primary: { main: t.primary, contrastText: t.onPrimary, container: t.primaryContainer, onContainer: t.onPrimaryContainer },
      secondary: { main: t.secondary, contrastText: t.onSecondary, container: t.secondaryContainer, onContainer: t.onSecondaryContainer },
      error: { main: t.error, contrastText: t.onError, container: t.errorContainer, onContainer: t.onErrorContainer },
      success: { main: t.success },
      background: { default: t.background, paper: t.surface1 },
      text: { primary: t.onBackground, secondary: t.onSurfaceVariant },
      divider: t.outlineVariant,
    },
    m3: {
      tertiary: t.tertiary, onTertiary: t.onTertiary, tertiaryContainer: t.tertiaryContainer, onTertiaryContainer: t.onTertiaryContainer,
      surface: t.surface, onSurface: t.onSurface, surfaceVariant: t.surfaceVariant, onSurfaceVariant: t.onSurfaceVariant,
      surface1: t.surface1, surface2: t.surface2, surface3: t.surface3, surface4: t.surface4, surface5: t.surface5,
      outline: t.outline, outlineVariant: t.outlineVariant, inverseSurface: t.inverseSurface, inverseOnSurface: t.inverseOnSurface,
      inversePrimary: t.inversePrimary, success: t.success, online: t.online,
      groupedBg: t.groupedBg || t.background,
      groupedItem: t.groupedItem || t.surface1,
      bubbleIn,
      glass,
      bubbleInText: t.onSurface,
      bubbleOut,
      bubbleOutText: t.onPrimary,
    },
    appearance: {
      uiStyle, ios, nostalgia: nost, ant, skin: skin ? { key: skin.key, name: skin.name, brand: skin.brand, attrs: skin.attrs, navIcons: skin.navIcons } : null, navOrder, navHidden, nostalgiaWallpaper: nostWall, toolsPosition, bubbleRadius, textSize, wallpaper,
      wallpaperCss: wallpaperCss(wallpaper, mode, customWallpaper),
    },
    shape: { borderRadius: radius.medium },
    m3shape: radius,
    typography: {
      fontFamily: fontBody,
      ...Object.fromEntries(
        Object.entries(typeScale)
          .filter(([k]) => /^(display|headline|title|body|label)/.test(k))
          .map(([k, v]) => [k, { ...v, fontFamily: v.fontFamily === 'display' ? fontDisplay : fontBody, ...(ios ? { letterSpacing: undefined } : {}) }])
      ),
    },
    components: {
      // Свои варианты (titleMedium, bodyMedium…) MUI по умолчанию рисует как <span> — заголовок и текст сливались в одну строку.
      MuiTypography: {
        defaultProps: {
          variantMapping: {
            displayLarge: 'div', displayMedium: 'div', displaySmall: 'div', headlineLarge: 'h2', headlineMedium: 'h2', headlineSmall: 'h2',
            titleLarge: 'div', titleMedium: 'div', titleSmall: 'div', bodyLarge: 'div', bodyMedium: 'div', bodySmall: 'div',
            labelLarge: 'div', labelMedium: 'div', labelSmall: 'div',
          },
        },
      },
      MuiButton: {
        styleOverrides: {
          ...(nost ? {
            contained: {
              backgroundImage: 'linear-gradient(180deg, rgba(255,255,255,0.55) 0%, rgba(255,255,255,0.12) 48%, rgba(0,0,0,0.06) 52%, rgba(255,255,255,0.18) 100%)',
              border: '1px solid rgba(0,60,120,0.55)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.8), 0 1px 3px rgba(0,40,90,0.35)', textShadow: '0 -1px 0 rgba(0,0,0,0.25)',
              '&:hover': { filter: 'brightness(1.08)' },
            },
            outlined: { backgroundImage: 'linear-gradient(180deg, #ffffff, #dcecf8)', border: '1px solid #7FB2D9', boxShadow: 'inset 0 1px 0 #fff', color: '#0F2A44' },
          } : {}),
          root: {
            borderRadius: nost ? 5 : ant ? 10 : 999, textTransform: 'none', fontWeight: 600, paddingInline: 20,
            transition: 'transform .15s cubic-bezier(0.34,1.56,0.64,1), box-shadow .2s ease, background-color .2s ease',
            '&:active': { transform: 'scale(0.96)' },
          },
        },
      },
      MuiTextField: { defaultProps: { variant: 'filled' } },
      MuiFilledInput: {
        styleOverrides: {
          root: {
            borderRadius: radius.large, backgroundColor: ios ? t.surfaceVariant : t.surface3, transition: 'background-color .2s ease',
            '&:before, &:after': { display: 'none' },
          },
        },
      },
      MuiPaper: { styleOverrides: { root: { backgroundImage: 'none', transition: 'box-shadow .2s ease, transform .2s ease' } } },
      MuiCard: { styleOverrides: { root: { borderRadius: radius.extraLarge, ...glassSurface(false) } } },
      MuiChip: { styleOverrides: { root: { borderRadius: nost ? 6 : ant ? 8 : 999 } } },
      MuiDialog: { styleOverrides: { paper: { borderRadius: radius.extraLarge, ...(glass ? glassSurface(true) : { backgroundColor: t.surface2, boxShadow: '0 8px 32px rgba(0,0,0,0.18)' }) } } },
      MuiPopover: { styleOverrides: { paper: { ...glassSurface(true) } } },
      MuiListItemButton: {
        styleOverrides: {
          root: { borderRadius: radius.large, transition: 'background-color .2s ease, transform .15s ease', '&:active': { transform: 'scale(0.985)' } },
        },
      },
      MuiMenu: { styleOverrides: { paper: { borderRadius: ios ? 18 : 12, overflow: 'hidden', ...(glass ? glassSurface(true) : { backgroundColor: t.surface2 }) } } },
      ...(ios ? {
        MuiSwitch: {
          styleOverrides: {
            root: { width: 51, height: 31, padding: 0 },
            switchBase: { padding: 2, '&.Mui-checked': { transform: 'translateX(20px)', color: '#fff', '& + .MuiSwitch-track': { backgroundColor: t.success, opacity: 1 } } },
            thumb: { width: 27, height: 27, boxShadow: '0 2px 5px rgba(0,0,0,0.28)' },
            track: { borderRadius: 16, backgroundColor: 'rgba(120,120,128,0.32)', opacity: 1 },
          },
        },
      } : {}),
      MuiAppBar: { styleOverrides: { root: nost
        ? { backgroundColor: 'transparent', backgroundImage: 'linear-gradient(180deg, rgba(255,255,255,0.75), rgba(150,205,245,0.7) 48%, rgba(90,170,230,0.72) 52%, rgba(190,230,252,0.8))', color: t.onSurface, boxShadow: '0 2px 8px rgba(0,60,120,0.3)', backdropFilter: 'blur(10px)' }
        : { backgroundColor: t.surface, color: t.onSurface, boxShadow: 'none' } } },
      MuiButtonBase: { defaultProps: { disableRipple: false } },
    },
  });
}

export function AppThemeProvider({ children }) {
  const [state, setState] = useState(loadSaved);
  const [systemDark, setSystemDark] = useState(() => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false);
  const [customWallpaper, setCustomWallpaperState] = useState(getCustomWallpaper);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return undefined;
    const onChange = (e) => setSystemDark(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* ignore */ }
  }, [state]);

  // Пробная примерка темы (2 минуты) возвращается сама; тема, которую больше не принадлежит владельцу, снимается в настройках оформления
  useEffect(() => {
    const t = state.customTheme?.trialUntil;
    if (!t) return undefined;
    const left = t - Date.now();
    if (left <= 0) { setState((x) => ({ ...x, customTheme: null })); return undefined; }
    const id = setTimeout(() => setState((x) => ({ ...x, customTheme: null })), left);
    return () => clearTimeout(id);
  }, [state.customTheme?.trialUntil]);

  const skinNow = useMemo(() => resolveSkin(state.customTheme), [state.customTheme]);
  const resolvedMode = skinNow ? skinNow.mode : state.mode === 'system' ? (systemDark ? 'dark' : 'light') : state.mode;

  useEffect(() => { setSystemBarsStyle(resolvedMode); }, [resolvedMode]);
  useEffect(() => { document.documentElement.dataset.ui = state.uiStyle; }, [state.uiStyle]);
  // Оформление-предмет: атрибуты и CSS-переменные на <html>, дальше работает skins.css
  useEffect(() => {
    const root = document.documentElement;
    const names = ['skin', 'skinBubble', 'skinNav', 'skinHeader', 'skinShadow', 'skinLabels'];
    names.forEach((n) => delete root.dataset[n]);
    Array.from(root.style).filter((k) => k.startsWith('--sk-') || k.startsWith('--c-')).forEach((k) => root.style.removeProperty(k));
    if (!skinNow) return;
    root.dataset.skin = skinNow.key;
    const a = skinNow.attrs || {};
    if (a.bubble) root.dataset.skinBubble = a.bubble;
    if (a.nav) root.dataset.skinNav = a.nav;
    if (a.header) root.dataset.skinHeader = a.header;
    if (a.shadow) root.dataset.skinShadow = a.shadow;
    if (a.labels) root.dataset.skinLabels = a.labels;
    Object.entries(skinNow.vars || {}).forEach(([k, v]) => root.style.setProperty(k, v));
  }, [skinNow]);

  const theme = useMemo(
    () => buildTheme({ ...state, mode: resolvedMode, customWallpaper }),
    [state, resolvedMode, customWallpaper]
  );

  const patch = useCallback((p) => {
    // «Смените тему» из заданий дня: считаем только смену оформления (не панель вкладок)
    if (('mode' in p) || ('accent' in p) || ('uiStyle' in p) || ('customTheme' in p)) supabase.rpc('task_progress', { p_task: 'change_theme', p_inc: 1 }).then(() => {}, () => {});
    setState((s) => ({ ...s, ...p }));
  }, []);

  const value = useMemo(() => ({
    ...state,
    resolvedMode,
    defaultAccent: (state.uiStyle === 'ant' ? antLight : state.uiStyle === 'nostalgia' ? nostalgiaLight : state.uiStyle === 'ios' ? iosLight : light).primary,
    setMode: (mode) => patch({ mode }),
    setAccent: (accent) => patch({ accent: typeof accent === 'string' ? accent : accent?.primary || null }),
    setUiStyle: (uiStyle) => patch({ uiStyle }),
    setCustomTheme: (customTheme) => patch({ customTheme }),
    setNavOrder: (navOrder) => patch({ navOrder }),
    setNavHidden: (navHidden) => patch({ navHidden }),
    setNostalgiaWallpaper: (nostalgiaWallpaper) => patch({ nostalgiaWallpaper }),
    setToolsPosition: (toolsPosition) => patch({ toolsPosition }),
    setBubbleRadius: (bubbleRadius) => patch({ bubbleRadius }),
    setTextSize: (textSize) => patch({ textSize }),
    setWallpaper: (wallpaper) => patch({ wallpaper }),
    customWallpaper,
    setCustomWallpaper: (dataUrl) => { persistCustomWallpaper(dataUrl); setCustomWallpaperState(dataUrl); },
    reset: () => setState({ ...DEFAULTS }),
  }), [state, resolvedMode, patch, customWallpaper]);

  return (
    <AppearanceContext.Provider value={value}>
      <MuiThemeProvider theme={theme}>
        <CssBaseline />
        {children}
      </MuiThemeProvider>
    </AppearanceContext.Provider>
  );
}
