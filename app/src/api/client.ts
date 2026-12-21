import i18next from 'i18next';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { env } from '@/config/env';
import { ApiError, type ApiResponse, type ApiErrorBody } from '@/types/api';
import { useAuthStore } from '@/stores/auth.store';
import { recordApiSample } from '@/features/analytics/tracker';

/** fetch + catat waktu respons (sampel analitik anonim). Gagal jaringan = status 0. */
async function timedFetch(url: string, init: RequestInit): Promise<Response> {
  const t0 = Date.now();
  try {
    const res = await fetch(url, init);
    recordApiSample(init.method ?? 'GET', url, Date.now() - t0, res.status);
    return res;
  } catch (e) {
    recordApiSample(init.method ?? 'GET', url, Date.now() - t0, 0);
    throw e;
  }
}

type RequestOptions = Omit<RequestInit, 'body'> & {
  body?: unknown;
  // If true, skip auth + token refresh handling (used by /auth/refresh itself)
  skipAuth?: boolean;
  // For multipart uploads
  isMultipart?: boolean;
  // If true, skip auto-report ke errorReporting saat 5xx response. Pakai untuk
  // endpoint yang punya local fallback (mis. /public/app-config, /public/cabang) —
  // gracefully handled di caller, no need pollute error dashboard.
  suppressErrorReport?: boolean;
  // Kembalikan `{ data, meta }` (bukan hanya data) — untuk endpoint yang
  // menaruh info penting di `meta` (mis. scan: alreadyCheckedIn / walkIn).
  withMeta?: boolean;
};

let refreshPromise: Promise<string | null> | null = null;

/**
 * Perbarui access token. Sesi HANYA diakhiri bila server menolak refresh token
 * dengan jelas (4xx). Gangguan sementara — offline, timeout, server sedang
 * deploy (502/503 HTML), 5xx, batas permintaan (429) — TIDAK me-logout: request
 * ini gagal biasa dan dicoba lagi nanti dengan token yang sama.
 * REFRESH_TOKEN_ROTATED (Els App web, tab lain baru saja merotasi token) → pakai
 * token terbaru dari penyimpanan bersama, jangan logout.
 */
