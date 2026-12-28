/**
 * Add / edit an inquiry as a full page: /inquiries/new (optionally ?buyer=<id>) and /inquiries/:id/edit (see router.tsx).
 * Hosts InquiryForm and sends the user to the inquiry's page after saving. API: GET /inquiries/:id to load the inquiry being edited
 * (key ['inquiry', id]); saving is done by InquiryForm.
 */
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft } from 'lucide-react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { InquiryForm } from '@/components/inquiries/InquiryForm';
import { Card, ErrorNote, Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import type { InquiryDetail } from '@/lib/types';
import { t } from '@/strings';

const s = t.inquiries;

export default function InquiryEdit() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const query = useQuery({ queryKey: ['inquiry', id], queryFn: () => api.get<InquiryDetail>(`/inquiries/${id}`), enabled: !!id });
  const back = id ? `/inquiries/${id}` : '/inquiries';
  return (
    <div className="space-y-4">
      {/* header in the PI deal page's style (owner, 28 Dec 2026): the paprika back link, the big title */}
      <div>
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-[13px] font-semibold text-paprika">
          <Link to="/inquiries" className="inline-flex items-center gap-1 hover:underline"><ChevronLeft className="h-3.5 w-3.5" aria-hidden />{s.title}</Link>
          {query.data && <><span aria-hidden>/</span><Link to={back} className="hover:underline">{query.data.inquiry_code}</Link></>}
        </nav>
        <h1 className="mt-1.5 break-words text-[26px] font-bold leading-tight tracking-tight text-ink">{id ? s.editTitle : s.addTitle}</h1>
        <p className="mt-1 text-[13.5px] text-ink-muted">{id ? s.editSub : s.addSub}</p>
      </div>
      {id && query.isPending ? <Spinner /> : id && query.isError ? <ErrorNote error={query.error} onRetry={() => void query.refetch()} /> : (
        <Card className="p-4 md:px-[22px] md:py-5">
          <InquiryForm initial={query.data} defaultBuyerId={params.get('buyer') ?? undefined} onCancel={() => navigate(back)} onSaved={(saved) => navigate(`/inquiries/${saved.id}`)} />
        </Card>
      )}
    </div>
  );
}
