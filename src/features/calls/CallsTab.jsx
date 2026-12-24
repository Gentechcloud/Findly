import { Box, Typography, IconButton, List, ListItem, ListItemAvatar, ListItemText, CircularProgress } from '@mui/material';
import CallOutlinedIcon from '@mui/icons-material/CallOutlined';
import VideocamOutlinedIcon from '@mui/icons-material/VideocamOutlined';
import FindlyAvatar from '../../components/common/FindlyAvatar';
import useFriends from '../friends/useFriends';
import { useCall } from './CallProvider';

// Вкладка «Звонки»: звонок любому другу в одно касание
export default function CallsTab({ myId }) {
  const { friends, loading } = useFriends(myId, true);
  const api = useCall();
  return (
    <Box sx={{ width: '100%', maxWidth: 720, mx: 'auto', p: 1.5 }} data-testid="calls-tab">
      <Typography sx={{ fontSize: 24, fontWeight: 700, px: 0.5 }}>Звонки</Typography>
      <Typography sx={{ fontSize: 14, color: 'text.secondary', mb: 1.5, px: 0.5 }}>Голосовые и видеозвонки друзьям</Typography>
      {loading ? <Box sx={{ textAlign: 'center', py: 4 }}><CircularProgress size={24} /></Box>
        : friends.length === 0 ? <Typography color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>Звонить можно друзьям — добавьте их во вкладке «Друзья».</Typography>
          : (
            <List disablePadding>
              {friends.map((f) => {
                const name = `${f.first_name || ''} ${f.last_name || ''}`.trim() || f.username;
                const peer = { id: f.id, username: f.username, name, avatar_url: f.avatar_url };
                return (
                  <ListItem key={f.id} data-testid="call-friend" secondaryAction={(
                    <>
                      <IconButton aria-label={`Позвонить ${name}`} disabled={!api || api.busy} onClick={() => api.startCall(peer, false)}><CallOutlinedIcon color="primary" /></IconButton>
                      <IconButton aria-label={`Видеозвонок ${name}`} disabled={!api || api.busy} onClick={() => api.startCall(peer, true)}><VideocamOutlinedIcon color="primary" /></IconButton>
                    </>
                  )}>
                    <ListItemAvatar><FindlyAvatar src={f.avatar_url} name={name} seed={f.username} size={42} /></ListItemAvatar>
                    <ListItemText primary={name} secondary={`@${f.username}`} />
                  </ListItem>
                );
              })}
            </List>
          )}
    </Box>
  );
}