async function tryRefresh(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    const { refreshToken, setTokens, logout } = useAuthStore.getState();
    if (!refreshToken) return null;
    let res: Response;
    try {
      res = await fetch(`${env.apiBaseUrl}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
    } catch {
      return null; // jaringan — sesi tetap
    }
    type RefreshBody = ApiResponse<{ accessToken: string; refreshToken: string; expiresIn: number }>;
    const body: RefreshBody | null = await res.json().then(
      (x: unknown) => x as RefreshBody,
      () => null, // bukan JSON (halaman error proxy saat deploy)
    );
    if (res.ok && body?.success) {
      await setTokens(body.data.accessToken, body.data.refreshToken);
      return body.data.accessToken;
    }
    if (res.status >= 500 || res.status === 429 || res.status === 408 || !body) return null;
    const code = body && !body.success ? ((body as unknown as ApiErrorBody).error?.code as string | undefined) : undefined;
    if (code === 'REFRESH_TOKEN_ROTATED') {
      const latest = await useAuthStore.getState().reloadTokens();
      if (latest && latest.refreshToken !== refreshToken && latest.accessToken) return latest.accessToken;
    }
    await logout();
    return null;
  })().finally(() => {
    refreshPromise = null;
  });
  return refreshPromise;
}

const APP_VERSION_HEADER = `${Constants.expoConfig?.version ?? '0.0.0'}/${Platform.OS}`;

async function rawRequest<T>(path: string, opts: RequestOptions): Promise<T> {
  const { body, headers, skipAuth, isMultipart, suppressErrorReport, withMeta, ...rest } = opts;
  // X-Client: mobile → server membedakan app jemaat dari portal admin
  // (mis. konten group/homecell hanya untuk anggota & PIC di app).
  // X-App-Version: versi app + platform → Portal bisa melihat berapa yang masih
  // memakai app versi lama (mis. sebelum mematikan saklar kompatibilitas).
  const reqHeaders: Record<string, string> = {
    'X-Client': 'mobile',
    'X-App-Version': APP_VERSION_HEADER,
    // Bahasa app (2.5.2) → server menerjemahkan teks notifikasi bawaan ke English.
    'X-App-Lang': (i18next.language ?? 'id').startsWith('en') ? 'en' : 'id',
    ...((headers as Record<string, string>) ?? {}),
  };

  if (!skipAuth) {
    const { accessToken } = useAuthStore.getState();
    if (accessToken) reqHeaders['Authorization'] = `Bearer ${accessToken}`;
  }

  if (!isMultipart && body !== undefined && !reqHeaders['Content-Type']) {
    reqHeaders['Content-Type'] = 'application/json';
  }

  const res = await timedFetch(`${env.apiBaseUrl}${path}`, {
    ...rest,
    headers: reqHeaders,
    body: body === undefined ? undefined : isMultipart ? (body as FormData) : JSON.stringify(body),
  });

  // Handle 401 — try refresh once. Skip kalau guest mode (no token to
  // refresh, jangan trigger logout). Caller hook biasanya gate dengan
  // `enabled: !isGuest` jadi sebenarnya tidak akan sampai sini, tapi defensive.
  if (res.status === 401 && !skipAuth) {
    const isGuest = useAuthStore.getState().isGuest;
    if (!isGuest) {
      const newToken = await tryRefresh();
      if (newToken) {
        reqHeaders['Authorization'] = `Bearer ${newToken}`;
        const retry = await timedFetch(`${env.apiBaseUrl}${path}`, {
          ...rest,
          headers: reqHeaders,
          body:
            body === undefined ? undefined : isMultipart ? (body as FormData) : JSON.stringify(body),
        });
        return parseResponse<T>(retry, suppressErrorReport, withMeta);
      }
    }
  }

  return parseResponse<T>(res, suppressErrorReport, withMeta);
}

async function parseResponse<T>(res: Response, suppressErrorReport?: boolean, withMeta?: boolean): Promise<T> {
  // 204 No Content — successful response dengan empty body. BE convention untuk
  // DELETE endpoints (mis. DELETE /admin/me/family/:jemaatId untuk hapus member
  // keluarga). Skip JSON parse supaya tidak throw "Invalid response".
  // Return synthetic success shape supaya caller yang expect { success: true }
  // tetap dapat truthy value.
  if (res.status === 204) {
    return { success: true } as T;
  }

  const json = (await res.json().catch(() => null)) as ApiResponse<T> | null;
  if (!json) {
    // Server returned non-JSON (HTML 502/504 dari nginx, etc). Report
    // — biasa indicate gateway misconfig atau upstream crash. Skip kalau
    // caller opt-out (mis. endpoint dengan local fallback).
    // Pesan spesifik supaya mudah dibaca di Diagnostics (bukan "Invalid response").
    const gateway: Record<number, string> = {
      502: 'Bad gateway (502) — server API tidak merespons',
      503: 'Service unavailable (503) — server API sedang tidak tersedia',
      504: 'Gateway timeout (504) — server API terlalu lama merespons',
    };
    const err = new ApiError(
      {
        code: 'INTERNAL_ERROR',
        message: gateway[res.status] ?? `Invalid response (HTTP ${res.status})`,
      },
      res.status,
    );
    if (!suppressErrorReport) {
      // Lazy import supaya cycle-safe (errorReporting → no api dependency).
      void import('@/services/errorReporting').then(({ reportError }) =>
        reportError(err, { status: res.status, url: res.url }),
      );
    }
    throw err;
  }
  if (!json.success) {
    // 5xx errors auto-reported (server-side issue worth investigating).
    // 4xx errors NOT reported — those are user/client bug, akan flood
    // (mis. setiap user yang mis-enter OTP akan fire UNAUTHORIZED).
    // suppressErrorReport=true → opt-out (untuk endpoint dengan local fallback).
    if (res.status >= 500 && !suppressErrorReport) {
      void import('@/services/errorReporting').then(({ reportError }) =>
        reportError(new Error((json as ApiErrorBody).error.message), {
          code: (json as ApiErrorBody).error.code,
          status: res.status,
          url: res.url,
        }),
      );
    }
    throw new ApiError((json as ApiErrorBody).error, res.status);
  }
  if (withMeta) {
    return { data: json.data, meta: (json as { meta?: unknown }).meta ?? null } as T;
  }
  return json.data;
}

export const api = {
  get: <T,>(path: string, opts?: Omit<RequestOptions, 'method' | 'body'>) =>
    rawRequest<T>(path, { ...opts, method: 'GET' }),
  post: <T,>(path: string, body?: unknown, opts?: Omit<RequestOptions, 'method'>) =>
    rawRequest<T>(path, { ...opts, method: 'POST', body }),
  put: <T,>(path: string, body?: unknown, opts?: Omit<RequestOptions, 'method'>) =>
    rawRequest<T>(path, { ...opts, method: 'PUT', body }),
  patch: <T,>(path: string, body?: unknown, opts?: Omit<RequestOptions, 'method'>) =>
    rawRequest<T>(path, { ...opts, method: 'PATCH', body }),
  delete: <T,>(path: string, opts?: Omit<RequestOptions, 'method' | 'body'>) =>
    rawRequest<T>(path, { ...opts, method: 'DELETE' }),
  /** POST yang mengembalikan `{ data, meta }` (meta null bila server tidak mengirim). */
  postWithMeta: <T, M = Record<string, unknown>>(path: string, body?: unknown) =>
    rawRequest<{ data: T; meta: M | null }>(path, { method: 'POST', body, withMeta: true }),
  upload: <T,>(path: string, formData: FormData) =>
    rawRequest<T>(path, { method: 'POST', body: formData, isMultipart: true }),
};
