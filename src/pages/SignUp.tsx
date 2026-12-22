/**
 * Sign-up page: /sign-up (public). A new person enters full name, e-mail and password; POST /signup records them as a pending user with
 * NO access to the CRM until an administrator approves them in Settings > Users (the administrators get an e-mail). The API answers the
 * same way for an address that already has an account (that person gets a password-reset link instead), so the page always says
 * "request received".
 */
import { useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { Button, Input } from '@/components/ui';
import { ApiError, api } from '@/lib/api';
import { t } from '@/strings';
import { AuthShell } from './Login';

const s = t.signup;

export default function SignUp() {
  const { signedIn } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [confirmSent, setConfirmSent] = useState(false);

  if (signedIn) return <Navigate to="/" replace />;

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (busy) return;
    const fe: Record<string, string> = {};
    if (!fullName.trim()) fe.fullName = s.nameRequired;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) fe.email = s.emailInvalid;
    if (password.length < 8) fe.password = s.passwordShort;
    if (confirm !== password) fe.confirm = s.passwordMismatch;
    setErrors(fe);
    setError(null);
    if (Object.keys(fe).length) return;
    setBusy(true);
    try {
      await api.post('/signup', { full_name: fullName.trim(), email: email.trim(), password });
      setConfirmSent(true);
    } catch (e) {
      if (e instanceof ApiError && e.fields) setErrors({ fullName: e.fields.full_name ?? '', email: e.fields.email ?? '', password: e.fields.password ?? '' });
      setError(e instanceof ApiError && e.status === 429 ? e.message : s.failed);
    } finally {
      setBusy(false);
    }
  };

  if (confirmSent) {
    return <AuthShell title={s.sentTitle}><p role="status" className="mb-4 rounded-lg bg-success-bg p-3 text-[15px] text-success-ink">{s.confirmEmail}</p><Link to="/login" className="font-bold text-paprika underline hover:text-paprika-700">{s.toSignIn}</Link></AuthShell>;
  }

  return (
    <AuthShell title={s.title}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <p className="text-sm text-ink-secondary">{s.intro}</p>
        <Input label={s.fullName} autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} error={errors.fullName} />
        <Input label={s.email} type="email" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} />
        <Input label={s.password} type={showPw ? 'text' : 'password'} autoComplete="new-password" autoCapitalize="none" spellCheck={false} value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} />
        <Input label={s.confirm} type={showPw ? 'text' : 'password'} autoComplete="new-password" autoCapitalize="none" spellCheck={false} value={confirm} onChange={(e) => setConfirm(e.target.value)} error={errors.confirm} />
        <label className="flex min-h-11 items-center gap-3 text-sm text-ink-secondary"><input type="checkbox" className="h-5 w-5 shrink-0 accent-paprika" checked={showPw} onChange={(e) => setShowPw(e.target.checked)} />{s.showPassword}</label>
        {error && <p role="alert" className="rounded-lg bg-danger-bg p-3 text-sm font-bold text-danger-ink">{error}</p>}
        <Button type="submit" className="w-full" loading={busy}>{busy ? s.creating : s.create}</Button>
      </form>
      <p className="mt-4 text-center text-sm text-ink-secondary">{s.haveAccount} <Link to="/login" className="font-bold text-paprika underline hover:text-paprika-700">{s.signIn}</Link></p>
    </AuthShell>
  );
}
