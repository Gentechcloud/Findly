import { useState } from 'react';
import { Box } from '@mui/material';
import ProfileView from './ProfileView';
import EditProfileDialog from './EditProfileDialog';

// Вкладка «Профиль» — своя страница: рейтинг, публикации, редактирование
export default function ProfileTab({ profile, username, onLogout, onProfileRefresh, myId, isAdmin, onOpenAccounts, accountCount = 1 }) {
  const [editOpen, setEditOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  return (
    <Box sx={{ maxWidth: 560, mx: 'auto', width: '100%' }}>
      <ProfileView
        userId={myId} myId={myId} isAdmin={isAdmin} refreshKey={refreshKey}
        avatarOverride={profile?.avatar_url} onEdit={() => setEditOpen(true)}
      />
      <EditProfileDialog
        open={editOpen} onClose={() => setEditOpen(false)} profile={profile} username={username} myId={myId}
        onSaved={() => { onProfileRefresh?.(); setRefreshKey((k) => k + 1); }}
      />
    </Box>
  );
}
