import { useState } from 'react';
import { Dialog, Box, Typography, IconButton, Tabs, Tab, useMediaQuery } from '@mui/material';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { useBackHandler } from '../../native';
import AdminTreasury from './AdminTreasury';
import AdminItems from './AdminItems';
import AdminForum from './AdminForum';

// Служебная панель: казна и создание предметов (для модераторов, получивших служебный ключ)
export default function StaffPanel({ open, onClose, myId }) {
  const isDesktop = useMediaQuery('(min-width:900px)');
  const [tab, setTab] = useState(0);
  useBackHandler(open, onClose);
  return (
    <Dialog open={open} onClose={onClose} fullScreen={!isDesktop} fullWidth maxWidth="sm">
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.5, pt: 'calc(env(safe-area-inset-top, 0px) + 8px)', pb: 0.5 }}>
        <IconButton onClick={onClose} aria-label="Закрыть"><CloseRoundedIcon /></IconButton>
        <Typography variant="titleLarge" sx={{ flex: 1 }}>Служебная панель</Typography>
      </Box>
      <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="fullWidth" sx={{ borderBottom: '1px solid', borderColor: 'divider' }}>
        <Tab label="Казна" /><Tab label="Предметы" /><Tab label="Форум" />
      </Tabs>
      <Box sx={{ flex: 1, overflowY: 'auto', p: 2 }}>
        {tab === 0 && <AdminTreasury />}
        {tab === 1 && <AdminItems />}
        {tab === 2 && <AdminForum myId={myId} />}
      </Box>
    </Dialog>
  );
}
