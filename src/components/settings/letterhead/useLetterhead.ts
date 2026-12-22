/**
 * Data for Settings › Letterhead (admin only):
 * - useLetterhead: GET /settings/letterhead (cache key ['letterhead']): the uploaded pictures and what documents use now.
 * - useLetterheadUpload / useLetterheadRemove: PUT (raw file body) and DELETE /settings/letterhead/:variant; both answer the same shape
 *   as the GET, which replaces the cache, and refresh the change log.
 * - useLetterheadChanges: the last 10 `settings.letterhead_uploaded` / `settings.letterhead_removed` audit entries (GET /audit?event=…).
 * - useLetterheadImage: the picture documents use (GET /settings/letterhead/:variant/image) as an object URL. An <img> cannot send the
 *   session token, so the bytes are fetched here (revalidated with the ETag) and the URL is released when the picture changes or closes.
 * In sample-data mode none of these call anything (`letterheadLive` is false).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api, qs } from '@/lib/api';
import { API_URL, hasRoute, isLive, LIVE_MODE } from '@/lib/config';
import { getToken } from '@/lib/session';
import type { AuditPage, AuditRow } from '@/lib/types';
import type { LetterheadInfo, LetterheadVariant } from './types';

export const LETTERHEAD_KEY = ['letterhead'] as const;
export const UPLOAD_EVENT = 'settings.letterhead_uploaded';
export const REMOVE_EVENT = 'settings.letterhead_removed';
/** What the API accepts; checked here first so a wrong file never leaves the browser. */
export const LETTERHEAD_TYPES = ['image/jpeg', 'image/png'] as const;
export const LETTERHEAD_MAX_BYTES = 5 * 1024 * 1024;

/** The letterhead routes are served by the connected API (not sample data) and this person may call them. */
export const letterheadLive = (): boolean => LIVE_MODE && hasRoute('GET', '/settings/letterhead');

export function useLetterhead() {
  return useQuery({ queryKey: LETTERHEAD_KEY, queryFn: () => api.get<LetterheadInfo>('/settings/letterhead'), enabled: letterheadLive(), staleTime: 60_000 });
}

/** After an upload or removal: the answer replaces the cache and the change log is read again. */
function useSaved() {
  const qc = useQueryClient();
  return (info: LetterheadInfo) => {
    qc.setQueryData(LETTERHEAD_KEY, info);
    void qc.invalidateQueries({ queryKey: ['audit', UPLOAD_EVENT] });
    void qc.invalidateQueries({ queryKey: ['audit', REMOVE_EVENT] });
  };
}

export function useLetterheadUpload(variant: LetterheadVariant) {
  const saved = useSaved();
  return useMutation({ mutationFn: (f: File) => api.putFile<LetterheadInfo>(`/settings/letterhead/${variant}`, f), onSuccess: saved });
}

export function useLetterheadRemove(variant: LetterheadVariant) {
  const saved = useSaved();
  return useMutation({ mutationFn: () => api.del<LetterheadInfo>(`/settings/letterhead/${variant}`), onSuccess: saved });
}

/** The last 10 uploads and removals together, newest first. */
export function useLetterheadChanges() {
  const read = (event: string) => {
    const path = `/audit${qs({ event, limit: 10 })}`;
    return { queryKey: ['audit', event], queryFn: () => api.get<AuditPage>(path), enabled: letterheadLive() && hasRoute('GET', path) };
  };
  const up = useQuery(read(UPLOAD_EVENT));
  const gone = useQuery(read(REMOVE_EVENT));
  const rows: AuditRow[] = [...(up.data?.data ?? []), ...(gone.data?.data ?? [])].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 10);
  return {
    rows,
    isLoading: up.isLoading || gone.isLoading,
    isError: up.isError || gone.isError,
    error: up.error ?? gone.error,
    refetch: () => { void up.refetch(); void gone.refetch(); },
  };
}

/**
 * The picture of one variant as an object URL.
 * @param version changes whenever the picture in use changes (what is in use + its SHA-256), which fetches it again.
 * @returns { url, loading, error, retry }.
 */
export function useLetterheadImage(variant: LetterheadVariant, version: string | null) {
  const [state, setState] = useState<{ url: string | null; loading: boolean; error: boolean }>({ url: null, loading: false, error: false });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const path = `/settings/letterhead/${variant}/image`;
    if (version === null || !isLive('GET', path)) { setState({ url: null, loading: false, error: false }); return; }
    let url: string | null = null;
    let gone = false;
    setState((s) => ({ ...s, loading: true, error: false }));
    const token = getToken();
    // no-cache: the browser asks again with the ETag (a 304 when unchanged), so a new upload never shows the old picture
    fetch(`${API_URL}${path}`, { cache: 'no-cache', headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const blob = await res.blob();
        if (gone) return;
        url = URL.createObjectURL(blob);
        setState({ url, loading: false, error: false });
      })
      .catch(() => { if (!gone) setState({ url: null, loading: false, error: true }); });
    return () => { gone = true; if (url) URL.revokeObjectURL(url); };
  }, [variant, version, attempt]);
  return { ...state, retry: () => setAttempt((n) => n + 1) };
}
