import { useState } from 'react';
import { Box, Button } from '@mui/material';
import ProfileView from './ProfileView';
import EditProfileDialog from './EditProfileDialog';

// Вкладка «Профиль» — своя страница: рейтинг, публикации, редактирование
export default function ProfileTab({ profile, username, onLogout, onProfileRefresh, myId, isAdmin }) {
  const [editOpen, setEditOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  return (
    <Box sx={{ maxWidth: 560, mx: 'auto', width: '100%' }}>
      <ProfileView
        userId={myId} myId={myId} isAdmin={isAdmin} refreshKey={refreshKey}
        avatarOverride={profile?.avatar_url} onEdit={() => setEditOpen(true)}
      />
      <Button variant="outlined" color="error" onClick={onLogout} sx={{ display: 'block', mx: 'auto', mt: 4, borderColor: 'error.main', color: 'error.main' }}>
        Выйти из аккаунта
      </Button>
      <EditProfileDialog
        open={editOpen} onClose={() => setEditOpen(false)} profile={profile} username={username} myId={myId}
        onSaved={() => { onProfileRefresh?.(); setRefreshKey((k) => k + 1); }}
      />
    </Box>
  );
}
