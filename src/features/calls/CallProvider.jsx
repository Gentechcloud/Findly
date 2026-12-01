import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { startRingtone, startRingback, stopRingtone } from './ringtone';
import CallScreen from './CallScreen';

const CallCtx = createContext(null);
export const useCall = () => useContext(CallCtx);

// Бесплатный STUN есть всегда. Для сетей, где прямое соединение невозможно, добавьте TURN (см. README → «Звонки»).
function iceServers() {
  const list = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
  const url = import.meta.env.VITE_TURN_URL;
  if (url) list.push({ urls: url.split(','), username: import.meta.env.VITE_TURN_USER, credential: import.meta.env.VITE_TURN_PASS });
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
    clearTimeout(timerRef.current);
    stopRingtone();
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
    const pc = new RTCPeerConnection({ iceServers: iceServers() });
    pc.onicecandidate = (e) => { if (e.candidate) signal(peerId, callId, 'ice', e.candidate.toJSON()); };
    pc.ontrack = (e) => update({ remote: e.streams[0] });
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') { stopRingtone(); update({ status: 'connected', startedAt: callRef.current?.startedAt || Date.now() }); }
      if (pc.connectionState === 'failed') finish('Не удалось соединиться. Возможно, нужен TURN-сервер.');
    };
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
      const pc = makePc(id, peer.id);
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      const err = await signal(peer.id, id, 'invite', { video, sdp: { type: offer.type, sdp: offer.sdp } });
      if (err) { cleanup(); callRef.current = null; setCall(null); setNotice('Не удалось позвонить'); return; }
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
      for (const cand of pendingIce.current) await pc.addIceCandidate(cand).catch(() => {});
      pendingIce.current = [];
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
    const c = callRef.current; const pc = pcRef.current; if (!c?.video || !pc) return;
    const next = c.facing === 'environment' ? 'user' : 'environment';
    try {
      const s = await getMedia(true, next);
      const track = s.getVideoTracks()[0];
      await pc.getSenders().find((x) => x.track?.kind === 'video')?.replaceTrack(track);
      localRef.current?.getVideoTracks().forEach((t) => { t.stop(); localRef.current.removeTrack(t); });
      localRef.current?.addTrack(track);
      s.getAudioTracks().forEach((t) => t.stop());
      update({ facing: next, local: new MediaStream(localRef.current.getTracks()) });
    } catch { setNotice('Не удалось переключить камеру'); }
  }, [update]);

  // Входящие сигналы
  useEffect(() => {
    if (!myId) return undefined;
    const handle = async (row) => {
      supabase.from('call_signals').delete().eq('id', row.id).then(() => {});
      const c = callRef.current;
      if (row.kind === 'invite') {
        const { data: ok } = await supabase.rpc('call_allowed', { p_other: row.from_user });
        if (ok !== true) return;
        if (callRef.current) { signal(row.from_user, row.call_id, 'busy'); return; }
        const { data: p } = await supabase.from('profiles').select('id, username, first_name, last_name, avatar_url').eq('id', row.from_user).maybeSingle();
        const peer = { id: row.from_user, username: p?.username, name: `${p?.first_name || ''} ${p?.last_name || ''}`.trim() || p?.username || 'Друг', avatar_url: p?.avatar_url };
        offerRef.current = row.payload.sdp;
        callRef.current = { id: row.call_id, peer, video: !!row.payload.video, dir: 'in', status: 'ringing', muted: false, loud: true, camOff: false, remote: null, local: null };
        setCall(callRef.current);
        startRingtone();
        timerRef.current = setTimeout(() => finish('Пропущенный звонок'), RING_TIMEOUT);
        return;
      }
      if (!c || c.id !== row.call_id) return;
      if (row.kind === 'answer' && c.dir === 'out' && pcRef.current) {
        stopRingtone(); clearTimeout(timerRef.current); update({ status: 'connecting' });
        await pcRef.current.setRemoteDescription(row.payload.sdp).catch(() => {});
        for (const cand of pendingIce.current) await pcRef.current.addIceCandidate(cand).catch(() => {});
        pendingIce.current = [];
      } else if (row.kind === 'ice') {
        if (pcRef.current?.remoteDescription) await pcRef.current.addIceCandidate(row.payload).catch(() => {});
        else pendingIce.current.push(row.payload);
      } else if (row.kind === 'hangup') finish(c.status === 'ringing' ? 'Пропущенный звонок' : 'Собеседник завершил звонок');
      else if (row.kind === 'decline') finish('Вызов отклонён');
      else if (row.kind === 'busy') finish('Занято');
    };
    const channel = supabase.channel(`calls-${myId}`).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'call_signals', filter: `to_user=eq.${myId}` }, (payload) => handle(payload.new)).subscribe();
    return () => { supabase.removeChannel(channel); };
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
