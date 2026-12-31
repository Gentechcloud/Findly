// Фильтры (CSS-фильтры холста) и наборы эмодзи для fEdit
export const FILTERS = [
  { id: 'none', label: 'Оригинал', css: '' },
  { id: 'bw', label: 'Ч/Б', css: 'grayscale(1) contrast(1.1)' },
  { id: 'sepia', label: 'Сепия', css: 'sepia(0.85)' },
  { id: 'warm', label: 'Тёплый', css: 'sepia(0.25) saturate(1.35) hue-rotate(-12deg) brightness(1.03)' },
  { id: 'cool', label: 'Холодный', css: 'saturate(1.1) hue-rotate(14deg) brightness(1.03)' },
  { id: 'vivid', label: 'Яркий', css: 'saturate(1.7) contrast(1.1)' },
  { id: 'contrast', label: 'Контраст', css: 'contrast(1.4)' },
  { id: 'fade', label: 'Выцветший', css: 'contrast(0.85) brightness(1.12) saturate(0.8)' },
  { id: 'vintage', label: 'Винтаж', css: 'sepia(0.4) contrast(0.92) brightness(1.06) saturate(1.2)' },
  { id: 'drama', label: 'Драма', css: 'contrast(1.45) saturate(0.8) brightness(0.9)' },
  { id: 'night', label: 'Ночь', css: 'brightness(0.8) contrast(1.2) hue-rotate(200deg) saturate(0.9)' },
];
export const filterCss = (id) => FILTERS.find((f) => f.id === id)?.css || '';
export const filtersSupported = () => typeof CanvasRenderingContext2D !== 'undefined' && 'filter' in CanvasRenderingContext2D.prototype;

export const EMOJI_PACKS = [
  { id: 'smile', label: '😀', title: 'Смайлы', items: '😀😁😂🤣😊😍😘😎🤩🥳😜🤪😴🤯😱😭😡🥶🥵🤔🙄😇🤗🤫😈'.match(/./gu) },
  { id: 'love', label: '❤️', title: 'Любовь', items: '❤️🧡💛💚💙💜🖤🤍💖💕💞💘💝💗💓😻🌹💐💋🥰😍🫶💌💑'.match(/\p{Extended_Pictographic}\uFE0F?/gu) },
  { id: 'hands', label: '👍', title: 'Жесты', items: '👍👎👏🙌🙏🤝💪✌️🤞👌🤟🤘👋🖐️✋👊✊🫡🫰🫵👀🧠🫶🕺💃'.match(/\p{Extended_Pictographic}\uFE0F?/gu) },
  { id: 'nature', label: '🌴', title: 'Природа и еда', items: '🌴🌸🌻🍀🌈☀️🌙⭐🔥💧❄️🍕🍔🍟🍦🍩🍓🍉🍺☕🎂🍿🥑🐶🐱🦊'.match(/\p{Extended_Pictographic}\uFE0F?/gu) },
  { id: 'fun', label: '🎉', title: 'Праздник и символы', items: '🎉🎊🎁🎈🏆🥇🎵🎮⚽🚀✨💯✅❌⚡💥💫🔔📍💎👑🎯🔮🪩'.match(/\p{Extended_Pictographic}\uFE0F?/gu) },
];
