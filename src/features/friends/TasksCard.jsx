import { useCallback, useEffect, useState } from 'react';
import { Box, Typography, Button, LinearProgress, Chip } from '@mui/material';
import AutoAwesomeRoundedIcon from '@mui/icons-material/AutoAwesomeRounded';
import { supabase } from '../../lib/supabaseClient';
import { formatSault } from '../wallet/walletLib';

// Письмо «Задания дня»: 3 задания на сутки и награда Soult; ниже — время активности
export default function TasksCard({ onClaimed }) {
  const [tasks, setTasks] = useState(null);
  const [act, setAct] = useState(null);
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    const [t, a] = await Promise.all([supabase.rpc('my_daily_tasks'), supabase.rpc('activity_heartbeat', { p_seconds: 0 })]);
    setTasks(Array.isArray(t.data) ? t.data : []);
    const row = Array.isArray(a.data) ? a.data[0] : a.data;
    setAct(row || null);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function claim(id) {
    setErr('');
    const { error } = await supabase.rpc('claim_task', { p_task: id });
    if (error) { setErr(error.message); return; }
    await load(); onClaimed?.();
  }
  if (!tasks) return null;
  const mins = Math.min(30, Math.floor((act?.seconds || 0) / 60));
  return (
    <Box data-testid="tasks-card" sx={{ p: 1.5, borderRadius: '14px', border: '1px solid', borderColor: 'divider', bgcolor: (t) => t.m3?.surface1 || 'action.hover', mb: 1.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 1 }}>
        <AutoAwesomeRoundedIcon fontSize="small" sx={{ color: 'warning.main' }} />
        <Typography sx={{ fontWeight: 700, fontSize: 15 }}>Задания дня</Typography>
      </Box>
      {tasks.map((t) => (
        <Box key={t.task_id} sx={{ mb: 1 }} data-testid="task-row">
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Typography sx={{ flex: 1, fontSize: 13.5 }}>{t.title}</Typography>
            <Chip size="small" label={`+${String(t.reward).replace('.', ',')}`} />
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 0.25 }}>
            <LinearProgress variant="determinate" value={(t.progress / t.target) * 100} sx={{ flex: 1, height: 6, borderRadius: 3 }} />
            <Typography sx={{ fontSize: 12, color: 'text.secondary', minWidth: 36, textAlign: 'right' }}>{t.progress}/{t.target}</Typography>
            <Button size="small" variant="contained" disabled={t.claimed || t.progress < t.target} onClick={() => claim(t.task_id)} data-testid="task-claim">{t.claimed ? 'Получено' : 'Забрать'}</Button>
          </Box>
        </Box>
      ))}
      {err && <Typography sx={{ fontSize: 12, color: 'error.main' }}>{err}</Typography>}
      <Typography sx={{ fontSize: 12.5, color: 'text.secondary', mt: 0.5 }} data-testid="activity-line">
        Активность сегодня: {mins} из 30 мин{act?.paid ? ' — награда получена' : act?.reward > 0 ? ` · награда за 30 мин: ${formatSault(act.reward)} Soult` : ' · звание даёт ежедневную награду за активность'}
      </Typography>
    </Box>
  );
}
