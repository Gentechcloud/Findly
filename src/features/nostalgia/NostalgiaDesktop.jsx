import { useEffect, useMemo, useState } from 'react';
import { Box, Typography, ButtonBase, IconButton, Tooltip, Button } from '@mui/material';
import { useTheme, createTheme, ThemeProvider } from '@mui/material/styles';
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded';
import ForumRoundedIcon from '@mui/icons-material/ForumRounded';
import PeopleAltRoundedIcon from '@mui/icons-material/PeopleAltRounded';
import AppsRoundedIcon from '@mui/icons-material/AppsRounded';
import SettingsRoundedIcon from '@mui/icons-material/SettingsRounded';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import ChatBubbleRoundedIcon from '@mui/icons-material/ChatBubbleRounded';
import MailRoundedIcon from '@mui/icons-material/MailRounded';
import LibraryMusicRoundedIcon from '@mui/icons-material/LibraryMusicRounded';
import AccountBalanceWalletRoundedIcon from '@mui/icons-material/AccountBalanceWalletRounded';
import RssFeedRoundedIcon from '@mui/icons-material/RssFeedRounded';
import StorefrontRoundedIcon from '@mui/icons-material/StorefrontRounded';
import DesktopWindowsRoundedIcon from '@mui/icons-material/DesktopWindowsRounded';
import HomeRoundedIcon from '@mui/icons-material/HomeRounded';
import SwapHorizRoundedIcon from '@mui/icons-material/SwapHorizRounded';
import FindlyAvatar from '../../components/common/FindlyAvatar';
import ChatWindow from '../chats/ChatWindow';
import { PlayerBar, PlayerOverlays } from '../player/PlayerUI';
import { nostalgiaWallpaper } from '../../theme/nostalgiaTokens';
import { MailInbox } from '../friends/MailCenter';
import WalletDialog from '../wallet/WalletDialog';
import WalletCard from '../wallet/WalletCard';
import ForumView from '../forum/ForumView';
import { useWallet, formatSault } from '../wallet/walletLib';
import MyMusicDialog from '../music/MyMusicDialog';
import MarketDialog from '../market/MarketDialog';
import RssPanel from '../rss/RssPanel';
import ServicesTab from '../services/ServicesTab';

// Оформление окон и шапки под виды обоев
const LOOKS = {
  aqua: {
    banner: 'linear-gradient(180deg, #d9f3ff 0%, #6cc8f6 46%, #1c9be0 50%, #5fc2f3 100%)', bannerText: '#04365f',
    titleBar: 'linear-gradient(180deg,#e2f6ff 0%,#8ad3f8 46%,#2aa2e6 50%,#8fd8fb 100%)', titleText: '#06365F', titleShadow: '0 1px 0 rgba(255,255,255,0.8)',
    frame: '#58b4ea', frameBorder: '#1f86c8', radius: '10px 10px 4px 4px', close: 'linear-gradient(180deg,#ffb4a8,#e5432e 55%,#c42a16)', btn: 'linear-gradient(180deg,#ffffff,#bfe6fb 50%,#8fd0f5)',
    navActive: 'linear-gradient(180deg,#ffffff,#b9e5fb)', navText: '#06365F',
  },
  aero: {
    banner: 'linear-gradient(180deg, rgba(255,255,255,0.7) 0%, rgba(150,220,240,0.55) 48%, rgba(70,170,215,0.6) 52%, rgba(160,235,245,0.7) 100%)', bannerText: '#05324f',
    titleBar: 'linear-gradient(180deg, rgba(255,255,255,0.8) 0%, rgba(190,232,248,0.55) 48%, rgba(120,205,238,0.5) 52%, rgba(200,242,252,0.7) 100%)', titleText: '#052b45', titleShadow: '0 0 8px #fff, 0 0 3px #fff',
    frame: 'rgba(170,225,245,0.62)', frameBorder: 'rgba(255,255,255,0.85)', radius: '8px 8px 3px 3px', close: 'linear-gradient(180deg,#f8b3a4,#d9412b 50%,#a8210f)', btn: 'linear-gradient(180deg,rgba(255,255,255,0.85),rgba(170,220,240,0.6))',
    navActive: 'linear-gradient(180deg,rgba(255,255,255,0.95),rgba(190,235,250,0.8))', navText: '#052b45',
  },
  xp: {
    banner: 'linear-gradient(180deg, #5f9cf2 0%, #2a6fd6 50%, #1f56b8 100%)', bannerText: '#ffffff',
    titleBar: 'linear-gradient(180deg,#3d95ff 0%,#0a64e8 10%,#0553d6 55%,#0a50cf 88%,#003fb8 100%)', titleText: '#ffffff', titleShadow: '1px 1px 0 #0a2a7a',
    frame: '#0553d6', frameBorder: '#0838a8', radius: '8px 8px 0 0', close: 'linear-gradient(180deg,#e9876b,#d5421f 60%,#b92e0f)', btn: 'linear-gradient(180deg,#5b94f0,#2a63d8)',
    navActive: 'linear-gradient(180deg,#fffbe0,#ffe68a)', navText: '#13357a',
  },
};
LOOKS.wm = { ...LOOKS.xp, banner: 'linear-gradient(180deg, #3fae3f 0%, #1c8a1c 50%, #0e6a10 100%)', titleBar: 'linear-gradient(180deg,#58c458,#1c8a1c 55%,#0e6a10)', frame: '#0e6a10', frameBorder: '#084d0b', navText: '#0a3d0c' };


