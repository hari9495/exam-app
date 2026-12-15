'use client';

import { useEffect, useMemo, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useToast } from '@yukthix/ui';
import { DashboardBuilderScreen, type DashWidgetQuery, type MetricCatalogue, type MetricSeriesView } from '@yukthix/ui/frame';
import type { LegalEntity, OrgLocation } from '@yukthix/ui/org';
import { apiFetch } from '../../../../../../lib/api-client';
import { useAuth } from '../../../../../../lib/auth-context';
import { loadState, useOrg } from '../../../../../../lib/yx-org';
import { DASH_TEMPLATES, seriesQuery, toSeries, useDashboardWrite, useDashboards, useWidgetSeries, type DashFilters } from '../../../../../../lib/yx-dashboards';

type Widget = DashWidgetQuery & { id: string; locked?: boolean };
interface Detail {
  id: string;
  name: string;
  version: number;
  mine: boolean;
  home: boolean;
  widgets: (Widget & { locked: boolean })[];
  filters: Partial<DashFilters>;
  sharing: { people: { id: string; name: string }[]; roles: { id: string; name: string; home: boolean }[] } | null;
}
const NO_FILTERS: DashFilters = { entity: null, location: null, period: null };
const nextId = (ws: Widget[]) => `w${Math.max(0, ...ws.map((w) => Number(w.id.slice(1)) || 0)) + 1}`;

