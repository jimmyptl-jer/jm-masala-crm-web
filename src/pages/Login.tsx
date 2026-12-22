/**
 * Sign-in screen (route /login, public) including the "forgot password" request.
 * Signs in with the API (POST /auth/login through useAuth().signIn) and asks for a reset link with
 * POST /auth/forgot. Also exports AuthShell, the brand frame reused by the other sign-in screens.
 * AUTH_BYPASS (lib/config.ts): this screen is skipped; visiting /login redirects to /.
 * Composes Input, Button, Card from ui.tsx. SRS: FR-01 (login, stay signed in), FR-02.
 * Look (DESIGN_SYSTEM.md v4, canvas "Sign in"): a white card on the light paprika ground with the JM Masala logo and "TRADE DESK"
 * inside it. The canvas also shows "Keep me signed in for 30 days"; it is left out because the API has no such option (a session
 * lasts as long as the API decides).
 */

import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { Button, Card, Input } from '@/components/ui';
import { AUTH_BYPASS } from '@/lib/config';
import { ApiError, api } from '@/lib/api';
import { t } from '@/strings';
import { shell } from '@/strings/shell';

// Shorthand for the login strings.
const s = t.login;

/**
 * Branded frame shared by the sign-in, sign-up, forgot-password, reset-password and first-admin screens: the light paprika ground
 * with a white card (max 400 px, 14 px radius) holding the JM Masala logo (150 px) with "TRADE DESK" under it, the heading and the form.
 * Fits a 360 px phone: 16 px side margins, the card pads 20 px on a phone and 30 px from sm up.
 * @param props.title — card heading (the page's <h1>). @param props.children — the card's content.
 */
export function AuthShell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-paprika-50 px-4 py-10">
      <Card className="w-full max-w-[400px] rounded-[14px] border-0 px-5 py-7 sm:px-[30px] sm:py-8">
        <img src="/logo.png" alt={t.common.companyName} className="mx-auto h-auto w-[150px] max-w-full object-contain" />
        <p className="mb-6 mt-0.5 text-center text-[13px] tracking-[0.12em] text-ink-muted">{t.nav.wordmarkSub}</p>
        <h1 className="mb-4 text-xl font-bold leading-tight text-ink">{title}</h1>
        {children}
      </Card>
    </div>
  );
}

/**
 * Sign-in screen (route /login, public) with a "Forgot password?" mode that sends a reset email.
 * AUTH_BYPASS mode: there is no login; if bypass is on, or a session already exists, the component
 * immediately redirects (to / in bypass mode, otherwise back to where the user came from).
 * Sign in: email + password (with a "show password" checkbox) -> POST /auth/login -> on success navigate to
 * `from` (replace). Wrong credentials show one generic message (s.invalid) so it does not reveal which part
 * was wrong; a pending or deactivated account shows s.pending; other failures a "could not sign in" message.
 * Forgot password: email -> POST /auth/forgot; the API e-mails a one-hour link to /reset-password.
 * The confirmation is ALWAYS shown, even if the email has no account or the call failed, so the screen
 * never reveals which emails exist.
 * Local state: mode ('signin' | 'forgot'), email, password, showPw, busy (disables submit while a request
 * runs), error (form-level message), fieldErrors (per-input messages), sent (reset email confirmation).
 */
