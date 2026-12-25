import { Box, Typography } from '@mui/material';
import { ratingInfo } from '../../lib/format';
import Stack from './Stack';
import { Epaulette, rankFor } from './RankIcon';

// Рейтинг и звание: больше нуля — зелёный, меньше нуля — красный. Звание рисуется погонами.
export default function RatingChip({ rating, customColor, large = false }) {
  const info = ratingInfo(rating);
  const rank = rankFor(rating);
  return (
    <Stack
      direction="row" alignItems="center" spacing={1} data-testid="rating-chip"
      sx={{ px: 1.25, py: 0.5, borderRadius: 999, border: '1px solid', borderColor: info.color, display: 'inline-flex', bgcolor: 'background.paper' }}
    >
      <Epaulette rank={rank} width={large ? 78 : 58} customColor={customColor} />
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontSize: 14, fontWeight: 700, color: info.color, lineHeight: 1.15 }}>{info.text}</Typography>
        <Typography sx={{ fontSize: 12, color: 'text.secondary', lineHeight: 1.15 }}>{rank.title}</Typography>
      </Box>
    </Stack>
  );
}
