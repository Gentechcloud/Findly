import { Dialog, IconButton, Box, useMediaQuery } from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import ForumView from './ForumView';
import { useBackHandler } from '../../native';

// Форум в окне (телефон — на весь экран, ПК — большое окно)
export default function ForumDialog({ open, onClose, myId, openTarget, onTargetHandled }) {
  const isDesktop = useMediaQuery('(min-width:900px)');
  useBackHandler(open, onClose);
  return (
    <Dialog open={open} onClose={onClose} fullScreen={!isDesktop} fullWidth maxWidth="md" slotProps={{ paper: { sx: { height: isDesktop ? '86vh' : '100%' } } }}>
      <Box sx={{ position: 'absolute', top: 6, right: 6, zIndex: 2 }}><IconButton onClick={onClose} aria-label="Закрыть форум" size="small"><CloseRoundedIcon /></IconButton></Box>
      <Box sx={{ flex: 1, minHeight: 0, display: 'flex', pt: 'env(safe-area-inset-top, 0px)', '& [data-testid="forum-view"] > div:first-of-type': { pr: 5 } }}>
        <ForumView myId={myId} openTarget={openTarget} onTargetHandled={onTargetHandled} />
      </Box>
    </Dialog>
  );
}
