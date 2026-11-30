import { Box } from '@mui/material';

export const RARITIES = [
  { id: 'rare', label: 'Rare', color: '#3B82F6' },
  { id: 'epic', label: 'Epic', color: '#A855F7' },
  { id: 'legendary', label: 'Legendary', color: '#F59E0B' },
];
export const rarityOf = (id) => RARITIES.find((r) => r.id === id) || RARITIES[0];

export function RarityChip({ rarity }) {
  const r = rarityOf(rarity);
  return (
    <Box component="span" sx={{ px: 1, py: 0.25, borderRadius: 999, fontSize: 11, fontWeight: 700, letterSpacing: 0.4, textTransform: 'uppercase', color: r.color, border: '1px solid', borderColor: r.color, bgcolor: `${r.color}1A`, whiteSpace: 'nowrap' }}>
      {r.label}
    </Box>
  );
}
