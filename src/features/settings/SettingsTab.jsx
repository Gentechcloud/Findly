import {
  Typography,
  Card,
  CardContent,
  Box,
  Button,
} from '@mui/material';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import KeyRoundedIcon from '@mui/icons-material/KeyRounded';
import AdminPanelSettingsRoundedIcon from '@mui/icons-material/AdminPanelSettingsRounded';
import SecurityPrivacyAccount from './SecurityPrivacyAccount';
import AppearanceSettings from './AppearanceSettings';
import { BUILD_TAG } from '../../buildInfo';
import StickersManager from '../stickers/StickersManager';
import EmojiEmotionsOutlinedIcon from '@mui/icons-material/EmojiEmotionsOutlined';
import { useState } from 'react';

import Stack from '../../components/common/Stack';
// Настройки для ПК и Material-версии: всё на одной странице
export default function SettingsTab({ onLogout, myId, profile, email, onProfileRefresh, onOpenSearch, isAdmin, onOpenCode, onOpenAdmin }) {
  const [stickersOpen, setStickersOpen] = useState(false);
  return (
    <Stack spacing={3} sx={{ width: '100%', maxWidth: 560, mx: 'auto', minWidth: 0 }}>
      <Typography variant="headlineSmall">Настройки</Typography>
      <StickersManager open={stickersOpen} onClose={() => setStickersOpen(false)} myId={myId} />

      <Card variant="outlined" sx={{ cursor: 'pointer' }} onClick={() => setStickersOpen(true)}>
        <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 1.5, '&:last-child': { pb: 2 } }}>
          <EmojiEmotionsOutlinedIcon color="action" />
          <Box>
            <Typography variant="titleMedium">Стикеры</Typography>
            <Typography variant="bodyMedium" color="text.secondary">Наборы, звуки и ссылки для друзей</Typography>
          </Box>
        </CardContent>
      </Card>

      <Card variant="outlined" sx={{ cursor: 'pointer' }} onClick={onOpenSearch}>
        <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 1.5, '&:last-child': { pb: 2 } }}>
          <SearchRoundedIcon color="action" />
          <Box>
            <Typography variant="titleMedium">Поиск (Findline)</Typography>
            <Typography variant="bodyMedium" color="text.secondary">Поиск по чатам, сообщениям и @никам</Typography>
          </Box>
        </CardContent>
      </Card>

      {isAdmin && (
        <Card variant="outlined" sx={{ cursor: 'pointer', borderColor: 'primary.main' }} onClick={onOpenAdmin}>
          <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 1.5, '&:last-child': { pb: 2 } }}>
            <AdminPanelSettingsRoundedIcon color="primary" />
            <Box>
              <Typography variant="titleMedium">Панель разработчика</Typography>
              <Typography variant="bodyMedium" color="text.secondary">Аккаунты, галочки, блокировки, журнал</Typography>
            </Box>
          </CardContent>
        </Card>
      )}

      <Box>
        <Typography variant="titleMedium" sx={{ mb: 1.5 }}>Оформление</Typography>
        <AppearanceSettings />
      </Box>

      <SecurityPrivacyAccount myId={myId} profile={profile} email={email} onProfileRefresh={onProfileRefresh} />

      <Card variant="outlined" sx={{ cursor: 'pointer' }} onClick={onOpenCode}>
        <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 1.5, '&:last-child': { pb: 2 } }}>
          <KeyRoundedIcon color="action" />
          <Box>
            <Typography variant="titleMedium">Активационный код</Typography>
            <Typography variant="bodyMedium" color="text.secondary">Одноразовый код для особых возможностей</Typography>
          </Box>
        </CardContent>
      </Card>

      <Button variant="outlined" color="error" onClick={onLogout} sx={{ borderColor: 'error.main', color: 'error.main', alignSelf: 'center' }}>
        Выйти из аккаунта
      </Button>

      <Typography variant="labelSmall" color="text.secondary" sx={{ textAlign: 'center', opacity: 0.6 }}>
        Findly · сборка {BUILD_TAG}
      </Typography>
    </Stack>
  );
}
