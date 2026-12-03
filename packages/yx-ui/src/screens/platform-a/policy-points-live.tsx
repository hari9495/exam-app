// 3044 (PLT-31), live: the Time & Leave policies page. A policy point is a company setting a Time & Leave module reads
// to decide a result (leave year, notice days, late marks, overtime limits...), drawn on the Time & Leave settings pages
// (TIME_SETTINGS). Each row: the value in force today in words, where it differs (the places with a value of their own),
// whether it is still the YukthiX starter or customised, the last change (by whom, when) and a change waiting for a
// second person or dated to start later. A row opens the settings page where the point is changed. Read only here: the
// settings pages keep their own checks (keys, legal limits, the second person, audit).
import { Badge } from '../../components/display';
import { Button } from '../../components/button';
import { EmptyState, NoAccessState } from '../../components/feedback';
import type { TableColumn } from '../../components/table';
import { useYxT } from '../../i18n';
import { formatDate } from '../../lib/format';
import { TIME_SETTINGS, settingWords, type RegistryDef } from '../settings/time-settings-live';
import { ListPage, toneFor } from './platform-kit';

export interface PolicyPointRow {
  id: string;
  point: string;
  rule: string;
  scopes: string[];
  origin: 'Starter' | 'Customised';
  changed: Date | null;
  by: string;
  pending?: boolean;
  /** "Changes on 1 Apr 2027": a dated value that starts later. */
  scheduled?: string;
  /** The settings page where it is changed. */
  href: string;
  page: string;
}

export interface PolicyPointsInput {
  registry: Record<string, RegistryDef>;
  /** Every value the company set: the whole company ('tenant') or a place (scope type and id), dated or not. */
  overrides: { key: string; scopeType: string; scopeId: string; validFrom: string | null; value: unknown }[];
  /** Names of the places, by "<scope type>:<id>". */
  placeNames: Record<string, string>;
  /** Changes, newest first (the settings history). */
  history: { key: string; by: string; at: string }[];
  /** Changes waiting for a second person. */
  pending: { key: string }[];
  /** The Time & Leave settings pages the viewer may open: id, title, address. */
  pages: { id: string; title: string; href: string }[];
  today: string;
}

/** The policy points of the Time & Leave pages, in page order (a point on two pages is listed once). */
export function policyPoints(input: PolicyPointsInput): PolicyPointRow[] {
  const out: PolicyPointRow[] = [];
  const seen = new Set<string>();
  for (const page of input.pages) {
    for (const place of TIME_SETTINGS[page.id]?.settings ?? []) {
      const key = place.key;
      const def = input.registry[key];
      if (!def || seen.has(key)) continue;
      seen.add(key);
      const rows = input.overrides.filter((o) => o.key === key);
      // In force today: the latest dated value from today or before, or the undated one.
      const now = (scopeType: string, scopeId?: string) =>
        rows
          .filter((o) => o.scopeType === scopeType && (scopeId === undefined || o.scopeId === scopeId) && (!o.validFrom || o.validFrom <= input.today))
          .sort((a, b) => (b.validFrom ?? '').localeCompare(a.validFrom ?? ''))[0];
      const company = now('tenant');
      const value = company ? String(company.value) : def.default;
      const places = [...new Set(rows.filter((o) => o.scopeType !== 'tenant' && (!o.validFrom || o.validFrom <= input.today)).map((o) => `${o.scopeType}:${o.scopeId}`))];
      const later = rows.filter((o) => o.validFrom && o.validFrom > input.today).sort((a, b) => a.validFrom!.localeCompare(b.validFrom!))[0];
      const last = input.history.find((h) => h.key === key);
      out.push({
        id: key,
        point: def.label,
        rule: `${settingWords(key, def, value)}${places.length ? ` · different in ${places.length} ${places.length === 1 ? 'place' : 'places'}` : ''}`,
        scopes: ['Whole company', ...places.map((p) => input.placeNames[p] ?? 'A place no longer in use')],
        origin: rows.length ? 'Customised' : 'Starter',
        changed: last ? new Date(last.at) : null,
        by: last?.by ?? 'YukthiX starter',
        pending: input.pending.some((p) => p.key === key),
        ...(later ? { scheduled: later.validFrom! } : {}),
        href: page.href,
        page: page.title,
      });
    }
  }
  return out;
}

export interface LivePolicyPoints {
  state: 'ready' | 'loading' | 'error' | 'no-access';
  onRetry: () => void;
  rows: PolicyPointRow[];
  onOpen: (href: string) => void;
  /** The company's lookup tables (PLT-34), when the viewer may open them. */
  onLookupTables?: () => void;
}

export function LivePoliciesPage({ module, live }: { module: string; live: LivePolicyPoints }) {
  const t = useYxT('policyPoints');
  if (live.state === 'no-access') return <NoAccessState grantedBy="your System Admin" what="the policies" />;
  const rows = live.rows;
  const cols: TableColumn<PolicyPointRow>[] = [
    { key: 'point', header: t('colPoint'), value: (r) => r.point, render: (r) => <strong>{r.point}</strong>, width: 300 },
    { key: 'rule', header: t('colRule'), value: (r) => r.rule, width: 200 },
    { key: 'scopes', header: t('colScope'), value: (r) => r.scopes.join(', '), render: (r) => <span className="yx-plt-chips">{r.scopes.slice(0, 3).map((s) => <Badge key={s}>{s}</Badge>)}{r.scopes.length > 3 && <Badge>{t('more', { n: r.scopes.length - 3 })}</Badge>}</span> },
    { key: 'origin', header: t('colSource'), type: 'status', value: (r) => (r.origin === 'Starter' ? t('starter') : t('customised')), statusTone: (_, r) => toneFor(r.origin) },
    {
      key: 'changed',
      header: t('colChanged'),
      type: 'date',
      value: (r) => r.changed,
      render: (r) => `${r.changed ? `${formatDate(r.changed)} · ${r.by}` : t('neverChanged')}${r.pending ? ` · ${t('pending')}` : ''}${r.scheduled ? ` · ${t('scheduled', { date: formatDate(new Date(`${r.scheduled}T00:00:00`)) })}` : ''}`,
    },
  ];
  return (
    <ListPage
      title={t('title', { module })}
      description={t('description')}
      facts={t('facts', { n: rows.length, custom: rows.filter((r) => r.origin === 'Customised').length, pending: rows.filter((r) => r.pending).length })}
      actions={live.onLookupTables ? <Button onClick={live.onLookupTables}>{t('lookupTables')}</Button> : undefined}
      label={t('label')}
      columns={cols}
      rows={live.state === 'ready' ? rows : []}
      getRowId={(r) => r.id}
      state={live.state === 'ready' ? 'ready' : live.state}
      onRetry={live.onRetry}
      onRowClick={(r) => live.onOpen(r.href)}
      filters={[{ key: 'origin', label: t('colSource'), type: 'multi', options: [{ value: 'Starter', label: t('starter') }, { value: 'Customised', label: t('customised') }] }]}
      filterValue={(key, r) => (key === 'origin' ? r.origin : undefined)}
      searchPlaceholder={t('search')}
      // Five a page (rows wrap their long names), so the list fits 1278 x 635 (desk walk 3 Dec 2026); a row opens its page.
      pageSize={5}
      empty={<EmptyState title={t('empty')} description={t('emptyText')} />}
    />
  );
}
