'use client';

import { useState } from 'react';
import { Button } from '../../components/button';
import { Badge } from '../../components/display';
import { Drawer } from '../../components/drawer';
import { InlineAlert } from '../../components/feedback';
import { FormField, useSaveErrors } from '../../components/field';
import { TextArea, TextField } from '../../components/inputs';
import { Select } from '../../components/select';
import { DatePicker } from '../../components/date';
import { Segment } from '../../components/segment';
import { Card } from '../../components/shell';
import { useRun } from '../org/org-kit';
import type { MyShifts, UnavailableRow } from './live/types';
import './time.css';

/* Answers 3320 (2) and (3): the days I cannot work, and giving a shift away, on Me › My shifts. */

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const asDate = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00`);
const isoOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dayText = (iso: string) => asDate(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

export interface AvailabilityInput { weekday?: number; on?: string; note?: string }

/** What a row means, in words. */
export const unavailableLine = (r: UnavailableRow) => (r.onDate ? dayText(r.onDate) : `Every ${WEEKDAYS[(r.weekday ?? 1) - 1]}${r.validTo ? ` until ${dayText(r.validTo)}` : ''}`);

export function MyAvailabilityCard({ data, onAdd, onEnd }: { data: NonNullable<MyShifts['availability']>; onAdd: (input: AvailabilityInput) => Promise<unknown>; onEnd: (id: string) => Promise<unknown> }) {
  const { busy, error, run } = useRun();
  const send = useRun();
  const [open, setOpen] = useState(false);
  const [how, setHow] = useState<'weekly' | 'once'>('weekly');
  const [weekday, setWeekday] = useState<string | null>(null);
  const [on, setOn] = useState<Date | null>(null);
  const [note, setNote] = useState('');
  const errors = how === 'weekly' ? (weekday ? [] : [{ fieldId: 'av-weekday', message: 'Choose the day of the week.' }]) : on ? [] : [{ fieldId: 'av-date', message: 'Choose the date.' }];
  const shown = useSaveErrors(errors);
  const start = () => {
    setHow('weekly');
    setWeekday(null);
    setOn(null);
    setNote('');
    shown.reset();
    setOpen(true);
  };
  const add = () => {
    if (errors.length) {
      shown.reveal();
      return document.getElementById(errors[0]!.fieldId)?.focus();
    }
    void send.run('add', async () => {
      await onAdd({ ...(how === 'weekly' ? { weekday: Number(weekday) } : { on: isoOf(on!) }), ...(note.trim() ? { note: note.trim() } : {}) });
      setOpen(false);
    });
  };
  const live = data.items.filter((r) => !r.validTo || r.validTo >= data.earliest || Boolean(r.onDate));
  return (
    <Card title="Days I can't work" actions={<Button size="sm" onClick={start}>Add a day</Button>}>
      {error && <InlineAlert tone="danger" title="That did not work">{error}</InlineAlert>}
      {live.length ? (
        <ul className="yx-tim-list" aria-label="Days I can't work">
          {live.map((r) => (
            <li key={r.id}>
              <span className="yx-tim-list__main">
                <strong>{unavailableLine(r)}</strong>
                {r.note && <span className="yx-tim-muted">{r.note}</span>}
              </span>
              {r.validTo ? <Badge tone="neutral">Ending</Badge> : <Button size="sm" loading={busy === r.id} onClick={() => void run(r.id, () => onEnd(r.id))}>Remove</Button>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="yx-tim-muted">None. Your manager can plan you on any working day.</p>
      )}
      <p className="yx-tim-note">Changes need {data.noticeDays === 0 ? 'no notice' : `${data.noticeDays} days' notice`}. The roster avoids these days; your manager sees a warning if they plan one.</p>
      <Drawer
        open={open}
        onOpenChange={setOpen}
        title="Add a day I can't work"
        subtitle={data.noticeDays ? `From ${dayText(data.earliest)} at the earliest (${data.noticeDays} days' notice)` : 'From today'}
        footer={<><Button onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" loading={send.busy === 'add'} onClick={add}>Add</Button></>}
      >
        <div className="yx-tim-form">
          {send.error && <InlineAlert tone="danger" title="Not added">{send.error}</InlineAlert>}
          <Segment label="How often" value={how} onChange={(v) => setHow(v)} options={[{ value: 'weekly', label: 'Every week' }, { value: 'once', label: 'One date' }]} />
          {how === 'weekly' ? (
            <FormField id="av-weekday" label="Day of the week" required error={shown.errorOf('av-weekday')}>
              <Select value={weekday} onChange={setWeekday} options={WEEKDAYS.map((w, i) => ({ value: String(i + 1), label: w }))} />
            </FormField>
          ) : (
            <FormField id="av-date" label="Date" required error={shown.errorOf('av-date')}>
              <DatePicker id="av-date" value={on} onChange={setOn} min={asDate(data.earliest)} />
            </FormField>
          )}
          <FormField id="av-note" label="Note for your manager" helper="Optional, for example: college classes.">
            <TextField id="av-note" value={note} onChange={setNote} maxLength={200} />
          </FormField>
        </div>
      </Drawer>
    </Card>
  );
}

