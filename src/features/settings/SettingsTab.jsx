import { useState } from 'react';
import { Typography, Box, Button, ButtonBase, IconButton } from '@mui/material';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import KeyRoundedIcon from '@mui/icons-material/KeyRounded';
import AdminPanelSettingsRoundedIcon from '@mui/icons-material/AdminPanelSettingsRounded';
import PaletteRoundedIcon from '@mui/icons-material/PaletteRounded';
import LockRoundedIcon from '@mui/icons-material/LockRounded';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import EmojiEmotionsOutlinedIcon from '@mui/icons-material/EmojiEmotionsOutlined';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import SecurityPrivacyAccount from './SecurityPrivacyAccount';
import AppearanceSettings from './AppearanceSettings';
import CallsSettings from './NavBarSettings';
import SwapHorizRoundedIcon from '@mui/icons-material/SwapHorizRounded';
import CallRoundedIcon from '@mui/icons-material/CallRounded';
import { BUILD_TAG } from '../../buildInfo';
import StickersManager from '../stickers/StickersManager';
import { useBackHandler } from '../../native';
import Stack from '../../components/common/Stack';

// Строка категории в стиле Material 3: цветной значок, заголовок, пояснение
function Row({ icon, color, title, subtitle, onClick, accent }) {
  return (
    <ButtonBase
      onClick={onClick}
      sx={{ display: 'flex', width: '100%', alignItems: 'center', gap: 2, px: 2, py: 1.5, textAlign: 'left', justifyContent: 'flex-start', borderRadius: 0, '&:hover': { bgcolor: 'action.hover' } }}
    >
      <Box sx={{ width: 40, height: 40, borderRadius: '12px', bgcolor: color, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{icon}</Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="titleMedium" sx={{ color: accent ? 'primary.main' : 'text.primary' }}>{title}</Typography>
        {subtitle && <Typography variant="bodyMedium" color="text.secondary">{subtitle}</Typography>}
      </Box>
      <ChevronRightRoundedIcon sx={{ color: 'text.secondary', opacity: 0.7 }} />
    </ButtonBase>
  );
}

function Group({ children }) {
  return <Box sx={{ borderRadius: '20px', overflow: 'hidden', bgcolor: (t) => t.m3.surface1, '& > * + *': { borderTop: '1px solid', borderColor: 'divider' } }}>{children}</Box>;
}

const PAGE_TITLES = { appearance: 'Оформление', privacy: 'Приватность и безопасность', account: 'Аккаунт', calls: 'Звонки' };

// Настройки на Material: категории, как на iOS, вместо одного длинного меню
export default function SettingsTab({ onLogout, myId, profile, email, onProfileRefresh, onOpenSearch, isAdmin, isStaff, onOpenStaff, onOpenCode, onOpenAdmin, onOpenAccounts, accountCount = 1 }) {
  const [page, setPage] = useState(null);
  const [stickersOpen, setStickersOpen] = useState(false);
  useBackHandler(!!page, () => setPage(null));

  if (page) {
    return (
      <Stack spacing={2} sx={{ width: '100%', maxWidth: 560, mx: 'auto', minWidth: 0 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <IconButton onClick={() => setPage(null)} aria-label="Назад к настройкам"><ArrowBackRoundedIcon /></IconButton>
          <Typography variant="titleLarge">{PAGE_TITLES[page]}</Typography>
        </Box>
        {page === 'appearance' && <AppearanceSettings />}
        {page === 'calls' && <CallsSettings />}
        {page === 'privacy' && <SecurityPrivacyAccount section="privacy" myId={myId} profile={profile} email={email} onProfileRefresh={onProfileRefresh} />}
        {page === 'account' && <SecurityPrivacyAccount section="account" myId={myId} profile={profile} email={email} onProfileRefresh={onProfileRefresh} />}
      </Stack>
    );
  }

  return (
    <Stack spacing={2.5} sx={{ width: '100%', maxWidth: 560, mx: 'auto', minWidth: 0 }}>
      <Typography variant="headlineSmall">Настройки</Typography>
      <StickersManager open={stickersOpen} onClose={() => setStickersOpen(false)} myId={myId} />

      <Group>
        {onOpenAccounts && <Row icon={<SwapHorizRoundedIcon />} color="#0EA5A4" title={`Аккаунты (${accountCount} из 4)`} subtitle="Переключиться, добавить, выйти из одного" onClick={onOpenAccounts} />}
        <Row icon={<PersonRoundedIcon />} color="#4355B9" title="Аккаунт" subtitle="Пароль, ник, почта" onClick={() => setPage('account')} />
        <Row icon={<LockRoundedIcon />} color="#6B7280" title="Приватность и безопасность" subtitle="Публичность, уведомления, Mail, чёрный список" onClick={() => setPage('privacy')} />
        <Row icon={<CallRoundedIcon />} color="#10B981" title="Звонки" subtitle="Показывать в нижней панели" onClick={() => setPage('calls')} />
        <Row icon={<PaletteRoundedIcon />} color="#F59E0B" title="Оформление" subtitle="Тема, цвета, обои, размер текста" onClick={() => setPage('appearance')} />
      </Group>

      <Group>
        <Row icon={<EmojiEmotionsOutlinedIcon />} color="#EC4899" title="Стикеры" subtitle="Наборы, звуки и ссылки для друзей" onClick={() => setStickersOpen(true)} />
        <Row icon={<SearchRoundedIcon />} color="#0EA5A4" title="Поиск (Findline)" subtitle="Чаты, сообщения, @ники, торговая площадка" onClick={onOpenSearch} />
      </Group>

      <Group>
        {isAdmin && <Row icon={<AdminPanelSettingsRoundedIcon />} color="#7C3AED" title="Панель разработчика" subtitle="Аккаунты, значки, Sault, казна, журнал" onClick={onOpenAdmin} accent />}
        {isStaff && !isAdmin && <Row icon={<AdminPanelSettingsRoundedIcon />} color="#7C3AED" title="Служебная панель" subtitle="Казна и создание предметов" onClick={onOpenStaff} accent />}
        <Row icon={<KeyRoundedIcon />} color="#16A34A" title="Активационный код" subtitle="Одноразовый код для особых возможностей" onClick={onOpenCode} />
      </Group>

      <Button variant="outlined" color="error" onClick={onLogout} sx={{ alignSelf: 'center' }}>Выйти из аккаунта</Button>

      <Typography variant="labelSmall" color="text.secondary" sx={{ textAlign: 'center', opacity: 0.6 }}>Findly · сборка {BUILD_TAG}</Typography>
      <Typography variant="labelSmall" color="text.secondary" sx={{ textAlign: 'center', opacity: 0.6 }} data-testid="made-by-claude">Мессенджер создан Claude (Anthropic)</Typography>
    </Stack>
  );
}
