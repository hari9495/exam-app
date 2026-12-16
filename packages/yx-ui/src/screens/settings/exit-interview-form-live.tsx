// Answer 3308 (3): Settings 2.7 › Exit interview form. The company edits its own form (intro, questions, thank-you text) on
// the shared forms builder; Publish keeps it as the next version. Interviews already sent keep the version they were
// sent with; answers stay encrypted and HR-only whatever the version.
import { useState } from 'react';
import { Button } from '../../components/button';
import { Drawer } from '../../components/drawer';
import { InlineAlert } from '../../components/feedback';
import { FormField } from '../../components/field';
import { TextArea } from '../../components/inputs';
import { useToast } from '../../components/notify';
import { formatDate } from '../../lib/format';
import type { FormDef } from '../../lib/forms';
import { FormBuilder } from '../desk/catalog-admin';
import type { SettingDef, SettingsPageDef } from './settings-types';

/** GET /lifecycle/exit-interview-forms. */
export interface ExitInterviewForms {
  current: { version: number; form: FormDef; intro: string; thanks: string };
  versions: { version: number; publishedAt: string | null; by: string | null; questions: number }[];
}
export type ExitInterviewFormInput = { form: FormDef; intro: string; thanks: string; basedOn: number };

export const EXIT_INTERVIEW_FORM_KEY = 'exit.interview.form';

/** 2.7 with the form's versions as a list under Notice and resignation; "Edit form" opens the drawer. */
export function exitInterviewFormPage(page: SettingsPageDef, data: ExitInterviewForms, canEdit: boolean): SettingsPageDef {
  const list: SettingDef = {
    key: EXIT_INTERVIEW_FORM_KEY,
    label: 'Exit interview form',
    kind: 'list',
    columns: ['Version', 'Questions', 'Published', 'By'],
    rows: data.versions.map((v) => [`Version ${v.version}${v.version === data.current.version ? ' (in use)' : ''}`, String(v.questions), v.publishedAt ? formatDate(new Date(v.publishedAt)) : 'YukthiX starter', v.by ?? '—']),
    addLabel: 'Edit form',
    readOnlyList: !canEdit,
    helper: 'Leavers answer the version in use when their exit is accepted. Only HR with the confidential exit key reads the answers.',
  };
  const title = 'Notice and resignation';
  const has = page.sections.some((s) => s.title === title);
  return { ...page, sections: has ? page.sections.map((s) => (s.title === title ? { ...s, settings: [...s.settings, list] } : s)) : [...page.sections, { title, settings: [list] }] };
}

const count = (f: FormDef) => f.sections.reduce((n, s) => n + s.fields.length, 0);

export function ExitInterviewFormDrawer({ data, onClose, onPublish }: { data: ExitInterviewForms; onClose: () => void; onPublish: (input: ExitInterviewFormInput) => Promise<unknown> }) {
  const { toast } = useToast();
  const [intro, setIntro] = useState(data.current.intro);
  const [thanks, setThanks] = useState(data.current.thanks);
  const [form, setForm] = useState<FormDef>(data.current.form);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const next = data.current.version + 1;
  const problems = {
    intro: intro.trim() ? null : 'Write a short introduction for the leaver.',
    thanks: thanks.trim() ? null : 'Write the thank-you shown after they send it.',
    form: count(form) ? null : 'Add at least one question.',
  };
  const shown = (k: keyof typeof problems) => (tried ? problems[k] : null);
  const publish = () => {
    setTried(true);
    const first = (Object.keys(problems) as (keyof typeof problems)[]).find((k) => problems[k]);
    if (first) return document.getElementById(`eif-${first}`)?.focus();
    setBusy(true);
    setFailed(null);
    onPublish({ form, intro: intro.trim(), thanks: thanks.trim(), basedOn: data.current.version })
      .then(() => (toast({ tone: 'success', title: `Exit interview form version ${next} published` }), onClose()))
      .catch((e: unknown) => setFailed(e instanceof Error ? e.message : 'It could not be published. Try again.'))
      .finally(() => setBusy(false));
  };
  return (
    <Drawer
      open
      onOpenChange={(o) => !o && onClose()}
      size="lg"
      title="Exit interview form"
      subtitle={`Version ${data.current.version} is in use. Publishing makes version ${next}; interviews already sent keep theirs.`}
      dirty
      notice={failed ? <InlineAlert tone="danger" title={failed} /> : tried && problems.form ? <InlineAlert tone="danger" title={problems.form} /> : undefined}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} onClick={publish}>{`Publish version ${next}`}</Button>
        </>
      }
    >
      <div className="yx-set-stack">
        <FormField id="eif-intro" label="Introduction" required helper="Shown above the questions." error={shown('intro')}>
          <TextArea value={intro} onChange={setIntro} rows={2} maxLength={1000} />
        </FormField>
        <div id="eif-form" tabIndex={-1}>
          <FormBuilder form={form} onChange={setForm} types={['choice', 'multi_choice', 'number', 'text', 'textarea', 'checkbox', 'date', 'separator']} />
        </div>
        <FormField id="eif-thanks" label="Thank-you text" required helper="Shown once the leaver has sent the answers." error={shown('thanks')}>
          <TextArea value={thanks} onChange={setThanks} rows={2} maxLength={1000} />
        </FormField>
      </div>
    </Drawer>
  );
}
