import { Box, Typography } from '@mui/material';
import { formatSault, shade, textOn } from './walletLib';

// Карточка Walt: цвет выбирает пользователь
export default function WalletCard({ color = '#4355B9', number, balance, name, compact }) {
  const fg = textOn(color);
  return (
    <Box
      data-testid="wallet-card"
      sx={{
        position: 'relative', overflow: 'hidden', width: '100%', maxWidth: 380, aspectRatio: '1.586 / 1', mx: 'auto', borderRadius: '22px', p: compact ? 2 : 2.5,
        color: fg, background: `linear-gradient(135deg, ${shade(color, 38)}, ${color} 55%, ${shade(color, -45)})`,
        boxShadow: `0 14px 34px ${color}55, inset 0 1px 0 rgba(255,255,255,0.35)`, display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
      }}
    >
      <Box sx={{ position: 'absolute', right: -50, top: -50, width: 190, height: 190, borderRadius: '50%', background: 'rgba(255,255,255,0.14)' }} />
      <Box sx={{ position: 'absolute', right: 40, bottom: -80, width: 190, height: 190, borderRadius: '50%', background: 'rgba(255,255,255,0.08)' }} />
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'relative' }}>
        <Typography sx={{ fontSize: 22, fontWeight: 800, letterSpacing: -0.4 }}>Walt</Typography>
        <Box sx={{ width: 36, height: 26, borderRadius: '6px', background: 'linear-gradient(135deg, #F7E7A6, #C9A227)', opacity: 0.95 }} />
      </Box>
      <Box sx={{ position: 'relative' }}>
        {balance != null && (
          <Typography sx={{ fontSize: compact ? 20 : 28, fontWeight: 700, lineHeight: 1.1 }}>{formatSault(balance)} <Box component="span" sx={{ fontSize: 14, fontWeight: 600, opacity: 0.85 }}>Sault</Box></Typography>
        )}
        <Typography sx={{ mt: 1, fontSize: compact ? 16 : 20, letterSpacing: 3, fontFamily: '"Roboto Mono", ui-monospace, monospace', fontWeight: 500 }}>{number || '0000-0000'}</Typography>
        {name && <Typography sx={{ mt: 0.5, fontSize: 13, opacity: 0.85, textTransform: 'uppercase', letterSpacing: 1 }} noWrap>{name}</Typography>}
      </Box>
    </Box>
  );
}
