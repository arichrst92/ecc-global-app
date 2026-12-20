/**
 * Chat (2.5.2) — /admin/me/chat. Waktu dari server = ISO UTC; tampilan memakai
 * zona waktu HP pembaca (toLocale…), jadi ruang lintas cabang (WIB/WITA/…) tetap benar.
 */
import { Platform } from 'react-native';
import { api } from './client';
import { env } from '@/config/env';

const B = '/admin/me/chat';

export type ChatJenis = 'HOMECELL' | 'PELAYANAN' | 'PELAYANAN_GLOBAL' | 'GROUP' | 'ADMIN' | 'KELUARGA' | 'DM' | 'KONSELING' | 'DOA' | 'KABAR' | 'TANYA_PIC' | 'FEEDBACK';
export type ChatConfig = { enabled: boolean; maxImageMb: number; maxVoiceMb: number; maxFileMb?: number; unread: number };
export type ChatRoomRow = {
  id: string;
  jenis: ChatJenis;
  title: string;
  ruang: boolean;
  lastMessage: { preview: string; senderName: string | null; at: string } | null;
  unread: number;
  mention: boolean;
  muted: boolean;
  ditutup: boolean;
  viaPortal: boolean;
  lastAt: string;
  /** Foto lawan chat (percakapan pribadi dengan 1 pihak, tidak anonim) — server 2026-12. */
  avatar?: { nama: string; fotoUrl: string | null } | null;
  /** Boleh "Hapus chat" (percakapan pribadi saya). */
  bisaHapus?: boolean;
};
export type ChatMessage = {
  id: string;
  roomId: string;
  jenis: 'TEKS' | 'GAMBAR' | 'VOICE' | 'FILE' | 'SISTEM';
  isi: string | null;
  deleted: boolean;
  self: boolean;
  viaPortal: boolean;
  sender: { id: string | null; nama: string; fotoUrl: string | null; cabang: string | null; peran: string | null; anonim: boolean } | null;
  /** `nama` = nama asli dokumen (jenis FILE, 2.5.2). */
  file: { url: string; thumbUrl: string | null; nama?: string | null; mime: string | null; size: number | null; durasi: number | null; width: number | null; height: number | null } | null;
  mentions: string[];
  replyTo: { id: string; nama: string; cuplikan: string } | null;
  pinned: boolean;
  /** Diubah pengirim (ISO UTC) → "diedit <jam>". */
  editedAt?: string | null;
  createdAt: string;
  /** Hanya di HP: pesan yang sedang dikirim. */
  pending?: boolean;
};
export type ChatRoomDetail = {
  id: string;
  jenis: ChatJenis;
  title: string;
  ruang: boolean;
  jumlahAnggota: number;
  moderator: string[];
  pihakLain: { id: string | null; nama: string; fotoUrl: string | null }[];
  pinned: ChatMessage[];
  saya: { peran: string; anonim: boolean; mutedUntil: string | null; moderator: boolean };
  bisaKirim: boolean;
  ditutup: boolean;
  lainDibacaAt: string | null;
  viaPortal: boolean;
};
export type ChatMember = { id: string; nama: string; fotoUrl: string | null; peran: string; cabang: string | null };

export const getChatConfig = () => api.get<ChatConfig>(`${B}/config`);
export const getChatUnread = () => api.get<{ enabled: boolean; unread: number }>(`${B}/unread`);
export const listChatRooms = (scope: 'semua' | 'ruang' | 'pribadi') => api.get<ChatRoomRow[]>(`${B}/rooms?scope=${scope}`);
export const getRoomFor = (jenis: ChatJenis, refId: string, cabangId?: string | null) =>
  api.get<{ roomId: string }>(`${B}/room-for?jenis=${jenis}&refId=${refId}${cabangId ? `&cabangId=${cabangId}` : ''}`);
export const getChatRoom = (id: string) => api.get<ChatRoomDetail>(`${B}/rooms/${id}`);
export const getChatMembers = (id: string, q: string) => api.get<ChatMember[]>(`${B}/rooms/${id}/members?q=${encodeURIComponent(q)}`);
export const getChatMessages = (id: string, before?: string | null) =>
  api.get<ChatMessage[]>(`${B}/rooms/${id}/messages?limit=40${before ? `&before=${encodeURIComponent(before)}` : ''}`, { withMeta: true }) as unknown as Promise<{
    data: ChatMessage[];
    meta: { hasMore: boolean };
  }>;
