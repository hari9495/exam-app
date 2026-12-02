'use client';

import { useToast } from '@yukthix/ui';
import { AssetAcknowledgePhone, MyAssetsScreen, type MyAsset, type MySeat } from '@yukthix/ui/lifecycle';
import { usePhone } from '../../../../../lib/yx-phone';
import { loadState } from '../../../../../lib/yx-org';
import { useLife, useLifeWrite } from '../../../../../lib/yx-lifecycle';

// Me › My assets (PPL-25 acknowledge): what the company issued to me; I confirm I received it. IT assets answer 2718:
// the software licence seats given to me are listed below.
export default function YxMyAssetsPage() {
  const data = useLife<{ rows: MyAsset[]; seats?: MySeat[] }>('/lifecycle/me/assets');
  const write = useLifeWrite();
  const { toast } = useToast();
  const phone = usePhone();
  const onAcknowledge = async (a: MyAsset) => {
    await write('POST', `/lifecycle/me/assets/${encodeURIComponent(a.assignmentId)}/acknowledge`);
    toast({ tone: 'success', title: `You confirmed you have the ${a.name}` });
  };
  // T2-H: on a phone, the designed acknowledge screen with the same call; Report a problem raises a helpdesk ticket.
  if (phone) return <AssetAcknowledgePhone live={{ state: loadState(data) === 'ready' ? 'ready' : loadState(data) === 'loading' ? 'loading' : 'error', onRetry: () => void data.refetch(), rows: data.data?.rows ?? null, onAcknowledge, reportHref: '/yx/desk/help?new=1' }} />;
  return (
    <MyAssetsScreen
      state={loadState(data)}
      onRetry={() => void data.refetch()}
      rows={data.data?.rows ?? null}
      seats={data.data?.seats ?? null}
      onAcknowledge={async (a) => {
        await write('POST', `/lifecycle/me/assets/${encodeURIComponent(a.assignmentId)}/acknowledge`);
        toast({ tone: 'success', title: `You confirmed you have the ${a.name}` });
      }}
    />
  );
}
