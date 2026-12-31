import ChatBubbleRoundedIcon from '@mui/icons-material/ChatBubbleRounded';
import ChatBubbleOutlineRoundedIcon from '@mui/icons-material/ChatBubbleOutlineRounded';
import GroupRoundedIcon from '@mui/icons-material/GroupRounded';
import PeopleOutlineRoundedIcon from '@mui/icons-material/PeopleOutlineRounded';
import AppsRoundedIcon from '@mui/icons-material/AppsRounded';
import AppsOutlinedIcon from '@mui/icons-material/AppsOutlined';
import SettingsRoundedIcon from '@mui/icons-material/SettingsRounded';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import PersonOutlineRoundedIcon from '@mui/icons-material/PersonOutlineRounded';
import CallRoundedIcon from '@mui/icons-material/CallRounded';
import CallOutlinedIcon from '@mui/icons-material/CallOutlined';
import DynamicFeedRoundedIcon from '@mui/icons-material/DynamicFeedRounded';
import DynamicFeedOutlinedIcon from '@mui/icons-material/DynamicFeedOutlined';

// Номера разделов (nav) остаются прежними; 5 — «Звонки»
export const NAV_META = {
  chats: { nav: 0, label: 'Чаты', icon: <ChatBubbleRoundedIcon />, outline: <ChatBubbleOutlineRoundedIcon /> },
  friends: { nav: 1, label: 'Друзья', icon: <GroupRoundedIcon />, outline: <PeopleOutlineRoundedIcon /> },
  services: { nav: 2, label: 'Сервисы', icon: <AppsRoundedIcon />, outline: <AppsOutlinedIcon /> },
  settings: { nav: 3, label: 'Настройки', icon: <SettingsRoundedIcon />, outline: <SettingsOutlinedIcon /> },
  profile: { nav: 4, label: 'Профиль', icon: <PersonRoundedIcon />, outline: <PersonOutlineRoundedIcon /> },
  feed: { nav: 6, label: 'Лента', icon: <DynamicFeedRoundedIcon />, outline: <DynamicFeedOutlinedIcon /> },
  calls: { nav: 5, label: 'Звонки', icon: <CallRoundedIcon />, outline: <CallOutlinedIcon /> },
};
export const NAV_IDS = Object.keys(NAV_META);
// Лента — посередине панели; «Сервисы» перенесены в Findline (поиск)
export const DEFAULT_NAV_ORDER = ['chats', 'friends', 'feed', 'profile', 'settings', 'services', 'calls'];
export const DEFAULT_NAV_HIDDEN = ['calls', 'services'];
export const NAV_LOCKED = ['chats', 'settings']; // нельзя скрыть

// Порядок и видимость: «Чаты» и «Настройки» всегда на панели
export function visibleTabs(order, hidden) {
  const ord = [...(order || []).filter((id) => NAV_META[id]), ...NAV_IDS.filter((id) => !(order || []).includes(id))];
  return ord.filter((id) => NAV_LOCKED.includes(id) || !(hidden || []).includes(id));
}
