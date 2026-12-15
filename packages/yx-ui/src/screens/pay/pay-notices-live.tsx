'use client';

// Answer 3305 (8): notices payroll shows on the employee pay pages until their end day. Payroll writes them from the
// payroll home ("Notices to employees"); the app frame shows the ones in force on My payslips, salary, tax and loans.

import { useState } from 'react';
import { Button } from '../../components/button';
import { Badge } from '../../components/display';
import { Drawer } from '../../components/drawer';
import { EmptyState, InlineAlert } from '../../components/feedback';
import { FieldRow, FormField, useTooEarly } from '../../components/field';
import { TextArea, TextField } from '../../components/inputs';
import { DatePicker } from '../../components/date';
import { useToast } from '../../components/notify';
import { Segment } from '../../components/segment';
import { Select } from '../../components/select';
import { DataTable } from '../../components/table';
import { formatDate } from '../../lib/format';
import { useRun } from '../org/org-kit';
import { SectionTitle } from './pay-kit';

/** GET payroll/notices: a notice as payroll manages it. */
export interface PayNotice {
  id: string;
  /** null: every legal entity. */
  legalEntityId: string | null;
  title: string;
  body: string;
  tone: 'info' | 'warning';
  startsOn: string;
  endsOn: string;
  ended: boolean;
  createdAt: string;
}
export type PayNoticeInput = Pick<PayNotice, 'legalEntityId' | 'title' | 'body' | 'tone' | 'startsOn' | 'endsOn'>;

