import { useEffect, useState } from 'react';
import { Dialog, DialogTitle, DialogContent, DialogActions, Button, Typography } from '@mui/material';
import NotificationsActiveRoundedIcon from '@mui/icons-material/NotificationsActiveRounded';
import { notificationPermission, requestNotifications } from './notify';

const KEY = 'findly_notif_asked';
const WEEK = 7 * 24 * 3600 * 1000;

// Один раз просим разрешение на уведомления (если они выключены в браузере и человек не отключил их в настройках)
export default function NotificationPrompt({ myId, profile }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!myId || !profile || profile.notifications_disabled) return undefined;
    if (notificationPermission() !== 'default') return undefined;
    const last = Number(localStorage.getItem(KEY) || 0);
    if (Date.now() - last < WEEK) return undefined;
    const t = setTimeout(() => setOpen(true), 2500);
    return () => clearTimeout(t);
  }, [myId, profile]);

  function later() { localStorage.setItem(KEY, String(Date.now())); setOpen(false); }
  async function allow() { setOpen(false); localStorage.setItem(KEY, String(Date.now())); await requestNotifications(myId); }

  return (
    <Dialog open={open} onClose={later} fullWidth maxWidth="xs">
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><NotificationsActiveRoundedIcon color="primary" /> Включить уведомления?</DialogTitle>
      <DialogContent>
        <Typography variant="bodyMedium">Findly сообщит, что вам написали, даже если приложение закрыто. В уведомлении будет только ник и тип сообщения, без текста. Отключить можно в Настройках → Приватность.</Typography>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={later}>Не сейчас</Button>
        <Button variant="contained" onClick={allow}>Разрешить</Button>
      </DialogActions>
    </Dialog>
  );
}
