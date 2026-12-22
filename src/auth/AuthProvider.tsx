/**
 * Auth state, the useAuth() hook and the route guards for the whole app.
 * Normal mode: the API signs people in (POST /auth/login) and gives a session token, kept on the device by lib/session.ts (FR-01:
 * stays signed in); the profile, role and full name come from GET /me (FR-02). AUTH_BYPASS mode (lib/config.ts): no sign-in;
 * GET /me returns the built-in admin.
 * Exports: AuthProvider (mounted in main.tsx), useAuth, RequireAuth, RequireAdmin and RequireRole (route guards, FR-04), all wired up in router.tsx.
 * It also hands the role to lib/config.ts (setCurrentRole) so hasRoute hides what the role cannot use (lib/roles.ts).
 * React-query: no query keys of its own; calls queryClient.clear() when the user signs out.
 */

import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { ApiError, api } from '@/lib/api';
import { AUTH_BYPASS, setCurrentRole } from '@/lib/config';
import { homePath } from '@/lib/roles';
import { clearToken, getToken, onTokenChange, setToken } from '@/lib/session';
import type { Me, Role } from '@/lib/types';
import { Spinner } from '@/components/ui';
import { t } from '@/strings';

/** The value every component gets from useAuth(). Held in React context by AuthProvider. */
interface AuthState {
  /** Profile of the signed-in user from GET /me ({ id, email, role, full_name }); null until loaded or if loading failed. */
  me: Me | null;
  /** True until the first check (and, when signed in, the first /me call) has finished. Guards show a spinner meanwhile. */
  loading: boolean;
  /** me.role === 'admin'. Used to show Settings and the admin-only buttons (FR-04); the API enforces it as well. */
  isAdmin: boolean;
  /** The signed-in person's role, or null. Ask lib/roles.ts (canSeeMoney, canConfirmPayments ...) what it may do; never treat "not admin" as sales. */
  role: Role | null;
  /** A message when the person is signed in but the profile could not be loaded. */
  profileError: string | null;
  /** True when this device holds a session token. */
  signedIn: boolean;
  /**
   * Signs in with e-mail and password (POST /auth/login). Resolves when signed in.
   * @throws ApiError: 401 `invalid_credentials`, 403 `account_inactive`, or another failure.
   */
  signIn: (email: string, password: string) => Promise<void>;
  /** Ends the session on the server (POST /auth/logout) and on this device; empties the query cache. */
  signOut: () => Promise<void>;
  /** Re-fetches GET /me. Called after a user edits their own name in Settings > Users so "Prepared by" updates. */
  refreshMe: () => Promise<void>;
}

/** The person every request is treated as while login is off (the API answers GET /me with the same). */
const BYPASS_ME: Me = { id: '00000000-0000-4000-8000-000000000001', email: null, role: 'admin', full_name: 'Admin' };

/** React context holding the AuthState; null outside AuthProvider (useAuth turns that into an error). */
const Ctx = createContext<AuthState | null>(null);
/**
 * Read the auth state from any component under AuthProvider.
 * @throws Error if called outside AuthProvider (a programming mistake, not a runtime condition).
 */
export const useAuth = (): AuthState => {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth outside AuthProvider');
  return v;
};

