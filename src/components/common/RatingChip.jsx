import { Box, Typography } from '@mui/material';
import { ratingInfo } from '../../lib/format';
import Stack from './Stack';
import RankIcon, { rankFor } from './RankIcon';

// Рейтинг и звание: больше нуля — зелёный, меньше нуля — красный
export default function RatingChip({ rating }) {
  const info = ratingInfo(rating);
  const rank = rankFor(rating);
  return (
    <Stack
      direction="row" alignItems="center" spacing={0.75} data-testid="rating-chip"
      sx={{ px: 1.25, py: 0.4, borderRadius: 999, border: '1px solid', borderColor: info.color, display: 'inline-flex' }}
    >
      <RankIcon rank={rank} size={26} />
      <Typography sx={{ fontSize: 14, fontWeight: 700, color: info.color }}>{info.text}</Typography>
      <Box sx={{ width: 3, height: 3, borderRadius: '50%', bgcolor: 'text.secondary', opacity: 0.6 }} />
      <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{rank.title}</Typography>
    </Stack>
  );
}
