/**
 * The signed-in session on this device: the token from POST /auth/login, kept in localStorage so the device stays signed in (the API
 * keeps a session for 30 days from its last use). Every API call sends it (lib/api.ts). Other tabs of the same browser follow sign-in
 * and sign-out through the `storage` event. Calls no API itself.
 */

const KEY = 'jm.session';

/** The stored token, or null when signed out. */
export function getToken(): string | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as { token?: unknown };
    return typeof v.token === 'string' && v.token ? v.token : null;
  } catch { return null; }
}

const listeners = new Set<() => void>();
const notify = () => { for (const l of listeners) l(); };

/** Stores the token of a new sign-in. */
export function setToken(token: string): void {
  try { localStorage.setItem(KEY, JSON.stringify({ token })); } catch { /* private mode: the session lasts until the tab closes */ }
  notify();
}

/** Forgets the token (signed out, or the API no longer accepts it). */
export function clearToken(): void {
  try { localStorage.removeItem(KEY); } catch { /* nothing stored */ }
  notify();
}

/** Calls `listener` whenever the token changes, in this tab or another. @returns the function that stops listening. */
export function onTokenChange(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => { if (e.key === KEY || e.key === null) listener(); };
  window.addEventListener('storage', onStorage);
  return () => { listeners.delete(listener); window.removeEventListener('storage', onStorage); };
}
