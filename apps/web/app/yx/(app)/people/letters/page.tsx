'use client';

import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Spinner, useToast } from '@yukthix/ui';
import { IssuedLettersRegister } from '@yukthix/ui/frame';
import type { CosignerInput, Letter, LetterTemplate, LetterTemplates, Signatory } from '@yukthix/ui/lifecycle';
import { useAuth } from '../../../../../lib/auth-context';
import { apiFetchBlob } from '../../../../../lib/api-client';
import { decodeJwtPayload } from '../../../../../lib/jwt';
import { useYxPermissions, loadState } from '../../../../../lib/yx-org';
import { useLetterDownload, useLife, useLifeWrite } from '../../../../../lib/yx-lifecycle';
import { usePeople } from '../../../../../lib/yx-people';
import { verifyUrl } from '../../../../../lib/yx-pay';

// People › Documents & letters › Letters (PPL-28, design audit step 3; P05 §4.3): every letter issued to people in
// scope, with its reference, signature and status; issue one letter (type, template, preview with real data) or many.
function Letters() {
  const { toast } = useToast();
  const { accessToken } = useAuth();
  const perms = useYxPermissions();
  const rows = useLife<Letter[]>('/letters/issued');
  const download = useLetterDownload();
  const write = useLifeWrite();
  const templates = useLife<LetterTemplates>('/letters/templates');
  const signatories = useLife<Signatory[]>('/letters/signatories');
  const people = usePeople<{ id: string; personId?: string; name: string; employeeCode?: string | null; legalEntityId: string | null }[]>('/employees');
  const active = (templates.data?.templates ?? []).filter((t) => t.status === 'active');
  const choices = (people.data ?? []).filter((x) => x.personId).map((x) => ({ value: x.personId!, label: x.employeeCode ? `${x.name} · ${x.employeeCode}` : x.name, legalEntityId: x.legalEntityId }));
  // Issue letter from the directory, a record or a restructure: ?people= the employee records chosen there (and
  // ?type= the letter). One opens the issue sheet with them chosen; more open the bulk issue with the same query.
  const router = useRouter();
  const params = useSearchParams();
  const asked = new Set((params?.get('people') ?? '').split(',').filter(Boolean));
  const picked = (people.data ?? []).filter((x) => asked.has(x.id) && x.personId).map((x) => x.personId!);
  const many = asked.size > 1;
  useEffect(() => {
    if (many) router.replace(`/yx/people/letters/bulk?${params}`);
  }, [many, params, router]);
  const me = accessToken ? decodeJwtPayload(accessToken)?.sub : null;
  const nameOf = (personId: string) => choices.find((c) => c.value === personId)?.label.split(' · ')[0] ?? 'the person';
  const canIssue = perms.has('letter.issue') && active.length > 0 && choices.length > 0;
  return (
    <IssuedLettersRegister
      rows={[]}
      live={{
        state: loadState(rows),
        onRetry: () => void rows.refetch(),
        rows: rows.data ?? [],
        verifyUrl,
        onDownload: (l) => void download(l.id, 'letter', `${l.referenceNo ?? 'letter'}.pdf`),
        ...(perms.has('letter.template.manage') ? { templatesHref: '/yx/settings/letters' } : {}),
        ...(perms.has('letter.issue')
          ? {
              // PPL-15: a drafted letter is reviewed in the issue preview (its own words kept), then issued or discarded.
              draft: {
                onPreview: async (l: Letter) => {
                  const { blob } = await apiFetchBlob(`/letters/${encodeURIComponent(l.id)}/preview`, { method: 'POST' }, accessToken ?? undefined);
                  return URL.createObjectURL(blob); // the issue sheet lets it go when it stops showing it
                },
                onIssue: async (l: Letter) => {
                  await write('POST', `/letters/${encodeURIComponent(l.id)}/issue`);
                  toast({ tone: 'success', title: `${l.title.split(': ')[0]} for ${l.person ?? 'the person'} issued` });
                },
                onDiscard: async (l: Letter, reason: string) => {
                  await write('POST', `/letters/${encodeURIComponent(l.id)}/discard`, { reason });
                  toast({ tone: 'success', title: `Draft ${l.title.split(': ')[0].toLowerCase()} for ${l.person ?? 'the person'} discarded` });
                },
              },
              // PPL-28: a held letter (an exit's, held until clearance is done) released; the API makes and issues it.
              onRelease: async (l: Letter) => {
                const after = await write<Letter>('POST', `/letters/${encodeURIComponent(l.id)}/release`);
                const what = `${l.title.split(': ')[0]} for ${l.person ?? 'the person'}`;
                toast({ tone: 'success', title: after.status === 'pending_approval' ? `${what} sent for approval` : after.status === 'issued' ? `${what} issued` : `${what} released` });
              },
              ...(templates.data?.switches?.recall
                ? {
                    // Answer 3325 (1): recalled before anyone accepts it; the API refuses it once signed (409).
                    onRecall: async (l: Letter, reason: string) => {
                      await write('POST', `/letters/${encodeURIComponent(l.id)}/recall`, { reason });
                      toast({ tone: 'success', title: `${l.referenceNo ?? 'The letter'} recalled` });
                    },
                  }
                : {}),
              ...(templates.data?.switches?.extend
                ? {
                    // Answer 3325 (2): a later accept-by date for a letter still waiting for acceptance.
                    onExtend: async (l: Letter, acceptBy: string) => {
                      await write('POST', `/letters/${encodeURIComponent(l.id)}/accept-by`, { acceptBy });
                      toast({ tone: 'success', title: `${l.referenceNo ?? 'The letter'} now to be accepted by ${new Date(`${acceptBy}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}` });
                    },
                  }
                : {}),
              ...(templates.data?.switches?.paperCopy
                ? {
                    // Answer 3325 (3): a scanned paper-signed copy, virus-scanned before anyone opens it.
                    onPaperCopy: async (l: Letter, file: File) => {
                      const form = new FormData();
                      form.append('file', file);
                      await write('POST', `/letters/${encodeURIComponent(l.id)}/paper-copy`, form);
                      toast({ tone: 'success', title: `Paper-signed copy of ${l.referenceNo ?? 'the letter'} kept` });
                    },
                  }
                : {}),
              onDownloadPaper: (l: Letter) => download(l.id, 'paper', `${l.referenceNo ?? 'letter'}-signed-on-paper`),
              onRetryRender: async (l: Letter) => {
                try {
                  const after = await write<Letter>('POST', `/letters/${encodeURIComponent(l.id)}/render`);
                  if (after.status === 'rendering') toast({ tone: 'error', title: `${l.referenceNo ?? 'The letter'} still couldn't be made`, description: after.renderError ?? undefined });
                  else toast({ tone: 'success', title: `${l.referenceNo ?? 'The letter'} made` });
                } catch (e) {
                  toast({ tone: 'error', title: 'Not tried again', description: (e as Error).message });
                }
              },
            }
          : {}),
        ...(canIssue
          ? {
              issue: {
                templates: active,
                people: choices,
                // The API's rule: the entity's first signatory approves, unless that is the issuer (then a company admin).
                approverFor: (legalEntityId: string | null) => {
                  const s = (signatories.data ?? []).find((x) => x.legalEntityId === legalEntityId);
                  return s && s.userId !== me ? s.name : null;
                },
                onPreview: async (personId: string, t: LetterTemplate) => {
                  const { blob } = await apiFetchBlob('/letters/preview', { method: 'POST', body: JSON.stringify({ letterType: t.letterType, personId, templateId: t.id }) }, accessToken ?? undefined);
                  return URL.createObjectURL(blob); // the issue sheet lets it go when it stops showing it
                },
                onIssue: async (personId: string, t: LetterTemplate, supersedes?: Letter, cosigners?: CosignerInput[]) => {
                  // Answer 3327: the template's extra signers, named in the sheet.
                  await write('POST', '/letters/issue', { letterType: t.letterType, personId, templateId: t.id, ...(supersedes ? { supersedesId: supersedes.id } : {}), ...(cosigners?.length ? { cosigners } : {}) });
                  toast({ tone: 'success', title: `${supersedes ? 'Correction of ' : ''}${t.name} for ${nameOf(personId)} ${t.requiresApproval ? 'sent for approval' : 'issued'}` });
                },
                onBulk: () => router.push('/yx/people/letters/bulk'),
                ...(picked.length === 1 ? { person: picked[0] } : {}),
              },
            }
          : {}),
      }}
    />
  );
}

export default function YxLettersPage() {
  return (
    <Suspense fallback={<Spinner label="Loading" size="md" />}>
      <Letters />
    </Suspense>
  );
}
