import { useEffect, useState } from 'react';
import { Box, Typography, ButtonBase, Menu, MenuItem, ListItemIcon, ListItemText, Divider } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import SignalCellularAltRoundedIcon from '@mui/icons-material/SignalCellularAltRounded';
import BatteryFullRoundedIcon from '@mui/icons-material/BatteryFullRounded';
import ForumRoundedIcon from '@mui/icons-material/ForumRounded';
import PeopleAltRoundedIcon from '@mui/icons-material/PeopleAltRounded';
import AppsRoundedIcon from '@mui/icons-material/AppsRounded';
import SettingsRoundedIcon from '@mui/icons-material/SettingsRounded';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import MailRoundedIcon from '@mui/icons-material/MailRounded';
import LibraryMusicRoundedIcon from '@mui/icons-material/LibraryMusicRounded';
import AccountBalanceWalletRoundedIcon from '@mui/icons-material/AccountBalanceWalletRounded';
import RssFeedRoundedIcon from '@mui/icons-material/RssFeedRounded';
import SwapHorizRoundedIcon from '@mui/icons-material/SwapHorizRounded';
import StorefrontRoundedIcon from '@mui/icons-material/StorefrontRounded';
import { PlayerBar, PlayerOverlays } from '../player/PlayerUI';
import WalletDialog from '../wallet/WalletDialog';
import MyMusicDialog from '../music/MyMusicDialog';
import RssDialog from '../rss/RssDialog';
import MarketDialog from '../market/MarketDialog';
import { useWallet, formatSault } from '../wallet/walletLib';
import { nostalgiaWallpaper } from '../../theme/nostalgiaTokens';

const SECTIONS = [
  { nav: 0, label: 'Чаты', icon: <ForumRoundedIcon /> },
  { nav: 1, label: 'Друзья', icon: <PeopleAltRoundedIcon /> },
  { nav: 2, label: 'Сервисы', icon: <AppsRoundedIcon /> },
  { nav: 3, label: 'Настройки', icon: <SettingsRoundedIcon /> },
  { nav: 4, label: 'Профиль', icon: <PersonRoundedIcon /> },
  { nav: 5, label: 'Звонки', icon: <PeopleAltRoundedIcon /> },
];

const barBg = 'linear-gradient(180deg, #4a4a4a 0%, #1a1a1a 48%, #000 52%, #1c1c1c 100%)';

function StartLogo() {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1px', width: 16, height: 16, transform: 'skewX(-6deg)' }}>
      {['#f25022', '#7fba00', '#00a4ef', '#ffb900'].map((c) => <Box key={c} sx={{ bgcolor: c, borderRadius: '1px' }} />)}
    </Box>
  );
}

