import { Box } from '@mui/material';
import { useTheme } from '@mui/material/styles';

// Две мини-панели ввода: «поле + отправка» и «инструменты». Внешний вид свой для каждого оформления.
export function usePanelSx() {
  const t = useTheme();
  const style = t.appearance.uiStyle;
  const base = { display: 'flex', alignItems: 'flex-end', gap: 0.5, minWidth: 0 };
  if (style === 'nostalgia') {
    return {
      style,
      panel: { ...base, px: 0.75, py: 0.6, borderRadius: '6px', border: '1px solid #7FB2D9', backgroundImage: 'linear-gradient(180deg, rgba(255,255,255,0.92), rgba(205,232,250,0.88) 48%, rgba(165,212,243,0.88) 52%, rgba(222,243,255,0.95))', boxShadow: 'inset 0 1px 0 #fff, 0 1px 3px rgba(0,60,120,0.25)' },
      field: { borderRadius: '3px', border: '1px solid #6C9CC3', bgcolor: '#fff', boxShadow: 'inset 1px 1px 3px rgba(0,50,100,0.25)', px: 1, py: 0.5, fontSize: 15, color: '#0F2A44' },
    };
  }
  if (style === 'ios') {
    return {
      style,
      panel: { ...base, px: 0.75, py: 0.5, borderRadius: '24px', bgcolor: t.m3.glass?.card, backdropFilter: t.m3.glass?.blur, WebkitBackdropFilter: t.m3.glass?.blur, border: '1px solid', borderColor: t.m3.glass?.border || 'divider', boxShadow: t.m3.glass?.shadow },
      field: { borderRadius: '18px', border: '1px solid', borderColor: 'divider', bgcolor: t.palette.mode === 'dark' ? '#1C1C1E' : '#FFFFFF', px: 1.75, py: 0.7, fontSize: 17 },
    };
  }
  return {
    style,
    panel: { ...base, px: 0.75, py: 0.5, borderRadius: '28px', bgcolor: t.m3.surface3 },
    field: { borderRadius: '20px', bgcolor: t.m3.surface1, px: 1.75, py: 0.8, fontSize: 16 },
  };
}

// Кнопка «+» в кружке (прикрепить)
export function PlusOrb({ onClick, disabled }) {
  const t = useTheme();
  const nost = t.appearance.uiStyle === 'nostalgia';
  const ios = t.appearance.uiStyle === 'ios';
  return (
    <Box
      component="button" type="button" aria-label="Прикрепить" onClick={onClick} disabled={disabled}
      sx={{
        width: 38, height: 38, borderRadius: '50%', p: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
        fontSize: 26, fontWeight: 300, lineHeight: 1, fontFamily: 'inherit', transition: 'transform .12s ease', '&:active': { transform: 'scale(0.92)' }, '&:disabled': { opacity: 0.5 },
        ...(nost
          ? { color: '#fff', border: '1px solid #1d6aa6', backgroundImage: 'radial-gradient(circle at 50% 20%, rgba(255,255,255,0.9) 0 18%, rgba(255,255,255,0) 55%), linear-gradient(180deg, #62c1f7, #1b7fd1 60%, #0f5fa8)', boxShadow: '0 1px 3px rgba(0,50,110,0.5), inset 0 -2px 4px rgba(0,40,100,0.35)', textShadow: '0 -1px 0 rgba(0,0,0,0.3)' }
          : ios
            ? { color: t.palette.primary.main, bgcolor: 'transparent', border: `2px solid ${t.palette.primary.main}` }
            : { color: t.palette.primary.onContainer, bgcolor: t.palette.primary.container, border: 'none' }),
      }}
    >
      +
    </Box>
  );
}

export default function Composer({ toolsTop, recording, field, tools, hintAbove }) {
  const { panel } = usePanelSx();
  const inputPanel = <Box key="in" data-testid="input-panel" sx={{ ...panel, display: recording ? 'none' : 'flex', flex: 1, alignItems: 'flex-end' }}>{field}</Box>;
  const toolsPanel = <Box key="tools" data-testid="tools-panel" sx={{ ...panel, alignItems: 'center', justifyContent: recording ? 'stretch' : 'space-between' }}>{tools}</Box>;
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75, px: 1, pt: 0.75 }}>
      {hintAbove}
      {toolsTop ? [toolsPanel, inputPanel] : [inputPanel, toolsPanel]}
    </Box>
  );
}
