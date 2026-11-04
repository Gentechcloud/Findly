import { Dialog, IconButton, Box, Button, useMediaQuery } from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import BlockRoundedIcon from '@mui/icons-material/BlockRounded';
import ProfileView from '../../features/profile/ProfileView';
import { useBackHandler } from '../../native';

// Чужая страница: рейтинг, публикации (с учётом приватности), лайки/дизлайки и комментарии
export default function ProfileViewDialog({ open, onClose, profile, myId, isAdmin, onBlock, blocked }) {
  const isDesktop = useMediaQuery('(min-width:900px)');
  useBackHandler(open, onClose);
  return (
    <Dialog open={open} onClose={onClose} fullScreen={!isDesktop} fullWidth maxWidth="sm">
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', px: 1, pt: 'calc(env(safe-area-inset-top, 0px) + 6px)' }}>
        <IconButton onClick={onClose} aria-label="Закрыть"><CloseRoundedIcon /></IconButton>
      </Box>
      <Box sx={{ px: 2, pb: 'calc(env(safe-area-inset-bottom, 0px) + 20px)', overflowY: 'auto' }}>
        {profile?.id && <ProfileView userId={profile.id} myId={myId} isAdmin={isAdmin} />}
        {onBlock && (
          <Button color="error" startIcon={<BlockRoundedIcon />} onClick={onBlock} disabled={blocked} sx={{ display: 'block', mx: 'auto', mt: 3 }}>
            {blocked ? 'Пользователь заблокирован' : 'Заблокировать'}
          </Button>
        )}
      </Box>
    </Dialog>
  );
}
