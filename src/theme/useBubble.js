import { useTheme } from '@mui/material/styles';

// Стиль «пузыря» сообщения по настройкам оформления (скругление, размер текста, цвета).
export default function useBubbleSx(mine) {
  const theme = useTheme();
  const { bubbleRadius: r, textSize } = theme.appearance;
  const tail = Math.max(2, Math.round(r / 4));
  const glass = theme.m3.glass;
  const glassSx = glass ? {
    backdropFilter: 'blur(18px) saturate(180%)', WebkitBackdropFilter: 'blur(18px) saturate(180%)',
    border: '0.5px solid', borderColor: mine ? 'rgba(255,255,255,0.28)' : glass.border,
    backgroundImage: mine ? 'linear-gradient(180deg, rgba(255,255,255,0.22), rgba(255,255,255,0) 62%)' : 'none',
    boxShadow: '0 1px 3px rgba(20,30,80,0.08)',
  } : {};
  if (theme.appearance.skin) {
    // Кастомное оформление: цвета из палитры, форму и рамку дорисовывает skins.css
    return { bgcolor: mine ? theme.m3.primary : theme.m3.bubbleIn, color: mine ? theme.m3.onPrimary : theme.m3.onSurface, borderRadius: `${Math.min(r, 22)}px`, fontSize: textSize, lineHeight: 1.5 };
  }
  if (theme.appearance.ant) {
    // Ant: чужие сообщения — просто текст с тонкой линией слева (как ответы в Claude), свои — мягкая карточка
    return {
      bgcolor: mine ? theme.m3.surface3 : 'transparent',
      color: theme.m3.onSurface,
      borderRadius: `${Math.min(r, 16)}px`,
      ...(mine ? {} : { borderLeft: '2px solid', borderColor: 'primary.main', borderRadius: '4px' }),
      fontSize: textSize,
      lineHeight: 1.5,
    };
  }
  return {
    ...glassSx,
    bgcolor: mine ? theme.m3.bubbleOut : theme.m3.bubbleIn,
    color: mine ? theme.m3.bubbleOutText : theme.m3.bubbleInText,
    borderTopLeftRadius: r,
    borderTopRightRadius: r,
    borderBottomRightRadius: mine ? tail : r,
    borderBottomLeftRadius: mine ? r : tail,
    fontSize: textSize,
    lineHeight: 1.35,
  };
}
