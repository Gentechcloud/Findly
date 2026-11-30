import { Tooltip } from '@mui/material';
import VerifiedRoundedIcon from '@mui/icons-material/VerifiedRounded';
import CancelRoundedIcon from '@mui/icons-material/CancelRounded';

const KINDS = {
  blue: { color: '#1D9BF0', title: 'Официальный аккаунт' },
  gray: { color: '#8E8E93', title: 'Подтверждённый аккаунт' },
  green: { color: '#30B45A', title: 'Проверенный аккаунт' },
  red: { color: '#E5383B', title: 'Подозрительный аккаунт', cross: true },
};

// Значок рядом с именем. Выдаётся только через админ-панель: синий, серый, зелёный или красный крестик.
export default function VerifiedBadge({ size = 16, badge, sx }) {
  const k = KINDS[badge] || KINDS.blue;
  const Icon = k.cross ? CancelRoundedIcon : VerifiedRoundedIcon;
  return (
    <Tooltip title={k.title}>
      <Icon data-testid="verified-badge" data-badge={badge || 'blue'} sx={{ fontSize: size, color: k.color, verticalAlign: 'middle', ml: 0.4, flexShrink: 0, ...sx }} />
    </Tooltip>
  );
}