export interface LivePayNotices {
  list: PayNotice[] | null;
  /** The legal entities the writer manages; "All" only when they manage every one. */
  entities: { id: string; name: string }[];
  allEntities: boolean;
  today: string;
  onCreate: (n: PayNoticeInput) => Promise<unknown>;
  onEnd: (n: PayNotice) => Promise<unknown>;
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const day = (s: string) => new Date(`${s.slice(0, 10)}T00:00:00`);
const ALL = 'all';

export function PayNoticesDrawer({ live, onClose }: { live: LivePayNotices; onClose: () => void }) {
  const { toast } = useToast();
  const { busy, error, run } = useRun();
  const [entity, setEntity] = useState(live.allEntities ? ALL : (live.entities[0]?.id ?? ''));
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [tone, setTone] = useState<'info' | 'warning'>('info');
  const [startsOn, setStartsOn] = useState(live.today);
  const [endsOn, setEndsOn] = useState('');
  const early = useTooEarly([
    ...(!entity ? [{ fieldId: 'pn-entity', message: 'Choose whom it is for.' }] : []),
    ...(title.trim().length < 3 ? [{ fieldId: 'pn-title', message: 'Give a short title, at least 3 characters.' }] : []),
    ...(body.trim().length < 3 ? [{ fieldId: 'pn-body', message: 'Say what employees need to know, at least 3 characters.' }] : []),
    ...(!endsOn ? [{ fieldId: 'pn-ends', message: 'Choose the last day it shows.' }] : endsOn < startsOn ? [{ fieldId: 'pn-ends', message: 'The last day is on or after the first day.' }] : endsOn < live.today ? [{ fieldId: 'pn-ends', message: 'The last day is today or later.' }] : []),
  ]);
  const name = (id: string | null) => (id ? (live.entities.find((e) => e.id === id)?.name ?? 'A legal entity') : 'All legal entities');
  const state = (n: PayNotice) => (n.ended ? { label: 'Ended', tone: 'neutral' as const } : n.endsOn < live.today ? { label: 'Over', tone: 'neutral' as const } : n.startsOn > live.today ? { label: 'Starts later', tone: 'info' as const } : { label: 'Showing', tone: 'success' as const });
  const save = () =>
    !early.stop() &&
    void run('save', async () => {
      await live.onCreate({ legalEntityId: entity === ALL ? null : entity, title: title.trim(), body: body.trim(), tone, startsOn, endsOn });
      toast({ tone: 'success', title: 'Notice saved. Employees see it on their pay pages on its days.' });
      setTitle('');
      setBody('');
      setEndsOn('');
      early.reset();
    });
  return (
    <Drawer
      open
      onOpenChange={(o) => !o && onClose()}
      title="Notices to employees"
      subtitle="Shown on My payslips, salary, tax and loans until the last day"
      size="lg"
      notice={error ? <InlineAlert tone="danger" title="Not saved">{error}</InlineAlert> : undefined}
      footer={
        <>
          <Button onClick={onClose}>Close</Button>
          <Button variant="primary" loading={busy === 'save'} onClick={save}>
            Save notice
          </Button>
        </>
      }
    >
      <div className="yx-pay-stack">
        <section className="yx-pay-stack" aria-label="New notice">
          <SectionTitle>New notice</SectionTitle>
          <FieldRow>
            <FormField id="pn-entity" label="For" required error={early.errorOf('pn-entity')}>
              <Select aria-label="For" value={entity} onChange={(v) => setEntity(v ?? '')} options={[...(live.allEntities ? [{ value: ALL, label: 'All legal entities' }] : []), ...live.entities.map((e) => ({ value: e.id, label: e.name }))]} />
            </FormField>
            <FormField id="pn-tone" label="Kind">
              <Segment label="Kind" value={tone} onChange={setTone} options={[{ value: 'info', label: 'Information' }, { value: 'warning', label: 'Important' }]} />
            </FormField>
          </FieldRow>
          <FormField id="pn-title" label="Title" required error={early.errorOf('pn-title')} helper="For example: Proof window closes on 31 January">
            <TextField value={title} onChange={setTitle} maxLength={120} />
          </FormField>
          <FormField id="pn-body" label="Message" required error={early.errorOf('pn-body')}>
            <TextArea rows={3} value={body} onChange={setBody} maxLength={600} />
          </FormField>
          <FieldRow>
            <FormField id="pn-starts" label="First day" required>
              <DatePicker value={day(startsOn)} onChange={(v) => v && setStartsOn(iso(v))} />
            </FormField>
            <FormField id="pn-ends" label="Last day" required error={early.errorOf('pn-ends')}>
              <DatePicker value={endsOn ? day(endsOn) : null} onChange={(v) => setEndsOn(v ? iso(v) : '')} />
            </FormField>
          </FieldRow>
        </section>
        <DataTable
          label="Notices"
          columns={[
            { key: 'title', header: 'Notice', value: (n) => n.title, render: (n) => <div><div>{n.title}</div><div className="yx-pay-note">{name(n.legalEntityId)}</div></div>, width: 260 },
            { key: 'days', header: 'Days', value: (n) => n.startsOn, render: (n) => `${formatDate(day(n.startsOn))} – ${formatDate(day(n.endsOn))}`, width: 200 },
            { key: 'state', header: 'Status', type: 'status', value: (n) => state(n).label, statusTone: (_v, n) => state(n).tone, width: 120 },
          ]}
          rows={live.list ?? []}
          getRowId={(n) => n.id}
          rowButtons={(n) =>
            !n.ended && n.endsOn >= live.today ? (
              <Button size="sm" loading={busy === n.id} onClick={() => void run(n.id, async () => (await live.onEnd(n), toast({ tone: 'success', title: 'Notice ended. Employees no longer see it.' })))} aria-label={`End ${n.title}`}>
                End now
              </Button>
            ) : null
          }
          empty={<EmptyState title="No notices yet." description="A notice shows on the employee pay pages from its first day to its last." />}
        />
      </div>
    </Drawer>
  );
}

/** Answer 3305 (8): the header button that opens the notices (absent: the person does not manage pay set-up). */
export function PayNoticesButton({ live }: { live?: LivePayNotices }) {
  const [open, setOpen] = useState(false);
  if (!live) return null;
  const showing = (live.list ?? []).filter((n) => !n.ended && n.startsOn <= live.today && n.endsOn >= live.today).length;
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        Notices to employees{showing ? <Badge tone="success">{showing}</Badge> : null}
      </Button>
      {open && <PayNoticesDrawer live={live} onClose={() => setOpen(false)} />}
    </>
  );
}
