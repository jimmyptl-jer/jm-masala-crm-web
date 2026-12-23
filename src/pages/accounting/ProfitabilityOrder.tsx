/**
 * One order's profitability under Accounting (route `/accounting/profitability/orders/:id`; admin, accounts, auditor). The same section as on
 * the deal page (components/profitability/OrderProfitability.tsx), reachable for the CA's auditor login, which does not open the deal page.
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
