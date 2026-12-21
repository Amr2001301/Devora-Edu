'use client';

import type { ErrorCode } from '@devora/shared';

/** Result of a browser → BFF call. Error codes are the API's stable codes (translated by the screen). */
export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; code: ErrorCode; fields?: Record<string, string[]>; details?: Record<string, unknown> };

const SESSION_CODES = new Set(['UNAUTHENTICATED', 'SESSION_EXPIRED', 'SESSION_REPLACED', 'ACCOUNT_DISABLED']);

async function raw<T>(url: string, method: string, body?: unknown): Promise<ApiResult<T>> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: { 'X-Devora-Request': '1', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
    });
  } catch {
    return { ok: false, status: 0, code: 'INTERNAL_ERROR' };
  }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (res.ok) return { ok: true, data: data as T };
  const err = (data ?? {}) as { code?: ErrorCode; details?: { fields?: Record<string, string[]> } & Record<string, unknown> };
  return { ok: false, status: res.status, code: err.code ?? 'INTERNAL_ERROR', fields: err.details?.fields, details: err.details };
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Calls an allow-listed API route through /api/v1. One retry after a session error covers a lost refresh race. */
export async function api<T>(path: string, method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' = 'GET', body?: unknown): Promise<ApiResult<T>> {
  const url = `/api/v1/${path.replace(/^\/+/, '')}`;
  let r = await raw<T>(url, method, body);
  if (!r.ok && r.status === 401 && SESSION_CODES.has(r.code)) {
    await wait(300);
    r = await raw<T>(url, method, body);
  }
  return r;
}

/** Dedicated auth handlers (/api/auth/*, /api/session/*): these issue or switch the session cookies. */
export const bff = <T>(path: string, body?: unknown) => raw<T>(`/api/${path}`, 'POST', body ?? {});

export const isSessionError = (r: ApiResult<unknown>) => !r.ok && r.status === 401 && SESSION_CODES.has(r.code);

/** Ends the session (clears the cookies) and goes to sign-in; `after` tells the login page why. */
export async function signOut(next?: string, after?: ApiResult<unknown>): Promise<void> {
  await bff('auth/logout');
  const q = new URLSearchParams();
  if (next) q.set('next', next);
  if (after && !after.ok && after.code === 'SESSION_REPLACED') q.set('reason', 'replaced');
  window.location.assign(q.size ? `/login?${q}` : '/login');
}
