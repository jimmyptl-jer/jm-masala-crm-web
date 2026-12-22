/**
 * First-time setup page: /jm-masala-crm-create-admin-user (public, outside the sign-in check; see router.tsx). Lets the owner create the
 * first administrator: enter a name and the owner's e-mail address; the API makes that address the administrator and e-mails it a
 * one-hour link to choose the password (pages/ResetPassword.tsx), so only the owner of that mailbox can sign in.
 * API: GET /setup/status (is setup still open?) and POST /setup/claim-admin. The API decides everything that matters: setup works only
 * while no active administrator exists and only for the e-mail in ADMIN_EMAIL, so the hidden address is not what protects it.
 * Afterwards the page just says setup is done.
 */
import { useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button, ErrorNote, Input, Spinner } from '@/components/ui';
import { ApiError, api } from '@/lib/api';
import { t } from '@/strings';
import { AuthShell } from './Login';

const s = t.setup;

export default function CreateAdmin() {
  const status = useQuery({ queryKey: ['setup', 'status'], queryFn: () => api.get<{ open: boolean }>('/setup/status'), retry: false, refetchOnWindowFocus: false });
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  if (status.isPending) return <AuthShell title={s.title}><Spinner label={s.loading} /></AuthShell>;
  if (status.isError) return <AuthShell title={s.title}><ErrorNote error={status.error} onRetry={() => void status.refetch()} /></AuthShell>;
  if (sent) {
    return <AuthShell title={s.sentTitle}><p role="status" className="mb-4 rounded-lg bg-success-bg p-3 text-[15px] text-success-ink">{s.linkSent}</p><Link to="/login" className="font-bold text-paprika underline hover:text-paprika-700">{s.toSignIn}</Link></AuthShell>;
  }
  if (!status.data.open) {
    return <AuthShell title={s.closedTitle}><p className="mb-4 text-[15px] text-ink-secondary">{s.closed}</p><Link to="/login" className="font-bold text-paprika underline hover:text-paprika-700">{s.toSignIn}</Link></AuthShell>;
  }

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (busy) return;
    const fe: Record<string, string> = {};
    if (!fullName.trim()) fe.fullName = s.nameRequired;
    if (!email.trim()) fe.email = s.emailRequired;
    setErrors(fe);
    setError(null);
    if (Object.keys(fe).length) return;
    setBusy(true);
    try {
      await api.post('/setup/claim-admin', { full_name: fullName.trim(), email: email.trim() });
      setSent(true);
    } catch (e) {
      setError(e instanceof ApiError && e.status === 403 ? s.notAllowed : e instanceof ApiError ? e.message : s.failed);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title={s.title}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <p className="text-sm text-ink-secondary">{s.intro}</p>
        <Input label={s.fullName} autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} error={errors.fullName} />
        <Input label={s.email} type="email" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} />
        {error && <p role="alert" className="rounded-lg bg-danger-bg p-3 text-sm font-bold text-danger-ink">{error}</p>}
        <Button type="submit" className="w-full" loading={busy}>{busy ? s.creating : s.create}</Button>
      </form>
    </AuthShell>
  );
}
