"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ReportBuilderScreen,
  startPlan,
  type ReportCatalogue,
  type ReportPlanView,
  type ReportResult,
  type SavedReportInfo,
} from "@yukthix/ui/frame";
import { apiFetch, apiFetchBlob } from "./api-client";
import { saveBlob } from "./yx-pay";
import { useAuth } from "./auth-context";
import { loadState, todayIst } from "./yx-org";
import { useToast } from "@yukthix/ui";

/** The month choices for a report's period: this month and the 35 before it (YYYY-MM, newest first). */
export function reportMonths(today: string) {
  const [y, m] = today.slice(0, 7).split("-").map(Number) as [number, number];
  return Array.from({ length: 36 }, (_x, i) => {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    return {
      value: d.toISOString().slice(0, 7),
      label: d.toLocaleDateString("en-GB", {
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }),
    };
  });
}

type Saved = SavedReportInfo & { plan: ReportPlanView; version: number };

// Analytics › Report builder (ANL-05, report builder part 2): a new report, or a saved one (`id`). The API checks the
// plan, cuts it to the person's scope, applies field access and hides small groups; this page only holds the choices.
export function ReportBuilderPage({ id }: { id?: string }) {
  const { accessToken } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const { toast } = useToast();
  const months = useMemo(() => reportMonths(todayIst()), []);
  const auth = accessToken ?? undefined;
  // Part 6 review: a queued run is asked for over minutes, so each ask reads the token current at that moment.
  const authNow = useRef(auth);
  useEffect(() => {
    authNow.current = auth;
  }, [auth]);
  const cat = useQuery<ReportCatalogue>({
    queryKey: ["reports", "builder"],
    queryFn: () => apiFetch("/analytics/reports/builder", {}, auth),
    enabled: Boolean(accessToken),
    retry: false,
  });
  const saved = useQuery<Saved>({
    queryKey: ["reports", "saved", id],
    queryFn: () => apiFetch(`/analytics/reports/${id}`, {}, auth),
    enabled: Boolean(accessToken && id),
    retry: false,
  });
  const [plan, setPlan] = useState<ReportPlanView | null>(null);
  const [asked, setAsked] = useState<ReportPlanView | null>(null);
  // Part 6: the API queued a large run; the result is asked for until it is ready.
  const [queued, setQueued] = useState(false);
  // A saved report starts from its plan; a new one from the first source the person may use.
  useEffect(() => {
    if (plan) return;
    if (id && saved.data) setPlan(saved.data.plan);
    else if (!id && cat.data?.sources[0])
      setPlan(startPlan(cat.data.sources[0], months));
  }, [id, saved.data, cat.data, plan, months]);
  // A saved report runs as soon as it opens (with the viewer's own rights); a new one when Run is pressed.
  useEffect(() => {
    if (id && saved.data && !asked) setAsked(saved.data.plan);
  }, [id, saved.data, asked]);
  const runKey = JSON.stringify(asked);
  const result = useQuery<ReportResult>({
    queryKey: ["reports", "run", id ?? "new", runKey],
    // A saved report the person may only run (shared with them) runs by its id; the builder sends the plan.
    queryFn: async ({ signal }) => {
      setQueued(false);
      const first: ReportResult | { queued: true; runId: string } =
        id &&
        saved.data &&
        !saved.data.mine &&
        JSON.stringify(saved.data.plan) === runKey
          ? await apiFetch(`/analytics/reports/${id}/run`, { method: "POST", signal }, auth)
          : await apiFetch(
              "/analytics/reports/run",
              { method: "POST", body: JSON.stringify({ plan: asked }), signal },
              auth,
            );
      return "queued" in first ? waitForRun(first.runId, () => authNow.current, setQueued, signal) : first;
    },
    enabled: Boolean(accessToken && asked),
    retry: false,
  });
  const err = result.error as (Error & { status?: number }) | null;
  const save = useMutation({
    mutationFn: ({ name, roles }: { name: string; roles: string[] }) =>
      id && saved.data
        ? apiFetch(
            `/analytics/reports/${id}`,
            {
              method: "PUT",
              body: JSON.stringify({ name, plan, version: saved.data.version }),
            },
            auth,
          )
        : apiFetch(
            "/analytics/reports",
            {
              method: "POST",
              body: JSON.stringify({ name, plan, sharedRoleIds: roles }),
            },
            auth,
          ),
    onSuccess: (r: Saved) => {
      void qc.invalidateQueries({ queryKey: ["reports"] });
      void qc.invalidateQueries({ queryKey: ["library"] });
      toast({ tone: "success", title: `Saved ${r.name}` });
      if (!id) router.push(`/yx/analytics/builder/${r.id}`);
    },
  });
  const share = useMutation({
    mutationFn: (roleIds: string[]) =>
      apiFetch(
        `/analytics/reports/${id}/sharing`,
        { method: "PUT", body: JSON.stringify({ roleIds }) },
        auth,
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["reports", "saved", id] });
      toast({ tone: "success", title: "Sharing saved" });
    },
  });
  const state = loadState(cat, ...(id ? [saved] : []));
  return (
    <ReportBuilderScreen
      live={{
        state: state === "ready" && !plan ? "loading" : state,
        onRetry: () => void (cat.refetch(), id && saved.refetch()),
        catalogue: cat.data ?? null,
        plan: plan ?? {
          v: 1,
          source: "",
          kind: "grouped",
          measures: [],
          columns: [],
          filters: null,
          groupBy: [],
          period: { from: months[1]!.value, to: months[1]!.value },
          sort: null,
          chart: "table",
        },
        onPlan: setPlan,
        months,
        onRun: () =>
          plan && JSON.stringify(plan) === runKey
            ? void result.refetch()
            : setAsked(plan),
        // A field the person may not use (field access) or a limit is refused with its reason: shown as such.
        result: !asked
          ? { state: "idle", data: null }
          : result.isError
            ? err?.status === 400 || err?.status === 429
              ? { state: "refused", data: null, message: err.message }
              : { state: "error", data: null }
            : result.isFetching || !result.data
              ? { state: "loading", data: null, queued }
              : { state: "ready", data: result.data },
        saved: id && saved.data ? saved.data : null,
        onSave: (name, roles) => save.mutateAsync({ name, roles }),
        onShare: (roles) => share.mutateAsync(roles),
        // Part 3: built again on the server for this person; the API refuses while acting for someone.
        onExport: id
          ? async (format) => {
              const { blob, filename } = await apiFetchBlob(`/analytics/reports/${id}/export?format=${format}`, {}, auth);
              saveBlob(blob, filename ?? `report.${format}`);
            }
          : undefined,
      }}
    />
  );
}

/**
 * Part 6: ask for a queued run every 3 s until it is ready or refused (capped at 15 minutes, its keep time). Stops when
 * the query is cancelled (the page left, a new run asked); each ask sends the token current at that moment.
 */
export async function waitForRun(
  runId: string,
  token: () => string | undefined,
  onQueued: (q: boolean) => void,
  signal?: AbortSignal,
): Promise<ReportResult> {
  onQueued(true);
  try {
    for (let i = 0; i < 300; i++) {
      await new Promise<void>((resolve, reject) => {
        if (signal?.aborted) return reject(signal.reason);
        const t = setTimeout(resolve, 3000);
        signal?.addEventListener("abort", () => (clearTimeout(t), reject(signal.reason)), { once: true });
      });
      const r: { state: "running" } | { state: "ready"; result: ReportResult } | { state: "refused"; message: string } =
        await apiFetch(`/analytics/reports/runs/${runId}`, { signal }, token());
      if (r.state === "ready") return r.result;
      if (r.state === "refused") throw Object.assign(new Error(r.message), { status: 400 });
    }
    throw new Error("This report took too long.");
  } finally {
    onQueued(false);
  }
}