/**
 * Provider that owns the signed-in user for the whole app (mounted once in main.tsx, above the router).
 * Normal mode: reads the stored session token, then calls GET /me for the profile and role. When the token goes away (sign-out here or
 * in another tab, or the API answered 401) `me` is cleared and the react-query cache emptied, so the next user never sees the previous
 * user's data. AUTH_BYPASS mode: just calls GET /me, which the API answers with the built-in admin.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setTokenState] = useState<string | null>(() => (AUTH_BYPASS ? null : getToken()));
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);
  const qc = useQueryClient();
  const tokenRef = useRef(token);

  /** GET /me into `me`. 403 account_inactive shows the "waiting for approval" text; a 401 needs nothing (the token is already cleared). */
  const loadMe = useCallback(async (): Promise<void> => {
    try {
      setMe(await api.get<Me>('/me'));
      setProfileError(null);
    } catch (e) {
      // Login is switched off: never block the whole app because the API did not answer for a moment.
      if (AUTH_BYPASS) { setMe(BYPASS_ME); setProfileError(null); return; }
      setMe(null);
      if (e instanceof ApiError && e.code === 'account_inactive') setProfileError(t.login.pending);
      else if (e instanceof ApiError && e.status === 403) setProfileError(t.login.noProfile);
      else if (!(e instanceof ApiError && e.status === 401)) setProfileError(t.common.loadFailed);
    }
  }, []);

  // Start-up: load the profile when a token is stored (or always in bypass mode). Then follow token changes from this tab and others.
  useEffect(() => {
    let alive = true;
    if (AUTH_BYPASS || tokenRef.current) loadMe().finally(() => { if (alive) setLoading(false); });
    else setLoading(false);
    if (AUTH_BYPASS) return () => { alive = false; };
    const stop = onTokenChange(() => {
      const next = getToken();
      if (next === tokenRef.current) return;
      tokenRef.current = next;
      setTokenState(next);
      if (!next) { setMe(null); setProfileError(null); qc.clear(); } else void loadMe();
    });
    return () => { alive = false; stop(); };
  }, [loadMe, qc]);

  const signIn = useCallback(async (email: string, password: string) => {
    const res = await api.post<{ token: string; user: Me }>('/auth/login', { email, password });
    tokenRef.current = res.token;
    setToken(res.token);
    setTokenState(res.token);
    setMe(res.user);
    setProfileError(null);
  }, []);

  const signOut = useCallback(async () => {
    // the server forgets the session; when it cannot be reached the device still signs out (the session then expires on its own)
    try { await api.post('/auth/logout'); } catch { /* signed out here anyway */ }
    clearToken();
  }, []);

  // hasRoute (lib/config.ts) reads the role outside React; set before the children render, so their first render already sees it
  setCurrentRole(me?.role ?? null);

  // Memoised so consumers re-render only when something they read actually changed.
  const value = useMemo<AuthState>(() => ({
    me, loading, profileError, isAdmin: me?.role === 'admin', role: me?.role ?? null,
    signedIn: !!token,
    signIn, signOut, refreshMe: loadMe,
  }), [token, me, loading, profileError, signIn, signOut, loadMe]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/**
 * Route guard (router.tsx wraps every private screen in it). Renders the matched child route via <Outlet
 * />.
 * - While loading: a spinner.
 * - Not signed in (normal mode): redirect to /login, remembering the wanted URL in navigation state
 *   (`from`) so Login can send the user back after signing in. In AUTH_BYPASS mode this check is skipped.
 * - Session but no profile (`me` null): a small screen showing profileError (or "Loading") and a Sign out
 *   link, so a half-set-up account is not stuck. In bypass mode this screen appears only if GET /me itself
 *   fails.
 */
export function RequireAuth() {
  const { signedIn, me, loading, profileError, signOut } = useAuth();
  const loc = useLocation();
  if (loading) return <Spinner />;
  if (!signedIn && !AUTH_BYPASS) return <Navigate to="/login" replace state={{ from: loc.pathname + loc.search }} />;
  if (!me) {
    return (
      <div className="mx-auto max-w-md p-6 text-center">
        <p className="mb-4 text-forest-900">{profileError ?? t.common.loading}</p>
        <button className="tap font-semibold underline" onClick={() => void signOut()}>{t.nav.signOut}</button>
      </div>
    );
  }
  return <Outlet />;
}

/**
 * Route guard for admin-only screens (currently /settings, FR-04). Non-admins are redirected to /
 * (replace). Only a convenience: the API returns 403 for admin endpoints anyway. In AUTH_BYPASS mode the
 * built-in user is an admin, so it always lets you through.
 */
export function RequireAdmin() {
  const { isAdmin } = useAuth();
  return isAdmin ? <Outlet /> : <Navigate to="/" replace />;
}

/**
 * Route guard for screens only some roles may open (lib/roles.ts groups, e.g. `<RequireRole roles={G.office} />`). Anyone else is sent
 * to their own start screen (homePath: Today for admin and sales, Payments for accounts, Dispatch for warehouse). Only a convenience:
 * the API refuses the calls anyway. In AUTH_BYPASS mode the built-in user is an admin.
 */
export function RequireRole({ roles }: { roles: readonly Role[] }) {
  const { role } = useAuth();
  return role && roles.includes(role) ? <Outlet /> : <Navigate to={homePath(role)} replace />;
}