// Диалоги внутри окна: «Музыка», «Mail», «Кошелёк», «Торговая площадка» рисуются прямо в окне, а не поверх всего экрана
function Embed({ children }) {
  const outer = useTheme();
  const [el, setEl] = useState(null);
  const theme = useMemo(() => createTheme(outer, {
    components: {
      MuiDialog: {
        defaultProps: { container: el, hideBackdrop: true, disableEnforceFocus: true, disableScrollLock: true },
        styleOverrides: { root: { position: 'absolute !important' }, paper: { margin: '0 !important', width: '100% !important', height: '100% !important', maxWidth: '100% !important', maxHeight: '100% !important', borderRadius: '0 !important', boxShadow: 'none !important' } },
      },
    },
  }), [outer, el]);
  return (
    <Box ref={setEl} sx={{ position: 'relative', flex: 1, minHeight: 0, overflow: 'hidden' }}>
      <ThemeProvider theme={theme}>{el && children}</ThemeProvider>
    </Box>
  );
}


// Разделы единственного закреплённого окна вывода
const VIEWS = [
  { id: 'home', title: 'Главная', icon: <HomeRoundedIcon fontSize="small" /> },
  { id: 'wallet', title: 'Кошелёк Walt', icon: <AccountBalanceWalletRoundedIcon fontSize="small" /> },
  { id: 'news', title: 'Новости (RSS)', icon: <RssFeedRoundedIcon fontSize="small" /> },
  { id: 'music', title: 'Музыка', icon: <LibraryMusicRoundedIcon fontSize="small" /> },
  { id: 'mail', title: 'Mail', icon: <MailRoundedIcon fontSize="small" /> },
  { id: 'friends', title: 'Друзья', icon: <PeopleAltRoundedIcon fontSize="small" /> },
  { id: 'services', title: 'Сервисы', icon: <AppsRoundedIcon fontSize="small" /> },
  { id: 'forum', title: 'Форум', icon: <ForumRoundedIcon fontSize="small" /> },
  { id: 'market', title: 'Торговая площадка', icon: <StorefrontRoundedIcon fontSize="small" /> },
];
const SERVICE_TO_VIEW = { market: 'market', rss: 'news', forum: 'forum' };
const VIEW_KEY = 'findly-nost-view';

const chatTitle = (c) => (c.type === 'saved' ? 'Избранное' : c.title || [c.profile?.first_name, c.profile?.last_name].filter(Boolean).join(' ') || (c.profile?.username ? `@${c.profile.username}` : 'Чат'));

