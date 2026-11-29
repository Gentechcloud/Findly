import { useEffect, useRef, useState } from 'react';
import { Box } from '@mui/material';
import StickerThumb from './StickerThumb';
import StickerPackDialog from './StickerPackDialog';
import { playStickerSound } from './stickerLib';

// Стикер в чате. Звук играет один раз при появлении нового; три быстрых тапа — повтор; один тап — открыть набор.
export default function StickerMessage({ message }) {
  const [packOpen, setPackOpen] = useState(false);
  const taps = useRef({ n: 0, timer: null });
  const sound = message.sticker_sound_url;

  useEffect(() => {
    const fresh = Date.now() - new Date(message.created_at).getTime() < 20000;
    if (fresh && sound) playStickerSound({ id: message.id, url: sound, start: message.sticker_sound_start || 0 });
  }, [message.id]); // eslint-disable-line react-hooks/exhaustive-deps

  function onTap(e) {
    e.stopPropagation();
    const t = taps.current;
    t.n += 1;
    clearTimeout(t.timer);
    if (t.n >= 3) {
      t.n = 0;
      if (sound) playStickerSound({ id: message.id, url: sound, start: message.sticker_sound_start || 0, force: true });
      return;
    }
    t.timer = setTimeout(() => {
      const single = t.n === 1;
      t.n = 0;
      if (single && message.sticker_id) setPackOpen(true);
    }, 420);
  }

  return (
    <>
      <Box onClick={onTap} role="img" aria-label="Стикер" sx={{ cursor: 'pointer', WebkitTapHighlightColor: 'transparent' }}>
        <StickerThumb url={message.attachment_url} size={170} />
      </Box>
      {packOpen && <StickerPackDialog open onClose={() => setPackOpen(false)} packId={undefined} code={undefined} stickerId={message.sticker_id} />}
    </>
  );
}