// Analytics › a dashboard (ANL-03, answer 3336): its owner adds, moves and removes widgets, saves and shares it; anyone
// it is shared with sees it with their own access. `new` is an unsaved dashboard (optionally from a template).
export default function YxDashboardPage() {
  const { id } = useParams<{ id: string }>();
  const template = useSearchParams().get('template');
  const isNew = id === 'new';
  const router = useRouter();
  const { accessToken } = useAuth();
  const { toast } = useToast();
  const write = useDashboardWrite();
  const detail = useDashboards<Detail>(`/${id}`, !isNew);
  const cat = useQuery<MetricCatalogue>({ queryKey: ['metrics', 'catalogue'], queryFn: () => apiFetch('/metrics', {}, accessToken ?? undefined), enabled: Boolean(accessToken), retry: false });
  const entities = useOrg<LegalEntity[]>('/legal-entities');
  const locations = useOrg<OrgLocation[]>('/locations');
  const tpl = isNew ? DASH_TEMPLATES.find((t) => t.id === template) : undefined;
  const [widgets, setWidgets] = useState<Widget[]>(() => (tpl ? tpl.widgets.map((w, i) => ({ ...w, id: `w${i + 1}` })) : []));
  const [filters, setFilters] = useState<DashFilters>(NO_FILTERS);
  const [dirty, setDirty] = useState(false);
  const [wizardOpen, setWizard] = useState(isNew && !tpl);
  const [draft, setDraft] = useState<DashWidgetQuery | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string>();
  const [search, setSearch] = useState('');
  const [shareError, setShareError] = useState<string>();
  const [sharing, setSharing] = useState(false);
  const d = detail.data;
  // The saved dashboard is the starting point; it is reloaded after every save (a new version).
  useEffect(() => {
    if (!d) return;
    setWidgets(d.widgets);
    setFilters({ ...NO_FILTERS, ...d.filters });
    setDirty(false);
  }, [d]);
  const series = useWidgetSeries(widgets, filters);
  const previewQ = draft ? seriesQuery(draft, filters) : null;
  const preview = useQuery<MetricSeriesView>({ queryKey: ['metrics', 'series', previewQ], queryFn: () => apiFetch(`/metrics/series?${previewQ}`, {}, accessToken ?? undefined), enabled: Boolean(accessToken && previewQ), retry: false });
  const options = useDashboards<{ roles: { id: string; name: string }[]; people: { id: string; name: string }[] }>(`/${id}/share-options?q=${encodeURIComponent(search)}`, Boolean(d?.mine));
  const change = (next: Widget[]) => {
    setWidgets(next);
    setDirty(true);
  };
  const editable = isNew || Boolean(d?.mine);
  const state = isNew ? loadState(cat) : (detail.error as { status?: number } | null)?.status === 404 ? 'not-found' : loadState(detail, cat);
  const current = useMemo(
    () => (d?.sharing ? [...d.sharing.roles.map((r) => ({ value: `r:${r.id}`, label: r.name })), ...d.sharing.people.map((p) => ({ value: `u:${p.id}`, label: p.name }))] : []),
    [d],
  );
  const save = async (name?: string) => {
    setSaving(true);
    setSaveError(undefined);
    try {
      const body = { widgets: widgets.map(({ locked: _l, ...w }) => w), filters };
      if (isNew) {
        const made = await write<{ id: string }>('', 'POST', { name: name ?? tpl?.label ?? 'Dashboard', ...body });
        toast({ tone: 'success', title: 'Dashboard saved.' });
        router.replace(`/yx/analytics/dashboards/${made.id}`);
      } else {
        await write(`/${id}`, 'PUT', { version: d!.version, ...(name ? { name } : {}), ...body });
        toast({ tone: 'success', title: 'Dashboard saved.' });
      }
    } catch (e) {
      setSaveError((e as Error).message || 'The dashboard could not be saved.');
    } finally {
      setSaving(false);
    }
  };
  return (
    <DashboardBuilderScreen
      live={{
        state,
        onRetry: () => void Promise.all([detail.refetch(), cat.refetch()]),
        name: d?.name ?? (tpl ? `${tpl.label} dashboard` : 'New dashboard'),
        description: isNew ? (tpl ? 'Template · not saved yet' : 'New dashboard · not saved yet') : d?.mine ? 'Your dashboard · editing' : 'Shared with you · you see your own scope',
        editable,
        unsaved: isNew,
        dirty,
        saving,
        saveError,
        catalogue: cat.data ?? null,
        widgets: widgets.map((w, i) => ({ ...w, locked: Boolean(w.locked), ...series[i]!, drillHref: `/yx/analytics/explorer?metric=${encodeURIComponent(w.metric)}` })),
        onArrange: (ids) => change(ids.map((x) => widgets.find((w) => w.id === x)!).filter(Boolean)),
        onAdd: (q) => {
          change([...widgets, { ...q, id: nextId(widgets) }]);
          setWizard(false);
          setDraft(null);
        },
        preview: draft ? toSeries(preview) : null,
        onDraft: setDraft,
        wizardOpen,
        onWizard: (open) => {
          setWizard(open);
          if (!open) setDraft(null);
        },
        filters,
        entities: (entities.data ?? []).map((e) => ({ value: e.id, label: e.name })),
        locations: (locations.data ?? []).map((l) => ({ value: l.id, label: l.name })),
        onFilters: (f) => {
          setFilters(f);
          if (editable) setDirty(true);
        },
        onSave: (name) => void save(name),
        share:
          d?.mine && d.sharing
            ? {
                current,
                homeRoleIds: d.sharing.roles.filter((r) => r.home).map((r) => r.id),
                options: [...(options.data?.roles ?? []).map((r) => ({ value: `r:${r.id}`, label: r.name })), ...(options.data?.people ?? []).map((p) => ({ value: `u:${p.id}`, label: p.name }))],
                onSearch: setSearch,
                error: shareError,
                saving: sharing,
                onSave: async (to) => {
                  setSharing(true);
                  setShareError(undefined);
                  try {
                    await write(`/${id}/sharing`, 'PUT', { version: d.version, ...to });
                    toast({ tone: 'success', title: 'Sharing saved. Each person sees only their own access.' });
                  } catch (e) {
                    setShareError((e as Error).message || 'Sharing could not be saved.');
                    throw e;
                  } finally {
                    setSharing(false);
                  }
                },
              }
            : null,
      }}
    />
  );
}
