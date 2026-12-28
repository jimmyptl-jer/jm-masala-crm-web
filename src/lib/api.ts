/**
 * Client for the quotes API: every screen talks to the backend through `api` (get / post / put / patch /
 * del / upload / download / arrayBuffer / putFile / openFile), plus the helpers `qs` (query strings), `pdfUrl` (signed PDF link) and the error
 * class `ApiError`.
 * Two modes. Live (VITE_API_URL set): the calls listed in lib/config.ts (LIVE_ROUTES) go to the real API with the session
 * token (lib/session.ts); any other call throws ApiError(501, 'not_available') and never answers from sample data. Sample-data mode
 * (VITE_API_URL empty, dev or the explicit demo build): every call answers from the in-memory sample data in lib/mock.
 * Errors: a failed call throws an ApiError built from { error: { code, message, fields? } }.
 * Used by lib/hooks.ts, auth/AuthProvider.tsx, pages/*, components/*.
 */

import { API_URL, isLive, LIVE_MODE } from './config';
import { clearToken, getToken } from './session';
import { mockRequest } from './mock';

/**
 * The API's error envelope: { error: { code, message, fields? } }.
 * Thrown by every `api.*` call on a non-2xx answer.
 * Fields: `status` HTTP status (400, 401, 403, 404, 409 ...); `code` the API's machine code such as
 * 'validation_error', 'not_found' or 'no_profile' ('error' when the body had none); `message` readable
 * text (a generic "Request failed (status)" when the body had none); `fields` optional map of input name ->
 * message for validation errors (keys can be dotted, e.g. 'lines.0.quantity'), which forms show under the
 * matching inputs.
 */
export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public fields?: Record<string, string>) {
    super(message);
  }
}

/**
 * The one place every JSON and form request goes through; `api.get` etc. are thin wrappers.
 * @param method — HTTP method. @param path — path starting with '/', query string included (see qs()).
 * @param body — object, or a FormData for uploads (the mock does not read files).
 * @returns the answer typed as T. @throws ApiError, e.g. 501 'not_available' in live mode for a route the API does not serve yet.
 */
async function request<T>(method: string, path: string, body?: unknown, isForm = false): Promise<T> {
  if (!isLive(method, path)) {
    if (LIVE_MODE) throw new ApiError(501, 'not_available', 'This is not available yet');
    return mockRequest<T>(method, path, body instanceof FormData ? undefined : body);
  }

  // real API: the session token of the signed-in person
  const token = getToken();
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined && !isForm ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
  });
  if (res.status === 204) return undefined as T;
  const ct = res.headers.get('content-type') ?? '';
  const data = ct.includes('application/json') ? await res.json().catch(() => null) : null;
  if (!res.ok) {
    // the API no longer knows this session (expired, signed out elsewhere, password changed): forget it, back to the sign-in screen
    if (res.status === 401 && token && getToken() === token) clearToken();
    const e = data?.error;
    throw new ApiError(res.status, e?.code ?? 'error', e?.message ?? `Request failed (${res.status})`, e?.fields);
  }
  return data as T;
}

/**
 * The typed API client. Every method returns a Promise of the parsed response and throws ApiError on failure
 * (see request()). `T` is the response type the caller expects; it is not checked at run time.
 */