// Главная: баланс карты и действия с валютой + новости — всё на одном экране
function Home({ userId, walletName, onOpen }) {
  const { wallet } = useWallet(true);
  return (
    <Box sx={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: { md: 'minmax(300px, 400px) 1fr' }, gap: 1.5, p: 1.5, overflow: 'auto' }} data-testid="home-view">
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
        {wallet ? (
          <>
            <WalletCard color={wallet.color} number={wallet.card_number} balance={wallet.balance} name={wallet.card_name || walletName} holder={walletName} compact />
            <Typography sx={{ textAlign: 'center', fontSize: 20, fontWeight: 800 }}>{formatSault(wallet.balance)} Sault</Typography>
          </>
        ) : (
          <Typography sx={{ color: 'text.secondary', textAlign: 'center', py: 2 }}>{wallet === undefined ? 'Загрузка кошелька…' : 'Кошелёк ещё не создан'}</Typography>
        )}
        <Button variant="contained" startIcon={<AccountBalanceWalletRoundedIcon />} onClick={() => onOpen('wallet')} data-testid="home-wallet-actions">Перевести, обменять, счета</Button>
        <Button variant="outlined" startIcon={<StorefrontRoundedIcon />} onClick={() => onOpen('market')}>Торговая площадка</Button>
      </Box>
      <Box sx={{ minWidth: 0, minHeight: 320, display: 'flex', flexDirection: 'column', border: '1px solid', borderColor: 'divider', borderRadius: '8px', overflow: 'hidden' }}>
        <RssPanel userId={userId} />
      </Box>
    </Box>
  );
}

