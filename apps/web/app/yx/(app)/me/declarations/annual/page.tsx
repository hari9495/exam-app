'use client';

import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Spinner, useToast } from '@yukthix/ui';
import { BfsiDeclarations, BfsiPhone, type BfsiHolding, type BfsiRelated, type ConductPolicy, type LiveConduct } from '@yukthix/ui/frame';
import type { MyPolicy, MyPolicyRow } from '@yukthix/ui/desk';
import { todayIst } from '../../../../../../lib/yx-org';
import { usePeople, usePeopleWrite } from '../../../../../../lib/yx-people';
import { useDeclarationsSwitch } from '../../../../../../lib/yx-declarations';
import { useDesk, useDeskWrite } from '../../../../../../lib/yx-desk';
import { usePhone } from '../../../../../../lib/yx-phone';

interface Mine {
  designated: boolean;
  cycle: string;
  due: string;
  status: 'draft' | 'submitted';
  submittedAt: string | null;
  holdings: BfsiHolding[];
  related: BfsiRelated[];
  coi: { answer: 'yes' | 'no'; details: string | null } | null;
}

const day = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00`);

/** 2990: the company's code of conduct is the Policies policy in the Conduct category (the one named so first). */
const isConduct = (p: MyPolicyRow) => p.category.toLowerCase() === 'conduct' || /code of conduct/i.test(p.title);

/** 2990: the code of conduct sign-off with Policies' own calls (a one-time code by email; once a version, audited). */
function useConduct(on: boolean): LiveConduct {
  const list = useDesk<{ policies: MyPolicyRow[] }>(on ? '/my/policies' : null);
  const pick = (list.data?.policies ?? []).filter(isConduct).sort((a, b) => Number(/code of conduct/i.test(b.title)) - Number(/code of conduct/i.test(a.title)))[0];
  const one = useDesk<MyPolicy>(pick ? `/my/policies/${encodeURIComponent(pick.id)}` : null);
  const write = useDeskWrite();
  const d = one.data;
  const p: ConductPolicy | null = d ? { id: d.id, title: d.title, version: d.version, versionId: d.versionId, changeSummary: d.changeSummary, method: d.method === 'otp' ? 'otp' : 'click', typedName: d.typedName, myName: d.myName, acknowledged: d.acknowledged ? { version: d.acknowledged.version ?? d.version, at: d.acknowledged.at } : null, status: d.status } : null;
  return {
    state: list.isError || one.isError ? 'error' : !list.data || (pick && !one.data) ? 'loading' : pick ? 'ready' : 'none',
    onRetry: () => void Promise.all([list.refetch(), one.refetch()]),
    policy: p,
    onSendCode: () => write<{ to: string; minutes: number }>(`/my/policies/${encodeURIComponent(pick!.id)}/versions/${encodeURIComponent(p!.versionId)}/code`, 'POST'),
    onSignOff: async (input) => void (await write(`/my/policies/${encodeURIComponent(pick!.id)}/acknowledge`, 'POST', { versionId: p!.versionId, read: true, ...input })),
  };
}

// Me › Annual declarations (PPL-43): a designated person's holdings, related persons and conflicts each financial
// year, and the code of conduct attested with a one-time code. 2990: the company's code of conduct is also signed off
// once a version (Code of conduct tab); on a phone the page opens on that sign-off (BfsiPhone), the declaration a tap away.
export default function YxAnnualDeclarationsPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <AnnualDeclarations />
    </Suspense>
  );
}

function AnnualDeclarations() {
  const router = useRouter();
  const phone = usePhone();
  const part = useSearchParams()?.get('part');
  const switcher = useDeclarationsSwitch('annual');
  const { toast } = useToast();
  const mine = usePeople<Mine>('/me/bfsi');
  const write = usePeopleWrite();
  const m = mine.data;
  const ready = Boolean(m?.designated);
  const conduct = useConduct(ready);
  if (phone && ready && part !== 'declaration') return <BfsiPhone live={{ conduct, onOpenDeclaration: () => router.push('/yx/me/declarations/annual?part=declaration') }} />;
  return (
    <BfsiDeclarations
      switcher={switcher}
      key={m ? `${m.cycle}-${m.status}` : 'loading'}
      today={day(todayIst())}
      live={{
        state: mine.isError ? 'error' : m && !m.designated ? 'not-designated' : ready ? 'ready' : 'loading',
        onRetry: () => void mine.refetch(),
        cycle: m?.cycle ?? '',
        due: day(m?.due ?? todayIst()),
        submittedAt: m?.submittedAt ? new Date(m.submittedAt) : null,
        holdings: m?.holdings ?? [],
        related: m?.related ?? [],
        coi: m?.coi ?? null,
        onAddHolding: async (h) => {
          await write('POST', '/me/bfsi/holdings', h);
          toast({ tone: 'success', title: 'Holding added' });
        },
        onRemoveHolding: async (id) => void (await write('DELETE', `/me/bfsi/holdings/${encodeURIComponent(id)}`)),
        onAddRelated: async (r) => {
          await write('POST', '/me/bfsi/related', r);
          toast({ tone: 'success', title: 'Related person added' });
        },
        onRemoveRelated: async (id) => void (await write('DELETE', `/me/bfsi/related/${encodeURIComponent(id)}`)),
        onSaveCoi: async (c) => {
          await write('PUT', '/me/bfsi/coi', c);
          toast({ tone: 'success', title: 'Draft saved' });
        },
        onSubmit: async () => {
          await write('POST', '/me/bfsi/submit');
          toast({ tone: 'success', title: 'Declarations submitted' });
        },
        conduct,
      }}
    />
  );
}
