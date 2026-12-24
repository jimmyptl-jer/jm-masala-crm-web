/**
 * One order's profitability under Accounting (route `/accounting/profitability/orders/:id`; admin, accounts, auditor): the detailed section
 * (components/profitability/OrderProfitability.tsx). Opened from the reports and, since 24 Dec 2026, from the deal page's Deal margin card
 * ("Full costing ›"; the deal page itself shows only that simple card).
 * API: GET /orders/:id/profitability and the routes under it.
 */
import { Link, useParams } from 'react-router-dom';
import { OrderProfitability } from '@/components/profitability/OrderProfitability';
import { profitability as p } from '@/strings/profitability';

export default function ProfitabilityOrder() {
  const { id = '' } = useParams();
  return (
    <div className="space-y-4 md:space-y-5">
      <Link to="/accounting/profitability" className="text-[13px] font-semibold text-paprika hover:underline">{p.backToReports}</Link>
      <OrderProfitability orderId={id} />
    </div>
  );
}
