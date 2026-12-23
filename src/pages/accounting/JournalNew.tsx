/**
 * New manual journal (route `/accounting/journals/new`; admin and accounts, others are sent to the list). Date, narration and the lines
 * (LinesEditor) with the API's live balance; Save sends it to the API, which saves it WAITING FOR APPROVAL (maker-checker) or answers with
 * what to correct (shown under the fields). After saving, the journal opens. API: POST /accounting/journals/check, POST /accounting/journals.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '@/auth/AuthProvider';
import { BalanceBar, blankLine, LinesEditor, linesBody, useBalanceCheck, type EditLine } from '@/components/accounting/LinesEditor';
import { Button, Card, ErrorNote, Input, PageHeader, useToast } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { useAccounts, type Journal } from '@/lib/accounting';
import { todayIST } from '@/lib/format';
import { canKeepBooks } from '@/lib/roles';
import { acc } from '@/strings/accounting';

export default function JournalNew() {
  const { role } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const accounts = useAccounts();
  const [date, setDate] = useState(todayIST());
  const [narration, setNarration] = useState('');
  const [lines, setLines] = useState<EditLine[]>([blankLine(), blankLine()]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [fatal, setFatal] = useState<unknown>(null);
  const check = useBalanceCheck(lines);
  const save = useMutation({
    mutationFn: () => api.post<Journal>('/accounting/journals', { date, narration: narration.trim(), lines: linesBody(lines) }),
    onSuccess: (j) => { void qc.invalidateQueries({ queryKey: ['accounting'] }); toast(acc.form.saved); navigate(`/accounting/journals/${j.id}`, { replace: true }); },
    onError: (e) => { if (e instanceof ApiError && e.fields) setErrors(e.fields); else setFatal(e); },
  });
  if (role && !canKeepBooks(role)) return <Navigate to="/accounting/journals" replace />;
  const submit = (ev: FormEvent) => { ev.preventDefault(); setErrors({}); setFatal(null); save.mutate(); };
  return (
    <form onSubmit={submit} noValidate className="space-y-4 md:space-y-5">
      <PageHeader title={acc.form.title} subtitle={acc.form.subtitle} action={<Button type="submit" loading={save.isPending}>{acc.form.save}</Button>} />
      <Card className="grid gap-3 p-3 md:grid-cols-[12rem_minmax(0,1fr)] md:p-4">
        <Input label={acc.date} type="date" value={date} onChange={(e) => setDate(e.target.value)} error={errors.date} />
        <Input label={acc.narration} value={narration} onChange={(e) => setNarration(e.target.value)} error={errors.narration} maxLength={500} />
      </Card>
      <h2 className="text-[17px] font-bold text-ink">{acc.form.lines}</h2>
      <LinesEditor lines={lines} onChange={setLines} accounts={accounts.data?.data ?? []} errors={errors} />
      <BalanceBar check={check.data} pending={check.isFetching} />
      {fatal !== null && <ErrorNote error={fatal} />}
      <div className="flex justify-end"><Button type="submit" loading={save.isPending} className="w-full md:w-auto">{acc.form.save}</Button></div>
    </form>
  );
}
