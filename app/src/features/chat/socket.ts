/**
 * Koneksi realtime chat (2.5.2) — satu WebSocket per app (WebSocket bawaan RN / browser,
 * tanpa modul native). Tersambung saat login & app di depan; putus saat ke latar belakang
 * (push yang mengambil alih). Kejadian: { t: 'msg' | 'del' | 'pin' | 'read', roomId, ... }.
 */
import { AppState } from 'react-native';
import { useAuthStore } from '@/stores/auth.store';
import { chatWsUrl } from '@/api/chat';

type Ev = { t: string; roomId?: string; [k: string]: unknown };
const listeners = new Set<(e: Ev) => void>();
let ws: WebSocket | null = null;
let openRoom: string | null = null;
let retry = 1000;
let timer: ReturnType<typeof setTimeout> | null = null;
let ping: ReturnType<typeof setInterval> | null = null;
let wanted = false;
let started = false;

function send(obj: unknown) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
}

function connect() {
  const { accessToken, isAuthenticated, isGuest } = useAuthStore.getState();
  if (!wanted || !accessToken || !isAuthenticated || isGuest) return;
  if (ws && (ws.readyState === 0 || ws.readyState === 1)) return;
  try {
    ws = new WebSocket(chatWsUrl(accessToken));
  } catch {
    schedule();
    return;
  }
  ws.onopen = () => {
    retry = 1000;
    if (openRoom) send({ t: 'open', roomId: openRoom });
    listeners.forEach((l) => l({ t: 'connected' }));
  };
  ws.onmessage = (e) => {
    try {
      const ev = JSON.parse(String(e.data)) as Ev;
      listeners.forEach((l) => l(ev));
    } catch {
      /* */
    }
  };
  ws.onclose = () => {
    ws = null;
    schedule();
  };
  ws.onerror = () => {
    /* onclose menyusul */
  };
}

function schedule() {
  if (!wanted || timer) return;
  timer = setTimeout(() => {
    timer = null;
    connect();
  }, retry);
  retry = Math.min(retry * 2, 30_000);
}

function stop() {
  if (timer) clearTimeout(timer);
  timer = null;
  try {
    ws?.close();
  } catch {
    /* */
  }
  ws = null;
}

/** Chat aktif di server (dari /unread). Disimpan di modul, bukan di closure pendengar. */
let chatOn = false;

/** Dipanggil dari ChatHost tiap kali status aktif chat berubah — mengikuti login & app di depan. */
export function startChatSocket(enabled: boolean) {
  chatOn = enabled;
  wanted = chatOn && AppState.currentState === 'active';
  if (wanted) connect();
  else stop();
  if (started) return;
  started = true;
  AppState.addEventListener('change', (s) => {
    // Baca chatOn terkini (dulu memakai nilai saat pertama dipanggil → setelah app ke
    // latar belakang sekali, realtime tidak pernah tersambung lagi).
    wanted = s === 'active' && chatOn;
    if (wanted) {
      retry = 1000;
      connect();
    } else stop();
  });
  useAuthStore.subscribe((st, prev) => {
    if (st.accessToken !== prev.accessToken) {
      stop();
      if (st.accessToken) {
        retry = 1000;
        connect();
      }
    }
  });
  ping = setInterval(() => send({ t: 'ping' }), 25_000);
  void ping;
}

/** Ruang yang sedang dibuka (server tidak mengirim push untuk ruang ini). */
export function setOpenRoom(roomId: string | null) {
  openRoom = roomId;
  send(roomId ? { t: 'open', roomId } : { t: 'close' });
}

export function onChatEvent(fn: (e: Ev) => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
