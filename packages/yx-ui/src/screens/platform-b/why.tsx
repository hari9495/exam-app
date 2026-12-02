// PLT-37 "why" panel body, and its live drawer (group 3 part 3): why a value came out as it did, or why a rule
// refused a save or ran, step by step from the rule trace. Shared by the designed WhyPanelDrawer and the live screens.
import { FileSpreadsheet, Info, Scale } from 'lucide-react';
import { Button, Link } from '../../components/button';
import { Icon } from '../../components/foundations';
import { Badge } from '../../components/display';
import { Drawer } from '../../components/drawer';
import { DescriptionList } from '../../components/shell';
import { formatDate } from '../../lib/format';

export interface WhyExplanation {
  /** "Casual leave: 14 days". */
  result: string;
  subject: string;
  steps: { text: string; kind: 'rule' | 'legal' | 'lookup' }[];
  ruleName: string;
  ruleVersion: string;
  effective: Date;
  policyLink?: string;
}

/** Group 3 part 3 (PLT-37, live): why a rule refused a save or ran, from its run trace. */
export interface LiveWhy {
  title: string;
  subject: string;
  why: { result: string; steps: WhyExplanation['steps']; ruleName: string; ruleVersion: string; effective: string };
  /** Replaces the employee's "only your own result" line (an admin or HR reads it). */
  note: string;
  onClose: () => void;
}

export function WhyBody({ why, note = "This shows only your own result. Think it's wrong? Raise a query and HR will check it." }: { why: WhyExplanation; note?: string }) {
  const legal = why.steps.some((s) => s.kind === 'legal');
  return (
    <div className="yxp-stack">
      <p className="yxp-why__result">{why.result}</p>
      <Badge tone={legal ? 'info' : 'neutral'}>{legal ? 'Company policy, then the law applied' : 'Company policy'}</Badge>
      <ol className="yxp-why__steps" aria-label="How this was worked out">
        {why.steps.map((s, i) => (
          <li key={i} data-legal={s.kind === 'legal' || undefined}>
            <span className="yxp-row">
              <Icon icon={s.kind === 'legal' ? Scale : s.kind === 'lookup' ? FileSpreadsheet : Info} />
              <strong>{s.kind === 'legal' ? 'Legal adjustment' : s.kind === 'lookup' ? 'Company table' : 'Company rule'}</strong>
            </span>
            <span>{s.text}</span>
          </li>
        ))}
      </ol>
      <DescriptionList
        items={[
          { label: 'Rule', value: `${why.ruleName} (${why.ruleVersion})` },
          { label: 'In effect from', value: formatDate(why.effective) },
        ]}
      />
      {why.policyLink && <Link href="#">Read the policy: {why.policyLink}</Link>}
      <p className="yxp-muted">{note}</p>
    </div>
  );
}

export function LiveWhyDrawer({ live }: { live: LiveWhy }) {
  const e = live.why.effective;
  return (
    <Drawer open onOpenChange={(o) => !o && live.onClose()} title={live.title} subtitle={live.subject} footer={<Button onClick={live.onClose}>Close</Button>}>
      <WhyBody why={{ ...live.why, subject: live.subject, effective: new Date(Number(e.slice(0, 4)), Number(e.slice(5, 7)) - 1, Number(e.slice(8, 10))) }} note={live.note} />
    </Drawer>
  );
}
