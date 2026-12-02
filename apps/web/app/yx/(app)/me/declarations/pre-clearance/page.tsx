'use client';

import { useToast } from '@yukthix/ui';
import { TradingPreclearance, PreclearancePhone, type LivePreclearance, type PreclearanceRules } from '@yukthix/ui/frame';
import { usePhone } from '../../../../../../lib/yx-phone';
import { todayIst } from '../../../../../../lib/yx-org';
import { usePeople, usePeopleWrite } from '../../../../../../lib/yx-people';
import { useLifeWrite } from '../../../../../../lib/yx-lifecycle';
import { preclearanceItem, tradingWindow, type PreclearanceRow, type TradingWindowRow } from '../../../../../../lib/yx-preclearance';
import { useDeclarationsSwitch } from '../../../../../../lib/yx-declarations';

// Me › Trading pre-clearance (PPL-44): a designated person asks the compliance officer before trading, then reports
// the trade with its contract note.
export default function YxMyPreclearancePage() {
  const switcher = useDeclarationsSwitch('preclearance');
  const { toast } = useToast();
  const mine = usePeople<{ personId: string; rules: PreclearanceRules; requests: PreclearanceRow[]; window: TradingWindowRow | null }>('/me/pre-clearance');
  const write = usePeopleWrite();
  const upload = useLifeWrite();
  const forbidden = (mine.error as { status?: number } | null)?.status === 403;
  const phone = usePhone();
  const live: LivePreclearance = {
    state: forbidden ? 'not-designated' : mine.isError ? 'error' : mine.data ? 'ready' : 'loading',
    onRetry: () => void mine.refetch(),
    rules: mine.data?.rules ?? { threshold: 0, validDays: 0, decideDays: 0 },
    requests: (mine.data?.requests ?? []).map(preclearanceItem),
    // PPL-44: the trading window is closed today (the API refuses a request then too).
    window: mine.data?.window ? tradingWindow(mine.data.window) : null,
    onRequest: async (input) => {
      const r = await write<{ referenceNo: string }>('POST', '/me/pre-clearance', input);
      toast({ tone: 'success', title: `Pre-clearance ${r.referenceNo} sent to the compliance officer` });
    },
    onUploadNote: async (file) => {
      const body = new FormData();
      body.append('file', file);
      return (await upload<{ id: string }>('POST', `/documents/people/${encodeURIComponent(mine.data!.personId)}/contract_note`, body)).id;
    },
    onReport: async (id, report) => {
      await write('POST', `/me/pre-clearance/${encodeURIComponent(id)}/report`, report);
      toast({ tone: 'success', title: 'Trade reported' });
    },
  };
  // T2-H: on a phone, the designed phone screen with the same data and calls.
  return phone ? <PreclearancePhone today={new Date(`${todayIst()}T00:00:00`)} live={live} /> : <TradingPreclearance switcher={switcher} today={new Date(`${todayIst()}T00:00:00`)} live={live} />;
}
