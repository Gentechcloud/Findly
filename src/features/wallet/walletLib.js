import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';

export const SAULT = 'Sault';
export const CARD_COLORS = ['#4355B9', '#7C3AED', '#0EA5A4', '#16A34A', '#F59E0B', '#EF4444', '#EC4899', '#111827'];

export const formatSault = (n) => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(Number(n) || 0);

// Ввод номера карты: только цифры, формат xxxx-xxxx
export function maskCard(v) {
  const d = String(v || '').replace(/\D/g, '').slice(0, 8);
  return d.length > 4 ? `${d.slice(0, 4)}-${d.slice(4)}` : d;
}
export const isCardComplete = (v) => /^\d{4}-\d{4}$/.test(v || '');

// Светлый текст на тёмной карте и наоборот
export function textOn(hex) {
  const n = parseInt((hex || '#000000').slice(1), 16);
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.62 ? '#111111' : '#FFFFFF';
}

export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v) => Math.max(0, Math.min(255, v + amt));
  return `rgb(${c((n >> 16) & 255)}, ${c((n >> 8) & 255)}, ${c(n & 255)})`;
}

export function useWallet(enabled = true) {
  const [wallet, setWallet] = useState(undefined); // undefined — грузим, null — кошелька нет
  const reload = useCallback(async () => {
    const { data } = await supabase.from('wallets').select('card_number, color, balance, card_name, frac').maybeSingle();
    setWallet(data || null);
  }, []);
  useEffect(() => { if (enabled) reload(); }, [enabled, reload]);
  return { wallet, reload };
}

export const TX_LABELS = {
  transfer: 'Перевод', invoice: 'Счёт', shop_buy: 'Магазин', market_buy: 'Покупка на рынке', market_sale: 'Продажа на рынке',
  trade: 'Обмен', treasury_payout: 'Выплата из казны', admin_grant: 'Начисление от администрации', admin_debit: 'Списание администрацией',
};
