/**
 * Tiket event saya (lintas event) — GET /admin/me/event-tiket
 * Satu tiket = satu orang (saya / keluarga / tamu). QR = kode jemaat peserta.
 */
import { api } from './client';
import { syncServerClock } from '@/utils/serverClock';

export type TicketPayment = 'GRATIS' | 'LUNAS' | 'MENUNGGU' | 'BELUM_BAYAR';

export type EventTiket = {
  id: string;
  status: 'DAFTAR' | 'MENUNGGU_VERIFIKASI' | 'BAYAR' | 'HADIR' | 'BATAL';
  registeredAt: string;
  attendedAt: string | null;
  checkinMethod: string | null;
  payment: TicketPayment;
  totalBayar: number;
  /** Server ≥ 2026-11-22: CONFIRMED = terverifikasi, PENDING = menunggu verifikasi. */
  totalBayarStatus?: 'CONFIRMED' | 'PENDING' | null;
  /** Boleh dibatalkan sendiri (gratis/belum bayar, event belum mulai). Server lama: undefined. */
  canCancel?: boolean;
  isSelf: boolean;
  relasi: string | null;
  /** Pemilik tiket bertugas sebagai pelayan event ini → dicatat hadir otomatis (server 2026-12). */
  melayani?: boolean;
  ended: boolean;
  jemaat: { id: string; namaLengkap: string; kode: string | null; fotoUrl: string | null; isTamu: boolean; tamuKategori?: 'VISITOR' | 'NEW_COMER' | null; noHp?: string | null };
  event: {
    id: string;
    judul: string;
    slug: string;
    heroImageUrl: string | null;
    tanggalMulai: string;
    tanggalSelesai: string | null;
    jamMulai: string | null;
    jamSelesai: string | null;
    lokasi: string | null;
    mapsUrl: string | null;
    latitude: number | null;
    longitude: number | null;
    tipeBayar: 'GRATIS' | 'NOMINAL_TETAP' | 'NOMINAL_BEBAS';
    nominal: number | null;
    /** Server ≥ 2026-11-22. false = event tidak mencatat kehadiran → tiket tanpa QR. */
    butuhKehadiran?: boolean;
    cabang: { nama: string } | null;
    timezone: string;
  };
  selfCheckin: {
    enabled: boolean;
    opensAt: string | null;
    closesAt: string | null;
    /** Server ≥ 2026-11 (jendela per ibadah/event): jam mulai/selesai + angka aturan. Absen = server lama. */
    startAt?: string | null;
    endAt?: string | null;
    openBeforeMin?: number;
    closeMin?: number;
    closeRef?: 'START' | 'END';
    venue?: { requiresLocation: boolean; radiusM: number | null };
  };
};

export type TicketScope = 'upcoming' | 'history';

export async function listMyEventTickets(scope: TicketScope, eventId?: string): Promise<EventTiket[]> {
  const startedAt = Date.now();
  const qs = new URLSearchParams({ scope, ...(eventId ? { eventId } : {}) });
  const res = await api.get<{ tickets: EventTiket[]; serverNow: string }>(`/admin/me/event-tiket?${qs.toString()}`);
  syncServerClock(res.serverNow, startedAt);
  return res.tickets;
}

/** POST /admin/me/event-tiket/:id/cancel — batalkan tiket event (saya / keluarga / tamu saya). */
export const cancelMyEventTicket = (id: string) =>
  api.post<{ id: string; status: string }>(`/admin/me/event-tiket/${id}/cancel`, {});
