import { Dialog, Box, Typography, IconButton, ButtonBase, Button, useMediaQuery } from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded';
import PersonAddAlt1RoundedIcon from '@mui/icons-material/PersonAddAlt1Rounded';
import FindlyAvatar from '../../components/common/FindlyAvatar';
import Stack from '../../components/common/Stack';
import { MAX_ACCOUNTS } from '../../lib/accounts';
import { useBackHandler } from '../../native';

// Список аккаунтов: переключиться, добавить (до 4) или выйти из одного
export default function AccountSwitcher({ open, onClose, accounts, currentId, onSwitch, onAdd, onLogoutAccount }) {
  const isDesktop = useMediaQuery('(min-width:900px)');
  useBackHandler(open, onClose);
  const full = accounts.length >= MAX_ACCOUNTS;
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" fullScreen={!isDesktop}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.5, pt: 'calc(env(safe-area-inset-top, 0px) + 8px)', pb: 0.5 }}>
        <IconButton onClick={onClose} aria-label="Закрыть"><CloseRoundedIcon /></IconButton>
        <Typography variant="titleLarge" sx={{ flex: 1 }}>Аккаунты</Typography>
        <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{accounts.length} из {MAX_ACCOUNTS}</Typography>
      </Box>
      <Box sx={{ p: 1.5, flex: 1, overflowY: 'auto' }}>
        <Stack spacing={0.5}>
          {accounts.map((a) => (
            <Box key={a.id} sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
              <ButtonBase
                onClick={() => { if (a.id !== currentId) onSwitch(a.id); onClose(); }} aria-label={`Аккаунт ${a.username || a.email}`} data-testid={`account-${a.id}`}
                sx={{ flex: 1, display: 'flex', justifyContent: 'flex-start', gap: 1.5, p: 1, borderRadius: '14px', textAlign: 'left', minWidth: 0, bgcolor: a.id === currentId ? 'primary.container' : 'transparent' }}
              >
                <FindlyAvatar src={a.avatar_url} name={a.name || a.username} seed={a.username} size={44} />
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Typography noWrap sx={{ fontWeight: 700 }}>{a.name || a.username || a.email}</Typography>
                  <Typography noWrap sx={{ fontSize: 13, color: 'text.secondary' }}>{a.username ? `@${a.username}` : a.email}</Typography>
                </Box>
                {a.id === currentId && <CheckCircleRoundedIcon color="primary" />}
              </ButtonBase>
              <IconButton aria-label={`Выйти из ${a.username || 'аккаунта'}`} onClick={() => onLogoutAccount(a.id)}><LogoutRoundedIcon fontSize="small" /></IconButton>
            </Box>
          ))}
        </Stack>
        <Button fullWidth variant="outlined" startIcon={<PersonAddAlt1RoundedIcon />} disabled={full} onClick={() => { onClose(); onAdd(); }} sx={{ mt: 2 }} data-testid="add-account">
          {full ? 'Достигнут лимит — 4 аккаунта' : 'Добавить аккаунт'}
        </Button>
      </Box>
    </Dialog>
  );
}