export default function Login() {
  // Whether this device is signed in (always false in bypass mode), and the sign-in call.
  const { signedIn, signIn: startSession } = useAuth();
  const navigate = useNavigate();
  const loc = useLocation();
  // RequireAuth redirects here with the page the user wanted in navigation state (`from`).
  const rawFrom = (loc.state as { from?: string } | null)?.from;
  // Where to go after sign-in: the wanted page, but never /login or /reset-password (which would loop);
  // default '/'.
  const from = rawFrom && !rawFrom.startsWith('/login') && !rawFrom.startsWith('/reset-password') ? rawFrom : '/';

  // Which form is shown: sign in, or the forgot-password form.
  const [mode, setMode] = useState<'signin' | 'forgot'>('signin');
  // Email text (shared by both modes).
  const [email, setEmail] = useState('');
  // Password text.
  const [password, setPassword] = useState('');
  // "Show password" checkbox: switches the input between text and password.
  const [showPw, setShowPw] = useState(false);
  // True while a request is running (disables the submit button).
  const [busy, setBusy] = useState(false);
  // Form-level error shown in a red box (wrong credentials / sign-in failed).
  const [error, setError] = useState<string | null>(null);
  // Messages for an empty email or password.
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  // True after "send reset link" was pressed; shows the confirmation text.
  const [sent, setSent] = useState(false);

  // Already signed in: return to the requested screen. In local demo bypass mode, keep the sign-in screen
  // visible so one click on Sign in can take the user straight to the sample dashboard.
  if (signedIn) return <Navigate to={from} replace />;

  /**
   * Sign-in form submit. Ignored while busy. Checks that email and password are filled (messages under the
   * inputs), then POST /auth/login. 401 -> s.invalid; 403 account_inactive -> s.pending; anything else ->
   * s.signInFailed. Success -> navigate(from, { replace: true }).
   * @param ev — submit event.
   */
  const signIn = async (ev: FormEvent) => {
    ev.preventDefault();
    if (busy) return;
    if (AUTH_BYPASS) {
      navigate('/', { replace: true });
      return;
    }
    const fe: { email?: string; password?: string } = {};
    if (!email.trim()) fe.email = s.emailRequired;
    if (!password) fe.password = s.passwordRequired;
    setFieldErrors(fe);
    setError(null);
    if (fe.email || fe.password) return;
    setBusy(true);
    try {
      await startSession(email.trim(), password);
      navigate(from, { replace: true });
    } catch (e) {
      setError(e instanceof ApiError && e.status === 401 ? s.invalid : e instanceof ApiError && e.code === 'account_inactive' ? s.pending : s.signInFailed);
    } finally {
      setBusy(false);
    }
  };

  /**
   * Forgot-password submit. Needs an email. Calls POST /auth/forgot; any failure is deliberately ignored, and
   * in every case the confirmation is shown (`sent`). The e-mailed link opens /reset-password?token=...
   * @param ev — submit event.
   */
  const sendReset = async (ev: FormEvent) => {
    ev.preventDefault();
    if (busy) return;
    if (!email.trim()) { setFieldErrors({ email: s.emailRequired }); return; }
    setFieldErrors({});
    setBusy(true);
    try {
      await api.post('/auth/forgot', { email: email.trim() });
    } catch {
      /* deliberately ignored: the answer never reveals whether the email has an account */
    } finally {
      setBusy(false);
      setSent(true);
    }
  };

  if (mode === 'forgot') {
    return (
      <AuthShell title={s.resetTitle}>
        {sent ? (
          <p role="status" className="mb-4 rounded-lg bg-success-bg p-3 text-[15px] text-success-ink">{s.resetSent}</p>
        ) : (
          <form onSubmit={sendReset} className="space-y-4" noValidate>
            <p className="text-sm text-ink-secondary">{s.resetHelp}</p>
            <Input label={s.email} type="email" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false}
              value={email} onChange={(e) => setEmail(e.target.value)} error={fieldErrors.email} />
            <Button type="submit" className="w-full" loading={busy}>{s.resetSend}</Button>
          </form>
        )}
        <Button variant="ghost" className="mt-3 w-full" onClick={() => { setMode('signin'); setSent(false); setFieldErrors({}); }}>{s.backToSignIn}</Button>
      </AuthShell>
    );
  }

  return (
    <AuthShell title={s.title}>
      <form onSubmit={signIn} className="space-y-4" noValidate>
        <Input label={s.email} type="email" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false}
          value={email} onChange={(e) => setEmail(e.target.value)} error={fieldErrors.email} />
        <div>
          <Input label={s.password} type={showPw ? 'text' : 'password'} autoComplete="current-password" autoCapitalize="none" spellCheck={false}
            value={password} onChange={(e) => setPassword(e.target.value)} error={fieldErrors.password} />
          <label className="mt-1 flex min-h-11 items-center gap-3 text-sm text-ink-secondary">
            <input type="checkbox" className="h-5 w-5 shrink-0 accent-paprika" checked={showPw} onChange={(e) => setShowPw(e.target.checked)} />
            {s.showPassword}
          </label>
        </div>
        {error && <p role="alert" className="rounded-lg bg-danger-bg p-3 text-sm font-bold text-danger-ink">{error}</p>}
        <Button type="submit" className="w-full" loading={busy}>{busy ? s.submitting : s.submit}</Button>
      </form>
      <Button variant="ghost" className="mt-2 w-full text-paprika hover:text-paprika-700" onClick={() => { setMode('forgot'); setError(null); setFieldErrors({}); }}>{s.forgot}</Button>
      <p className="mt-2 text-center text-sm text-ink-secondary">{s.newHere} <Link to="/sign-up" className="inline-flex min-h-11 items-center font-bold text-paprika underline hover:text-paprika-700">{s.requestAccess}</Link></p>
      <p className="mt-1 text-center text-xs text-ink-muted">{shell.approvalNote}</p>
    </AuthShell>
  );
}
