/**
 * Reset password screen (route /reset-password?token=..., public): choose a new password after clicking the link in the e-mail the API
 * sent (forgotten password, first administrator setup, or a sign-up with an address that already has an account).
 * API: POST /auth/reset { token, password }. The link works once, for one hour; afterwards every session of the person has ended, so
 * they sign in with the new password. Reuses AuthShell from pages/Login.tsx. SRS: FR-01/FR-02 (password reset by email).
 */

import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Input, useToast } from '@/components/ui';
import { ApiError, api } from '@/lib/api';
import { t } from '@/strings';
import { AuthShell } from './Login';

// Shorthand for the login strings (this screen shares them).
const s = t.login;

/**
 * States: no token in the address -> a "link expired" card; otherwise the form: new password, confirm password, "show passwords",
 * Save. Save needs at least 8 characters and both fields equal, then POST /auth/reset. An unknown, used or expired link shows the
 * "link expired" card; success shows a toast and opens the sign-in screen.
 */
export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const navigate = useNavigate();
  const toast = useToast();
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [expired, setExpired] = useState(!token);
  const [errors, setErrors] = useState<{ pw?: string; pw2?: string; form?: string }>({});

  if (expired) {
    return (
      <AuthShell title={s.noRecoveryTitle}>
        <p className="mb-4 text-[15px] text-ink-secondary">{s.noRecoveryHelp}</p>
        <Link to="/login" className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-paprika px-4 py-2 text-[15px] font-bold text-white hover:bg-paprika-700">{s.backToSignIn}</Link>
      </AuthShell>
    );
  }

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (busy) return;
    const e: typeof errors = {};
    if (pw.length < 8) e.pw = s.passwordTooShort;
    if (pw2 !== pw) e.pw2 = s.passwordMismatch;
    setErrors(e);
    if (e.pw || e.pw2) return;
    setBusy(true);
    try {
      await api.post('/auth/reset', { token, password: pw });
      toast(s.passwordSaved);
      navigate('/login', { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'invalid_link') { setExpired(true); return; }
      setErrors({ pw: err instanceof ApiError ? err.fields?.password : undefined, form: err instanceof ApiError && err.status === 429 ? err.message : s.updateFailed });
    } finally {
      setBusy(false);
    }
  };

  // Both password inputs switch between hidden and visible together.
  const type = showPw ? 'text' : 'password';
  return (
    <AuthShell title={s.newPasswordTitle}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Input label={s.newPassword} type={type} autoComplete="new-password" autoCapitalize="none" spellCheck={false} hint={s.passwordHint}
          value={pw} onChange={(e) => setPw(e.target.value)} error={errors.pw} />
        <Input label={s.confirmPassword} type={type} autoComplete="new-password" autoCapitalize="none" spellCheck={false}
          value={pw2} onChange={(e) => setPw2(e.target.value)} error={errors.pw2} />
        <label className="flex min-h-11 items-center gap-3 text-sm text-ink-secondary">
          <input type="checkbox" className="h-5 w-5 shrink-0 accent-paprika" checked={showPw} onChange={(e) => setShowPw(e.target.checked)} />
          {s.showPassword}
        </label>
        {errors.form && <p role="alert" className="rounded-lg bg-danger-bg p-3 text-sm font-bold text-danger-ink">{errors.form}</p>}
        <Button type="submit" className="w-full" loading={busy}>{s.newPasswordSave}</Button>
      </form>
    </AuthShell>
  );
}
