import { useCallback, useEffect, useState } from 'react';
import { Box, Typography, ButtonBase } from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import { supabase } from '../../lib/supabaseClient';
import FindlyAvatar from '../../components/common/FindlyAvatar';
import StoryCreateDialog from './StoryCreateDialog';
import StoryViewer from './StoryViewer';
import { groupStories } from './storiesLib';

// Лента статусов над списком чатов
export default function StoriesBar({ myId, myProfile }) {
  const [rows, setRows] = useState(null);
  const [create, setCreate] = useState(false);
  const [viewing, setViewing] = useState(null); // индекс группы

  const load = useCallback(async () => {
    const { data } = await supabase.rpc('list_stories');
    setRows(Array.isArray(data) ? data : []);
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t); }, [load]);

  const groups = groupStories(rows, myId);
  const mine = groups.find((g) => g.mine);
  const others = groups.filter((g) => !g.mine);
  const ordered = [...(mine ? [mine] : []), ...others];

  const ring = (unseen) => ({ p: '3px', borderRadius: '50%', background: unseen ? 'linear-gradient(135deg,#F59E0B,#EF4444,#8B5CF6)' : 'transparent', border: unseen ? 'none' : '2px solid', borderColor: 'divider' });

  return (
    <Box sx={{ display: 'flex', gap: 1.5, px: 1.5, py: 1, overflowX: 'auto', flexShrink: 0, borderBottom: '0.5px solid', borderColor: 'divider' }} data-testid="stories-bar">
      <Box sx={{ textAlign: 'center', width: 62, flexShrink: 0, position: 'relative' }}>
        <ButtonBase onClick={() => (mine ? setViewing(0) : setCreate(true))} aria-label={mine ? 'Мой статус' : 'Добавить статус'} sx={{ position: 'relative', display: 'block', mx: 'auto' }}>
          <Box sx={ring(false)}><FindlyAvatar src={myProfile?.avatar_url} name={`${myProfile?.first_name || ''} ${myProfile?.last_name || ''}`} seed={myProfile?.username} size={50} /></Box>
        </ButtonBase>
        <ButtonBase onClick={() => setCreate(true)} aria-label="Новый статус" data-testid="story-add" sx={{ position: 'absolute', top: 34, right: 2, width: 20, height: 20, borderRadius: '50%', bgcolor: 'primary.main', color: 'primary.contrastText', border: '2px solid', borderColor: 'background.default' }}><AddRoundedIcon sx={{ fontSize: 14 }} /></ButtonBase>
        <Typography noWrap sx={{ fontSize: 11, mt: 0.25 }}>Мой статус</Typography>
      </Box>
      {others.map((g) => (
        <ButtonBase key={g.user_id} onClick={() => setViewing(ordered.indexOf(g))} aria-label={`Статус: ${g.username}`} data-testid="story-item" sx={{ flexDirection: 'column', width: 62, flexShrink: 0, alignItems: 'center' }}>
          <Box sx={ring(g.unseen)}><FindlyAvatar src={g.avatar_url} name={`${g.first_name || ''} ${g.last_name || ''}`} seed={g.username} size={50} /></Box>
          <Typography noWrap sx={{ fontSize: 11, mt: 0.25, maxWidth: 62 }}>{g.first_name || g.username}</Typography>
        </ButtonBase>
      ))}
      <StoryCreateDialog open={create} onClose={() => setCreate(false)} myId={myId} onPosted={load} />
      {viewing !== null && ordered[viewing] && (
        <StoryViewer
          group={ordered[viewing]} onClose={() => setViewing(null)} onChanged={load}
          onNext={viewing + 1 < ordered.length ? () => setViewing(viewing + 1) : null}
        />
      )}
    </Box>
  );
}