export const sendChatText = (id: string, body: { isi: string; replyToId?: string | null; mentions?: string[] }) => api.post<ChatMessage>(`${B}/rooms/${id}/messages`, body);
export function sendChatFile(id: string, jenis: 'GAMBAR' | 'VOICE' | 'FILE', file: { uri: string; name: string; type: string; blob?: Blob }, extra?: { isi?: string; replyToId?: string | null }) {
  const fd = new FormData();
  fd.append('jenis', jenis);
  if (extra?.isi) fd.append('isi', extra.isi);
  if (extra?.replyToId) fd.append('replyToId', extra.replyToId);
  if (file.blob) fd.append('file', file.blob, file.name);
  else fd.append('file', { uri: file.uri, name: file.name, type: file.type } as unknown as Blob);
  return api.upload<ChatMessage>(`${B}/rooms/${id}/files`, fd);
}
export const markChatRead = (id: string) => api.post<unknown>(`${B}/rooms/${id}/read`);
export const muteChat = (id: string, sampai: '8j' | '1m' | 'selalu' | null) => api.post<{ mutedUntil: string | null }>(`${B}/rooms/${id}/mute`, { sampai });
/** Hapus chat untuk diri sendiri (percakapan pribadi) — muncul lagi bila ada pesan baru. */
export const clearChat = (id: string) => api.post<{ ok: boolean }>(`${B}/rooms/${id}/clear`);
export const pinChat = (msgId: string, pin: boolean) => api.post<unknown>(`${B}/messages/${msgId}/${pin ? 'pin' : 'unpin'}`);
export const editChat = (msgId: string, isi: string) => api.patch<ChatMessage>(`${B}/messages/${msgId}`, { isi });
export const deleteChat = (msgId: string) => api.delete<unknown>(`${B}/messages/${msgId}`);
export const reportChat = (msgId: string, alasan: 'TIDAK_PANTAS' | 'SPAM' | 'BAHAYA' | 'LAINNYA') => api.post<unknown>(`${B}/messages/${msgId}/report`, { alasan });

// ---------------------------------------------------------------- chat keluarga (2.5.2)
export type KeluargaKandidat = { id: string; nama: string; fotoUrl: string | null; relasi: string; bisa: boolean; alasan: string | null; anak: boolean; sudahAnggota: boolean };
export type KeluargaRuang = {
  id: string;
  nama: string;
  moderator: boolean;
  anggota: { id: string; nama: string; fotoUrl: string | null; relasi: string | null; moderator: boolean; saya: boolean }[];
};
const K = `${B}/keluarga`;
export const getKeluargaKandidat = (roomId?: string) => api.get<KeluargaKandidat[]>(`${K}/kandidat${roomId ? `?roomId=${roomId}` : ''}`);
export const createKeluargaChat = (nama: string, anggotaIds: string[]) => api.post<{ roomId: string }>(K, { nama, anggotaIds });
export const getKeluargaRuang = (id: string) => api.get<KeluargaRuang>(`${K}/${id}`);
export const renameKeluargaChat = (id: string, nama: string) => api.patch<unknown>(`${K}/${id}`, { nama });
export const addKeluargaAnggota = (id: string, anggotaIds: string[]) => api.post<{ ditambahkan: number }>(`${K}/${id}/anggota`, { anggotaIds });
export const removeKeluargaAnggota = (id: string, jemaatId: string) => api.delete<unknown>(`${K}/${id}/anggota/${jemaatId}`);
export const leaveKeluargaChat = (id: string) => api.post<unknown>(`${K}/${id}/keluar`);

/** URL file chat (bertanda tangan, relatif) → absolut. */
export const chatFileUrl = (u: string) => (/^https?:/.test(u) ? u : `${env.apiBaseUrl}${u}`);
/** URL WebSocket. */
export const chatWsUrl = (token: string) => `${(env.apiBaseUrl ?? '').replace(/^http/, 'ws')}/chat/ws?token=${encodeURIComponent(token)}`;
export const isWeb = Platform.OS === 'web';
