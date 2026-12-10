import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { startRingtone, startRingback, stopRingtone } from './ringtone';
import CallScreen from './CallScreen';

const CallCtx = createContext(null);
export const useCall = () => useContext(CallCtx);

// Бесплатный STUN есть всегда. Для сетей, где прямое соединение невозможно, добавьте TURN (см. README → «Звонки»).
function iceServers() {
  const list = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun2.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
  const url = import.meta.env.VITE_TURN_URL;
  if (url) list.push({ urls: url.split(','), username: import.meta.env.VITE_TURN_USER, credential: import.meta.env.VITE_TURN_PASS });
  else {
    // Запасной бесплатный TURN (Open Relay): выручает, когда прямое соединение невозможно (мобильный интернет, строгий Wi-Fi).
    // Для надёжности задайте свой TURN через VITE_TURN_URL.
    list.push({ urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443', 'turn:openrelay.metered.ca:443?transport=tcp'], username: 'openrelayproject', credential: 'openrelayproject' });
  }
  return list;
}

const RING_TIMEOUT = 45000;

// Звонки только друзьям: голосовые и видео. Сигнализация идёт через таблицу call_signals (RLS подтверждает отправителя и дружбу).
export function CallProvider({ myId, children }) {
  const [call, setCall] = useState(null); // { id, peer:{id,name,username,avatar_url}, video, dir:'out'|'in', status, muted, loud, camOff, remote:MediaStream|null, local:MediaStream|null, startedAt }
  const callRef = useRef(null);
  const pcRef = useRef(null);
  const localRef = useRef(null);
  const pendingIce = useRef([]);
  const offerRef = useRef(null);
  const earlyIce = useRef(new Map()); // ICE-кандидаты, пришедшие раньше самого звонка: call_id → [candidate]
  const seenSignals = useRef(new Set());
  const iceGate = useRef(null);        // у звонящего кандидаты ждут, пока «приглашение» не будет отправлено
  const queueRef = useRef(Promise.resolve());
  const connTimer = useRef(null);
  const flipBusy = useRef(false);
  const timerRef = useRef(null);
  const [notice, setNotice] = useState('');

  const update = useCallback((patch) => {
    callRef.current = callRef.current ? { ...callRef.current, ...patch } : null;
    setCall(callRef.current);
  }, []);

  const signal = useCallback(async (to, callId, kind, payload = {}) => {
    const { error } = await supabase.from('call_signals').insert({ call_id: callId, from_user: myId, to_user: to, kind, payload });
    return error;
  }, [myId]);

  const cleanup = useCallback(() => {
    clearTimeout(timerRef.current); clearTimeout(connTimer.current);
    stopRingtone();
    iceGate.current = null;
    pcRef.current?.close(); pcRef.current = null;
    localRef.current?.getTracks().forEach((t) => t.stop()); localRef.current = null;
    pendingIce.current = []; offerRef.current = null;
  }, []);

  const finish = useCallback((reason) => {
    cleanup();
    if (callRef.current) { callRef.current = { ...callRef.current, status: 'ended', reason, remote: null, local: null }; setCall(callRef.current); }
    setTimeout(() => { callRef.current = null; setCall(null); }, 1600);
  }, [cleanup]);

  async function getMedia(video, facing = 'user') {
    return navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
      video: video ? { facingMode: { ideal: facing }, width: { ideal: 960 }, height: { ideal: 540 } } : false,
    });
  }

  function makePc(callId, peerId) {
    const pc = new RTCPeerConnection({ iceServers: iceServers(), iceCandidatePoolSize: 4 });
    pc.onicecandidate = (e) => {
      if (!e.candidate) return;
      const cand = e.candidate.toJSON();
      // Пока приглашение не ушло, кандидаты копим — иначе они обгоняют его и собеседник их теряет
      if (iceGate.current) iceGate.current.push(cand); else signal(peerId, callId, 'ice', cand);
    };
    pc.ontrack = (e) => update({ remote: e.streams[0] || new MediaStream([e.track]) });
    const markConnected = () => { clearTimeout(connTimer.current); stopRingtone(); update({ status: 'connected', startedAt: callRef.current?.startedAt || Date.now() }); };
    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') markConnected();
      if (pc.iceConnectionState === 'failed') {
        // Одна попытка перезапуска ICE, потом сдаёмся
        if (!pc._restarted && callRef.current?.dir === 'out') { pc._restarted = true; pc.restartIce?.(); }
        else finish('Не удалось соединиться. Проверьте интернет или добавьте TURN-сервер.');
      }
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') markConnected();
      if (pc.connectionState === 'failed') finish('Не удалось соединиться. Проверьте интернет или добавьте TURN-сервер.');
    };
    // Если за 25 секунд «соединение…» так и не наступило — завершаем с понятным сообщением
    clearTimeout(connTimer.current);
    connTimer.current = setTimeout(() => {
      const st = callRef.current?.status;
      if (st === 'connecting') finish('Не удалось соединиться. Проверьте интернет или добавьте TURN-сервер.');
    }, 25000);
    pcRef.current = pc;
    return pc;
  }

  const micError = (e) => (e?.name === 'NotAllowedError' ? 'Нет доступа к микрофону или камере' : 'Не удалось включить микрофон или камеру');

  // Позвонить другу
  const startCall = useCallback(async (peer, video = false) => {
    if (callRef.current) return;
    const { data: ok } = await supabase.rpc('call_allowed', { p_other: peer.id });
    if (ok !== true) { setNotice('Звонки доступны только друзьям'); return; }
    const id = crypto.randomUUID();
    callRef.current = { id, peer, video, dir: 'out', status: 'calling', muted: false, loud: true, camOff: false, remote: null, local: null };
    setCall(callRef.current);
    try {
      const stream = await getMedia(video);
      localRef.current = stream; update({ local: stream });
      iceGate.current = [];
      const pc = makePc(id, peer.id);
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      clearTimeout(connTimer.current); // таймер соединения запустится после ответа
      const err = await signal(peer.id, id, 'invite', { video, sdp: { type: offer.type, sdp: offer.sdp } });
      if (err) { cleanup(); callRef.current = null; setCall(null); setNotice('Не удалось позвонить'); return; }
      const queued = iceGate.current || []; iceGate.current = null;
      for (const cand of queued) await signal(peer.id, id, 'ice', cand);
      startRingback();
      timerRef.current = setTimeout(() => { signal(peer.id, id, 'hangup'); finish('Не отвечает'); }, RING_TIMEOUT);
    } catch (e) {
      cleanup(); callRef.current = null; setCall(null); setNotice(micError(e));
    }
  }, [signal, cleanup, finish, update]);

  // Принять входящий
  const accept = useCallback(async () => {
    const c = callRef.current;
    if (!c || c.dir !== 'in' || !offerRef.current) return;
    stopRingtone(); clearTimeout(timerRef.current);
    update({ status: 'connecting' });
    try {
      const stream = await getMedia(c.video);
      localRef.current = stream; update({ local: stream });
      const pc = makePc(c.id, c.peer.id);
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      await pc.setRemoteDescription(offerRef.current);
      for (const cand of [...pendingIce.current, ...(earlyIce.current.get(c.id) || [])]) await pc.addIceCandidate(cand).catch(() => {});
      pendingIce.current = []; earlyIce.current.delete(c.id);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await signal(c.peer.id, c.id, 'answer', { sdp: { type: answer.type, sdp: answer.sdp } });
    } catch (e) {
      signal(c.peer.id, c.id, 'decline'); finish(micError(e));
    }
  }, [signal, finish, update]);

  const decline = useCallback(() => {
    const c = callRef.current;
    if (!c) return;
    signal(c.peer.id, c.id, 'decline');
    cleanup(); callRef.current = null; setCall(null);
  }, [signal, cleanup]);

  const hangup = useCallback(() => {
    const c = callRef.current;
    if (!c) return;
    signal(c.peer.id, c.id, 'hangup');
    finish('Звонок завершён');
  }, [signal, finish]);

  // Управление во время звонка
  const toggleMute = useCallback(() => {
    const c = callRef.current; if (!c) return;
    localRef.current?.getAudioTracks().forEach((t) => { t.enabled = c.muted; });
    update({ muted: !c.muted });
  }, [update]);
  const toggleLoud = useCallback(() => update({ loud: !callRef.current.loud }), [update]);
  const toggleCam = useCallback(() => {
    const c = callRef.current; if (!c) return;
    localRef.current?.getVideoTracks().forEach((t) => { t.enabled = c.camOff; });
    update({ camOff: !c.camOff });
  }, [update]);
  const flipCam = useCallback(async () => {
    const c = callRef.current; const pc = pcRef.current; if (!c?.video || !pc || flipBusy.current) return;
    flipBusy.current = true;
    const next = c.facing === 'environment' ? 'user' : 'environment';
    const sender = pc.getSenders().find((x) => x.track?.kind === 'video');
    // Сначала освобождаем текущую камеру (на Android две сразу не открываются), потом берём другую
    localRef.current?.getVideoTracks().forEach((t) => { t.stop(); localRef.current.removeTrack(t); });
    try {
      let s;
      try { s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { exact: next }, width: { ideal: 960 }, height: { ideal: 540 } }, audio: false }); }
      catch { s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: next } }, audio: false }); }
      const track = s.getVideoTracks()[0];
      track.enabled = !c.camOff;
      await sender?.replaceTrack(track);
      localRef.current?.addTrack(track);
      update({ facing: next, local: new MediaStream(localRef.current.getTracks()) });
    } catch {
      // Вернём прежнюю камеру, чтобы собеседник не остался без картинки
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: c.facing || 'user' } }, audio: false });
        const track = s.getVideoTracks()[0];
        await sender?.replaceTrack(track); localRef.current?.addTrack(track);
        update({ local: new MediaStream(localRef.current.getTracks()) });
      } catch { /* камеры нет */ }
      setNotice('Не удалось переключить камеру');
    }
    flipBusy.current = false;
  }, [update]);

  // Входящие сигналы. Обрабатываем строго по очереди, повторы отбрасываем, а ICE-кандидаты,
  // пришедшие раньше приглашения, запоминаем — раньше они терялись, и звонок «иногда» не соединялся.
  useEffect(() => {
    if (!myId) return undefined;
    const handle = async (row) => {
      if (seenSignals.current.has(row.id)) return;
      seenSignals.current.add(row.id);
      if (seenSignals.current.size > 500) seenSignals.current = new Set([...seenSignals.current].slice(-200));
      supabase.from('call_signals').delete().eq('id', row.id).then(() => {});
      if (row.kind === 'invite') {
        if (callRef.current?.id === row.call_id) return;
        const { data: ok } = await supabase.rpc('call_allowed', { p_other: row.from_user });
        if (ok !== true) return;
        if (callRef.current) { signal(row.from_user, row.call_id, 'busy'); return; }
        const { data: p } = await supabase.from('profiles').select('id, username, first_name, last_name, avatar_url').eq('id', row.from_user).maybeSingle();
        const peer = { id: row.from_user, username: p?.username, name: `${p?.first_name || ''} ${p?.last_name || ''}`.trim() || p?.username || 'Друг', avatar_url: p?.avatar_url };
        offerRef.current = row.payload.sdp;
        pendingIce.current = [];
        callRef.current = { id: row.call_id, peer, video: !!row.payload.video, dir: 'in', status: 'ringing', muted: false, loud: true, camOff: false, remote: null, local: null };
        setCall(callRef.current);
        startRingtone();
        timerRef.current = setTimeout(() => finish('Пропущенный звонок'), RING_TIMEOUT);
        return;
      }
      const c = callRef.current;
      if (row.kind === 'ice' && (!c || c.id !== row.call_id)) {
        const list = earlyIce.current.get(row.call_id) || [];
        list.push(row.payload); earlyIce.current.set(row.call_id, list);
        return;
      }
      if (!c || c.id !== row.call_id) return;
      if (row.kind === 'answer' && c.dir === 'out' && pcRef.current) {
        stopRingtone(); clearTimeout(timerRef.current); update({ status: 'connecting' });
        clearTimeout(connTimer.current);
        connTimer.current = setTimeout(() => { if (callRef.current?.status === 'connecting') finish('Не удалось соединиться. Проверьте интернет или добавьте TURN-сервер.'); }, 25000);
        await pcRef.current.setRemoteDescription(row.payload.sdp).catch(() => {});
        for (const cand of [...pendingIce.current, ...(earlyIce.current.get(c.id) || [])]) await pcRef.current.addIceCandidate(cand).catch(() => {});
        pendingIce.current = []; earlyIce.current.delete(c.id);
      } else if (row.kind === 'ice') {
        if (pcRef.current?.remoteDescription) await pcRef.current.addIceCandidate(row.payload).catch(() => {});
        else pendingIce.current.push(row.payload);
      } else if (row.kind === 'hangup') finish(c.status === 'ringing' ? 'Пропущенный звонок' : 'Собеседник завершил звонок');
      else if (row.kind === 'decline') finish('Вызов отклонён');
      else if (row.kind === 'busy') finish('Занято');
    };
    const enqueue = (row) => { queueRef.current = queueRef.current.then(() => handle(row)).catch(() => {}); };

    // Подстраховка: если «живое» уведомление потерялось, забираем сигналы запросом
    const poll = async () => {
      const { data } = await supabase.from('call_signals').select('*').eq('to_user', myId).order('created_at', { ascending: true });
      (data || []).forEach(enqueue);
    };
    const channel = supabase.channel(`calls-${myId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'call_signals', filter: `to_user=eq.${myId}` }, (payload) => enqueue(payload.new))
      .subscribe((status) => { if (status === 'SUBSCRIBED') poll(); });
    const onVisible = () => { if (document.visibilityState === 'visible') poll(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', poll);
    let stopped = false; let timer;
    const loop = () => { timer = setTimeout(async () => { if (document.visibilityState === 'visible') await poll(); if (!stopped) loop(); }, callRef.current ? 1500 : 5000); };
    loop();
    return () => { stopped = true; clearTimeout(timer); document.removeEventListener('visibilitychange', onVisible); window.removeEventListener('online', poll); supabase.removeChannel(channel); };
  }, [myId, signal, finish, update]);

  useEffect(() => () => cleanup(), [cleanup]);
  useEffect(() => { if (!notice) return undefined; const t = setTimeout(() => setNotice(''), 4000); return () => clearTimeout(t); }, [notice]);

  const value = useMemo(() => ({ call, startCall, notice, busy: !!call }), [call, startCall, notice]);
  return (
    <CallCtx.Provider value={value}>
      {children}
      <CallScreen call={call} onAccept={accept} onDecline={decline} onHangup={hangup} onMute={toggleMute} onLoud={toggleLoud} onCam={toggleCam} onFlip={flipCam} notice={notice} onNoticeClose={() => setNotice('')} />
    </CallCtx.Provider>
  );
}