// Рабочий стол форума Frutiger Aero: слева закреплён список чатов, справа ОДНО окно вывода — в нём открывается всё остальное
export default function NostalgiaDesktop({
  nav, setNav, myId, profile, username, fullName, onLogout, onOpenAccounts,
  chatListEl, friendsEl, settingsEl, profileEl, findlineEl, plusEl,
  activeChat, onActiveHandled, onChatsChanged, onChatsTitleTap, onVerify, userId, walletName, topEl,
}) {
  const theme = useTheme();
  const wall = theme.appearance.nostalgiaWallpaper || 'aqua';
  const look = LOOKS[wall] || LOOKS.aqua;
  const [view, setView] = useState(() => { try { const v = localStorage.getItem(VIEW_KEY); return VIEWS.some((x) => x.id === v) ? v : 'home'; } catch { return 'home'; } });
  const [chat, setChat] = useState(null);
  const [forumTarget, setForumTarget] = useState(null);

  useEffect(() => { try { localStorage.setItem(VIEW_KEY, view); } catch { /* ignore */ } }, [view]);
  // Выбранный чат открывается в том же окне вывода
  useEffect(() => { if (activeChat) { setChat(activeChat); setView('chat'); onActiveHandled?.(); } }, [activeChat, onActiveHandled]);

  useEffect(() => {
    const h = (e) => { setForumTarget(e.detail || null); setNav(0); setView('forum'); };
    window.addEventListener('findly:open-forum', h);
    return () => window.removeEventListener('findly:open-forum', h);
  }, [setNav]);

  const openView = (id) => { setNav(0); setView(SERVICE_TO_VIEW[id] || id); };
  const current = view === 'chat' && chat ? { id: 'chat', title: chatTitle(chat), icon: <ChatBubbleRoundedIcon fontSize="small" /> } : (VIEWS.find((v) => v.id === view) || VIEWS[0]);

  const content = (() => {
    switch (view) {
      case 'chat': return chat
        ? <ChatWindow key={chat.id} chat={chat} myId={myId} isDesktop onBack={() => { setChat(null); setView('home'); }} onChatsChanged={onChatsChanged} onLeft={() => { setChat(null); setView('home'); onChatsChanged?.(); }} />
        : <Home userId={userId} walletName={walletName} onOpen={openView} />;
      case 'wallet': return <Embed><WalletDialog open onClose={() => setView('home')} name={walletName} /></Embed>;
      case 'news': return <RssPanel userId={userId} />;
      case 'music': return <Embed><MyMusicDialog open onClose={() => setView('home')} /></Embed>;
      case 'mail': return <Embed><MailInbox open onClose={() => setView('home')} myId={myId} profile={profile} onVerify={onVerify} /></Embed>;
      case 'friends': return <Box sx={{ overflowY: 'auto', flex: 1 }}>{friendsEl}</Box>;
      case 'services': return <Box sx={{ overflowY: 'auto', p: 1.5 }}><ServicesTab compact userId={userId} onOpen={openView} /></Box>;
      case 'forum': return <ForumView myId={myId} openTarget={forumTarget} onTargetHandled={() => setForumTarget(null)} />;
      case 'market': return <Embed><MarketDialog open onClose={() => setView('home')} /></Embed>;
      default: return <Home userId={userId} walletName={walletName} onOpen={openView} />;
    }
  })();

  const page = nav === 3 ? settingsEl : nav === 4 ? profileEl : null;
  const board = (title, body) => (
    <Box sx={{ maxWidth: 900, mx: 'auto', m: 2, borderRadius: '8px', overflow: 'hidden', border: `1px solid ${look.frameBorder}`, boxShadow: '0 4px 16px rgba(0,50,110,0.35)', bgcolor: (t) => t.m3.glass.card, backdropFilter: 'blur(10px)' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', px: 1.5, height: 30, background: look.titleBar }}>
        <Typography sx={{ fontSize: 13, fontWeight: 700, color: look.titleText, textShadow: look.titleShadow }}>Findly › {title}</Typography>
      </Box>
      <Box sx={{ p: 2 }}>{body}</Box>
    </Box>
  );
  const frame = (title, icon, children, onTitleTap) => (
    <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: 0, minWidth: 0, borderRadius: look.radius, border: `1px solid ${look.frameBorder}`, background: look.frame, p: '0 4px 4px', boxShadow: '0 8px 28px rgba(0,30,80,0.45)', backdropFilter: 'blur(8px)', overflow: 'hidden' }}>
      <Box onClick={onTitleTap} sx={{ display: 'flex', alignItems: 'center', gap: 0.75, height: 30, userSelect: 'none', mx: '-4px', px: 1, background: look.titleBar, color: look.titleText, flexShrink: 0 }}>
        {icon}
        <Typography noWrap sx={{ flex: 1, fontSize: 13, fontWeight: 700, color: look.titleText, textShadow: look.titleShadow }}>{title}</Typography>
      </Box>
      <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden', bgcolor: (t) => (t.palette.mode === 'dark' ? '#0B2238' : '#F3FAFF'), border: '1px solid rgba(0,0,0,0.25)' }}>{children}</Box>
    </Box>
  );

  return (
    <Box sx={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column', background: nostalgiaWallpaper(wall), backgroundSize: 'cover', backgroundPosition: 'center', overflow: 'hidden', fontFamily: theme.typography.fontFamily }} data-testid="nostalgia-desktop">
      {topEl}
      {/* Шапка форума */}
      <Box sx={{ flexShrink: 0, background: look.banner, borderBottom: `1px solid ${look.frameBorder}`, boxShadow: '0 3px 12px rgba(0,50,110,0.35)', backdropFilter: 'blur(10px)', zIndex: 3 }}>
        <Box sx={{ px: 2, py: 0.5, display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <Box sx={{ mr: 1 }}>
            <Typography sx={{ fontSize: 26, fontWeight: 800, letterSpacing: -0.5, lineHeight: 1, color: look.bannerText, textShadow: wall === 'xp' || wall === 'wm' ? '2px 2px 0 #123a8a' : '0 1px 0 rgba(255,255,255,0.9), 0 0 12px rgba(255,255,255,0.6)', fontStyle: 'italic' }}>Findly</Typography>
            <Typography sx={{ fontSize: 10.5, color: look.bannerText, opacity: 0.85 }}>форум · общение как раньше</Typography>
          </Box>
          <Box sx={{ flex: 1 }} />
          <Box data-testid="findline-corner" sx={{ width: 250, '& .MuiOutlinedInput-root': { borderRadius: 0, bgcolor: '#fff', height: 30, fontSize: 13 }, '& .MuiOutlinedInput-notchedOutline': { borderColor: '#5a8fbf', borderRadius: 0 } }}>
            <Typography sx={{ fontSize: 10.5, fontWeight: 700, color: look.bannerText, lineHeight: 1.1 }}>Findline</Typography>
            {findlineEl}
          </Box>
          {plusEl}
          <ButtonBase onClick={() => setNav(4)} aria-label="Открыть профиль" sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1, py: 0.25, borderRadius: '6px', '&:hover': { bgcolor: 'rgba(255,255,255,0.35)' } }}>
            <FindlyAvatar src={profile?.avatar_url} name={fullName} seed={username} size={28} />
            <Typography noWrap sx={{ maxWidth: 140, fontSize: 13, fontWeight: 700, color: look.bannerText }}>{fullName || username}</Typography>
          </ButtonBase>
          <Tooltip title="Аккаунты"><IconButton onClick={onOpenAccounts} aria-label="Аккаунты"><SwapHorizRoundedIcon sx={{ color: look.bannerText }} /></IconButton></Tooltip>
          <Tooltip title="Выйти из аккаунта"><IconButton onClick={onLogout} aria-label="Выйти"><LogoutRoundedIcon sx={{ color: look.bannerText }} /></IconButton></Tooltip>
        </Box>
        {/* Разделы: форум, настройки и профиль — отдельные страницы */}
        <Box sx={{ px: 2, display: 'flex', gap: 0.5, alignItems: 'flex-end', flexWrap: 'wrap' }} component="nav">
          {[{ i: 0, label: 'Форум', icon: <DesktopWindowsRoundedIcon fontSize="small" /> }, { i: 3, label: 'Настройки', icon: <SettingsRoundedIcon fontSize="small" /> }, { i: 4, label: 'Мой профиль', icon: <PersonRoundedIcon fontSize="small" /> }].map((item) => (
            <ButtonBase key={item.i} onClick={() => setNav(item.i)} aria-label={item.label} aria-current={nav === item.i ? 'page' : undefined}
              sx={{ display: 'flex', alignItems: 'center', gap: 0.75, px: 1.75, height: 28, borderRadius: '7px 7px 0 0', fontSize: 13, fontWeight: 700, color: nav === item.i ? look.navText : look.bannerText, background: nav === item.i ? look.navActive : 'transparent', border: nav === item.i ? `1px solid ${look.frameBorder}` : '1px solid transparent', borderBottom: 'none', '&:hover': { background: nav === item.i ? look.navActive : 'rgba(255,255,255,0.3)' } }}>
              {item.icon}{item.label}
            </ButtonBase>
          ))}
          <Box sx={{ flex: 1 }} />
          {nav === 0 && (
            <Box sx={{ display: 'flex', gap: 0.5, alignItems: 'center', pb: 0.4, flexWrap: 'wrap' }} data-testid="launcher">
              {VIEWS.map((d) => (
                <ButtonBase key={d.id} onClick={() => setView(d.id)} aria-label={`Открыть: ${d.title}`} aria-pressed={view === d.id}
                  sx={{ display: 'flex', alignItems: 'center', gap: 0.5, px: 1, height: 24, borderRadius: '4px', fontSize: 12, fontWeight: 600, color: look.bannerText, border: '1px solid rgba(0,40,100,0.4)', background: view === d.id ? 'rgba(255,255,255,0.7)' : 'rgba(255,255,255,0.18)' }}>
                  {d.icon}{d.title}
                </ButtonBase>
              ))}
            </Box>
          )}
        </Box>
      </Box>

      <PlayerBar />
      <PlayerOverlays />

      {nav === 0 ? (
        <Box sx={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: 'minmax(300px, 360px) minmax(0, 1fr)', gap: 1.5, p: 1.5 }} data-testid="desk">
          <Box data-testid="win-chats" sx={{ display: 'contents' }}>
            {frame('Сообщения', <ForumRoundedIcon fontSize="small" />, chatListEl, onChatsTitleTap)}
          </Box>
          <Box data-testid="win-output" sx={{ display: 'contents' }}>
            {frame(current.title, current.icon, content)}
          </Box>
        </Box>
      ) : (
        <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>{board(nav === 3 ? 'Настройки' : 'Мой профиль', page)}</Box>
      )}
    </Box>
  );
}
