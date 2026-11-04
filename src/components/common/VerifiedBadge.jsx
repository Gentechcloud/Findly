import { Tooltip } from '@mui/material';
import VerifiedRoundedIcon from '@mui/icons-material/VerifiedRounded';

// Галочка «официальный аккаунт» — выдаётся только через админ-панель
export default function VerifiedBadge({ size = 16, sx }) {
  return (
    <Tooltip title="Официальный аккаунт">
      <VerifiedRoundedIcon
        data-testid="verified-badge"
        sx={{ fontSize: size, color: '#1D9BF0', verticalAlign: 'middle', ml: 0.4, flexShrink: 0, ...sx }}
      />
    </Tooltip>
  );
}