export const api = {
  /** GET. @param path — e.g. `/buyers${qs({ q })}`. @returns the JSON body as T. */
  get: <T>(path: string) => request<T>('GET', path),
  /** POST with a JSON body. @param body — object to send; defaults to {} so body-less posts send JSON. */
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  /** PUT, replaces a resource (settings, a quote draft). @param body — the full object to send. */
  put: <T>(path: string, body: unknown) => request<T>('PUT', path, body),
  /** PATCH, changes only the fields present in the body. @param body — the fields to change. */
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
  /** DELETE. @returns nothing by default (204), or the JSON body as T when the route returns one. */
  del: <T = void>(path: string) => request<T>('DELETE', path),
  /**
   * multipart upload (Excel import, logo, product packaging image).
   * @param path — upload route, e.g. `/products/${id}/image`. @param file — sent as the form field `file`.
   * @param fields — optional extra text fields sent with the file (none are used today).
   * @returns the JSON body as T (the saved record or an import report).
   */
  upload: <T>(path: string, file: File, fields: Record<string, string> = {}) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) fd.append(k, v);
    fd.append('file', file);
    return request<T>('POST', path, fd, true);
  },
  /**
   * Authenticated file download (xlsx). A plain link cannot send the bearer token.
   * @param path — download route, e.g. '/quotes/export.xlsx'. @param filename — name offered to the user.
   * @throws ApiError when the server answers with an error (default message 'Download failed').
   * Side effects: fetches the file, then clicks a temporary link to the in-memory blob so the browser saves
   * it; the blob URL is released after 10 s. Unlike request(), a 401 here does not sign the user out.
   */
  async download(path: string, filename: string): Promise<void> {
    if (!isLive('GET', path)) throw new ApiError(501, 'not_available', 'This is not available yet');
    const token = getToken();
    const res = await fetch(`${API_URL}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!res.ok) {
      const data = (res.headers.get('content-type') ?? '').includes('application/json') ? await res.json().catch(() => null) : null;
      throw new ApiError(res.status, data?.error?.code ?? 'error', data?.error?.message ?? 'Download failed', data?.error?.fields);
    }
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = url;
    // the server's own name when it gives one (PDFs: '{number} {buyer}.pdf', owner's print rules 23 Dec 2026), else the caller's
    a.download = serverFileName(res.headers.get('content-disposition')) ?? filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },
  /**
   * The bytes of a file that needs the bearer token (a document PDF for the in-app PDF viewer, components/PdfViewer.tsx).
   * @param path — e.g. `/documents/${id}/pdf` or `/quotes/${id}/revisions/${rev}/preview-pdf`. @returns the body as an ArrayBuffer.
   * @throws ApiError with the API's own code and message when it answers with an error (default 'The file could not be loaded.'),
   *   and 501 'not_available' for a route that is not live (sample-data mode never serves files). Like download(), a 401 here does not sign the user out.
   */
  async arrayBuffer(path: string): Promise<ArrayBuffer> {
    if (!isLive('GET', path)) throw new ApiError(501, 'not_available', 'This is not available yet');
    const token = getToken();
    const res = await fetch(`${API_URL}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!res.ok) {
      const data = (res.headers.get('content-type') ?? '').includes('application/json') ? await res.json().catch(() => null) : null;
      throw new ApiError(res.status, data?.error?.code ?? 'error', data?.error?.message ?? 'The file could not be loaded.', data?.error?.fields);
    }
    return res.arrayBuffer();
  },
  /**
   * Sends one file as the raw request body (the payment advice; with method 'POST' a bank statement import): its type as Content-Type, its name in X-File-Name.
   * @param path — e.g. `/orders/:id/payments/:pid/proof`. @returns the JSON body as T. @throws ApiError.
   */
  async putFile<T>(path: string, file: File, method: 'PUT' | 'POST' = 'PUT'): Promise<T> {
    if (!isLive(method, path)) throw new ApiError(501, 'not_available', 'This is not available yet');
    const token = getToken();
    const res = await fetch(`${API_URL}${path}`, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': file.type || 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name) }, body: file });
    const data = (res.headers.get('content-type') ?? '').includes('application/json') ? await res.json().catch(() => null) : null;
    if (!res.ok) throw new ApiError(res.status, data?.error?.code ?? 'error', data?.error?.message ?? `Upload failed (${res.status})`, data?.error?.fields);
    return data as T;
  },
  /**
   * Opens a stored file (image or PDF) that needs the bearer token in a new tab.
   * Side effects: opens the tab first (so pop-up blockers allow it), then points it at an in-memory blob, released after a minute.
   */
  async openFile(path: string): Promise<void> {
    if (!isLive('GET', path)) throw new ApiError(501, 'not_available', 'This is not available yet');
    const tab = window.open('', '_blank');
    const token = getToken();
    const res = await fetch(`${API_URL}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!res.ok) { tab?.close(); throw new ApiError(res.status, 'error', 'The file could not be opened.'); }
    const url = URL.createObjectURL(await res.blob());
    if (tab) tab.location.href = url; else window.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  },
};

/**
 * Query-string builder that skips empty values.
 * @param params — name -> value. undefined, null and '' are left out; false and 0 are kept (sent as 'false' /
 *   '0'); values are URL-encoded.
 * @returns '?a=1&b=2', or '' when nothing is left, so it can be appended straight to a path.
 */
export function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') sp.set(k, String(v));
  const s = sp.toString();
  return s ? `?${s}` : '';
}

/**
 * Signed PDF link for a revision (valid 30 days).
 * Calls GET /quotes/:id/revisions/:rev/pdf?json=1 (json=1 asks for { url, expires_at }, not a redirect).
 * @param quoteId — quote uuid. @param rev — revision number (0 = original, 1 = R1, ...).
 * @returns { url, expires_at } where expires_at is an ISO timestamp.
 * @throws ApiError, e.g. 404 not_found. The PDF behind the link is rendered by the API from the issued revision each time it is opened.
 * Used by components/quote/shared.tsx, which caches the answer in react-query.
 */
export const pdfUrl = (quoteId: string, rev: number) =>
  api.get<{ url: string; expires_at: string }>(`/quotes/${quoteId}/revisions/${rev}/pdf?json=1`);

/** The file name in a Content-Disposition header (filename* first, then filename), or null. */
function serverFileName(h: string | null): string | null {
  if (!h) return null;
  const star = /filename\*=UTF-8''([^;]+)/i.exec(h);
  if (star) { try { return decodeURIComponent(star[1]!.trim()); } catch { /* fall through */ } }
  const plain = /filename="([^"]+)"/i.exec(h);
  return plain ? plain[1]! : null;
}
