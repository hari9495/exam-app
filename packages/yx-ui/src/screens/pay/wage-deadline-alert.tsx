import { InlineAlert } from '../../components/feedback';
import { formatDate } from '../../lib/format';
import type { WageDeadline } from './live/types-5j';

const day = (iso: string) => new Date(`${iso}T00:00:00`);

/**
 * Answer 3314: a regular run whose pay date, or today, is past the wage-payment deadline (the law's day from the rule
 * set, or the company's stricter day). A warning only: nothing is blocked.
 */
export function WageDeadlineAlert({ deadline, payOn, what }: { deadline: WageDeadline | null | undefined; payOn?: string | null; what?: string }) {
  if (!deadline?.late) return null;
  const by = formatDate(day(deadline.due));
  const rule = deadline.basis === 'company' ? "your company's pay-by day" : `the law (${deadline.citation.statute} ${deadline.citation.version}${deadline.citation.verify ? ', to be confirmed by your CA' : ''})`;
  return (
    <InlineAlert tone="warning" title={`${what ? `${what}: w` : 'W'}ages are due by ${by}`}>
      {deadline.reason === 'pay_date' && payOn ? `The pay date, ${formatDate(day(payOn))}, is after the deadline set by ${rule}.` : `Today is past the deadline set by ${rule}, and the run is not paid yet.`} This is a warning; the run can still go ahead.
    </InlineAlert>
  );
}
