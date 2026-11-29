import { Children, Fragment } from 'react';
import { Box, Typography, ButtonBase, Divider } from '@mui/material';
import { alpha } from '@mui/material/styles';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';

// iOS 27: матовое стекло. Цвета и размытие берутся из темы (theme.m3.glass), запасные значения — на случай Material-темы.
const barBg = (t) => t.m3.glass?.bar || (t.palette.mode === 'dark' ? 'rgba(28,28,30,0.82)' : 'rgba(249,249,249,0.86)');
const blurOf = (t) => t.m3.glass?.blur || 'blur(20px) saturate(180%)';
const hairline = (t) => t.m3.glass?.hairline || t.palette.divider;

export function IosHeader({ title, subtitle, subtitleHighlight, left, right, onTitleClick }) {
  return (
    <Box
      sx={{
        position: 'sticky', top: 0, zIndex: 10, flexShrink: 0,
        pt: 'env(safe-area-inset-top, 0px)',
        bgcolor: barBg, backdropFilter: blurOf, WebkitBackdropFilter: blurOf,
        borderBottom: '0.5px solid', borderColor: hairline,
        boxShadow: (t) => (t.m3.glass ? 'inset 0 -1px 0 rgba(255,255,255,0.08)' : 'none'),
      }}
    >
      <Box sx={{ minHeight: 48, display: 'grid', gridTemplateColumns: '1fr minmax(0, 2fr) 1fr', alignItems: 'center', px: 0.75 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-start', minWidth: 0 }}>{left}</Box>
        <Box
          onClick={onTitleClick}
          sx={{ textAlign: 'center', minWidth: 0, cursor: onTitleClick ? 'pointer' : 'default', py: 0.5 }}
        >
          <Typography noWrap sx={{ fontSize: 17, fontWeight: 600, lineHeight: 1.2 }}>{title}</Typography>
          {subtitle && (
            <Typography noWrap sx={{ fontSize: 12, color: subtitleHighlight ? 'primary.main' : 'text.secondary', lineHeight: 1.2 }}>{subtitle}</Typography>
          )}
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', minWidth: 0 }}>{right}</Box>
      </Box>
    </Box>
  );
}

// Кнопка «‹ Назад» в шапке
export function IosBackButton({ label = 'Назад', onClick }) {
  return (
    <ButtonBase onClick={onClick} sx={{ color: 'primary.main', fontSize: 17, py: 1, pr: 1, borderRadius: 2 }}>
      <ChevronLeftRoundedIcon sx={{ fontSize: 30, ml: -0.5 }} />
      {label}
    </ButtonBase>
  );
}

export function IosSearchField({ placeholder = 'Поиск', onClick }) {
  return (
    <Box sx={{ px: 1.5, py: 1 }}>
      <ButtonBase
        onClick={onClick}
        sx={{
          width: '100%', height: 38, borderRadius: 999, px: 1.5, gap: 0.75,
          backgroundColor: (t) => (t.m3.glass ? t.m3.glass.card : t.m3.surfaceVariant), color: 'text.secondary', fontSize: 16,
          backdropFilter: blurOf, WebkitBackdropFilter: blurOf,
          border: '0.5px solid', borderColor: (t) => (t.m3.glass ? t.m3.glass.border : 'transparent'),
        }}
      >
        <SearchRoundedIcon sx={{ fontSize: 20 }} />
        {placeholder}
      </ButtonBase>
    </Box>
  );
}

export function IosTabBar({ items, value, onChange }) {
  return (
    <Box
      component="nav"
      sx={{ flexShrink: 0, px: 1.5, pt: 0.5, pb: 'calc(env(safe-area-inset-bottom, 0px) + 8px)' }}
    >
      <Box
        sx={{
          display: 'flex', alignItems: 'stretch', height: 62, p: '5px', gap: '2px', borderRadius: 999,
          bgcolor: barBg, backdropFilter: blurOf, WebkitBackdropFilter: blurOf,
          border: '1px solid', borderColor: (t) => t.m3.glass?.border || 'divider',
          boxShadow: (t) => t.m3.glass?.shadow || '0 6px 20px rgba(0,0,0,0.12)',
        }}
      >
        {items.map((item, i) => {
          const active = value === i;
          return (
            <ButtonBase
              key={item.label}
              onClick={() => onChange(i)}
              sx={{
                flex: 1, minWidth: 0, flexDirection: 'column', gap: 0.25, borderRadius: 999,
                color: active ? 'primary.main' : 'text.secondary',
                bgcolor: (t) => (active ? alpha(t.palette.primary.main, t.palette.mode === 'dark' ? 0.2 : 0.13) : 'transparent'),
                transition: 'color .18s ease, background-color .18s ease, transform .15s ease',
                '&:active': { transform: 'scale(0.94)' },
              }}
            >
              <Box sx={{ position: 'relative', display: 'flex', '& svg': { fontSize: 25 } }}>
                {active ? item.activeIcon || item.icon : item.icon}
                {item.dot && <Box sx={{ position: 'absolute', top: 0, right: -2, width: 9, height: 9, borderRadius: '50%', bgcolor: 'error.main', border: '1.5px solid', borderColor: 'background.paper' }} />}
              </Box>
              <Typography noWrap sx={{ fontSize: 10, fontWeight: 600, lineHeight: 1 }}>{item.label}</Typography>
            </ButtonBase>
          );
        })}
      </Box>
    </Box>
  );
}

// ---------- Сгруппированные списки (экран настроек) ----------
export function IosSection({ header, footer, children, inset = 16 }) {
  const rows = Children.toArray(children).filter(Boolean);
  return (
    <Box sx={{ mb: 2.5 }}>
      {header && (
        <Typography sx={{ fontSize: 13, color: 'text.secondary', textTransform: 'uppercase', px: 2.5, pb: 0.75, letterSpacing: 0.2 }}>
          {header}
        </Typography>
      )}
      <Box
        sx={{
          mx: 1.5, borderRadius: '20px', overflow: 'hidden', bgcolor: (t) => t.m3.groupedItem,
          backdropFilter: blurOf, WebkitBackdropFilter: blurOf,
          border: '1px solid', borderColor: (t) => t.m3.glass?.border || 'transparent',
          boxShadow: (t) => (t.m3.glass ? '0 2px 14px rgba(30,40,100,0.07)' : 'none'),
        }}
      >
        {rows.map((row, i) => (
          <Fragment key={i}>
            {i > 0 && <Divider sx={{ ml: `${inset}px`, borderColor: hairline, borderBottomWidth: '0.5px' }} />}
            {row}
          </Fragment>
        ))}
      </Box>
      {footer && (
        <Typography sx={{ fontSize: 13, color: 'text.secondary', px: 2.5, pt: 0.75 }}>{footer}</Typography>
      )}
    </Box>
  );
}

export function IosIconBox({ children, color = '#007AFF' }) {
  return (
    <Box
      sx={{
        width: 30, height: 30, borderRadius: '9px', bgcolor: color, color: '#fff',
        backgroundImage: 'linear-gradient(180deg, rgba(255,255,255,0.3), rgba(255,255,255,0) 58%)',
        boxShadow: 'inset 0 0.5px 0 rgba(255,255,255,0.55), 0 1px 3px rgba(0,0,0,0.18)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, '& svg': { fontSize: 19 },
      }}
    >
      {children}
    </Box>
  );
}

export function IosRow({ icon, iconColor, title, subtitle, value, onClick, chevron = true, danger, right }) {
  const content = (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, px: 2, py: 1.1, minHeight: 46, width: '100%', textAlign: 'left' }}>
      {icon && <IosIconBox color={iconColor}>{icon}</IosIconBox>}
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography noWrap sx={{ fontSize: 17, color: danger ? 'error.main' : 'text.primary' }}>{title}</Typography>
        {subtitle && <Typography noWrap sx={{ fontSize: 13, color: 'text.secondary' }}>{subtitle}</Typography>}
      </Box>
      {value && <Typography noWrap sx={{ fontSize: 17, color: 'text.secondary', maxWidth: '45%' }}>{value}</Typography>}
      {right}
      {onClick && chevron && <ChevronRightRoundedIcon sx={{ color: 'text.secondary', opacity: 0.6, fontSize: 22, mr: -0.5 }} />}
    </Box>
  );
  if (!onClick) return content;
  return <ButtonBase onClick={onClick} sx={{ display: 'block', width: '100%', borderRadius: 0 }}>{content}</ButtonBase>;
}
