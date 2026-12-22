/**
 * Data for Settings › Letterhead (admin only):
 * - useLetterheadSource: GET /settings/letterhead-source (cache key ['letterhead-source']).
 * - useLetterheadFolder: GET /settings/letterhead-source/folder, only while the Replace sheet is open and a folder is saved.
 * - useLetterheadChanges: the last 10 `settings.letterhead_source_changed` entries of the audit log (GET /audit?event=…).
 * - useLetterheadPreview: the picture documents use (GET /settings/letterhead-source/preview/:variant) as an object URL. An <img> cannot
 *   send the session token, so the bytes are fetched here and the URL is released when the preview changes or closes.
 * In sample-data mode none of these call anything (`letterheadLive` is false).
 */
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api, qs } from '@/lib/api';
import { API_URL, hasRoute, isLive, LIVE_MODE } from '@/lib/config';
import { getToken } from '@/lib/session';
import type { AuditPage } from '@/lib/types';
import type { LetterheadFolderList, LetterheadSourceInfo, LetterheadVariant } from './types';

export const LETTERHEAD_KEY = ['letterhead-source'] as const;
export const CHANGE_EVENT = 'settings.letterhead_source_changed';

/** The Drive letterhead routes are served by the connected API (not sample data) and this person may call them. */
export const letterheadLive = (): boolean => LIVE_MODE && hasRoute('GET', '/settings/letterhead-source');

export function useLetterheadSource() {
  return useQuery({ queryKey: LETTERHEAD_KEY, queryFn: () => api.get<LetterheadSourceInfo>('/settings/letterhead-source'), enabled: letterheadLive(), staleTime: 60_000 });
}

export function useLetterheadFolder(enabled: boolean, folderId: string | null) {
  return useQuery({
    queryKey: [...LETTERHEAD_KEY, 'folder', folderId],
    queryFn: () => api.get<LetterheadFolderList>('/settings/letterhead-source/folder'),
    enabled: enabled && !!folderId && letterheadLive() && hasRoute('GET', '/settings/letterhead-source/folder'),
    staleTime: 30_000,
  });
}

export function useLetterheadChanges() {
  const path = `/audit${qs({ event: CHANGE_EVENT, limit: 10 })}`;
  return useQuery({ queryKey: ['audit', CHANGE_EVENT], queryFn: () => api.get<AuditPage>(path), enabled: letterheadLive() && hasRoute('GET', path) });
}

/**
 * The preview picture of one variant as an object URL.
 * @param version changes whenever the picture in use changes (file id + Drive modified time), which fetches it again.
 * @returns { url, loading, error, retry }.
 */
export function useLetterheadPreview(variant: LetterheadVariant, version: string | null) {
  const [state, setState] = useState<{ url: string | null; loading: boolean; error: boolean }>({ url: null, loading: false, error: false });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const path = `/settings/letterhead-source/preview/${variant}`;
    if (version === null || !isLive('GET', path)) { setState({ url: null, loading: false, error: false }); return; }
    let url: string | null = null;
    let gone = false;
    setState((s) => ({ ...s, loading: true, error: false }));
    const token = getToken();
    fetch(`${API_URL}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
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
