import { useState } from 'react';
import { Box, Tabs, Tab, ButtonBase } from '@mui/material';
import FriendsList from './FriendsList';
import PeopleList from './PeopleList';
import { supabase } from '../../lib/supabaseClient';

// Вкладка «Друзья» с подвкладкой «Люди» (публичные аккаунты)
export default function FriendsHub({ myId, profile, onProfileRefresh, onOpenChat, refreshKey, ios, onError, onFriendsChanged }) {
  const [sub, setSub] = useState(0);

  async function enablePublic() {
    const { error } = await supabase.from('profiles').update({ is_public: true }).eq('id', myId);
    if (error) { onError?.(error.message); return; }
    onProfileRefresh?.();
  }

  const labels = ['Друзья', 'Люди'];

  return (
    <Box sx={{ width: '100%', minWidth: 0 }}>
      {ios ? (
        // сегментированный переключатель как в iOS
        <Box sx={{ px: 1.5, pt: 0.5, pb: 1 }}>
          <Box sx={{ display: 'flex', p: '2px', borderRadius: '9px', bgcolor: (t) => t.m3.surfaceVariant }}>
            {labels.map((l, i) => (
              <ButtonBase
                key={l} onClick={() => setSub(i)}
                sx={(t) => ({
                  flex: 1, height: 30, borderRadius: '7px', fontSize: 13.5, fontWeight: 600,
                  color: sub === i ? t.palette.text.primary : t.palette.text.secondary,
                  bgcolor: sub === i ? (t.palette.mode === 'dark' ? 'rgba(99,99,102,0.7)' : '#FFFFFF') : 'transparent',
                  boxShadow: sub === i ? '0 1px 3px rgba(0,0,0,0.12)' : 'none', transition: 'all .18s ease',
                })}
              >
                {l}
              </ButtonBase>
            ))}
          </Box>
        </Box>
      ) : (
        <Tabs value={sub} onChange={(_, v) => setSub(v)} variant="fullWidth" sx={{ maxWidth: 560, mx: 'auto', mb: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
          {labels.map((l) => <Tab key={l} label={l} />)}
        </Tabs>
      )}

      {sub === 0 && <FriendsList myId={myId} onOpenChat={onOpenChat} refreshKey={refreshKey} ios={ios} onError={onError} />}
      {sub === 1 && (
        <PeopleList
          myId={myId} isPublic={profile?.is_public === true} onEnablePublic={enablePublic}
          onOpenChat={onOpenChat} onFriendsChanged={onFriendsChanged} onError={onError} ios={ios}
        />
      )}
    </Box>
  );
}
