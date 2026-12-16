import { useState } from 'react';
import '../platform-b/platform-b.css';
import { Button } from '../../components/button';
import { EmptyState, ErrorState, InlineAlert, Skeleton } from '../../components/feedback';
import { FormField } from '../../components/field';
import { TextArea } from '../../components/inputs';
import { Dialog } from '../../components/overlay';
import { Card, PageHeader } from '../../components/shell';
import { PdfPages } from '../../components/document';
import { Text } from '../../components/foundations';
import { formatDate } from '../../lib/format';
import { errorText } from '../org/org-kit';
import { AcceptDialog } from './live/joining';
import type { Letter } from './live/types';

/** Answer 3327: what an extra signer's link shows: that one letter, their role, and where their step stands. */
export interface CosignView {
  company: string;
  letter: { title: string; referenceNo: string | null; issuedAt: string | null };
  signer: { name: string; role: string; step: number; steps: number };
  /** stopped: the letter was recalled, or an earlier signer declined. */
  status: 'waiting' | 'open' | 'signed' | 'declined' | 'cancelled' | 'stopped';
  signedAt: string | null;
}

export interface LetterCosignProps {
  state: 'loading' | 'ready' | 'not-found' | 'error';
  view: CosignView | null;
  /** The copy to read (a PDF object URL), once loaded. */
  fileUrl: string | null;
  onCode: () => Promise<unknown>;
  onSign: (code: string) => Promise<unknown>;
  onDecline: (reason: string) => Promise<unknown>;
}

/**
 * Answer 3327 · an extra signer's page (no sign-in): read the letter, then sign with "I accept" plus a one-time code sent
 * to their email, or decline with a reason. They see only this letter.
 */
export function LetterCosignScreen({ state, view, fileUrl, onCode, onSign, onDecline }: LetterCosignProps) {
  const [signing, setSigning] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [done, setDone] = useState<'signed' | 'declined' | null>(null);
  if (state === 'loading') return <main className="yxp-webform" aria-busy="true" />;
  if (state === 'not-found') return <main className="yxp-webform"><EmptyState title="This signing link is not in use." description="Ask the company that sent it for a new one." /></main>;
  if (state === 'error' || !view) return <main className="yxp-webform"><ErrorState title="We couldn't open this letter." description="Reload the page in a minute." /></main>;
  const status = done ?? view.status;
  if (status === 'signed') return <main className="yxp-webform"><EmptyState title="Signed. Thank you." description={`${view.company} has your signature as ${view.signer.role}${view.signedAt ? ` from ${formatDate(new Date(view.signedAt))}` : ''}. You can close this page.`} /></main>;
  if (status === 'declined') return <main className="yxp-webform"><EmptyState title="You declined this letter." description={`${view.company} has been told, with your reason.`} /></main>;
  if (status !== 'open') return <main className="yxp-webform"><EmptyState title="This letter is not waiting for your signature." description={`Ask ${view.company} if you think it should be.`} /></main>;
  return (
    <main className="yxp-webform">
      <div className="yxp-stack">
        <PageHeader
          title={`Sign: ${view.letter.title}`}
          description={`${view.company} asks you, ${view.signer.name}, to sign as ${view.signer.role} (signature ${view.signer.step} of ${view.signer.steps} after the employee accepted). Read the letter, then sign or decline.`}
          actions={
            <>
              <Button onClick={() => setDeclining(true)}>Decline</Button>
              <Button variant="primary" onClick={() => setSigning(true)}>
                Read and sign
              </Button>
            </>
          }
        />
        <Card title={view.letter.referenceNo ?? 'The letter'}>{fileUrl ? <PdfPages url={fileUrl} label={`${view.letter.title}, the copy to sign`} /> : <Skeleton height="var(--yx-space-16)" />}</Card>
      </div>
      {signing && (
        <AcceptDialog
          // The dialog reads only the title.
          letter={{ title: `${view.letter.title.split(': ')[0]}: ${view.signer.role}` } as Letter}
          disclosureNeeded={false}
          onClose={() => setSigning(false)}
          onCode={onCode}
          onSign={async (x) => {
            await onSign(x.code);
            setDone('signed');
          }}
        />
      )}
      {declining && <DeclineDialog company={view.company} onDecline={async (r) => (await onDecline(r), setDone('declined'))} onClose={() => setDeclining(false)} />}
    </main>
  );
}

function DeclineDialog({ company, onDecline, onClose }: { company: string; onDecline: (reason: string) => Promise<unknown>; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const short = reason.trim().length < 3;
  const go = async () => {
    setTried(true);
    if (short) return;
    setBusy(true);
    setFailed(null);
    try {
      await onDecline(reason.trim());
    } catch (e) {
      setFailed(errorText(e));
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Decline to sign?"
      size="md"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="danger" loading={busy} onClick={() => void go()}>
            Decline
          </Button>
        </>
      }
    >
      <div className="yxp-stack">
        <Text as="p">{`The letter stops here and ${company} is told, with your reason. This cannot be undone.`}</Text>
        <FormField id="cosign-decline" label="Reason" required error={tried && short ? 'Say why you decline (3 characters or more).' : undefined}>
          <TextArea rows={3} value={reason} onChange={setReason} maxLength={500} />
        </FormField>
        {failed && <InlineAlert tone="danger" title="Not declined">{failed}</InlineAlert>}
      </div>
    </Dialog>
  );
}
