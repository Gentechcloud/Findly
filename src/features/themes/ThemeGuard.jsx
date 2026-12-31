import { useEffect } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { useAppearance } from '../../theme/ThemeProvider';

// Тема-предмет работает, пока предмет у вас: продали или выставили на продажу — оформление возвращается к обычному.
// Проверка при запуске и раз в 5 минут; пробная примерка не проверяется.
export default function ThemeGuard() {
  const a = useAppearance();
  const key = a.customTheme?.itemId || '';
  const trial = !!a.customTheme?.trialUntil;
  useEffect(() => {
    if (!a.customTheme || trial) return undefined;
    let dead = false;
    const check = async () => {
      const { data, error } = await supabase.rpc('my_theme_items');
      if (dead || error || !Array.isArray(data)) return; // нет связи — не трогаем
      if (!data.some((r) => r.item_id === a.customTheme.itemId)) a.setCustomTheme(null);
    };
    check();
    const t = setInterval(check, 5 * 60 * 1000);
    return () => { dead = true; clearInterval(t); };
  }, [key, trial]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
