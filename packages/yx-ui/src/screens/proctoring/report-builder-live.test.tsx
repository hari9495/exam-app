import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider } from "../../components/notify";
import { ReportBuilderScreen } from "./analytics";
import {
  DETAIL_RESULT,
  GROUPED_RESULT,
  reportBuilderLive,
} from "./report-builder-samples";

// Report builder part 2: ANL-05 Report builder, live.
describe("Report builder (live, ANL-05)", () => {
  it("shows the figures with hidden groups saying why, the filters and the scope; choices, Run and Save go to the page", async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const onPlan = vi.fn();
    const onRun = vi.fn();
    const onSave = vi.fn(() => Promise.resolve());
    render(
      <ReportBuilderScreen
        live={reportBuilderLive({ onPlan, onRun, onSave })}
      />,
    );
    expect(
      screen.getByRole("heading", { name: "New report" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Employees · Whole company · 241.5 people on average/),
    ).toBeInTheDocument();
    // Headcount and the group size are both the average heads here: the same figure in two columns.
    expect(screen.getAllByText("160.3")).toHaveLength(2);
    // Hidden groups are left out with no name; the note says some were.
    expect(screen.queryByText("Quality")).toBeNull();
    expect(
      screen.getByText(/Some groups had fewer than 5 people and are left out/),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("list", { name: "Filters" })).getByText(
        "Department is not Quality",
      ),
    ).toBeInTheDocument();
    await u.click(
      screen.getByRole("button", { name: "Remove filter Department" }),
    );
    expect(onPlan).toHaveBeenLastCalledWith(
      expect.objectContaining({ filters: null }),
    );
    await u.click(screen.getByRole("radio", { name: "Rows" }));
    expect(onPlan).toHaveBeenLastCalledWith(
      expect.objectContaining({
        kind: "detail",
        measures: [],
        columns: ["employee", "department", "location"],
      }),
    );
    await u.click(screen.getByRole("button", { name: "Run" }));
    expect(onRun).toHaveBeenCalled();
    await u.click(screen.getByRole("button", { name: "Save report" }));
    await u.type(
      screen.getByRole("textbox", { name: /Name/ }),
      "Heads by department",
    );
    await u.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith("Heads by department", []);
  });

  it("rows: cells field access hides read Not shown; a filter is added from the dialog", async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const onPlan = vi.fn();
    render(
      <ReportBuilderScreen
        live={reportBuilderLive({
          onPlan,
          plan: {
            ...reportBuilderLive().plan,
            kind: "detail",
            measures: [],
            groupBy: [],
            columns: ["employee", "department", "gender", "custom:band"],
            filters: null,
          },
          result: { state: "ready", data: DETAIL_RESULT },
        })}
      />,
    );
    expect(screen.getAllByText("Not shown")).toHaveLength(3);
    expect(screen.getByText("••••")).toBeInTheDocument();
    expect(
      screen.getByText(/A cell reads Not shown where field access hides it/),
    ).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Add filter" }));
    const dlg = screen.getByRole("dialog");
    await u.click(within(dlg).getByRole("button", { name: "Add filter" }));
    expect(within(dlg).getByText("Choose a field.")).toBeInTheDocument();
    await u.click(within(dlg).getByRole("combobox", { name: /Field/ }));
    await u.click(screen.getByRole("option", { name: "Department" }));
    await u.click(within(dlg).getByRole("combobox", { name: /Values/ }));
    await u.click(screen.getByRole("option", { name: "Operations" }));
    await u.keyboard("{Escape}");
    await u.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Add filter",
      }),
    );
    expect(onPlan).toHaveBeenLastCalledWith(
      expect.objectContaining({
        filters: { all: [{ field: "department", op: "in", value: ["d-ops"] }] },
      }),
    );
  });

  it("negative: fewer than 5 people shows no figures; a refusal says why; a failed save stays open with the reason; no build key no Save; no access", async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const r = render(
      <ReportBuilderScreen
        live={reportBuilderLive({
          result: {
            state: "ready",
            data: {
              ...GROUPED_RESULT,
              total: { hidden: true },
              groups: [],
              scope: { companyWide: false, people: null },
            },
          },
        })}
      />,
    );
    expect(
      screen.getByText("Fewer than 5 people in this result"),
    ).toBeInTheDocument();
    expect(screen.queryByText("160.3")).toBeNull();
    r.unmount();
    const r2 = render(
      <ReportBuilderScreen
        live={reportBuilderLive({
          result: {
            state: "refused",
            data: null,
            message:
              "You can't group by Gender: it is hidden or masked for some people in your scope.",
          },
        })}
      />,
    );
    expect(
      screen.getByText("This report can't run as it is"),
    ).toBeInTheDocument();
    expect(screen.getByText(/can't group by Gender/)).toBeInTheDocument();
    r2.unmount();
    // Part 6: a queued run says it runs in the background; an ordinary run that is loading does not.
    const rq = render(<ReportBuilderScreen live={reportBuilderLive({ result: { state: "loading", data: null, queued: true } })} />);
    expect(screen.getByText("This report is large, so it runs in the background")).toBeInTheDocument();
    rq.unmount();
    const rl = render(<ReportBuilderScreen live={reportBuilderLive({ result: { state: "loading", data: null } })} />);
    expect(screen.queryByText("This report is large, so it runs in the background")).toBeNull();
    rl.unmount();
    const r3 = render(
      <ReportBuilderScreen
        live={reportBuilderLive({
          onSave: () =>
            Promise.reject(
              new Error("You already have a report with this name."),
            ),
        })}
      />,
    );
    await u.click(screen.getByRole("button", { name: "Save report" }));
    // Confirm buttons are never disabled: pressed too early, they say what is missing.
    await u.click(screen.getByRole("button", { name: "Save" }));
    expect(
      screen.getByText("Enter a name for the report."),
    ).toBeInTheDocument();
    await u.type(screen.getByRole("textbox", { name: /Name/ }), "Dup");
    await u.click(screen.getByRole("button", { name: "Save" }));
    expect(
      await screen.findByText("You already have a report with this name."),
    ).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    r3.unmount();
    const cat = reportBuilderLive().catalogue!;
    const r4 = render(
      <ReportBuilderScreen
        live={reportBuilderLive({
          catalogue: { ...cat, can: { build: false, share: false } },
          saved: {
            id: "x",
            name: "Shared report",
            mine: false,
            sharedRoleIds: [],
            sensitivity: "Internal",
            newerDefinition: false,
          },
        })}
      />,
    );
    expect(screen.queryByRole("button", { name: /Save/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Share" })).toBeNull();
    expect(screen.getByRole("button", { name: "Run" })).toBeInTheDocument();
    // Run only: the choices are described, not offered.
    expect(screen.queryByRole("combobox", { name: /Start from/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Remove filter/ })).toBeNull();
    expect(
      screen.getByText(
        /Headcount by department · Jan 2026 to Mar 2026 · shared with you/,
      ),
    ).toBeInTheDocument();
    r4.unmount();
    render(
      <ReportBuilderScreen
        live={reportBuilderLive({ state: "no-access", catalogue: null })}
      />,
    );
    expect(screen.queryByRole("button", { name: "Run" })).toBeNull();
  });

  it("negative: without a record key for the source, Rows is not offered (figures only)", () => {
    const base = reportBuilderLive();
    render(
      <ReportBuilderScreen
        live={reportBuilderLive({
          catalogue: {
            ...base.catalogue!,
            sources: base.catalogue!.sources.map((x) => ({ ...x, rows: false })),
          },
        })}
      />,
    );
    expect(screen.getByRole("radio", { name: "Figures" })).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "Rows" })).toBeNull();
  });
  // Report builder part 3: a saved report downloads as CSV or XLSX (built on the server); a new report cannot.
  it("part 3: a saved report offers Download as CSV or Excel; a refusal shows its reason; a new one has no Download", async () => {
    const u = userEvent.setup({ pointerEventsCheck: 0 });
    const r1 = render(<ReportBuilderScreen live={reportBuilderLive({ onExport: vi.fn() })} />);
    expect(screen.queryByRole("button", { name: "Download" })).toBeNull();
    r1.unmount();
    const onExport = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("This report has more than 50,000 rows. Narrow the filters and export again."));
    render(
      <ToastProvider>
        <ReportBuilderScreen live={reportBuilderLive({ onExport, saved: { id: "x", name: "Heads", mine: true, sharedRoleIds: [], sensitivity: "Internal", newerDefinition: false } })} />
      </ToastProvider>,
    );
    await u.click(screen.getByRole("button", { name: "Download" }));
    await u.click(await screen.findByRole("menuitem", { name: "Excel (XLSX)" }));
    expect(onExport).toHaveBeenCalledWith("xlsx");
    expect(await screen.findByText("Excel file downloaded.")).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Download" }));
    await u.click(await screen.findByRole("menuitem", { name: "CSV" }));
    expect(onExport).toHaveBeenLastCalledWith("csv");
    expect(await screen.findByText(/more than 50,000 rows/)).toBeInTheDocument();
  });
});