// Мобильная Nostalgia в духе Windows Mobile 6: экран «Сегодня», строка «Пуск» сверху и две софт-клавиши снизу
export default function WinMobile({
  nav, setNav, chatOpen, chatEl, onChatsTitleTap, sections, profile, fullName, hasUnread, onOpenMail, onOpenAccounts, accountCount, archiveOpen, onToggleArchive, userId, children,
}) {
  const theme = useTheme();
  const [today, setToday] = useState(true);
  const [menuAnchor, setMenuAnchor] = useState(null);
  const [dlg, setDlg] = useState(null); // wallet | music | rss | market
  const [now, setNow] = useState(() => new Date());
  const { wallet, reload } = useWallet(true);
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 15000); return () => clearInterval(t); }, []);
  useEffect(() => { if (chatOpen) setToday(false); }, [chatOpen]);

  const go = (n) => { setNav(n); setToday(false); setMenuAnchor(null); };
  const time = now.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  const wall = theme.appearance.nostalgiaWallpaper;
  const light = { color: '#fff', textShadow: '0 1px 2px rgba(0,0,0,0.6)' };

  const rows = [
    { icon: <PersonRoundedIcon />, text: `Привет, ${fullName || profile?.username || 'друг'}!`, sub: 'Открыть профиль', run: () => go(4) },
    { icon: <ForumRoundedIcon />, text: 'Чаты', sub: 'Личные сообщения, группы, каналы', run: () => go(0) },
    { icon: <MailRoundedIcon />, text: hasUnread ? 'Есть новые письма' : 'Нет новых писем', sub: 'Mail', run: onOpenMail, hot: hasUnread },
    { icon: <AccountBalanceWalletRoundedIcon />, text: `Walt: ${wallet ? `${formatSault(wallet.balance)} Sault` : 'кошелёк'}`, sub: 'Баланс и переводы', run: () => setDlg('wallet') },
    { icon: <PeopleAltRoundedIcon />, text: 'Друзья', sub: 'Заявки и список', run: () => go(1) },
    { icon: <LibraryMusicRoundedIcon />, text: 'Моя музыка', sub: 'Треки и плейлисты', run: () => setDlg('music') },
    { icon: <RssFeedRoundedIcon />, text: 'Новости (RSS)', sub: 'Ваши ленты', run: () => setDlg('rss') },
    { icon: <StorefrontRoundedIcon />, text: 'Торговая площадка', sub: 'Рынок и обмены', run: () => setDlg('market') },
  ];

  const Section = SECTIONS.find((s) => s.nav === nav);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100dvh', minWidth: 0, background: nostalgiaWallpaper(wall), backgroundSize: 'cover', fontFamily: theme.typography.fontFamily }} data-testid="winmobile">
      {/* Верхняя строка Windows Mobile */}
      <Box sx={{ flexShrink: 0, pt: 'env(safe-area-inset-top, 0px)', background: barBg }}>
        <Box sx={{ display: 'flex', alignItems: 'center', height: 30, px: 1, gap: 1 }}>
          <ButtonBase onClick={(e) => setMenuAnchor(e.currentTarget)} aria-label="Пуск" data-testid="wm-start" sx={{ display: 'flex', gap: 0.75, alignItems: 'center', color: '#fff', fontWeight: 700, fontSize: 15, px: 0.5 }}>
            <StartLogo /> Пуск
          </ButtonBase>
          <Box sx={{ flex: 1 }} />
          <SignalCellularAltRoundedIcon sx={{ fontSize: 17, color: '#fff' }} />
          <BatteryFullRoundedIcon sx={{ fontSize: 19, color: '#fff', transform: 'rotate(90deg)' }} />
          <Typography sx={{ color: '#fff', fontSize: 14, fontWeight: 600 }}>{time}</Typography>
        </Box>
      </Box>
      {children}
      <PlayerBar />
      <PlayerOverlays />

      {chatOpen ? chatEl : (
        <>
          <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
            {today ? (
              <Box data-testid="wm-today">
                <Box sx={{ display: 'flex', alignItems: 'flex-end', px: 2, pt: 1.5, pb: 1, borderBottom: '1px solid rgba(255,255,255,0.35)' }}>
                  <Box sx={{ flex: 1 }}>
                    <Typography sx={{ ...light, fontSize: 22, fontWeight: 600, lineHeight: 1.1, textTransform: 'capitalize' }}>{now.toLocaleDateString('ru-RU', { weekday: 'long' })}</Typography>
                    <Typography sx={{ ...light, fontSize: 15 }}>{now.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })}</Typography>
                  </Box>
                  <Typography sx={{ ...light, fontSize: 30, fontWeight: 300 }}>{time}</Typography>
                </Box>
                {rows.map((r) => (
                  <ButtonBase key={r.text} onClick={r.run} data-testid="wm-row"
                    sx={{ display: 'flex', width: '100%', justifyContent: 'flex-start', gap: 1.5, px: 2, py: 1.1, textAlign: 'left', borderBottom: '1px solid rgba(255,255,255,0.28)', borderRadius: 0, '&:active': { bgcolor: 'rgba(255,255,255,0.25)' } }}>
                    <Box sx={{ color: r.hot ? '#ffd54a' : '#fff', display: 'flex', '& svg': { fontSize: 24, filter: 'drop-shadow(0 1px 1px rgba(0,0,0,0.5))' } }}>{r.icon}</Box>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography noWrap sx={{ ...light, fontSize: 16, fontWeight: r.hot ? 700 : 500 }}>{r.text}</Typography>
                      <Typography noWrap sx={{ ...light, fontSize: 12, opacity: 0.85 }}>{r.sub}</Typography>
                    </Box>
                  </ButtonBase>
                ))}
              </Box>
            ) : (
              <>
                <Box onClick={nav === 0 ? onChatsTitleTap : undefined} data-testid="wm-title" sx={{ flexShrink: 0, px: 1.5, height: 30, display: 'flex', alignItems: 'center', userSelect: 'none', background: 'linear-gradient(180deg, #7fc6ff 0%, #2f86d6 50%, #1b6fc2 100%)', borderBottom: '1px solid #0d4f94' }}>
                  <Typography sx={{ color: '#fff', fontWeight: 700, fontSize: 15, textShadow: '0 1px 1px rgba(0,0,0,0.4)', flex: 1 }}>{Section?.label}{nav === 0 && archiveOpen ? ' · архив' : ''}</Typography>
                  {nav === 0 && archiveOpen && <ButtonBase onClick={onToggleArchive} sx={{ color: '#fff', fontSize: 13 }}>скрыть</ButtonBase>}
                </Box>
                <Box sx={{ flex: 1, minHeight: 0, bgcolor: 'rgba(255,255,255,0.94)', color: '#0F2A44', overflowY: 'auto' }}>{sections[nav]}</Box>
              </>
            )}
          </Box>

          {/* Софт-клавиши */}
          <Box sx={{ flexShrink: 0, display: 'flex', alignItems: 'center', height: 42, px: 1.5, pb: 'env(safe-area-inset-bottom, 0px)', background: barBg, boxSizing: 'content-box' }}>
            <ButtonBase onClick={() => { if (today) { setNav(0); setToday(false); } else { setToday(true); } }} aria-label={today ? 'Чаты' : 'Сегодня'} data-testid="wm-soft-left"
              sx={{ color: '#fff', fontSize: 16, fontWeight: 600, px: 1, height: '100%' }}>
              {today ? 'Чаты' : 'Сегодня'}
            </ButtonBase>
            <Box sx={{ flex: 1 }} />
            <ButtonBase onClick={(e) => setMenuAnchor(e.currentTarget)} aria-label="Меню" data-testid="wm-soft-right" sx={{ color: '#fff', fontSize: 16, fontWeight: 600, px: 1, height: '100%' }}>Меню</ButtonBase>
          </Box>
        </>
      )}

      <Menu anchorEl={menuAnchor} open={!!menuAnchor} onClose={() => setMenuAnchor(null)} slotProps={{ paper: { sx: { borderRadius: 0, bgcolor: '#f4f4f4', color: '#000', minWidth: 220 } } }}>
        <MenuItem onClick={() => { setToday(true); setMenuAnchor(null); }}><ListItemText>Сегодня</ListItemText></MenuItem>
        <Divider />
        {SECTIONS.map((s) => (
          <MenuItem key={s.nav} onClick={() => go(s.nav)}><ListItemIcon sx={{ color: '#1b6fc2' }}>{s.icon}</ListItemIcon><ListItemText>{s.label}</ListItemText></MenuItem>
        ))}
        <Divider />
        <MenuItem onClick={() => { setMenuAnchor(null); onOpenAccounts(); }}><ListItemIcon sx={{ color: '#1b6fc2' }}><SwapHorizRoundedIcon /></ListItemIcon><ListItemText>Аккаунты ({accountCount} из 4)</ListItemText></MenuItem>
      </Menu>

      <WalletDialog open={dlg === 'wallet'} onClose={() => setDlg(null)} name={fullName} onChanged={reload} />
      <MyMusicDialog open={dlg === 'music'} onClose={() => setDlg(null)} />
      <RssDialog open={dlg === 'rss'} onClose={() => setDlg(null)} userId={userId} />
      <MarketDialog open={dlg === 'market'} onClose={() => setDlg(null)} />
    </Box>
  );
}