type Day = MyShifts['days'][number];

/** Answer 3320 (3): give a shift to a teammate (they agree, then the manager) or drop it (the manager decides). */
export function GiveAwayDrawer({ open, onOpenChange, days, initialOn, colleagues, noticeHours, shiftText, onSend }: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  days: Day[];
  initialOn: string | null;
  colleagues: MyShifts['colleagues'];
  noticeHours: number;
  shiftText: (d: Day) => string;
  onSend: (input: { on: string; colleagueEmployeeId?: string; reason: string }) => Promise<unknown>;
}) {
  const send = useRun();
  const [on, setOn] = useState<string | null>(initialOn);
  const [who, setWho] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [seen, setSeen] = useState(initialOn);
  if (seen !== initialOn) {
    // A new day was picked from the list: start the form again.
    setSeen(initialOn);
    setOn(initialOn);
    setWho(null);
    setReason('');
  }
  const errors = [...(!on ? [{ fieldId: 'ga-day', message: 'Choose the day.' }] : []), ...(!who ? [{ fieldId: 'ga-who', message: 'Choose who takes it, or drop it.' }] : []), ...(!reason.trim() ? [{ fieldId: 'ga-why', message: 'Say why.' }] : [])];
  const shown = useSaveErrors(errors);
  const day = days.find((x) => x.on === on);
  const mate = colleagues.find((c) => c.id === who);
  const sendNow = () => {
    if (errors.length) {
      shown.reveal();
      return document.getElementById(errors[0]!.fieldId)?.focus();
    }
    void send.run('give', async () => {
      await onSend({ on: on!, ...(who !== 'drop' ? { colleagueEmployeeId: who! } : {}), reason: reason.trim() });
      onOpenChange(false);
    });
  };
  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title="Give away a shift"
      subtitle="To a teammate with the same manager, or drop it"
      footer={<><Button onClick={() => onOpenChange(false)}>Cancel</Button><Button variant="primary" loading={send.busy === 'give'} onClick={sendNow}>Send request</Button></>}
    >
      <div className="yx-tim-form">
        {send.error && <InlineAlert tone="danger" title="Not sent">{send.error}</InlineAlert>}
        <FormField id="ga-day" label="My shift" required error={shown.errorOf('ga-day')}>
          <Select value={on} onChange={setOn} options={days.map((x) => ({ value: x.on, label: `${dayText(x.on)} · ${shiftText(x)}` }))} />
        </FormField>
        <FormField id="ga-who" label="Who takes it" required helper={`A teammate who meets the rest, licence and night-work rules, or nobody: a dropped shift must be at least ${noticeHours} hours away.`} error={shown.errorOf('ga-who')}>
          <Select value={who} onChange={setWho} options={[...colleagues.map((c) => ({ value: c.id, label: c.name })), { value: 'drop', label: 'Nobody: drop it' }]} />
        </FormField>
        <FormField id="ga-why" label="Reason" required error={shown.errorOf('ga-why')}>
          <TextArea id="ga-why" rows={2} value={reason} onChange={setReason} maxLength={500} />
        </FormField>
        <section className="yx-tim-effect">
          <strong>Effect</strong>
          {day && who ? (
            <div className="yx-tim-effect__line">{mate ? `${mate.name} works your ${shiftText(day)} on ${dayText(day.on)}; you are off.` : `You are off on ${dayText(day.on)}; your manager finds cover.`}</div>
          ) : (
            <p className="yx-tim-muted">Pick the day and who takes it to see the effect.</p>
          )}
          <p className="yx-tim-muted">Approval: {mate ? `${mate.name} agrees → your manager.` : 'your manager.'}</p>
        </section>
      </div>
    </Drawer>
  );
}
