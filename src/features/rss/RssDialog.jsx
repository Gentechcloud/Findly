import { Dialog, Box, Typography, IconButton, useMediaQuery } from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import RssPanel from './RssPanel';
import { useBackHandler } from '../../native';

export default function RssDialog({ open, onClose, userId }) {
  const isDesktop = useMediaQuery('(min-width:900px)');
  useBackHandler(open, onClose);
  return (
    <Dialog open={open} onClose={onClose} fullScreen={!isDesktop} fullWidth maxWidth="sm">
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.5, pt: 'calc(env(safe-area-inset-top, 0px) + 8px)', pb: 0.5 }}>
        <IconButton onClick={onClose} aria-label="Закрыть"><CloseRoundedIcon /></IconButton>
        <Typography variant="titleLarge" sx={{ flex: 1 }}>Новости</Typography>
      </Box>
      <Box sx={{ flex: 1, minHeight: isDesktop ? 480 : 0, display: 'flex', flexDirection: 'column' }}>{open && <RssPanel userId={userId} />}</Box>
    </Dialog>
  );
}
