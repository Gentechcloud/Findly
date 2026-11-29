import { Box, ButtonBase, Typography, Tooltip } from '@mui/material';
import { alpha } from '@mui/material/styles';
import ThumbUpAltRoundedIcon from '@mui/icons-material/ThumbUpAltRounded';
import ThumbUpOffAltRoundedIcon from '@mui/icons-material/ThumbUpOffAltRounded';
import ThumbDownAltRoundedIcon from '@mui/icons-material/ThumbDownAltRounded';
import ThumbDownOffAltRoundedIcon from '@mui/icons-material/ThumbDownOffAltRounded';
import ModeCommentOutlinedIcon from '@mui/icons-material/ModeCommentOutlined';

// Мягкая «таблетка» из двух половин: 👍 | 👎. Цвет появляется только у выбранной оценки,
// остальное — нейтральное, чтобы не резало глаза.
function Half({ active, tone, onClick, disabled, label, count, children, size }) {
  return (
    <ButtonBase
      onClick={onClick} disabled={disabled} aria-label={label} aria-pressed={active}
      sx={(t) => ({
        display: 'flex', alignItems: 'center', gap: 0.5, px: size === 'lg' ? 1.5 : 1.1, height: size === 'lg' ? 34 : 28,
        color: active ? t.palette[tone].main : t.palette.text.secondary,
        bgcolor: active ? alpha(t.palette[tone].main, t.palette.mode === 'dark' ? 0.2 : 0.12) : 'transparent',
        transition: 'background-color .18s ease, color .18s ease, transform .12s ease',
        '&:active': { transform: 'scale(0.94)' },
        '&.Mui-disabled': { opacity: 0.5 },
        '& svg': { fontSize: size === 'lg' ? 19 : 17 },
      })}
    >
      {children}
      <Typography component="span" sx={{ fontSize: size === 'lg' ? 13.5 : 12.5, fontWeight: 600, minWidth: 8, color: 'inherit', fontVariantNumeric: 'tabular-nums' }}>
        {count}
      </Typography>
    </ButtonBase>
  );
}

export function VotePill({ up = 0, down = 0, mine = 0, onReact, disabled, disabledHint, size = 'md' }) {
  const pill = (
    <Box
      sx={(t) => ({
        display: 'inline-flex', alignItems: 'stretch', borderRadius: 999, overflow: 'hidden', flexShrink: 0,
        bgcolor: t.m3.surfaceVariant, border: '1px solid', borderColor: 'divider',
      })}
    >
      <Half tone="success" active={mine === 1} count={up} disabled={disabled} label="Нравится" size={size} onClick={() => onReact?.(1)}>
        {mine === 1 ? <ThumbUpAltRoundedIcon /> : <ThumbUpOffAltRoundedIcon />}
      </Half>
      <Box sx={{ width: '1px', my: 0.75, bgcolor: 'divider' }} />
      <Half tone="error" active={mine === -1} count={down} disabled={disabled} label="Не нравится" size={size} onClick={() => onReact?.(-1)}>
        {mine === -1 ? <ThumbDownAltRoundedIcon /> : <ThumbDownOffAltRoundedIcon />}
      </Half>
    </Box>
  );
  return disabledHint ? <Tooltip title={disabledHint}><span>{pill}</span></Tooltip> : pill;
}

// Компактная кнопка комментариев: значок + число (без длинной подписи)
export function CommentChip({ count = 0, onClick, size = 'md' }) {
  return (
    <ButtonBase
      onClick={onClick} aria-label={count > 0 ? `Комментарии: ${count}` : 'Комментировать'}
      sx={(t) => ({
        display: 'inline-flex', alignItems: 'center', gap: 0.6, px: size === 'lg' ? 1.4 : 1.1, height: size === 'lg' ? 34 : 28, borderRadius: 999,
        color: t.palette.primary.main, bgcolor: alpha(t.palette.primary.main, t.palette.mode === 'dark' ? 0.18 : 0.1),
        transition: 'background-color .18s ease, transform .12s ease', flexShrink: 0,
        '&:hover': { bgcolor: alpha(t.palette.primary.main, t.palette.mode === 'dark' ? 0.26 : 0.16) },
        '&:active': { transform: 'scale(0.94)' },
        '& svg': { fontSize: size === 'lg' ? 19 : 17 },
      })}
    >
      <ModeCommentOutlinedIcon />
      {count > 0 && <Typography component="span" sx={{ fontSize: size === 'lg' ? 13.5 : 12.5, fontWeight: 600, color: 'inherit', fontVariantNumeric: 'tabular-nums' }}>{count}</Typography>}
    </ButtonBase>
  );
}
